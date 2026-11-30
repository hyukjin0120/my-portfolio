const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const PALETTE = ['#3978eb', '#8862d7', '#20a68c', '#e68a3f', '#df648e', '#53798f', '#c55b55', '#899537'];
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
const parseDate = key => new Date(`${key}T12:00:00`);
const addDays = (key, n) => { const d = parseDate(key); d.setDate(d.getDate() + n); return dateKey(d); };
const weekday = key => (parseDate(key).getDay() + 6) % 7;
const weekStart = key => addDays(key, -weekday(key));
function monthRange(key) {
  const d = parseDate(key);
  return [dateKey(new Date(d.getFullYear(), d.getMonth(), 1)), dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))];
}
function dateRange(start, end) {
  const out = [];
  for (let day = start; day <= end; day = addDays(day, 1)) out.push(day);
  return out;
}
function emptyState() {
  return { version: 1, demo: false, categories: [
    { id: 'swim', name: '수영', color: PALETTE[0] },
    { id: 'strength', name: '근력', color: PALETTE[1] },
    { id: 'cardio', name: '유산소', color: PALETTE[2] },
    { id: 'mobility', name: '모빌리티', color: PALETTE[3] },
  ], routines: [], entries: {}, overrides: {} };
}
function occurrenceId(routineId, date) { return `r:${routineId}:${date}`; }
function sessionsOn(state, date) {
  const out = Object.values(state.entries).filter(e => e.date === date).map(e => ({ ...e }));
  for (const r of state.routines) {
    const id = occurrenceId(r.id, date);
    const override = state.overrides[id];
    const active = date >= r.start && (!r.end || date <= r.end) && r.weekdays.includes(weekday(date));
    if ((!active && !override) || override?.deleted) continue;
    out.push({ id, routineId: r.id, categoryId: r.categoryId, title: r.title, date, time: r.time,
      planned: r.planned, actual: 0, status: 'planned', note: r.note || '', parts: override ? structuredClone(override.parts || []) : (r.parts || []).map(p => ({ ...p, actual: 0 })), ...override });
  }
  return out.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || a.title.localeCompare(b.title, 'ko'));
}
function sessionsBetween(state, start, end, categoryId = null) {
  return dateRange(start, end).flatMap(d => sessionsOn(state, d)).filter(e => !categoryId || e.categoryId === categoryId);
}
function summarize(entries) {
  return {
    planned: entries.filter(e => e.status !== 'skipped').reduce((s, e) => s + e.planned, 0),
    actual: entries.reduce((s, e) => s + e.actual, 0),
    completed: entries.filter(e => e.status === 'done').length,
    total: entries.filter(e => e.status !== 'skipped').length,
    activeDays: new Set(entries.filter(e => e.actual > 0 || e.status === 'done').map(e => e.date)).size,
  };
}
function saveEntry(state, entry) {
  entry = withPartTotals(entry);
  if (entry.routineId) state.overrides[entry.id] = { ...entry };
  else state.entries[entry.id] = { ...entry };
}
function removeEntry(state, entry, all = false) {
  if (entry.routineId && all) removeRoutine(state, entry.routineId);
  else if (entry.routineId) state.overrides[entry.id] = { deleted: true };
  else delete state.entries[entry.id];
}
function removeRoutine(state, id) {
  state.routines = state.routines.filter(r => r.id !== id);
  for (const key of Object.keys(state.overrides)) if (key.startsWith(`r:${id}:`)) delete state.overrides[key];
}
function removeCategory(state, id) {
  state.routines.filter(r => r.categoryId === id).forEach(r => removeRoutine(state, r.id));
  for (const [key, entry] of Object.entries(state.entries)) if (entry.categoryId === id) delete state.entries[key];
  for (const [key, entry] of Object.entries(state.overrides)) if (entry.categoryId === id) state.overrides[key] = { deleted: true };
  state.categories = state.categories.filter(c => c.id !== id);
}
function sessionParts(entry) {
  const parts = (entry.parts || []).map(p => ({ ...p }));
  const planned = parts.reduce((n, p) => n + p.planned, 0), actual = parts.reduce((n, p) => n + (p.actual || 0), 0);
  const remaining = { planned: Math.max(0, entry.planned - planned), actual: Math.max(0, (entry.actual || 0) - actual) };
  if (!parts.length || remaining.planned > 1e-8 || remaining.actual > 1e-8) {
    const unallocated = parts.find(p => p.id === '__unallocated');
    if (unallocated) { unallocated.planned += remaining.planned; unallocated.actual += remaining.actual; }
    else parts.push({ id: '__unallocated', name: '미분류 · 전체 시간', ...remaining });
  }
  return parts;
}
function withPartTotals(entry) {
  return { ...entry, planned: entry.planned ?? (entry.parts || []).reduce((n, p) => n + p.planned, 0), actual: entry.actual ?? (entry.parts || []).reduce((n, p) => n + (p.actual || 0), 0) };
}
function entryTimeError(entry) {
  if ((entry.parts || []).reduce((n, p) => n + p.planned, 0) > entry.planned + 1e-8) return '세부항목 목표 합계가 전체 목표 시간보다 큽니다. 전체 시간이나 항목 시간을 조정해 주세요.';
  if ((entry.parts || []).reduce((n, p) => n + p.actual, 0) > entry.actual + 1e-8) return '세부항목 실제 합계가 전체 실제 시간보다 큽니다. 전체 시간이나 항목 시간을 조정해 주세요.';
  return '';
}

function categoryTimeReport(category, entries, period = 'week') {
  const own = entries.filter(e => e.categoryId === category.id);
  const items = new Map((category.subitems || []).filter(p => !p.archived).map(p => [p.id, { id: p.id, name: p.name, weeklyGoal: p.weeklyGoal || 0, planned: 0, actual: 0 }]));
  for (const entry of own) for (const part of sessionParts(entry)) {
    let row = items.get(part.id);
    if (!row) {
      const definition = (category.subitems || []).find(p => p.id === part.id);
      row = { id: part.id, name: definition?.name || part.name, weeklyGoal: definition?.archived ? 0 : definition?.weeklyGoal || 0, planned: 0, actual: 0 };
      items.set(part.id, row);
    }
    if (entry.status !== 'skipped') row.planned += part.planned;
    row.actual += part.actual || 0;
  }
  const rows = [...items.values()].map(p => ({ ...p, target: period === 'week' && p.weeklyGoal > 0 ? p.weeklyGoal : p.planned }));
  const planned = own.filter(e => e.status !== 'skipped').reduce((n, e) => n + e.planned, 0);
  const actual = own.reduce((n, e) => n + e.actual, 0);
  const target = period === 'week' && category.weeklyGoal > 0 ? category.weeklyGoal : rows.reduce((n, p) => n + p.target, 0);
  return { categoryId: category.id, planned, actual, target, items: rows, completed: own.filter(e => e.status === 'done').length, count: own.filter(e => e.status !== 'skipped').length };
}
function completedEntry(entry) {
  const actual = entry.actual || entry.planned;
  const hasActual = (entry.parts || []).some(p => p.actual > 0);
  return { ...entry, status: 'done', actual, ...(entry.parts?.length ? { parts: entry.parts.map(p => ({ ...p, actual: hasActual ? p.actual : p.planned })) } : {}) };
}
function clearedCompletion(entry) {
  return { ...entry, status: 'planned', actual: 0, ...(entry.parts?.length ? { parts: entry.parts.map(p => ({ ...p, actual: 0 })) } : {}) };
}

