'use strict';
const $ = id => document.getElementById(id);
const STORAGE_KEY = 'mph.portfolio.v1.career.planner';
const START = 2000 * 12;
let projectPayloadExtras = {};
const COPY_PROMPTS={
 interview:'가상의 지원 경험에서 문제, 맡은 역할, 실행, 확인한 결과를 차례로 질문해 주세요.',
 essay:'선택한 공고와 작성자가 제공한 메모로 지원 동기 초안을 만들어 주세요. 근거가 없는 성과는 추가하지 마세요.',
 preparation:'공고의 업무와 작성한 답변을 바탕으로 면접관이 물을 후속 질문 세 가지를 제안해 주세요.'
};
function nowKST(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
const INITIAL_CALENDAR_DATE=nowKST()<'2000-01-01'?'2000-01-01':nowKST();
let cursor = Math.max(START,Number(INITIAL_CALENDAR_DATE.slice(0,4))*12+Number(INITIAL_CALENDAR_DATE.slice(5,7))-1), editingId = null, toastTimer;
let events = [], companies = [], schedules = [], snapshotId = null, sharedOrder = [], employmentTypes = ['신입','계약직','인턴'], scheduleTypes = ['1차면접','2차면접','최종면접','ncs 시험'], companiesHidden = false, appliedBatches = [];
let selectedScheduleCompanyId = null, editingScheduleId = null, pickerIndex = -1;
let scheduleStatuses=['완료','미실시'],calendarView='full',calendarDayStatuses={},calendarStatusFilter='',interviewResult='';
const DEFAULT_REJECTION_REASONS=['서류불합격','필기 불합격','1차면접 불합격','2차면접 불합격','최종면접 불합격'];
let rejectionReasons=[...DEFAULT_REJECTION_REASONS],rejectionCompanyId=null;
const COMPANY_STATUSES=['관심','작성 중','지원 완료','서류 합격','면접 진행','최종 합격','불합격','지원 취소'];
const SUBMITTED_STATUSES=new Set(['지원 완료','서류 합격','면접 진행','최종 합격','불합격']);
const STAGE_STATUSES=['서류 합격','면접 진행','최종 합격','불합격'];
let stageEditingCompanyId=null;
function companyStageStatuses(company){const stored=Array.isArray(company?.stageStatuses)?company.stageStatuses:[];return STAGE_STATUSES.filter(status=>stored.includes(status)||company?.status===status);}
function applyCompanyStatus(company,status){const stages=companyStageStatuses(company);if(STAGE_STATUSES.includes(status)&&!stages.includes(status))stages.push(status);company.stageStatuses=STAGE_STATUSES.filter(value=>stages.includes(value));company.status=status;}
function matchesApplicationStatus(company,selected){if(!selected)return true;const stages=companyStageStatuses(company);if(selected==='지원 완료')return SUBMITTED_STATUSES.has(company?.status)||stages.length>0;return STAGE_STATUSES.includes(selected)?stages.includes(selected):company?.status===selected;}
const EPISODES=[{code:'A',label:'A · 문제 발견'},{code:'B',label:'B · 협업 경험'},{code:'C',label:'C · 운영 개선'}];
const EPISODE_CODES=new Set(EPISODES.map(item=>item.code));
let essayEpisodeFilters=['',''],activeEpisodeMenu=null;
const openJobs = new Set(), openAnswers = new Set();
function questionEpisodeSlots(q){const slots=Array.isArray(q.episodes)?[...q.episodes]:[];while(slots.length<2)slots.push('');return slots;}
function copyQuestionData(q){return {...q,episodes:questionEpisodeSlots(q)};}
const two = n => String(n).padStart(2,'0');
const dayKey = (y,m,d) => `${y}-${two(m+1)}-${two(d)}`;
function validEvent(e) {
 if(!e || typeof e.id!=='string' || e.id.length>200 || typeof e.name!=='string' || !e.name.trim() || e.name.length>150) return false;
 if(e.date===null&&e.time===null)return true;if(typeof e.date!=='string'||!(e.time===null||typeof e.time==='string'))return false;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(e.date) || e.date<'2000-01-01' || !(e.time===null||/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))) return false;
 const [y,m,d]=e.date.split('-').map(Number), dt=new Date(Date.UTC(y,m-1,d));
 return y<=9999 && dayKey(dt.getUTCFullYear(),dt.getUTCMonth(),dt.getUTCDate())===e.date;
}
function parseData(raw) {
 const data=JSON.parse(raw);
 if(data&&typeof data==='object'&&typeof workspaceFeatureError==='function'){const error=workspaceFeatureError(data);if(error)throw new Error(error);}
 if(!data || ![1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16].includes(data.version) || !Array.isArray(data.events) || !data.events.every(validEvent) || new Set(data.events.map(e=>e.id)).size!==data.events.length) throw new Error('Invalid data');
 for(const e of data.events){if(e.questions!==undefined && (!Array.isArray(e.questions) || !e.questions.every(validQuestion) || new Set(e.questions.map(q=>q.id)).size!==e.questions.length))throw new Error('Invalid questions');}
 const rows=data.companies===undefined?data.events.map(companyFromEvent):Array.isArray(data.companies)?data.companies.map(c=>({...c,region:c.region??'',employmentType:c.employmentType||'신입',roles:c.roles===undefined?splitRoles(c.role||''):c.roles,rejectionReason:c.rejectionReason??'',checkNote:c.checkNote??'',postingUrl:c.postingUrl??'',duties:c.duties??'',preferredQualifications:c.preferredQualifications??''})):data.companies;
 if(!Array.isArray(rows)||!rows.every(validCompany)||new Set(rows.map(c=>c.id)).size!==rows.length)throw new Error('Invalid companies');
 for(const key of ['sharedOrder','employmentTypes','scheduleTypes','scheduleStatuses','rejectionReasons','appliedBatches'])if(data[key]!==undefined&&(!Array.isArray(data[key])||!data[key].every(v=>typeof v==='string'&&v.length<=220)))throw new Error('Invalid settings');
 const rawSchedules=data.schedules||[],scheduleRows=Array.isArray(rawSchedules)?rawSchedules.map(s=>({...s,status:s.status??'미실시'})):rawSchedules,companyIds=new Set(rows.map(c=>c.id));if(!Array.isArray(scheduleRows)||!scheduleRows.every(s=>validSchedule(s)&&(s.companyId===null||companyIds.has(s.companyId)))||new Set(scheduleRows.map(s=>s.id)).size!==scheduleRows.length)throw new Error('Invalid schedules');
 if(data.interviewResult!==undefined&&typeof data.interviewResult!=='string')throw new Error('Invalid interview result');
 if(data.calendarStatusFilter!==undefined&&data.calendarStatusFilter!==''&&!COMPANY_STATUSES.includes(data.calendarStatusFilter))throw new Error('Invalid calendar month filter');
 if(data.calendarDayStatuses!==undefined&&(!data.calendarDayStatuses||typeof data.calendarDayStatuses!=='object'||Array.isArray(data.calendarDayStatuses)||!Object.entries(data.calendarDayStatuses).every(([date,status])=>validDate(date)&&COMPANY_STATUSES.includes(status))))throw new Error('Invalid calendar day filters');
 if(data.questionImports!==undefined&&!Array.isArray(data.questionImports))throw new Error('Invalid question imports');const questionImports=[...(data.questionImport?[data.questionImport]:[]),...(data.questionImports||[])];
 for(const update of questionImports){if(!update||typeof update.batch!=='string'||!update.batch.trim()||update.batch.length>220||!Array.isArray(update.eventIds)||!update.eventIds.every(id=>typeof id==='string'&&data.events.some(e=>e.id===id))||new Set(update.eventIds).size!==update.eventIds.length)throw new Error('Invalid question import');const aliases=update.aliases||{};if(typeof aliases!=='object'||Array.isArray(aliases)||!Object.entries(aliases).every(([id,names])=>update.eventIds.includes(id)&&Array.isArray(names)&&names.every(name=>typeof name==='string'&&name.trim()&&name.length<=150)))throw new Error('Invalid question aliases');const renames=update.renames||{};if(typeof renames!=='object'||Array.isArray(renames)||!Object.entries(renames).every(([id,name])=>update.eventIds.includes(id)&&typeof name==='string'&&name.trim()&&name.length<=150))throw new Error('Invalid company renames');}
 return {...data,version:16,events:data.events.map(e=>({...e,id:e.id,name:e.name.trim(),date:e.date,time:e.time,questions:(e.questions||[]).map(q=>({...q,id:q.id,prompt:q.prompt,limit:q.limit,answer:q.answer,episodes:questionEpisodeSlots(q),...(q.unlimited===true?{unlimited:true}:{})}))})),companies:rows.map(c=>({...c,id:c.id,eventId:c.eventId,name:c.name,region:c.region,employmentType:c.employmentType,roles:c.roles.length?[...c.roles]:[''],status:c.status,stageStatuses:companyStageStatuses(c),rejectionReason:c.rejectionReason,note:c.note,checkNote:c.checkNote,postingUrl:c.postingUrl,duties:c.duties,preferredQualifications:c.preferredQualifications,requirements:typeof c.requirements==='string'?c.requirements:'',...(c.source&&typeof c.source==='object'?{source:c.source}:{})})),schedules:scheduleRows.map(s=>({...s,id:s.id,companyId:s.companyId,date:s.date,type:s.type,status:s.status})),snapshotId:typeof data.snapshotId==='string'?data.snapshotId:null,sharedOrder:[...new Set(data.sharedOrder||[])],employmentTypes:[...new Set(['신입','계약직','인턴',...(data.employmentTypes||[]),...rows.map(c=>c.employmentType)].filter(v=>v.trim()&&v.length<=100))],scheduleTypes:[...new Set(['1차면접','2차면접','최종면접','ncs 시험',...(data.scheduleTypes||[]),...scheduleRows.map(s=>s.type)].filter(v=>v.trim()&&v.length<=100))],scheduleStatuses:[...new Set(['완료','미실시',...(data.scheduleStatuses||[]),...scheduleRows.map(s=>s.status)].filter(v=>v.trim()&&v.length<=100))],calendarView:['full','compact','schedules'].includes(data.calendarView)?data.calendarView:'full',calendarDayStatuses:{...(data.calendarDayStatuses||{})},calendarStatusFilter:data.calendarStatusFilter??'',interviewResult:data.interviewResult??'',rejectionReasons:[...new Set([...DEFAULT_REJECTION_REASONS,...(data.rejectionReasons||[]),...rows.map(c=>c.rejectionReason)].filter(v=>v.trim()&&v.length<=100))],companiesHidden:data.companiesHidden===true,appliedBatches:[...new Set(data.appliedBatches||[])],importBatch:typeof data.importBatch==='string'?data.importBatch:null,repairBatch:typeof data.repairBatch==='string'&&data.repairBatch.length<=220?data.repairBatch:null,questionImports:questionImports.map(update=>({batch:update.batch,eventIds:[...update.eventIds],aliases:Object.fromEntries(Object.entries(update.aliases||{}).map(([id,names])=>[id,[...names]])),renames:{...(update.renames||{})}}))};
}
function validQuestion(q){return q && typeof q.id==='string' && q.id.length>0 && q.id.length<=200 && typeof q.prompt==='string' && typeof q.answer==='string' && (q.limit===null || (Number.isSafeInteger(q.limit)&&q.limit>0&&q.limit<=1000000)) && (q.episodes===undefined || (Array.isArray(q.episodes)&&q.episodes.every(code=>typeof code==='string'&&(code===''||EPISODE_CODES.has(code))))) && (q.unlimited===undefined||typeof q.unlimited==='boolean') && (q.unlimited!==true||q.limit===null);}
function validCompany(c){return c&&typeof c.id==='string'&&c.id.length>0&&c.id.length<=200&&(c.eventId===null||(typeof c.eventId==='string'&&c.eventId.length<=200))&&typeof c.name==='string'&&c.name.length<=150&&typeof c.region==='string'&&c.region.length<=100&&typeof c.employmentType==='string'&&c.employmentType.length<=100&&Array.isArray(c.roles)&&c.roles.every(v=>typeof v==='string'&&v.length<=150)&&COMPANY_STATUSES.includes(c.status)&&typeof c.rejectionReason==='string'&&c.rejectionReason.length<=100&&typeof c.note==='string'&&typeof c.checkNote==='string'&&typeof c.postingUrl==='string'&&c.postingUrl.length<=4000&&typeof c.duties==='string'&&typeof c.preferredQualifications==='string'&&(c.stageStatuses===undefined||(Array.isArray(c.stageStatuses)&&c.stageStatuses.every(status=>STAGE_STATUSES.includes(status))));}
function splitRoles(text){const roles=text.split(/\s+or\s+/i).map(v=>v.trim()).filter(Boolean);return roles.length?roles:[''];}
function companyFromEvent(e){return {id:newId(),eventId:e.id,name:e.name,region:'',employmentType:'신입',roles:[''],status:'관심',stageStatuses:[],rejectionReason:'',note:'',checkNote:'',postingUrl:'',duties:'',preferredQualifications:''};}
function validSchedule(s){return scheduleRecordValid(s);}
function validDate(date){return typeof date==='string'&&validEvent({id:'check',name:'check',date,time:'00:00'});}
function payload(){return {...projectPayloadExtras,version:16,events,companies,schedules,snapshotId,sharedOrder,employmentTypes,scheduleTypes,scheduleStatuses,calendarView,calendarDayStatuses,calendarStatusFilter,interviewResult,rejectionReasons,companiesHidden,appliedBatches};}
function setState(data){projectPayloadExtras=Object.fromEntries(Object.entries(data).filter(([key])=>!['importBatch','repairBatch','questionImports'].includes(key)));events=data.events;companies=data.companies;schedules=data.schedules;snapshotId=data.snapshotId;sharedOrder=data.sharedOrder;employmentTypes=data.employmentTypes;scheduleTypes=data.scheduleTypes;scheduleStatuses=data.scheduleStatuses;calendarView=data.calendarView;calendarDayStatuses=data.calendarDayStatuses;calendarStatusFilter=data.calendarStatusFilter;interviewResult=data.interviewResult;rejectionReasons=data.rejectionReasons;companiesHidden=data.companiesHidden;appliedBatches=data.appliedBatches;for(const c of companies){const e=events.find(e=>e.id===c.eventId);if(e&&c.name.trim())e.name=c.name.trim();}}
function projectDistrictRegion(value) {
  const text = String(value || '').normalize('NFC').trim();
  if (!text) return '';
  const districts = [...text.matchAll(/(?:^|[\s,/|·(])([가-힣]{1,6}구)(?=$|[\s,/|·)\d])/g)].map(match => match[1]);
  if (districts.length) return [...new Set(districts)].join(' / ');
  const seoul = new Set('강남 강동 강북 강서 관악 광진 구로 금천 노원 도봉 동대문 동작 마포 서대문 서초 성동 성북 송파 양천 영등포 용산 은평 종로 중 중랑'.split(' '));
  if (seoul.has(text)) return text + '구';
  // Cities and counties without a known district retain their real administrative name.
  const municipalities = [...text.matchAll(/(?:^|[\s,/|·(])([가-힣]{1,6}(?:시|군))(?=$|[\s,/|·)\d])/g)]
    .map(match => match[1]).filter(name => !/특별시$|광역시$/.test(name) && !['서울시', '부산시', '대구시', '인천시', '대전시', '울산시'].includes(name));
  return [...new Set(municipalities)].join(' / ');
}

