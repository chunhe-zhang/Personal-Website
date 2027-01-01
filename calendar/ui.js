const paths={
  back:'M19 12H5m6-6-6 6 6 6',
  left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',
  plus:'M5 12h14M12 5v14',close:'m6 6 12 12M18 6 6 18',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4M8 14h.2m3.7 0h.2m3.7 0h.2M8 17.5h.2m3.7 0h.2',
  task:'M21 12a9 9 0 1 1-4.3-7.7M8 11.5l3.5 3.4L21 5',
  panel:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16',
  check:'m5 12 4 4 10-10',copy:'M8 8h12v13H8zM4 16V3h12',
  bin:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  batch:'M4 5h3M11 5h9M4 12h3m4 0h9M4 19h3m4 0h9',
  external:'M14 4h6v6m0-6-10 10M9 5H4v15h15v-5'
};
export const $=(selector,root=document)=>root.querySelector(selector);
export const all=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
export const svg=key=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
export const icon=(key,label,id)=>`<button type="button" id="${id}" class="icon" aria-label="${label}" title="${label}">${svg(key)}</button>`;
export const escapeText=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const modal=$('#modal');
export function show(title,content,tools=''){
  modal.innerHTML=`<div class="modhead"><h2 id="dialogTitle">${title}</h2>${tools}${icon('close','Close','close')}</div>${content}<p id="error" role="alert"></p>`;
  $('#close').onclick=()=>modal.close();
  if(!modal.open)modal.showModal();
  $('input:not([type=hidden]),textarea',modal)?.focus();
}
let timer;
export function toast(msg,undo){
  clearTimeout(timer);
  $('#toast span').textContent=msg;
  $('#toast button').hidden=!undo;
  $('#toast button').onclick=()=>{ $('#toast').hidden=true;undo(); };
  $('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,8500);
}
export function report(e) {
  const msg=e.code?'Could not sync. Check your connection and try again.':e.message;
  if(modal.open)$('#error').textContent=msg;else toast(msg);
}