function journalDateValid(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T12:00:00');
  return !Number.isNaN(+d) && `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` === value;
}
function validJournalSnapshot(journal) {
  const text = v => v === undefined || typeof v === 'string' && v.length <= 1000000;
  const time = v => !v || typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  return !!journal && journal.key === window.SwimPortfolio.journalKey && Number.isFinite(journal.revision) && journal.revision >= 0 && Number.isInteger(journal.next) && journal.next > 0 && Array.isArray(journal.entries) && journal.entries.length <= 10000 && new Set(journal.entries.map(e => e?.no)).size === journal.entries.length && journal.entries.every(e => e && Number.isInteger(e.no) && e.no > 0 && e.no < journal.next && (e.date === '' || journalDateValid(e.date)) && ['place','notes','training','start','end'].every(k => text(e[k])) && time(e.start) && time(e.end));
}
function lessonDuration(entry) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.start || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.end || '')) return 0;
  const minutes = t => Number(t.slice(0,2))*60 + Number(t.slice(3));
  const n = minutes(entry.end) - minutes(entry.start);
  return n < 0 ? n + 1440 : n;
}
function journalComparable(entry) {
  return Object.fromEntries(['date','place','start','end','notes','training'].map(k => [k, String(entry?.[k] || '')]));
}
function prepareJournalPatch(journal, payload) {
  const entry = journal.entries.find(e => e.no === Number(payload.no));
  if (!entry) return { ok: false, message: '이 강습 기록이 삭제되었어요. 최신 기록을 확인해 주세요.' };
  if (JSON.stringify(journalComparable(entry)) !== JSON.stringify(journalComparable(payload.base))) return { ok: false, message: '이 강습 기록이 다른 화면에서 변경되었어요. 최신 기록 불러오기를 누른 뒤 다시 수정해 주세요.' };
  const changes = payload.changes;
  if (!changes || !journalDateValid(changes.date) || !['start','end'].every(k => /^([01]\d|2[0-3]):[0-5]\d$/.test(changes[k] || '')) || !['place','notes','training'].every(k => typeof changes[k] === 'string' && changes[k].length <= 1000000)) return { ok: false, message: '날짜, 시작·종료 시간과 내용을 확인해 주세요.' };
  return { ok: true, entry: { ...entry, ...journalComparable(changes), placeMode: changes.place === '해솔 수영센터' ? 'default' : 'other', ...(changes.place !== '해솔 수영센터' ? { otherPlace: changes.place } : {}) } };
}
function syncLessonsIntoMove(input, incoming) {
  if (!validJournalSnapshot(incoming)) throw new Error('강습일지 형식을 확인해 주세요.');
  if (input.journalSnapshot && input.journalSnapshot.revision > incoming.revision) return { state: input, changed: false };
  const journal = structuredClone(incoming); delete journal._hubStorageError;
  const result = structuredClone(input);
  result.journalSnapshot = journal;
  let c = result.categories.find(c => c.name === '수영 레슨') || result.categories.find(c => Object.values(result.entries).some(e => e.categoryId === c.id && e.journalLink?.key === journal.key));
  if (!c && journal.entries.some(e => journalDateValid(e.date))) {
    let id = 'swim-lesson', suffix = 1; while(result.categories.some(c => c.id === id)) id = 'swim-lesson-' + suffix++;
    c = { id, name: '수영 레슨', color: '#479fa8', weeklyGoal: 0, subitems: [] }; result.categories.push(c);
  }
  if (c) c.name = '수영 레슨';
  const numbers = new Set(journal.entries.map(e => e.no));
  for (const [id, entry] of Object.entries(result.entries)) if (entry.journalLink?.key === journal.key && !numbers.has(entry.journalLink.no)) delete result.entries[id];
  if (c) for (const lesson of journal.entries) {
    if (!journalDateValid(lesson.date)) continue;
    const id = `journal:${journal.key}:${lesson.no}`, minutes = lessonDuration(lesson);
    result.entries[id] = { ...result.entries[id], id, categoryId: c.id, title: '수영 레슨', date: lesson.date, time: lesson.start || '', planned: minutes, actual: minutes, status: minutes > 0 ? 'done' : 'planned', note: (lesson.place || '').slice(0,2000), parts: [], journalLink: { key: journal.key, no: lesson.no } };
  }
  return { state: result, changed: JSON.stringify(result) !== JSON.stringify(input) };
}


const $ = selector => document.querySelector(selector);
const today = dateKey();
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const shortDate = key => `${parseDate(key).getMonth() + 1}.${String(parseDate(key).getDate()).padStart(2, '0')}`;
const longDate = key => `${parseDate(key).getMonth() + 1}월 ${parseDate(key).getDate()}일`;
const timeText = min => min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}` : `${min}분`;
const timeHTML = min => min >= 60 ? `${Math.floor(min / 60)}<span class="time-unit">시간</span>${min % 60 ? `${min % 60}<span class="time-unit">분</span>` : ''}` : `${min}<span class="time-unit">분</span>`;

const repository=window.SwimPortfolio;
let snapshot=repository.read();
let state=syncLessonsIntoMove(snapshot.planner,snapshot.journal).state;
function readLatest(){
 snapshot=repository.read();
 state=syncLessonsIntoMove(snapshot.planner,snapshot.journal).state;
 if(filter && !state.categories.some(c=>c.id===filter))filter=null;
}
function refreshView(){
 readLatest();render();
 const status=$('#saveState');
 status.textContent=repository.persistent?'이 브라우저에 저장됨':'이 탭에서만 유지됨';
}
let selected = today;
let month = monthRange(today)[0];
let filter = null;
let summaryPeriod = 'week';
let expanded = null;
let editing = null;
let editingRoutine = null;
let editingCategory = null;
let inlineCategory = false;
let confirmation = null;
let undoSnapshot = null;
let toastTimer;
function category(id) { return state.categories.find(c => c.id === id) || { id: '', name: '미지정', color: '#8995a7' }; }
function notify(message, undo = false) {
  clearTimeout(toastTimer);
  $('#toast').innerHTML = `<span>${esc(message)}</span>${undo ? '<button data-action="undo">되돌리기</button>' : ''}`;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; undoSnapshot = null; }, undo ? 14000 : 4500);
}

function persist(message, undo=false){
 const planner={...state, entries:Object.fromEntries(Object.entries(state.entries).filter(([,entry])=>!entry.journalLink))};
 delete planner.journalSnapshot;
 try {repository.savePlanner(snapshot.generation,snapshot.planner,planner);refreshView();if(message)notify(message,undo);}
 catch(error){refreshView();notify(error.message);}
}
function mutateDelete(fn, message) {
  undoSnapshot = structuredClone(state);
  fn();
  if (filter && !state.categories.some(c => c.id === filter)) filter = null;
  persist(message, true);
}
function openDialog(dialog) { if (!dialog.open) dialog.showModal(); }
function closeDialogs() { document.querySelectorAll('dialog[open]').forEach(d => d.close()); }
function ask(title, body, action, button = '확인') {
  $('#confirmTitle').textContent = title;
  $('#confirmBody').innerHTML = body;
  $('#confirmAccept').textContent = button;
  confirmation = action;
  openDialog($('#confirmDialog'));
}
function categoryOptions(selectedId = '') {
  return state.categories.map(c => `<option value="${esc(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}
function allVisible(date) { return sessionsOn(state, date).filter(e => !filter || e.categoryId === filter); }

function render() {

  const monthDate = parseDate(month);
  const monthN = monthDate.getMonth() + 1;
  $('#calendarHeading').textContent = `${monthDate.getFullYear()}년 ${monthN}월`;
  $('#summaryTabs button:last-child').textContent = `${monthN}월`;
  const [first, last] = monthRange(month);
  const ms = summarize(sessionsBetween(state, first, last));
  const metrics = [
    ['calendar', '계획한 운동', `${ms.total}<small>회</small>`, `${monthN}월 · ${timeText(ms.planned)} 계획`],
    ['clock', '실제 운동 시간', timeHTML(ms.actual), `${monthN}월 누적 운동 시간`],
    ['check-circle', '완료한 운동', `${ms.completed}<small>/ ${ms.total}회</small>`, '나와의 약속을 하나씩'],
    ['flame', '움직인 날', `${ms.activeDays}<small>일</small>`, `${monthN}월에 쌓은 꾸준함`],
  ];
  $('#overview').innerHTML = metrics.map(([i, label, value, caption]) => `<article class="metric-card"><div class="metric-icon">${icon(i)}</div><div><p class="metric-label">${label}</p><div class="metric-value">${value}</div><p class="metric-caption">${caption}</p></div></article>`).join('');
  renderFilters();
  renderCalendar();
  renderSummary();
  renderDiary();
}

