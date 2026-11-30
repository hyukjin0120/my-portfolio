(() => {
  'use strict';
  const key = 'mph.portfolio.v1.travel.planner';
  const $ = id => document.getElementById(id);
  const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const yen = value => Number(value).toLocaleString('ko-KR')+'엔';
  const categories = ['교통','식사','숙박','관람','기타'];
  function sample(){
    const days = ['2030-06-07','2030-06-08','2030-06-09'];
    return {days, activities:[
      {id:'walk',date:days[0],time:'14:00',label:'공원 산책',note:'도착 후 가까운 곳에서 시작'},
      {id:'gallery',date:days[1],time:'11:00',label:'시내 갤러리 관람',note:'오후 자유 일정과 연결'},
      {id:'return',date:days[2],time:'10:00',label:'귀가 준비',note:'이동 전 준비물 확인'}],
      bookings:[{id:'stay',date:days[0],label:'샘플 북쪽마루 숙소',kind:'숙박',status:'확정'},{id:'visit',date:days[1],label:'가상 전시 입장',kind:'관람',status:'확인 중'}],
      costs:[{id:'transit',date:days[0],label:'시내 교통비',plan:1800,actual:1600,kind:'교통'},{id:'meal',date:days[1],label:'점심 식사',plan:2400,actual:0,kind:'식사'}],
      checks:[{id:'charger',label:'충전 케이블',done:true},{id:'coat',label:'얇은 겉옷',done:false}]};
  }
  const fields=['days','activities','bookings','costs','checks'];
  function load(){try{const value=JSON.parse(localStorage.getItem(key));if(value && fields.every(k=>Array.isArray(value[k])))return value;}catch{}return sample();}
  let data=load();
  const isOpen=new Set([data.days[0]]);
  function save(){
    try{localStorage.setItem(key,JSON.stringify(data));$('tripNotice').textContent='이 브라우저에 저장됨';}
    catch{$('tripNotice').textContent='이 탭에서만 유지됩니다. 브라우저 저장 공간을 확인해 주세요.';}
  }
  function input(field,value,label,type='text'){
    const range=type==='number'?' min="0" max="999999999" step="1"':' maxlength="200"';
    return '<input class="'+(type==='number'?'money':'item-name')+'" aria-label="'+label+'" data-field="'+field+'" type="'+type+'" value="'+safe(value)+'"'+range+'>';
  }
  function select(field,value,choices,label){
    return '<select aria-label="'+label+'" data-field="'+field+'">'+choices.map(v=>'<option'+(value===v?' selected':'')+'>'+safe(v)+'</option>').join('')+'</select>';
  }
  const remove = label => '<button class="small-btn" type="button" data-remove aria-label="'+label+' 삭제">삭제</button>';
  const dateChoice = value => select('date',value,data.days,'연결 날짜');
  const row = (group,item,inside) => '<tr data-group="'+group+'" data-id="'+safe(item.id)+'">'+inside.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
  const card=(label,value)=>'<div class="dash-card"><small>'+label+'</small><strong>'+value+'</strong></div>';
  function totals(){
    const plan=data.costs.reduce((sum,c)=>sum+c.plan,0),actual=data.costs.reduce((sum,c)=>sum+c.actual,0);
    $('budgetTotals').innerHTML=card('예산 합계',yen(plan))+card('실제 지출',yen(actual))+card('남은 예산',yen(plan-actual));
    const stats=[['여행 기간',data.days.length+'일'],['계획한 일정',data.activities.length+'건'],['확정한 예약',data.bookings.filter(b=>b.status==='확정').length+'건'],['실제 지출',yen(actual)]];
    $('tripSummary').innerHTML=stats.map(([k,v])=>'<div class="hero-stat"><span>'+k+'</span><strong>'+v+'</strong></div>').join('');
    $('checkSummary').textContent=data.checks.filter(c=>c.done).length+' / '+data.checks.length+'개 준비 완료';
  }
  function render(){
    data.days.sort();
    $('days').innerHTML=data.days.map((date,index)=>{
      const items=data.activities.filter(a=>a.date===date).sort((a,b)=>a.time.localeCompare(b.time));
      const inputs=items.map(a=>'<div class="trip-activity" data-group="activities" data-id="'+safe(a.id)+'">'+input('time',a.time,'일정 시간','time')+input('label',a.label,'일정 이름')+input('note',a.note,'일정 메모')+remove('일정')+'</div>').join('');
      return '<details class="day-card" data-day="'+date+'"'+(isOpen.has(date)?' open':'')+'><summary><span class="date-pill">DAY '+(index+1)+'</span><span class="day-main"><b>'+date+'</b><small>일정 '+items.length+'건 · 예약 '+data.bookings.filter(b=>b.date===date).length+'건</small></span></summary><div class="day-content">'+inputs+'<div class="toolbar"><button data-add="activities" data-date="'+date+'">일정 추가</button><button data-remove-day="'+date+'">날짜 삭제</button></div></div></details>';
    }).join('');
    $('reservationRows').innerHTML=data.bookings.map(b=>row('bookings',b,[dateChoice(b.date),input('label',b.label,'예약 이름'),select('kind',b.kind,['숙박','교통','식사','관람','기타'],'예약 유형'),select('status',b.status,['확인 중','확정','취소'],'예약 상태'),remove('예약')])).join('');
    $('budgetRows').innerHTML=data.costs.map(c=>row('costs',c,[dateChoice(c.date),input('label',c.label,'예산 항목'),input('plan',c.plan,'계획 금액','number'),input('actual',c.actual,'실제 금액','number'),select('kind',c.kind,categories,'지출 구분'),remove('예산 항목')])).join('');
    $('checks').innerHTML=data.checks.map(c=>'<div class="trip-check" data-group="checks" data-id="'+safe(c.id)+'"><input type="checkbox" data-field="done" aria-label="준비 완료"'+(c.done?' checked':'')+'>'+input('label',c.label,'준비물 이름')+remove('준비물')+'</div>').join('');
    totals();
  }
  $('days').addEventListener('toggle',e=>{const d=e.target.dataset.day;if(d)e.target.open?isOpen.add(d):isOpen.delete(d);},true);
  function update(e){
    const f=e.target.dataset.field,r=e.target.closest('[data-group]');if(!f||!r)return;
    const item=data[r.dataset.group].find(x=>x.id===r.dataset.id);if(!item||!Object.hasOwn(item,f))return;
    if(e.target.type==='number'&&!e.target.validity.valid)return;
    item[f]=e.target.type==='checkbox'?e.target.checked:e.target.type==='number'?Number(e.target.value):e.target.value;
    save();totals();
  }
  document.addEventListener('input',update);
  document.addEventListener('change',e=>{update(e);if(e.target.matches('select, input[type=time]'))render();});
  document.addEventListener('click',e=>{
    const a=e.target.closest('button');if(!a)return;
    const group=a.dataset.add,date=a.dataset.date||data.days[0];
    if(group){
      if(!date)return;
      const entry=group==='activities'?{time:'12:00',label:'새 일정',note:''}:group==='bookings'?{label:'새 예약',kind:'숙박',status:'확인 중'}:{label:'새 지출',kind:'기타',plan:0,actual:0};
      data[group].push({id:uid(),date,...entry});isOpen.add(date);
    }else if(a.hasAttribute('data-remove')){
      const r=a.closest('[data-group]');data[r.dataset.group]=data[r.dataset.group].filter(x=>x.id!==r.dataset.id);
    }else if(a.dataset.removeDay){
      const target=a.dataset.removeDay;
      if(data.days.length===1){$('tripNotice').textContent='여행 날짜를 하나 이상 남겨 주세요.';return;}
      if(!confirm('이 날짜와 연결된 일정·예약·예산 항목을 함께 삭제할까요?'))return;
      data.days=data.days.filter(d=>d!==target);
      for(const field of ['activities','bookings','costs'])data[field]=data[field].filter(x=>x.date!==target);
    }else return;
    save();render();
  });
  $('dayAdd').onsubmit=e=>{e.preventDefault();const date=e.target.elements.date.value;if(!date)return;if(data.days.includes(date)){$('tripNotice').textContent='이미 등록된 날짜입니다.';return;}data.days.push(date);isOpen.add(date);save();render();e.target.reset();};
  $('addCheck').onsubmit=e=>{e.preventDefault();const label=e.target.elements.label.value.trim();if(!label)return;data.checks.push({id:uid(),label,done:false});save();render();e.target.reset();};
  window.resetPortfolioSample=()=>{data=sample();isOpen.clear();isOpen.add(data.days[0]);save();render();};
  window.addEventListener('storage',e=>{if(e.key===key){data=load();render();}});
  render();save();
})();