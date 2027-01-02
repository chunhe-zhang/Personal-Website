import {$,all,svg,show,toast,report,modal,escapeText as esc} from './ui.js';
import {DAY,blank,change,clock,colorStyle,date,days,fmt,heading,iso,lanes,monthMove,monthStart,nowMinutes,palette,segments,single,today,weekStart} from './model.js?v=2';
import {edit,plan} from './forms.js?v=2';

const board=$('#board'), mini=$('#mini'), view=$('#view'), small=matchMedia('(max-width: 760px)');
const state={day:today(),mini:monthStart(today()),items:[],tasks:false,ready:false,scroll:null};
view.value=small.matches?'day':'week';
// The portfolio and its independent course repositories share this origin.
// Resolve the stored URL before assigning it, including query and section hash.
function returnPage(){
  const home=new URL('../',location.href);
  try{
    const path=sessionStorage.getItem('cz-calendar-back');
    if(path?.startsWith('/')){
      const page=new URL(path,location.origin);
      if(page.origin===location.origin && !page.pathname.startsWith(location.pathname))return page;
    }
  }catch{}
  return home;
}
const back=returnPage();
all('[data-back]').forEach(a=>{
  a.href=back.href;
  const label=back.pathname.startsWith('/Personal-Website/')?'Back to personal website':'Back to previous page';
  a.title=label;
  a.setAttribute('aria-label',label);
  // When possible restore the actual page, including its scroll and editor state.
  if(history.length>1 && document.referrer===back.href.split('#')[0]){
    a.onclick=e=>{
      if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      e.preventDefault();history.back();
    };
  }
});
all('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
let store,auth,uid,busy=false,undo,drag;
let refs=[];
function errorPage(message,retry=true){
  $('#app').hidden=true;
  $('#welcome').hidden=false;
  $('#status').textContent=message;
  $('#retry').hidden=!retry;
  $('#retry').onclick=()=>location.reload();
}
async function boot(){
  const [{default:config},api,{planner}]=await Promise.all([import('../study/config.js?v=2'),import('../study/firebase.js'),import('./store.js')]);
  const app=api.initializeApp(config);
  auth=api.getAuth(app);
  await auth.authStateReady();
  const user=auth.currentUser;
  uid=user?.uid;
  function checkUser(){
    if(auth.currentUser?.uid!==uid){
      store?.stop();
      document.body.replaceChildren();
      location.reload();
    }
  }
  api.onAuthStateChanged(auth,checkUser);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  window.addEventListener('pagehide',()=>{store?.stop();document.body.hidden=true;});
  if(!user){
    errorPage('Sign in to open your private calendar and tasks.',false);
    const login=$('#login');login.hidden=false;
    login.onclick=async()=>{
      login.disabled=true;
      try{
        const provider=new api.GoogleAuthProvider();
        provider.setCustomParameters({prompt:'select_account'});
        await api.signInWithPopup(auth,provider);
      }catch(e){
        if(e.code!=='auth/popup-closed-by-user')$('#status').textContent='Allow Google sign-in popups and try again.';
      }finally{login.disabled=false;}
    };
    return;
  }
  $('#account').textContent=(user.displayName||user.email||'U').slice(0,1).toUpperCase();
  $('#account').title=user.email;
  $('#account').onclick=()=>{
    show('Account',`<p>${esc(user.email)}</p><div class="foot"><button id="logout">Sign out</button></div>`);
    $('#logout').onclick=()=>api.signOut(auth).catch(report);
  };
  $('#welcome').hidden=true;$('#app').hidden=false;
  function connection(ready){
    state.ready=ready&&navigator.onLine;
    $('#network').hidden=state.ready;
    $('#network').textContent=navigator.onLine?'Connecting…':'Offline · Changes paused';
  }
  connection(false);
  window.addEventListener('offline',()=>connection(false));
  window.addEventListener('online',()=>connection(true));
  render();
  store=planner(api.getFirestore(app),uid,(items,ready)=>{
    if(auth.currentUser?.uid!==uid)return;
    state.items=items;
    connection(ready);
    if(!drag)render();
  },()=>{modal.close();errorPage('Could not open your calendar. Check your connection and try again.');});
}
boot().catch(()=>errorPage('Calendar could not connect. Please try again.'));

async function save(changes,label,undoing=false){
  if(busy)return;
  if(!state.ready||!store||auth.currentUser?.uid!==uid){report(Error('Wait for the calendar to reconnect.'));return}
  busy=true;
  const opened=modal.open;
  modal.inert=true;
  $('#toast').hidden=true;
  try{
    const reverse=await store.commit(changes);
    if(opened)modal.close();
    undo=undoing?null:()=>save(reverse,'Change undone',true);
    toast(label,undo);
    return true;
  }catch(e){report(e)}
  finally{busy=false;modal.inert=false}
}
const openEntry=(item,n)=>edit(item,n,save);
function create(day=state.day,start=Math.min(1410,Math.ceil(nowMinutes()/30)*30),duration=30,allDay=false){
  if(state.tasks)return edit(null,null,save,blank(null,0,DAY,true,'task'));
  edit(null,day,save,blank(day,start,duration,allDay),()=>plan(day,start,state.items,save));
}
function go(day,mode=view.value){
  if(day < -25567 || day>=84371)return toast('Choose a date between 1900 and 2200.');
  state.day=day;state.mini=monthStart(day);view.value=mode;
  closeMini();render();
}
function step(k){
  go(view.value==='month'?monthMove(state.day,k):state.day+(view.value==='week'?7:1)*k);
}
$('#prev').onclick=()=>step(-1);
$('#next').onclick=()=>step(1);
$('#today').onclick=()=>{go(today());scrollNow()};
// A brief pass over the edge shouldn't open the month or interrupt dragging.
const edge=$('#month-edge'),menu=$('#menu');
let enterTimer,leaveTimer,pinned=false;
function clearTimers(){clearTimeout(enterTimer);clearTimeout(leaveTimer)}
function setMini(open){
  clearTimers();
  mini.inert=!open;
  mini.classList.toggle('pop',open);
  for(const control of [menu,edge])control.setAttribute('aria-expanded',open);
}
function closeMini(){pinned=false;setMini(false)}
function openMini(lock,pointerY){
  if(state.tasks||drag||$('dialog[open]')||$('#app').hidden)return;
  if(mini.inert){
    // Stay close to the pointer even when the edge is entered near the bottom.
    const rect=board.getBoundingClientRect();
    const y=(pointerY??rect.top)-rect.top-mini.offsetHeight/2;
    mini.style.top=Math.max(0,Math.min(y,rect.height-mini.offsetHeight))+'px';
  }
  pinned=lock;
  setMini(true);
}
function autoClose(){
  clearTimers();
  if(!pinned)leaveTimer=setTimeout(closeMini,320);
}
edge.onpointerenter=e=>{
  if(e.pointerType!=='mouse'||e.buttons||drag)return;
  clearTimers();
  if(mini.inert)enterTimer=setTimeout(()=>openMini(false,e.clientY),150);
};
edge.onpointerleave=autoClose;
mini.onpointerenter=clearTimers;
mini.onpointerleave=autoClose;
edge.onclick=menu.onclick=e=>{
  if(pinned)return closeMini();
  openMini(true);
  if(!e.detail)($('#dates .selected')||$('#dates button:not(.dim)'))?.focus();
};
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#mini,#menu,#month-edge'))closeMini();
});
document.addEventListener('focusin',e=>{
  if(!mini.inert&&!e.target.closest('#mini,#menu,#month-edge'))closeMini();
});
window.addEventListener('blur',closeMini);
window.addEventListener('resize',()=>{if(!pinned)closeMini();else mini.style.top='0'});
$('#mprev').onclick=()=>{state.mini=monthStart(state.mini,-1);miniMonth()};
$('#mnext').onclick=()=>{state.mini=monthStart(state.mini,1);miniMonth()};
view.onchange=()=>go(state.day);
$('#calendar').onclick=()=>{state.tasks=false;render()};
$('#tasks').onclick=()=>{closeMini();state.tasks=true;render()};
$('#create').onclick=()=>create();
function miniMonth(){
  $('#mini h2').textContent=fmt(state.mini,'MY');
  const first=weekStart(state.mini);
  const from=view.value==='week'?weekStart(state.day):state.day;
  $('#dates').innerHTML=['S','M','T','W','T','F','S'].map(d=>`<span>${d}</span>`).join('')+
    days(first,42).map(n=>{
      const sel=n===state.day?'selected':'';
      const current=n===today()?'today':'';
      const dim=monthStart(n)===state.mini?'':'dim';
      const inWeek=view.value==='week'&&n>=from&&n<from+7?'in-week':'';
      return `<button class="${sel} ${dim} ${current} ${inWeek}" aria-label="${iso(n)}" data-day="${n}"><b>${date(n).getUTCDate()}</b></button>`;
    }).join('');
}
$('#dates').onclick=e=>{const day=e.target.closest('button');if(day)go(+day.dataset.day,view.value==='month'?'day':view.value)};
function render(){
  if($('#app').hidden)return;
  $('#app').classList.toggle('task-mode',state.tasks);
  $('#calendar').setAttribute('aria-pressed',!state.tasks);
  $('#tasks').setAttribute('aria-pressed',state.tasks);
  $('#name').textContent=state.tasks?'Tasks':'Calendar';
  $('#list').hidden=!state.tasks;
  board.hidden=state.tasks;
  if(state.tasks)return taskList();
  updateHeading();
  miniMonth();
  const scroll=$('.hours');
  if(scroll)state.scroll=scroll.scrollTop;
  refs=[];
  const month=view.value==='month';
  board.className=view.value;
  const first=month?weekStart(monthStart(state.day)):view.value==='day'?state.day:weekStart(state.day);
  const count=month?Math.ceil((monthStart(state.day,1)-first)/7)*7:view.value==='week'?7:1;
  const data=segments(state.items,first,count);
  const ns=days(first,count);
  if(month)renderMonth(ns,data);else renderTime(ns,data);
}
function chip(x,timed=false){
  const {item,start,end,n}=x;
  const text=esc(item.title);
  const label=esc((item.allDay?'':clock(start)+' – '+clock(end)+' · ')+item.title);
  const idx=refs.push(x)-1;
  const pos=timed?`top:calc(${start/DAY*100}% + 1px);height:calc(${(end-start)/DAY*100}% - 2px);left:calc(${x.col/x.columns*100}% + 2px);width:calc(${100/x.columns}% - 4px)`:'';
  const size=!timed?'':end-start<30?'brief short':end-start<45?'short':'';
  const resize=timed&&(n-x.day)*DAY+item.start+item.duration===end;
  return `<button class="entry ${timed?'timed':''} ${item.done?'done':''} ${size}" style="${colorStyle(item.color)};${pos}" data-entry="${idx}" title="${text}" aria-label="${label}"><b>${text}</b>${resize?'<i class="resize"></i>':''}</button>`;
}
function renderMonth(ns,data){
  board.style.setProperty('--weeks',ns.length/7);
  board.innerHTML=`<div class="month-head">${ns.slice(0,7).map(n=>`<span>${fmt(n,'W')}</span>`).join('')}</div>
    <div class="month-grid">${ns.map((n,i)=>`<div data-cell="${n}" class="cell ${n===state.day?'selected':''} ${monthStart(n)===monthStart(state.day)?'':'dim'}">
      <button data-zoom="${n}" class="num ${n===today()?'today':''}">${date(n).getUTCDate()}</button>
      ${data[i].slice(0,3).map(x=>chip(x)).join('')}
      ${data[i].length>3?`<button class="more" data-zoom="${n}">+${data[i].length-3} more</button>`:''}
    </div>`).join('')}</div>`;
}
function renderTime(ns,data){
  const zone=new Intl.DateTimeFormat('en-US',{timeZoneName:'short'}).formatToParts(new Date()).find(t=>t.type==='timeZoneName')?.value;
  board.style.setProperty('--days',ns.map(n=>n===state.day?'minmax(0,var(--focus-width))':'minmax(0,1fr)').join(' '));
  const active=n=>(n===today()?'today ':'')+(n===state.day?'selected':'');
  board.innerHTML=`<div class="day-head row"><span class="zone" title="${Intl.DateTimeFormat().resolvedOptions().timeZone}">${zone||''}</span>${ns.map(n=>`<button data-zoom="${n}" class="day-name ${active(n)}" aria-pressed="${n===state.day}" title="${n===state.day?'Open day':'Select date'}"><span>${fmt(n,ns.length===1?'F':'W')}</span><b>${date(n).getUTCDate()}</b></button>`).join('')}</div>
  <div class="all-day row"><span>All day</span>${ns.map((n,i)=>`<div class="${active(n)}" data-cell="${n}">${data[i].filter(x=>x.item.allDay).map(x=>chip(x)).join('')}</div>`).join('')}</div>
  <div class="hours"><div class="row timeline">
    <div class="ruler">${days(1,23).map(h=>`<span data-hour="${h}" style="top:${100*h/24}%">${clock(h*60)}</span>`).join('')}<span id="now-label" hidden></span></div>
    ${ns.map((n,i)=>`<div class="track ${active(n)}" data-track="${n}">${lanes(data[i].filter(x=>!x.item.allDay)).map(x=>chip(x,true)).join('')}${n===today()?'<div id="now"></div>':''}</div>`).join('')}
  </div></div>`;
  tick();
  if(state.scroll==null)scrollNow();
  else $('.hours').scrollTop=state.scroll;
  alignRows();
}
function updateHeading(){
  const range=heading(state.day,view.value,innerWidth<=940);
  $('#range').innerHTML=esc(range).replace(/\b\d{4}\b/g,'<span>$&</span>');
}
matchMedia('(max-width:940px)').addEventListener('change',updateHeading);
function alignRows(){
  const scroll=$('.hours');
  if(!scroll)return;
  const gutter=scroll.offsetWidth-scroll.clientWidth;
  board.style.setProperty('--gutter',gutter+'px');
  const allDay=$('.all-day');
  allDay.style.paddingRight=Math.max(0,gutter-(allDay.offsetWidth-allDay.clientWidth))+'px';
}
new ResizeObserver(alignRows).observe(board);
function scrollNow(){
  const box=$('.hours');
  if(box)box.scrollTop=Math.max(0,nowMinutes()/DAY*$('.timeline').offsetHeight-box.clientHeight*.36);
}
function tick(){
  const line=$('#now');
  if(!line)return;
  const minute=nowMinutes(),label=$('#now-label');
  line.style.top=100*minute/DAY+'%';
  label.style.top='clamp(10px,'+line.style.top+',calc(100% - 10px))';
  label.textContent=clock(minute);
  label.hidden=false;
  for(const mark of all('.ruler [data-hour]'))mark.hidden=Math.abs(+mark.dataset.hour*60-minute)<16;
}
let lastToday=today();
setInterval(()=>{
  if(today()!==lastToday){
    lastToday=today();
    if(!drag)render();
  }
  tick();
},15000);
board.onclick=e=>{
  const hit=e.target.closest('[data-entry],[data-zoom],[data-cell],[data-track]');
  if(!hit||(suppress&&e.detail))return;
  const {entry,zoom,cell,track}=hit.dataset;
  if(entry!=null){const {item,n}=refs[entry];openEntry(item,n)}
  else if(zoom){
    const select=view.value==='week'&&+zoom!==state.day;
    go(+zoom,select?'week':'day');
    if(!e.detail)board.querySelector('.day-name.selected')?.focus({preventScroll:true});
  }
  else if(cell)create(+cell,0,DAY,true);
  else if(track)create(+track,pointerMinute(hit,e.clientY));
};

