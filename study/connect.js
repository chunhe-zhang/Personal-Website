import {initializeApp,getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,getFirestore,getDocFromServer,doc} from './firebase.js';
import {createStore} from './sync.js?v=2';
import {corrections} from './edit.js?v=7';
const $=s=>document.querySelector(s);
function make(tag,root,text='',cl=''){
  const el=document.createElement(tag);el.className=cl;el.textContent=text;
  root.append(el);return el;
}
function action(root,label,run,cl='') {
  const b=make('button',root,label,cl);b.type='button';
  b.onclick=async()=>{
    b.disabled=true;
    try {await run();}
    catch(e){ notice(e.code?'Unable to complete this action. Check your connection and try again.':e.message); }
    finally {b.disabled=false;}
  };
  return b;
}
let message;
function notice(s){ if(message)message.textContent=s; }
function controls(auth,site) {
  const style=make('link',document.head);
  style.rel='stylesheet';style.href=new URL('account.css?v=8',import.meta.url);
  const user=auth.currentUser;
  const portfolio=site==='portfolio';
  const requested=!!user && sessionStorage.getItem('cz-edit-intent')===location.href;
  if(user)sessionStorage.removeItem('cz-edit-intent');
  const slot=$('#account-slot,header nav.top')||document.body;
  const root=make('div',slot,'','cz-profile'+(slot===document.body?' cz-fixed':''));
  // All pages using the shared account toolbar get the same calendar entry.
  const calendar=action(root,'',()=>{
    if (!user) return openMenu('Calendar');
    goCalendar();
  },'cz-calendar');
  calendar.setAttribute('aria-label','Calendar');
  calendar.title='Calendar';
  calendar.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18M8 14h.2m3.7 0h.2m3.7 0h.2M8 17.5h.2m3.7 0h.2"/></svg>';
  const button=action(root,'',()=>openMenu(),'cz-launch');
  const book=!!document.documentElement.dataset.book;
  const intent=book||portfolio?'Edit this page':'Edit and sync';
  button.title=user?'Account and sync':intent;
  button.setAttribute('aria-label',user?button.title:'Edit');
  if(user)make('span',button,(user.displayName||user.email||'G').slice(0,1).toUpperCase(),'cz-badge');
  else {
    button.classList.add('cz-guest');
    button.textContent='Edit';
    // Guest saves stay silent. Only Edit and Calendar may ask for login.
    document.addEventListener('study-request-save',event=>event.preventDefault());
  }
  const dialog=make('dialog',document.body,'','cz-modal');
  dialog.setAttribute('aria-labelledby','cz-title');
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  const state={store:null,edit:null,editing:false,reload:false,status:'Connecting…'};
  let toggleButton;
  function panel(title){
    dialog.replaceChildren();
    const box=make('div',dialog,'','cz-box');
    const head=make('div',box,'','cz-head');
    make('h2',head,title).id='cz-title';
    action(head,'×',()=>dialog.close(),'cz-x').setAttribute('aria-label','Close');
    message=make('div',box,'','cz-notice');
    message.setAttribute('role','status');
    if(!dialog.open)dialog.showModal();
    return box;
  }
  function showSync(){
    const s=$('.cz-state:not(.cz-view-only)');if(s)s.textContent=state.status;
    button.title=state.reload?'New study records available':state.status;
  }
  function refresh(){
    state.reload=true;button.classList.add('cz-new');showSync();
  }
  document.addEventListener('study-refresh-needed',refresh);
  async function versions(){
    const list=await state.store.versions();
    if(!list.length){notice('No conflicting versions.');return;}
    const box=panel('Saved versions');
    const select=make('select',box);
    for(const r of list)make('option',select,r.key+' · '+(r.at?new Date(r.at.seconds*1000).toLocaleString():'Local backup'));
    const text=make('textarea',box);text.readOnly=true;
    select.onchange=()=>{const r=JSON.parse(list[select.selectedIndex].value);text.value=r.query??r.sql??r.code;};
    select.onchange();
    action(box,'Copy code',async()=>{await navigator.clipboard.writeText(text.value);notice('Copied');},'cz-main');
  }
  function openMenu(reason=intent) {
    const box=panel(user?'Account':reason);
    if(!user) {
      make('p',box,reason==='Calendar'?'Sign in to open your private calendar and tasks on any device.':
        portfolio?'Sign in with the site owner’s Google account to edit the portfolio.':
        book?'Sign in with the site owner’s Google account to edit text and code.':
        'Sign in to sync your progress and code. Only the site owner can edit published lessons.');
      action(box,'Continue with Google',async()=>{
        const provider=new GoogleAuthProvider();
        provider.setCustomParameters({prompt:'select_account'});
        try{
          if(reason==='Calendar') openingCalendar=true;
          else sessionStorage.setItem('cz-edit-intent',location.href);
          await signInWithPopup(auth,provider);
        }
        catch(e){
          openingCalendar=false;
          sessionStorage.removeItem('cz-edit-intent');
          if (e.code==='auth/popup-closed-by-user')return;
          notice(e.code==='auth/popup-blocked'?'Allow the Google sign-in popup and try again.':'Google sign-in is unavailable. Try again later.');
        }
      },'cz-main');
      return;
    }
    make('p',box,user.email);
    make('div',box,state.status,'cz-state');
    if(state.reload)action(box,'Refresh to see updates',()=>location.reload(),'cz-main');
    if(state.canImport && state.store?.hasOld())action(box,'Import this browser’s progress',()=>importDialog());
    if(state.edit)action(box,state.editing?'Finish editing':'Edit page',()=>{dialog.close();state.edit();});
    if(site && state.accessIssue) action(box,'Retry editor access',()=>location.reload());
    if(site && state.viewer) make('div',box,'Published content is read only for this account.','cz-state cz-view-only');
    if(state.store)action(box,'Saved versions',versions);
    action(box,'Sign out',async()=>{state.store?.stop();await signOut(auth);});
  }
  function importDialog(){
    const box=panel('Keep your existing work');
    make('p',box,'Copy this browser’s SQL and Python progress, saved examples and drafts into '+user.email+'? Local originals stay here. Conflicting drafts remain in Saved versions.');
    action(box,'Import progress and code',()=>{state.store.importWork();openMenu();},'cz-main');
    action(box,'Later',()=>dialog.close());
  }
  return {
    status(t){state.status=t;showSync();},
    refresh,
    sync(store){state.store=store;},
    offerImport(){state.canImport=true;if(!portfolio && requested && !dialog.open && state.store?.hasOld() && !sessionStorage.getItem('cz-offered')) {
      sessionStorage.setItem('cz-offered','1');importDialog();
    }},
    readOnly(error){
      state.viewer=error.code==='permission-denied';
      state.accessIssue=!state.viewer;
      if(requested && portfolio && !dialog.open)openMenu();
      if(dialog.open && dialog.querySelector('.cz-state'))openMenu();
    },
    addEditor(toggle){
      state.edit=toggle;
      toggleButton=action(root,'Edit',toggle,'cz-edit-toggle');
      toggleButton.title=portfolio?'Click to edit portfolio text':'Click to edit text and code';
      toggleButton.setAttribute('aria-pressed','false');
      button.before(toggleButton);
      if (requested) toggle();
      if(dialog.open && dialog.querySelector('.cz-state'))openMenu();
    },
    editing(flag){
      state.editing=flag;
      toggleButton.textContent=flag?'Done':'Edit';
      toggleButton.title=flag?'Finish editing':portfolio?'Edit portfolio text':'Show editable text and code';
      toggleButton.setAttribute('aria-pressed',String(flag));
    }
  };
}
let openingCalendar=false;
function goCalendar() {
  openingCalendar=false;
  sessionStorage.setItem('cz-calendar-back',location.pathname+location.search+location.hash);
  location.assign(new URL('../calendar/',import.meta.url));
}
export async function start(config){
  const app=initializeApp(config);
  const auth=getAuth(app),db=getFirestore(app);
  await auth.authStateReady();
  const user=auth.currentUser;
  const site=document.documentElement.dataset.book||document.documentElement.dataset.site;
  const ui=controls(auth,site);
  let store=null;
  function changed() {
    if(auth.currentUser?.uid!==user?.uid){
      if(!user && auth.currentUser) document.dispatchEvent(new Event('study-before-login'));
      store?.stop();
      if (openingCalendar && auth.currentUser) goCalendar();
      else location.reload();
    }
  }
  onAuthStateChanged(auth,changed);
  window.addEventListener('pageshow',e=>{if(e.persisted)changed();});
  if(user?.emailVerified) {
    store=createStore(db,user.uid,ui.status,ui.refresh);
    ui.sync(store);
    getDocFromServer(doc(db,'access','editor')).then(snapshot=>{
      if(auth.currentUser?.uid!==user.uid)return;
      // Only this owner-only document supplies file links. Drive checks ownership too.
      const pdf=$('#pdf');
      if(pdf && snapshot.exists()) {
        try{
          const url=new URL(JSON.parse(snapshot.data().books)[site]);
          if(url.origin==='https://drive.google.com' && url.pathname.startsWith('/file/d/')){
            pdf.href=url.href;
            pdf.hidden=false;
          }
        }catch{ /* No download if the private file configuration is missing. */ }
      }
      if(site)corrections(db,site,true,ui);
      store.initialized.then(ui.offerImport);
    },error=>{
      if (site) {
        ui.readOnly(error);
        corrections(db,site,false,ui);
      }
    });
    await Promise.race([store.initialized,new Promise(resolve=>setTimeout(()=>{if(!store.loaded)ui.refresh();resolve();},2300))]);
  } else if(site)corrections(db,site,false,ui);
  return store?.records||null;
}
