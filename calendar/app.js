import {$,all,svg,show,toast,report,modal,escapeText as esc} from './ui.js';
import {DAY,blank,change,clock,date,days,fmt,heading,iso,lanes,monthMove,monthStart,nowMinutes,palette,segments,single,today,weekStart} from './model.js';
import {edit,plan} from './forms.js';

const board=$('#board'), mini=$('#mini'), view=$('#view'), small=matchMedia('(max-width: 760px)');
const state={day:today(),mini:monthStart(today()),items:[],tasks:false,ready:false,scroll:null};
view.value=small.matches?'day':'week';
const paths=sessionStorage.getItem('cz-calendar-back');
const back=paths?.startsWith('/Personal-Website/')?paths:'../';
all('[data-back]').forEach(a=>a.href=back);
all('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));
all('.mark').forEach(el=>el.textContent=date(today()).getUTCDate());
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
  mini.classList.remove('pop');render();
}
function step(k){
  go(view.value==='month'?monthMove(state.day,k):state.day+(view.value==='week'?7:1)*k);
}
$('#prev').onclick=()=>step(-1);
$('#next').onclick=()=>step(1);
$('#today').onclick=()=>{go(today());scrollNow()};
$('#menu').onclick=()=>{
  if(small.matches)mini.classList.toggle('pop');
  else $('main').classList.toggle('wide');
};
$('#mprev').onclick=()=>{state.mini=monthStart(state.mini,-1);miniMonth()};
$('#mnext').onclick=()=>{state.mini=monthStart(state.mini,1);miniMonth()};
view.onchange=()=>go(state.day);
$('#calendar').onclick=()=>{state.tasks=false;render()};
$('#tasks').onclick=()=>{state.tasks=true;render()};
$('#create').onclick=()=>create();
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#mini,#menu'))mini.classList.remove('pop')});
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
  $('#range').textContent=heading(state.day,view.value,small.matches);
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
  const mark=item.kind==='task'?svg(item.done?'check':'task'):item.done?svg('check'):'';
  return `<button class="entry ${timed?'timed':''} ${item.done?'done':''} ${end-start<45?'short':''}" style="--fill:${palette[item.color][1]};${pos}" data-entry="${idx}" title="${label}" aria-label="${label}">${mark}<b>${text}</b>${timed?`<small>${clock(start)}${end-start>=45?' – '+clock(end):''}</small>`:''}${timed && (n-x.day)*DAY+item.start+item.duration===end?'<i class="resize"></i>':''}</button>`;
}
function renderMonth(ns,data){
  board.style.setProperty('--weeks',ns.length/7);
  board.innerHTML=`<div class="month-head">${ns.slice(0,7).map(n=>`<span>${fmt(n,'W')}</span>`).join('')}</div>
    <div class="month-grid">${ns.map((n,i)=>`<div data-cell="${n}" class="cell ${monthStart(n)===monthStart(state.day)?'':'dim'}">
      <button data-zoom="${n}" class="num ${n===today()?'today':''}">${date(n).getUTCDate()}</button>
      ${data[i].slice(0,3).map(x=>chip(x)).join('')}
      ${data[i].length>3?`<button class="more" data-zoom="${n}">+${data[i].length-3} more</button>`:''}
    </div>`).join('')}</div>`;
}
function renderTime(ns,data){
  const zone=new Intl.DateTimeFormat('en-US',{timeZoneName:'short'}).formatToParts(new Date()).find(t=>t.type==='timeZoneName')?.value;
  board.style.setProperty('--cols',ns.length);
  const active=n=>n===today()?'today':'';
  board.innerHTML=`<div class="day-head row"><span class="zone" title="${Intl.DateTimeFormat().resolvedOptions().timeZone}">${zone||''}</span>${ns.map(n=>`<button data-zoom="${n}" class="day-name ${active(n)}"><span>${fmt(n,ns.length===1?'F':'W')}</span><b>${date(n).getUTCDate()}</b></button>`).join('')}</div>
  <div class="all-day row"><span>All day</span>${ns.map((n,i)=>`<div data-cell="${n}">${data[i].filter(x=>x.item.allDay).map(x=>chip(x)).join('')}</div>`).join('')}</div>
  <div class="hours"><div class="row timeline">
    <div class="ruler">${days(1,23).map(h=>`<span style="top:${100*h/24}%">${clock(h*60)}</span>`).join('')}</div>
    ${ns.map((n,i)=>`<div class="track ${active(n)}" data-track="${n}">${lanes(data[i].filter(x=>!x.item.allDay)).map(x=>chip(x,true)).join('')}${n===today()?'<div id="now"></div>':''}</div>`).join('')}
  </div></div>`;
  tick();
  if(state.scroll==null)scrollNow();
  else $('.hours').scrollTop=state.scroll;
  const gutter=$('.hours').offsetWidth-$('.hours').clientWidth;
  board.style.setProperty('--gutter',gutter+'px');
}
function scrollNow(){
  const box=$('.hours');
  if(box)box.scrollTop=Math.max(0,nowMinutes()/DAY*$('.timeline').offsetHeight-box.clientHeight*.36);
}
function tick(){
  const line=$('#now');
  if(line)line.style.top=100*nowMinutes()/DAY+'%';
}
let lastToday=today();
setInterval(()=>{
  if(today()!==lastToday){
    lastToday=today();
    all('.mark').forEach(el=>el.textContent=date(lastToday).getUTCDate());
    if(!drag)render();
  }
  tick();
},15000);
board.onclick=e=>{
  const hit=e.target.closest('[data-entry],[data-zoom],[data-cell],[data-track]');
  if(!hit||suppress)return;
  const {entry,zoom,cell,track}=hit.dataset;
  if(entry!=null){const {item,n}=refs[entry];openEntry(item,n)}
  else if(zoom)go(+zoom,'day');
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
  if(e.key==='Escape'){mini.classList.remove('pop');cancelDrag()}
  if(e.key==='c'){e.preventDefault();create()}
  if(state.tasks)return;
  if(e.key==='ArrowLeft')step(-1);
  if(e.key==='ArrowRight')step(1);
  if(e.key==='t')$('#today').click();
  if(['d','w','m'].includes(e.key))go(state.day,({d:'day',w:'week',m:'month'})[e.key]);
});

