import {collection,doc,onSnapshot,runTransaction,serverTimestamp} from './firebase.js';
import {sourceOf,renderSource,attachPen,editInline} from './wiki.js?v=4';

// Only plain text or example source can be published. The grader and private
// submissions have no editing hooks. Never evaluate a remote update on arrival.
export function corrections(db,site,canEdit,ui) {
  const path=collection(db,'sites',site,'corrections');
  const portfolio=site==='portfolio';
  const tools=portfolio ? import('./portfolio.js?v=2') : null;
  const seen=new WeakMap(), entries=new Map(), cache=new Map();
  let editing=false, ready=false, added=false;
  const posts='#text [data-copy-id],.guide p,.guide li,.lesson-concepts > p,.worked-example > p,.example-heading h3,.example-question,.pitfall > span,#question-title,#question > p,html[data-site="python"] #question';
  const restore=entry=>entry.node.replaceChildren(...entry.original.map(n=>n.cloneNode(true)));
  function display(entry) {
    const value=cache.get(entry.id);
    if (!entry.node.isConnected || entry.applied===value) return;
    if (entry.example) entry.example.apply(value??entry.base);
    else {
      if (value===undefined) restore(entry);
      else if (portfolio) entry.node.textContent=value;
      else renderSource(entry.node,value,entry.code);
      if (portfolio) {
        if (entry.contact) {
          const {link,destination}=entry.contact;
          const href=destination(value);
          if (href) link.setAttribute('href',href);
          else link.removeAttribute('href');
        }
        entry.node.classList.toggle('cz-published',value!==undefined);
        if (entry.node.id==='hero-sub') document.querySelector('#hero h1').textContent=entry.node.textContent;
      }
      if (entry.pen && !entry.code) entry.node.append(entry.pen);
    }
    entry.applied=value;
  }
  async function index() {
    for (const [k,e] of entries) if (!e.node.isConnected) entries.delete(k);
    const params=new URLSearchParams(location.search);
    const context=document.querySelector('[data-lesson]')?.dataset.lesson || params.get('id') || params.get('topic') || '';
    const all=portfolio ? [...document.querySelectorAll('[data-copy-id]')] :
      [...document.querySelectorAll(posts), ...document.querySelectorAll('[data-public-example]')];
    // Append cells last to preserve the positional keys of older paragraph edits.
    if (site==='python') all.push(...document.querySelectorAll('.lesson-concepts td[data-meaning]'));
    for (const [n,node] of all.entries()) {
      if (seen.has(node)) continue;
      const example=node.studyExample;
      if (!example && (node.querySelector('a,button,input,textarea,pre,svg,table,br,.frac') || !node.textContent.trim())) continue;
      const base=portfolio?node.textContent.trim().replace(/\s+/g,' '):example?.base??node.textContent;
      const entry={node,base,example,portfolio,code:!!example||node.matches('pre code'),
        original:example?[]:[...node.childNodes].map(n=>n.cloneNode(true))};
      entry.source=entry.code||portfolio?base:sourceOf(node);
      if (portfolio && node.dataset.contact) entry.contact=(await tools).contactField(node);
      seen.set(node,entry);
      const locationKey=example?.key || node.dataset.copyId || (node.dataset.meaning
        ? [context,'meaning',node.dataset.meaning] : [context,node.tagName,n]).join('/');
      const bytes=new TextEncoder().encode([site,locationKey,base].join('\n'));
      entry.id=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
      if (!node.isConnected) continue;
      entries.set(entry.id,entry);
      display(entry);
      if (canEdit && !portfolio) {
        attachPen(entry,open);
        if (!added) {
          added=true;
          ui.addEditor(toggle);
        }
      }
    }
    if (portfolio && canEdit && entries.size && !added) {
      added=true;
      const {portfolioControls}=await tools;
      portfolioControls(entries,seen,open,ui);
    }
  }
  let timeout;
  function schedule(){clearTimeout(timeout);timeout=setTimeout(index,80)}
  const root=document.querySelector('#text,#page,#exercise');
  if(root) new MutationObserver(changes=>{
    if(changes.some(c=>[...c.addedNodes].some(n=>n.nodeType===1 && !n.closest('.code-pane,.cm-editor,#output,.cz-wiki,.cz-pen')))) schedule();
  }).observe(root,{childList:true,subtree:true});
  index();
  onSnapshot(path,{includeMetadataChanges:true},snap=>{
    ready=!snap.metadata.fromCache;
    for(const c of snap.docChanges()){
      if (c.type==='removed') cache.delete(c.doc.id);
      else cache.set(c.doc.id,c.doc.data().value);
      const entry=entries.get(c.doc.id);
      if(entry) display(entry);
    }
  },()=>{ready=false;});
  if(!canEdit || portfolio)return;
  function toggle() {
    editing=!editing;
    document.body.classList.toggle('cz-edit',editing);
    ui.editing(editing);
  }
  document.addEventListener('click',event=>{
    if(!editing || event.target.closest('button,a,input,textarea,.cz-wiki'))return;
    const entry=seen.get(event.target.closest('[data-adjust]'));
    if(!entry || window.getSelection()?.toString())return;
    event.preventDefault();event.stopPropagation();
    open(entry);
  },true);
  function open(entry) {
    const initial=entry.applied;
    editInline(entry,async value=>{
      if(entry.contact && !entry.contact.destination(value))throw Error(entry.contact.hint);
      if(!ready)throw Error('Waiting for the server. Try again when connected.');
      if(value!==null && entry.example)await entry.example.validate(value);
      const ref=doc(path,entry.id);
      await runTransaction(db,async tx=>{
        const last=await tx.get(ref);
        if(last.data()?.value!==initial)throw Error('This text changed on another device. Reopen it before saving.');
        if(value===null)tx.delete(ref);
        else tx.set(ref,{value,at:serverTimestamp()});
      });
      // A committed write can resolve just before the snapshot reaches this tab.
      if (cache.get(entry.id)===initial) {
        if (value===null) cache.delete(entry.id);
        else cache.set(entry.id,value);
        display(entry);
      }
    });
  }
}
