import {collection,doc,onSnapshot,runTransaction,serverTimestamp} from './firebase.js';

// Only plain text or example source can be published. The grader and private
// submissions have no editing hooks. Never evaluate a remote update on arrival.
export function corrections(db,site,canEdit,ui) {
  const path=collection(db,'sites',site,'corrections');
  const seen=new WeakMap(), entries=new Map(), cache=new Map();
  let editing=false, ready=false;
  const posts='#text [data-copy-id],.guide p,.guide li,.lesson-concepts > p,.worked-example > p,.example-heading h3,.example-question,.pitfall > span,#question-title,#question > p,html[data-site="python"] #question';
  const restore=entry=>entry.node.replaceChildren(...entry.original.map(n=>n.cloneNode(true)));
  function display(entry) {
    const value=cache.get(entry.id);
    if (!entry.node.isConnected || entry.applied===value) return;
    if (entry.example) entry.example.apply(value??entry.base);
    else if (value===undefined) restore(entry);
    else entry.node.textContent=value;
    entry.applied=value;
  }
  async function index() {
    for (const [k,e] of entries) if (!e.node.isConnected) entries.delete(k);
    const params=new URLSearchParams(location.search);
    const context=document.querySelector('[data-lesson]')?.dataset.lesson || params.get('id') || params.get('topic') || '';
    const all=[...document.querySelectorAll(posts), ...document.querySelectorAll('[data-public-example]')];
    for (const [n,node] of all.entries()) {
      if (seen.has(node)) continue;
      const example=node.studyExample;
      if (!example && (node.querySelector('a,button,input,textarea,pre,svg,table,br,.frac') || !node.textContent.trim())) continue;
      const base=example?.base??node.textContent;
      const entry={node,base,example,code:!!example||node.matches('pre code'),
        original:example?[]:[...node.childNodes].map(n=>n.cloneNode(true))};
      seen.set(node,entry);
      const locationKey=example?.key || node.dataset.copyId || [context,node.tagName,n].join('/');
      const bytes=new TextEncoder().encode([site,locationKey,base].join('\n'));
      entry.id=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
      if (!node.isConnected) continue;
      entries.set(entry.id,entry);
      if(canEdit && example){
        const edit=document.createElement('button');
        edit.type='button';edit.className='cz-edit-example';
        edit.textContent='Edit example';edit.dataset.adjust='';
        edit.hidden=!editing;
        node.querySelector('.template-row').append(edit);
        seen.set(edit,entry);
      }else if(canEdit)node.dataset.adjust='';
      display(entry);
    }
  }
  let timeout;
  function schedule(){clearTimeout(timeout);timeout=setTimeout(index,80)}
  const root=document.querySelector('#text,#page,#exercise');
  if(root) new MutationObserver(changes=>{
    if(changes.some(c=>[...c.addedNodes].some(n=>n.nodeType===1 && !n.closest('.code-pane,.cm-editor,#output')))) schedule();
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
  if(!canEdit)return;
  function toggle() {
    editing=!editing;
    document.body.classList.toggle('cz-edit',editing);
    for(const button of document.querySelectorAll('.cz-edit-example'))button.hidden=!editing;
    ui.editing(editing);
  }
  ui.addEditor(toggle);
  document.addEventListener('click',event=>{
    if(!editing)return;
    const node=event.target.closest('[data-adjust]'),entry=seen.get(node);
    if(!entry)return;
    event.preventDefault();event.stopPropagation();
    const initial=entry.applied;
    ui.editText(initial??entry.base,initial!==undefined,async value=>{
      if(!ready)throw Error('Waiting for the server. Try again when connected.');
      if(value===entry.base)value=null;
      if(value!==null && entry.example)await entry.example.validate(value);
      const ref=doc(path,entry.id);
      await runTransaction(db,async tx=>{
        const last=await tx.get(ref);
        if(last.data()?.value!==initial)throw Error('This text changed on another device. Reopen it before saving.');
        if(value===null)tx.delete(ref);
        else tx.set(ref,{value,at:serverTimestamp()});
      });
    },entry.code);
  },true);
}
