import {collection, doc, onSnapshot, runTransaction, serverTimestamp, getDocs, query, where, Timestamp} from './firebase.js';

// Only application records are transferable. Never upload arbitrary browser storage.
const allowed = /^(?:(?:(?:sql|python)-practice:(?:exercise|solved|example):|sql-example:)[a-zA-Z0-9_:-]{1,160}|sql-practice:last-topic|python-practice:live-topic)$/;
function valid(k,v) {
  if (!allowed.test(k) || typeof v!=='string' || v.length>200000) return false;
  if (k.includes(':solved:')) return v==='1';
  if (k.endsWith('-topic')) return /^[\w-]+$/.test(v);
  try {
    const x=JSON.parse(v);
    if (k.includes(':exercise:')) return typeof x?.[k.startsWith('sql')?'query':'code']==='string';
    return typeof x?.original==='string' && typeof x[k.startsWith('sql')?'sql':'code']==='string';
  } catch { return false; }
}
export function createStore(db, uid, status, refresh) {
  const prefix='cz-study:v1:'+uid+':', marker=prefix+'@migrated';
  const remote=collection(db,'users',uid,'records');
  const history=collection(db,'users',uid,'history');
  const pending=new Set(), changed=new Set();
  const local=k=>JSON.parse(localStorage.getItem(prefix+k)||'null');
  const save=(k,r)=>localStorage.setItem(prefix+k,JSON.stringify(r));
  const isCode=k=>k.includes(':exercise:') || k.startsWith('sql-example:') || k.includes(':example:');
  const records = {
    getItem(k) { return local(k)?.value ?? null; },
    setItem(k,v) {
      if (!allowed.test(k) || k.includes(':solved:') && v!=='1') return;
      const record=local(k);
      if (record?.value===v) return;
      save(k,{value:v,revision:record?.revision||0,dirty:true});
      changed.add(k);
      if (isCode(k) && v && k.includes(':exercise:')) {
        try { if (JSON.parse(v).passed) records.setItem(k.replace(':exercise:',':solved:'),'1'); } catch {}
      }
      queue(k);
    },
    removeItem(k) { records.setItem(k,null); }
  };
  let busy=false, timer, stopped=false, failed=false, loaded=false;
  const waiting=()=>status(failed?'Saved locally · Retry sync':pending.size||busy?'Syncing…':loaded?'Synced':'Connecting…');
  function queue(k) {
    pending.add(k);
    if (!busy) { clearTimeout(timer);timer=setTimeout(flush,850); }
    waiting();
  }
  function apply(k,latest) {
    if (!allowed.test(k) || stopped || !latest || latest.revision<1) return;
    const here=local(k);
    if (here?.dirty) { queue(k); return; }
    if (here && here.revision>=latest.revision) return;
    if (latest.value!==null && !valid(k,latest.value)) return;
    save(k,{value:latest.value,revision:latest.revision});
    if (loaded && here?.value!==latest.value) refresh();
  }
  async function push(k) {
    const before=local(k);
    if (!before?.dirty || stopped) return;
    if (before.value!==null && !valid(k,before.value)) throw Error('Invalid record');
    const ref=doc(remote,k);
    const rev=await runTransaction(db,async tx=>{
      const snapshot=await tx.get(ref);
      const cloud=snapshot.data(), revision=cloud?.revision||0;
      if (cloud && cloud.value===before.value) return revision;
      // If another computer saved since our last read, archive its code atomically.
      if (cloud && revision!==before.revision && cloud.value && isCode(k)) {
        tx.set(doc(history),{key:k,value:cloud.value,at:serverTimestamp()});
      }
      tx.set(ref,{value:before.value,revision:revision+1,at:serverTimestamp()});
      return revision+1;
    });
    const now=local(k);
    if (!now || now.revision>rev) return;
    save(k,{value:now.value,revision:rev,dirty:now.value!==before.value});
    if (now.value!==before.value) pending.add(k);
  }
  async function flush() {
    if (busy || stopped) return;
    busy=true;failed=false;waiting();
    const keys=[...pending];pending.clear();
    for (let i=0;i<keys.length && !stopped;i+=6) {
      await Promise.all(keys.slice(i,i+6).map(async k=>{
        try { await push(k); } catch { failed=true;pending.add(k); }
      }));
    }
    busy=false;waiting();
    if (pending.size && !stopped) { clearTimeout(timer);timer=setTimeout(flush,failed?30000:700); }
  }
  function importWork() {
    // Never delete or modify pre-login keys. A shared device must opt in explicitly.
    for (const k of Object.keys(localStorage).filter(k=>allowed.test(k))) {
      const v=localStorage.getItem(k);
      if (!valid(k,v)) continue;
      const here=local(k);
      if (here?.value===v) continue;
      if (here?.value && isCode(k)) {
        // Keep the account's version active, archive the local alternative for recovery.
        localStorage.setItem(prefix+'@backup:'+k, v);
      } else if (!here || k.includes(':solved:')) records.setItem(k,v);
      if (k.includes(':exercise:') && JSON.parse(v).passed) records.setItem(k.replace(':exercise:',':solved:'),'1');
    }
    localStorage.setItem(marker,'yes');
    localStorage.setItem('cz-study:legacy-imported','1');
    refresh();flush();
  }
  function receive(e) {
    if (!e.key?.startsWith(prefix) || stopped) return;
    const k=e.key.slice(prefix.length);
    if (!allowed.test(k)) return;
    if (local(k)?.dirty) queue(k); else if (!changed.has(k)) refresh();
  }
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(prefix)) continue;
    const key=k.slice(prefix.length);
    if (allowed.test(key) && local(key)?.dirty) queue(key);
  }
  window.addEventListener('storage',receive);
  window.addEventListener('online',flush);
  window.addEventListener('pagehide',flush);
  let first;
  const initialized=new Promise(resolve=>{first=resolve;});
  // Fetch deltas on later page loads. Include the last second for timestamp ties.
  const cursor=prefix+'@cursor';
  const since=Number(localStorage.getItem(cursor));
  const source=since?query(remote,where('at','>=',new Timestamp(since,0))):remote;
  const unsubscribe=onSnapshot(source,{includeMetadataChanges:true},snap=>{
    if (stopped) return;
    try {
      let newest=Number(localStorage.getItem(cursor));
      for (const change of snap.docChanges({includeMetadataChanges:true})) {
        if (change.doc.metadata.hasPendingWrites) continue;
        const row=change.doc.data();
        apply(change.doc.id,row);
        newest=Math.max(newest,row.at?.seconds || 0);
      }
      if (!snap.metadata.fromCache) {
        if(newest) localStorage.setItem(cursor,String(newest));
        loaded=true;first();waiting();
      }
    } catch { failed=true;waiting();first(); }
  },()=>{failed=true;waiting();first();});
  return {
    records, initialized, flush, importWork,
    get loaded() { return loaded; },
    hasOld:()=>!localStorage.getItem(marker) && Object.keys(localStorage).some(k=>allowed.test(k) && valid(k,localStorage.getItem(k))),
    versions:async()=>{
      const result=(await getDocs(history)).docs.map(d=>d.data()).sort((a,b)=>b.at.seconds-a.at.seconds);
      for (const k of Object.keys(localStorage)) if (k.startsWith(prefix+'@backup:')) result.push({key:k.slice((prefix+'@backup:').length),value:localStorage.getItem(k)});
      return result;
    },
    stop(){ stopped=true;unsubscribe();clearTimeout(timer);window.removeEventListener('storage',receive);
      window.removeEventListener('online',flush);window.removeEventListener('pagehide',flush); }
  };
}