// Shared by the calendar's registration, editing, recovery, and exported HTML.
function scheduleRecordValid(s){
 const linked=typeof s?.companyId==='string'&&s.companyId.length>0&&s.companyId.length<=200;
 const standalone=s?.companyId===null&&typeof s.name==='string'&&!!s.name.trim()&&s.name.length<=150;
 const mode=s?.entryMode,validMode=mode===undefined||mode==='linked'&&linked||standalone&&(mode==='standalone'||mode==='certificate'||customScheduleModeValue(mode));
 return !!s&&typeof s.id==='string'&&s.id.length>0&&s.id.length<=200&&(linked||standalone)&&validMode&&typeof s.type==='string'&&!!s.type.trim()&&s.type.length<=100&&typeof s.status==='string'&&!!s.status.trim()&&s.status.length<=100&&validDate(s.date)&&(s.time===undefined||s.time===null||typeof s.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time));
}
function customScheduleModeValue(value){return typeof value==='string'&&/^custom-[A-Za-z0-9_-]{1,190}$/.test(value);}
function scheduleEntryModes(){return [{value:'linked',label:'지원기업과 연결'},{value:'standalone',label:'면접 일정만 등록'},{value:'certificate',label:'자격증 시험'},...(Array.isArray(projectPayloadExtras.scheduleEntryModes)?projectPayloadExtras.scheduleEntryModes.filter(mode=>customScheduleModeValue(mode?.value)&&typeof mode.label==='string'&&!!mode.label.trim()&&mode.label.length<=100):[])];}
function scheduleModeLabel(value){return scheduleEntryModes().find(mode=>mode.value===value)?.label||(value==='certificate'?'자격증 시험':'개별 일정');}
function scheduleModeDefaultType(value){return value==='linked'||value==='standalone'?'1차면접':scheduleEntryModes().find(mode=>mode.value===value)?.label||'자격증 시험';}
function renderScheduleEntryModes(){
 for(const id of ['scheduleEntryMode','newScheduleMode']){const select=$(id);if(!select)continue;const selected=select.value;select.replaceChildren();for(const mode of scheduleEntryModes()){const option=el('option','',mode.label);option.value=mode.value;select.append(option);}select.value=scheduleEntryModes().some(mode=>mode.value===selected)?selected:'linked';}
}
function beginScheduleModeAddition(form){
 const top=form==='top',input=$(top?'scheduleNewModeName':'newScheduleModeName'),button=$(top?'addScheduleEntryMode':'addNewScheduleEntryMode');
 if(input.hidden){input.hidden=false;button.textContent='추가';input.focus();return;}
 const label=input.value.trim();if(!label||label.length>100){showToast('등록 방식 이름을 100자 이내로 입력해 주세요.');input.focus();return;}
 const existing=scheduleEntryModes().find(mode=>mode.label===label);let mode=existing;
 if(!mode){const stored=Array.isArray(projectPayloadExtras.scheduleEntryModes)?projectPayloadExtras.scheduleEntryModes:[];if(stored.length>=100){showToast('직접 추가한 등록 방식은 최대 100개까지 보관할 수 있습니다.');return;}mode={value:'custom-'+newId(),label};projectPayloadExtras.scheduleEntryModes=[...stored,mode];}
 renderScheduleEntryModes();setScheduleMode(form,mode.value);input.value='';input.hidden=true;button.textContent='+ 등록방식 추가';const saved=persist();showToast(saved?'등록 방식을 추가했습니다.':'등록 방식을 추가했습니다. HTML 파일로 저장해 주세요.');
}
function scheduleName(item,byCompany=new Map(companies.map(c=>[c.id,c]))){return item.companyId===null?item.name.trim():byCompany.get(item.companyId)?.name||'';}
function scheduleExists(item,byCompany=new Map(companies.map(c=>[c.id,c]))){return item.companyId===null?!!item.name?.trim():byCompany.has(item.companyId);}
function scheduleClock(item){return item.time||'시간 미정';}
function scheduleCompare(a,b,byCompany=new Map(companies.map(c=>[c.id,c]))){return (a.time||'99:99').localeCompare(b.time||'99:99')||scheduleName(a,byCompany).localeCompare(scheduleName(b,byCompany),'ko')||a.id.localeCompare(b.id);}
function scheduleCalendarButton(item,byCompany,compact){
 const company=byCompany.get(item.companyId),name=scheduleName(item,byCompany),clock=scheduleClock(item),button=el('button','event schedule-event');
 button.type='button';button.dataset.scheduleId=item.id;button.title=`${name} · ${item.date} ${clock} (한국 시간) · ${item.type} · 일정상태: ${item.status} · 클릭하여 수정`;
 button.append(el('span','event-name',compact?`${name} (${clock} · ${item.type})`:name),el('span','event-time',`${clock} · ${item.type}`),scheduleStateNode(item.status));
 if(company)appendCalendarDetails(button,company);else button.append(el('span','schedule-independent',scheduleModeLabel(item.entryMode)));
 button.addEventListener('click',()=>openScheduleEdit(item.id));return button;
}
function renderScheduleCompanyItems(container,c){
 const byCompany=new Map(companies.map(company=>[company.id,company])),items=schedules.filter(s=>s.companyId===c.id).sort((a,b)=>a.date.localeCompare(b.date)||scheduleCompare(a,b,byCompany)),list=el('div','company-schedules');
 if(!items.length)list.append(el('span','company-schedule-empty','등록된 일정 없음'));
 for(const item of items){const button=el('button','company-schedule-chip');button.type='button';button.dataset.scheduleId=item.id;button.append(el('span','',`${item.date} ${scheduleClock(item)}`),el('span','',item.type),scheduleStateNode(item.status,false));button.title=`${item.date} ${scheduleClock(item)} · ${item.type} · 일정상태: ${item.status}`;button.addEventListener('click',()=>openScheduleEdit(item.id));list.append(button);}
 const add=el('button','link-btn company-schedule-add','+ 일정');add.type='button';add.addEventListener('click',()=>beginScheduleForCompany(c.id));container.append(list,add);
}
function setScheduleMode(form,mode){
 const top=form==='top',choice=$(top?'scheduleEntryMode':'newScheduleMode'),previous=choice.dataset.scheduleMode||choice.value||'linked',selected=scheduleEntryModes().some(entry=>entry.value===mode)?mode:'linked',linked=selected==='linked';choice.value=selected;choice.dataset.scheduleMode=selected;
 const linkedFields=$(top?'scheduleLinkedFields':'newScheduleLinkedFields'),standaloneFields=$(top?'scheduleStandaloneFields':'newScheduleStandaloneFields'),company=$(top?'scheduleCompanySearch':'newScheduleCompany'),name=$(top?'scheduleStandaloneName':'newScheduleName');
 linkedFields.hidden=!linked;standaloneFields.hidden=linked;company.required=linked;company.disabled=!linked;name.required=!linked;name.disabled=linked;
 const label=$(top?'scheduleStandaloneLabel':'newScheduleNameLabel'),type=$(top?'scheduleType':'createScheduleType');
 if(label)label.textContent=selected==='certificate'?'자격증·시험 이름':selected==='standalone'?'회사명 또는 일정 이름':'일정 이름';
 name.placeholder=selected==='certificate'?'예: ADsP 필기시험':selected==='standalone'?'예: OO회사 면접':'예: 교육·행사 이름';
 if(!type.value.trim()||type.value===scheduleModeDefaultType(previous))type.value=scheduleModeDefaultType(selected);
 renderScheduleTypes();
 if(top&&!linked)hideSchedulePicker();
}
function initializeScheduleModes(){
 renderScheduleEntryModes();
 $('scheduleEntryMode').addEventListener('change',()=>setScheduleMode('top',$('scheduleEntryMode').value));
 $('newScheduleMode').addEventListener('change',()=>setScheduleMode('new',$('newScheduleMode').value));
 for(const form of ['top','new']){const top=form==='top',input=$(top?'scheduleNewModeName':'newScheduleModeName'),button=$(top?'addScheduleEntryMode':'addNewScheduleEntryMode');button.addEventListener('click',()=>beginScheduleModeAddition(form));input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();beginScheduleModeAddition(form);}else if(event.key==='Escape'){event.preventDefault();input.value='';input.hidden=true;button.textContent='+ 등록방식 추가';button.focus();}});}
 setScheduleMode('top',$('scheduleEntryMode').value);setScheduleMode('new',$('newScheduleMode').value);
}
function scheduleInputTime(id){const input=$(id);return input.validity?.badInput?'invalid':input.value||null;}
function finishScheduleCreation(item,dialog=false){
 if(!matchesName(scheduleName(item),$('calendarCompanyFilter').value))$('calendarCompanyFilter').value='';
 schedules.push(item);rememberScheduleType(item.type);calendarStatusFilter='';const saved=persist();
 if(dialog)$('newScheduleDialog').close();else hideSchedulePicker();goTo(item.date);
 showToast(saved?'일정을 등록했습니다.':'일정을 등록했습니다. HTML 파일로 저장해 주세요.');
}
function submitTopSchedule(e){
 e.preventDefault();const mode=$('scheduleEntryMode').value,standalone=mode!=='linked',company=companies.find(c=>c.id===selectedScheduleCompanyId);
 if(!scheduleEntryModes().some(entry=>entry.value===mode)){showToast('등록 방식을 선택해 주세요.');return;}
 if(!standalone&&(!company||$('scheduleCompanySearch').value!==company.name)){showToast('지원기업을 검색해 선택하거나 면접·자격증 시험 등 직접 등록 방식을 선택해 주세요.');$('scheduleCompanySearch').focus();return;}
 const item={id:newId(),companyId:standalone?null:company.id,...(standalone?{name:$('scheduleStandaloneName').value.trim()}:{}),...(mode==='certificate'||customScheduleModeValue(mode)?{entryMode:mode}:{}),date:$('scheduleDate').value,time:scheduleInputTime('scheduleTime'),type:$('scheduleType').value.trim(),status:'미실시'};
 if(!validSchedule(item)){showToast('회사명 또는 일정 이름·날짜·시간·일정 구분을 확인해 주세요.');return;}finishScheduleCreation(item);
}
function openScheduleCreation(companyId,date=''){
 closeNavigationDialogs();$('newScheduleForm').reset();const choice=$('newScheduleCompany');choice.replaceChildren();const placeholder=el('option','','지원기업을 선택하세요');placeholder.value='';choice.append(placeholder);
 for(const entry of orderedEntries().filter(entry=>entry.company?.name.trim())){const c=entry.company,option=el('option','',c.name+(c.region?.trim()?' · '+c.region.trim():''));option.value=c.id;choice.append(option);}
 choice.value=companyId||'';renderScheduleEntryModes();setScheduleMode('new',companyId?'linked':'standalone');$('newScheduleDate').value=date;$('newScheduleTime').value='';$('createScheduleType').value='1차면접';renderScheduleTypes();$('newScheduleDialog').showModal();$(companyId?'newScheduleDate':'newScheduleName').focus({preventScroll:true});
}
function submitNewSchedule(e){
 e.preventDefault();const mode=$('newScheduleMode').value,standalone=mode!=='linked',company=companies.find(c=>c.id===$('newScheduleCompany').value);
 if(!scheduleEntryModes().some(entry=>entry.value===mode)){showToast('등록 방식을 선택해 주세요.');return;}
 if(!standalone&&!company){showToast('지원기업을 선택하거나 면접·자격증 시험 등 직접 등록 방식을 선택해 주세요.');return;}
 const item={id:newId(),companyId:standalone?null:company.id,...(standalone?{name:$('newScheduleName').value.trim()}:{}),...(mode==='certificate'||customScheduleModeValue(mode)?{entryMode:mode}:{}),date:$('newScheduleDate').value,time:scheduleInputTime('newScheduleTime'),type:$('createScheduleType').value.trim(),status:'미실시'};
 if(!validSchedule(item)){showToast('회사명 또는 일정 이름·날짜·시간·일정 구분을 확인해 주세요.');return;}finishScheduleCreation(item,true);
}
function openScheduleEditor(id){
 const item=schedules.find(s=>s.id===id),company=companies.find(c=>c.id===item?.companyId);if(!item||item.companyId!==null&&!company)return;
 editingScheduleId=id;$('editScheduleName').value=scheduleName(item);$('editScheduleDate').value=item.date;$('editScheduleTime').value=item.time||'';$('editScheduleType').value=item.type;$('editScheduleStatus').value=item.status;
 $('editScheduleNameLabel').textContent=company?'기업명 · 기업 목록과 연동':item.entryMode==='certificate'?'자격증·시험 이름':'회사명 또는 일정 이름';$('editScheduleConnectionHint').textContent=company?'이 일정은 지원기업과 연결되어 있습니다.':item.entryMode?'등록 방식: '+scheduleModeLabel(item.entryMode)+' · 지원기업과 연결하지 않은 일정입니다.':'공고와 연결하지 않고 따로 등록한 일정입니다.';
 $('viewScheduleCompany').hidden=!company;$('viewScheduleEssay').hidden=!company||!events.some(e=>e.id===company.eventId);renderScheduleStatuses();renderScheduleTypes();$('scheduleDialog').showModal();
}
function submitScheduleEdit(e){
 e.preventDefault();const item=schedules.find(s=>s.id===editingScheduleId),company=companies.find(c=>c.id===item?.companyId),name=$('editScheduleName').value.trim();if(!item)return;
 const next={...item,...(item.companyId===null?{name}:{}),date:$('editScheduleDate').value,time:scheduleInputTime('editScheduleTime'),type:$('editScheduleType').value.trim(),status:$('editScheduleStatus').value.trim()};
 if(!name||name.length>150||item.companyId!==null&&!company||!validSchedule(next)){showToast('회사명 또는 일정 이름·날짜·시간·구분·일정상태를 확인해 주세요.');return;}
 if(company)syncCompanyName(company,name);Object.assign(item,next);rememberScheduleType(item.type);rememberScheduleStatus(item.status);const saved=persist();$('scheduleDialog').close();goTo(item.date);showToast(saved?'일정을 수정했습니다.':'일정을 수정했습니다. HTML 파일로 저장해 주세요.');
}
function mergeScheduleRecovery(rows,item,preferIncoming,stats){
 const modeOf=s=>s.entryMode||(s.companyId===null?'standalone':'linked'),target=rows.find(s=>s.id===item.id)||rows.find(s=>s.companyId===item.companyId&&(s.companyId!==null||s.name.trim()===item.name.trim())&&modeOf(s)===modeOf(item)&&s.date===item.date&&(s.time||null)===(item.time||null)&&s.type===item.type);
 if(!target){rows.push(item);stats.schedulesAdded++;return;}
 let changed=false;
 if(preferIncoming&&target.id===item.id)for(const key of ['companyId','name','date','time','type','entryMode'])if(Object.hasOwn(item,key)&&target[key]!==item[key]){target[key]=item[key];changed=true;}
 for(const [key,value]of Object.entries(item))if(!Object.hasOwn(target,key))target[key]=value;
 if(changed)stats.schedulesUpdated++;
 if(target.status!==item.status&&(preferIncoming||target.status==='미실시'&&item.status!=='미실시')){target.status=item.status;stats.scheduleStatusesRestored++;}
}
window.addEventListener('DOMContentLoaded',initializeScheduleModes);
let workUIInitialized=false,workRenderPending=false;
function workManagementValue(stored){
 if(stored===undefined)return {checklist:[],memo:''};
 if(!stored||typeof stored!=='object'||Array.isArray(stored))throw new Error('일정 관리 자료를 읽지 못했습니다.');
 const checklist=stored.checklist??[],memo=stored.memo??'';
 if(!Array.isArray(checklist)||typeof memo!=='string'||memo.length>1000000)throw new Error('일정 관리 자료를 읽지 못했습니다.');
 const ids=new Set();
 for(const item of checklist){
  if(!item||typeof item!=='object'||Array.isArray(item)||typeof item.id!=='string'||!item.id.length||item.id.length>200||ids.has(item.id)||typeof item.text!=='string'||item.text.length>4000||typeof item.done!=='boolean')throw new Error('체크리스트 자료를 읽지 못했습니다.');
  ids.add(item.id);
 }
 return {...stored,checklist,memo};
}
function workManagementState(){return workManagementValue(projectPayloadExtras.workManagement);}
function workNotice(message,error=false){const status=$('workSaveStatus');if(status){status.textContent=message;status.dataset.error=String(error);}}
function saveWorkManagement(patch){
 try{const before=workManagementState(),next=workManagementValue({...before,...patch});projectPayloadExtras.workManagement=next;const saved=persist();workNotice(saved?'입력 내용 자동 저장':'저장 상태를 확인해 주세요 · 상단 저장으로 사본 보관',!saved);return saved;}
 catch(error){workNotice(error.message||'일정 관리 내용을 저장하지 못했습니다.',true);return false;}
}
function updateWorkChecklistCount(){
 try{const {checklist}=workManagementState();$('workChecklistCount').textContent=`완료 ${checklist.filter(item=>item.done).length} / ${checklist.length}`;$('workChecklistEmpty').hidden=checklist.length>0;}
 catch(error){workNotice(error.message,true);}
}
function updateWorkChecklistItem(id,patch){
 const state=workManagementState();if(!state.checklist.some(item=>item.id===id))return false;
 return saveWorkManagement({checklist:state.checklist.map(item=>item.id===id?{...item,...patch}:item)});
}
function moveWorkChecklistItem(id,targetIndex){
 const state=workManagementState(),sourceIndex=state.checklist.findIndex(item=>item.id===id);
 if(sourceIndex<0||!Number.isInteger(targetIndex)||targetIndex<0||targetIndex>=state.checklist.length||sourceIndex===targetIndex)return false;
 const checklist=[...state.checklist],[item]=checklist.splice(sourceIndex,1);checklist.splice(targetIndex,0,item);saveWorkManagement({checklist});renderWorkManagement(true);$('work-item-'+id)?.focus({preventScroll:true});return true;
}
function addWorkChecklistItem(event){
 event?.preventDefault();const input=$('workNewItem'),text=input.value.trim();
 if(!text){workNotice('추가할 할 일을 입력해 주세요.',true);input.focus();return;}
 if(text.length>4000){workNotice('할 일은 4,000자 이내로 입력해 주세요.',true);return;}
 const state=workManagementState();
 saveWorkManagement({checklist:[...state.checklist,{id:newId(),text,done:false}]});input.value='';renderWorkManagement(true);input.focus({preventScroll:true});
}
function renderWorkManagement(force=false){
 const section=$('workSection');if(!section)return;
 if(!force&&section.contains(document.activeElement)&&document.activeElement?.matches('input,textarea,select,[contenteditable=true]')){workRenderPending=true;return;}
 try{
  const state=workManagementState(),list=$('workChecklist');list.replaceChildren();
  state.checklist.forEach((item,index)=>{
   const row=el('li','work-checklist-item'),check=el('input','work-item-check'),text=el('input','work-item-text'),order=el('span','work-order-controls'),label=el('label','work-order-label','순서'),select=el('input','work-order-select'),up=el('button','subtle','↑'),down=el('button','subtle','↓'),remove=el('button','subtle work-item-delete','삭제');
   row.dataset.workItemId=item.id;row.classList.toggle('is-complete',item.done);
   check.type='checkbox';check.checked=item.done;check.setAttribute('aria-label',`${index+1}번 할 일 완료`);
   text.type='text';text.id='work-item-'+item.id;text.value=item.text;text.maxLength=4000;text.setAttribute('aria-label',`${index+1}번 할 일 내용`);
   check.addEventListener('change',()=>{updateWorkChecklistItem(item.id,{done:check.checked});row.classList.toggle('is-complete',check.checked);updateWorkChecklistCount();});
   text.addEventListener('input',()=>updateWorkChecklistItem(item.id,{text:text.value}));
   select.id='work-order-'+item.id;label.htmlFor=select.id;select.setAttribute('aria-label',`${index+1}번 할 일 순서`);
   select.type='number';select.min='1';select.max=String(state.checklist.length);select.step='1';select.value=String(index+1);
   select.addEventListener('change',()=>{const position=Number(select.value);if(!Number.isInteger(position)||position<1||position>state.checklist.length){select.value=String(index+1);workNotice(`순서는 1~${state.checklist.length} 사이의 숫자로 입력해 주세요.`,true);return;}moveWorkChecklistItem(item.id,position-1);});
   for(const button of [up,down,remove])button.type='button';up.disabled=index===0;down.disabled=index===state.checklist.length-1;
   up.setAttribute('aria-label',`${index+1}번 할 일 위로 이동`);up.title='위로 이동';down.setAttribute('aria-label',`${index+1}번 할 일 아래로 이동`);down.title='아래로 이동';remove.setAttribute('aria-label',`${index+1}번 할 일 삭제`);
   up.addEventListener('click',()=>moveWorkChecklistItem(item.id,index-1));down.addEventListener('click',()=>moveWorkChecklistItem(item.id,index+1));
   remove.addEventListener('click',()=>{const current=workManagementState();saveWorkManagement({checklist:current.checklist.filter(entry=>entry.id!==item.id)});renderWorkManagement(true);$('workNewItem').focus({preventScroll:true});});
   order.append(label,select,up,down);row.append(check,text,order,remove);list.append(row);
  });
  $('workMemo').value=state.memo;updateWorkChecklistCount();workRenderPending=false;
 }catch(error){workNotice(error.message||'일정 관리 자료를 읽지 못했습니다.',true);}
}
function initializeWorkUI(){
 if(workUIInitialized||!$('workSection'))return;workUIInitialized=true;
 $('workChecklistForm').addEventListener('submit',addWorkChecklistItem);
 $('workMemo').addEventListener('input',()=>saveWorkManagement({memo:$('workMemo').value}));
 $('workSection').addEventListener('focusout',()=>setTimeout(()=>{if(workRenderPending)renderWorkManagement();},0));
 renderWorkManagement();
}
window.addEventListener('DOMContentLoaded',initializeWorkUI);
let sectionNavigationReady=false;
function essaysAreHidden(){return projectPayloadExtras.essaysHidden===true;}
function updateEssayVisibility(){
 const hidden=essaysAreHidden(),content=$('essayContent');if(content)content.hidden=hidden;
 for(const id of ['toggleEssays','hideEssaysBottom']){const button=$(id);if(!button)continue;button.setAttribute('aria-expanded',String(!hidden));if(id==='toggleEssays')button.textContent=hidden?'목록 보기':'목록 숨기기';}
}
function setEssayVisibility(hidden,{save=true,returnFocus=false}={}){
 const changed=essaysAreHidden()!==hidden;
 if(changed)projectPayloadExtras.essaysHidden=hidden;
 updateEssayVisibility();
 if(changed&&save)persist();
 if(returnFocus){const button=$('toggleEssays');button?.focus({preventScroll:true});button?.scrollIntoView({behavior:sectionScrollBehavior(),block:'center'});}
}
function revealEssayList(){setEssayVisibility(false);}
function sectionScrollBehavior(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';}
function navigatePlannerSection(target){
 if(target==='top'){
  const heading=$('pageTop')||document.querySelector('header h1');heading?.focus({preventScroll:true});
  window.scrollTo({top:0,left:0,behavior:sectionScrollBehavior()});return;
 }
 const section=$(target);if(!section)return;
 if(!section.hasAttribute?.('tabindex'))section.setAttribute('tabindex','-1');
 section.focus({preventScroll:true});section.scrollIntoView({behavior:sectionScrollBehavior(),block:'start'});
}
function initializeSectionNavigation(){
 if(sectionNavigationReady)return;sectionNavigationReady=true;
 for(const link of document.querySelectorAll('[data-section-target]'))link.addEventListener('click',event=>{event.preventDefault();navigatePlannerSection(link.dataset.sectionTarget);});
 $('toggleEssays')?.addEventListener('click',()=>setEssayVisibility(!essaysAreHidden()));
 $('hideEssaysBottom')?.addEventListener('click',()=>setEssayVisibility(true,{returnFocus:true}));
 updateEssayVisibility();
}
window.addEventListener('DOMContentLoaded',initializeSectionNavigation);
function projectContextText(job){
 const company=companies.find(item=>item.eventId===job.id),source=company?.source;
 const sections=[`기업: ${company?.name||job.name}`,`지원 직무: ${(company?.roles||[]).filter(Boolean).join(' / ')||'미확인'}`,`채용구분: ${company?.employmentType||'미확인'}`,`근무지역: ${company?.region||'미확인'}`,`마감: ${deadlineText(job)}`,`공고명: ${source?.title||'미확인'}`,`원문: ${company?.postingUrl||source?.url||'미등록'}`,`담당업무\n${company?.duties||'미확인'}`,`지원자격\n${company?.requirements||'미확인'}`,`우대사항\n${company?.preferredQualifications||'미확인'}`];
 sections.push('자소서 문항 및 기존 답변\n'+job.questions.map((question,index)=>`${index+1}. ${question.prompt}\n글자 수: ${question.unlimited?'제한 없음':question.limit??'미확인'}\n에피소드: ${questionEpisodeSlots(question).filter(Boolean).join(', ')||'미선택'}\n기존 답변:\n${question.answer||'(아직 없음)'}`).join('\n\n'));
 if(interviewResult.trim())sections.push('사용자가 기록한 인터뷰 결과\n'+interviewResult);
 if(source?.text)sections.push('저장된 공고 원문\n'+source.text);
 if(source?.essayQuestionLookup){const lookup=source.essayQuestionLookup;sections.push('자소설닷컴 문항 확인\n'+[lookup.summary,lookup.jasoseolUrl,lookup.checkedAt].filter(Boolean).join('\n'));}
 sections.push('위 저장 자료를 바탕으로 자소서 작성을 도와주세요. 확인되지 않은 정보와 경험은 만들지 말고 필요한 부분만 질문해 주세요.');return sections.join('\n\n');
}
function copyProjectContext(job){copyPlainText(projectContextText(job),job.name+' 자소서 작성 정보');}
function projectContextPanel(job){
 const details=el('details','project-context'),summary=el('summary','','저장한 공고 정보 보기');details.append(summary);
 const company=companies.find(item=>item.eventId===job.id);
 if(company){for(const [label,value] of [['지원 직무',(company.roles||[]).filter(Boolean).join(' / ')],['담당업무',company.duties],['지원자격',company.requirements],['우대사항',company.preferredQualifications]])if(value)details.append(el('p','',label+'\n'+value));
  if(company.source?.extractedAt){const when=new Date(company.source.extractedAt);if(!Number.isNaN(when.getTime()))details.append(el('p','project-hint','공고 수집: '+when.toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})));}
  const url=company.postingUrl||company.source?.url;if(url){try{const parsed=new URL(url);if(['http:','https:'].includes(parsed.protocol)){const link=el('a','','공고 원문 열기');link.href=parsed.href;link.target='_blank';link.rel='noopener noreferrer';details.append(link);}}catch{}}
  const lookup=company.source?.essayQuestionLookup;if(lookup){details.append(el('p','project-hint','자소설닷컴: '+(lookup.summary||'확인 기록 있음')));if(lookup.jasoseolUrl){try{const parsed=new URL(lookup.jasoseolUrl);if(parsed.protocol==='https:'&&(parsed.hostname==='jasoseol.com'||parsed.hostname.endsWith('.jasoseol.com'))){const link=el('a','','자소설닷컴 문항 출처 보기');link.href=parsed.href;link.target='_blank';link.rel='noopener noreferrer';details.append(link);}}catch{}}}
  if(company.source?.text){const source=el('details'),caption=el('summary','','수집한 원문 확인');source.append(caption,el('div','project-source',company.source.text));details.append(source);}
 }
 const copy=el('button','subtle','자소서 작성 정보 복사');copy.type='button';copy.addEventListener('click',()=>copyProjectContext(job));details.append(copy);return details;
}

