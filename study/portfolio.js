// Contact values are public text. Rebuild only the matching type of link,
// on both save and read. An edit to the displayed email never changes auth.
export function contactField(node) {
  const type=node.dataset.contact, link=node.closest('a.contact-link');
  const original=link.getAttribute('href');
  const label={phone:'phone number',email:'email address',linkedin:'LinkedIn profile',github:'GitHub profile'}[type];
  function destination(value) {
    if (value==null) return original;
    if (typeof value!=='string' || /[\r\n]/.test(value)) return null;
    if (type==='phone') {
      const number=value.replace(/[\s().-]/g,'');
      return /^\+?\d{7,15}$/.test(number)?'tel:'+number:null;
    }
    if (type==='email') {
      return /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/i.test(value)?'mailto:'+value:null;
    }
    const address=value.replace(/^https:\/\//i,'');
    if (type==='linkedin' && /^(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[\w%-]+\/?$/i.test(address)) return 'https://'+address;
    if (type==='github' && /^(?:www\.)?github\.com\/[a-z0-9-]+\/?$/i.test(address)) return 'https://'+address;
    return null;
  }
  const hint={
    phone:'Enter a phone number with 7 to 15 digits.',
    email:'Enter an email address such as name@example.com.',
    linkedin:'Use a profile link such as linkedin.com/in/your-name.',
    github:'Use a profile link such as github.com/your-name.'
  }[type];
  return {label, hint, link, destination};
}

// Cards use both stretched links and real anchor wrappers. Only intercept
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
    const contact=e.target.closest('a.contact-link');
    const node=contact?.querySelector('[data-contact]') || e.target.closest('[data-copy-id]');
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