function renderFilters() {
  $('#calendarFilters').innerHTML = `<button class="filter-chip ${!filter ? 'active' : ''}" data-action="filter" aria-pressed="${!filter}">전체</button>` + state.categories.map(c => `<button class="filter-chip ${filter === c.id ? 'active' : ''}" data-action="filter" data-category="${esc(c.id)}" style="--color:${c.color}" aria-pressed="${filter === c.id}"><span class="dot"></span>${esc(c.name)}</button>`).join('') + `<button class="filter-chip filter-manage" data-action="categories" aria-label="운동 라벨 관리" title="운동 라벨 관리">${icon('plus')}</button>`;
}
function renderCalendar() {
  const [first, last] = monthRange(month);
  const start = weekStart(first);
  const end = addDays(weekStart(last), 6);
  $('#calendarGrid').innerHTML = dateRange(start, end).map(day => {
    const entries = allVisible(day);
    const outside = day.slice(0, 7) !== month.slice(0, 7);
    const labelText = entries.map(e => `${category(e.categoryId).name} ${e.title} ${e.status === 'done' ? '완료' : e.status === 'skipped' ? '쉬어가기' : '계획'} ${e.actual || e.planned}분`).join(', ');
    return `<div class="calendar-day ${outside ? 'outside' : ''} ${selected === day ? 'selected' : ''}" role="button" tabindex="0" data-action="selectDay" data-date="${day}" aria-label="${longDate(day)} ${WEEKDAYS[weekday(day)]}요일${day === today ? ' 오늘' : ''}${labelText ? `, ${esc(labelText)}` : ', 운동 없음'}" aria-pressed="${selected === day}"><div class="day-top"><span class="day-number ${day === today ? 'today' : ''}">${parseDate(day).getDate()}</span>${day === today ? '<span class="today-text">TODAY</span>' : ''}</div>${entries.map(e => {
      const c = category(e.categoryId);
      return `<div class="calendar-label ${e.status}" style="--color:${c.color}" title="${esc(e.title)} · 계획 ${e.planned}분 / 실제 ${e.actual}분"><span class="mini-status">${e.status === 'done' ? '✓' : ''}</span><span class="label-name">${esc(c.name)}</span><span class="label-minutes">${e.status === 'done' || e.actual > 0 ? e.actual : e.planned}′</span>${e.routineId ? icon('repeat') : ''}</div>`;
    }).join('')}<button class="calendar-add" data-action="add" data-date="${day}" aria-label="${longDate(day)} 운동 추가">${icon('plus')}</button></div>`;
  }).join('');
}
function renderSummary() {
  const [start, end] = summaryPeriod === 'week' ? [weekStart(selected), addDays(weekStart(selected), 6)] : monthRange(month);
  const entries = sessionsBetween(state, start, end);
  const total = summarize(entries);
  const progress = total.planned ? Math.round(total.actual / total.planned * 100) : 0;
  $('#summaryTabs button:first-child').classList.toggle('active', summaryPeriod === 'week');
  $('#summaryTabs button:first-child').setAttribute('aria-pressed', String(summaryPeriod === 'week'));
  $('#summaryTabs button:last-child').classList.toggle('active', summaryPeriod === 'month');
  $('#summaryTabs button:last-child').setAttribute('aria-pressed', String(summaryPeriod === 'month'));
  $('#summaryContent').innerHTML = `<p class="summary-period">${shortDate(start)} – ${shortDate(end)}${state.demo ? ' · 예시 기록' : ''}</p><div class="summary-ring" style="--progress:${Math.min(progress, 100)}%" role="img" aria-label="계획 시간 대비 실제 운동 시간 ${progress}%"><div class="summary-ring-inner"><strong>${progress}<small>%</small></strong><span class="ring-caption">계획 시간 대비</span></div></div><div class="summary-totals"><b>${timeText(total.actual)}</b><p>계획 ${timeText(total.planned)} · ${total.completed}회 완료</p></div><div class="report-labels"><p class="report-section-title">운동별 기록<span>실제 / 계획</span></p>${state.categories.length ? state.categories.map(c => {
    const own = entries.filter(e => e.categoryId === c.id);
    const s = summarize(own);
    const p = s.planned ? Math.min(100, Math.round(s.actual / s.planned * 100)) : 0;
    const details = new Map();
    own.forEach(e => {
      const v = details.get(e.title) || { actual: 0, count: 0 };
      v.actual += e.actual;
      if (e.status === 'done') v.count++;
      details.set(e.title, v);
    });
    return `<div class="report-row" style="--color:${c.color}"><button class="report-row-head report-toggle" data-action="expandReport" data-category="${esc(c.id)}" aria-expanded="${expanded === c.id}" style="width:100%;padding:0;text-align:left"><span class="report-row-name"><span class="color-dot"></span>${esc(c.name)}</span><b>${timeText(s.actual)}</b></button><div class="report-bar"><span style="width:${p}%"></span></div><div class="report-row-foot"><span>${s.completed}회 완료 · 계획 ${s.total}회</span><span>${s.actual} / ${s.planned}분</span></div>${expanded === c.id ? `<div class="report-details">${details.size ? [...details.entries()].map(([title, d]) => `<div class="report-detail"><span>${esc(title)}</span><span>${d.count}회 · ${d.actual}분</span></div>`).join('') : '이 기간에는 아직 계획이 없어요.'}</div>` : ''}</div>`;
  }).join('') : '<p class="summary-empty">운동 라벨을 추가해 보세요.</p>'}</div>`;
}
function renderDiary() {
  const currentForm = $('#diaryQuickForm');
  const draft = currentForm?.dataset.date === selected ? new FormData(currentForm) : null;
  const entries = allVisible(selected);
  const total = summarize(entries);
  const d = parseDate(selected);
  const defaultCategory = draft?.get('categoryId') || filter || state.categories[0]?.id;
  const selectedCategory = state.categories.some(c => c.id === defaultCategory) ? defaultCategory : state.categories[0]?.id;
  $('#diaryCount').textContent = `${total.completed} / ${total.total}개 완료`;
  $('#diaryDate').value = selected;
  $('#diaryWeekStrip').innerHTML = dateRange(weekStart(selected), addDays(weekStart(selected), 6)).map(day => `<button class="diary-date-tab ${day === selected ? 'active' : ''}" data-action="selectDay" data-date="${day}" aria-pressed="${day === selected}" aria-label="${longDate(day)} ${WEEKDAYS[weekday(day)]}요일 선택"><span>${WEEKDAYS[weekday(day)]}</span><b>${parseDate(day).getDate()}</b>${day === today ? '<i>오늘</i>' : ''}</button>`).join('');
  $('#diaryBody').innerHTML = `<div class="diary-page"><aside class="diary-date-stamp"><p>${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}</p><strong>${String(d.getDate()).padStart(2, '0')}</strong><h3>${WEEKDAYS[weekday(selected)]}요일${selected === today ? '<span class="pill">오늘</span>' : ''}</h3><div class="diary-day-totals"><span>계획 <b>${timeText(total.planned)}</b></span><span>실제 <b>${timeText(total.actual)}</b></span></div><p class="diary-stamp-caption">하나씩 채워가는<br>오늘의 움직임.</p></aside><div class="diary-writing"><div class="diary-list-heading"><h3>${longDate(selected)}의 운동 할 일</h3><button class="btn quiet" data-action="add" data-date="${selected}">${icon('settings')}상세 추가</button></div>${dayLabelTotalsHTML(entries)}<ul class="diary-task-list" id="diaryTaskList">${entries.length ? entries.map(e => {
    const c = category(e.categoryId);
    return `<li class="diary-task ${e.status}" style="--color:${c.color}"><button class="diary-check" data-action="toggleDone" data-id="${esc(e.id)}" data-date="${selected}" aria-label="${esc(e.title)} ${e.status === 'done' ? '완료 취소' : '완료 기록'}" aria-pressed="${e.status === 'done'}">${e.status === 'done' ? icon('check') : ''}</button><div class="diary-task-content"><div class="diary-task-meta"><span class="diary-category"><span class="color-dot"></span>${esc(c.name)}</span>${e.time ? `<span class="diary-task-time">${icon('clock')}${e.time}</span>` : ''}${e.routineId ? `<span class="diary-repeat">${icon('repeat')}반복</span>` : ''}${e.status === 'skipped' ? '<span class="diary-skipped">쉬어가기</span>' : ''}</div><button class="diary-task-title" data-action="editSession" data-id="${esc(e.id)}" data-date="${selected}">${esc(e.title)}</button>${e.note ? `<p class="diary-task-note">${esc(e.note)}</p>` : ''}${entryPartsHTML(e)}</div><div class="diary-task-duration"><span>계획 <b>${e.planned ? `${e.planned}분` : '미정'}</b></span><span>실제 <b>${e.actual}분</b></span></div><div class="diary-task-actions"><button class="icon-btn" data-action="editSession" data-id="${esc(e.id)}" data-date="${selected}" aria-label="${esc(e.title)} 수정">${icon('edit')}</button>${!e.journalLink ? `<button class="icon-btn danger" data-action="deleteWorkout" data-id="${esc(e.id)}" data-date="${selected}" aria-label="${esc(e.title)} 삭제">${icon('trash')}</button>` : ''}</div></li>`;
  }).join('') : `<li class="diary-empty">${icon('journal')}<p>${filter ? '선택한 운동의 할 일이 없어요.' : '아직 적어둔 운동이 없어요.'}</p><span>아래에 오늘 할 운동을 적어보세요.</span></li>`}</ul><form id="diaryQuickForm" class="diary-quick-form" data-date="${selected}"><label class="diary-quick-category">운동 라벨<select name="categoryId" aria-label="추가할 운동 라벨" ${!state.categories.length ? 'disabled' : ''}>${categoryOptions(selectedCategory)}</select></label><label class="diary-quick-subitem">세부항목<select name="subitemId" aria-label="추가할 운동 세부항목, 선택" ${!state.categories.length ? 'disabled' : ''}>${subitemOptions(selectedCategory, draft?.get('subitemId') || '')}</select></label><label class="diary-quick-time">시작시간<input type="time" name="time" aria-label="운동 시작시간" value="${esc(draft?.get('time') || '')}" ${!state.categories.length ? 'disabled' : ''}></label><label class="diary-quick-planned">계획 <span>분 · 선택</span><input name="planned" type="number" min="0" max="1440" step="1" inputmode="numeric" placeholder="미정" aria-label="계획 시간, 분, 선택" value="${esc(draft?.get('planned') || '')}" ${!state.categories.length ? 'disabled' : ''}></label><label class="diary-quick-actual">실제 <span>분 · 선택</span><input name="actual" type="number" min="0" max="1440" step="1" inputmode="numeric" placeholder="0" aria-label="전체 실제 운동 시간 분" value="${esc(draft?.get('actual') || '')}" ${!state.categories.length ? 'disabled' : ''}></label><button class="btn primary" type="submit" ${!state.categories.length ? 'disabled' : ''}>${icon('plus')}추가</button></form><p class="diary-help">${state.categories.length ? '세부항목을 선택하지 않으면 라벨 이름으로 기록됩니다. 전체 시간을 적고, 목록을 눌러 세부 운동을 나눠 적어보세요.' : '<button data-action="categories">운동 라벨을 먼저 만들어 주세요.</button>'}</p></div></div>`;
}
document.addEventListener('submit', event => {
  if (event.target.id !== 'diaryQuickForm') return;
  event.preventDefault();
  const form=event.target,data=new FormData(form),categoryId=String(data.get('categoryId')||''),c=state.categories.find(c=>c.id===categoryId);
  if(!c)return;
  const chosenItem=activeItems(categoryId).find(p=>p.id===String(data.get('subitemId')||''));
  const planned=data.get('planned')==='' && chosenItem ? chosenItem.planned : Number(data.get('planned')||0),actual=Number(data.get('actual')||0),time=String(data.get('time')||'');
  if(!Number.isInteger(planned)||planned<0||planned>1440||!Number.isInteger(actual)||actual<0||actual>1440||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return;
  saveEntry(state,{id:uid(),date:selected,categoryId,title:(chosenItem?.name||c.name).slice(0,100),planned,actual,time,status:actual>0?'done':'planned',note:'',parts:chosenItem?[{id:chosenItem.id,name:chosenItem.name,planned,actual}]:[]});
  if(filter&&filter!==categoryId)filter=null;
  form.elements.time.value='';form.elements.actual.value='';
  persist('운동 기록을 추가했어요.');
});

document.addEventListener('change', event => {
  if (event.target.id !== 'diaryDate') return;
  const day = event.target.value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(day) && dateKey(parseDate(day)) === day) selectDay(day);
});
function selectDay(day) {
  selected = day;
  if (day.slice(0, 7) !== month.slice(0, 7)) month = monthRange(day)[0];
  render();
}
function changeMonth(n) {
  const d = parseDate(month);
  month = dateKey(new Date(d.getFullYear(), d.getMonth() + n, 1));
  selected = month;
  render();
}
function getSession(id, day) { return sessionsOn(state, day).find(e => e.id === id); }