function sampleCareer(){
 const today=nowKST(), prefix=today.slice(0,8);
 const rows=[['harbor','여울기획','운영기획','작성 중',today],['field','들판리서치','사업개발','관심',prefix+'15'],['atelier','온결스튜디오','경영관리','지원 완료',prefix+'24']];
 const events=rows.map(([id,name,role,status,date])=>({id,name,date,time:'18:00',questions:[{id:id+'-q',prompt:'일의 진행 상황을 여러 사람이 확인하도록 개선한 경험을 적어 주세요.',limit:500,answer:id==='harbor'?'가상 사례입니다. 팀의 요청을 하나의 목록으로 모으고 담당자와 마감일을 함께 표시했습니다.':''}]}));
 const companies=events.map((event,i)=>({...companyFromEvent(event),id:'company-'+event.id,roles:[rows[i][2]],status:rows[i][3],region:'가상 업무지구',duties:'팀별 진행 현황 정리 및 운영 계획 수립'}));
 return {version:16,events,companies};
}
function persist(){
 try {localStorage.setItem(STORAGE_KEY,JSON.stringify(payload()));$('storageWarning').hidden=true;return true;}
 catch {$('storageWarning').hidden=false;return false;}
}
function loadCareer(){
 let initial=sampleCareer();
 try {const raw=localStorage.getItem(STORAGE_KEY);if(raw)initial=JSON.parse(raw);setState(parseData(JSON.stringify(initial)));}
 catch {setState(parseData(JSON.stringify(sampleCareer())));}
}
function resetCareerSample(){
 setState(parseData(JSON.stringify(sampleCareer())));openJobs.clear();openAnswers.clear();
 const saved=persist();goTo(INITIAL_CALENDAR_DATE);routeCareer();
 if(!saved)showToast('브라우저 저장 공간을 사용할 수 없어 현재 화면에서만 초기화했습니다.');
 return saved;
}
loadCareer();persist();
function showToast(message){
 const pageToast=$('toast'),editToast=$('editToast'),resultToast=$('interviewResultStatus');pageToast.classList.remove('visible');editToast.hidden=true;resultToast.hidden=true;const toast=$('interviewResultDialog').open?resultToast:$('editDialog').open?editToast:pageToast;toast.textContent=message;
 if(toast===pageToast)pageToast.classList.add('visible');else{toast.hidden=false;toast.scrollIntoView({block:'nearest',behavior:'instant'});}clearTimeout(toastTimer);toastTimer=setTimeout(()=>{pageToast.classList.remove('visible');editToast.hidden=true;resultToast.hidden=true;},3500);
}
function goTo(date){if(date){const [y,m]=date.split('-').map(Number);cursor=y*12+m-1;}render();}
function deadlineText(job){return job.date?`${job.date} ${job.time||'시간 미확인'} 마감`:'마감일 미입력';}
function matchesName(name,query){const clean=v=>v.toLocaleLowerCase().replace(/\s/g,'');return clean(name||'').includes(clean(query||''));}
function companyStatusText(company){if(!company)return '미등록';const stages=companyStageStatuses(company);if(!stages.length)return company.status;const labels=stages.map(status=>status==='불합격'?`불합격(${company.rejectionReason.trim()||'사유 미선택'})`:status);if(!STAGE_STATUSES.includes(company.status)&&company.status!=='지원 완료')labels.unshift(company.status);return labels.join(' · ');}
function appendCalendarDetails(button,company){
 const type=company?(company.employmentType.trim()||'신입'):'구분 미입력',region=company?.region.trim()||'지역 미입력',roles=(company?.roles||[]).map(value=>value.trim()).filter(Boolean).join(' / ')||'직무 미입력',details=el('span','event-details');
 const status=companyStatusText(company),statusLine=el('span','event-status'+(companyStageStatuses(company).includes('불합격')?' rejected':company?.status==='지원 취소'?' withdrawn':''),`지원상태: ${status}`),check=company?.checkNote.trim()||'';button.classList.toggle('cancelled',company?.status==='지원 취소');details.append(el('span','event-location',`${type} · ${region}`),el('span','event-roles',roles),statusLine);if(check)details.append(el('span','event-check',`체크사항: ${check}`));details.setAttribute('aria-label',`채용구분: ${type}, 지역: ${region}, 직무: ${roles}, 지원상태: ${status}`+(check?`, 체크사항: ${check}`:''));button.append(details);button.title+=` · ${type} · ${region} · ${roles} · 지원상태: ${status}`+(check?` · 체크사항: ${check}`:'');
}
function updateCalendarViewControls(){
 const compact=calendarView==='compact',only=calendarView==='schedules';document.querySelector('.calendar-card').classList.toggle('compact',compact);document.querySelector('.calendar-card').classList.toggle('schedules-only',only);
 $('toggleCalendarCompact').textContent=compact?'전체보기':'간단하게 보기';$('toggleCalendarCompact').setAttribute('aria-pressed',String(compact));$('toggleCalendarCompact').setAttribute('aria-label',compact?'공고 상세정보 전체보기':'공고 간단하게 보기');
 $('toggleCalendarSchedules').textContent=only?'전체보기':'일정만 모아보기';$('toggleCalendarSchedules').setAttribute('aria-pressed',String(only));$('toggleCalendarSchedules').setAttribute('aria-label',only?'마감 공고와 일정 전체보기':'등록된 일정만 모아보기');$('deadlineSummary').hidden=only;$('calendar').setAttribute('aria-label',only?'등록된 추가 일정':'마감 및 추가 일정');
}
function toggleCalendarView(view){calendarView=calendarView===view?'full':view;persist();render(false);}
$('toggleCalendarCompact').addEventListener('click',()=>toggleCalendarView('compact'));
$('toggleCalendarSchedules').addEventListener('click',()=>toggleCalendarView('schedules'));
function scheduleStateNode(status,withLabel=true){return el('span','schedule-state'+(status==='완료'?' completed':''),(withLabel?'일정상태: ':'')+status);}
function render(refreshEssays=true){
 if(typeof renderWorkManagement==='function')renderWorkManagement();
 updateInterviewResultControls();renderApplicationSummary();
 const y=Math.floor(cursor/12),m=cursor%12,prefix=`${y}-${two(m+1)}-`,today=nowKST(),query=$('calendarCompanyFilter').value,byCompany=new Map(companies.map(c=>[c.id,c])),compact=calendarView==='compact',onlySchedules=calendarView==='schedules';updateCalendarViewControls();$('calendarStatusFilter').value=calendarStatusFilter;$('calendarStatusFilter').disabled=onlySchedules;$('calendarStatusFilter').classList.toggle('filtered',!!calendarStatusFilter);$('calendarFilterScheduleHint').hidden=!calendarStatusFilter;$('calendarStatusFilter').title=onlySchedules?'공고를 표시하는 보기에서 사용할 수 있습니다.':'이달 전체 공고를 지원상태로 필터링';
 const byEventCompany=new Map();for(const company of companies)if(company.eventId&&!byEventCompany.has(company.eventId))byEventCompany.set(company.eventId,company);
 const isCountedDeadline=e=>byEventCompany.get(e.id)?.status!=='지원 취소';
 const visibleEvents=onlySchedules?[]:events.filter(e=>e.date&&matchesName(e.name,query)&&matchesApplicationStatus(byEventCompany.get(e.id),calendarStatusFilter)),visibleSchedules=calendarStatusFilter?[]:schedules.filter(s=>scheduleExists(s,byCompany)&&matchesName(scheduleName(s,byCompany),query));
 $('monthTitle').textContent=`${y}년 ${m+1}월`;$('monthLabel').textContent=onlySchedules?'일정 클릭: 일정상태·구분 수정 · 날짜 클릭: 일정 등록':'공고·일정 클릭: 수정·자소서 보기 · 날짜 클릭: 등록';$('prev').disabled=cursor<=START;$('next').disabled=cursor>=9999*12+11;
 const monthEvents=visibleEvents.filter(e=>e.date.startsWith(prefix)&&matchesApplicationStatus(byEventCompany.get(e.id),calendarDayStatuses[e.date])),monthSchedules=visibleSchedules.filter(s=>s.date.startsWith(prefix));$('monthCount').textContent=calendarStatusFilter?monthEvents.length:monthEvents.filter(isCountedDeadline).length;$('monthScheduleCount').textContent=monthSchedules.length;$('emptyNote').hidden=monthEvents.length+monthSchedules.length>0;
 $('emptyNote').textContent=calendarStatusFilter?(onlySchedules?'월 지원상태를 전체 상태로 바꾸면 추가 일정을 볼 수 있습니다.':'이달에는 검색 조건에 맞는 채용공고가 없습니다. 기업명·지원상태 필터를 확인하세요.'):onlySchedules?(query?'이달에는 검색한 기업의 추가 일정이 없습니다. 다른 달이나 기업을 확인하세요.':'이달에 등록된 추가 일정이 없습니다. 위의 일정 등록 칸에서 면접·시험 등을 등록하세요.'):(query||calendarStatusFilter?'이달에는 검색 조건에 맞는 마감 공고나 추가 일정이 없습니다. 기업명·지원상태 필터를 확인하세요.':'이달에 등록된 마감일이나 추가 일정이 없습니다. 위에서 공고 또는 일정을 등록하세요.');
 const firstDay=new Date(Date.UTC(y,m,1)).getUTCDay(),totalDays=new Date(Date.UTC(y,m+1,0)).getUTCDate(),cells=Math.ceil((firstDay+totalDays)/7)*7,fragment=document.createDocumentFragment();
 for(let i=0;i<cells;i++){
  const dt=new Date(Date.UTC(y,m,1-firstDay+i)),key=dayKey(dt.getUTCFullYear(),dt.getUTCMonth(),dt.getUTCDate()),other=dt.getUTCMonth()!==m;
  const cell=document.createElement('div');cell.className='day'+(other?' other':'')+(key===today?' today':'')+(i%7===0?' sun':'')+(i%7===6?' sat':'');cell.dataset.date=key;
  const selectedStatus=calendarDayStatuses[key]||'',dailyEvents=visibleEvents.filter(e=>e.date===key&&matchesApplicationStatus(byEventCompany.get(e.id),selectedStatus)),effectiveStatus=selectedStatus||calendarStatusFilter,deadlineCount=effectiveStatus?dailyEvents.length:dailyEvents.filter(isCountedDeadline).length,countLabel=effectiveStatus?`${effectiveStatus} 공고`:'마감 공고',heading=el('div','day-heading'),controls=el('div','day-status-controls'),count=el('span','day-count',`${countLabel} 수(${deadlineCount}개)`),filter=el('select','day-status-filter'+(selectedStatus?' filtered':''));cell.dataset.status=selectedStatus;controls.hidden=onlySchedules;count.setAttribute('aria-label',`${key} ${countLabel} ${deadlineCount}개`+(effectiveStatus?'':' · 지원 취소 제외'));
  const allStatuses=el('option','','전체');allStatuses.value='';filter.append(allStatuses);for(const status of COMPANY_STATUSES){const option=el('option','',status);option.value=status;filter.append(option);}filter.value=selectedStatus;filter.setAttribute('aria-label',`${key} 지원상태 필터`);filter.title='이 날짜의 지원상태만 필터링';controls.append(count,filter);
  filter.addEventListener('change',()=>{if(filter.value)calendarDayStatuses[key]=filter.value;else delete calendarDayStatuses[key];persist();render(false);$('calendar').querySelector(`[data-date="${key}"] .day-status-filter`)?.focus({preventScroll:true});});
  const day=document.createElement('button');day.type='button';day.className='day-number';day.textContent=dt.getUTCDate();day.setAttribute('aria-label',`${key} ${onlySchedules?'일정':'마감일'} 선택`);day.disabled=key<'2000-01-01'||dt.getUTCFullYear()>9999;filter.disabled=day.disabled;
  day.addEventListener('click',()=>{if(onlySchedules){selectedScheduleCompanyId=null;$('scheduleCompanySearch').value='';$('scheduleDate').value=key;revealNavigationTarget($('scheduleForm'),$('scheduleCompanySearch'));}else{$('date').value=key;$('name').focus();$('addForm').scrollIntoView({behavior:'smooth',block:'center'});}});heading.append(day,controls);cell.append(heading);
  dailyEvents.sort((a,b)=>(a.time||'').localeCompare(b.time||'')||a.name.localeCompare(b.name,'ko')).forEach(e=>{
   const remaining=e.time?Date.parse(`${e.date}T${e.time}:00+09:00`)-Date.now():e.date<nowKST()?-1:Infinity,button=el('button','event'+(remaining<0?' past':remaining<=86400000?' urgent':''));button.type='button';button.dataset.eventId=e.id;button.title=`${e.name} · ${e.date} ${e.time||'시간 미확인'} 마감 (한국 시간) · 클릭하여 수정`;button.append(el('span','event-name',compact?`${e.name} (${e.time||'시간 미확인'}) (${companyStatusText(byEventCompany.get(e.id))})`:e.name),el('span','event-time',`${e.time||'시간 미확인'} 마감`));appendCalendarDetails(button,byEventCompany.get(e.id));button.addEventListener('click',()=>openEdit(e.id));cell.append(button);
  });
  visibleSchedules.filter(s=>s.date===key).sort((a,b)=>scheduleCompare(a,b,byCompany)).forEach(s=>cell.append(scheduleCalendarButton(s,byCompany,compact)));fragment.append(cell);
 }
  $('calendar').replaceChildren(fragment);if(refreshEssays){renderCompanies();renderEssays();renderScheduleTypes();renderScheduleStatuses();refreshSchedulePicker();}else patchEssayHeadings();
}
function formValue(name,date,time,allowPending=false){const day=$(date).value,hour=$(time).value,pending=allowPending&&!day&&!hour;return {id:'check',name:$(name).value.trim(),date:pending?null:day,time:pending||allowPending&&!hour?null:hour};}
function newId(){return globalThis.crypto?.randomUUID?.()||`event-${Date.now()}-${Math.random().toString(36).slice(2)}`;}
function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
function orderedEntries(){
 const byId=new Map(events.map(e=>[e.id,e])),seen=new Set(),entries=companies.map(c=>{const event=byId.get(c.eventId);const unique=event&&!seen.has(event.id)?event:null;if(unique)seen.add(unique.id);return {key:'company:'+c.id,company:c,event:unique};});
 for(const e of events)if(!seen.has(e.id))entries.push({key:'event:'+e.id,company:null,event:e});
 entries.sort((a,b)=>{if(a.event&&b.event){if(!!a.event.date!==!!b.event.date)return a.event.date?-1:1;return a.event.date?a.event.date.localeCompare(b.event.date)||(a.event.time||'').localeCompare(b.event.time||''):0;}return a.event?-1:b.event?1:0;});
 if(!sharedOrder.length)return entries;
 const byKey=new Map(entries.map(e=>[e.key,e])),result=[];
 for(const key of sharedOrder)if(byKey.has(key)){result.push(byKey.get(key));byKey.delete(key);}
 for(const e of entries)if(byKey.has(e.key)){result.push(e);byKey.delete(e.key);}
 return result;
}
function makeOrderSelect(key,index,count,scope){
 const select=el('select','order-select');select.dataset.orderKey=key;select.dataset.orderScope=scope;select.setAttribute('aria-label',`${scope==='companies'?'지원기업':'자소서 공고'} 순번 변경`);select.title='클릭 후 목록을 스크롤하여 이동할 순번을 선택하세요.';
 for(let n=1;n<=count;n++){const option=el('option','',n);option.value=n;select.append(option);}select.value=index+1;
 select.addEventListener('click',e=>e.stopPropagation());select.addEventListener('keydown',e=>e.stopPropagation());select.addEventListener('change',()=>moveEntry(key,Number(select.value)-1,scope));return select;
}
function moveEntry(key,target,scope){
 const entries=orderedEntries(),has=e=>scope==='companies'?!!e.company:!!e.event,selected=entries.filter(has),current=selected.findIndex(e=>e.key===key);if(current<0||target<0||target>=selected.length)return;
 const item=selected.splice(current,1)[0];selected.splice(target,0,item);let i=0;sharedOrder=entries.map(e=>has(e)?selected[i++].key:e.key);saveCompany();renderCompanies();renderEssays();showToast('지원기업과 자소서 목록의 순서를 변경했습니다.');
}
function resetOrder(){sharedOrder=[];saveCompany();renderCompanies();renderEssays();showToast('두 목록을 마감 날짜·시간 순으로 정렬했습니다.');}
function updateOrderMode(){const text=sharedOrder.length?'직접 설정한 순서':'마감 날짜·시간 순';$('companyOrderMode').textContent=text;$('essayOrderMode').textContent=text;}
function renderApplicationSummary(){
 const y=Math.floor(cursor/12),m=cursor%12,prefix=`${y}-${two(m+1)}-`,byId=new Map(events.map(e=>[e.id,e])),monthly=companies.filter(c=>byId.get(c.eventId)?.date?.startsWith(prefix));
 $('monthApplicationTitle').textContent=`${m+1}월 지원 현황`;$('monthApplicationTitle').title=`${y}년 ${m+1}월 마감 공고 기준`;
 for(const [root,rows] of [[$('monthApplicationCounts'),monthly],[$('allApplicationCounts'),companies]]){const fragment=document.createDocumentFragment();for(const status of SUBMITTED_STATUSES){const count=rows.filter(c=>matchesApplicationStatus(c,status)).length,chip=el('span','application-summary-chip'+(status==='지원 완료'?' submitted':'')),label=el('span','',status.replace(/ /g,'')),number=el('strong','',count);chip.dataset.status=status;number.dataset.count=count;if(status==='지원 완료')chip.title='지원완료 및 이후 단계가 기록된 기업 수 · 기업별 1건';chip.append(label,number,document.createTextNode('건'));fragment.append(chip);}root.replaceChildren(fragment);}
}

