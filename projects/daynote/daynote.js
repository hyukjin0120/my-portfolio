(()=>{
'use strict';
const ICONS={book:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 3v18m3-13h5m-5 4h5"/>',settings:'<path d="m12 3 2 2 3-.2.8 2.9 2.4 1.8-1 2.8 1 2.8-2.4 1.8-.8 2.9-3-.2-2 2-2-2-3 .2-.8-2.9-2.4-1.8 1-2.8-1-2.8 2.4-1.8.8-2.9 3 .2Z"/><circle cx="12" cy="12.3" r="3"/>',print:'<path d="M6 9V3h12v6M6 17H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M6 14h12v7H6z"/><path d="M17 12h1"/>',left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',star:'<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2-4.5-4.4 6.3-.9Z"/>',check:'<path d="m5 12 4 4L19 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-9 3v5m-2.5-2.5h5"/>',edit:'<path d="m14 5 5 5M4 20l5-1L21 7l-5-5L4 14Z"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',upload:'<path d="M12 16V4m-4 4 4-4 4 4M4 16v5h16v-5"/>',file:'<path d="M14 3H5v18h14V8Zm0 0v5h5M8 13h8m-8 4h8"/>'};
const $=id=>document.getElementById(id);
const svg=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||''}</svg>`;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=x=>JSON.parse(JSON.stringify(x)),KEY='mph.portfolio.v1.daynote.planner',UNLINKED='__unlinked__';
const uid=()=>globalThis.crypto?.randomUUID?.()||('item_'+Date.now().toString(36)+Math.random().toString(36).slice(2));
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function validDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&s<='9998-12-31'&&!Number.isNaN(new Date(s+'T12:00:00Z').getTime())&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;}
function shiftDay(s,n){const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function weekday(s){return new Date(s+'T12:00:00Z').getUTCDay();}
function weekStart(s){return shiftDay(s,-((weekday(s)+6)%7));}
function shiftMonth(s,n){const d=new Date(s.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7);}
const minutes=n=>Math.max(0,Math.min(1440,Math.round(Number(n)||0)));
function duration(n,html=false){const h=Math.floor(n/60),m=n%60;if(html)return h?`${h}<small>시간${m?' '+m+'분':''}</small>`:`${m}<small>분</small>`;return h?`${h}시간${m?' '+m+'분':''}`:`${m}분`;}
function compact(n){return n>=60?`${Math.floor(n/60)}h${n%60?String(n%60).padStart(2,'0'):''}`:`${n}m`;}
function normalizeLegacy(input){
 if(!isObject(input)||![1,2].includes(input.version)||!isObject(input.settings)||!isObject(input.days))throw new Error('DAYNOTE 데이터 형식을 확인해 주세요.');
 const out=clone(input),old=out.version===1,s=out.settings;
 if(!Array.isArray(s.categories)||s.categories.length>200)throw new Error('구분 설정을 확인해 주세요.');
 const validDefinition=c=>isObject(c)&&typeof c.id==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(c.id)&&![UNLINKED,'__proto__','constructor','prototype'].includes(c.id)&&typeof c.name==='string'&&c.name.trim().length>0&&c.name.length<=40&&/^#[0-9a-f]{6}$/i.test(c.color)&&(c.archived===undefined||typeof c.archived==='boolean');
 if(s.categories.some(c=>!validDefinition(c))||new Set(s.categories.map(c=>c.id)).size!==s.categories.length)throw new Error('구분 형식이 올바르지 않아요.');
 const catIds=new Set(s.categories.map(c=>c.id));
 if(old){s.checklists=s.categories.map(c=>({id:'cl_'+c.id,name:c.name,color:c.color}));s.categories.forEach(c=>c.checklistId='cl_'+c.id);}
 if(!Array.isArray(s.checklists)||s.checklists.length>120||s.checklists.some(c=>!validDefinition(c))||new Set(s.checklists.map(c=>c.id)).size!==s.checklists.length)throw new Error('체크리스트 설정을 확인해 주세요.');
 const labelIds=new Set(s.checklists.map(c=>c.id));
 for(const c of s.categories)if(c.checklistId!=null&&!labelIds.has(c.checklistId))throw new Error('구분의 기본 체크리스트를 확인해 주세요.');
 for(const [date,d]of Object.entries(out.days)){
  if(!validDate(date)||!isObject(d)||!Array.isArray(d.tasks)||d.tasks.length>10000)throw new Error('날짜별 할 일 기록을 확인해 주세요.');
  if(new Set(d.tasks.map(t=>t?.id)).size!==d.tasks.length)throw new Error('할 일 ID가 중복되어 있어요.');
  if(old){if(d.checks!==undefined)d.legacyChecks=clone(d.checks);d.checks={};}
  if(!isObject(d.checks))throw new Error('체크리스트 기록을 확인해 주세요.');
  for(const t of d.tasks){
   if(!isObject(t)||typeof t.id!=='string'||t.id.length>150||!catIds.has(t.category)||typeof t.text!=='string'||t.text.length>500||typeof t.done!=='boolean'||typeof t.priority!=='boolean'||!Number.isInteger(t.minutes)||t.minutes<0||t.minutes>1440)throw new Error('할 일 형식이 올바르지 않아요.');
   if(old){t.actualMinutes=0;t.checklistId='cl_'+t.category;}
   if(!Number.isInteger(t.actualMinutes)||t.actualMinutes<0||t.actualMinutes>1440||(t.checklistId!=null&&!labelIds.has(t.checklistId))||(t.movedTo!==undefined&&!validDate(t.movedTo)))throw new Error('실제 시간과 라벨을 확인해 주세요.');
  }
  if(d.tasks.filter(t=>t.priority&&!t.movedTo).length>3)throw new Error('중요한 일은 하루에 3개까지예요.');
  if(old&&d.slots!==undefined){
   if(!isObject(d.slots))throw new Error('이전 시간 기록을 확인해 주세요.');
   for(const [slot,cat]of Object.entries(d.slots)){
    if(!/^\d{1,3}$/.test(slot)||Number(slot)>173||!catIds.has(cat))throw new Error('이전 시간 기록 형식이 올바르지 않아요.');
    const id='cl_'+cat;d.checks[id]??={checked:false,extraMinutes:0};d.checks[id].extraMinutes+=10;
   }
   if(Object.keys(d.slots).length)d.migratedTimeRecord=true;
  }
  for(const [id,c]of Object.entries(d.checks))if(!labelIds.has(id)||!isObject(c)||typeof c.checked!=='boolean'||!Number.isInteger(c.extraMinutes)||c.extraMinutes<0||c.extraMinutes>2880)throw new Error('체크리스트 시간 기록이 올바르지 않아요.');
 }
 out.version=2;return out;
}
const blankDay=()=>({tasks:[],checks:{},checklistItems:[],timeRecords:[],skippedRepeats:[]});
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,150}$/.test(x)&&!['__proto__','constructor','prototype',UNLINKED].includes(x);
const integer=(n,max=1440)=>Number.isInteger(n)&&n>=0&&n<=max;
const clockMinutes=s=>typeof s==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
function recordMinutes(r){return recordEnd(r)-recordStart(r);}
function taskMinutes(t,d){return (t.manualMinutes||0)+(d?.timeRecords||[]).filter(r=>r.taskId===t.id).reduce((n,r)=>n+recordMinutes(r),0);}
function normalizeV3(input){
 if(!isObject(input)||![1,2,3].includes(input.version)||!isObject(input.settings)||!isObject(input.days))throw new Error('DAYNOTE 데이터 형식을 확인해 주세요.');
 const originalVersion=input.version,out=originalVersion<3?normalizeLegacy(input):clone(input),s=out.settings;
 const validDefinition=c=>isObject(c)&&safeId(c.id)&&typeof c.name==='string'&&c.name.trim().length>0&&c.name.length<=40&&/^#[0-9a-f]{6}$/i.test(c.color)&&(c.archived===undefined||typeof c.archived==='boolean');
 for(const [kind,limit]of [['categories',200],['checklists',120]])if(!Array.isArray(s[kind])||s[kind].length>limit||s[kind].some(c=>!validDefinition(c))||new Set(s[kind].map(c=>c.id)).size!==s[kind].length)throw new Error('목록 설정을 확인해 주세요.');
 const catIds=new Set(s.categories.map(c=>c.id)),labelIds=new Set(s.checklists.map(l=>l.id));
 for(const c of s.categories)if(c.checklistId!=null&&!labelIds.has(c.checklistId))throw new Error('구분의 기본 라벨을 확인해 주세요.');
 out.recurringTasks??=[];
 if(!Array.isArray(out.recurringTasks)||out.recurringTasks.length>2000||new Set(out.recurringTasks.map(r=>r?.id)).size!==out.recurringTasks.length)throw new Error('요일 고정 설정을 확인해 주세요.');
 for(const r of out.recurringTasks)if(!isObject(r)||!safeId(r.id)||typeof r.text!=='string'||!r.text.trim()||r.text.length>500||!catIds.has(r.category)||(r.checklistId!=null&&!labelIds.has(r.checklistId))||!integer(r.minutes)||!validDate(r.startDate)||(r.endDate!=null&&!validDate(r.endDate))||!Array.isArray(r.weekdays)||r.weekdays.length<1||r.weekdays.length>7||r.weekdays.some(n=>!Number.isInteger(n)||n<0||n>6)||new Set(r.weekdays).size!==r.weekdays.length)throw new Error('요일 고정 형식이 올바르지 않아요.');
 const ruleIds=new Set(out.recurringTasks.map(r=>r.id));
 for(const [date,d]of Object.entries(out.days)){
  if(!validDate(date)||!isObject(d)||!Array.isArray(d.tasks)||d.tasks.length>10000||!isObject(d.checks))throw new Error('날짜별 기록을 확인해 주세요.');
  d.checklistItems??=[];d.timeRecords??=[];d.skippedRepeats??=[];
  if(originalVersion<3){
   d.tasks.forEach(t=>t.manualMinutes=t.actualMinutes||0);
   for(const [id,c]of Object.entries(d.checks))if(c.checked)d.checklistItems.push({id:uid(),text:s.checklists.find(l=>l.id===id)?.name||'이전 체크리스트',done:true});
  }
  if(!Array.isArray(d.checklistItems)||d.checklistItems.length>1000||!Array.isArray(d.timeRecords)||d.timeRecords.length>2000||!Array.isArray(d.skippedRepeats)||d.skippedRepeats.some(id=>!safeId(id)))throw new Error('체크리스트와 시간기록을 확인해 주세요.');
  if(new Set(d.tasks.map(t=>t?.id)).size!==d.tasks.length||new Set(d.checklistItems.map(c=>c?.id)).size!==d.checklistItems.length||new Set(d.timeRecords.map(r=>r?.id)).size!==d.timeRecords.length)throw new Error('기록 ID가 중복되어 있어요.');
  for(const t of d.tasks)if((t.catalogDefault!==undefined&&typeof t.catalogDefault!=='boolean')||!isObject(t)||!safeId(t.id)||!catIds.has(t.category)||typeof t.text!=='string'||t.text.length>500||typeof t.done!=='boolean'||typeof t.priority!=='boolean'||!integer(t.minutes)||!integer(t.manualMinutes||0)||(t.checklistId!=null&&!labelIds.has(t.checklistId))||(t.movedTo!==undefined&&!validDate(t.movedTo))||(t.recurringId!=null&&!ruleIds.has(t.recurringId)))throw new Error('할 일 기록이 올바르지 않아요.');
  if(d.tasks.filter(t=>t.priority&&!t.movedTo).length>3)throw new Error('중요한 일은 하루에 3개까지예요.');
  const taskIds=new Set(d.tasks.map(t=>t.id));
  for(const r of d.timeRecords)if(!isObject(r)||!safeId(r.id)||!taskIds.has(r.taskId)||typeof r.nextDay!=='boolean'||!Number.isFinite(recordMinutes(r))||recordMinutes(r)<=0||recordMinutes(r)>1440)throw new Error('시작·종료 시간이 올바르지 않아요.');
  for(const c of d.checklistItems)if(!isObject(c)||!safeId(c.id)||typeof c.text!=='string'||!c.text.trim()||c.text.length>500||typeof c.done!=='boolean')throw new Error('체크리스트 항목을 확인해 주세요.');
  for(const [id,c]of Object.entries(d.checks))if(!labelIds.has(id)||!isObject(c)||typeof c.checked!=='boolean'||!integer(c.extraMinutes,2880))throw new Error('이전 시간기록을 확인해 주세요.');
  d.tasks.forEach(t=>t.actualMinutes=taskMinutes(t,d));
 }
 out.version=3;return out;
}
const TASK_COLORS=['#739bc6','#a28bc0','#69a88e','#c99b5d','#cb8291','#69a9b3','#a6a365','#ba8b6f','#858bc0','#77aa68','#c58fba','#b5a47b'];
let selectedPaintTaskId=null,eraseMode=false,paintStroke=null;
function taskColorAt(n){if(n<TASK_COLORS.length)return TASK_COLORS[n];const hue=(n*137.508)%360,s=.38,l=.61,c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((hue/60)%2-1)),m=l-c/2;const a=hue<60?[c,x,0]:hue<120?[x,c,0]:hue<180?[0,c,x]:hue<240?[0,x,c]:hue<300?[x,0,c]:[c,0,x];return '#'+a.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');}
function upgradeTaskIdentity(out,oldVersion){
 const colors=new Map();
 const assign=item=>{if(oldVersion>=4&&(!safeId(item.trackId)||!/^#[0-9a-f]{6}$/i.test(item.color)))throw new Error('할 일의 색상과 연결 정보를 확인해 주세요.');item.trackId||=item.id;item.color=oldVersion>=4?item.color:(colors.get(item.trackId)||taskColorAt(colors.size));colors.set(item.trackId,item.color);};
 for(const r of out.recurringTasks)assign(r);
 for(const [date,d]of Object.entries(out.days)){
  for(const t of d.tasks){t.trackId||=out.recurringTasks.find(r=>r.id===t.recurringId)?.trackId||t.originTaskId||t.id;assign(t);}
  if(oldVersion<4)for(const [id,check]of Object.entries(d.checks))if(check.extraMinutes>0){
   let amount=check.extraMinutes,index=0;while(amount>0){const n=Math.min(1440,amount),taskId=uid(),t={id:taskId,trackId:taskId,category:out.settings.categories[0]?.id,checklistId:null,text:(out.settings.checklists.find(l=>l.id===id)?.name||'이전 활동')+' · 이전 시간'+(index?' '+(index+1):''),minutes:0,manualMinutes:n,actualMinutes:n,done:false,priority:false};if(!t.category){out.settings.categories.push({id:'all',name:'할 일',color:'#739bc6',checklistId:null});t.category='all';}assign(t);d.tasks.push(t);amount-=n;index++;}check.extraMinutes=0;
  }
  if(d.tasks.length>10000)throw new Error('하루 할 일은 1,000개까지 이어받을 수 있어요.');
 }
 out.version=4;return out;
}
function normalizeV4(input){if(!isObject(input)||![1,2,3,4].includes(input.version))throw new Error('DAYNOTE 데이터 형식을 확인해 주세요.');return upgradeTaskIdentity(normalizeV3(input.version===4?{...input,version:3}:input),input.version);}
function clockDuration(n){return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
function timePair(actual,target){return clockDuration(actual)+' / '+(target>0?clockDuration(target):'—');}
function goalPercent(actual,target){return target>0?Math.round(actual/target*100):null;}
function syncFutureField(task,field){registerDefinition(task);if(field==='text'&&task.text.trim())updateDefinition(task.trackId,{name:task.text});if(field==='minutes')updateDefinition(task.trackId,{minutes:task.minutes});}
function setTaskColor(task,color){registerDefinition(task);updateDefinition(task.trackId,{color});}
function slotClock(n){return String(Math.floor((n%1440)/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
function visibleIntervals(){
 const intervals=[],d=day();for(const r of d.timeRecords)intervals.push({start:recordStart(r),end:recordEnd(r),task:d.tasks.find(t=>t.id===r.taskId),incoming:false,record:r});
 for(const offset of [-1,1]){const date=shiftDay(selectedDay,offset),neighbor=db().days[date];for(const r of neighbor?.timeRecords||[])intervals.push({start:recordStart(r)+offset*1440,end:recordEnd(r)+offset*1440,task:neighbor.tasks.find(t=>t.id===r.taskId),incoming:true,originLabel:date+' 기록',record:r});}
 return intervals.filter(r=>plannerOverlap(r.start,r.end)>0);
}
function renderTenMinute(){
 const d=day(),tasks=d.tasks;
 if(!tasks.some(t=>t.id===selectedPaintTaskId))selectedPaintTaskId=tasks[0]?.id||null;
 $('paintTaskList').innerHTML=tasks.length?tasks.map(t=>`<button class="paint-task ${!eraseMode&&selectedPaintTaskId===t.id?'active':''}" style="${tintStyle(t.color)}" data-paint-task="${esc(t.id)}" aria-pressed="${!eraseMode&&selectedPaintTaskId===t.id}"><i class="label-dot" style="--color:${t.color}"></i><span>${esc(t.text||'제목 없는 할 일')}</span><small>${timePair(taskMinutes(t,d),t.movedTo?0:t.minutes)}</small></button>`).join(''):'<p class="empty-message">위에서 할 일을 추가한 뒤, 기록할 할 일을 선택하세요.</p>';
 $('eraseSlots').classList.toggle('active',eraseMode);$('eraseSlots').setAttribute('aria-pressed',String(eraseMode));const selected=tasks.find(t=>t.id===selectedPaintTaskId);$('paintSelection').textContent=eraseMode?'지우개 선택됨':selected?'선택: '+selected.text:'할 일을 먼저 추가하세요';
 const intervals=visibleIntervals();$('tenMinuteGrid').innerHTML=dayGridMarkup(intervals,false);
 const total=d.timeRecords.reduce((sum,r)=>sum+recordMinutes(r),0),outside=plannerOutside(d.timeRecords);$('recordedTotal').textContent=duration(total)+' 기록';$('gridDayNote').textContent='06:00–03:00 · 한 칸 = 10분'+(outside?' · 표시 범위 밖 '+duration(outside)+'은 구간 목록에 보관돼요.':'')+(intervals.some(r=>r.incoming)?' · ↳ 다른 날짜의 기록은 원래 날짜의 합계에 포함돼요.':'');
}
function rangesForSlots(slots){const sorted=[...slots].sort((a,b)=>a-b),ranges=[];for(const index of sorted){const last=ranges.at(-1),start=index*10;if(last&&last[1]===start)last[1]+=10;else ranges.push([start,start+10]);}return ranges;}
function paintSlots(slots,taskId,eraseTaskId=selectedPaintTaskId){
 if(!slots.size)return;const d=day(),ownerId=taskId||eraseTaskId,task=d.tasks.find(t=>t.id===ownerId);if(!task){toast('기록하거나 지울 할 일을 먼저 선택하세요.');renderTenMinute();return;}
 const ranges=rangesForSlots(slots),intervals=visibleIntervals().filter(x=>taskId||x.task?.id===eraseTaskId);
 if(intervals.some(x=>x.incoming&&ranges.some(([a,b])=>a<x.end&&b>x.start))){toast('전날에서 이어진 시간은 전날의 구간 목록에서 수정해 주세요.');renderTenMinute();return;}
 const make=(a,b,owner,id=uid())=>({id,taskId:owner,start:slotClock(a),end:slotClock(b),startDayOffset:Math.floor(a/1440),nextDay:b>=1440}),next=[];
 for(const r of d.timeRecords){if(!taskId&&r.taskId!==eraseTaskId){next.push(r);continue;}const a=recordStart(r),b=a+recordMinutes(r),pieces=subtractBusy(a,b,ranges);if(pieces.length===1&&pieces[0][0]===a&&pieces[0][1]===b)next.push(r);else pieces.forEach(([start,end],i)=>next.push(make(start,end,r.taskId,i?uid():r.id)));}
 if(taskId)for(const [a,b]of ranges)next.push(make(a,b,taskId));
 if(!taskId){const before=d.timeRecords.filter(r=>r.taskId===eraseTaskId).reduce((sum,r)=>sum+recordMinutes(r),0),after=next.filter(r=>r.taskId===eraseTaskId).reduce((sum,r)=>sum+recordMinutes(r),0);if(before===after){renderTenMinute();return;}}
 next.sort((a,b)=>recordStart(a)-recordStart(b));const merged=[];for(const r of next){const last=merged.at(-1);if(last&&r.taskId===ownerId&&last.taskId===r.taskId&&recordEnd(last)===recordStart(r)&&recordEnd(r)-recordStart(last)<=1440){last.end=r.end;last.nextDay=r.nextDay;}else merged.push({...r});}
 if(merged.length>2000){toast('오늘의 시간기록이 많아요.');return;}setUndo(taskId?'10분 시간표를 기록했어요.':'선택한 할 일의 시간만 지웠어요.');d.timeRecords=merged;resetRecordForm();renderTasks();renderTimeRecords();refreshSummaries();save();
}
function previewPaint(slot){
 if(!paintStroke)return;paintStroke.first??=paintStroke.last;const a=Math.min(slot,paintStroke.first),b=Math.max(slot,paintStroke.first),grid=$('tenMinuteGrid');paintStroke.slots=new Set();grid.querySelectorAll('.paint-preview,.erase-preview').forEach(e=>e.classList.remove('paint-preview','erase-preview'));
 for(let i=a;i<=b;i++){paintStroke.slots.add(i);const cell=grid.querySelector(`[data-slot="${i}"]`);if(!cell)continue;if(paintStroke.taskId){cell.classList.add('paint-preview');cell.style.setProperty('--preview-color',day().tasks.find(t=>t.id===paintStroke.taskId)?.color||'#739bc6');}else if(cell.dataset.owner.split(',').includes(paintStroke.eraseTaskId))cell.classList.add('erase-preview');}paintStroke.last=slot;
}
function initTenMinute(){
 $('paintTaskList').onclick=e=>{const b=e.target.closest('[data-paint-task]');if(!b)return;selectedPaintTaskId=b.dataset.paintTask;eraseMode=false;renderTenMinute();};$('eraseSlots').onclick=()=>{eraseMode=!eraseMode;renderTenMinute();};
 const grid=$('tenMinuteGrid');
 grid.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-slot]');if(!b||e.button!==0)return;if(!selectedPaintTaskId){toast('기록하거나 지울 할 일을 먼저 선택하세요.');return;}const erasing=eraseMode||b.classList.contains('filled');e.preventDefault();paintStroke={pointerId:e.pointerId,slots:new Set(),last:Number(b.dataset.slot),taskId:erasing?null:selectedPaintTaskId,eraseTaskId:selectedPaintTaskId};grid.setPointerCapture?.(e.pointerId);previewPaint(Number(b.dataset.slot));});
 grid.addEventListener('pointermove',e=>{if(!paintStroke||e.pointerId!==paintStroke.pointerId)return;const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]');if(b&&grid.contains(b))previewPaint(Number(b.dataset.slot));});
 grid.addEventListener('pointerup',e=>{if(!paintStroke||e.pointerId!==paintStroke.pointerId)return;const stroke=paintStroke;paintStroke=null;grid.releasePointerCapture?.(e.pointerId);paintSlots(stroke.slots,stroke.taskId,stroke.eraseTaskId);});grid.addEventListener('pointercancel',()=>{paintStroke=null;renderTenMinute();});
 grid.addEventListener('click',e=>{const b=e.target.closest('[data-slot]');if(b&&e.detail===0)paintSlots(new Set([Number(b.dataset.slot)]),eraseMode||b.classList.contains('filled')?null:selectedPaintTaskId,selectedPaintTaskId);});
}

let baselineSelectedTrackId=null,baselineEraseMode=false,baselineStroke=null,baselineDays=[],baselineContext=null,editingBaselineId=null,pairEditorState=null;
function emptyBaselineWeek(){return Object.fromEntries(Array.from({length:7},(_,n)=>[String(n),[]]));}
function upgradePlannerV5(out,oldVersion){
 const s=out.settings;
 if(oldVersion<5){
  const definitions=new Map();
  for(const date of Object.keys(out.days).sort())for(const t of out.days[date].tasks)definitions.set(t.trackId,{id:t.trackId,name:t.text||'제목 없는 할 일',color:t.color,minutes:t.minutes,archived:false});
  for(const r of out.recurringTasks)if(!r.endDate||!definitions.has(r.trackId))definitions.set(r.trackId,{id:r.trackId,name:r.text,color:r.color,minutes:r.minutes,archived:false});
  s.taskCatalog=[...definitions.values()];out.baselineWeek=emptyBaselineWeek();
 }
 if(!Array.isArray(s.taskCatalog)||s.taskCatalog.length>10000||new Set(s.taskCatalog.map(d=>d?.id)).size!==s.taskCatalog.length)throw new Error('할 일·라벨 목록을 확인해 주세요.');
 const definitions=new Map();
 for(const d of s.taskCatalog){if(!isObject(d)||!safeId(d.id)||typeof d.name!=='string'||!d.name.trim()||d.name.length>500||!/^#[0-9a-f]{6}$/i.test(d.color)||!integer(d.minutes)||typeof d.archived!=='boolean')throw new Error('할 일·라벨 연결 정보가 올바르지 않아요.');definitions.set(d.id,d);}
 for(const r of out.recurringTasks){const def=definitions.get(r.trackId);if(!def)throw new Error('고정 할 일의 라벨을 확인해 주세요.');r.text=def.name;r.color=def.color;}
 for(const d of Object.values(out.days)){
  for(const t of d.tasks){const def=definitions.get(t.trackId);if(!def)throw new Error('할 일의 라벨을 확인해 주세요.');t.text=def.name;t.color=def.color;}
  d.copiedFromPrevious??=[];
  if(!Array.isArray(d.copiedFromPrevious)||d.copiedFromPrevious.length>2000||d.copiedFromPrevious.some(c=>!isObject(c)||!validDate(c.date)||!safeId(c.sourceTaskId)||!safeId(c.targetTaskId)||!integer(c.manualMinutes)))throw new Error('전날에서 가져온 기록을 확인해 주세요.');
 }
 if(!isObject(out.baselineWeek)||Object.keys(out.baselineWeek).some(k=>!/^[0-6]$/.test(k)))throw new Error('요일별 기준 계획표를 확인해 주세요.');
 for(let n=0;n<7;n++){
  const list=out.baselineWeek[n];if(!Array.isArray(list)||list.length>2000||new Set(list.map(r=>r?.id)).size!==list.length)throw new Error('기준 계획표 목록을 확인해 주세요.');
  for(const r of list)if(!isObject(r)||!safeId(r.id)||!definitions.has(r.trackId)||typeof r.nextDay!=='boolean'||!Number.isFinite(recordMinutes(r))||recordMinutes(r)<=0||recordMinutes(r)>1440)throw new Error('기준 계획표의 할 일과 시간을 확인해 주세요.');
 }
 validateBaselineWeek(out.baselineWeek);out.version=5;return out;
}
function normalizeV5(input){if(!isObject(input)||![1,2,3,4,5].includes(input.version))throw new Error('DAYNOTE 데이터 형식을 확인해 주세요.');return upgradePlannerV5(normalizeV4(input.version===5?{...input,version:4}:input),input.version);}
function taskIsPlanned(t,d){return !t.catalogDefault||t.minutes>0||t.done||t.priority||!!t.movedTo||taskMinutes(t,d)>0;}
function taskRepeatRule(t){const own=ruleFor(t.recurringId);if(own&&selectedDay>=own.startDate&&(!own.endDate||own.endDate>=selectedDay))return own;return db().recurringTasks.slice().reverse().find(r=>r.trackId===t.trackId&&selectedDay>=r.startDate&&(!r.endDate||r.endDate>=selectedDay));}
function requestDeletePair(trackId){
 const def=definitionFor(trackId);if(!def)return;
 const tasks=Object.values(db().days).flatMap(d=>d.tasks).filter(t=>t.trackId===trackId),taskIds=new Set(tasks.map(t=>t.id)),records=Object.values(db().days).reduce((n,d)=>n+d.timeRecords.filter(r=>taskIds.has(r.taskId)).length,0),baselines=Object.values(db().baselineWeek).flat().filter(r=>r.trackId===trackId).length;
 confirmAction('할 일과 라벨을 함께 삭제할까요?',`‘${def.name}’의 할 일·달력 라벨과 모든 날짜의 연결 항목을 함께 삭제합니다.${records?' 시간기록 '+records+'개도 삭제됩니다.':''}${baselines?' 기준 시간 '+baselines+'개도 삭제됩니다.':''} 요일 반복 설정도 해제됩니다. 삭제 직후 ‘되돌리기’로 복원할 수 있어요.`,()=>{
  setUndo('할 일·라벨과 연결된 반복 설정·시간을 함께 삭제했어요.');const source=db(),ruleIds=new Set(source.recurringTasks.filter(r=>r.trackId===trackId).map(r=>r.id));
  source.settings.weeklyGroups=weeklyGroups().map(g=>({...g,memberIds:g.memberIds.filter(id=>id!==trackId)})).filter(g=>g.memberIds.length);source.settings.taskCatalog=source.settings.taskCatalog.filter(d=>d.id!==trackId);source.recurringTasks=source.recurringTasks.filter(r=>r.trackId!==trackId);
  for(const d of Object.values(source.days)){d.tasks=d.tasks.filter(t=>t.trackId!==trackId);d.timeRecords=d.timeRecords.filter(r=>!taskIds.has(r.taskId));d.skippedRepeats=d.skippedRepeats.filter(id=>!ruleIds.has(id));d.copiedFromPrevious=(d.copiedFromPrevious||[]).filter(c=>!taskIds.has(c.sourceTaskId)&&!taskIds.has(c.targetTaskId));}
  for(let n=0;n<7;n++)source.baselineWeek[n]=source.baselineWeek[n].filter(r=>r.trackId!==trackId);
  for(const id of ['pairEditorDialog','manageDialog','repeatDialog'])if($(id).open)$(id).close();pairEditorState=null;paintStroke=null;baselineStroke=null;baselineSelectedTrackId=null;selectedPaintTaskId=null;eraseMode=false;baselineEraseMode=false;resetBaselineForm();resetRecordForm();render();save();toast('할 일과 라벨을 함께 삭제했어요.');
 },'함께 삭제');
}

let editingWeeklyGroupId=null;
function validateWeeklyGroups(source){
 const list=source.settings.weeklyGroups??=[],definitions=new Set(source.settings.taskCatalog.map(d=>d.id)),used=new Set();
 if(!Array.isArray(list)||list.length>1000||new Set(list.map(g=>g?.id)).size!==list.length)throw new Error('주간 합계 묶음을 확인해 주세요.');
 for(const g of list){if(!isObject(g)||!safeId(g.id)||typeof g.name!=='string'||!g.name.trim()||g.name.length>100||!Array.isArray(g.memberIds)||!g.memberIds.length||g.memberIds.length>10000||new Set(g.memberIds).size!==g.memberIds.length)throw new Error('대표 라벨 이름과 포함할 라벨을 확인해 주세요.');for(const id of g.memberIds){if(!definitions.has(id)||used.has(id))throw new Error('각 라벨은 하나의 주간 합계 묶음에만 넣을 수 있어요.');used.add(id);}}
 source.settings.weeklyGroups=list;return list;
}
function weeklyGroups(){return settings().weeklyGroups;}
function groupedWeeklyRows(rows,source=db()){
 const memberships=new Map();for(const g of source.settings.weeklyGroups||[])for(const id of g.memberIds)memberships.set(id,g);
 const output=[],aggregated=new Map();for(const row of rows){const g=memberships.get(row.id);if(!g){output.push(row);continue;}let target=aggregated.get(g.id);if(!target){target={id:g.id,text:g.name,color:definitionFor(g.memberIds[0],source)?.color||row.color,actual:0,target:0,members:[],isGroup:true};aggregated.set(g.id,target);output.push(target);}target.actual+=row.actual;target.target+=row.target;target.members.push(row);}
 for(const row of output)if(row.isGroup){const group=(source.settings.weeklyGroups||[]).find(g=>g.id===row.id),members=new Map(row.members.map(m=>[m.id,m]));row.members=group.memberIds.map(id=>members.get(id)||{id,text:definitionFor(id,source)?.name||'할 일',color:definitionFor(id,source)?.color||'#739bc6',actual:0,target:0});}return output;
}
function weeklyRowMarkup(t){
 const p=goalPercent(t.actual,t.target);return `<div class="week-task-row" ${t.isGroup?'data-week-group':'data-week-track'}="${esc(t.id)}" style="${tintStyle(t.color)}"><div class="week-task-name"><i class="label-dot" style="--color:${t.color}"></i><span title="${esc(t.text)}">${esc(t.text)}</span></div><div class="week-task-values"><strong>${timePair(t.actual,t.target)}</strong><small>${p===null?'목표 없음':p+'%'}</small></div><div class="mini-bar" aria-hidden="true"><span style="--color:${t.color};--width:${p===null?0:Math.min(100,p)}%"></span></div></div>`;
}
function renderWeekly(){
 const start=weekStart(selectedDay),end=shiftDay(start,6),rows=groupedWeeklyRows(weeklyTotals(selectedDay).rows);$('weekRange').textContent=`${start.slice(5).replace('-','.')} – ${end.slice(5).replace('-','.')}`;
 $('weekLabels').innerHTML=rows.length?rows.map(t=>t.isGroup?`<div class="week-group">${weeklyRowMarkup(t)}<details class="week-group-details"><summary>포함 라벨 ${t.members.length}개</summary>${t.members.map(m=>`<div class="week-group-member" data-week-member="${esc(m.id)}"><span><i class="label-dot" style="--color:${m.color}"></i>${esc(m.text)}</span><strong>${timePair(m.actual,m.target)}</strong></div>`).join('')}</details></div>`:weeklyRowMarkup(t)).join(''):'<p class="week-empty">이번 주의 목표와 시간기록이 여기에 모여요. 목록 관리에서 대표 라벨로 묶을 수 있습니다.</p>';
}
function resetWeeklyGroupForm(){editingWeeklyGroupId=null;$('weeklyGroupForm').reset();$('weeklyGroupForm').hidden=true;$('saveWeeklyGroup').textContent='묶음 저장';}
function renderWeeklyGroupManager(){
 $('weeklyGroupList').innerHTML=weeklyGroups().length?weeklyGroups().map(g=>`<div class="manage-item weekly-group-item"><span class="weekly-group-description"><strong>${esc(g.name)}</strong><small>${g.memberIds.map(id=>esc(definitionFor(id)?.name||'')).join(' · ')}</small></span><div class="button-group"><button type="button" class="btn" data-edit-week-group="${esc(g.id)}">편집</button><button type="button" class="btn danger" data-delete-week-group="${esc(g.id)}">묶음 해제</button></div></div>`).join(''):'<p class="empty-message">대표 라벨을 만들면 여러 라벨의 주간 실제·목표 시간을 합쳐 볼 수 있어요.</p>';
}
function openWeeklyGroupForm(id=null){
 const group=id?weeklyGroups().find(g=>g.id===id):null;if(id&&!group)return;editingWeeklyGroupId=id;$('weeklyGroupName').value=group?.name||'';$('saveWeeklyGroup').textContent=group?'수정 저장':'묶음 저장';
 const owners=new Map();for(const g of weeklyGroups())if(g.id!==id)for(const member of g.memberIds)owners.set(member,g.name);
 $('weeklyGroupMembers').innerHTML=catalog().map(d=>`<label class="weekly-member-choice ${owners.has(d.id)?'is-assigned':''}"><input type="checkbox" value="${esc(d.id)}" ${group?.memberIds.includes(d.id)?'checked':''} ${owners.has(d.id)?'disabled':''}><i class="label-dot" style="--color:${d.color}"></i><span>${esc(d.name)}${d.archived?' (보관)':''}<small>${owners.has(d.id)?esc(owners.get(d.id))+'에 포함됨':''}</small></span></label>`).join('')||'<p class="empty-message">먼저 할 일 또는 라벨을 만들어 주세요.</p>';
 $('weeklyGroupForm').hidden=false;$('weeklyGroupForm').scrollIntoView({block:'start',behavior:'auto'});$('weeklyGroupName').focus({preventScroll:true});
}
function initWeeklyGrouping(){
 $('newWeeklyGroup').onclick=()=>openWeeklyGroupForm();$('cancelWeeklyGroup').onclick=resetWeeklyGroupForm;
 $('weeklyGroupList').onclick=e=>{const edit=e.target.closest('[data-edit-week-group]');if(edit){openWeeklyGroupForm(edit.dataset.editWeekGroup);return;}const remove=e.target.closest('[data-delete-week-group]');if(remove){const g=weeklyGroups().find(g=>g.id===remove.dataset.deleteWeekGroup);if(!g)return;confirmAction('주간 합계 묶음을 해제할까요?',`‘${g.name}’의 묶음을 해제하면 각 라벨의 주간 합계를 따로 표시합니다. 할 일과 시간기록은 그대로 유지됩니다.`,()=>{setUndo('주간 합계 묶음을 해제했어요.');settings().weeklyGroups=weeklyGroups().filter(x=>x.id!==g.id);resetWeeklyGroupForm();renderWeeklyGroupManager();renderWeekly();save();},'묶음 해제');}};
 $('weeklyGroupForm').onsubmit=e=>{e.preventDefault();const name=$('weeklyGroupName').value.trim(),memberIds=[...$('weeklyGroupMembers').querySelectorAll('input:checked:not(:disabled)')].map(e=>e.value);if(!name||!memberIds.length){toast('대표 라벨 이름과 묶을 라벨을 하나 이상 선택해 주세요.');return;}const groups=weeklyGroups().filter(g=>g.id!==editingWeeklyGroupId),next={id:editingWeeklyGroupId||uid(),name,memberIds};groups.push(next);try{validateWeeklyGroups({settings:{...settings(),weeklyGroups:groups}});}catch(err){toast(err.message);return;}setUndo('대표 라벨로 주간 시간을 묶었어요.');const index=weeklyGroups().findIndex(g=>g.id===editingWeeklyGroupId);if(index>=0)weeklyGroups()[index]=next;else weeklyGroups().push(next);resetWeeklyGroupForm();renderWeeklyGroupManager();renderWeekly();save();toast('주간 합계에 대표 라벨을 적용했어요.');};
}

function catalog(){return settings().taskCatalog;}
function definitionFor(trackId,source=db()){return source.settings.taskCatalog.find(d=>d.id===trackId);}
function registerDefinition(t){let def=definitionFor(t.trackId);if(!def){def={id:t.trackId,name:t.text||'제목 없는 할 일',color:t.color,minutes:t.minutes||0,archived:false};catalog().push(def);}return def;}
function updateDefinition(trackId,changes){
 const def=definitionFor(trackId);if(!def)return;
 if(changes.name!==undefined){const name=changes.name.trim();if(!name||name.length>500)throw new Error('이름은 1~500자로 적어 주세요.');def.name=name;for(const d of Object.values(db().days))for(const t of d.tasks)if(t.trackId===trackId)t.text=name;for(const r of db().recurringTasks)if(r.trackId===trackId)r.text=name;}
 if(changes.color!==undefined){if(!/^#[0-9a-f]{6}$/i.test(changes.color))throw new Error('색상을 확인해 주세요.');def.color=changes.color;for(const d of Object.values(db().days))for(const t of d.tasks)if(t.trackId===trackId)t.color=def.color;for(const r of db().recurringTasks)if(r.trackId===trackId)r.color=def.color;}
 if(changes.minutes!==undefined){def.minutes=minutes(changes.minutes);for(const r of db().recurringTasks)if(r.trackId===trackId&&(!r.endDate||r.endDate>=selectedDay))r.minutes=def.minutes;for(const [date,d]of Object.entries(db().days))if(date>=selectedDay)for(const t of d.tasks)if(t.trackId===trackId&&(date===selectedDay||(!t.done&&!taskMinutes(t,d))))t.minutes=def.minutes;}
}
function makeTaskInstance(def,source=db(),goal=def.minutes){let category=source.settings.categories[0]?.id;if(!category){category='all';source.settings.categories.push({id:category,name:'할 일',color:'#739bc6',checklistId:null});}return {id:uid(),trackId:def.id,text:def.name,color:def.color,category,checklistId:null,minutes:minutes(goal),manualMinutes:0,actualMinutes:0,done:false,priority:false};}
function addDefinitionToDay(trackId){
 const def=definitionFor(trackId),d=day();if(!def)return false;const existing=d.tasks.find(t=>t.trackId===trackId&&!t.movedTo);
 if(existing){if(!existing.catalogDefault)return false;existing.catalogDefault=false;existing.minutes=def.minutes;return true;}
 if(d.tasks.length>=10000){toast('하루 할 일은 10,000개까지 표시할 수 있어요.');return false;}d.tasks.push(makeTaskInstance(def));return true;
}
function openPairEditor(trackId=null,origin='tasks'){
 if($('manageDialog').open)$('manageDialog').close();const def=trackId?definitionFor(trackId):null;pairEditorState={trackId,origin};$('pairEditorTitle').textContent=(origin==='labels'?'라벨':'할 일')+(def?' 편집':' 추가');$('pairName').value=def?.name||'';$('pairColor').value=def?.color||taskColorAt(catalog().length);$('pairMinutes').value=def?.minutes||'';$('archivePair').hidden=!def;$('deletePair').hidden=!def;$('pairEditorDialog').showModal();
}
function resetBaselineForm(){editingBaselineId=null;$('baselineForm').reset();$('saveBaselineBtn').textContent='기준 저장';$('cancelBaselineEdit').hidden=true;}
function selectedBaselineDays(){return [...$('baselineDays').querySelectorAll('input:checked')].map(e=>Number(e.value));}
function renderBaselineDays(){ $('baselineDays').innerHTML=WEEKDAYS.map(([n,name])=>`<label class="weekday-choice"><input type="checkbox" value="${n}" ${baselineDays.includes(n)?'checked':''}><span>${name}</span></label>`).join(''); }
function validateBaselineWeek(week){
 const length=7*1440,intervals=[];for(let n=0;n<7;n++)for(const r of week[n]){const base=((n+6)%7)*1440;for(const offset of [-length,0,length]){const start=Math.max(0,base+recordStart(r)+offset),end=Math.min(length,base+recordEnd(r)+offset);if(end>start)intervals.push({start,end});}}
 intervals.sort((a,b)=>a.start-b.start);let end=-1;for(const r of intervals){if(r.start<end)throw new Error('요일별 기준 시간이 겹쳐요. 시간 구간을 확인해 주세요.');end=Math.max(end,r.end);}
}
function baselineIntervals(date=baselineComparisonDate()){
 const n=weekday(date),result=[];for(const offset of [-1,0,1]){const w=(n+offset+7)%7;for(const r of db().baselineWeek[w]){const def=definitionFor(r.trackId);result.push({start:recordStart(r)+offset*1440,end:recordEnd(r)+offset*1440,task:{...def,text:def?.name,id:r.trackId},incoming:offset!==0,originLabel:['일','월','화','수','목','금','토'][w]+'요일 기준',record:r});}}return result.filter(r=>plannerOverlap(r.start,r.end)>0);
}
function baselineComparison(date=baselineComparisonDate()){
 const groups=new Map(),n=weekday(date),d=db().days[date]||blankDay();
 const get=id=>{let row=groups.get(id);if(!row){row={id,name:definitionFor(id)?.name||'할 일',color:definitionFor(id)?.color||'#739bc6',planned:0,actual:0,matched:0};groups.set(id,row);}return row;};
 for(const r of db().baselineWeek[n])get(r.trackId).planned+=recordMinutes(r);
 for(const t of tasksForDate(date))get(t.trackId).actual+=taskMinutes(t,d);
 for(const planned of db().baselineWeek[n]){const a=recordStart(planned),b=a+recordMinutes(planned);for(const r of d.timeRecords){const t=d.tasks.find(t=>t.id===r.taskId);if(t?.trackId!==planned.trackId)continue;const x=recordStart(r),y=x+recordMinutes(r);get(t.trackId).matched+=Math.max(0,Math.min(b,y)-Math.max(a,x));}}
 return [...groups.values()];
}
function renderBaseline(){
 const n=baselineViewDay(),context=selectedDay+'_'+n;if(baselineContext!==context){baselineContext=context;baselineDays=[n];resetBaselineForm();renderBaselineDays();}
 renderBaselineViewButtons(n);const compareDate=baselineComparisonDate();$('baselineViewHint').textContent=compareDate+'의 실제 기록과 비교해요.';$('baselineCompareDate').textContent=compareDate+' · '+['일','월','화','수','목','금','토'][n]+'요일';$('addBaselineTasks').title=selectedDay+'의 할 일 목표 시간에 이 기준을 적용합니다.';
 const entries=db().baselineWeek[n],used=new Set(entries.map(r=>r.trackId)),defs=catalog().filter(d=>!d.archived||used.has(d.id)||d.id===baselineSelectedTrackId);
 if(!defs.some(d=>d.id===baselineSelectedTrackId))baselineSelectedTrackId=defs[0]?.id||null;
 const oldValue=$('baselineTask').value;$('baselineTask').innerHTML='<option value="">할 일을 선택하세요</option>'+defs.map(d=>`<option value="${esc(d.id)}">${esc(d.name)}${d.archived?' (보관)':''}</option>`).join('');$('baselineTask').value=defs.some(d=>d.id===oldValue)?oldValue:baselineSelectedTrackId||'';
 $('baselinePaintTaskList').innerHTML=defs.length?defs.map(d=>`<button class="paint-task ${!baselineEraseMode&&baselineSelectedTrackId===d.id?'active':''}" style="${tintStyle(d.color)}" data-baseline-task="${esc(d.id)}" aria-pressed="${!baselineEraseMode&&baselineSelectedTrackId===d.id}"><i class="label-dot" style="--color:${d.color}"></i><span>${esc(d.name)}</span><small>기준 ${duration(entries.filter(r=>r.trackId===d.id).reduce((s,r)=>s+recordMinutes(r),0))}</small></button>`).join(''):'<p class="empty-message">목록 관리에서 할 일을 추가한 뒤 기준을 정해 보세요.</p>';
 $('baselineErase').classList.toggle('active',baselineEraseMode);$('baselineErase').setAttribute('aria-pressed',String(baselineEraseMode));$('baselineSelection').textContent=baselineEraseMode?'기준 지우개 선택됨':'선택: '+(definitionFor(baselineSelectedTrackId)?.name||'할 일을 먼저 추가하세요');$('baselineWeekday').textContent=['일','월','화','수','목','금','토'][n]+'요일 기준 · 매주 반복';
 $('baselineGrid').innerHTML=dayGridMarkup(baselineIntervals(),true);const outside=plannerOutside(entries);$('baselineOutsideNote').textContent=outside?'표시 범위 밖 기준 '+duration(outside)+'은 아래 구간 목록에 남아 있어요.':'';
 $('baselineRecordRows').innerHTML=entries.length?entries.slice().sort((a,b)=>recordStart(a)-recordStart(b)).map(r=>{const def=definitionFor(r.trackId),days=WEEKDAYS.filter(([w])=>db().baselineWeek[w].some(x=>x.id===r.id)).map(([,name])=>name).join('·');return `<div class="time-record-row" data-baseline-record="${esc(r.id)}"><div class="record-task-name"><i class="label-dot" style="--color:${def.color}"></i><span>${esc(def.name)}<small class="baseline-days-caption">매주 ${days}</small></span></div><div class="record-range">${r.startDayOffset?'다음 날 ':''}${r.start} → ${r.end}${r.nextDay&&!r.startDayOffset?'<small>다음 날</small>':''}</div><strong class="record-duration">${duration(recordMinutes(r))}</strong><div class="record-actions"><button class="icon-btn" data-baseline-action="edit" aria-label="${esc(def.name)} 기준 시간 편집">${svg('edit')}</button><button class="icon-btn danger" data-baseline-action="delete" aria-label="${esc(def.name)} 기준 시간 삭제">${svg('close')}</button></div></div>`;}).join(''):'<p class="empty-message">이 요일의 기준이 아직 없어요. 시간을 입력하거나 위 시간표를 칠해 보세요.</p>';
 const rows=baselineComparison(),planned=rows.reduce((n,r)=>n+r.planned,0),actual=rows.reduce((n,r)=>n+r.actual,0),matched=rows.reduce((n,r)=>n+r.matched,0);$('baselineTotal').textContent='기준 '+duration(planned);$('baselineCompareSummary').textContent=`기준 ${duration(planned)} · 실제 ${duration(actual)} · 계획 시간대 일치 ${duration(matched)}`;
 $('baselineComparisonBody').innerHTML=rows.length?rows.map(r=>`<tr><td><i class="label-dot" style="--color:${r.color}"></i> ${esc(r.name)}</td><td>${r.planned?duration(r.planned):'기준 없음'}</td><td>${duration(r.actual)}</td><td class="${r.planned&&r.actual<r.planned?'below-baseline':''}">${r.planned?(r.actual-r.planned>0?'+':'')+(r.actual-r.planned)+'분':'—'}</td></tr>`).join(''):'<tr><td colspan="4">기준과 실제 기록을 추가하면 비교할 수 있어요.</td></tr>';
}
function replacePaintedRanges(records,ranges,trackId,attribute='trackId',sharedIds=[]){
 const make=(a,b,owner,id=uid())=>({id,[attribute]:owner,start:slotClock(a),end:slotClock(b),startDayOffset:Math.floor(a/1440),nextDay:b>=1440}),next=[];
 for(const r of records){const start=recordStart(r),end=start+recordMinutes(r);let pieces=[[start,end]];for(const [a,b]of ranges)pieces=pieces.flatMap(([x,y])=>b<=x||a>=y?[[x,y]]:[[x,Math.min(y,a)],[Math.max(x,b),y]].filter(([l,h])=>h>l));for(const [a,b]of pieces)next.push(a===start&&b===end?{...r}:make(a,b,r[attribute]));}
 if(trackId)ranges.forEach(([a,b],i)=>next.push(make(a,b,trackId,sharedIds[i]||uid())));next.sort((a,b)=>recordStart(a)-recordStart(b));return next;
}
function paintBaselineSlots(slots,trackId,eraseTrackId=baselineSelectedTrackId){
 const days=selectedBaselineDays();if(!days.includes(baselineViewDay())){toast('시간표를 칠할 때는 보고 있는 요일도 선택해 주세요.');renderBaseline();return;}if(!definitionFor(trackId||eraseTrackId)){toast('기록하거나 지울 기준 할 일을 먼저 선택하세요.');renderBaseline();return;}
 let week;try{week=baselineWeekOverlay(db().baselineWeek,days,rangesForSlots(slots),trackId,trackId?null:eraseTrackId,rangesForSlots(slots).map(()=>uid()));}catch(err){toast(err.message);renderBaseline();return;}
 if(!trackId&&baselineTrackMinutes(week,eraseTrackId)===baselineTrackMinutes(db().baselineWeek,eraseTrackId)){renderBaseline();return;}
 setUndo(trackId?'선택한 요일의 기준 시간을 저장했어요.':'선택한 일정의 기준 시간만 지웠어요.');db().baselineWeek=week;resetBaselineForm();renderCalendar();renderBaseline();save();
}
function initBaseline(){
 $('baselineDays').onchange=()=>{baselineDays=selectedBaselineDays();};
 $('baselinePaintTaskList').onclick=e=>{const b=e.target.closest('[data-baseline-task]');if(!b)return;baselineSelectedTrackId=b.dataset.baselineTask;baselineEraseMode=false;renderBaseline();$('baselineTask').value=baselineSelectedTrackId;};
 $('baselineTask').onchange=e=>{baselineSelectedTrackId=e.target.value||null;baselineEraseMode=false;renderBaseline();};$('baselineErase').onclick=()=>{baselineEraseMode=!baselineEraseMode;renderBaseline();};
 const grid=$('baselineGrid');
 const preview=slot=>{if(!baselineStroke)return;baselineStroke.first??=baselineStroke.last;const a=Math.min(slot,baselineStroke.first),b=Math.max(slot,baselineStroke.first);baselineStroke.slots=new Set();grid.querySelectorAll('.paint-preview,.erase-preview').forEach(e=>e.classList.remove('paint-preview','erase-preview'));for(let i=a;i<=b;i++){baselineStroke.slots.add(i);const cell=grid.querySelector(`[data-base-slot="${i}"]`);if(cell&&(baselineStroke.trackId||cell.dataset.owner.split(',').includes(baselineStroke.eraseTrackId)))cell.classList.add(baselineStroke.trackId?'paint-preview':'erase-preview');if(cell&&baselineStroke.trackId)cell.style.setProperty('--preview-color',definitionFor(baselineStroke.trackId)?.color||'#739bc6');}baselineStroke.last=slot;};
 grid.onpointerdown=e=>{const b=e.target.closest('[data-base-slot]');if(!b||e.button!==0)return;const erasing=baselineEraseMode||b.classList.contains('filled');if(!baselineSelectedTrackId){toast('기준에 사용할 할 일을 먼저 선택하세요.');return;}e.preventDefault();baselineStroke={pointerId:e.pointerId,trackId:erasing?null:baselineSelectedTrackId,eraseTrackId:baselineSelectedTrackId,slots:new Set(),last:Number(b.dataset.baseSlot)};grid.setPointerCapture?.(e.pointerId);preview(Number(b.dataset.baseSlot));};
 grid.onpointermove=e=>{if(!baselineStroke||baselineStroke.pointerId!==e.pointerId)return;const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-base-slot]');if(b&&grid.contains(b))preview(Number(b.dataset.baseSlot));};
 grid.onpointerup=e=>{if(!baselineStroke||baselineStroke.pointerId!==e.pointerId)return;const stroke=baselineStroke;baselineStroke=null;grid.releasePointerCapture?.(e.pointerId);paintBaselineSlots(stroke.slots,stroke.trackId,stroke.eraseTrackId);};grid.onpointercancel=()=>{baselineStroke=null;renderBaseline();};
 grid.onclick=e=>{const b=e.target.closest('[data-base-slot]');if(b&&e.detail===0)paintBaselineSlots(new Set([Number(b.dataset.baseSlot)]),baselineEraseMode||b.classList.contains('filled')?null:baselineSelectedTrackId,baselineSelectedTrackId);};
 $('cancelBaselineEdit').onclick=()=>{resetBaselineForm();renderBaseline();};
 $('baselineForm').onsubmit=saveBaselineRange;
 $('baselineRecordRows').onclick=e=>{const b=e.target.closest('[data-baseline-action]'),row=b?.closest('[data-baseline-record]'),r=row&&db().baselineWeek[baselineViewDay()].find(r=>r.id===row.dataset.baselineRecord);if(!r)return;if(b.dataset.baselineAction==='edit'){editingBaselineId=r.id;baselineSelectedTrackId=r.trackId;baselineDays=WEEKDAYS.filter(([n])=>db().baselineWeek[n].some(x=>x.id===r.id)).map(([n])=>n);renderBaselineDays();renderBaseline();$('baselineTask').value=r.trackId;$('baselineStart').value=r.start;$('baselineEnd').value=r.end;$('baselineNextDay').checked=r.nextDay;$('saveBaselineBtn').textContent='수정 저장';$('cancelBaselineEdit').hidden=false;$('baselineForm').scrollIntoView({behavior:'smooth',block:'center'});}else{setUndo('반복되는 기준 시간 구간을 삭제했어요.');for(let n=0;n<7;n++)db().baselineWeek[n]=db().baselineWeek[n].filter(x=>x.id!==r.id);if(editingBaselineId===r.id)resetBaselineForm();renderCalendar();renderBaseline();save();}};
 $('addBaselineTasks').onclick=()=>{const rows=baselineComparison().filter(r=>r.planned>0);if(!rows.length){toast('먼저 이 요일의 기준 시간을 정해 주세요.');return;}setUndo('기준 시간을 오늘 할 일의 목표에 적용했어요.');const d=day();for(const row of rows){let t=d.tasks.find(t=>t.trackId===row.id&&!t.movedTo);if(!t){t=makeTaskInstance(definitionFor(row.id),db(),row.planned);d.tasks.push(t);}t.minutes=minutes(row.planned);t.catalogDefault=false;t.customized=true;}render();save();toast('기준 시간을 선택한 날짜의 목표에 적용했어요. 실제 시간은 직접 기록할 수 있어요.');};
}
function subtractBusy(a,b,busy){let pieces=[[a,b]];for(const [x,y]of busy)pieces=pieces.flatMap(([l,h])=>y<=l||x>=h?[[l,h]]:[[l,Math.min(h,x)],[Math.max(l,y),h]].filter(([s,e])=>e>s));return pieces;}
function previousTarget(t,tasks){const sameTrack=tasks.find(x=>x.trackId===t.trackId&&!x.movedTo);if(sameTrack)return sameTrack;const names=tasks.filter(x=>x.text.trim()===t.text.trim()&&!x.movedTo);return names.length===1?names[0]:null;}
function previousCandidates(){const prev=db().days[shiftDay(selectedDay,-1)];return (prev?.tasks||[]).filter(t=>taskMinutes(t,prev)>0).map(t=>({task:t,records:prev.timeRecords.filter(r=>r.taskId===t.id),target:previousTarget(t,day().tasks),total:taskMinutes(t,prev)}));}
function previousCopyPreview(ids){
 const next=clone(db()),date=selectedDay,previousDate=shiftDay(date,-1),prev=next.days[previousDate],d=next.days[date]||(next.days[date]=blankDay());d.tasks=tasksForDate(date,next,true);d.copiedFromPrevious??=[];
 let added=0,skipped=0,created=0;const busy=d.timeRecords.map(r=>{const a=recordStart(r);return[a,a+recordMinutes(r)];});
 for(const r of prev?.timeRecords||[]){const end=recordStart(r)+recordMinutes(r)-1440;if(end>0)busy.push([Math.max(0,recordStart(r)-1440),end]);}
 for(const r of next.days[shiftDay(date,1)]?.timeRecords||[]){const start=1440+recordStart(r);busy.push([start,start+recordMinutes(r)]);}
 for(const sourceTask of prev?.tasks||[])if(ids.includes(sourceTask.id)){
  let target=previousTarget(sourceTask,d.tasks);if(!target){const def=definitionFor(sourceTask.trackId,next);target=makeTaskInstance(def,next,sourceTask.minutes);d.tasks.push(target);created++;}
  if(target.catalogDefault){target.minutes=sourceTask.minutes;target.catalogDefault=false;}
  for(const r of prev.timeRecords.filter(r=>r.taskId===sourceTask.id)){const a=recordStart(r),b=a+recordMinutes(r),pieces=subtractBusy(a,b,busy);for(const [start,end]of pieces){d.timeRecords.push({id:uid(),taskId:target.id,start:slotClock(start),end:slotClock(end),startDayOffset:Math.floor(start/1440),nextDay:end>=1440});busy.push([start,end]);added+=end-start;}skipped+=(b-a)-pieces.reduce((n,[s,e])=>n+e-s,0);}
  let marker=d.copiedFromPrevious.find(m=>m.date===previousDate&&m.sourceTaskId===sourceTask.id&&m.targetTaskId===target.id);if(!marker){marker={date:previousDate,sourceTaskId:sourceTask.id,targetTaskId:target.id,manualMinutes:0};d.copiedFromPrevious.push(marker);}const wanted=Math.max(0,(sourceTask.manualMinutes||0)-marker.manualMinutes),amount=Math.min(wanted,1440-(target.manualMinutes||0));target.manualMinutes=(target.manualMinutes||0)+amount;marker.manualMinutes+=amount;added+=amount;skipped+=(sourceTask.manualMinutes||0)-amount;
 }
 if(d.tasks.length>10000||d.timeRecords.length>2000||d.copiedFromPrevious.length>2000)throw new Error('가져올 기록이 많아요. 항목을 나누어 선택하세요.');return{database:next,added,skipped,created};
}
function refreshPreviousPreview(){const ids=[...$('previousCopyRows').querySelectorAll('input:checked')].map(e=>e.value);$('applyPreviousCopy').disabled=!ids.length;try{const p=previousCopyPreview(ids);$('previousCopySummary').textContent=`${ids.length}개 선택 · ${duration(p.added)} 가져오기${p.skipped?' · '+duration(p.skipped)+' 중복·겹침 제외':''}`;}catch(e){$('previousCopySummary').textContent=e.message;$('applyPreviousCopy').disabled=true;}}
function openPreviousCopy(){
 const candidates=previousCandidates(),previousDate=shiftDay(selectedDay,-1);$('previousCopyDate').textContent=previousDate+' → '+selectedDay;
 $('previousCopyRows').innerHTML=candidates.length?candidates.map(({task,records,target,total})=>`<label class="previous-copy-item"><input type="checkbox" value="${esc(task.id)}" ${target?'checked':''}><div><strong><i class="label-dot" style="--color:${task.color}"></i> ${esc(task.text)}</strong><span>${records.map(r=>r.start+'–'+r.end+(r.nextDay?' (다음 날)':'')).join(' · ')}${task.manualMinutes?' · 구간 없는 '+duration(task.manualMinutes):''}</span><small>${target?'이날 연결: '+esc(target.text):'선택하면 이 날짜의 할 일에도 추가해요.'}</small></div><b>${duration(total)}</b></label>`).join(''):'<p class="empty-message">전날에 기록한 시간이 없어요.</p>';
 refreshPreviousPreview();$('previousCopyDialog').showModal();
}
function initManagementAndCopy(){
 document.addEventListener('click',e=>{const deletion=e.target.closest('[data-delete-pair]');if(deletion){requestDeletePair(deletion.dataset.deletePair);return;}const repeat=e.target.closest('[data-repeat-pair]');if(repeat){openRepeat(repeat.dataset.repeatPair);return;}const edit=e.target.closest('[data-edit-pair]');if(edit){openPairEditor(edit.dataset.editPair,edit.dataset.pairOrigin||'tasks');return;}const add=e.target.closest('[data-add-pair]');if(add){setUndo('목록의 할 일을 이 날짜에 추가했어요.');if(addDefinitionToDay(add.dataset.addPair)){render();renderManager();save();}return;}const fresh=e.target.closest('[data-new-pair]');if(fresh){openPairEditor(null,fresh.dataset.newPair);return;}const restore=e.target.closest('[data-restore-pair]');if(restore){const def=definitionFor(restore.dataset.restorePair);if(def){def.archived=false;render();renderManager();save();}}});
 $('pairEditorForm').onsubmit=e=>{e.preventDefault();const name=$('pairName').value.trim(),color=$('pairColor').value,goal=minutes($('pairMinutes').value);if(!name)return;const {trackId}=pairEditorState;setUndo('할 일과 연결된 라벨을 함께 저장했어요.');if(trackId)updateDefinition(trackId,{name,color,minutes:goal});else{if(catalog().length>=10000){toast('목록은 10,000개까지 저장할 수 있어요.');return;}const id=uid();catalog().push({id,name,color,minutes:goal,archived:false});}$('pairEditorDialog').close();render();save();toast('할 일과 달력 라벨에 함께 반영했어요.');};
 $('deletePair').onclick=()=>requestDeletePair(pairEditorState.trackId);
 $('archivePair').onclick=()=>{const def=definitionFor(pairEditorState.trackId);if(!def)return;setUndo('할 일과 라벨을 함께 보관했어요.');def.archived=true;$('pairEditorDialog').close();render();save();toast('목록에서 보관했어요. 기존 날짜의 기록은 유지됩니다.');};
 $('copyPreviousBtn').onclick=openPreviousCopy;$('previousCopyRows').onchange=refreshPreviousPreview;
 $('applyPreviousCopy').onclick=()=>{const ids=[...$('previousCopyRows').querySelectorAll('input:checked')].map(e=>e.value);if(!ids.length)return;try{const preview=previousCopyPreview(ids);if(!preview.added&&!preview.created){toast('새로 가져올 시간이 없어요. 같은 기록은 중복해서 더하지 않습니다.');$('previousCopyDialog').close();return;}setUndo('전날의 시간기록을 가져왔어요.');actual=preview.database;$('previousCopyDialog').close();resetRecordForm();render();save();toast(duration(preview.added)+'을 가져왔어요.');}catch(err){toast(err.message);}};
}

function dayGridMarkup(intervals,baseline=false){
 const attribute=baseline?'data-base-slot':'data-slot';
 return `<div class="tenminute-day"><div class="tenminute-half-title">하루 시간표 · 06:00–03:00</div><div class="tenminute-columns" aria-hidden="true"><span>시간</span>${[0,10,20,30,40,50].map(n=>`<span>${String(n).padStart(2,'0')}</span>`).join('')}</div>${Array.from({length:21},(_,i)=>{const hour=i+6;return `<div class="tenminute-hour"><span class="hour-caption">${String(hour%24).padStart(2,'0')}</span>${Array.from({length:6},(_,column)=>{
  const slot=hour*6+column,start=slot*10,end=start+10,pieces=intervals.filter(x=>x.start<end&&x.end>start).map(x=>({...x,left:Math.max(start,x.start),right:Math.min(end,x.end)})).sort((a,b)=>a.left-b.left),stops=[];let cursor=0;
  for(const p of pieces){const left=(p.left-start)*10,right=(p.right-start)*10;if(left>cursor)stops.push(`transparent ${cursor}%`,`transparent ${left}%`);stops.push(`${p.task?.color||'#98a49b'} ${left}%`,`${p.task?.color||'#98a49b'} ${right}%`);cursor=right;}if(cursor<100)stops.push(`transparent ${cursor}%`,'transparent 100%');
  const background=pieces.length?'linear-gradient(to right,'+stops.join(',')+')':'none',names=pieces.map(p=>(p.incoming?(p.originLabel||'다른 날짜')+' · ':'')+(p.task?.text||p.task?.name||'할 일')+' '+(p.right-p.left)+'분').join(', '),label=`${start>=1440?'다음 날 ':''}${slotClock(start)}–${end>=1440?'다음 날 ':''}${slotClock(end)}${names?' · '+names:' · 비어 있음'}`;
  return `<button type="button" class="tenminute-cell ${pieces.length?'filled':''} ${pieces.some(p=>p.incoming)?'incoming':''}" ${attribute}="${slot}" data-owner="${pieces.map(p=>p.task?.id||'').join(',')}" style="background-image:${background}" aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${pieces.length>0}">${pieces.some(p=>p.incoming)?'<span aria-hidden="true">↳</span>':''}</button>`;
 }).join('')}</div>`;}).join('')}<div class="tenminute-end"><span>03</span></div></div>`;
}

let baselineViewWeekday=null,baselineViewContext=null;
function baselineViewDay(){if(baselineViewContext!==selectedDay){baselineViewContext=selectedDay;baselineViewWeekday=weekday(selectedDay);baselineContext=null;}return baselineViewWeekday??weekday(selectedDay);}
function baselineComparisonDate(){return shiftDay(weekStart(selectedDay),(baselineViewDay()+6)%7);}
function setBaselineView(value){const n=Number(value);if(!Number.isInteger(n)||n<0||n>6)return;baselineViewContext=selectedDay;baselineViewWeekday=n;baselineContext=null;baselineStroke=null;baselineEraseMode=false;renderBaseline();}
function baselineOrderedTasks(date,tasks,source=db()){
 const n=weekday(date),order=new Map();for(const offset of [-1,0,1])for(const r of source.baselineWeek[(n+offset+7)%7]){const a=recordStart(r)+offset*1440,b=recordEnd(r)+offset*1440;if(plannerOverlap(a,b)>0)order.set(r.trackId,Math.min(order.get(r.trackId)??Infinity,Math.max(PLANNER_START,a)));}
 return tasks.map((task,index)=>({task,index,start:order.get(task.trackId)??Infinity})).sort((a,b)=>a.start===b.start?a.index-b.index:a.start-b.start).map(x=>x.task);
}
function baselineCopyGroups(n){
 const groups=new Map();for(const r of db().baselineWeek[n].slice().sort((a,b)=>recordStart(a)-recordStart(b))){let row=groups.get(r.trackId);if(!row){row={trackId:r.trackId,definition:definitionFor(r.trackId),records:[],minutes:0};groups.set(r.trackId,row);}row.records.push(r);row.minutes+=recordMinutes(r);}return [...groups.values()];
}
function baselineCopyPreview(ids,n){
 const next=clone(db()),date=selectedDay,d=next.days[date]||(next.days[date]=blankDay());d.tasks=tasksForDate(date,next,true);
 const busy=d.timeRecords.map(r=>{const a=recordStart(r);return[a,a+recordMinutes(r)];});
 for(const r of next.days[shiftDay(date,-1)]?.timeRecords||[]){const end=recordStart(r)+recordMinutes(r)-1440;if(end>0)busy.push([Math.max(0,recordStart(r)-1440),end]);}
 for(const r of next.days[shiftDay(date,1)]?.timeRecords||[]){const a=1440+recordStart(r);busy.push([a,a+recordMinutes(r)]);}
 let added=0,skipped=0,created=0;
 for(const group of baselineCopyGroups(n))if(ids.includes(group.trackId)){
  let task=d.tasks.find(t=>t.trackId===group.trackId&&!t.movedTo);if(!task){task=makeTaskInstance(definitionFor(group.trackId,next),next,group.minutes);d.tasks.push(task);created++;}
  if(task.catalogDefault){task.minutes=minutes(group.minutes);task.catalogDefault=false;}
  for(const r of group.records){const a=recordStart(r),b=a+recordMinutes(r),pieces=subtractBusy(a,b,busy),free=pieces.reduce((s,[l,h])=>s+h-l,0);for(const [start,end]of pieces){d.timeRecords.push({id:uid(),taskId:task.id,start:slotClock(start),end:slotClock(end),startDayOffset:Math.floor(start/1440),nextDay:end>=1440});busy.push([start,end]);added+=end-start;}skipped+=b-a-free;}
 }
 if(d.tasks.length>10000||d.timeRecords.length>2000)throw new Error('가져올 기록이 많아요. 할 일을 나누어 선택하세요.');return{database:next,added,skipped,created};
}
function refreshBaselineCopyPreview(){
 const ids=[...$('baselineCopyRows').querySelectorAll('input:checked')].map(e=>e.value),n=Number($('baselineCopySource').value);$('applyBaselineCopy').disabled=!ids.length;
 try{const p=baselineCopyPreview(ids,n);$('baselineCopySummary').textContent=`${ids.length}개 할 일 · ${duration(p.added)} 가져오기${p.skipped?' · '+duration(p.skipped)+' 중복·겹침 제외':''}${p.created?' · 새 할 일 '+p.created+'개':''}`;}catch(err){$('baselineCopySummary').textContent=err.message;$('applyBaselineCopy').disabled=true;}
}
function renderBaselineCopyRows(){
 const n=Number($('baselineCopySource').value),groups=baselineCopyGroups(n),tasks=day().tasks;
 $('baselineCopyTarget').textContent=['일','월','화','수','목','금','토'][n]+'요일 기준 → '+selectedDay+' 실제 기록';
 $('baselineCopyRows').innerHTML=groups.length?groups.map(g=>`<label class="previous-copy-item"><input type="checkbox" value="${esc(g.trackId)}" checked><div><strong><i class="label-dot" style="--color:${g.definition.color}"></i> ${esc(g.definition.name)}</strong><span>${g.records.map(r=>r.start+'–'+r.end+(r.nextDay?' (다음 날)':'')).join(' · ')}</span><small>${tasks.some(t=>t.trackId===g.trackId&&!t.movedTo)?'이 날짜의 같은 할 일에 연결해요.':'할 일과 기준 목표도 함께 추가해요.'}</small></div><b>${duration(g.minutes)}</b></label>`).join(''):'<p class="empty-message">이 요일에 저장된 기준 시간이 없어요. 다른 요일을 선택하거나 기준 계획표를 작성해 주세요.</p>';
 refreshBaselineCopyPreview();
}
function initBaselineViewAndCopy(){
 $('baselineViewButtons').onclick=e=>{const b=e.target.closest('[data-view-day]');if(b)setBaselineView(b.dataset.viewDay);};$('baselineViewToday').onclick=()=>setBaselineView(weekday(selectedDay));
 $('copyBaselineBtn').onclick=()=>{$('baselineCopySource').value=String(baselineViewDay());renderBaselineCopyRows();$('baselineCopyDialog').showModal();};
 $('baselineCopySource').onchange=renderBaselineCopyRows;$('baselineCopyRows').onchange=refreshBaselineCopyPreview;
 $('applyBaselineCopy').onclick=()=>{
  const ids=[...$('baselineCopyRows').querySelectorAll('input:checked')].map(e=>e.value),n=Number($('baselineCopySource').value);if(!ids.length)return;
  try{const preview=baselineCopyPreview(ids,n);if(!preview.added&&!preview.created){$('baselineCopyDialog').close();toast('새로 가져올 시간이 없어요. 같은 시간은 중복해서 더하지 않습니다.');return;}setUndo('기준 계획의 시간을 실제 기록으로 가져왔어요.');actual=preview.database;$('baselineCopyDialog').close();baselineViewWeekday=n;baselineViewContext=selectedDay;baselineContext=null;resetRecordForm();render();save();toast(duration(preview.added)+'을 실제 기록에 반영했어요.');}catch(err){toast(err.message);}
 };
}

function renderBaselineViewButtons(n){$('baselineViewButtons').innerHTML=WEEKDAYS.map(([day,name])=>`<button type="button" class="weekday-view-btn ${day===n?'active':''}" data-view-day="${day}" aria-pressed="${day===n}">${name}</button>`).join('');}
function baselineWeekOverlay(original,days,ranges,ownerTrackId,eraseTrackId=null,sharedIds=[]){
 const length=7*1440,cuts=[];for(const n of days)for(const [start,end]of ranges)cuts.push([((n+6)%7)*1440+start,((n+6)%7)*1440+end]);const periodic=[...cuts.map(([a,b])=>[a-length,b-length]),...cuts,...cuts.map(([a,b])=>[a+length,b+length])],week=emptyBaselineWeek();
 for(let n=0;n<7;n++)for(const r of original[n]){
  if(!ownerTrackId&&r.trackId!==eraseTrackId){week[n].push({...r});continue;}const base=((n+6)%7)*1440,a=base+recordStart(r),b=base+recordEnd(r),pieces=subtractBusy(a,b,periodic);if(pieces.length===1&&pieces[0][0]===a&&pieces[0][1]===b){week[n].push({...r});continue;}
  for(const [start,end]of pieces)week[n].push({...r,id:uid(),start:slotClock(start),end:slotClock(end),startDayOffset:Math.floor((start-base)/1440),nextDay:end-base>=1440});
 }
 if(ownerTrackId)for(const n of days)ranges.forEach(([a,b],i)=>week[n].push({id:sharedIds[i]||uid(),trackId:ownerTrackId,start:slotClock(a),end:slotClock(b),startDayOffset:Math.floor(a/1440),nextDay:b>=1440}));
 for(let n=0;n<7;n++){week[n].sort((a,b)=>recordStart(a)-recordStart(b));if(week[n].length>2000)throw new Error('요일별 기준 구간은 2,000개까지 저장할 수 있어요.');}validateBaselineWeek(week);return week;
}
function baselineTrackMinutes(week,trackId){return Object.values(week).flat().filter(r=>r.trackId===trackId).reduce((sum,r)=>sum+recordMinutes(r),0);}
function saveBaselineRange(e){
 e.preventDefault();const trackId=$('baselineTask').value,days=selectedBaselineDays(),r={id:editingBaselineId||uid(),trackId,start:$('baselineStart').value,end:$('baselineEnd').value,nextDay:$('baselineNextDay').checked};
 if(!definitionFor(trackId)||!days.length){toast('할 일과 반복할 요일을 선택하세요.');return;}applyPlannerOffsets(r,editingBaselineId?db().baselineWeek[baselineViewDay()].find(x=>x.id===editingBaselineId):null);const span=recordMinutes(r);if(!Number.isFinite(span)||span<=0||span>1440){toast('기준의 시작·종료 시간을 확인해 주세요.');return;}
 const original=clone(db().baselineWeek);if(editingBaselineId)for(let n=0;n<7;n++)original[n]=original[n].filter(x=>x.id!==editingBaselineId);
 let week;try{week=baselineWeekOverlay(original,days,[[recordStart(r),recordStart(r)+span]],trackId,null,[r.id]);}catch(err){toast(err.message);return;}
 setUndo('겹치는 시간을 새 기준 일정으로 바꿨어요.');db().baselineWeek=week;baselineSelectedTrackId=trackId;resetBaselineForm();renderCalendar();renderBaseline();save();toast(days.map(n=>['일','월','화','수','목','금','토'][n]).join('·')+'요일 기준을 저장했어요. 겹치는 부분은 새 일정으로 반영했습니다.');
}

let quickJumpSequence=0,quickFitTargetId=null,quickResizeTimer;
function clearQuickFit(){for(const id of ['tenMinuteGrid','baselineGrid']){const node=$(id);node?.style.removeProperty('zoom');if(node)delete node.dataset.quickFit;}quickFitTargetId=null;}
function quickViewportHeight(){let height=window.visualViewport?.height||window.innerHeight;try{if(window.parent!==window)height=Math.min(height,window.parent.innerHeight);}catch{}return height;}
async function jumpQuickTarget(key,instant=false){
 const sequence=++quickJumpSequence;clearQuickFit();const smooth=!instant&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches,behavior=smooth?'smooth':'auto';
 if(key==='UP'){window.scrollTo({top:0,left:window.scrollX,behavior});return;}
 const targets={C:'calendarSection',T:'tenMinuteGrid',S:'baselineGrid',L:'checklistSection'},node=$(targets[key]);if(!node)return;
 if(key==='T'||key==='S'){
  await new Promise(requestAnimationFrame);if(sequence!==quickJumpSequence)return;const height=node.getBoundingClientRect().height,available=Math.max(100,quickViewportHeight()-32),scale=height>0?Math.min(1,available/height):1;
  if(scale<1){node.style.zoom=String(scale);node.dataset.quickFit='true';}quickFitTargetId=node.id;await new Promise(requestAnimationFrame);if(sequence!==quickJumpSequence)return;
 }
 node.setAttribute('tabindex','-1');node.focus({preventScroll:true});node.scrollIntoView({behavior,block:key==='T'||key==='S'?'center':'start',inline:'nearest'});
}
function initQuickNavigation(){
 clearQuickFit();$('quickNavigation').onclick=e=>{const b=e.target.closest('[data-quick-jump]');if(b)jumpQuickTarget(b.dataset.quickJump);};
 window.addEventListener('resize',()=>{clearTimeout(quickResizeTimer);quickResizeTimer=setTimeout(()=>{if(!quickFitTargetId)return;const node=$(quickFitTargetId),rect=node?.getBoundingClientRect();if(rect&&rect.bottom>0&&rect.top<window.innerHeight)jumpQuickTarget(quickFitTargetId==='tenMinuteGrid'?'T':'S',true);else clearQuickFit();},100);});
}

const PLANNER_START=360,PLANNER_END=1620;
function recordStart(r){return clockMinutes(r.start)+(r.startDayOffset||0)*1440;}
function recordEnd(r){return clockMinutes(r.end)+(r.nextDay?1440:0);}
function plannerOverlap(a,b){return Math.max(0,Math.min(b,PLANNER_END)-Math.max(a,PLANNER_START));}
function plannerOutside(records){return records.reduce((sum,r)=>sum+recordMinutes(r)-plannerOverlap(recordStart(r),recordEnd(r)),0);}
function upgradeTimelineV6(out){
 for(const d of Object.values(out.days))for(const r of d.timeRecords)if(r.startDayOffset!==undefined&&(!Number.isInteger(r.startDayOffset)||r.startDayOffset<0||r.startDayOffset>1))throw new Error('시간기록의 날짜 구분을 확인해 주세요.');
 for(const list of Object.values(out.baselineWeek))for(const r of list)if(r.startDayOffset!==undefined&&(!Number.isInteger(r.startDayOffset)||r.startDayOffset<0||r.startDayOffset>1))throw new Error('기준 시간의 날짜 구분을 확인해 주세요.');
 validateWeeklyGroups(out);out.version=6;return out;
}
function normalize(input){if(!isObject(input)||![1,2,3,4,5,6].includes(input.version))throw new Error('DAYNOTE 데이터 형식을 확인해 주세요.');return upgradeTimelineV6(normalizeV5(input.version===6?{...input,version:5}:input));}
function applyPlannerOffsets(r,previous=null){
 const preserveEarly=previous&&previous.start===r.start&&!previous.startDayOffset;
 r.startDayOffset=preserveEarly?0:clockMinutes(r.start)<PLANNER_START?1:0;if(r.startDayOffset)r.nextDay=true;return r;
}
function initPlannerWindow(){
 $('recordStart').addEventListener('change',()=>{const existing=editingRecordId&&day().timeRecords.find(r=>r.id===editingRecordId);if(clockMinutes($('recordStart').value)<PLANNER_START&&!(existing&&existing.start===$('recordStart').value&&!existing.startDayOffset))$('recordNextDay').checked=true;});
 $('baselineStart').addEventListener('change',()=>{const existing=editingBaselineId&&db().baselineWeek[baselineViewDay()].find(r=>r.id===editingBaselineId);if(clockMinutes($('baselineStart').value)<PLANNER_START&&!(existing&&existing.start===$('baselineStart').value&&!existing.startDayOffset))$('baselineNextDay').checked=true;});
}

function samplePlan() {
  const anchor = today();
  const labels = [
    { id: 'review', name: '자료 검토', color: '#739bc6', minutes: 40, archived: false },
    { id: 'briefing', name: '운영 회의', color: '#69a88e', minutes: 30, archived: false },
    { id: 'draft', name: '기획안 작성', color: '#a28bc0', minutes: 60, archived: false }
  ];
  const plan = {
    version: 6,
    settings: {
      categories: [{ id: 'work', name: '업무', color: '#739bc6', checklistId: null }],
      checklists: [], taskCatalog: labels, weeklyGroups: []
    },
    recurringTasks: [{
      id: 'review_weekdays', trackId: 'review', text: labels[0].name, color: labels[0].color,
      category: 'work', checklistId: null, minutes: 40,
      weekdays: [1, 3, 5], startDate: weekStart(anchor), endDate: null
    }],
    days: {}, baselineWeek: emptyBaselineWeek()
  };
  for (const offset of [-1, 0]) {
    const date = shiftDay(anchor, offset);
    const entry = blankDay();
    const suffix = offset === 0 ? 'today' : 'previous';
    const spans = offset === 0
      ? [['09:00','09:30'], ['10:00','10:20'], ['14:00','14:40']]
      : [['09:00','09:40'], ['10:00','10:20'], ['14:00','14:50']];
    labels.forEach((label, index) => {
      const task = makeTaskInstance(label, plan);
      task.id = label.id + '_' + suffix;
      task.done = index === 1;
      task.priority = index === 2;
      if (label.id === 'review' && date >= plan.recurringTasks[0].startDate && [1,3,5].includes(weekday(date))) {
        task.recurringId = 'review_weekdays';
      }
      entry.tasks.push(task);
      const [start, end] = spans[index];
      entry.timeRecords.push({ id: 'span_' + task.id, taskId: task.id, start, end, nextDay: false });
    });
    if (offset === 0) {
      entry.checklistItems = [
        { id: 'agenda', text: '회의 안건 공유', done: true },
        { id: 'draft_review', text: '기획안 검토 의견 반영', done: false }
      ];
    }
    plan.days[date] = entry;
  }
  for (const dayNumber of new Set([1, 2, 3, 4, 5, weekday(anchor)])) {
    const spans = [['review', '09:00', '09:40'], ['briefing', '10:00', '10:30'], ['draft', '14:00', '15:00']];
    plan.baselineWeek[dayNumber] = spans.map(([trackId, start, end]) => ({
      id: 'base_' + trackId, trackId, start, end, nextDay: false
    }));
  }
  return normalize(plan);
}

let actual = samplePlan();
let savedValue = null, readError = false, saveUnavailable = false;
try {
  savedValue = localStorage.getItem(KEY);
  if (savedValue !== null) {
    try { actual = normalize(JSON.parse(savedValue)); }
    catch { readError = true; }
  }
} catch { saveUnavailable = true; }

let selectedDay = today(), viewMonth = selectedDay.slice(0, 7), filter = 'all';
let toastTimer, confirmCallback = null, undoSnapshot = null, editingRecordId = null, repeatState = null;
const db = () => actual;
const settings = () => actual.settings;
const activeCategories=()=>settings().categories.filter(c=>!c.archived),activeLabels=()=>settings().checklists.filter(c=>!c.archived);
const getCategory=id=>settings().categories.find(c=>c.id===id);
const getLabel=id=>id===UNLINKED?{id:UNLINKED,name:'라벨 미연결',color:'#98a49b'}:settings().checklists.find(c=>c.id===id);
const ruleFor=id=>db().recurringTasks.find(r=>r.id===id);
const matchesRule=(r,date)=>date>=r.startDate&&(!r.endDate||date<=r.endDate)&&r.weekdays.includes(weekday(date));
const occurrence=(r,date)=>({trackId:r.trackId,color:r.color,id:'repeat_'+r.id+'_'+date,category:r.category,checklistId:r.checklistId,text:r.text,minutes:r.minutes,manualMinutes:0,actualMinutes:0,done:false,priority:false,recurringId:r.id});
function tasksForDate(date,source=db(),includeCatalog=false){
 const d=source.days[date],result=[...(d?.tasks||[])].filter(t=>!t.catalogDefault||!definitionFor(t.trackId,source)?.archived||taskIsPlanned(t,d));
 for(const r of source.recurringTasks||[])if(matchesRule(r,date)&&!d?.skippedRepeats?.includes(r.id)&&!result.some(t=>t.recurringId===r.id)){
  const index=result.findIndex(t=>t.trackId===r.trackId&&!t.movedTo);
  if(index>=0){const t=result[index];result[index]={...t,recurringId:r.id,minutes:t.catalogDefault?r.minutes:t.minutes,catalogDefault:false};}
  else result.push(occurrence(r,date));
 }
 if(includeCatalog){for(let i=0;i<result.length;i++)if(result[i].catalogDefault){const def=definitionFor(result[i].trackId,source);if(def)result[i]={...result[i],minutes:def.minutes};}const present=new Set(result.map(t=>t.trackId));for(const def of source.settings.taskCatalog)if(!def.archived&&!present.has(def.id))result.push({...makeTaskInstance(def,source),catalogDefault:true});return result;}
 return result.filter(t=>taskIsPlanned(t,d));
}
function day(){const d=db().days[selectedDay]||(db().days[selectedDay]=blankDay());d.tasks=tasksForDate(selectedDay,db(),true);return d;}
function totalsForDay(date,source=db()){const d=source.days[date],result={};if(d)for(const t of d.tasks)result[t.id]=taskMinutes(t,d);return result;}
function weeklyTotals(date,source=db()){
 const start=weekStart(date),groups=new Map();let actual=0,target=0;
 for(let i=0;i<7;i++){const date=shiftDay(start,i),d=source.days[date];for(const t of tasksForDate(date,source)){const n=taskMinutes(t,d),goal=t.movedTo?0:t.minutes;actual+=n;target+=goal;const key=t.trackId||t.id;let row=groups.get(key);if(!row){row={id:key,text:t.text,color:t.color,actual:0,target:0};groups.set(key,row);}row.actual+=n;row.target+=goal;row.text=t.text;row.color=t.color;}}
 const rows=[...groups.values()],goalActual=rows.filter(t=>t.target>0).reduce((n,t)=>n+t.actual,0);return {actual,target,goalActual,untargeted:actual-goalActual,rows};
}
function tintStyle(color){const dark='#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*.65).toString(16).padStart(2,'0')).join('');return `--color:${color};--label:${dark};--tint:${color}16;--border:${color}30`;}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3500);}
function updateSaveStatus() {
  const status = readError ? '저장된 기록 확인 필요' : saveUnavailable ? '현재 화면에서만 사용 가능' : '이 브라우저에 저장됨';
  $('saveStatus').textContent = status;
  $('storageNote').textContent = readError
    ? '저장된 체험 기록을 읽을 수 없습니다. 샘플 초기화를 선택하면 다시 시작할 수 있어요.'
    : saveUnavailable ? '브라우저 저장 공간을 사용할 수 없어 현재 화면에서만 변경 사항을 볼 수 있습니다.'
    : '이 브라우저에 체험 기록을 저장합니다. 샘플 초기화로 DAYNOTE 기록을 처음 상태로 되돌릴 수 있습니다.';
}

function refreshPublicView() {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  baselineViewContext = null;
  baselineContext = null;
  baselineStroke = null;
  paintStroke = null;
  selectedPaintTaskId = null;
  baselineSelectedTrackId = null;
  undoSnapshot = null;
  $('undoBar').hidden = true;
  resetRecordForm();
  resetBaselineForm();
  render();
}

function adoptStoredValue(value) {
  savedValue = value;
  try {
    actual = value === null ? samplePlan() : normalize(JSON.parse(value));
    readError = false;
    saveUnavailable = false;
    refreshPublicView();
  } catch {
    readError = true;
    updateSaveStatus();
  }
}

function saveNow() {
  if (readError) return false;
  try {
    const latest = localStorage.getItem(KEY);
    if (latest !== savedValue) {
      adoptStoredValue(latest);
      toast('다른 탭의 최신 기록을 불러왔습니다. 변경하려면 다시 입력해 주세요.');
      return false;
    }
    syncTotals();
    const next = JSON.stringify(actual);
    if (next !== savedValue) localStorage.setItem(KEY, next);
    savedValue = next;
    saveUnavailable = false;
  } catch { saveUnavailable = true; }
  updateSaveStatus();
  return !saveUnavailable;
}

function save() {
  if (undoSnapshot) {
    const current = JSON.stringify(db());
    if (undoSnapshot.after === null) undoSnapshot.after = current;
    else if (undoSnapshot.after !== current) {
      undoSnapshot = null;
      $('undoBar').hidden = true;
    }
  }
  saveNow();
}

window.resetPortfolioSample = () => {
  const sample = samplePlan();
  const value = JSON.stringify(sample);
  try {
    localStorage.setItem(KEY, value);
    savedValue = value;
    saveUnavailable = false;
  } catch { saveUnavailable = true; }
  actual = sample;
  readError = false;
  selectedDay = today();
  viewMonth = selectedDay.slice(0, 7);
  filter = 'all';
  refreshPublicView();
  return !saveUnavailable;
};
window.addEventListener('storage', event => {
  if (event.key !== KEY && event.key !== null) return;
  try {
    const latest = localStorage.getItem(KEY);
    if (latest !== savedValue) adoptStoredValue(latest);
  } catch {
    saveUnavailable = true;
    updateSaveStatus();
  }
});
function syncTotals(){for(const d of Object.values(db().days))d.tasks.forEach(t=>t.actualMinutes=taskMinutes(t,d));}


function labelOptions(selected,allowNone=true){const labels=settings().checklists.filter(l=>!l.archived||l.id===selected);return(allowNone?`<option value="" ${!selected?'selected':''}>라벨 미연결</option>`:'')+labels.map(l=>`<option value="${esc(l.id)}" ${l.id===selected?'selected':''}>${esc(l.name)}${l.archived?' (보관)':''}</option>`).join('');}
function renderCalendar(){
 const [year,month]=viewMonth.split('-').map(Number),first=viewMonth+'-01',start=weekStart(first),last=new Date(Date.UTC(year,month,0)).getUTCDate(),count=Math.ceil((((weekday(first)+6)%7)+last)/7)*7,ws=weekStart(selectedDay),we=shiftDay(ws,6);
 $('monthHeading').textContent=`${year}년 ${month}월`;
 $('monthGrid').innerHTML=Array.from({length:count},(_,i)=>{
  const date=shiftDay(start,i),d=db().days[date],tasks=baselineOrderedTasks(date,tasksForDate(date).filter(t=>t.text.trim())),summary=tasks.map(t=>t.text+' '+timePair(taskMinutes(t,d),t.movedTo?0:t.minutes)).join(', ');
  return `<button class="month-cell ${date.slice(0,7)!==viewMonth?'outside':''} ${date>=ws&&date<=we?'in-week':''} ${date===selectedDay?'selected':''} ${date===today()?'today':''} ${weekday(date)===0?'sunday':''}" data-date="${date}" aria-label="${date}${summary?', '+esc(summary):', 계획 없음'}" aria-current="${date===selectedDay?'date':'false'}"><span class="date-line"><span class="date-number">${Number(date.slice(8))}</span>${date===today()?'<span class="today-word">TODAY</span>':''}</span>${tasks.map(t=>`<span class="calendar-label task-calendar-label ${t.done?'completed-label':''}" data-calendar-task="${esc(t.id)}" style="${tintStyle(t.color)}" title="${esc(t.text)} · 실제 ${duration(taskMinutes(t,d))} / ${t.minutes&&!t.movedTo?'목표 '+duration(t.minutes):'목표 미설정'}"><span class="label-text">${esc(t.text)}</span><span class="label-time">${timePair(taskMinutes(t,d),t.movedTo?0:t.minutes)}</span></span>`).join('')}</button>`;
 }).join('');
}


function renderStats(){const d=day(),tasks=d.tasks.filter(t=>!t.movedTo&&taskIsPlanned(t,d)),planned=tasks.reduce((s,t)=>s+t.minutes,0),total=Object.values(totalsForDay(selectedDay)).reduce((a,b)=>a+b,0);$('completedCount').textContent=tasks.filter(t=>t.done).length;$('totalCount').textContent=tasks.length;$('plannedTotal').innerHTML=duration(planned,true);$('actualTotal').innerHTML=duration(total,true);}
const WEEKDAYS=[[1,'월'],[2,'화'],[3,'수'],[4,'목'],[5,'금'],[6,'토'],[0,'일']];
function repeatCaption(t){const r=taskRepeatRule(t);return r?'매주 '+WEEKDAYS.filter(([n])=>r.weekdays.includes(n)).map(([,name])=>name).join('·'):'요일 고정';}
function diffMarkup(t,d){if(!t.minutes)return '<span class="task-diff">선택 입력</span>';const n=taskMinutes(t,d)-t.minutes;return `<span class="task-diff ${n>0?'over':n<0?'under':''}" title="실제 시간 − 목표 시간">${n>0?'+':''}${n}분</span>`;}
function renderTasks(){
 const d=day(),visible=d.tasks.filter(t=>filter==='all'||(!t.done&&!t.movedTo));
 $('taskGroups').innerHTML=visible.length?visible.map(t=>`<div class="task-row ${t.done?'done':''} ${t.priority?'priority':''} ${t.movedTo?'moved':''}" data-task="${esc(t.id)}" style="${tintStyle(t.color)}"><button class="check-btn ${t.done?'checked':''}" data-action="check" aria-label="${esc(t.text)} 완료" aria-pressed="${t.done}" ${t.movedTo?'disabled':''}>${t.done?svg('check'):''}</button><input type="color" class="task-color" data-field="color" value="${t.color}" aria-label="${esc(t.text)} 색상" title="할 일 · 달력 · 시간표에 함께 적용되는 색상"><div class="task-content"><input class="task-text" data-field="text" aria-label="할 일 내용" maxlength="500" value="${esc(t.text)}">${t.movedTo?`<span class="moved-badge">${t.movedTo.slice(5).replace('-','/')}로 이월 · 이전 시간 보관</span>`:''}</div><button class="repeat-btn ${taskRepeatRule(t)?'is-fixed':''}" data-action="repeat" aria-label="${esc(t.text)} 요일 고정" ${t.movedTo?'disabled':''}>${repeatCaption(t)}</button><div class="row-actions"><button class="icon-btn star ${t.priority?'on':''}" data-action="star" aria-label="${esc(t.text)} 중요 표시" aria-pressed="${t.priority}" ${t.movedTo?'disabled':''}>${svg('star')}</button><button class="icon-btn to-tomorrow" data-action="tomorrow" aria-label="${esc(t.text)} 내일로 옮기기" ${t.movedTo?'disabled':''}>${svg('calendar')}</button><button class="icon-btn danger" data-action="delete" aria-label="${esc(t.text)} 삭제">${svg('close')}</button></div><button class="time-actual" data-action="log" aria-label="${esc(t.text)} 10분 시간표 기록"><strong>${duration(taskMinutes(t,d))}</strong><small>시간표 ↗</small></button><label class="minutes-cell planned" data-caption="목표"><input type="number" min="0" max="1440" step="10" inputmode="numeric" data-field="minutes" value="${t.minutes||''}" placeholder="—" aria-label="${esc(t.text)} 목표 시간(분)">${diffMarkup(t,d)}</label></div>`).join(''):`<p class="empty-message">${d.tasks.length?'미완료 할 일이 없어요.':'오늘 할 일을 하나씩 적어 보세요. 할 일 이름이 달력에 그대로 표시돼요.'}</p>`;
}
function renderChecklist(){
 const items=day().checklistItems;$('checklistCount').textContent=`${items.filter(c=>c.done).length} / ${items.length}`;
 $('checklistRows').innerHTML=items.length?items.map(c=>`<div class="free-check-row ${c.done?'is-done':''}" data-free-check="${esc(c.id)}"><button class="check-btn ${c.done?'checked':''}" data-check-action="toggle" aria-label="${esc(c.text)} 체크" aria-pressed="${c.done}">${c.done?svg('check'):''}</button><input class="free-check-text" data-check-text aria-label="체크리스트 내용" value="${esc(c.text)}" maxlength="500"><button class="icon-btn danger" data-check-action="delete" aria-label="${esc(c.text)} 체크리스트 삭제">${svg('close')}</button></div>`).join(''):'<p class="empty-message">오늘 따로 확인할 내용을 자유롭게 적어 보세요.</p>';
}
function renderTimeRecords(){
 const d=day(),oldSelection=$('recordTask').value,tasks=d.tasks;
 $('recordTask').innerHTML='<option value="">할 일을 선택하세요</option>'+tasks.map(t=>`<option value="${esc(t.id)}" ${t.id===oldSelection?'selected':''}>${esc(t.text||'제목 없는 할 일')}${t.movedTo?' (이월 전 기록)':''}</option>`).join('');
 const records=[...d.timeRecords].sort((a,b)=>recordStart(a)-recordStart(b));
 $('recordedTotal').textContent=`${records.length}회 · ${duration(records.reduce((n,r)=>n+recordMinutes(r),0))}`;
 $('timeRecordRows').innerHTML=records.length?records.map(r=>{const t=tasks.find(t=>t.id===r.taskId),l=t;return `<div class="time-record-row" data-record="${esc(r.id)}"><div class="record-task-name"><i class="label-dot" style="--color:${l?.color||'#98a49b'}"></i><span>${esc(t?.text||'제목 없는 할 일')}</span></div><div class="record-range">${r.startDayOffset?'<small>다음 날</small>':''}<time>${r.start}</time><span>→</span><time>${r.end}</time>${r.nextDay&&!r.startDayOffset?'<small>다음 날</small>':''}</div><strong class="record-duration">${duration(recordMinutes(r))}</strong><div class="record-actions"><button class="icon-btn" data-record-action="edit" aria-label="${esc(t?.text)} ${r.start} 시간기록 수정">${svg('edit')}</button><button class="icon-btn danger" data-record-action="delete" aria-label="${esc(t?.text)} ${r.start} 시간기록 삭제">${svg('close')}</button></div></div>`;}).join(''):'<p class="empty-message">같은 할 일도 여러 번 기록할 수 있어요. 시작·종료 시간을 추가해 보세요.</p>';
 const legacy=[...tasks.filter(t=>t.manualMinutes>0).map(t=>({id:t.id,kind:'task',text:t.text,n:t.manualMinutes})),...Object.entries(d.checks).filter(([,c])=>c.extraMinutes>0).map(([id,c])=>({id,kind:'label',text:getLabel(id)?.name||'이전 활동',n:c.extraMinutes}))];
 $('legacyTimeRecords').hidden=!legacy.length;$('legacyTimeRows').innerHTML=legacy.map(r=>`<div class="legacy-record-row"><span>${esc(r.text)} <small>구간 미입력</small></span><label><input type="number" min="0" max="${r.kind==='task'?1440:2880}" data-legacy-kind="${r.kind}" data-legacy-id="${esc(r.id)}" aria-label="${esc(r.text)} 이전 기록 시간(분)" value="${r.n}"> 분</label></div>`).join('');
}
function refreshSummaries(){renderStats();renderCalendar();renderWeekly();renderTenMinute();renderBaseline();}
function render(){
 const [,month,date]=selectedDay.split('-').map(Number);$('dateHeading').textContent=`${month}월 ${date}일`;$('weekdayHeading').textContent=['일요일','월요일','화요일','수요일','목요일','금요일','토요일'][weekday(selectedDay)];$('datePicker').value=selectedDay;$('footerDate').textContent=selectedDay.replaceAll('-',' / ');
 updateSaveStatus();
 document.querySelectorAll('[data-filter]').forEach(b=>{b.classList.toggle('active',b.dataset.filter===filter);b.setAttribute('aria-pressed',b.dataset.filter===filter);});day();renderTasks();renderTimeRecords();renderChecklist();refreshSummaries();
}
function resetRecordForm(){editingRecordId=null;$('timeRecordForm').reset();$('saveRecordBtn').textContent='기록 추가';$('cancelRecordEdit').hidden=true;}
async function goDate(value){if(!validDate(value))return;baselineStroke=null;paintStroke=null;selectedPaintTaskId=null;eraseMode=false;await saveNow();resetRecordForm();selectedDay=value;viewMonth=value.slice(0,7);render();save();}
function setUndo(message) {
  undoSnapshot = { data: clone(db()), after: null };
  $('undoMessage').textContent = message;
  $('undoBar').hidden = false;
}
function undoLast() {
  if (!undoSnapshot) return;
  actual = undoSnapshot.data;
  undoSnapshot = null;
  $('undoBar').hidden = true;
  resetRecordForm();
  render();
  save();
  toast('이전 상태로 되돌렸어요.');
}
function confirmAction(title,message,action,label='확인'){$('confirmTitle').textContent=title;$('confirmMessage').textContent=message;$('confirmAction').textContent=label;confirmCallback=action;$('confirmDialog').showModal();}
function taskForElement(el){const row=el.closest('[data-task]');return row&&day().tasks.find(t=>t.id===row.dataset.task);}
function addTask(categoryId,text){
 if(!text.trim()||catalog().length>=10000)return null;
 const def={id:uid(),name:text.trim().slice(0,500),color:taskColorAt(catalog().length),minutes:0,archived:false};catalog().push(def);
 const t=day().tasks.find(t=>t.trackId===def.id);t.catalogDefault=false;return t;
}
function moveTasks(ids,destination){
 if(!validDate(destination)||destination===selectedDay)return false;const src=day(),moving=src.tasks.filter(t=>ids.includes(t.id)&&!t.done&&!t.movedTo&&taskIsPlanned(t,src));if(!moving.length)return false;
 const target=db().days[destination]||blankDay();target.tasks=target.tasks.filter(t=>!t.catalogDefault||taskIsPlanned(t,target)||!moving.some(x=>x.trackId===t.trackId));if(target.tasks.length+moving.length>10000){toast('옮길 날짜의 할 일이 많아요. 다른 날짜를 골라 주세요.');return false;}setUndo('할 일을 이월했어요. 시간기록은 원래 날짜에 남겨 두었습니다.');db().days[destination]=target;
 for(const t of moving){const copy={...clone(t),id:uid(),manualMinutes:0,actualMinutes:0,priority:t.priority&&target.tasks.filter(x=>x.priority&&!x.movedTo).length<3,carriedFrom:selectedDay,originTaskId:t.originTaskId||t.id};copy.catalogDefault=false;delete copy.movedTo;delete copy.recurringId;target.tasks.push(copy);if(t.recurringId&&!src.skippedRepeats.includes(t.recurringId))src.skippedRepeats.push(t.recurringId);if(taskMinutes(t,src)>0){t.movedTo=destination;t.priority=false;}else src.tasks=src.tasks.filter(x=>x.id!==t.id);}
 render();save();toast(`${moving.length}개를 ${destination.slice(5).replace('-','/')}로 옮겼어요.`);return true;
}
function openRepeat(taskId=null,ruleId=null){
 const t=taskId?day().tasks.find(t=>t.id===taskId):null,r=ruleId?ruleFor(ruleId):t?taskRepeatRule(t):null;if(!t&&!r)return;if($('manageDialog').open)$('manageDialog').close();repeatState={taskId,ruleId:r?.id||null};$('repeatTaskName').textContent=t?.text||r.text;$('repeatStart').textContent=`${selectedDay.replaceAll('-','.')}부터 적용`;$('repeatDays').innerHTML=WEEKDAYS.map(([n,name])=>`<label class="weekday-choice"><input type="checkbox" name="repeatDay" value="${n}" ${r?.weekdays.includes(n)?'checked':''}><span>${name}</span></label>`).join('');$('clearRepeat').hidden=!r;$('repeatDialog').showModal();
}
function applyRepeat(weekdays){
 const d=day(),t=d.tasks.find(t=>t.id===repeatState.taskId),old=ruleFor(repeatState.ruleId),base=t||old;if(!base)return;
 if(!old&&!weekdays.length){toast('고정할 요일을 하나 이상 선택해 주세요.');return;}
 if(db().recurringTasks.length>=2000&&weekdays.length){toast('요일 고정 목록이 많아요. 목록을 정리해 주세요.');return;}
 setUndo(weekdays.length?'요일 고정을 저장했어요.':'요일 고정을 해제했어요.');if(old)old.endDate=shiftDay(selectedDay,-1);
 const next=weekdays.length?{id:uid(),trackId:base.trackId,color:base.color,text:base.text,category:base.category,checklistId:base.checklistId||null,minutes:base.minutes||definitionFor(base.trackId)?.minutes||0,weekdays,startDate:selectedDay,endDate:null}:null;
 if(next)db().recurringTasks.push(next);
 for(const [date,record]of Object.entries(db().days))if(date>=selectedDay){
  if(old&&next&&record.skippedRepeats.includes(old.id)&&!record.skippedRepeats.includes(next.id))record.skippedRepeats.push(next.id);
  for(const item of record.tasks){const wasOld=old&&item.recurringId===old.id;if(item.trackId!==base.trackId||item.movedTo||(!wasOld&&item!==t&&!item.catalogDefault))continue;
   if(next&&matchesRule(next,date)&&!record.skippedRepeats.includes(next.id)){item.recurringId=next.id;if(item.catalogDefault||!item.customized)item.minutes=next.minutes;item.catalogDefault=false;}
   else{if(wasOld)delete item.recurringId;if((wasOld||item.catalogDefault)&&!item.done&&!item.priority&&!item.customized&&!taskMinutes(item,record)){item.catalogDefault=true;item.minutes=0;}}
  }
 }
 $('repeatDialog').close();render();save();toast(next?'선택한 요일에 계획을 반복해요. 등록한 라벨은 매일 기본 목록에 표시됩니다.':'요일 고정을 해제했어요. 라벨은 기본 목록에 남아 있습니다.');
}
function renderManager(){
 renderWeeklyGroupManager();const active=catalog().filter(d=>!d.archived),tasks=day().tasks;$('manageDate').textContent='등록한 라벨은 오늘의 할 일·시간기록·기준계획표에 기본으로 표시됩니다.';
 $('catalogTaskList').innerHTML=active.length?active.map(d=>{const t=tasks.find(t=>t.trackId===d.id&&!t.movedTo);return `<div class="manage-item"><span class="name"><i class="label-dot" style="--color:${d.color}"></i><span>${esc(d.name)}<small>기본 목표 ${duration(d.minutes)}</small></span></span><div class="button-group">${t?`<button class="btn" data-repeat-pair="${esc(t.id)}">${repeatCaption(t)}</button>`:''}<button class="btn" data-edit-pair="${esc(d.id)}" data-pair-origin="tasks">편집</button></div></div>`;}).join(''):'<p class="empty-message">할 일을 추가하면 같은 이름과 색의 라벨이 함께 만들어져요.</p>';
 $('catalogLabelList').innerHTML=active.length?active.map(d=>`<div class="manage-item"><span class="catalog-label-chip" style="${tintStyle(d.color)}">${esc(d.name)}</span><button class="btn" data-edit-pair="${esc(d.id)}" data-pair-origin="labels">라벨 편집</button></div>`).join(''):'<p class="empty-message">연결된 라벨이 아직 없어요.</p>';
 $('catalogArchiveList').innerHTML=catalog().filter(d=>d.archived).map(d=>`<div class="manage-item"><span class="name"><i class="label-dot" style="--color:${d.color}"></i>${esc(d.name)}</span><div class="button-group"><button class="btn" data-restore-pair="${esc(d.id)}">복원</button><button class="btn danger" data-delete-pair="${esc(d.id)}">삭제</button></div></div>`).join('')||'<p class="empty-message">보관한 항목이 없어요.</p>';
 const rules=db().recurringTasks.filter(r=>!r.endDate||r.endDate>=selectedDay);$('repeatList').innerHTML=rules.length?rules.map(r=>`<div class="manage-item"><span class="name"><i class="label-dot" style="--color:${r.color}"></i>${esc(r.text)}<small>${WEEKDAYS.filter(([n])=>r.weekdays.includes(n)).map(([,name])=>name).join('·')}</small></span><button class="btn" data-edit-rule="${esc(r.id)}">요일 편집</button></div>`).join(''):'<p class="empty-message">할 일의 ‘요일 고정’에서 반복할 요일을 선택하세요.</p>';
}
function openManager(){resetWeeklyGroupForm();renderManager();$('manageDialog').showModal();}
function focusTimeRecord(taskId=null){resetRecordForm();if(taskId){selectedPaintTaskId=taskId;eraseMode=false;renderTenMinute();$('timeRecordsSection').scrollIntoView({behavior:'smooth',block:'start'});$('paintTaskList').querySelector(`[data-paint-task="${CSS.escape(taskId)}"]`)?.focus({preventScroll:true});}else{$('rangeDetails').open=true;$('recordTask').focus();$('timeRecordForm').scrollIntoView({behavior:'smooth',block:'center'});}}
function overlaps(candidate,skipId){
 const stamp=date=>Date.parse(date+'T00:00:00Z')/60000,base=stamp(selectedDay),a=base+recordStart(candidate),b=a+recordMinutes(candidate);
 for(const date of [shiftDay(selectedDay,-1),selectedDay,shiftDay(selectedDay,1)])for(const r of db().days[date]?.timeRecords||[]){if(date===selectedDay&&r.id===skipId)continue;const x=stamp(date)+recordStart(r),y=x+recordMinutes(r);if(a<y&&b>x)return true;}return false;
}
initTenMinute();initBaseline();initManagementAndCopy();initBaselineViewAndCopy();initQuickNavigation();initPlannerWindow();initWeeklyGrouping();
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon));render();
$('datePicker').addEventListener('change',e=>{if(validDate(e.target.value))goDate(e.target.value);else e.target.value=selectedDay;});$('prevDay').onclick=()=>goDate(shiftDay(selectedDay,-1));$('nextDay').onclick=()=>goDate(shiftDay(selectedDay,1));$('todayBtn').onclick=()=>goDate(today());$('monthToday').onclick=()=>goDate(today());$('prevWeek').onclick=()=>goDate(shiftDay(selectedDay,-7));$('nextWeek').onclick=()=>goDate(shiftDay(selectedDay,7));$('prevMonth').onclick=()=>{const next=shiftMonth(viewMonth,-1);if(validDate(next+'-15')){viewMonth=next;renderCalendar();}};$('nextMonth').onclick=()=>{const next=shiftMonth(viewMonth,1);if(validDate(next+'-15')){viewMonth=next;renderCalendar();}};$('monthGrid').onclick=e=>{const b=e.target.closest('[data-date]');if(b)goDate(b.dataset.date);};
$('undoBtn').onclick=undoLast;
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;renderTasks();});
$('taskAddForm').onsubmit=e=>{e.preventDefault();const input=$('taskAddText'),t=addTask(null,input.value);if(!t)return;input.value='';selectedPaintTaskId=t.id;eraseMode=false;renderTasks();renderTimeRecords();refreshSummaries();save();input.focus();};
$('taskGroups').addEventListener('input',e=>{
 const t=taskForElement(e.target),field=e.target.dataset.field;if(!t)return;
 if(field==='text'){t.text=e.target.value;t.customized=true;syncFutureField(t,'text');renderTimeRecords();refreshSummaries();save();}
 else if(field==='minutes'){t.catalogDefault=false;t.minutes=minutes(e.target.value);t.customized=true;syncFutureField(t,'minutes');e.target.closest('[data-task]').querySelector('.task-diff').outerHTML=diffMarkup(t,day());refreshSummaries();save();}
 else if(field==='color'){setTaskColor(t,e.target.value);e.target.closest('[data-task]').setAttribute('style',tintStyle(t.color));renderTimeRecords();refreshSummaries();save();}
});
$('taskGroups').addEventListener('change',e=>{const t=taskForElement(e.target);if(!t)return;if(e.target.dataset.field==='minutes')e.target.value=t.minutes||'';if(e.target.dataset.field==='text'&&!t.text.trim()){t.text='제목 없는 할 일';e.target.value=t.text;syncFutureField(t,'text');renderTimeRecords();refreshSummaries();save();}});
$('taskGroups').addEventListener('click',e=>{
 const b=e.target.closest('[data-action]'),t=b&&taskForElement(b);if(!t)return;
 if(b.dataset.action==='check'&&!t.movedTo){t.done=!t.done;renderTasks();refreshSummaries();save();}
 if(b.dataset.action==='star'&&!t.movedTo){if(!t.priority&&day().tasks.filter(x=>x.priority&&!x.movedTo).length>=3){toast('중요한 일은 3개까지 고를 수 있어요.');return;}t.priority=!t.priority;renderTasks();save();}
 if(b.dataset.action==='tomorrow')moveTasks([t.id],shiftDay(selectedDay,1));
 if(b.dataset.action==='repeat')openRepeat(t.id);
 if(b.dataset.action==='log')focusTimeRecord(t.id);
 if(b.dataset.action==='delete')requestDeletePair(t.trackId);

});
$('repeatForm').onsubmit=e=>{e.preventDefault();applyRepeat([...$('repeatDays').querySelectorAll('input:checked')].map(el=>Number(el.value)));};$('clearRepeat').onclick=()=>applyRepeat([]);
$('addRecordBtn').onclick=()=>focusTimeRecord();$('cancelRecordEdit').onclick=resetRecordForm;
$('timeRecordForm').onsubmit=e=>{
 e.preventDefault();const d=day(),taskId=$('recordTask').value,t=d.tasks.find(t=>t.id===taskId);if(!t){toast('시간을 기록할 할 일을 선택해 주세요.');return;}const r={id:editingRecordId||uid(),taskId,start:$('recordStart').value,end:$('recordEnd').value,nextDay:$('recordNextDay').checked};applyPlannerOffsets(r,editingRecordId?day().timeRecords.find(x=>x.id===editingRecordId):null);const n=recordMinutes(r);
 if(!Number.isFinite(n)||n<=0||n>1440){toast('시작·종료 시간을 확인해 주세요. 자정을 넘기면 ‘다음 날’을 선택하세요.');return;}
 if(overlaps(r,editingRecordId)){toast('다른 시간기록과 겹쳐요. 시작·종료 시간을 확인해 주세요.');return;}
 if(!editingRecordId&&d.timeRecords.length>=2000){toast('오늘의 시간기록이 많아요. 기록을 정리해 주세요.');return;}
 setUndo(editingRecordId?'시간기록을 수정했어요.':'시간기록을 추가했어요.');const idx=d.timeRecords.findIndex(x=>x.id===editingRecordId);if(idx>=0)d.timeRecords[idx]=r;else d.timeRecords.push(r);resetRecordForm();renderTasks();renderTimeRecords();$('recordTask').value=taskId;refreshSummaries();save();toast(`${duration(n)}을 기록했어요.`);
};
$('timeRecordRows').onclick=e=>{const b=e.target.closest('[data-record-action]'),row=b?.closest('[data-record]'),r=row&&day().timeRecords.find(r=>r.id===row.dataset.record);if(!r)return;if(b.dataset.recordAction==='edit'){editingRecordId=r.id;$('recordTask').value=r.taskId;$('recordStart').value=r.start;$('recordEnd').value=r.end;$('recordNextDay').checked=r.nextDay;$('saveRecordBtn').textContent='수정 저장';$('cancelRecordEdit').hidden=false;$('recordStart').focus();}else{setUndo('시간기록을 삭제했어요.');day().timeRecords=day().timeRecords.filter(x=>x.id!==r.id);if(editingRecordId===r.id)resetRecordForm();renderTasks();renderTimeRecords();refreshSummaries();save();}};
$('legacyTimeRows').addEventListener('change',e=>{const {legacyKind,legacyId}=e.target.dataset;if(!legacyId)return;const n=Math.max(0,Math.min(legacyKind==='task'?1440:2880,Math.round(Number(e.target.value)||0)));setUndo('이전 시간기록을 수정했어요.');if(legacyKind==='task')day().tasks.find(t=>t.id===legacyId).manualMinutes=n;else day().checks[legacyId].extraMinutes=n;renderTasks();renderTimeRecords();refreshSummaries();save();});
$('checklistForm').onsubmit=e=>{e.preventDefault();const lines=$('checklistText').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),d=day();if(!lines.length)return;if(lines.some(x=>x.length>500)||d.checklistItems.length+lines.length>1000){toast('각 항목은 500자, 하루 1,000개까지 작성할 수 있어요.');return;}d.checklistItems.push(...lines.map(text=>({id:uid(),text,done:false})));$('checklistText').value='';renderChecklist();save();$('checklistText').focus();};
$('addChecklistBtn').onclick=()=>$('checklistText').focus();
$('checklistRows').addEventListener('click',e=>{const b=e.target.closest('[data-check-action]'),row=b?.closest('[data-free-check]'),item=row&&day().checklistItems.find(c=>c.id===row.dataset.freeCheck);if(!item)return;if(b.dataset.checkAction==='toggle')item.done=!item.done;else{setUndo('체크리스트 항목을 삭제했어요.');day().checklistItems=day().checklistItems.filter(c=>c.id!==item.id);}renderChecklist();save();});
$('checklistRows').addEventListener('input',e=>{if(!e.target.hasAttribute('data-check-text'))return;const item=day().checklistItems.find(c=>c.id===e.target.closest('[data-free-check]').dataset.freeCheck);if(item){item.text=e.target.value;save();}});
$('checklistRows').addEventListener('change',e=>{if(e.target.hasAttribute('data-check-text')&&!e.target.value.trim()){const item=day().checklistItems.find(c=>c.id===e.target.closest('[data-free-check]').dataset.freeCheck);item.text='확인할 내용';e.target.value=item.text;save();}});
document.addEventListener('click',e=>{const repeat=e.target.closest('[data-edit-rule]');if(repeat)openRepeat(null,repeat.dataset.editRule);});
$('manageBtn').onclick=openManager;$('addTaskBtn').onclick=()=>$('taskAddText').focus();
$('carryBtn').onclick=()=>{const tasks=day().tasks.filter(t=>!t.done&&!t.movedTo&&taskIsPlanned(t,day()));if(!tasks.length){toast('이월할 미완료 할 일이 없어요.');return;}$('carryDescription').textContent=`${selectedDay.slice(5).replace('-','/')}의 미완료 할 일 ${tasks.length}개를 옮깁니다.`;$('carryList').innerHTML=tasks.map(t=>`<div class="carry-item"><span>${esc(t.text)}</span><small>실제 ${duration(taskMinutes(t,day()))}</small></div>`).join('');$('carryDate').value=shiftDay(selectedDay,1);$('carryDialog').showModal();};$('confirmCarry').onclick=()=>{if(moveTasks(day().tasks.filter(t=>!t.done&&!t.movedTo&&taskIsPlanned(t,day())).map(t=>t.id),$('carryDate').value))$('carryDialog').close();else toast('다른 날짜를 골라 주세요.');};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());$('confirmAction').onclick=()=>{const cb=confirmCallback;confirmCallback=null;$('confirmDialog').close();cb?.();};document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
$('printBtn').onclick=()=>window.print();
if (!readError) saveNow();
})();
