import {$,all,svg,icon,show,report,escapeText as esc} from './ui.js';
import {DAY,blank,change,clock,colorStyle,fmt,iso,fromISO,minutes,occurs,palette,single,timeInput} from './model.js?v=2';

const dayInput=(id,day,label,required=true)=>`<label>${label}<input id="${id}" type="date" min="1900-01-01" max="2200-12-31" value="${day==null?'':iso(day)}" ${required?'required':''}></label>`;
const time=(id,m,label)=>`<label>${label}<input type="time" id="${id}" value="${timeInput(m)}" required></label>`;
function colors(selected,rainbow=false){
  const values=palette.map(([name,paint],i)=>[name,paint,i]);
  if(rainbow)values.unshift(['Rainbow','conic-gradient(#d12f63,#fba823,#55be79,#127ca9,#7842b3,#d12f63)',-1]);
  return `<fieldset class="palette" aria-label="Color">${values.map(([name,paint,i])=>`<label style="${i<0?'--fill:'+paint:colorStyle(i)}" title="${name}"><input type="radio" name="color" value="${i}" aria-label="${name}" ${i===selected?'checked':''}>${svg('check')}</label>`).join('')}</fieldset>`;
}
const dayVal=id=>fromISO($('#'+id).value);
const timeVal=id=>minutes($('#'+id).value);
const color=()=>Number($('[name=color]:checked').value);
function validEnd(d){
  if(d.duration<=0)throw Error('Choose an end after the start.');
  if(d.day!=null && (d.day< -25567 || d.day>=84371))throw Error('Choose a date between 1900 and 2200.');
  if(d.duration>366*DAY)throw Error('Choose a duration of at most 366 days.');
  if(d.repeat!=='none' && d.duration>DAY)throw Error('Repeating events can last up to 24 hours.');
  if(d.until!=null && d.until<d.day)throw Error('The last repeat cannot precede the first date.');
}
export function edit(item,n,save,seed=null,batch=null,series=false){
  const repeated=item && item.repeat!=='none';
  const d=seed||(repeated&&!series?single(item,n):item);
  const task=d.kind==='task',kind=task?'task':'event';
  const end=d.start+d.duration;
  const tools=item?(task?'':icon('copy','Duplicate','duplicate'))+icon('bin','Delete','delete'):batch?'<button type="button" id="batch">'+svg('batch')+' Batch</button>':'';
  show(item?'Edit '+kind:'New '+kind,`<form id="details">
    ${repeated?`<label>Apply to<select id="scope"><option value="one">This event</option><option value="series" ${series?'selected':''}>Entire series</option></select></label>`:''}
    <input id="title" type="text" value="${esc(d.title)}" required maxlength="200" autocomplete="off" placeholder="Add a title" aria-label="Title">
    ${task?dayInput('date',d.day,'Due date (optional)',false):`
      <label class="check"><input id="allDay" type="checkbox" ${d.allDay?'checked':''}>All day</label>
      <div class="fields">${dayInput('date',d.day,'Starts')}${time('start',d.start,'Start time')}</div>
      <div class="fields">${dayInput('endDate',d.day+Math.floor((end-Number(d.allDay))/DAY),'Ends')}${time('end',end,'End time')}</div>
      ${!repeated||series?`<div class="fields"><label>Repeat<select id="repeat">
        <option value="none">Does not repeat</option><option value="daily">Daily</option>
        <option value="weekly">Weekly</option><option value="monthly">Monthly</option>
      </select></label>${dayInput('until',d.until,'Until (optional)',false)}</div>`:''}`}
    ${colors(d.color)}
    <textarea id="notes" rows="2" placeholder="Notes" maxlength="5000" aria-label="Notes">${esc(d.notes)}</textarea>
    <div class="linkbox"><input type="url" id="link" value="${esc(d.url)}" maxlength="2048" placeholder="https://   Add a link" aria-label="Link">
      <a id="visit" class="icon" hidden rel="noreferrer" target="_blank" aria-label="Open link">${svg('external')}</a></div>
    <div class="foot"><label class="check"><input id="done" type="checkbox" ${d.done?'checked':''}>Completed</label><button class="primary" type="submit">Save</button></div>
  </form>`,tools);
  const title=$('#title');title.focus();
  if(batch)$('#batch').onclick=batch;
  if(repeated)$('#scope').onchange=e=>edit(item,n,save,null,null,e.target.value==='series');
  function link(){
    const open=$('#visit');
    open.hidden=true;open.removeAttribute('href');
    const value=$('#link').value.trim();
    if(!value)return '';
    try{
      const u=new URL(value);
      if(u.protocol==='https:' && !u.username && !u.password && u.href.length<=2048){
        open.href=u.href;open.hidden=false;return u.href;
      }
    }catch{}
    return null;
  }
  $('#link').oninput=link;link();
  if(!task){
    const toggle=()=>{
      const allDay=$('#allDay').checked;
      for(const id of ['start','end']){
        $('#'+id).parentElement.hidden=allDay;
        $('#'+id).disabled=allDay;
      }
    };
    $('#allDay').onchange=()=>{
      const on=$('#allDay').checked;
      if(on&&timeVal('end')===0 && dayVal('endDate')>dayVal('date'))$('#endDate').value=iso(dayVal('endDate')-1);
      if(!on && timeVal('end')<=timeVal('start') && dayVal('date')===dayVal('endDate')){
        $('#start').value='09:00';$('#end').value='09:30';
      }
      toggle();
    };
    toggle();
    let original=d.day;
    $('#date').onchange=()=>{
      const v=dayVal('date');
      if(v==null)return;
      $('#endDate').value=iso(v+Math.max(0,dayVal('endDate')-original));original=v;
    };
    $('#start').onchange=()=>{
      if(!$('#start').value || dayVal('date')==null)return;
      const next=timeVal('start')+(d.allDay?30:d.duration);
      $('#end').value=timeInput(next);$('#endDate').value=iso(dayVal('date')+Math.floor(next/DAY));
    };
    if($('#repeat')){
      $('#repeat').value=d.repeat;
      $('#repeat').onchange=()=>$('#until').parentElement.hidden=$('#repeat').value==='none';
      $('#repeat').onchange();
    }
  }
  function read(){
    const value={...d,title:title.value.trim(),notes:$('#notes').value.trim(),url:link(),day:dayVal('date'),color:color(),done:$('#done').checked};
    if(!value.title)throw Error('Enter a title.');
    if(value.url===null)throw Error('Use a valid HTTPS link.');
    if(!task){
      value.allDay=$('#allDay').checked;
      value.start=value.allDay?0:timeVal('start');
      value.duration=(dayVal('endDate')-value.day)*DAY+(value.allDay?DAY:timeVal('end'))-value.start;
      value.repeat=$('#repeat')?.value||'none';
      value.until=value.repeat==='none'?null:dayVal('until');
      if(value.repeat==='none')value.skip='';
    }
    validEnd(value);
    return value;
  }
  $('#details').onsubmit=e=>{
    e.preventDefault();
    try{save(change(item,n,read(),series),task?'Task saved':'Event saved')}catch(err){report(err)}
  };
  if(item){
    $('#delete').onclick=()=>{
      if(series && !confirm('Delete this entire series?'))return;
      try{save(change(item,n,null,series),task?'Task deleted':'Event deleted')}catch(err){report(err)}
    };
    if(!task)$('#duplicate').onclick=()=>{
      try{const copy=single(read(),n);copy.done=false;edit(null,n,save,copy)}catch(err){report(err)}
    };
  }
}