function updateCompanyCounts(){
 renderApplicationSummary();$('companyTotal').textContent=companies.length;
 $('companySubmitted').textContent=companies.filter(c=>matchesApplicationStatus(c,'지원 완료')).length;
 $('companyAccepted').textContent=companies.filter(c=>matchesApplicationStatus(c,'최종 합격')).length;
 updateOrderMode();
}
function saveCompany(){const saved=persist();$('companySaveStatus').textContent=saved?'저장됨 · 입력 시 자동 저장':'자동 저장 불가 · 브라우저 저장 설정을 확인해 주세요';updateCompanyCounts();return saved;}
function writingStatusText(job){const questions=job.questions||[],completed=questions.filter(q=>q.answer.trim().length>0).length;return `작성상태: ${questions.length}문항 중 ${completed}문항 작성완료`;}
function companyContextText(company){return `근무지역: ${company?.region.trim()||'미입력'} · 구분: ${company?.employmentType.trim()||'미입력'} · 지원직무: ${company?.roles.filter(role=>role.trim()).join(' / ')||'미입력'}`;}
function patchEssayHeadings(){
 for(const card of $('essayList').children){const e=events.find(e=>e.id===card.dataset.jobId);if(!e)continue;const c=companies.find(c=>c.eventId===e.id),title=card.querySelector('.job-title'),meta=card.querySelector('.job-meta'),status=card.querySelector('.job-status'),companyButton=card.querySelector('.essay-company-jump');
  const statusSelect=card.querySelector('.essay-status-select');if(statusSelect)statusSelect.value=c?.status||'관심';
  const context=card.querySelector('.job-context');if(context)context.textContent=companyContextText(c);
  if(title)title.textContent=e.name;if(meta)meta.textContent=`${deadlineText(e)} · 문항 ${e.questions.length}개`;if(status){status.textContent=`지원상태: ${companyStatusText(c)}`;status.classList.toggle('rejected',companyStageStatuses(c).includes('불합격'));status.classList.toggle('withdrawn',c?.status==='지원 취소');}card.classList.toggle('cancelled',c?.status==='지원 취소');if(companyButton)companyButton.disabled=!c;const calendarButton=card.querySelector('.essay-calendar-jump');if(calendarButton){calendarButton.disabled=!e.date;calendarButton.title=e.date?'해당 채용공고로 이동':'마감 날짜·시간을 입력하면 달력에 표시됩니다.';}
 }
}
function syncCompanyName(c,value){c.name=value;const name=value.trim(),job=events.find(e=>e.id===c.eventId);if(job&&name){job.name=name;for(const other of companies)if(other.id!==c.id&&other.eventId===job.id){other.name=name;const input=[...$('companyRows').children].find(row=>row.dataset.companyId===other.id)?.querySelector('[data-field="name"]');if(input)input.value=name;}}render(false);if(essayFilteringActive())renderEssays();else patchEssayHeadings();refreshSchedulePicker();}
function queueCompanyRefresh(){setTimeout(()=>{const active=document.activeElement;if(!$('companyRows').contains(active))renderCompanies();if(!$('essayList').contains(active))renderEssays();},0);}
function renderCompanySchedules(container,c){return renderScheduleCompanyItems(container,c);}
function hideSchedulePicker(){$('scheduleCompanyResults').hidden=true;$('scheduleCompanySearch').setAttribute('aria-expanded','false');$('scheduleCompanySearch').removeAttribute('aria-activedescendant');pickerIndex=-1;}
function refreshSchedulePicker(){
 const selected=companies.find(c=>c.id===selectedScheduleCompanyId);if(selected)$('scheduleCompanySearch').value=selected.name;else if(selectedScheduleCompanyId){selectedScheduleCompanyId=null;$('scheduleCompanySearch').value='';}
 const query=$('scheduleCompanySearch').value,results=companies.filter(c=>c.name.trim()&&matchesName(c.name,query)),fragment=document.createDocumentFragment();
 if(!results.length)fragment.append(el('div','picker-empty','검색 결과가 없습니다. 공고 없이 추가하려면 면접 일정만 등록을 선택하세요.'));
 results.forEach((c,index)=>{const button=el('button','picker-option'),job=events.find(e=>e.id===c.eventId);button.type='button';button.tabIndex=-1;button.id='schedule-company-choice-'+index;button.dataset.companyId=c.id;button.setAttribute('role','option');button.setAttribute('aria-selected',String(c.id===selectedScheduleCompanyId));button.append(el('strong','',c.name),el('small','',[c.region,job?(job.date?job.date+' 마감':'마감일 미입력'):'공고 미연결'].filter(Boolean).join(' · ')));button.addEventListener('click',()=>selectScheduleCompany(c.id));fragment.append(button);});$('scheduleCompanyResults').replaceChildren(fragment);pickerIndex=-1;
}
function showSchedulePicker(){if($('scheduleEntryMode').value!=='linked')return;refreshSchedulePicker();$('scheduleCompanyResults').hidden=false;$('scheduleCompanySearch').setAttribute('aria-expanded','true');}
function selectScheduleCompany(id){const c=companies.find(c=>c.id===id);if(!c)return;selectedScheduleCompanyId=id;$('scheduleCompanySearch').value=c.name;hideSchedulePicker();}
function beginScheduleForCompany(id){if(!companies.some(c=>c.id===id))return;openNewSchedule(id);}
function openNewSchedule(companyId,date=''){return openScheduleCreation(companyId,date);}
function beginScheduleForEvent(id){const job=events.find(e=>e.id===id);if(!job)return;let c=companies.find(c=>c.eventId===id);if(!c){c=companyFromEvent(job);companies.push(c);saveCompany();renderCompanies();patchEssayHeadings();}beginScheduleForCompany(c.id);}
function renderScheduleStatuses(){fillEditableChoices($('editScheduleStatusChoice'),scheduleStatuses,$('editScheduleStatus').value);}
function rememberScheduleStatus(value){const status=value.trim();if(!status||status.length>100)return false;if(!scheduleStatuses.includes(status))scheduleStatuses.push(status);renderScheduleStatuses();return true;}
$('editScheduleStatusChoice').addEventListener('change',()=>{const value=$('editScheduleStatusChoice').value;if(value==='__custom_entry__'){$('editScheduleStatus').focus();$('editScheduleStatus').select();}else $('editScheduleStatus').value=value;});
$('addScheduleStatus').addEventListener('click',()=>{$('scheduleStatusForm').reset();$('scheduleStatusDialog').showModal();});
$('cancelScheduleStatus').addEventListener('click',()=>$('scheduleStatusDialog').close());
$('scheduleStatusForm').addEventListener('submit',e=>{e.preventDefault();const status=$('newScheduleStatus').value.trim();if(!rememberScheduleStatus(status)){showToast('일정상태를 입력해 주세요.');return;}$('editScheduleStatus').value=status;renderScheduleStatuses();persist();$('scheduleStatusDialog').close();showToast('상태 선택지를 추가했습니다. 수정 저장을 누르면 이 일정에 적용됩니다.');});
function renderScheduleTypes(){renderScheduleEntryModes();fillEditableChoices($('scheduleTypeChoice'),scheduleTypes,$('scheduleType').value);fillEditableChoices($('editScheduleTypeChoice'),scheduleTypes,$('editScheduleType').value);fillEditableChoices($('createScheduleTypeChoice'),scheduleTypes,$('createScheduleType').value);}
function rememberScheduleType(value){const type=value.trim();if(!type||type.length>100)return false;if(!scheduleTypes.includes(type))scheduleTypes.push(type);renderScheduleTypes();return true;}
$('scheduleCompanySearch').addEventListener('focus',showSchedulePicker);
$('scheduleCompanySearch').addEventListener('input',()=>{selectedScheduleCompanyId=null;showSchedulePicker();});
$('scheduleCompanySearch').addEventListener('keydown',e=>{if(e.key==='Escape'){hideSchedulePicker();return;}if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;e.preventDefault();if($('scheduleCompanyResults').hidden)showSchedulePicker();const options=[...$('scheduleCompanyResults').querySelectorAll('.picker-option')];if(!options.length)return;if(e.key==='Enter'){if(pickerIndex>=0)selectScheduleCompany(options[pickerIndex].dataset.companyId);else if(options.length===1)selectScheduleCompany(options[0].dataset.companyId);return;}pickerIndex=(pickerIndex+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;options.forEach((option,n)=>option.setAttribute('aria-selected',String(n===pickerIndex)));$('scheduleCompanySearch').setAttribute('aria-activedescendant',options[pickerIndex].id);options[pickerIndex].scrollIntoView({block:'nearest'});});
document.addEventListener('click',e=>{if(!e.target.closest('.company-picker'))hideSchedulePicker();});
function connectScheduleChoice(choiceId,inputId){$(choiceId).addEventListener('change',()=>{const value=$(choiceId).value;if(value==='__custom_entry__'){$(inputId).focus();$(inputId).select();}else $(inputId).value=value;});$(inputId).addEventListener('change',()=>rememberScheduleType($(inputId).value));}
connectScheduleChoice('scheduleTypeChoice','scheduleType');connectScheduleChoice('editScheduleTypeChoice','editScheduleType');connectScheduleChoice('createScheduleTypeChoice','createScheduleType');
$('cancelNewSchedule').addEventListener('click',()=>$('newScheduleDialog').close());
$('newScheduleForm').addEventListener('submit',submitNewSchedule);
$('addScheduleType').addEventListener('click',()=>{$('scheduleTypeForm').reset();$('scheduleTypeDialog').showModal();});
$('cancelScheduleType').addEventListener('click',()=>$('scheduleTypeDialog').close());
$('scheduleTypeForm').addEventListener('submit',e=>{e.preventDefault();const type=$('newScheduleType').value.trim();if(!rememberScheduleType(type)){showToast('일정 구분 이름을 입력해 주세요.');return;}$('scheduleType').value=type;renderScheduleTypes();persist();$('scheduleTypeDialog').close();showToast('일정 구분을 추가했습니다.');});
$('scheduleForm').addEventListener('submit',submitTopSchedule);
function openScheduleEdit(id){return openScheduleEditor(id);}
$('cancelSchedule').addEventListener('click',()=>$('scheduleDialog').close());
$('editScheduleForm').addEventListener('submit',submitScheduleEdit);
$('deleteSchedule').addEventListener('click',()=>{const item=schedules.find(s=>s.id===editingScheduleId);if(!item||!confirm(`${item.date} ‘${item.type}’ 일정을 삭제할까요?`))return;schedules=schedules.filter(s=>s.id!==editingScheduleId);const saved=persist();$('scheduleDialog').close();render();showToast(saved?'일정을 삭제했습니다.':'일정을 삭제했습니다. HTML 파일로 저장해 주세요.');});
for(const status of COMPANY_STATUSES){const option=el('option','',status);option.value=status;$('calendarStatusFilter').append(option);}
$('calendarStatusFilter').addEventListener('change',()=>{calendarStatusFilter=$('calendarStatusFilter').value;persist();render(false);});
$('calendarCompanyFilter').addEventListener('input',()=>render(false));
$('clearCalendarFilter').addEventListener('click',()=>{$('calendarCompanyFilter').value='';calendarStatusFilter='';persist();render(false);});
$('companyNameFilter').addEventListener('input',renderCompanies);$('companyDeadlineFilter').addEventListener('input',renderCompanies);
$('clearCompanyFilters').addEventListener('click',()=>{$('companyNameFilter').value='';$('companyDeadlineFilter').value='';renderCompanies();});
function fillEditableChoices(select,values,current){select.replaceChildren();for(const value of values){const option=el('option','',value);option.value=value;select.append(option);}const custom=el('option','','직접 입력 / 추가');custom.value='__custom_entry__';select.append(custom);select.value=values.includes(current)?current:'__custom_entry__';}
function renderEmploymentTypes(){const fragment=document.createDocumentFragment();for(const value of employmentTypes){const option=el('option');option.value=value;fragment.append(option);}$('employmentTypes').replaceChildren(fragment);for(const select of document.querySelectorAll('.employment-select')){const c=companies.find(c=>c.id===select.closest('tr')?.dataset.companyId);if(c)fillEditableChoices(select,employmentTypes,c.employmentType);}}
function rememberType(value){const name=value.trim();if(!name||name.length>100)return false;if(!employmentTypes.includes(name)){employmentTypes.push(name);renderEmploymentTypes();}return true;}
function updateCompanyVisibility(){$('companyContent').hidden=companiesHidden;$('toggleCompanies').textContent=companiesHidden?'목록 보기':'목록 숨기기';$('toggleCompanies').setAttribute('aria-expanded',String(!companiesHidden));$('hideCompaniesBottom').setAttribute('aria-expanded',String(!companiesHidden));}
function fillRejectionChoices(select,value){
 const fragment=document.createDocumentFragment(),placeholder=el('option','','세부 사유 선택');placeholder.value='';fragment.append(placeholder);
 for(const reason of [...new Set([...rejectionReasons,value].filter(Boolean))]){const option=el('option','',reason);option.value=reason;fragment.append(option);}const add=el('option','','+ 사유 추가');add.value='__add_rejection_reason__';fragment.append(add);select.replaceChildren(fragment);select.value=value;select.title=value||'불합격 세부 사유 선택';
}
function refreshRejectionChoices(){for(const select of document.querySelectorAll('.rejection-select')){const c=companies.find(c=>c.id===select.closest('tr')?.dataset.companyId);if(!c)continue;fillRejectionChoices(select,c.rejectionReason);const text=select.parentElement.querySelector('.rejection-description');text.textContent=c.rejectionReason;text.hidden=!c.rejectionReason;select.parentElement.hidden=!companyStageStatuses(c).includes('불합격');const summary=select.closest('td').querySelector('.company-stage-summary');if(summary){summary.textContent=companyStatusText(c);summary.classList.toggle('rejected',companyStageStatuses(c).includes('불합격'));}}}
function openRejectionReason(companyId){if(!companies.some(c=>c.id===companyId))return;rejectionCompanyId=companyId;$('rejectionForm').reset();$('rejectionDialog').showModal();}
$('cancelRejection').addEventListener('click',()=>{rejectionCompanyId=null;$('rejectionDialog').close();});
$('rejectionForm').addEventListener('submit',e=>{e.preventDefault();const c=companies.find(c=>c.id===rejectionCompanyId),reason=$('newRejectionReason').value.trim();if(!c||!reason||reason.length>100){showToast('세부 사유를 입력해 주세요.');return;}if(!rejectionReasons.includes(reason))rejectionReasons.push(reason);c.rejectionReason=reason;saveCompany();refreshRejectionChoices();render(false);$('rejectionDialog').close();rejectionCompanyId=null;showToast('불합격 세부 사유를 추가·적용했습니다.');});
function renderCompanyStatus(cell,c,index){
 cell.classList.add('company-status-cell');const state=el('select');state.dataset.field='status';state.setAttribute('aria-label',`${index+1}번 기업 지원 상태`);for(const label of COMPANY_STATUSES)state.append(el('option','',label));state.value=c.status;
 const controls=el('div','rejection-controls'),choice=el('select','rejection-select'),label=el('label','rejection-label','세부 사유'),description=el('span','rejection-description',c.rejectionReason),add=el('button','link-btn rejection-add','+ 사유 추가');choice.dataset.field='rejectionReason';choice.id='rejection-'+c.id;label.htmlFor=choice.id;choice.setAttribute('aria-label',`${c.name} 불합격 세부 사유`);fillRejectionChoices(choice,c.rejectionReason);controls.hidden=!companyStageStatuses(c).includes('불합격');description.hidden=!c.rejectionReason;
 state.addEventListener('change',()=>{applyCompanyStatus(c,state.value);stageSummary.textContent=companyStatusText(c);stageSummary.classList.toggle('rejected',companyStageStatuses(c).includes('불합격'));controls.hidden=!companyStageStatuses(c).includes('불합격');saveCompany();render(false);});choice.addEventListener('change',()=>{if(choice.value==='__add_rejection_reason__'){choice.value=c.rejectionReason;openRejectionReason(c.id);return;}c.rejectionReason=choice.value;choice.title=c.rejectionReason||'불합격 세부 사유 선택';description.textContent=c.rejectionReason;description.hidden=!c.rejectionReason;stageSummary.textContent=companyStatusText(c);saveCompany();render(false);});add.type='button';add.addEventListener('click',()=>openRejectionReason(c.id));controls.append(label,choice,description,add);const stageSummary=el('span','company-stage-summary'+(companyStageStatuses(c).includes('불합격')?' rejected':''),companyStatusText(c)),stageEdit=el('button','subtle stage-edit-button','이력 선택');stageEdit.type='button';stageEdit.setAttribute('aria-label',`${c.name} 진행 및 결과 이력 선택`);stageEdit.addEventListener('click',()=>openStageStatusDialog(c.id));cell.append(state,stageSummary,stageEdit,controls);
}
function postingLinkUrl(value){const text=value.trim();if(!text||/\s/.test(text))return null;try{const url=new URL(/^[a-z][a-z\d+.-]*:/i.test(text)?text:'https://'+text);return ['http:','https:'].includes(url.protocol)&&url.hostname?url.href:null;}catch{return null;}}
function renderCompanyPostingLink(cell,company,index){
 const container=el('div','company-posting-link'),input=el('input','company-posting-input'),actions=el('div','company-posting-actions'),link=el('a','company-posting-anchor','채용공고링크'),edit=el('button','link-btn posting-link-edit','수정'),error=el('span','posting-link-error','공고 링크 주소를 확인해 주세요.');input.type='text';input.inputMode='url';input.autocomplete='off';input.maxLength=4000;input.value=company.postingUrl;input.placeholder='공고 링크 붙여넣기';input.dataset.field='postingUrl';input.setAttribute('aria-label',`${index+1}번 기업 공고 링크`);link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label',`${company.name||index+1+'번 기업'} 채용공고링크`);edit.type='button';edit.setAttribute('aria-label',`${company.name||index+1+'번 기업'} 공고 링크 수정`);let editing=!postingLinkUrl(company.postingUrl);
 function update(finish=false){const href=postingLinkUrl(company.postingUrl);if(finish)editing=!href;input.hidden=!!href&&!editing;actions.hidden=!href||editing;if(href)link.href=href;else link.removeAttribute('href');error.hidden=!finish||!company.postingUrl.trim()||!!href;}
 input.addEventListener('input',()=>{company.postingUrl=input.value;saveCompany();update();});input.addEventListener('blur',()=>update(true));input.addEventListener('paste',()=>setTimeout(()=>{if(input.isConnected)update(true);},0));edit.addEventListener('click',()=>{editing=true;update();input.focus();input.select();});actions.append(link,edit);container.append(input,actions,error);update(true);cell.append(container);
}
function renderCompanies(){
 updateCompanyCounts();updateCompanyVisibility();renderEmploymentTypes();
 const all=orderedEntries().filter(e=>e.company),query=$('companyNameFilter').value,date=$('companyDeadlineFilter').value,ordered=all.filter(entry=>matchesName(entry.company.name,query)&&(!date||entry.event?.date===date)),fragment=document.createDocumentFragment();
 $('companyEmpty').hidden=ordered.length>0;$('companyTable').hidden=ordered.length===0;$('companyEmpty').textContent=companies.length?'검색 또는 마감일 조건에 맞는 기업이 없습니다. 필터를 초기화해서 전체 목록을 확인하세요.':'등록된 기업이 없습니다. 위에서 공고를 등록하거나 기업 추가를 눌러 기록하세요.';$('companyFilterResult').textContent=`전체 ${companies.length}개 중 ${ordered.length}개 표시`;
 ordered.forEach(entry=>{
  const index=all.findIndex(e=>e.key===entry.key);
  const c=entry.company,job=entry.event,row=el('tr');row.dataset.companyId=c.id;row.tabIndex=-1;row.setAttribute('aria-label',`${c.name||'미입력 기업'} 지원기업 정보`);
  const position=el('td');position.append(makeOrderSelect(entry.key,index,all.length,'companies'));row.append(position);
  for(const field of ['name','region','employmentType']){
   const cell=el('td'),input=el('input');input.type='text';input.maxLength=field==='name'?150:100;input.value=c[field];input.dataset.field=field;input.placeholder=field==='name'?'기업명':field==='region'?'미입력':'신입';input.className=field==='name'?'company-name-input':field==='region'?'company-region-input':'employment-picker';input.setAttribute('aria-label',`${index+1}번 기업 ${field==='name'?'기업명':field==='region'?'근무지역':'구분'}`);
   if(field==='employmentType'){const select=el('select','employment-select');select.dataset.field='employmentChoice';select.setAttribute('aria-label',`${c.name} 구분 선택`);fillEditableChoices(select,employmentTypes,c.employmentType);select.addEventListener('change',()=>{if(select.value==='__custom_entry__'){input.focus();input.select();}else{c.employmentType=select.value;input.value=c.employmentType;saveCompany();render(false);}});cell.append(select);input.classList.add('employment-editor');input.setAttribute('list','employmentTypes');input.autocomplete='off';input.addEventListener('change',()=>{c.employmentType=input.value.trim()||'신입';input.value=c.employmentType;rememberType(c.employmentType);fillEditableChoices(select,employmentTypes,c.employmentType);saveCompany();render(false);});}
   input.addEventListener('input',()=>{if(field==='name')syncCompanyName(c,input.value);else{c[field]=input.value;render(false);}saveCompany();});
   if(field==='name')input.addEventListener('blur',()=>{if(job&&!input.value.trim()){c.name=job.name;input.value=job.name;saveCompany();}queueCompanyRefresh();});
   cell.append(input);if(field==='employmentType')cell.append(el('span','type-hint','선택한 문구도 직접 수정'));row.append(cell);
  }
  const rolesCell=el('td'),roleList=el('div','company-role-list');
  function drawRoles(){
   roleList.replaceChildren();if(!c.roles.length)c.roles=[''];
   c.roles.forEach((value,n)=>{const group=el('div','company-role-row'),input=el('input'),remove=el('button','role-remove','×');input.type='text';input.maxLength=150;input.value=value;input.placeholder=`직무 ${n+1}`;input.dataset.field='role';input.dataset.roleIndex=n;input.setAttribute('aria-label',`${c.name} 지원 직무 ${n+1}`);input.addEventListener('input',()=>{c.roles[n]=input.value;saveCompany();render(false);});remove.type='button';remove.disabled=c.roles.length===1;remove.setAttribute('aria-label',`지원 직무 ${n+1} 삭제`);remove.addEventListener('click',()=>{c.roles.splice(n,1);saveCompany();drawRoles();render(false);});group.append(input,remove);roleList.append(group);});
   const add=el('button','add-role','+ 직무');add.type='button';add.addEventListener('click',()=>{c.roles.push('');saveCompany();drawRoles();roleList.querySelectorAll('input')[c.roles.length-1].focus();});roleList.append(add);
  }
  drawRoles();rolesCell.append(roleList);
  const dutiesLabel=el('label','company-duty-label','담당업무'),duties=el('textarea','company-duties-input');duties.id='duties-'+c.id;dutiesLabel.htmlFor=duties.id;duties.rows=4;duties.value=c.duties;duties.placeholder='담당업무 입력';duties.dataset.field='duties';duties.setAttribute('aria-label',`${c.name} 담당업무`);duties.addEventListener('input',()=>{c.duties=duties.value;saveCompany();});const roleCopies=el('div','company-role-copy-actions'),copyDuties=el('button','link-btn company-copy-duties','담당업무 복사'),copyRole=el('button','link-btn company-copy-role','기업명/지원직무');copyDuties.type=copyRole.type='button';copyDuties.setAttribute('aria-label',`${c.name} 담당업무 복사`);copyRole.setAttribute('aria-label',`${c.name} 기업명/지원직무 복사`);copyDuties.addEventListener('click',()=>copyCompanyField(c,'duties'));copyRole.addEventListener('click',()=>copyCompanyRole(c));roleCopies.append(copyDuties,copyRole);rolesCell.append(dutiesLabel,duties,roleCopies);row.append(rolesCell);
  const linked=el('td');
  if(job){
   const fields=el('div','deadline-fields'),date=el('input'),time=el('input'),pending=el('span','company-deadline pending-deadline','마감일 미입력');pending.hidden=!!job.date;fields.append(pending);date.type='date';date.min='2000-01-01';date.value=job.date||'';date.dataset.field='deadlineDate';date.title='마감 날짜';date.setAttribute('aria-label',`${c.name} 마감 날짜`);time.type='time';time.step='60';time.value=job.time||'';time.dataset.field='deadlineTime';time.title='마감 시간';time.setAttribute('aria-label',`${c.name} 마감 시간`);
   function commit(){if(!validEvent({...job,date:date.value,time:time.value||null}))return;job.date=date.value;job.time=time.value||null;const [y,m]=job.date.split('-').map(Number);cursor=y*12+m-1;pending.hidden=!!job.date;calendar.disabled=!job.date;saveCompany();render(false);patchEssayHeadings();}
   date.addEventListener('input',commit);time.addEventListener('input',commit);date.addEventListener('blur',()=>{if(job.date!==null)date.value=job.date;queueCompanyRefresh();});time.addEventListener('blur',()=>{if(job.time!==null)time.value=job.time;queueCompanyRefresh();});
   const edit=el('button','link-btn','공고 수정');edit.type='button';edit.title=job.name;edit.addEventListener('click',()=>openEdit(job.id));const view=el('button','link-btn company-shortcut','자소서 보기');view.type='button';view.addEventListener('click',()=>showEssay(job.id));const copy=el('button','link-btn company-copy-questions','자소서 문항 복사');copy.type='button';copy.setAttribute('aria-label',`${c.name} 자소서 문항 복사`);copy.addEventListener('click',()=>copyQuestions(job));const essayLinks=el('div','company-essay-links');essayLinks.append(view,el('span','company-essay-separator','/'),copy);const calendar=el('button','link-btn company-shortcut company-calendar-jump','채용달력 보기');calendar.type='button';calendar.disabled=!job.date;calendar.title=job.date?'해당 채용공고로 이동':'마감 날짜·시간을 입력하면 달력에 표시됩니다.';calendar.addEventListener('click',()=>showCalendar(job.id));fields.append(el('small','','마감 날짜'),date,el('small','','마감 시간'),time,edit,essayLinks,calendar);linked.append(fields);
  }else{const calendar=el('button','link-btn company-calendar-jump','채용달력 보기');calendar.type='button';calendar.disabled=true;calendar.title='연결된 채용공고가 없습니다.';linked.append(el('span','company-deadline','공고 미연결'),calendar);}
  row.append(linked);
  const stateCell=el('td');renderCompanyStatus(stateCell,c,index);row.append(stateCell);
  const noteCell=el('td'),note=el('textarea');note.rows=2;note.value=c.note;note.placeholder='메모';note.dataset.field='note';note.setAttribute('aria-label',`${index+1}번 기업 메모`);note.addEventListener('input',()=>{c.note=note.value;saveCompany();});noteCell.append(note);renderCompanyPostingLink(noteCell,c,index);row.append(noteCell);
  const checkCell=el('td'),check=el('textarea','company-check-input');check.rows=2;check.value=c.checkNote;check.placeholder='체크사항';check.dataset.field='checkNote';check.setAttribute('aria-label',`${index+1}번 기업 체크사항`);check.addEventListener('input',()=>{c.checkNote=check.value;saveCompany();render(false);});checkCell.append(check);row.append(checkCell);
  const scheduleCell=el('td');renderCompanySchedules(scheduleCell,c);row.append(scheduleCell);
  const qualificationsCell=el('td'),qualifications=el('textarea','company-qualifications-input'),copyQualifications=el('button','link-btn company-copy-qualifications','복사');qualifications.rows=5;qualifications.value=c.preferredQualifications;qualifications.placeholder='우대요건 입력';qualifications.dataset.field='preferredQualifications';qualifications.setAttribute('aria-label',`${c.name} 우대요건`);qualifications.addEventListener('input',()=>{c.preferredQualifications=qualifications.value;saveCompany();});copyQualifications.type='button';copyQualifications.setAttribute('aria-label',`${c.name} 우대요건 복사`);copyQualifications.title='우대요건 복사';copyQualifications.addEventListener('click',()=>copyCompanyField(c,'preferredQualifications'));qualificationsCell.append(qualifications,copyQualifications);row.append(qualificationsCell);
  const actions=el('td'),remove=el('button','company-remove','삭제');remove.type='button';remove.setAttribute('aria-label',`${c.name||index+1+'번 기업'} 목록에서 삭제`);remove.addEventListener('click',()=>{const count=schedules.filter(s=>s.companyId===c.id).length;if(!confirm(`‘${c.name||'이 기업'}’을 지원기업 목록에서 삭제할까요? 연결된 채용공고와 자소서 문항은 유지됩니다.${count?' 추가 일정 '+count+'건은 함께 삭제됩니다.':''}`))return;companies=companies.filter(item=>item.id!==c.id);schedules=schedules.filter(s=>s.companyId!==c.id);sharedOrder=sharedOrder.filter(key=>key!==entry.key);saveCompany();render();});actions.append(remove);row.append(actions);fragment.append(row);
 });
 $('companyRows').replaceChildren(fragment);refreshSchedulePicker();
}
$('toggleCompanies').addEventListener('click',()=>{companiesHidden=!companiesHidden;updateCompanyVisibility();saveCompany();});
$('hideCompaniesBottom').addEventListener('click',()=>{companiesHidden=true;updateCompanyVisibility();saveCompany();const toggle=$('toggleCompanies');toggle.focus({preventScroll:true});toggle.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});});
$('resetCompanyOrder').addEventListener('click',resetOrder);$('resetEssayOrder').addEventListener('click',resetOrder);
$('addEmploymentType').addEventListener('click',()=>{$('typeForm').reset();$('typeDialog').showModal();});
$('cancelType').addEventListener('click',()=>$('typeDialog').close());
$('typeForm').addEventListener('submit',e=>{e.preventDefault();if(!rememberType($('newEmploymentType').value)){showToast('구분 이름을 입력해 주세요.');return;}saveCompany();$('typeDialog').close();showToast('구분 선택지를 추가했습니다.');});
$('addCompany').addEventListener('click',()=>{$('companyForm').reset();$('companyDialog').showModal();});
$('cancelCompany').addEventListener('click',()=>$('companyDialog').close());
$('companyForm').addEventListener('submit',e=>{e.preventDefault();const name=$('companyName').value.trim(),roles=splitRoles($('companyRole').value);if(!name){showToast('기업명을 입력해 주세요.');return;}if(roles.some(v=>v.length>150)){showToast('각 지원 직무를 150자 이내로 입력해 주세요.');return;}const employmentType=$('companyType').value.trim()||'신입';rememberType(employmentType);companies.push({id:newId(),eventId:null,name,region:$('companyRegion').value.trim(),employmentType,roles,status:$('companyState').value,stageStatuses:STAGE_STATUSES.filter(status=>status===$('companyState').value),rejectionReason:'',note:$('companyNote').value,checkNote:'',postingUrl:'',duties:'',preferredQualifications:''});const saved=saveCompany();renderCompanies();renderEssays();$('companyDialog').close();showToast(saved?'지원기업을 추가했습니다.':'지원기업을 추가했습니다. HTML 파일로 저장해 주세요.');});
$('importCompanies').addEventListener('click',()=>{const linked=new Set(companies.map(c=>c.eventId)),missing=events.filter(e=>!linked.has(e.id));companies.push(...missing.map(companyFromEvent));saveCompany();renderCompanies();renderEssays();showToast(missing.length?`공고 ${missing.length}건을 지원기업 목록에 가져왔습니다.`:'모든 공고가 이미 지원기업 목록에 있습니다.');});
function saveEssay(){const saved=persist();$('essayStatus').textContent=saved?'저장됨 · 입력 시 자동 저장':'자동 저장 불가 · 브라우저 저장 설정을 확인해 주세요';}
function questionCopyText(q,index){return `${index+1}번\n${q.prompt||'질문 미입력'}\n최대제한글자수: ${q.unlimited?'제한 없음':q.limit===null?'미입력':q.limit+'자'}`;}
function questionsCopyText(job){return job.questions.map(questionCopyText).join('\n\n');}
function essayCopyText(job,withAnswers=false){const entries=filteredEssayQuestions(job);return entries.map(({q,index})=>questionCopyText(q,index)+(withAnswers?'\n\n'+q.answer.replace(/^(?:\r?\n)+|(?:\r?\n)+$/g,''):'')).join(withAnswers?'\n\n\n':'\n\n');}
function copyEssayQuestions(job,withAnswers=false){const count=filteredEssayQuestions(job).length;if(!count){showToast('복사할 문항이 없습니다. 먼저 문항을 추가해 주세요.');return;}return copyPlainText(essayCopyText(job,withAnswers),`${job.name} 문항${withAnswers?' 및 답변':''} ${count}개`);}
async function copyPlainText(text,label,emptyMessage='복사할 내용을 먼저 입력해 주세요.'){
 if(!text.trim()){showToast(emptyMessage);return false;}let copied=false;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);copied=true;}}catch(error){}
 if(!copied){const active=document.activeElement,buffer=el('textarea','clipboard-buffer'),host=active?.closest('dialog[open]')||document.body;buffer.value=text;buffer.setAttribute('aria-label','복사할 내용');host.append(buffer);buffer.focus({preventScroll:true});buffer.select();try{copied=document.execCommand('copy');}catch(error){}buffer.remove();if(active?.isConnected)active.focus({preventScroll:true});}
 if(copied)showToast(`복사되었습니다. ${label}`);else{$('copyText').value=text;$('copyDialog').showModal();$('copyText').focus({preventScroll:true});$('copyText').select();}return copied;
}
function copyQuestions(job){if(!job.questions.length){showToast('복사할 문항이 없습니다. 먼저 문항을 추가해 주세요.');return;}return copyPlainText(questionsCopyText(job),`${job.name} 문항 ${job.questions.length}개`);}
function companyRoleCopyText(company){const name=company?.name.trim()||'',roles=(company?.roles||[]).map(role=>role.trim()).filter(Boolean).join(' / ');return name&&roles?`${name}/${roles}`:'';}
function copyCompanyRole(company){return copyPlainText(companyRoleCopyText(company),'기업명/지원직무','기업명과 지원직무를 먼저 입력해 주세요.');}
function copyCompanyField(company,field){const labels={duties:'담당업무',preferredQualifications:'우대요건',postingUrl:'채용공고링크'},text=field==='postingUrl'?postingLinkUrl(company?.postingUrl||'')||'':company?.[field]||'';return copyPlainText(text,labels[field],`${labels[field]}${field==='preferredQualifications'?'을':'를'} 먼저 입력해 주세요.`);}
function updateInterviewResultControls(){const filled=!!interviewResult.trim(),button=$('interviewResultButton');button.classList.toggle('interview-result-ready',filled);button.title=filled?'보관한 인터뷰 결과 그대로 복사':'인터뷰 결과 붙여넣기';button.setAttribute('aria-label',filled?'인터뷰 결과 복사':'인터뷰 결과 붙여넣기');if(filled)button.removeAttribute('aria-haspopup');else button.setAttribute('aria-haspopup','dialog');$('editInterviewResult').hidden=!filled;}
function openInterviewResult(){const text=$('interviewResultText');text.value=interviewResult;$('interviewResultStatus').hidden=true;$('interviewResultStatus').textContent='';$('interviewResultDialog').showModal();text.focus({preventScroll:true});}
function storeInterviewResult(value){if(!value.trim()){showToast('인터뷰 결과를 붙여넣어 주세요.');$('interviewResultText').focus();return;}interviewResult=value;const saved=persist();updateInterviewResultControls();$('interviewResultText').value='';$('interviewResultDialog').close();showToast(saved?'인터뷰 결과를 보관했습니다. 버튼을 누르면 복사됩니다.':'인터뷰 결과를 보관했습니다. 저장을 눌러 파일에 보관해 주세요.');}
$('copyInterviewPrompt').addEventListener('click',()=>copyPlainText(COPY_PROMPTS.interview,'인터뷰 프롬포트'));
$('copyEssayPrompt').addEventListener('click',()=>copyPlainText(COPY_PROMPTS.essay,'자소서 생성 프롬포트'));
$('copyPreparationPrompt').addEventListener('click',()=>copyPlainText(COPY_PROMPTS.preparation,'면접준비 프롬포트'));
$('interviewResultButton').addEventListener('click',()=>interviewResult.trim()?copyPlainText(interviewResult,'인터뷰 결과'):openInterviewResult());
$('editInterviewResult').addEventListener('click',openInterviewResult);
$('interviewResultForm').addEventListener('submit',e=>{e.preventDefault();storeInterviewResult($('interviewResultText').value);});
$('interviewResultText').addEventListener('paste',e=>{const value=e.clipboardData?.getData('text/plain');if(value?.trim()){e.preventDefault();storeInterviewResult(value);}});
$('cancelInterviewResult').addEventListener('click',()=>$('interviewResultDialog').close());
$('clearInterviewResult').addEventListener('click',()=>{interviewResult='';persist();updateInterviewResultControls();$('interviewResultDialog').close();showToast('인터뷰 결과를 비웠습니다.');});
$('interviewResultDialog').addEventListener('close',()=>{$('interviewResultText').value='';$('interviewResultStatus').hidden=true;$('interviewResultStatus').textContent='';});
$('closeCopy').addEventListener('click',()=>$('copyDialog').close());

