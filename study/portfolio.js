// Work cards use both stretched links and real anchor wrappers. Only intercept
// the editable text, leaving the arrow, View Detail and navigation operational.
export function portfolioControls(entries,seen,open,ui) {
  let editing=false;
  const nextKey='cz-portfolio-next';
  const next=sessionStorage.getItem(nextKey);
  sessionStorage.removeItem(nextKey);
  function toggle() {
    editing=!editing;
    document.body.classList.toggle('cz-edit',editing);
    for (const {node} of entries.values()) {
      if (editing) {
        node.tabIndex=0;
        node.setAttribute('aria-keyshortcuts','Enter Space');
        node.title='Edit text';
      } else {
        node.removeAttribute('tabindex');
        node.removeAttribute('aria-keyshortcuts');
        node.removeAttribute('title');
      }
    }
    ui.editing(editing);
  }
  ui.addEditor(toggle);
  if (!editing && next===location.pathname) toggle();

  function activate(e) {
    if (!editing || e.target.closest('dialog,button,input,textarea') || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const node=e.target.closest('[data-copy-id]');
    const entry=seen.get(node);
    if (entry) {
      e.preventDefault();
      e.stopPropagation();
      if(e.type==='click' && getSelection()?.toString())return;
      open(entry);
      return;
    }
    if (e.type!=='click')return;
    const link=e.target.closest('a[href]');
    if (link && !link.target && link.origin===location.origin &&
        link.pathname.startsWith('/Personal-Website/') && link.pathname!==location.pathname)
      sessionStorage.setItem(nextKey,link.pathname);
  }
  document.addEventListener('click',activate,true);
  document.addEventListener('keydown',e=>{
    if (e.key==='Enter'||e.key===' ')activate(e);
  },true);
  window.addEventListener('pageshow',e=>{
    if (!e.persisted)return;
    const resume=sessionStorage.getItem(nextKey)===location.pathname;
    sessionStorage.removeItem(nextKey);
    if (editing!==resume)toggle();
  });
}