function openSession(day = selected, entry = null, routine = null) {
  if (!state.categories.length) {
    openCategory(null, true);
    notify('먼저 운동 라벨을 하나 만들어 주세요.');
    return;
  }
  editing = entry;
  editingRoutine = routine;
  const f = $('#sessionForm');
  f.reset();
  $('#sessionError').hidden = true;
  $('#editorTitle').textContent = routine ? '반복 루틴 수정' : entry ? '운동 기록 수정' : '운동 추가';
  $('#editorEyebrow').textContent = routine ? 'BUILD YOUR ROUTINE' : 'PLAN YOUR MOVE';
  $('#sessionCategory').innerHTML = categoryOptions(routine?.categoryId || entry?.categoryId || filter || state.categories[0].id);
  f.elements.title.value = routine?.title || entry?.title || '';
  f.elements.date.value = routine?.start || entry?.date || day;
  f.elements.date.readOnly = !!entry?.routineId && !routine;
  f.elements.time.value = routine?.time || entry?.time || '';
  f.elements.planned.value = routine?.planned ?? entry?.planned ?? 0;
  f.elements.actual.value = entry?.actual ?? 0;
  f.elements.status.value = entry?.status || 'planned';
  f.elements.note.value = routine?.note || entry?.note || '';
  f.elements.end.value = routine?.end || '';
  f.elements.repeat.checked = !!routine;
  f.elements.repeat.disabled = !!routine;
  $('#repeatBlock').hidden = !!entry;
  $('#occurrenceNotice').hidden = !entry?.routineId;
  $('#actualField').hidden = !!routine;
  f.elements.actual.disabled = !!routine;
  $('#statusField').hidden = !!routine;
  f.elements.status.disabled = !!routine;
  $('#repeatOptions').hidden = !routine;
  $('#weekdayPicks').innerHTML = WEEKDAYS.map((name, i) => `<label class="weekday-pick"><input type="checkbox" name="weekday" value="${i}" ${(routine?.weekdays || [weekday(day)]).includes(i) ? 'checked' : ''}><span>${name}</span></label>`).join('');
  $('#deleteSessionBtn').hidden = !entry && !routine;
  openDialog($('#editorDialog'));
}
function syncRepeat() {
  const repeating = $('#sessionForm').elements.repeat.checked;
  $('#repeatOptions').hidden = !repeating;
  $('#actualField').hidden = repeating;
  $('#statusField').hidden = repeating;
  $('#sessionForm').elements.actual.disabled = repeating;
  $('#sessionForm').elements.status.disabled = repeating;
}
function formError(message) { $('#sessionError').textContent = message; $('#sessionError').hidden = false; }
$('#sessionForm').addEventListener('submit', event => {
  event.preventDefault();
  const f = event.currentTarget;
  const d = new FormData(f);
  const isRepeat = !!editingRoutine || f.elements.repeat.checked && !editing;
  syncPartTotals();
  const planned = Number(d.get('planned') || 0);
  const actual = isRepeat ? 0 : Number(d.get('actual') || 0);
  const date = String(d.get('date'));
  const end = String(d.get('end') || '');
  const title = recordTitleFromParts(String(d.get('categoryId')), partDraft, editing?.title || editingRoutine?.title || '');
  const weekdays = d.getAll('weekday').map(Number);
  if (!title) return formError('운동 라벨을 선택해 주세요.');
  if (!date || dateKey(parseDate(date)) !== date) return formError('날짜를 확인해 주세요.');
  if (!Number.isFinite(planned) || !Number.isFinite(actual) || partDraft.some(p => !Number.isFinite(p.planned) || !Number.isFinite(p.actual) || p.planned < 0 || p.actual < 0 || p.planned > 1440 || p.actual > 1440) || planned < 0 || planned > 1440 || actual < 0 || actual > 1440) return formError('운동 시간은 0~1,440분으로 입력해 주세요.');
  const allocationError = entryTimeError({planned,actual,parts:partDraft});
  if (allocationError) return formError(allocationError);
  if (isRepeat && !weekdays.length) return formError('반복할 요일을 하나 이상 선택해 주세요.');
  if (isRepeat && end && end < date) return formError('종료일은 시작일보다 빠를 수 없어요.');
  const base = { categoryId: String(d.get('categoryId')), title, time: String(d.get('time') || ''), planned, note: String(d.get('note') || '').trim(), parts: partDraft.map(p => ({ ...p, name: itemName(p, String(d.get('categoryId'))), actual: isRepeat ? 0 : p.actual })) };
  if (!state.categories.some(c => c.id === base.categoryId)) return formError('운동 라벨을 다시 선택해 주세요.');
  if (isRepeat) {
    const r = { ...base, id: editingRoutine?.id || uid(), start: date, end, weekdays };
    if (editingRoutine) state.routines = state.routines.map(old => old.id === r.id ? r : old);
    else state.routines.push(r);
  } else {
    saveEntry(state, { ...base, id: editing?.id || uid(), date, actual, status: String(d.get('status')), ...(editing?.routineId ? { routineId: editing.routineId } : {}) });
  }
  selected = date;
  month = monthRange(date)[0];
  $('#editorDialog').close();
  if ($('#managerDialog').open) $('#managerDialog').close();
  persist(isRepeat ? '반복 루틴을 저장했어요.' : '운동 기록을 저장했어요.');
});
$('#sessionForm').elements.repeat.addEventListener('change', () => syncRepeat());
$('#deleteSessionBtn').addEventListener('click', () => {
  if (editingRoutine) deleteRoutine(editingRoutine.id);
  else if (editing) deleteWorkout(editing);
});
function deleteWorkout(entry) {
  if(entry.journalLink){openLessonDialog(entry);return;}
  ask('운동 일정을 삭제할까요?', `<p><b>${esc(entry.title)}</b> · ${longDate(entry.date)}</p>${entry.routineId ? `<label class="confirm-radio"><input type="radio" name="deleteScope" value="one" checked><span>이 날짜만 삭제<small>다른 날짜의 반복 일정은 유지됩니다.</small></span></label><label class="confirm-radio"><input type="radio" name="deleteScope" value="all"><span>반복 전체 삭제<small>이 루틴의 모든 날짜와 완료 기록을 함께 삭제합니다.</small></span></label>` : '<p>계획과 실제 운동 기록을 삭제합니다.</p>'}`, () => {
    const all = $('#confirmBody input[name="deleteScope"]:checked')?.value === 'all';
    closeDialogs();
    mutateDelete(() => removeEntry(state, entry, all), '운동 일정을 삭제했어요.');
  }, '삭제하기');
}
function deleteRoutine(id) {
  const r = state.routines.find(r => r.id === id);
  if (!r) return;
  ask('반복 루틴을 삭제할까요?', `<p><b>${esc(r.title)}</b></p><p>이 루틴의 모든 날짜와 완료 기록을 함께 삭제합니다. 하루만 지우려면 그 날짜의 운동에서 삭제해 주세요.</p>`, () => {
    closeDialogs();
    mutateDelete(() => removeRoutine(state, id), '반복 루틴을 삭제했어요.');
  }, '루틴 삭제');
}
function renderRoutines() {
  $('#managerTitle').textContent = '반복 루틴 관리';
  $('#managerEyebrow').textContent = 'BUILD YOUR ROUTINE';
  $('#managerBody').innerHTML = `<p class="manager-intro">운동할 요일을 정해두면 달력에 자동으로 채워집니다.<br>개별 날짜에서 수정한 기록은 루틴을 바꿔도 유지돼요.</p><div class="manager-list">${state.routines.length ? state.routines.map(r => {
    const c = category(r.categoryId);
    return `<div class="manager-item" style="--color:${c.color}"><div class="category-swatch">${icon('repeat')}</div><div class="manager-item-main"><span class="category-label">${esc(c.name)}</span><div><strong>${esc(r.title)}</strong></div><p>매주 ${r.weekdays.slice().sort().map(d => WEEKDAYS[d]).join('·')} · ${r.time || '시간 미정'} · ${r.planned}분<br>${r.start}부터${r.end ? ` ${r.end}까지` : ' 계속 반복'}</p></div><div class="manager-item-actions"><button class="icon-btn" data-action="editRoutine" data-id="${esc(r.id)}" aria-label="${esc(r.title)} 반복 루틴 수정">${icon('edit')}</button><button class="icon-btn danger" data-action="deleteRoutine" data-id="${esc(r.id)}" aria-label="${esc(r.title)} 반복 루틴 삭제">${icon('trash')}</button></div></div>`;
  }).join('') : `<div class="manager-empty">${icon('repeat')}아직 반복 루틴이 없어요.<br>나에게 맞는 운동 리듬을 만들어 보세요.</div>`}</div><button class="manager-add" data-action="newRoutine">${icon('plus')}반복 루틴 추가</button>`;
}
function openRoutines() { renderRoutines(); openDialog($('#managerDialog')); }
function renderCategories() {
  $('#managerTitle').textContent = '운동 라벨 관리';
  $('#managerEyebrow').textContent = 'COLOR YOUR MOVES';
  $('#managerBody').innerHTML = `<p class="manager-intro">나만의 운동 종류와 색상을 만들어 보세요.<br>같은 라벨의 운동도 시작시간별로 따로 등록할 수 있어요.</p><div class="manager-list">${state.categories.length ? state.categories.map(c => `<div class="manager-item" style="--color:${c.color}"><div class="category-swatch">${icon('tag')}</div><div class="manager-item-main"><strong>${esc(c.name)}</strong><p>${state.routines.filter(r => r.categoryId === c.id).length}개의 반복 루틴</p></div><div class="manager-item-actions"><button class="icon-btn" data-action="editCategory" data-category="${esc(c.id)}" aria-label="${esc(c.name)} 라벨 수정">${icon('edit')}</button><button class="icon-btn danger" data-action="deleteCategory" data-category="${esc(c.id)}" aria-label="${esc(c.name)} 라벨 삭제">${icon('trash')}</button></div></div>`).join('') : '<div class="manager-empty">아직 라벨이 없어요. 첫 운동 라벨을 만들어 보세요.</div>'}</div><button class="manager-add" data-action="newCategory">${icon('plus')}운동 라벨 추가</button>`;
}
function openCategories() { renderCategories(); openDialog($('#managerDialog')); }
function openCategory(id = null, inline = false) {
  editingCategory = id ? state.categories.find(c => c.id === id) : null;
  inlineCategory = inline;
  const f = $('#categoryForm');
  f.reset();
  $('#categoryError').hidden = true;
  $('#categoryTitle').textContent = editingCategory ? '운동 라벨 수정' : '운동 라벨 추가';
  f.elements.name.value = editingCategory?.name || '';
  f.elements.color.value = editingCategory?.color || PALETTE[state.categories.length % PALETTE.length];
  renderColors();
  openDialog($('#categoryDialog'));
}
function renderColors() {
  const f = $('#categoryForm');
  const color = f.elements.color.value;
  $('#colorPicks').innerHTML = PALETTE.map(c => `<button type="button" class="color-pick ${color === c ? 'selected' : ''}" style="--color:${c}" data-action="pickColor" data-color="${c}" aria-label="${c} 색상" aria-pressed="${color === c}">${color === c ? icon('check') : ''}</button>`).join('');
  $('#labelPreview').innerHTML = `<span class="preview-chip" style="--color:${color}"><span class="color-dot"></span>${esc(f.elements.name.value.trim() || '나의 운동')}</span>`;
}
$('#categoryForm').addEventListener('input', renderColors);
$('#categoryForm').addEventListener('submit', event => {
  event.preventDefault();
  const f = event.currentTarget;
  const name = f.elements.name.value.trim();
  if (!name || state.categories.some(c => c.name === name && c.id !== editingCategory?.id)) {
    $('#categoryError').textContent = name ? '이미 있는 라벨 이름이에요. 다른 이름을 적어주세요.' : '라벨 이름을 입력해 주세요.';
    $('#categoryError').hidden = false;
    return;
  }
  const itemError = validateCategoryDraft(f);
  if (itemError) { $('#categoryError').textContent = itemError; $('#categoryError').hidden = false; return; }
  const c = { ...editingCategory, id: editingCategory?.id || uid(), name, color: f.elements.color.value, weeklyGoal: Number(f.elements.weeklyGoal.value || 0), subitems: categoryItemDraft.map(p => ({ ...p, name: p.name.trim() })) };
  if (editingCategory) state.categories = state.categories.map(old => old.id === c.id ? c : old);
  else state.categories.push(c);
  $('#categoryDialog').close();
  if ($('#editorDialog').open) { $('#sessionCategory').innerHTML = categoryOptions(c.id); changeEditorCategory(); }
  else if (inlineCategory) { openSession(selected); $('#sessionCategory').value = c.id; changeEditorCategory(); }
  if ($('#managerDialog').open) renderCategories();
  persist('운동 라벨을 저장했어요.');
});
function deleteLabel(id) {
  const c = category(id);
  if(Object.values(state.entries).some(e=>e.categoryId===id && e.journalLink)){notify('연결된 강습은 강습일지에서 관리해 주세요.');return;}
  const count = Object.values(state.entries).filter(e => e.categoryId === id).length;
  const routines = state.routines.filter(r => r.categoryId === id).length;
  ask('운동 라벨을 삭제할까요?', `<p><b>${esc(c.name)}</b> 라벨의 개별 일정 ${count}개, 반복 루틴 ${routines}개와 연결된 완료 기록을 함께 삭제합니다.</p><p>기록을 남기려면 라벨의 이름이나 색상만 수정해 주세요.</p>`, () => {
    $('#managerDialog').close();
    mutateDelete(() => removeCategory(state, id), '운동 라벨을 삭제했어요.');
  }, '라벨 삭제');
}
document.addEventListener('click', event => {
  const close = event.target.closest('.close-dialog');
  if (close) return close.closest('dialog').close();
  const element = event.target.closest('[data-action]');
  if (!element) return;
  const action = element.dataset.action;
  const day = element.dataset.date;
  const id = element.dataset.id;
  const cid = element.dataset.category;
  switch (action) {
    case 'calendar': $('#calendarSection').scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'journal': $('#journalSection').scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'today': selected = today; month = monthRange(today)[0]; render(); break;
    case 'prevMonth': changeMonth(-1); break;
    case 'nextMonth': changeMonth(1); break;
    case 'prevDay': selectDay(addDays(selected, -1)); break;
    case 'nextDay': selectDay(addDays(selected, 1)); break;
    case 'selectDay': selectDay(day); if (element.classList.contains('calendar-day')) $('#journalSection').scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
    case 'filter': filter = cid || null; render(); break;
    case 'add': if (day) selectDay(day); openSession(day || selected); break;
    case 'editSession': { const entry = getSession(id, day); if (entry) openSession(day, entry); break; }
    case 'deleteWorkout': { const entry = getSession(id, day); if (entry) deleteWorkout(entry); break; }
    case 'toggleDone': {
      const entry = getSession(id, day);
      if (!entry) break;
      if(entry.journalLink){openLessonDialog(entry);break;}
      if (entry.status === 'done') ask('완료 기록을 취소할까요?', `<p><b>${esc(entry.title)}</b>의 완료 상태를 취소하고 실제 시간을 0분으로 되돌립니다.</p>`, () => {
        saveEntry(state, clearedCompletion(entry));
        persist('완료를 취소했어요.');
      }, '완료 취소');
      else {
        openSession(day, completedEntry(entry));
        $('#editorTitle').textContent = '운동 완료 기록';
        setTimeout(() => { $('#sessionForm').elements.actual.focus(); $('#sessionForm').elements.actual.select(); }, 50);
      }
      break;
    }
    case 'summaryWeek': summaryPeriod = 'week'; renderSummary(); break;
    case 'summaryMonth': summaryPeriod = 'month'; renderSummary(); break;
    case 'expandReport': expanded = expanded === cid ? null : cid; renderSummary(); break;
    case 'routines': openRoutines(); break;
    case 'newRoutine': openSession(selected); if ($('#editorDialog').open) { $('#sessionForm').elements.repeat.checked = true; syncRepeat(); $('#editorTitle').textContent = '반복 루틴 추가'; } break;
    case 'editRoutine': { const r = state.routines.find(r => r.id === id); if (r) openSession(r.start, null, r); break; }
    case 'editWholeRoutine': { const r = state.routines.find(r => r.id === editing?.routineId); if (r) openSession(r.start, null, r); break; }
    case 'deleteRoutine': deleteRoutine(id); break;
    case 'categories': openCategories(); break;
    case 'newCategory': openCategory(); break;
    case 'inlineCategory': openCategory(null, true); break;
    case 'editCategory': openCategory(cid); break;
    case 'deleteCategory': deleteLabel(cid); break;
    case 'pickColor': $('#categoryForm').elements.color.value = element.dataset.color; renderColors(); break;
    case 'undo': if (undoSnapshot) { state = undoSnapshot; undoSnapshot = null; filter = null; persist('이전 기록으로 되돌렸어요.'); } break;
  }
  if (element.classList.contains('rail-btn') && ['calendar', 'journal'].includes(action)) {
    document.querySelectorAll('.rail-btn').forEach(b => b.classList.toggle('active', b === element));
  }
});
$('#confirmAccept').addEventListener('click', () => { const fn = confirmation; confirmation = null; $('#confirmDialog').close(); fn?.(); });
document.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[role="button"][data-action]')) {
    event.preventDefault(); event.target.click();
  }
  if (event.target.matches('.calendar-day') && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
    event.preventDefault();
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    const next = addDays(event.target.dataset.date, delta);
    selectDay(next);
    $(`.calendar-day[data-date="${next}"]`)?.focus();
  }
});
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
});
let partDraft = [], categoryItemDraft = [], editorCategoryId = null;
const activeItems = id => (category(id).subitems || []).filter(p => !p.archived);
function itemName(part, categoryId) { return (category(categoryId).subitems || []).find(p => p.id === part.id)?.name || part.name; }
function subitemOptions(categoryId, selectedId = '') {
  return '<option value="">선택 안 함 · 라벨 전체</option>' + activeItems(categoryId).map(p => `<option value="${esc(p.id)}" ${p.id === selectedId ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
}
function entryPartsHTML(entry) {
  if (!entry.parts?.length) return '<p class="part-legacy-caption">전체 시간으로 기록 중 · 세부항목은 나중에 추가할 수 있어요.</p>';
  return `<div class="diary-parts"><div class="diary-parts-head"><span>세부항목</span><span>실제 / 목표</span></div>${sessionParts(entry).map(p => `<div class="diary-part-row ${p.id === '__unallocated' ? 'unallocated' : ''}"><span>${esc(itemName(p,entry.categoryId))}</span><span><b>${p.actual}</b> / ${p.planned}분</span></div>`).join('')}</div>`;
}
function dayLabelTotalsHTML(entries) {
  const groups = state.categories.filter(c => entries.some(e => e.categoryId === c.id));
  return groups.length ? `<section class="diary-label-totals" aria-label="이 날짜의 라벨별 시간">${groups.map(c => { const r = categoryTimeReport(c, entries, 'day'); return `<div class="diary-label-total" style="--color:${c.color}"><span><i class="color-dot"></i>${esc(c.name)}</span><b>${r.actual}<small> / ${r.planned}분</small></b><small>실제 / 목표</small></div>`; }).join('')}</section>` : '';
}
function renderPartEditor() {
  const f = $('#sessionForm'), repeating = !!editingRoutine || f.elements.repeat.checked && !editing;
  $('#partEditor').classList.toggle('part-routine', repeating);
  const items = activeItems(f.elements.categoryId.value), missing = items.filter(p => !partDraft.some(d => d.id === p.id));
  $('#partRows').innerHTML = partDraft.length ? `<div class="part-grid part-grid-head"><span>세부항목</span><span>목표 · 분</span><span class="part-actual-column">실제 · 분</span><span></span></div>` + partDraft.map(p => `<div class="part-grid"><span class="part-name">${esc(itemName(p, f.elements.categoryId.value))}</span><input type="number" min="0" max="1440" step="1" value="${p.planned}" data-part-id="${esc(p.id)}" data-part-field="planned" aria-label="${esc(p.name)} 목표 시간 분" required><input class="part-actual-column" type="number" min="0" max="1440" step="1" value="${repeating ? 0 : p.actual}" data-part-id="${esc(p.id)}" data-part-field="actual" aria-label="${esc(p.name)} 실제 시간 분" ${repeating ? 'disabled' : 'required'}><button type="button" class="icon-btn danger" data-action="removeSessionPart" data-part-id="${esc(p.id)}" aria-label="이 운동에서 ${esc(p.name)} 항목 빼기">${icon('close')}</button></div>`).join('') : '<p class="part-empty">세부항목 없이 라벨 전체 시간을 직접 기록하고 있어요.</p>';
  $('#partChoice').innerHTML = missing.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  $('#partChoice').disabled = !missing.length;
  $('#addPartButton').disabled = !missing.length;
  $('#loadAllParts').disabled = !missing.length;
  $('#partHint').textContent = items.length ? '전체 운동 시간을 위에서 입력하고, 실제로 한 운동을 아래에 나눠 적으세요. 배분하지 않은 시간은 미분류로 남습니다.' : '세부항목 없이 라벨 전체 시간만 기록할 수 있어요. 원하면 라벨 · 항목 수정에서 세부항목을 만들 수 있습니다.';
  f.elements.planned.readOnly = false;
  f.elements.actual.readOnly = false;
  $('#partTotal').hidden = false;
  syncPartTotals();
}
function syncPartTotals() {
  const f = $('#sessionForm'), repeating = !!editingRoutine || f.elements.repeat.checked && !editing;
  if (repeating) for (const p of partDraft) p.actual = 0;
  const planned = Number(f.elements.planned.value) || 0, actual = repeating ? 0 : Number(f.elements.actual.value) || 0;
  const partPlanned = partDraft.reduce((n,p) => n + p.planned, 0), partActual = partDraft.reduce((n,p) => n + p.actual, 0);
  $('#partTotal').hidden = false;
  $('#partTotal').textContent = `전체 ${actual}/${planned}분 · 세부합계 ${partActual}/${partPlanned}분 · 미분류 ${Math.max(0,actual-partActual)}/${Math.max(0,planned-partPlanned)}분`;
  $('#partTotal').classList.toggle('part-overflow', partPlanned > planned || partActual > actual);
}
function addSessionParts(all = false) {
  const f = $('#sessionForm'), definitions = activeItems(f.elements.categoryId.value);
  const chosen = all ? definitions : definitions.filter(p => p.id === $('#partChoice').value);
  for (const p of chosen) if (!partDraft.some(d => d.id === p.id)) partDraft.push({ id: p.id, name: p.name, planned: p.planned, actual: 0 });
  const target = partDraft.reduce((n,p) => n + p.planned, 0);
  if (target > Number(f.elements.planned.value || 0)) f.elements.planned.value = target;
  renderPartEditor();
}
function changeEditorCategory() {
  const id = $('#sessionForm').elements.categoryId.value;
  if (id !== editorCategoryId) { partDraft = []; editorCategoryId = id; }
  renderPartEditor();
}

function renderCategoryItemDraft() {
  $('#categorySubitems').innerHTML = categoryItemDraft.length ? `<div class="category-item-grid category-item-head"><span>항목 이름</span><span>1회 목표 · 분</span><span>주간 목표 · 분</span><span></span></div>` + categoryItemDraft.map(p => `<div class="category-item-grid ${p.archived ? 'item-archived' : ''}"><input value="${esc(p.name)}" maxlength="80" placeholder="예: 평영 킥" data-category-item="${esc(p.id)}" data-item-field="name" aria-label="세부항목 이름" required><input type="number" min="0" max="1440" step="1" value="${p.planned}" data-category-item="${esc(p.id)}" data-item-field="planned" aria-label="${esc(p.name || '새 항목')} 1회 목표 시간 분" required><input type="number" min="0" max="10080" step="1" value="${p.weeklyGoal || 0}" data-category-item="${esc(p.id)}" data-item-field="weeklyGoal" aria-label="${esc(p.name || '새 항목')} 주간 목표 시간 분" required><button type="button" class="btn small item-archive" data-action="archiveSubitem" data-item-id="${esc(p.id)}" aria-label="${esc(p.name || '새 항목')} ${p.archived ? '다시 사용' : '숨기기'}">${p.archived ? '복원' : '숨김'}</button></div>`).join('') : '<p class="part-empty">자유형·평영 킥, 스쿼트·코어처럼 세부항목을 만들어 보세요.</p>';
}
function validateCategoryDraft(f) {
  const weekly = Number(f.elements.weeklyGoal.value || 0), active = categoryItemDraft.filter(p => !p.archived);
  if (!Number.isInteger(weekly) || weekly < 0 || weekly > 10080) return '주간 전체 목표는 0~10,080분으로 입력해 주세요.';
  if (categoryItemDraft.length > 100) return '한 라벨에는 세부항목을 100개까지 만들 수 있어요.';
  if (categoryItemDraft.some(p => !p.name.trim() || p.name.trim().length > 80 || !Number.isInteger(p.planned) || p.planned < 0 || p.planned > 1440 || !Number.isInteger(p.weeklyGoal) || p.weeklyGoal < 0 || p.weeklyGoal > 10080)) return '세부항목 이름과 목표 시간을 확인해 주세요. 1회 목표는 0~1,440분, 주간 목표는 0~10,080분입니다.';
  if (new Set(active.map(p => p.name.trim().toLocaleLowerCase('ko'))).size !== active.length) return '같은 라벨의 사용 중인 세부항목 이름은 서로 다르게 적어주세요.';
  if (active.reduce((n, p) => n + p.weeklyGoal, 0) > 10080) return '세부항목별 주간 목표의 합계는 10,080분 이내로 설정해 주세요.';
  return '';
}
// Calendar rows retain each record and start time instead of grouping by category.
function calendarItemRows(entries) {
  return entries.flatMap(entry => {
    const c = category(entry.categoryId);
    const parts = entry.parts?.length ? entry.parts : [{ id: '__legacy', name: c.name, planned: entry.planned, actual: entry.actual }];
    return parts.map(part => ({
      entryId: entry.id, partId: part.id, categoryId: entry.categoryId, color: c.color,
      name: part.id === '__legacy' ? part.name : itemName(part, entry.categoryId),
      time: entry.time || '', planned: part.planned, actual: part.actual || 0,
      status: entry.status, routineId: entry.routineId || ''
    }));
  });
}
function recordTitleFromParts(categoryId, parts, fallback = '') {
  const names = [...new Set(parts.filter(p => p.id !== '__unallocated').map(p => itemName(p, categoryId).trim()).filter(Boolean))];
  return (names.length ? names.join(' · ') : category(categoryId).name || fallback.trim()).slice(0, 100);
}
function renderSubitemCalendar() {
  const [first, last] = monthRange(month), start = weekStart(first), end = addDays(weekStart(last), 6);
  $('#calendarGrid').innerHTML = dateRange(start, end).map(day => {
    const rows = calendarItemRows(allVisible(day));
    const label = row => `${row.name}${row.time ? `(${row.time})` : ''} ${row.actual}/${row.planned}`;
    const summary = rows.map(label).join(', ');
    return `<div class="calendar-day ${day.slice(0, 7) !== month.slice(0, 7) ? 'outside' : ''} ${selected === day ? 'selected' : ''}" role="button" tabindex="0" data-action="selectDay" data-date="${day}" aria-label="${longDate(day)} ${WEEKDAYS[weekday(day)]}요일${summary ? ', ' + esc(summary) : ', 운동 없음'}" aria-pressed="${selected === day}"><div class="day-top"><span class="day-number ${day === today ? 'today' : ''}">${parseDate(day).getDate()}</span>${day === today ? '<span class="today-text">TODAY</span>' : ''}</div>${rows.map(row => `<button type="button" class="calendar-label calendar-item-label ${row.status}" data-action="selectLabelDay" data-date="${day}" data-category="${esc(row.categoryId)}" data-entry-id="${esc(row.entryId)}" data-part-id="${esc(row.partId)}" style="--color:${row.color}" title="${esc(label(row))}" aria-label="${esc(label(row))}, ${longDate(day)} 다이어리 열기"><span class="calendar-item-caption">${esc(row.name)}${row.time ? `<span class="calendar-item-start">(${esc(row.time)})</span>` : ''}</span><span class="calendar-item-ratio"><b>${row.actual}</b>/${row.planned}</span></button>`).join('')}<button class="calendar-add" data-action="add" data-date="${day}" aria-label="${longDate(day)} 운동 추가">${icon('plus')}</button></div>`;
  }).join('');
}

function renderSubitemSummary() {
  const isWeek = summaryPeriod === 'week', [start, end] = isWeek ? [weekStart(selected), addDays(weekStart(selected), 6)] : monthRange(month);
  const entries = sessionsBetween(state, start, end), reports = state.categories.map(c => ({ c, r: categoryTimeReport(c, entries, isWeek ? 'week' : 'month') }));
  const actual = reports.reduce((n, x) => n + x.r.actual, 0), target = reports.reduce((n, x) => n + x.r.target, 0);
  $('#summaryHeading').textContent = isWeek ? '주간 운동 수행시간' : '월간 운동 수행시간';
  for (const [selector, active] of [['#summaryTabs button:first-child', isWeek], ['#summaryTabs button:last-child', !isWeek]]) { $(selector).classList.toggle('active', active); $(selector).setAttribute('aria-pressed', String(active)); }
  $('#summaryContent').innerHTML = `<p class="summary-period">${shortDate(start)} – ${shortDate(end)}${state.demo ? ' · 예시 기록' : ''}</p><div class="subitem-report-total"><strong>${timeText(actual)}</strong><span>실제 수행 · 목표 ${timeText(target)}</span></div><p class="subitem-report-hint">${isWeek ? '주간 목표를 설정하면 그 값을, 미설정 항목은 이 주의 계획 합계를 목표로 비교해요.' : '월간 목표는 달력에 등록한 계획 시간의 합계입니다.'}</p><div class="report-labels">${reports.map(({ c, r }) => `<section class="subitem-report-category" style="--color:${c.color}"><div class="subitem-report-heading"><span class="report-row-name"><i class="color-dot"></i>${esc(c.name)}</span><span><b>${r.actual}</b> / ${r.target}분</span></div><div class="report-bar"><span style="width:${r.target ? Math.min(100, r.actual / r.target * 100) : 0}%"></span></div><p class="subitem-report-meta">실제 / ${isWeek ? '주간 목표' : '계획 목표'} · ${r.completed}회 완료${r.target !== r.planned ? ` · 달력 계획 ${r.planned}분` : ''}</p>${r.items.length ? `<div class="subitem-report-table"><div class="subitem-report-table-head"><span>세부항목</span><span>실제 / 목표 · 분</span></div>${r.items.map(p => `<div class="subitem-report-detail"><span>${esc(p.name)}</span><span><b>${p.actual}</b> / ${p.target}</span></div>`).join('')}</div>` : '<p class="subitem-report-empty">아직 세부항목과 기록이 없어요.</p>'}</section>`).join('') || '<p class="summary-empty">운동 라벨을 추가해 보세요.</p>'}</div>`;
}
function renderSubitemCategories() {
  $('#managerTitle').textContent = '운동 라벨 · 세부항목 관리';
  $('#managerEyebrow').textContent = 'BUILD YOUR TRAINING';
  $('#managerBody').innerHTML = `<p class="manager-intro">라벨마다 세부항목과 1회·주간 목표를 설정하세요.<br>연필을 누르면 항목을 추가하거나 시간을 바꿀 수 있어요.</p><div class="manager-list">${state.categories.map(c => `<div class="manager-item" style="--color:${c.color}"><div class="category-swatch">${icon('tag')}</div><div class="manager-item-main"><strong>${esc(c.name)}</strong><p>${(c.subitems || []).filter(p => !p.archived).length}개 세부항목 · 주간 목표 ${c.weeklyGoal > 0 ? c.weeklyGoal + '분' : (c.subitems || []).filter(p => !p.archived).reduce((n, p) => n + (p.weeklyGoal || 0), 0) + '분 (항목 합계)'}<br>${(c.subitems || []).filter(p => !p.archived).map(p => esc(p.name)).join(' · ') || '세부항목을 만들어 보세요'}</p></div><div class="manager-item-actions"><button class="icon-btn" data-action="editCategory" data-category="${esc(c.id)}" aria-label="${esc(c.name)} 세부항목과 목표 수정">${icon('edit')}</button><button class="icon-btn danger" data-action="deleteCategory" data-category="${esc(c.id)}" aria-label="${esc(c.name)} 라벨 삭제">${icon('trash')}</button></div></div>`).join('') || '<div class="manager-empty">첫 운동 라벨을 만들어 보세요.</div>'}</div><button class="manager-add" data-action="newCategory">${icon('plus')}운동 라벨 추가</button>`;
}
function initSubitemUI() {
  const openSessionBefore = openSession, openCategoryBefore = openCategory, syncRepeatBefore = syncRepeat;
  openSession = function(day = selected, entry = null, routine = null) {
    if (entry?.journalLink) { openLessonDialog(entry); return; }
    openSessionBefore(day, entry, routine);
    if (!$('#editorDialog').open) return;
    editorCategoryId = $('#sessionForm').elements.categoryId.value;
    const existing = routine?.parts || entry?.parts;
    partDraft = existing ? structuredClone(existing) : [];
    renderPartEditor();
  };
  openCategory = function(id = null, inline = false) {
    openCategoryBefore(id, inline);
    categoryItemDraft = structuredClone(editingCategory?.subitems || []).map(p => ({ ...p, weeklyGoal: p.weeklyGoal || 0 }));
    $('#categoryForm').elements.weeklyGoal.value = editingCategory?.weeklyGoal || 0;
    renderCategoryItemDraft();
  };
  syncRepeat = function() { syncRepeatBefore(); renderPartEditor(); };
  renderCalendar = renderSubitemCalendar;
  renderSummary = renderSubitemSummary;
  renderCategories = renderSubitemCategories;
  $('#sessionCategory').addEventListener('change', changeEditorCategory);
  document.addEventListener('input', event => {
    const t = event.target;
    if (t.form === $('#sessionForm') && ['planned','actual'].includes(t.name)) syncPartTotals();
    if (t.dataset.partId && ['planned', 'actual'].includes(t.dataset.partField)) {
      const p = partDraft.find(p => p.id === t.dataset.partId); if (p) { p[t.dataset.partField] = Number(t.value || 0); syncPartTotals(); }
    }
    if (t.dataset.categoryItem) {
      const p = categoryItemDraft.find(p => p.id === t.dataset.categoryItem); if (p) p[t.dataset.itemField] = t.dataset.itemField === 'name' ? t.value : Number(t.value || 0);
    }
  });
  document.addEventListener('change', event => {
    const t = event.target, f = t.closest('#diaryQuickForm'); if (!f) return;
    if (t.name === 'categoryId') f.elements.subitemId.innerHTML = subitemOptions(t.value);
    if (t.name === 'subitemId') {
      const p = activeItems(f.elements.categoryId.value).find(p => p.id === t.value);
      if (p) f.elements.planned.value = p.planned;
    }
  });
  document.addEventListener('click', event => {
    const b = event.target.closest('[data-action]'); if (!b) return;
    const action = b.dataset.action;
    if (action === 'newSubitem') {
      if (categoryItemDraft.length >= 100) { $('#categoryError').textContent = '세부항목은 100개까지 만들 수 있어요.'; $('#categoryError').hidden = false; return; }
      const id = uid(); categoryItemDraft.push({ id, name: '', planned: 0, weeklyGoal: 0, archived: false }); renderCategoryItemDraft(); $(`[data-category-item="${id}"][data-item-field="name"]`)?.focus();
    }
    if (action === 'archiveSubitem') {
      const p = categoryItemDraft.find(p => p.id === b.dataset.itemId); if (!p) return;
      const exists = (editingCategory?.subitems || []).some(x => x.id === p.id);
      if (!exists) categoryItemDraft = categoryItemDraft.filter(x => x.id !== p.id); else p.archived = !p.archived;
      renderCategoryItemDraft();
    }
    if (action === 'addSessionPart') addSessionParts(false);
    if (action === 'loadSessionParts') addSessionParts(true);
    if (action === 'editSessionLabel') openCategory($('#sessionForm').elements.categoryId.value, true);
    if (action === 'removeSessionPart') {
      partDraft = partDraft.filter(p => p.id !== b.dataset.partId);
      renderPartEditor();
    }
    if (action === 'selectLabelDay') { const entry=getSession(b.dataset.entryId,b.dataset.date); selectDay(b.dataset.date); if(entry?.journalLink)openLessonDialog(entry);else $('#journalSection').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
}

function openLessonDialog(entry) {
  if (!entry?.journalLink) return;
  const source = state.journalSnapshot?.entries.find(e => e.no === entry.journalLink.no);
  if (!source) { notify('강습 기록을 불러오고 있어요. 잠시 후 다시 눌러 주세요.'); return; }
  linkedGeneration=snapshot.generation;$('#removeLinkedLesson').hidden=false;$('#linkedLessonReload').hidden=false;linkedLessonNo = source.no; linkedLessonBase = journalComparable(source);
  const f = $('#linkedLessonForm');
  for (const [key,value] of Object.entries(linkedLessonBase)) f.elements[key].value = value;
  $('#linkedLessonTitle').textContent = `수영 레슨 · ${source.no}회차`;
  $('#linkedLessonStatus').textContent = `${source.date} · ${source.start || '—'}–${source.end || '—'} · ${lessonDuration(source)}분`;
  $('#linkedLessonSave').disabled = false;
  openDialog($('#linkedLessonDialog'));
}

let linkedGeneration=null, linkedLessonBase=null, linkedLessonNo=null;
function openLinked(no){
 const entry=Object.values(state.entries).find(item=>item.journalLink?.no===no);
 if(entry)openLessonDialog(entry);
}
$('#newLinkedLesson').onclick=()=>{
 const form=$('#linkedLessonForm');
 linkedGeneration=snapshot.generation;linkedLessonNo=null;linkedLessonBase=null;form.reset();
 form.elements.date.value=selected;form.elements.start.value='10:00';form.elements.end.value='10:50';form.elements.place.value=repository.defaultPlace;
 $('#linkedLessonTitle').textContent='수영 강습 추가';$('#linkedLessonStatus').textContent='저장하면 강습일지와 달력에 함께 표시됩니다.';
 $('#removeLinkedLesson').hidden=true;$('#linkedLessonReload').hidden=true;openDialog($('#linkedLessonDialog'));
};
function editJournal(remove=false){
 const latest=repository.read();
 const form=$('#linkedLessonForm'), changes=Object.fromEntries(['date','place','start','end','notes','training'].map(k=>[k,form.elements[k].value]));
 if(latest.generation!==linkedGeneration){$('#linkedLessonStatus').textContent='샘플이 초기화되었습니다. 창을 닫고 다시 열어 주세요.';return;}
 const draft=structuredClone(latest.journal);
 if(linkedLessonNo===null){
   const no=draft.next++;
   const newEntry={no,...changes,placeMode:changes.place===repository.defaultPlace?'default':'other'};
   draft.entries.push(newEntry);
   if(!validJournalSnapshot(draft))return;
 } else {
   const check=prepareJournalPatch(latest.journal,{no:linkedLessonNo,base:linkedLessonBase,changes:remove?linkedLessonBase:changes});
   if(!check.ok){$('#linkedLessonStatus').textContent=check.message;return;}
   if(remove)draft.entries=draft.entries.filter(e=>e.no!==linkedLessonNo);
   else draft.entries=draft.entries.map(e=>e.no===linkedLessonNo?check.entry:e);
 }
 try {repository.saveJournal(latest.generation,latest.journal,draft);refreshView();form.closest('dialog').close();notify(remove?'연결된 강습을 삭제했어요.':'강습일지와 MOVELOG에 반영했어요.');}
 catch(error){$('#linkedLessonStatus').textContent=error.message;}
}
$('#linkedLessonForm').onsubmit=event=>{event.preventDefault();editJournal();};
$('#removeLinkedLesson').onclick=()=>{if(confirm('두 화면에서 이 강습 기록을 삭제할까요?'))editJournal(true);};
$('#linkedLessonReload').onclick=()=>{refreshView();openLinked(linkedLessonNo);};
window.addEventListener('storage',event=>{if(event.key===repository.key)refreshView();});
window.addEventListener('swim-sample-reset',()=>{closeDialogs();refreshView();});
initSubitemUI();refreshView();