function closeEpisodeMenu(restoreFocus=false){
 const menu=$('episodeChoiceMenu'),active=activeEpisodeMenu;activeEpisodeMenu=null;
 if(active)active.button.setAttribute('aria-expanded','false');
 try{if(menu.matches(':popover-open'))menu.hidePopover();}catch(error){}
 menu.hidden=true;menu.replaceChildren();
 if(restoreFocus&&active?.button.isConnected)active.button.focus({preventScroll:true});
}
function positionEpisodeMenu(){
 if(!activeEpisodeMenu)return;const menu=$('episodeChoiceMenu'),button=activeEpisodeMenu.button;if(!button.isConnected){closeEpisodeMenu();return;}
 const bounds=button.getBoundingClientRect(),width=Math.min(440,innerWidth-24),below=innerHeight-bounds.bottom-12,above=bounds.top-12,useAbove=below<220&&above>below,space=Math.max(90,useAbove?above:below);
 menu.style.width=width+'px';menu.style.maxHeight=Math.min(360,innerHeight-24,space)+'px';menu.style.left=Math.max(12,Math.min(bounds.left,innerWidth-width-12))+'px';const height=menu.getBoundingClientRect().height;menu.style.top=Math.max(12,Math.min(useAbove?bounds.top-height-6:bounds.bottom+6,innerHeight-height-12))+'px';
}
function openEpisodeMenu(button,value,onSelect){
 if(activeEpisodeMenu?.button===button){closeEpisodeMenu(true);return;}
 closeEpisodeMenu();const menu=$('episodeChoiceMenu');activeEpisodeMenu={button};button.setAttribute('aria-expanded','true');menu.setAttribute('aria-label',button.getAttribute('aria-label'));
 const choices=[{code:'',label:'선택 안 함'},...EPISODES];
 for(const item of choices){const option=el('button','episode-choice-option',item.label);option.type='button';option.setAttribute('role','option');option.setAttribute('aria-selected',String(item.code===value));option.dataset.code=item.code;option.tabIndex=item.code===value?0:-1;option.addEventListener('click',()=>{closeEpisodeMenu();onSelect(item.code);document.getElementById(button.id)?.focus({preventScroll:true});});menu.append(option);}
 menu.hidden=false;try{if(typeof menu.showPopover==='function')menu.showPopover();}catch(error){menu.removeAttribute('popover');}
 positionEpisodeMenu();
 (menu.querySelector('[aria-selected="true"]')||menu.firstElementChild)?.focus({preventScroll:true});
}
function makeEpisodePicker(value,id,label,onChange,placeholder='선택'){
 const button=el('button','episode-picker-toggle');button.id=id;button.type='button';button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-controls','episodeChoiceMenu');button.setAttribute('aria-expanded','false');
 function update(code){button.textContent=code||placeholder;button.dataset.episode=code;button.classList.toggle('selected',!!code);const full=EPISODES.find(item=>item.code===code)?.label||'선택 안 함';button.title=full;button.setAttribute('aria-label',label+': '+full);}
 update(value);const choose=code=>{value=code;update(code);onChange(code);};button.addEventListener('click',()=>openEpisodeMenu(button,value,choose));button.addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();openEpisodeMenu(button,value,choose);}if(e.key==='Escape'){e.preventDefault();closeEpisodeMenu(true);}});return button;
}
$('episodeChoiceMenu').addEventListener('keydown',e=>{
 const options=[...$('episodeChoiceMenu').children],index=options.indexOf(document.activeElement);let next=index;
 if(e.key==='Escape'){e.preventDefault();closeEpisodeMenu(true);return;}
 if(e.key==='ArrowDown')next=(index+1)%options.length;else if(e.key==='ArrowUp')next=(index-1+options.length)%options.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=options.length-1;else return;
 e.preventDefault();options.forEach((option,i)=>option.tabIndex=i===next?0:-1);options[next]?.focus({preventScroll:true});
});
document.addEventListener('pointerdown',e=>{if(activeEpisodeMenu&&!$('episodeChoiceMenu').contains(e.target)&&!activeEpisodeMenu.button.contains(e.target))closeEpisodeMenu();});
document.addEventListener('focusin',e=>{if(activeEpisodeMenu&&!$('episodeChoiceMenu').contains(e.target)&&e.target!==activeEpisodeMenu.button)closeEpisodeMenu();});
window.addEventListener('resize',()=>closeEpisodeMenu());
window.addEventListener('scroll',e=>{if(activeEpisodeMenu&&!$('episodeChoiceMenu').contains(e.target))positionEpisodeMenu();},true);
function selectedEssayEpisodes(){return new Set(essayEpisodeFilters.filter(Boolean));}
function essayFilteringActive(){return !!$('essayCompanyFilter').value.trim()||essayEpisodeFilters.some(Boolean);}
function filteredEssayQuestions(job){const selected=selectedEssayEpisodes();return (job.questions||[]).map((q,index)=>({q,index})).filter(({q})=>!selected.size||questionEpisodeSlots(q).some(code=>selected.has(code)));}
function renderEssayEpisodeFilters(){
 const controls=$('essayEpisodeFilters');closeEpisodeMenu();controls.replaceChildren();
 essayEpisodeFilters.forEach((code,index)=>{const slot=el('span','episode-slot'),picker=makeEpisodePicker(code,'essay-episode-filter-'+index,`에피소드 필터 ${index+1}`,value=>{essayEpisodeFilters[index]=value;renderEssayEpisodeFilters();renderEssays();},`에피소드 ${index+1}`);slot.append(picker);if(index>=2){const remove=el('button','episode-remove','×');remove.type='button';remove.setAttribute('aria-label',`에피소드 필터 ${index+1} 삭제`);remove.addEventListener('click',()=>{essayEpisodeFilters.splice(index,1);renderEssayEpisodeFilters();renderEssays();$('addEssayEpisodeFilter').focus({preventScroll:true});});slot.append(remove);}controls.append(slot);});
 const add=el('button','subtle episode-add','+ 추가');add.id='addEssayEpisodeFilter';add.type='button';add.setAttribute('aria-label','에피소드 필터 추가');add.addEventListener('click',()=>{essayEpisodeFilters.push('');renderEssayEpisodeFilters();$('essay-episode-filter-'+(essayEpisodeFilters.length-1)).focus({preventScroll:true});});controls.append(add);
}
function resetEssayFilters(){closeEpisodeMenu();$('essayCompanyFilter').value='';essayEpisodeFilters=['',''];renderEssayEpisodeFilters();}
$('essayCompanyFilter').addEventListener('input',renderEssays);
$('resetEssayFilters').addEventListener('click',()=>{resetEssayFilters();renderEssays();$('essayCompanyFilter').focus({preventScroll:true});});
function makeQuestionEpisodes(job,q,index){
 const group=el('div','question-episodes');group.setAttribute('role','group');group.setAttribute('aria-label',`${job.name} 문항 ${index+1} 에피소드`);
 function draw(){group.replaceChildren(el('span','question-episode-label','에피소드'));q.episodes=questionEpisodeSlots(q);const slots=el('span','episode-slots');q.episodes.forEach((code,slotIndex)=>{const slot=el('span','episode-slot'),id='episode-'+job.id+'-'+q.id+'-'+slotIndex,picker=makeEpisodePicker(code,id,`${job.name} 문항 ${index+1} 에피소드 ${slotIndex+1}`,value=>{q.episodes[slotIndex]=value;saveEssay();if(essayFilteringActive()){renderEssays();if(!$(id))$('essayCompanyFilter').focus({preventScroll:true});}});slot.append(picker);if(slotIndex>=2){const remove=el('button','episode-remove','×');remove.type='button';remove.setAttribute('aria-label',`문항 ${index+1} 에피소드 선택칸 ${slotIndex+1} 삭제`);remove.addEventListener('click',()=>{q.episodes.splice(slotIndex,1);saveEssay();if(essayFilteringActive())renderEssays();else{draw();group.querySelector('.episode-add').focus({preventScroll:true});}});slot.append(remove);}slots.append(slot);});const add=el('button','subtle episode-add','+ 추가');add.type='button';add.setAttribute('aria-label',`문항 ${index+1} 에피소드 선택칸 추가`);add.addEventListener('click',()=>{q.episodes.push('');saveEssay();draw();group.querySelectorAll('.episode-picker-toggle')[q.episodes.length-1].focus({preventScroll:true});});group.append(slots,add);}
 draw();return group;
}
renderEssayEpisodeFilters();

