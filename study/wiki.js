// The editor accepts only text, inline code and emphasis. No remote HTML, links or scripts.
export function sourceOf(node) {
  if (node.nodeType===Node.TEXT_NODE) return node.data;
  const mark=({CODE:'`',STRONG:'**',B:'**',EM:'*',I:'*'})[node.tagName] || '';
  return mark + Array.from(node.childNodes,sourceOf).join('') + mark;
}
function add(target,tag,content,style) {
  const el=document.createElement(tag);
  if (style) el.className=style;
  if (content) el.textContent=content;
  target.append(el);
  return el;
}
export function renderSource(target,source,code) {
  const out=document.createDocumentFragment();
  const tokens=code ? /--[^\n]*|'(?:''|[^'])*'|\b[A-Z][A-Z_]+\b|\b\d+(?:\.\d+)?\b/g
    : /`([^`\n]+)`|\*\*([^*\n]+)\*\*|(?<!\S)\*([^\s*][^*\n]*?)\*(?!\w)|\n/g;
  let cursor=0;
  for (const m of source.matchAll(tokens)) {
    const token=m[0];
    out.append(source.slice(cursor,m.index));
    if (code) {
      const color=token.startsWith('--')?'comment':token.startsWith("'")?'str':/^\d/.test(token)?'num':'kw';
      add(out,'span',token,color);
    } else if(token==='\n') add(out,'br');
    else add(out,m[1]?'code':m[2]?'strong':'em',m[1]||m[2]||m[3]);
    cursor=m.index+token.length;
  }
  out.append(source.slice(cursor));
  target.replaceChildren(out);
}

export function attachPen(entry,open) {
  const {node,example,code}=entry;
  const target=example ? node.querySelector('.template-row strong') : code ? node.parentElement : node;
  const label=node.dataset.meaning ? 'Edit meaning for '+node.dataset.meaning :
    example?'Edit example':code?'Edit code':'Edit paragraph';
  const button=add(target,'button','',example?'cz-pen cz-edit-example':'cz-pen');
  button.type='button';
  button.title=example?'Edit public example':label;
  button.setAttribute('aria-label',label);
  button.onclick=event=>{
    event.preventDefault();
    event.stopPropagation();
    open(entry);
  };
  if (!example) node.dataset.adjust='';
  entry.pen=button;
}

let current;
export function editInline(entry,save) {
  const {node,code,example,source,applied,portfolio}=entry;
  if (current?.panel.isConnected) {
    if (current.entry===entry || current.dirty()) {
      current.panel.scrollIntoView({block:'nearest'});
      current.focus();
      return;
    }
    current.close();
  }
  const block=code&&!example?node.parentElement:node;
  const panel=document.createElement('div');
  panel.className='cz-wiki';
  panel.setAttribute('lang','en');
  panel.dataset.kind=code?'code':'text';
  panel.setAttribute('role','group');
  panel.setAttribute('aria-label',code?'Edit published code':'Edit published text');
  // Keep controls outside links and tables so the surrounding layout stays intact.
  let dialog;
  const meaning=node.dataset.meaning;
  if (portfolio || meaning) {
    dialog=add(document.body,'dialog','',meaning?'cz-meaning-dialog':'cz-portfolio-dialog');
    const title=add(panel,'div',meaning?'Edit meaning':entry.contact?'Edit '+entry.contact.label:'Edit text','cz-field-title');
    if (meaning) add(title,'code',meaning);
    title.id='cz-field-title';
    dialog.setAttribute('aria-labelledby',title.id);
    dialog.oncancel=e=>{e.preventDefault();close();};
    dialog.addEventListener('wheel',e=>e.stopPropagation());
    for (const name of ['touchstart','touchmove','touchend']) dialog.addEventListener(name,e=>e.stopPropagation());
    dialog.append(panel);
  }
  const action=(host,name,run,cl)=>{
    const button=add(host,'button',name,cl);
    button.type='button';
    button.onclick=run;
    return button;
  };
  const initial=applied??source;
  const short=portfolio && node.matches('h1,h2,strong,#hero-sub,.hero-role span,.bio span,.card-role,.contact-label,[data-contact]');
  const input=add(panel,'textarea','','cz-source');
  input.setAttribute('aria-label',meaning?'Meaning for '+meaning:code?'Published example':'Published text');
  input.maxLength=short?120:8000;
  input.value=initial;
  if (entry.contact) {
    input.spellcheck=false;
    input.autocapitalize='off';
    input.inputMode=({phone:'tel',email:'email'})[node.dataset.contact]||'url';
  }
  if(code) { input.spellcheck=false;input.wrap='off';input.autocapitalize='off'; }
  const output=add(panel,'div','','cz-rendered');
  output.hidden=true;
  const status=add(panel,'div','','cz-inline-status');
  status.setAttribute('role','status');
  const controls=add(panel,'div','','cz-wiki-actions');
  const note=add(controls,'span',portfolio?'Visible to everyone':'Public edit','cz-byline');
  note.title=portfolio?'Save to publish this text.':code?'Changes are visible to all readers. Your private drafts stay separate.':'Visible to all readers. Use `code` or **bold** for formatting.';
  if (applied!==undefined) action(controls,'Restore original',()=>{
    input.value=source;
    showInput();
    status.textContent='Save to restore the original.';
  },'cz-revert');
  const preview=action(controls,'Preview',togglePreview);
  action(controls,'Cancel',close);
  const publish=action(controls,'Save',commit,'cz-publish');
  publish.title='Save for all readers (Ctrl/⌘ + S)';
  publish.setAttribute('aria-keyshortcuts','Control+S Meta+S Control+Enter Meta+Enter');
  let busy=false;
  function resize() {
    input.style.height='auto';
    input.style.height=Math.min(Math.max(short?65:125,input.scrollHeight+3),Math.max(185,window.innerHeight*.55))+'px';
  }
  function focus() { (input.hidden?preview:input).focus({preventScroll:true}); }
  function showInput() {
    output.hidden=true;input.hidden=false;preview.textContent='Preview';
    resize();focus();
  }
  function togglePreview() {
    if(input.hidden) return showInput();
    if (entry.contact && !entry.contact.destination(input.value.trim())) {
      status.textContent=entry.contact.hint;
      return;
    }
    output.replaceChildren();
    const host=code?add(add(output,'pre'),'code'):add(output,'p');
    if(portfolio || (code && example))host.textContent=input.value;
    else renderSource(host,input.value,code);
    output.hidden=false;input.hidden=true;preview.textContent='Edit source';
  }
  function close() {
    if (busy) return;
    if (dialog) {dialog.close();dialog.remove();}
    block.classList.remove('cz-replaced');
    panel.remove();
    if(current?.entry===entry)current=null;
  }
  async function commit() {
    if(busy)return;
    const value=portfolio?input.value.trim():input.value;
    if(!value.trim()) {status.textContent='Enter some text.';return;}
    if(value.length>input.maxLength) {status.textContent='Keep the edit within '+input.maxLength+' characters.';return;}
    if(value===initial)return close();
    busy=true;
    input.readOnly=true;
    for (const button of panel.querySelectorAll('button'))button.disabled=true;
    status.textContent=example?'Checking example…':'Publishing…';
    try {
      await save(value===source?null:value);
      busy=false;
      close();
      if (!portfolio) block.scrollIntoView({block:'nearest'});
      block.classList.add('cz-just-saved');
      setTimeout(()=>block.classList.remove('cz-just-saved'),1300);
    } catch(error) {
      status.textContent=error.code?'Could not publish. Check your account and connection.':error.message;
      busy=false;
      input.readOnly=false;
      for(const button of panel.querySelectorAll('button'))button.disabled=false;
    }
  }
  panel.addEventListener('keydown',e=>{
    e.stopPropagation();
    if (e.key==='Escape') {e.preventDefault();if(input.hidden)showInput();else close();}
    if ((e.key==='Enter'||e.key.toLowerCase()==='s') && (e.ctrlKey||e.metaKey)) {e.preventDefault();publish.click();}
  });
  input.oninput=()=>{status.textContent='';resize();};
  current={entry,panel,focus,close,dirty:()=>busy||input.value!==initial};
  if (dialog) {
    if (short) panel.classList.add('cz-brief');
    dialog.showModal();
  } else {
    block.after(panel);
    block.classList.add('cz-replaced');
  }
  showInput();
  if (!dialog) panel.scrollIntoView({block:'nearest'});
}
