'use strict';
const repo=window.SwimPortfolio;
let snapshot=repo.read(),state=structuredClone(snapshot.journal),opened=new Set(),trainingOpened=new Set();
const rows=document.getElementById('rows'),status=document.getElementById('status');
function save(){
 try{
   const next=repo.saveJournal(snapshot.generation,snapshot.journal,state);
   // Keep input-bound entry objects while adopting records merged from other tabs.
   // The next autosave must compare against the complete merged journal.
   const entries=next.journal.entries.map(incoming=>{
     const current=state.entries.find(entry=>entry.no===incoming.no);
     return current?Object.assign(current,structuredClone(incoming)):structuredClone(incoming);
   });
   Object.assign(state,structuredClone(next.journal),{entries});
   snapshot=next;status.textContent=repo.persistent?'자동 저장됨':'이 탭에서만 유지됨';
 }catch(error){snapshot=repo.read();state=structuredClone(snapshot.journal);render();status.textContent=error.message;}
}
function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function sorted(){return [...state.entries].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.start||'').localeCompare(a.start||'')||b.no-a.no);}
function field(entry,key,type,label){const input=document.createElement('input');input.type=type;input.value=entry[key]||'';input.setAttribute('aria-label',entry.no+'번 '+label);if(type==='text')input.placeholder='수영장 / 강습 장소';input.addEventListener('input',()=>{entry[key]=input.value;save();});if(key==='date'||key==='start')input.addEventListener('change',render);return input;}
function option(value,text){const o=document.createElement('option');o.value=value;o.textContent=text;return o;}
function timeField(entry,key,label){const select=document.createElement('select');select.className='time-select';select.setAttribute('aria-label',entry.no+'번 '+label+' (10분 단위)');select.append(option('','시간 선택'));for(let h=0;h<24;h++){for(let m=0;m<60;m+=10){const value=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');select.append(option(value,value));}}if(entry[key]&&!/^\d{2}:[0-5]0$/.test(entry[key]))select.append(option(entry[key],entry[key]+' (기존 기록)'));select.value=entry[key]||'';select.onchange=()=>{entry[key]=select.value;save();if(key==='start')render();};return select;}
function placeField(entry){const wrap=document.createElement('div');const select=document.createElement('select');select.setAttribute('aria-label',entry.no+'번 장소 선택');select.append(option('default','해솔 수영센터'),option('other','이외의 장소'));select.value=entry.placeMode||'default';const input=field(entry,'place','text','이외의 장소');input.className='place-custom';input.hidden=select.value!=='other';input.placeholder='장소를 직접 입력하세요';select.onchange=()=>{entry.placeMode=select.value;if(select.value==='default'){entry.otherPlace=entry.place;entry.place='해솔 수영센터';}else{entry.place=entry.otherPlace|| (entry.place==='해솔 수영센터'?'':entry.place);}input.value=entry.place;input.hidden=select.value!=='other';save();if(!input.hidden)input.focus();};wrap.append(select,input);return wrap;}
function slowScroll(area){area.addEventListener('wheel',event=>{if(event.ctrlKey||event.shiftKey||!event.cancelable||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;const max=area.scrollHeight-area.clientHeight;if(max<=0||event.deltaY===0)return;if((event.deltaY<0&&area.scrollTop<=0)||(event.deltaY>0&&area.scrollTop>=max-1))return;const scale=event.deltaMode===1?27:event.deltaMode===2?area.clientHeight:1;event.preventDefault();area.scrollTop=Math.max(0,Math.min(max,area.scrollTop+event.deltaY*scale*0.4));},{passive:false});}
function render(){rows.replaceChildren();document.getElementById('count').textContent='총 '+state.entries.length+'회';document.getElementById('empty').hidden=state.entries.length>0;
for(const entry of sorted()){const tr=document.createElement('tr');const n=document.createElement('td');n.textContent=entry.no;n.className='number';tr.append(n);
for(const [key,type,label] of [['date','date','날짜'],['place','text','장소'],['start','time','시작시간'],['end','time','종료시간']]){const td=document.createElement('td');td.append(key==='place'?placeField(entry):(key==='start'||key==='end')?timeField(entry,key,label):field(entry,key,type,label));tr.append(td);}
const action=document.createElement('td'),toggle=document.createElement('button');toggle.className='toggle';toggle.textContent=opened.has(entry.no)?'강습 내용 접기 ▴':'강습 내용 보기 ▾';toggle.setAttribute('aria-expanded',String(opened.has(entry.no)));toggle.setAttribute('aria-controls','notes-'+entry.no);toggle.onclick=()=>{opened.has(entry.no)?opened.delete(entry.no):opened.add(entry.no);render();};action.append(toggle,document.createElement('br'));
const del=document.createElement('button');del.className='delete';del.textContent='삭제';del.setAttribute('aria-label',entry.no+'번 기록 삭제');del.onclick=()=>{if(confirm(entry.no+'번 강습 기록을 삭제할까요?')){state.entries=state.entries.filter(x=>x.no!==entry.no);opened.delete(entry.no);save();render();}};action.append(del);tr.append(action);rows.append(tr);
const detail=document.createElement('tr');detail.className='notes';detail.id='notes-'+entry.no;detail.hidden=!opened.has(entry.no);const td=document.createElement('td');td.colSpan=6;const label=document.createElement('label');label.htmlFor='text-'+entry.no;label.textContent=entry.no+'번 강습일지';const text=document.createElement('textarea');slowScroll(text);text.id=label.htmlFor;text.value=entry.notes||'';text.placeholder='강습 내용, 선생님 피드백, 잘된 점과 어려웠던 점, 다음 연습할 내용을 자유롭게 적어 주세요.';text.oninput=()=>{entry.notes=text.value;save();};td.append(label,text);
const training=document.createElement('div');training.className='training';const trainToggle=document.createElement('button');trainToggle.className='toggle';trainToggle.textContent=trainingOpened.has(entry.no)?'나의 훈련 일지 접기 ▴':'나의 훈련 일지 작성 ▾';trainToggle.setAttribute('aria-expanded',String(trainingOpened.has(entry.no)));trainToggle.setAttribute('aria-controls','training-'+entry.no);const body=document.createElement('div');body.id='training-'+entry.no;body.className='training-body';body.hidden=!trainingOpened.has(entry.no);const trainLabel=document.createElement('label');trainLabel.htmlFor='training-text-'+entry.no;trainLabel.textContent='나의 훈련 일지';const trainText=document.createElement('textarea');slowScroll(trainText);trainText.id=trainLabel.htmlFor;trainText.value=entry.training||'';trainText.placeholder='개인 연습 내용, 연습 거리와 횟수, 느낀 점, 다음 훈련 목표를 적어 주세요.';trainText.oninput=()=>{entry.training=trainText.value;save();};trainToggle.onclick=()=>{if(trainingOpened.has(entry.no))trainingOpened.delete(entry.no);else trainingOpened.add(entry.no);body.hidden=!trainingOpened.has(entry.no);trainToggle.textContent=body.hidden?'나의 훈련 일지 작성 ▾':'나의 훈련 일지 접기 ▴';trainToggle.setAttribute('aria-expanded',String(!body.hidden));};body.append(trainLabel,trainText);training.append(trainToggle,body);td.append(training);detail.append(td);rows.append(detail);}}
document.getElementById('add').onclick=()=>{const entry={no:state.next++,date:today(),place:'해솔 수영센터',placeMode:'default',start:'',end:'',notes:'',training:''};state.entries.push(entry);save();render();};

(()=>{
 const q=selector=>document.querySelector(selector),originalRender=render,originalSave=save;
 let search='',monthFilter='',placeFilter='';
 q('.top').insertAdjacentHTML('afterend','<section class="lesson-overview" id="lessonOverview" aria-label="강습 요약"></section><div class="lesson-toolbar"><div class="lesson-search"><input type="search" id="lessonSearch" aria-label="강습 검색" placeholder="강습 내용, 장소, 날짜 또는 회차 검색"></div><select id="lessonMonth" aria-label="월별 강습 필터"><option value="">모든 달</option></select><select id="lessonPlace" aria-label="장소별 강습 필터"><option value="">모든 장소</option></select><button class="lesson-expand" id="lessonExpand">내용 모두 펼치기</button></div>');
 q('#add').textContent='＋ 강습 추가';
function duration(e){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.start||'')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.end||''))return 0;const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));const n=minutes(e.end)-minutes(e.start);return n<0?n+1440:n;}
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function enhance(){
 const entries=state.entries,total=entries.reduce((n,e)=>n+duration(e),0),places=[...new Set(entries.map(e=>e.place).filter(Boolean))],months=[...new Set(entries.map(e=>e.date.slice(0,7)))].sort().reverse(),last=sorted()[0];
 q('#lessonOverview').innerHTML=[['전체 강습',entries.length,'회','한 번씩 쌓아온 배움'],['총 강습 시간',Math.floor(total/60),'시간',`${total%60}분 · 입력된 시작·종료 기준`],['최근 강습',last?last.date.slice(5).replace('-','.'): '—','','최신 날짜 기준'],['훈련 메모',entries.filter(e=>e.training?.trim()).length,'회','개인 연습을 이어서 기록']].map(([label,n,unit,detail])=>`<article class="lesson-stat"><span>${label}</span><strong>${escape(n)}<small>${unit}</small></strong><p>${detail}</p></article>`).join('');
 q('#lessonMonth').innerHTML='<option value="">모든 달</option>'+months.map(m=>`<option value="${escape(m)}">${m.replace('-','년 ')}월</option>`).join('');q('#lessonMonth').value=monthFilter;
 q('#lessonPlace').innerHTML='<option value="">모든 장소</option>'+places.map(p=>`<option value="${escape(p)}">${escape(p)}</option>`).join('');q('#lessonPlace').value=placeFilter;
 applyFilter();
}
function applyFilter(){let visible=0;for(const e of sorted()){const note=q('#notes-'+e.no),row=note?.previousElementSibling;if(!row)continue;const text=[e.no+'',e.no+'회차',e.date,e.place,e.notes,e.training].join(' ').toLocaleLowerCase('ko');const match=(!search||text.includes(search.toLocaleLowerCase('ko')))&&(!monthFilter||e.date.startsWith(monthFilter))&&(!placeFilter||e.place===placeFilter);row.hidden=!match;note.hidden=!match||!opened.has(e.no);if(match)visible++;}q('#count').textContent=(visible===state.entries.length?'총 '+visible:visible+' / 전체 '+state.entries.length)+'회';q('#empty').hidden=visible>0;q('#empty').innerHTML=state.entries.length?'<strong>검색 결과가 없어요</strong>검색어 또는 월·장소 필터를 바꿔보세요.':'<strong>첫 강습을 기록해 보세요</strong>‘강습 추가’를 눌러 새 기록을 작성할 수 있어요.';q('#lessonExpand').textContent=state.entries.length&&state.entries.every(e=>opened.has(e.no))?'내용 모두 접기':'내용 모두 펼치기';}

 render=function(){originalRender();enhance();};save=function(){originalSave();enhance();};
q('#lessonSearch').oninput=e=>{search=e.target.value.trim();applyFilter();};q('#lessonMonth').onchange=e=>{monthFilter=e.target.value;applyFilter();};q('#lessonPlace').onchange=e=>{placeFilter=e.target.value;applyFilter();};
 q('#lessonExpand').onclick=()=>{const open=opened.size!==state.entries.length;opened=open?new Set(state.entries.map(e=>e.no)):new Set();render();};
 render();
})();
function refreshJournal(){
 snapshot=repo.read();state=structuredClone(snapshot.journal);render();
}
window.addEventListener('storage',event=>{if(event.key===repo.key)refreshJournal();});
window.addEventListener('swim-sample-reset',refreshJournal);