function makeEssayStatusControl(job){
 const control=el('span','essay-status-control'),label=el('label','','지원상태'),select=el('select','essay-status-select');select.id='essay-status-'+job.id;label.htmlFor=select.id;select.setAttribute('aria-label',`${job.name} 지원상태 변경`);select.title='지원기업 목록·채용달력과 함께 변경됩니다.';
 for(const status of COMPANY_STATUSES){const option=el('option','',status);option.value=status;select.append(option);}select.value=companies.find(c=>c.eventId===job.id)?.status||'관심';
 select.addEventListener('click',e=>e.stopPropagation());select.addEventListener('keydown',e=>e.stopPropagation());select.addEventListener('change',()=>{let company=companies.find(c=>c.eventId===job.id);if(!company){company=companyFromEvent(job);companies.push(company);}applyCompanyStatus(company,select.value);saveCompany();renderCompanies();render(false);});const stageEdit=el('button','subtle stage-edit-button essay-stage-edit','이력 선택');stageEdit.type='button';stageEdit.setAttribute('aria-label',`${job.name} 진행 및 결과 이력 선택`);stageEdit.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();let c=companies.find(c=>c.eventId===job.id);if(!c){c=companyFromEvent(job);companies.push(c);saveCompany();renderCompanies();render(false);}openStageStatusDialog(c.id);});stageEdit.addEventListener('keydown',e=>e.stopPropagation());control.append(label,select,stageEdit);return control;
}
function foldJobAnswers(card,job){
 for(const q of job.questions)openAnswers.delete(JSON.stringify([job.id,q.id]));
 for(const answerBox of card.querySelectorAll('.answer-box')){answerBox.open=false;const toggle=answerBox.querySelector('.answer-toggle');if(toggle)toggle.textContent='내 답 보기 ▾';}
}