function taskList(){
  const tasks=state.items.filter(x=>x.kind==='task').sort((a,b)=>(a.day??Infinity)-(b.day??Infinity)||a.at.toMillis()-b.at.toMillis());
  for(const done of [false,true]){
    const list=tasks.filter(x=>x.done===done);
    if(done){
      $('#completed').hidden=!list.length;
      $('#completed summary').textContent='Completed ('+list.length+')';
    }
    $(done?'#completed div':'#todo').innerHTML=list.map(item=>`<div class="taskrow ${done?'done':''}" data-id="${item.id}"><button class="icon toggle" aria-label="${done?'Reopen':'Complete'} task">${done?svg('check'):''}</button><button class="tasktext">${esc(item.title)}${item.day!=null?`<small>${fmt(item.day,'SDY')}</small>`:''}</button><button class="icon remove" aria-label="Delete task">${svg('bin')}</button></div>`).join('');
  }
}
$('#quick').onsubmit=async e=>{
  e.preventDefault();
  const box=$('#quick input'),title=box.value.trim();if(!title){box.focus();return}
  box.disabled=true;
  if(await save([[null,{...blank(null,0,DAY,true,'task'),title}]],'Task added'))box.value='';
  box.disabled=false;box.focus();
};
$('#list').onclick=e=>{
  const row=e.target.closest('.taskrow');if(!row)return;
  const task=state.items.find(x=>x.id===row.dataset.id);
  if(e.target.closest('.toggle'))save([[task,{...task,done:!task.done}]],task.done?'Task reopened':'Task completed');
  else if(e.target.closest('.remove'))save([[task,null]],'Task deleted');
  else openEntry(task,task.day);
};
function search(){
  show('Search','<input type="search" id="term" aria-label="Search titles and notes" placeholder="Search titles and notes"><div class="matches"></div>');
  const term=$('#term');
  term.oninput=()=>{
    const q=term.value.trim().toLowerCase();
    const found=state.items.filter(x=>(x.title+' '+x.notes).toLowerCase().includes(q)).sort((a,b)=>(b.day||0)-(a.day||0));
    $('.matches').innerHTML=found.map((x,i)=>`<button data-match="${i}"><i style="background:${palette[x.color][1]}"></i>${esc(x.title)}<small>${x.day==null?'Task':fmt(x.day,'SDY')}</small></button>`).join('')||'<p>No matching events or tasks.</p>';
    $('.matches').onclick=e=>{
      const hit=e.target.closest('button');if(!hit)return;
      const x=found[hit.dataset.match];
      state.tasks=x.kind==='task';
      if(!state.tasks){state.scroll=null;go(x.day,'day');$('.hours').scrollTop=x.start/DAY*$('.timeline').offsetHeight-65}
      else render();
      openEntry(x,x.day);
    };
  };
  term.oninput();
}
$('#search').onclick=search;
document.addEventListener('keydown',e=>{
  if(modal.open||$('#app').hidden||e.target.matches('input,select,textarea,[contenteditable]'))return;
  if((e.ctrlKey||e.metaKey)&&e.key==='z'&&undo){e.preventDefault();undo();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='/'){e.preventDefault();search()}
  if(e.key==='Escape'){
    if(mini.contains(document.activeElement))menu.focus();
    closeMini();cancelDrag();
  }
  if(e.key==='c'){e.preventDefault();create()}
  if(state.tasks)return;
  if(e.key==='ArrowLeft')step(-1);
  if(e.key==='ArrowRight')step(1);
  if(e.key==='t')$('#today').click();
  if(['d','w','m'].includes(e.key))go(state.day,({d:'day',w:'week',m:'month'})[e.key]);
});

