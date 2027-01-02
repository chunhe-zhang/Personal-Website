// Dates are calendar days; time is the local wall-clock minute on that day.
// UTC arithmetic avoids a 23/25-hour day shifting future weekly occurrences.
export const DAY = 1440;
const MS = 86400000;
export const date = n => new Date(n * MS);
export const today = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS;
export const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const iso = n => date(n).toISOString().slice(0,10);
export const fromISO = s => s ? Date.parse(s + 'T00:00:00Z') / MS : null;
export const weekStart = n => n - date(n).getUTCDay();
export const monthStart = (n, offset=0) => Date.UTC(date(n).getUTCFullYear(), date(n).getUTCMonth()+offset, 1) / MS;
export function monthMove(n, offset) {
  return Math.min(monthStart(n,offset) + date(n).getUTCDate() - 1, monthStart(n,offset+1)-1);
}
export const days = (start,count) => Array.from({length:count},(_,i)=>start+i);
export const pad = n => String(n).padStart(2,'0');
export const timeInput = m => pad(Math.floor(m/60)%24)+':'+pad(m%60);
export const minutes = s => Number(s.slice(0,2))*60 + Number(s.slice(3,5));
export const clock = m => (Math.floor(m/60)%12||12)+(m%60?':'+pad(m%60):'')+(m%DAY<720?' AM':' PM');
const formats=new Map();
export function fmt(n, pattern) {
  if(!formats.has(pattern)) {
    const keys={D:['day','numeric'],W:['weekday','short'],F:['weekday','long'],M:['month','long'],S:['month','short'],Y:['year','numeric']};
    formats.set(pattern,new Intl.DateTimeFormat('en-US',{timeZone:'UTC',...Object.fromEntries([...pattern].map(k=>keys[k]))}));
  }
  return formats.get(pattern).format(date(n));
}
export function heading(n, view, short=false) {
  const a=weekStart(n), b=a+6;
  const mo=short?'S':'M';
  if(view==='day') return fmt(n,mo+'DY');
  if(view==='month'||monthStart(a)===monthStart(b)) return fmt(n,mo+'Y');
  return fmt(a,fmt(a,'Y')===fmt(b,'Y')?'S':'SY')+' – '+fmt(b,'SY');
}
export const palette=[
  ['Berry','#bf285e'],['Tangerine','#bf5011'],['Amber','#f2ab32'],['Olive','#bbcb47'],
  ['Basil','#188455'],['Teal','#007f7e'],['Ocean','#087bb6'],['Indigo','#4c5cbc'],
  ['Violet','#7047ab'],['Plum','#914e93'],['Grape','#9a359d'],['Graphite','#505d70'],['Slate','#9baabe']
];
// Preserve the stored palette indices, including the two grays.
export const colorStyle=i=>'--fill:'+palette[i][1]+';--text:'+([2,3,12].includes(i)?'#111926':'#fff');
export function blank(day,start=540,duration=30,allDay=false,kind='event') {
  return {title:'',kind,day,start,duration,allDay,done:false,notes:'',url:'',color:6,repeat:'none',until:null,skip:''};
}
export function occurs(event, day) {
  if(event.day===null || day<event.day || (event.until!==null && day>event.until))return false;
  if(event.skip && event.skip.split(',').includes(String(day)))return false;
  switch (event.repeat) {
    case 'daily': return true;
    case 'weekly': return (day-event.day)%7===0;
    case 'monthly': return date(day).getUTCDate()===date(event.day).getUTCDate();
    default: return day===event.day;
  }
}
// Split overnight events at midnight. Each segment keeps its original occurrence.
export function segments(items, first, count) {
  const result=days(first,count).map(()=>[]);
  for(const item of items) {
    if (item.day===null)continue;
    const extra=Math.floor((item.start+item.duration-1)/DAY);
    const last=item.repeat==='none'?Math.min(item.day,first+count-1):first+count-1;
    for(let n=Math.max(item.day,first-extra);n<=last;n++){
      if(!occurs(item,n))continue;
      for(let day=Math.max(n,first);day<=Math.min(n+extra,first+count-1);day++){
        const offset=(day-n)*DAY;
        result[day-first].push({item,n,day,start:Math.max(0,item.start-offset),end:Math.min(DAY,item.start+item.duration-offset)});
      }
    }
  }
  return result.map(list=>list.sort((a,b)=>Number(b.item.allDay)-Number(a.item.allDay)||a.start-b.start||b.end-a.end||a.item.title.localeCompare(b.item.title)));
}
export function lanes(list) {
  let group=[],ends=[],through=-1;
  function flush(){for(const x of group)x.columns=ends.length;group=[];ends=[];}
  for(const x of list){
    if(x.start>=through)flush();
    let col=ends.findIndex(end=>end<=x.start);
    if(col<0)col=ends.length;
    x.col=col;
    ends[col]=x.end;
    through=Math.max(through,x.end);
    group.push(x);
  }
  flush();
  return list;
}
export function single(item,day) {
  const {id,at,version,...data}=item;
  return {...data,day,repeat:'none',skip:'',until:null};
}
// One changed occurrence becomes an independent event; keep the series intact.
export function change(item, occurrence, replacement, series=false) {
  if(!item||series||item.repeat==='none')return [[item,replacement]];
  const skip=item.skip+occurrence+',';
  if(skip.length>4096)throw Error('This series has too many exceptions. Shorten it first.');
  return [[item,{...item,skip}],...(replacement?[[null,single(replacement,replacement.day)]]:[])];
}