function renderEssays(){
 if(typeof updateEssayVisibility==='function')updateEssayVisibility();
 const root=$('essayList'),fragment=document.createDocumentFragment(),filtering=essayFilteringActive(),companyQuery=$('essayCompanyFilter').value;closeEpisodeMenu();let visibleJobs=0,visibleQuestions=0;
 if(!events.length){fragment.append(el('div','essay-empty','위에서 채용공고를 등록하면 이곳에 자동으로 추가됩니다. 공고마다 자소서 문항과 답변을 따로 관리할 수 있어요.'));}
 updateOrderMode();const ordered=orderedEntries().filter(entry=>entry.event);
 for(const [index,entry] of ordered.entries()){
  const job=entry.event;
  job.questions=job.questions||[];const visible=filteredEssayQuestions(job);if(!matchesName(job.name,companyQuery)||selectedEssayEpisodes().size&&!visible.length)continue;visibleJobs++;visibleQuestions+=visible.length;
  const card=el('details','job-card');card.dataset.jobId=job.id;card.open=filtering||openJobs.has(job.id);card.classList.toggle('cancelled',entry.company?.status==='지원 취소');
  const summary=el('summary'),info=el('span','job-info'),title=el('span','job-title',job.name),meta=el('span','job-meta',`${deadlineText(job)} · 문항 ${job.questions.length}개`),status=el('span','job-status'+(companyStageStatuses(entry.company).includes('불합격')?' rejected':entry.company?.status==='지원 취소'?' withdrawn':''),`지원상태: ${companyStatusText(entry.company)}`),fold=el('span','fold-label',card.open?'질문항목 접기 ▴':'질문항목 보기 ▾');
  const titleRow=el('span','job-title-row'),context=el('span','job-context',companyContextText(entry.company));titleRow.append(title,context);
  const order=el('span','order-control'),orderLabel=el('label','','순번'),orderSelect=makeOrderSelect(entry.key,index,ordered.length,'essays');orderSelect.id='essay-order-'+job.id;orderLabel.htmlFor=orderSelect.id;order.append(orderLabel,orderSelect);
  const statusRow=el('span','job-status-row'),writingStatus=el('span','job-writing-status',writingStatusText(job));writingStatus.title='공백을 제외한 답변이 입력된 문항을 작성완료로 집계합니다.';statusRow.append(status,writingStatus);
  const actions=el('span','job-actions'),copy=makeEssayJump('문항(복사)','copy-questions',()=>copyEssayQuestions(job)),copyAnswers=makeEssayJump('문항 및 답변(복사)','copy-questions-answers',()=>copyEssayQuestions(job,true));copy.title='현재 표시된 문항을 번호 → 질문 → 최대제한글자수 순서로 복사';copy.setAttribute('aria-label',`${job.name} 표시된 자소서 문항 복사`);copyAnswers.title='현재 표시된 문항과 답변을 함께 복사';copyAnswers.setAttribute('aria-label',`${job.name} 표시된 자소서 문항 및 답변 복사`);const navigation=el('span','job-navigation'),questionActions=el('span','job-question-actions'),company=makeEssayJump('지원기업목록 보기','essay-company-jump',()=>showCompanyForEvent(job.id)),calendar=makeEssayJump('채용달력 보기','essay-calendar-jump',()=>showCalendar(job.id));company.disabled=!entry.company;calendar.disabled=!job.date;calendar.title=job.date?'해당 채용공고로 이동':'마감 날짜·시간을 입력하면 달력에 표시됩니다.';navigation.append(makeEssayStatusControl(job),company,calendar);questionActions.append(makeEssayJump('작성 정보 복사','project-copy-context',()=>copyProjectContext(job)),copy,copyAnswers,fold);actions.append(navigation,questionActions);info.append(titleRow,meta,statusRow);summary.append(order,info,actions);card.append(summary);
  let wasOpen=card.open;card.addEventListener('toggle',()=>{if(!card.isConnected)return;fold.textContent=card.open?'질문항목 접기 ▴':'질문항목 보기 ▾';if(wasOpen!==card.open)foldJobAnswers(card,job);wasOpen=card.open;if(filtering)return;if(card.open)openJobs.add(job.id);else openJobs.delete(job.id);});
  const body=el('div','job-body'),questions=el('div','question-list');
  if(!job.questions.length)questions.append(el('p','question-empty','등록된 문항이 없습니다. ‘+ 문항 추가’를 눌러 첫 질문을 입력하세요.'));
  visible.forEach(({q,index})=>{
   const article=el('article','question-card');article.dataset.questionId=q.id;
   const top=el('div','question-top'),remove=el('button','question-delete','문항 삭제');remove.type='button';remove.setAttribute('aria-label',`${job.name} 문항 ${index+1} 삭제`);
   remove.addEventListener('click',()=>{if(!confirm(`문항 ${index+1}을 삭제할까요? 입력한 질문과 답변도 함께 삭제됩니다.`))return;job.questions=job.questions.filter(item=>item.id!==q.id);openAnswers.delete(JSON.stringify([job.id,q.id]));saveEssay();renderEssays();});
   const questionTools=el('div','question-tools');questionTools.append(makeQuestionEpisodes(job,q,index),remove);top.append(el('strong','',`문항 ${index+1}`),questionTools);
   const fields=el('div','question-fields'),promptField=el('div'),prompt=el('textarea','question-text'),promptLabel=el('label','','자소서 문항'),limitField=el('div','limit-field'),limit=el('input'),limitLabel=el('label','','글자 수 제한');
   prompt.id='prompt-'+job.id+'-'+q.id;prompt.rows=3;prompt.value=q.prompt;prompt.placeholder='예: 지원 동기와 입사 후 포부를 작성해 주세요.';promptLabel.htmlFor=prompt.id;
   limit.id='limit-'+job.id+'-'+q.id;limit.type='number';limit.min='100';limit.max='1000000';limit.step='100';limit.placeholder=q.unlimited?'제한 없음':'예: 700';limit.value=q.limit===null?'':q.limit;limitLabel.htmlFor=limit.id;
   const limitHint=el('p','limit-hint',q.unlimited?'글자 수 제한 없음':`자 · 공백 ${q.countMode==='exclude'?'제외':'포함'} · 화살표 100자 단위`);promptField.append(promptLabel,prompt);limitField.append(limitLabel,limit,limitHint);fields.append(promptField,limitField);
   const answerBox=el('details','answer-box'),answerKey=JSON.stringify([job.id,q.id]);answerBox.open=filtering||openAnswers.has(answerKey);
   const answerSummary=el('summary'),answerToggle=el('span','answer-toggle',answerBox.open?'내 답 접기 ▴':'내 답 보기 ▾'),counter=el('span','answer-count');answerSummary.append(answerToggle,counter);
   const editor=el('div','answer-editor'),answerLabel=el('label','','내 답변'),answer=el('textarea','answer-text'),note=el('p','answer-note');
   answer.id='answer-'+job.id+'-'+q.id;answer.rows=8;answer.value=q.answer;answer.placeholder='이 문항에 대한 답변을 작성하세요. 입력 내용은 자동으로 저장됩니다.';answerLabel.htmlFor=answer.id;
   function countAnswer(){const included=Array.from(q.answer).length,excluded=Array.from(q.answer.replace(/\s/g,'')).length,counted=q.countMode==='exclude'?excluded:included,over=q.limit!==null&&counted>q.limit;counter.textContent=q.limit===null?`${included.toLocaleString()}자 작성${q.unlimited?' · 제한 없음':''}`:`${counted.toLocaleString()} / ${q.limit.toLocaleString()}자`;counter.classList.toggle('over',over);note.textContent=`공백 포함 ${included.toLocaleString()}자 · 공백 제외 ${excluded.toLocaleString()}자`+(q.limit===null?(q.unlimited?' · 글자 수 제한 없음':''):over?` · ${ (counted-q.limit).toLocaleString()}자 초과`:` · ${(q.limit-counted).toLocaleString()}자 남음`);note.textContent+=(Number.isSafeInteger(q.minLength)&&q.minLength>0?' · 최소 '+q.minLength.toLocaleString()+'자':'');note.classList.toggle('over',over);}
   prompt.addEventListener('input',()=>{q.prompt=prompt.value;saveEssay();});
   limit.addEventListener('input',()=>{const value=limit.value===''?null:Number(limit.value);if(limit.validity.badInput || (value!==null && (!Number.isSafeInteger(value)||value<1||value>1000000))){$('essayStatus').textContent='글자 수는 1~1,000,000 사이의 정수로 입력하세요.';return;}q.limit=value;if(value!==null)delete q.unlimited;limit.placeholder=q.unlimited?'제한 없음':'예: 700';limitHint.textContent=q.unlimited?'글자 수 제한 없음':`자 · 공백 ${q.countMode==='exclude'?'제외':'포함'} · 화살표 100자 단위`;countAnswer();saveEssay();});
   answer.addEventListener('input',()=>{q.answer=answer.value;countAnswer();writingStatus.textContent=writingStatusText(job);saveEssay();});
   answerBox.addEventListener('toggle',()=>{if(!answerBox.isConnected)return;answerToggle.textContent=answerBox.open?'내 답 접기 ▴':'내 답 보기 ▾';if(filtering)return;if(answerBox.open)openAnswers.add(answerKey);else openAnswers.delete(answerKey);});
   const noteRow=el('div','answer-note-row'),copyAnswer=el('button','subtle copy-answer','답 복사');copyAnswer.type='button';copyAnswer.setAttribute('aria-label',`${job.name} 문항 ${index+1} 답 복사`);copyAnswer.title='입력한 답변의 줄바꿈과 공백을 그대로 복사';copyAnswer.addEventListener('click',()=>copyPlainText(q.answer,`${job.name} 문항 ${index+1} 답변`,'답변을 먼저 입력해 주세요.'));noteRow.append(note,copyAnswer);
   countAnswer();editor.append(answerLabel,answer,noteRow);answerBox.append(answerSummary,editor);article.append(top,fields,answerBox);questions.append(article);
  });
  const add=el('button','subtle add-question','+ 문항 추가');add.type='button';add.addEventListener('click',()=>{const q={id:newId(),prompt:'',limit:null,answer:'',episodes:['','']};job.questions.push(q);openJobs.add(job.id);if(essayEpisodeFilters.some(Boolean)){essayEpisodeFilters=['',''];renderEssayEpisodeFilters();}saveEssay();renderEssays();$('prompt-'+job.id+'-'+q.id)?.focus();});
  const footer=el('div','job-question-footer'),collapse=el('button','subtle collapse-questions','질문항목 접기 ▴');collapse.type='button';collapse.setAttribute('aria-label',`${job.name} 질문항목 접기`);collapse.addEventListener('click',()=>{foldJobAnswers(card,job);card.open=false;openJobs.delete(job.id);});footer.append(add,collapse);
  body.append(projectContextPanel(job),questions,footer);card.append(body);fragment.append(card);
 }
 if(events.length&&!visibleJobs)fragment.append(el('div','essay-empty','검색 조건에 맞는 기업이나 문항이 없습니다. 기업명과 에피소드 필터를 확인해 주세요.'));$('essayFilterResult').textContent=`기업 ${visibleJobs}개 / 전체 ${ordered.length}개 · 문항 ${visibleQuestions}개`+(filtering?' · 검색 결과':'');
 root.replaceChildren(fragment);
}
$('addForm').addEventListener('submit',e=>{
 e.preventDefault();const value=formValue('name','date','time');
 if(!validEvent(value)){showToast('공고 이름과 올바른 마감 날짜·시간을 입력해 주세요.');return;}
 value.id=newId();value.questions=[];events.push(value);companies.push(companyFromEvent(value));if(calendarView==='schedules')calendarView='full';const saved=persist();goTo(value.date);$('name').value='';showToast(saved?'공고를 등록했습니다.':'공고를 등록했습니다. HTML 파일로 저장해 주세요.');
});
let navigationHighlightTimer;
function closeNavigationDialogs(){for(const id of ['editDialog','newScheduleDialog','scheduleDialog'])if($(id).open)$(id).close();}
function revealNavigationTarget(target,focusTarget=target,block='center'){
 if(!target||!focusTarget)return;clearTimeout(navigationHighlightTimer);for(const node of document.querySelectorAll('.navigation-highlight'))node.classList.remove('navigation-highlight');target.classList.add('navigation-highlight');
 focusTarget.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block,inline:'nearest'});focusTarget.focus({preventScroll:true});navigationHighlightTimer=setTimeout(()=>target.classList.remove('navigation-highlight'),4000);
}
function showCompany(id){
 const c=companies.find(c=>c.id===id);if(!c){showToast('연결된 지원기업이 없습니다.');return;}closeNavigationDialogs();const job=events.find(e=>e.id===c.eventId);
 if(!matchesName(c.name,$('companyNameFilter').value)||$('companyDeadlineFilter').value&&job?.date!==$('companyDeadlineFilter').value){$('companyNameFilter').value='';$('companyDeadlineFilter').value='';}if(companiesHidden){companiesHidden=false;saveCompany();}renderCompanies();document.querySelector('.company-table-wrap').scrollLeft=0;const row=[...$('companyRows').children].find(node=>node.dataset.companyId===id);revealNavigationTarget(row);
}
function showCompanyForEvent(id){const c=companies.find(c=>c.eventId===id);showCompany(c?.id);}
function showCalendar(id){
 const job=events.find(e=>e.id===id);if(!job){showToast('연결된 채용공고가 없습니다.');return;}if(!job.date){showToast('마감 날짜와 시간을 입력하면 달력에서 볼 수 있어요.');return;}if(calendarDayStatuses[job.date]&&!matchesApplicationStatus(companies.find(c=>c.eventId===id),calendarDayStatuses[job.date])){delete calendarDayStatuses[job.date];persist();}if(calendarStatusFilter&&!matchesApplicationStatus(companies.find(c=>c.eventId===id),calendarStatusFilter)){calendarStatusFilter='';persist();}if(calendarView==='schedules'){calendarView='full';persist();}closeNavigationDialogs();if(!matchesName(job.name,$('calendarCompanyFilter').value))$('calendarCompanyFilter').value='';const [y,m]=job.date.split('-').map(Number);cursor=y*12+m-1;render(false);const button=[...$('calendar').querySelectorAll('[data-event-id]')].find(node=>node.dataset.eventId===id);revealNavigationTarget(button);
}
function makeEssayJump(label,className,handler){const button=el('button','subtle '+className,label);button.type='button';button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();handler();});button.addEventListener('keydown',e=>e.stopPropagation());return button;}
function showEssay(id){if(!events.some(e=>e.id===id)){showToast('연결된 자소서 공고가 없습니다.');return;}closeNavigationDialogs();resetEssayFilters();if(typeof revealEssayList==='function')revealEssayList();openJobs.add(id);renderEssays();const card=[...$('essayList').children].find(node=>node.dataset.jobId===id);revealNavigationTarget(card,card?.querySelector('summary'),'start');}
function setStageForm(rootId,stages){const root=$(rootId);root.replaceChildren();STAGE_STATUSES.forEach((status,index)=>{const label=el('label','multi-stage-choice'),input=el('input');input.type='checkbox';input.dataset.stage=status;input.id=rootId+'-'+index;input.checked=stages.includes(status);label.htmlFor=input.id;label.append(input,document.createTextNode(status));root.append(label);});}
function readStageForm(rootId){return [...$(rootId).querySelectorAll('input[data-stage]:checked')].map(input=>input.dataset.stage);}
function advanceStageDraft(rootId,statusId,stage,checked){const select=$(statusId),stages=readStageForm(rootId);if(checked&&STAGE_STATUSES.indexOf(stage)>STAGE_STATUSES.indexOf(select.value))select.value=stage;else if(!checked&&select.value===stage)select.value=stages.at(-1)||'지원 완료';}
function selectCurrentStage(rootId,statusId){const value=$(statusId).value;for(const input of $(rootId).querySelectorAll('input[data-stage]'))if(input.dataset.stage===value)input.checked=true;}
function updateStageFailureControls(){$('stageFailureControls').hidden=!readStageForm('stageStatusChoices').includes('불합격');}
function openStageStatusDialog(companyId){const c=companies.find(c=>c.id===companyId);if(!c)return;stageEditingCompanyId=c.id;$('stageDialogCompany').textContent=c.name;$('stageCurrentStatus').replaceChildren(...COMPANY_STATUSES.map(status=>el('option','',status)));$('stageCurrentStatus').value=c.status;setStageForm('stageStatusChoices',companyStageStatuses(c));$('stageFailureReason').value=c.rejectionReason;$('stageFailureReasons').replaceChildren(...rejectionReasons.map(reason=>{const option=el('option');option.value=reason;return option;}));updateStageFailureControls();$('stageStatusDialog').showModal();}
$('stageStatusChoices').addEventListener('change',e=>{if(!e.target.dataset.stage)return;advanceStageDraft('stageStatusChoices','stageCurrentStatus',e.target.dataset.stage,e.target.checked);updateStageFailureControls();});
$('stageCurrentStatus').addEventListener('change',()=>{selectCurrentStage('stageStatusChoices','stageCurrentStatus');updateStageFailureControls();});
$('cancelStageStatus').addEventListener('click',()=>$('stageStatusDialog').close());
$('stageStatusDialog').addEventListener('close',()=>{stageEditingCompanyId=null;});
$('stageStatusForm').addEventListener('submit',e=>{e.preventDefault();const c=companies.find(c=>c.id===stageEditingCompanyId),stages=readStageForm('stageStatusChoices'),status=$('stageCurrentStatus').value,reason=$('stageFailureReason').value.trim();if(!c||!COMPANY_STATUSES.includes(status)||reason.length>100)return;c.stageStatuses=stages;c.status=STAGE_STATUSES.includes(status)&&!stages.includes(status)?stages.at(-1)||'지원 완료':status;if(stages.includes('불합격')){c.rejectionReason=reason;if(reason&&!rejectionReasons.includes(reason))rejectionReasons.push(reason);}saveCompany();renderCompanies();render(false);$('stageStatusDialog').close();showToast('지원 단계 이력을 저장했습니다.');});

