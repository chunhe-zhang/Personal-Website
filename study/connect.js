import {initializeApp,getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,getFirestore,getDocFromServer,doc} from './firebase.js';
import {createStore} from './sync.js?v=2';
import {corrections} from './edit.js?v=3';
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
  style.rel='stylesheet';style.href=new URL('account.css?v=2',import.meta.url);
  const user=auth.currentUser;
  const slot=$('#account-slot,header nav.top')||document.body;
  const root=make('div',slot,'','cz-profile'+(slot===document.body?' cz-fixed':''));
  const button=action(root,'',()=>openMenu(),'cz-launch');
  const book=!!document.documentElement.dataset.book;
  const intent=book?'Edit this page':'Sync progress and code';
  button.title=user?'Account and sync':intent;
  button.setAttribute('aria-label',button.title);
  const badge=make('span',button,'','cz-badge');
  if(user) badge.textContent=(user.displayName||user.email||'G').slice(0,1).toUpperCase();
  else {
    const path=book?'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Zm10-10 4 4':
      'M6 18H5a4 4 0 0 1 0-8 7 7 0 0 1 13.5-1.5A5 5 0 0 1 19 18h-1M12 20v-9m-4 4 4-4 4 4';
    badge.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
    document.addEventListener('study-request-save',e=>{e.preventDefault();openMenu('Save code');});
  }
  const dialog=make('dialog',document.body,'','cz-modal');
  dialog.setAttribute('aria-labelledby','cz-title');
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  const state={store:null,edit:null,editing:false,reload:false,status:'Connecting…'};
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
    const s=$('.cz-state');if(s)s.textContent=state.status;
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
      make('p',box,book?'Sign in with the site owner’s Google account to edit text and code.':
        'Sign in to save your progress and code across devices. Guest changes stay in this tab.');
      action(box,'Continue with Google',async()=>{
        const provider=new GoogleAuthProvider();
        provider.setCustomParameters({prompt:'select_account'});
        try{
          await signInWithPopup(auth,provider);
        }
        catch(e){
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
    offerImport(){state.canImport=true;if(!dialog.open && state.store?.hasOld() && !sessionStorage.getItem('cz-offered')) {
      sessionStorage.setItem('cz-offered','1');importDialog();
    }},
    addEditor(toggle){
      state.edit=toggle;
      if(dialog.open && dialog.querySelector('.cz-state'))openMenu();
    },
    editing(flag){
      state.editing=flag;
      root.querySelector('.cz-finish')?.remove();
      if(flag)action(root,'Done',state.edit,'cz-finish');
    },
    editText(value,changed,save,code=false){
      const box=panel(code?'Edit example code':'Edit text');
      const text=make('textarea',box);
      text.setAttribute('aria-label',code?'Published example':'Published text');
      if(code){text.className='cz-source';text.wrap='off';text.spellcheck=false;}
      text.value=value;text.maxLength=8000;text.focus();
      make('p',box,'Everyone will see this change. The original PDF and personal drafts stay unchanged.');
      action(box,'Publish change',async()=>{
        if(!text.value.trim())return notice('Enter some text.');
        if(text.value.length>8000)return notice('Keep the selection under 8,000 characters.');
        notice(code?'Checking example…':'Publishing…');
        await save(text.value);dialog.close();
      },'cz-main');
      if(changed)action(box,'Restore original',async()=>{await save(null);dialog.close();});
      action(box,'Cancel',()=>dialog.close());
    }
  };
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
      store?.stop();location.reload();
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
    },()=>{if(site)corrections(db,site,false,ui);});
    await Promise.race([store.initialized,new Promise(resolve=>setTimeout(()=>{if(!store.loaded)ui.refresh();resolve();},2300))]);
  } else if(site)corrections(db,site,false,ui);
  return store?.records||null;
}