export function plan(day,start,items,save){
  show('Plan a day',`<form id="batchForm">
    <div class="fields">${dayInput('date',day,'Date')}${time('start',start,'Start time')}</div>
    <label>Length per event<select id="duration">${[15,30,45,60,90,120].map(n=>`<option value="${n}" ${n===30?'selected':''}>${n} minutes</option>`).join('')}</select></label>
    <label>One event per line<textarea id="lines" rows="5" maxlength="20000" required placeholder="Enter titles or paste a list"></textarea></label>
    ${colors(-1,true)}
    <div class="foot"><span id="summary"></span><button class="primary">Create</button></div>
  </form>`, '<button id="copyDay">Copy day</button>');
  const lines=()=>$('#lines').value.split('\n').map(x=>x.trim()).filter(Boolean);
  $('#lines').focus();
  $('#batchForm').oninput=()=>{
    const size=lines().length, end=timeVal('start')+Number($('#duration').value)*size;
    $('#summary').textContent=size&&Number.isFinite(end)?size+' · ends '+clock(end)+(end>=DAY?' (+'+Math.floor(end/DAY)+'d)':''):'';
  };
  $('#batchForm').onsubmit=e=>{
    e.preventDefault();
    const titles=lines(),length=Number($('#duration').value),paint=color();
    if(!titles.length||titles.length>100||titles.some(t=>t.length>200))return report(Error('Use 1–100 titles, each up to 200 characters.'));
    const changes=titles.map((title,i)=>{
      const m=timeVal('start')+i*length;
      return [null,{...blank(dayVal('date')+Math.floor(m/DAY),m%DAY,length),title,color:paint<0?i%11:paint}];
    });
    save(changes,titles.length+' events created');
  };
  $('#copyDay').onclick=()=>{
    show('Copy a day',`<form id="copyForm">${dayInput('from',day-1,'From')}${dayInput('to',day,'To')}<p>Copy events starting on this date with their times and colors. Your original events will stay in place.</p><div class="foot"><button class="primary">Copy events</button></div></form>`);
    $('#copyForm').onsubmit=e=>{
      e.preventDefault();
      if(dayVal('from')===dayVal('to'))return report(Error('Choose two different days.'));
      const set=items.filter(x=>x.kind==='event' && occurs(x,dayVal('from')));
      if(!set.length)return report(Error('No events start on that day.'));
      save(set.map(x=>[null,{...single(x,dayVal('to')),done:false}]),set.length+' events copied');
    };
  };
}