function updateEditStatusControls(){
 const rejected=readStageForm('editStageStatuses').includes('불합격'),custom=rejected&&$('editRejectionReason').value==='__add_rejection_reason__';$('editRejectionControls').hidden=!rejected;$('editCustomRejection').hidden=!custom;$('editCustomRejectionReason').required=custom;
}
setStageForm('editStageStatuses',[]);$('editStatus').replaceChildren(...COMPANY_STATUSES.map(label=>el('option','',label)));
$('editStageStatuses').addEventListener('change',e=>{if(!e.target.dataset.stage)return;advanceStageDraft('editStageStatuses','editStatus',e.target.dataset.stage,e.target.checked);updateEditStatusControls();});
$('editStatus').addEventListener('change',()=>{selectCurrentStage('editStageStatuses','editStatus');updateEditStatusControls();});
$('editRejectionReason').addEventListener('change',()=>{updateEditStatusControls();if(!$('editCustomRejection').hidden)$('editCustomRejectionReason').focus();});
updateEditStatusControls();
function renderEditRoles(values){
 const root=$('editRoles');root.replaceChildren();const roles=values.length?values:[''];roles.forEach((value,index)=>{const row=el('div','edit-role-row'),input=el('input','edit-role-input'),remove=el('button','subtle','삭제');input.value=value;input.maxLength=150;input.placeholder=`지원 직무 ${index+1}`;input.setAttribute('aria-label',`지원 직무 ${index+1}`);remove.type='button';remove.disabled=roles.length===1;remove.setAttribute('aria-label',`지원 직무 ${index+1} 삭제`);remove.addEventListener('click',()=>{const current=[...root.querySelectorAll('.edit-role-input')].map(input=>input.value);current.splice(index,1);renderEditRoles(current);});row.append(input,remove);root.append(row);});const add=el('button','subtle edit-role-add','+ 직무 추가');add.type='button';add.addEventListener('click',()=>{renderEditRoles([...root.querySelectorAll('.edit-role-input')].map(input=>input.value).concat(''));root.querySelectorAll('.edit-role-input')[roles.length].focus();});root.append(add);
}
$('editEmploymentTypeChoice').addEventListener('change',()=>{const value=$('editEmploymentTypeChoice').value;if(value==='__custom_entry__'){$('editEmploymentType').focus();$('editEmploymentType').select();}else $('editEmploymentType').value=value;});
function openEdit(id){const e=events.find(item=>item.id===id);if(!e)return;$('editToast').hidden=true;$('editToast').textContent='';const c=companies.find(item=>item.eventId===id);editingId=id;$('editName').value=e.name;$('editDate').value=e.date||'';$('editTime').value=e.time||'';$('editDate').required=!!e.date;$('editTime').required=false;$('editDeadlineHint').hidden=!!e.date;$('editRegion').value=c?.region||'';$('editEmploymentType').value=c?.employmentType||'신입';fillEditableChoices($('editEmploymentTypeChoice'),employmentTypes,$('editEmploymentType').value);renderEditRoles(c?.roles||['']);$('editDuties').value=c?.duties||'';$('editRequirements').value=c?.requirements||'';$('editQualifications').value=c?.preferredQualifications||'';$('editPostingUrl').value=c?.postingUrl||'';refreshEditPostingLink();$('editStatus').value=c?.status||'관심';setStageForm('editStageStatuses',companyStageStatuses(c));$('viewEditCompany').disabled=!c;$('viewEditCompany').title=c?'해당 지원기업 정보로 이동':'연결된 지원기업이 없습니다.';fillRejectionChoices($('editRejectionReason'),c?.rejectionReason||'');$('editCustomRejectionReason').value='';updateEditStatusControls();$('editDialog').showModal();}
$('registerEditSchedule').addEventListener('click',()=>beginScheduleForEvent(editingId));
$('viewEditCompany').addEventListener('click',()=>showCompanyForEvent(editingId));
$('viewEditEssay').addEventListener('click',()=>showEssay(editingId));
$('editDialog').addEventListener('close',()=>{$('editToast').hidden=true;$('editToast').textContent='';});
$('copyEditQuestions').addEventListener('click',()=>{const job=events.find(e=>e.id===editingId);if(job)copyQuestions(job);});
function refreshEditPostingLink(){const text=$('editPostingUrl').value,href=postingLinkUrl(text),link=$('editPostingAnchor');link.hidden=!href;if(href)link.href=href;else link.removeAttribute('href');$('editPostingError').hidden=!text.trim()||!!href;}
$('editPostingUrl').addEventListener('input',refreshEditPostingLink);
function editingCompanyDraft(){return {...editingCompany(),duties:$('editDuties').value,preferredQualifications:$('editQualifications').value,postingUrl:$('editPostingUrl').value};}

function editingCompany(){return companies.find(company=>company.eventId===editingId);}
$('copyEditCompanyRole').addEventListener('click',()=>copyCompanyRole({...editingCompany(),name:$('editName').value,roles:[...$('editRoles').querySelectorAll('.edit-role-input')].map(input=>input.value)}));
$('copyEditPostingLink').addEventListener('click',()=>copyCompanyField(editingCompanyDraft(),'postingUrl'));
$('copyEditDuties').addEventListener('click',()=>copyCompanyField(editingCompanyDraft(),'duties'));
$('copyEditQualifications').addEventListener('click',()=>copyCompanyField(editingCompanyDraft(),'preferredQualifications'));
$('viewScheduleCompany').addEventListener('click',()=>{const item=schedules.find(s=>s.id===editingScheduleId);showCompany(item?.companyId);});
$('viewScheduleEssay').addEventListener('click',()=>{const item=schedules.find(s=>s.id===editingScheduleId),c=companies.find(c=>c.id===item?.companyId);showEssay(c?.eventId);});
$('editForm').addEventListener('submit',e=>{
 e.preventDefault();const value=formValue('editName','editDate','editTime',true),status=$('editStatus').value,stages=readStageForm('editStageStatuses'),custom=$('editRejectionReason').value==='__add_rejection_reason__',reason=custom?$('editCustomRejectionReason').value.trim():$('editRejectionReason').value;
 const region=$('editRegion').value.trim(),employmentType=$('editEmploymentType').value.trim()||'신입',roles=[...$('editRoles').querySelectorAll('.edit-role-input')].map(input=>input.value.trim()).filter(Boolean);if(region.length>100||employmentType.length>100||roles.some(role=>role.length>150)){showToast('근무지역·구분은 100자, 각 직무는 150자 이내로 입력해 주세요.');return;}if(!roles.length)roles.push('');
 if(!validEvent(value)||!COMPANY_STATUSES.includes(status)){showToast('입력한 내용을 확인해 주세요.');return;}if(stages.includes('불합격')&&(reason.length>100||custom&&!reason)){showToast('불합격 세부 사유를 입력해 주세요.');$('editCustomRejectionReason').focus();return;}
 const duties=$('editDuties').value,preferredQualifications=$('editQualifications').value,postingUrl=$('editPostingUrl').value;if(postingUrl.length>4000){showToast('채용공고 링크는 4,000자 이내로 입력해 주세요.');return;}
 const previous=events.find(item=>item.id===editingId);if(!previous)return;value.id=editingId;value.questions=previous.questions||[];
 const linked=companies.filter(c=>c.eventId===editingId);if(!linked.length){const company=companyFromEvent(value);companies.push(company);linked.push(company);}for(const c of linked){c.name=value.name;c.stageStatuses=[...stages];c.status=STAGE_STATUSES.includes(status)&&!stages.includes(status)?stages.at(-1)||'지원 완료':status;c.region=region;c.employmentType=employmentType;c.roles=[...roles];c.duties=duties;c.requirements=$('editRequirements').value;c.preferredQualifications=preferredQualifications;c.postingUrl=postingUrl;if(stages.includes('불합격'))c.rejectionReason=reason;}rememberType(employmentType);
 if(stages.includes('불합격')&&reason&&!rejectionReasons.includes(reason))rejectionReasons.push(reason);events=events.map(item=>item.id===editingId?value:item);const saved=saveCompany();$('editDialog').close();goTo(value.date);showToast(saved?'공고와 지원기업 정보를 수정했습니다.':'공고와 지원기업 정보를 수정했습니다. HTML 파일로 저장해 주세요.');
});
$('cancelEdit').addEventListener('click',()=>$('editDialog').close());
$('deleteEvent').addEventListener('click',()=>{const e=events.find(item=>item.id===editingId);if(!e||!confirm(`‘${e.name}’ 공고를 삭제할까요?${e.questions?.length?' 등록한 자소서 문항과 답변도 함께 삭제됩니다.':''}`))return;for(const c of companies){if(c.eventId===editingId)c.eventId=null;}events=events.filter(item=>item.id!==editingId);const saved=persist();$('editDialog').close();render();showToast(saved?'공고를 삭제했습니다.':'공고를 삭제했습니다. HTML 파일로 저장해 주세요.');});
$('prev').addEventListener('click',()=>{if(cursor>START){cursor--;render();}});
$('next').addEventListener('click',()=>{if(cursor<9999*12+11){cursor++;render();}});
$('today').addEventListener('click',()=>{goTo(nowKST()<'2000-01-01'?'2000-01-01':nowKST());});

function routeCareer(){
 const ids={calendar:'calendarSection',companies:'companySection',essays:'essaySection'};
 const target=ids[location.hash.slice(1)];
 if(!target)return;
 if(target==='companySection' && companiesHidden){companiesHidden=false;updateCompanyVisibility();}
 if(target==='essaySection')setEssayVisibility(false,{save:false});
 requestAnimationFrame(()=>$(target).scrollIntoView({block:'start',behavior:'instant'}));
}
window.resetPortfolioSample=resetCareerSample;
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY){loadCareer();render();}});
window.addEventListener('hashchange',routeCareer);
window.addEventListener('DOMContentLoaded',routeCareer);
$('date').value=INITIAL_CALENDAR_DATE;$('scheduleDate').value=INITIAL_CALENDAR_DATE;
render();setInterval(()=>render(false),60000);