let suppress=false;
const clip=(n,a,b)=>Math.max(a,Math.min(b,n));
function pointerMinute(track,y,increment=30){
  const r=track.getBoundingClientRect();
  return clip(Math.floor((y-r.top)/r.height*DAY/increment)*increment,0,DAY-increment);
}
function cancelDrag(){
  if(!drag)return;
  drag.ghost?.remove();drag.el?.classList.remove('moving');drag=null;
  document.body.classList.remove('dragging');
}
board.onpointerdown=e=>{
  if(e.button!==0||e.pointerType==='touch'||busy)return;
  const track=e.target.closest('.track');if(!track)return;
  const el=e.target.closest('[data-entry]');
  const seg=el?refs[el.dataset.entry]:null;
  const increment=e.shiftKey?15:30;
  drag={track,el,seg,increment,x:e.clientX,y:e.clientY,resize:!!e.target.closest('.resize'),start:pointerMinute(track,e.clientY,increment),pointer:e.pointerId};
};
window.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointer)return;
  const d=drag,{track,seg,increment:k}=d;
  if(!d.ghost){
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
    board.setPointerCapture(e.pointerId);
    document.body.classList.add('dragging');
    d.el?.classList.add('moving');
    d.ghost=document.createElement('div');d.ghost.className='ghost';
  }
  const dest=!seg||d.resize?track:all('.track').find(t=>{
    const rect=t.getBoundingClientRect();return e.clientX>=rect.left&&e.clientX<rect.right;
  })||track;
  const rect=dest.getBoundingClientRect();
  const delta=Math.round((e.clientY-d.y)*DAY/rect.height/k)*k;
  const y=clip(Math.round((e.clientY-rect.top)*DAY/rect.height/k)*k,0,DAY);
  let start,end;
  if(!seg){start=Math.min(d.start,y);end=Math.max(d.start+k,y)}
  else if(d.resize){start=seg.start;end=clip(y,start+Math.min(5,DAY-start),DAY)}
  else {start=clip(seg.start+delta,0,DAY-k);end=start+seg.end-seg.start}
  Object.assign(d,{day:+dest.dataset.track,from:start,to:end});
  d.ghost.style.cssText=`top:${start*100/DAY}%;height:${(Math.min(end,DAY)-start)*100/DAY}%;--fill:${palette[seg?.item.color??6][1]}`;
  d.ghost.textContent=clock(start)+' – '+clock(end);
  dest.append(d.ghost);
});
window.addEventListener('pointerup',e=>{
  const d=drag;if(!d||d.pointer!==e.pointerId)return;
  cancelDrag();
  if(!d.ghost)return;
  suppress=true;setTimeout(()=>suppress=false,0);
  render();
  if(!d.seg)return create(d.day,d.from,d.to-d.from);
  const {item,n,day,start,end}=d.seg;
  const moved=single(item,n);
  if(d.resize)moved.duration+=d.to-end;
  else{
    const minute=item.start+d.from-start;
    moved.day+=d.day-day+Math.floor(minute/DAY);
    moved.start=(minute+DAY)%DAY;
  }
  save(change(item,n,moved),'Event updated');
});
window.addEventListener('pointercancel',cancelDrag);
window.addEventListener('blur',cancelDrag);