let suppress=false;
const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
// Keep the floating preview continuous. Only the time badge and the final drop
// use the quarter-hour grid. A simple click still creates a 30-minute event.
const quarter=15;
const snap=m=>Math.round(m/quarter)*quarter;
function minuteAt(track,y){
  const r=track.getBoundingClientRect();
  return clip((y-r.top)*DAY/r.height,0,DAY);
}
function pointerMinute(track,y){
  return Math.min(DAY-30,Math.floor(minuteAt(track,y)/30)*30);
}
function dragRange(d,minute,drop){
  const {seg,anchor}=d;
  const delta=minute-anchor;
  if(!seg){
    const from=Math.min(anchor,minute),to=Math.max(anchor,minute);
    if(!drop)return [from,to];
    // Either direction can select a single quarter, including at midnight.
    const a=clip(snap(anchor),delta<0?quarter:0,delta<0?DAY:DAY-quarter);
    return delta<0?[Math.min(a-quarter,snap(minute)),a]:[a,Math.max(a+quarter,snap(minute))];
  }
  const {start,end}=seg;
  if(d.resize){
    const edge=end+delta;
    const earliest=Math.min(end,(Math.floor(start/quarter)+1)*quarter);
    return [start,drop?clip(snap(edge),earliest,DAY):clip(edge,start+1,DAY)];
  }
  const raw=start+delta;
  // Preserve custom minutes on a horizontal move and always retain duration.
  const from=drop?(Math.abs(delta)<quarter/2?start:clip(snap(raw),0,DAY-quarter)):clip(raw,0,DAY-1);
  return [from,from+end-start];
}
function cancelDrag(){
  if(!drag)return;
  const d=drag;drag=null;
  clearTimeout(d.hold);cancelAnimationFrame(d.frame);
  d.ghost?.remove();d.badge?.remove();d.el?.classList.remove('moving');
  document.body.classList.remove('dragging','resizing');
  if(board.hasPointerCapture(d.pointer))board.releasePointerCapture(d.pointer);
}
function startDrag(d){
  suppress=true;
  board.setPointerCapture(d.pointer);
  document.body.classList.add(d.resize?'resizing':'dragging');
  d.el?.classList.add('moving');
  const ghost=d.ghost=document.createElement('div');
  ghost.className='ghost';
  ghost.style.cssText=colorStyle(d.seg?.item.color??6);
  ghost.textContent=d.seg?.item.title||'';
  ghost.setAttribute('aria-hidden','true');
  const badge=d.badge=document.createElement('div');
  badge.className='drag-time';
  d.timeline.append(ghost,badge);
  queuePreview();
}
function queuePreview(){
  if(!drag?.ghost||drag.frame)return;
  drag.frame=requestAnimationFrame(()=>{
    drag.frame=null;
    paintPreview(drag);
  });
}
function paintPreview(d,drop=false){
  const {track,seg,clientX:x,clientY:y}=d;
  const box=d.timeline.getBoundingClientRect(), r=track.getBoundingClientRect();
  const viewport=d.scroller.getBoundingClientRect();
  const moving=seg&&!d.resize;
  // The selected day is wider. Hit-test actual column edges, not a uniform grid.
  const target=moving?(d.tracks.find(t=>x<t.getBoundingClientRect().right)||d.tracks.at(-1)):track;
  const dest=drop?target.getBoundingClientRect():r;
  const minute=minuteAt(track,y);
  const [from,to]=dragRange(d,minute,true);
  const [top,bottom]=drop?[from,to]:dragRange(d,minute,false);
  const scale=r.height/DAY;
  const width=dest.width/(seg?.columns||1);
  const dx=moving&&!drop?x-d.x:0;
  const left=clip(dest.left-box.left+width*(seg?.col||0)+dx,d.rail,box.width-width);
  const height=Math.max(3,(Math.min(bottom,DAY)-top)*scale-2);
  d.ghost.style.width=(width-4)+'px';
  d.ghost.style.height=height+'px';
  d.ghost.style.transform='translate3d('+(left+2)+'px,'+(top*scale+1)+'px,0)';
  const label=clock(from)+' – '+clock(to);
  if(d.badge.textContent!==label)d.badge.textContent=label;
  const badgeX=clip(left+width/2,82,box.width-82);
  const badgeY=clip((d.resize||(!seg&&minute>=d.anchor)?bottom*scale+7:top*scale-34),viewport.top-box.top+4,viewport.bottom-box.top-32);
  d.badge.style.transform='translate3d('+badgeX+'px,'+badgeY+'px,0) translateX(-50%)';
  return {day:+target.dataset.track,from,to};
}
board.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||drag)return;
  suppress=false;
  if(busy)return;
  const track=e.target.closest('.track');if(!track)return;
  const el=e.target.closest('[data-entry]');
  const tracks=all('.track');
  const d=drag={track,el,seg:el?refs[el.dataset.entry]:null,tracks,
    timeline:$('.timeline'),scroller:$('.hours'),rail:$('.ruler').getBoundingClientRect().width,
    x:e.clientX,y:e.clientY,clientX:e.clientX,clientY:e.clientY,anchor:minuteAt(track,e.clientY),
    pointer:e.pointerId,resize:!!e.target.closest('.resize'),touch:e.pointerType==='touch'};
  // Let a normal swipe scroll. Holding briefly opts into touch dragging.
  if(d.touch)d.hold=setTimeout(()=>{if(drag===d)startDrag(d)},350);
};
board.addEventListener('touchmove',e=>{
  if(drag?.touch&&drag.ghost&&e.cancelable)e.preventDefault();
},{passive:false});
board.addEventListener('contextmenu',e=>{if(drag?.touch)e.preventDefault()});
board.addEventListener('scroll',queuePreview,true);
window.addEventListener('pointermove',e=>{
  const d=drag;if(!d||d.pointer!==e.pointerId)return;
  d.clientX=e.clientX;d.clientY=e.clientY;
  if(!d.ghost){
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<(d.touch?8:4))return;
    if(d.touch)return cancelDrag();
    startDrag(d);
  }
  queuePreview();
});
window.addEventListener('pointerup',async e=>{
  const d=drag;if(!d||d.pointer!==e.pointerId)return;
  if(!d.ghost)return cancelDrag();
  d.clientX=e.clientX;d.clientY=e.clientY;
  const {day,from,to}=paintPreview(d,true);
  if(!d.seg){cancelDrag();render();return create(day,from,to-from)}
  const {item,n,start,end}=d.seg;
  if(day===d.seg.day&&from===start&&to===end){cancelDrag();render();return}
  const moved=single(item,n);
  if(d.resize)moved.duration+=to-end;
  else{
    const minute=item.start+from-start;
    moved.day+=day-d.seg.day+Math.floor(minute/DAY);
    moved.start=(minute+DAY)%DAY;
  }
  // Keep the block at its destination until the transaction returns.
  const preview=d.ghost;d.ghost=null;cancelDrag();
  d.el.classList.add('moving');
  try{await save(change(item,n,moved),'Event updated')}
  catch(err){report(err)}
  finally{preview.remove();d.el.classList.remove('moving')}
});
board.addEventListener('lostpointercapture',e=>{
  if(e.target===board && drag?.pointer===e.pointerId)cancelDrag();
});
window.addEventListener('pointercancel',cancelDrag);
window.addEventListener('blur',cancelDrag);
window.addEventListener('resize',cancelDrag);
