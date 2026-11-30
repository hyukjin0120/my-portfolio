// Run with Node.js 18+. These are source/model checks, not browser UI tests.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, relative, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path => readFileSync(resolve(root, path), 'utf8');
const clone = value => structuredClone(value);
const publicFiles = ['index.html', 'verification.html'];
function walk(path) {
  for (const item of readdirSync(resolve(root, path), { withFileTypes: true })) {
    const next = `${path}/${item.name}`;
    if (item.isDirectory()) walk(next); else publicFiles.push(next);
  }
}
for (const path of ['assets', 'hub', 'projects']) walk(path);
function before(text, marker) {
  const index = text.indexOf(marker);
  assert.ok(index >= 0, `Source boundary missing: ${marker}`);
  return text.slice(0, index);
}
function between(text, start, end) {
  const index = text.indexOf(start);
  assert.ok(index >= 0, `Source boundary missing: ${start}`);
  return before(text.slice(index), end);
}
class MemoryStorage {
  constructor() { this.values = new Map(); this.fail = false; }
  getItem(key) { if (this.fail) throw Error('Storage unavailable'); return this.values.get(key) ?? null; }
  setItem(key, value) { if (this.fail) throw Error('Storage unavailable'); this.values.set(key, String(value)); }
  removeItem(key) { if (this.fail) throw Error('Storage unavailable'); this.values.delete(key); }
}
function sandbox(storage = new MemoryStorage(), extras = {}) {
  const listeners = new Map();
  const context = vm.createContext({
    structuredClone, crypto: { randomUUID }, Event, console,
    localStorage: storage, setTimeout: () => 0, clearTimeout() {},
    addEventListener(name, callback) { listeners.set(name, callback); },
    dispatchEvent(event) { listeners.get(event.type)?.(event); return true; },
    ...extras
  });
  context.window = context;
  return context;
}
function mockDocument() {
  const elements = new Map();
  return {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, {
        textContent: '', innerHTML: '', hidden: false, value: '',
        children: [], classList: { add() {}, remove() {}, toggle() {} },
        addEventListener() {}, setAttribute() {}, scrollIntoView() {}
      });
      return elements.get(id);
    },
    addEventListener() {}, querySelectorAll() { return []; }
  };
}
function swimContext(storage = new MemoryStorage()) {
  const context = sandbox(storage);
  vm.runInContext(source('projects/swim/swim-data.js'), context);
  return context;
}
function moveModel(context) {
  const prefix = before(source('projects/swim/movelog.js'), 'const $ = selector =>');
  return vm.runInContext(`${prefix}\n({syncLessonsIntoMove, lessonDuration, prepareJournalPatch, journalComparable, categoryTimeReport, sessionsOn, summarize})`, context);
}
function lessonEditor(context) {
  context.document = mockDocument();
  const prefix = before(source('projects/swim/lessons.js'), 'function today(){');
  return vm.runInContext(`${prefix}\nfunction render() {}\n({
    change(no, notes) { state.entries.find(e => e.no === no).notes = notes; save(); },
    read() { return structuredClone(state); }
  })`, context);
}
function dayModel() {
  const text = source('projects/daynote/daynote.js');
  const prefix = before(text, 'let actual = samplePlan();');
  const totals = between(text, 'const db = () => actual;', 'function tintStyle(');
  return vm.runInContext(`${prefix}\nlet actual = samplePlan(), selectedDay = today();\n${totals}\nreturn {
    samplePlan, normalize, recordMinutes, recordStart, recordEnd, taskMinutes,
    applyPlannerOffsets, plannerOutside, weeklyTotals, baselineWeekOverlay,
    baselineTrackMinutes, emptyBaselineWeek, blankDay, makeTaskInstance,
    rangesForSlots, tasksForDate, baselineCopyPreview, updateDefinition,
    read: () => structuredClone(actual), set: value => { actual = value; },
    select: value => { selectedDay = value; }
  };})();`, sandbox());
}
function careerModel(storage = new MemoryStorage()) {
  const text = source('projects/career/career.js');
  const context = sandbox(storage, { document: mockDocument() });
  const prefix = before(text, 'loadCareer();persist();');
  const newId = text.match(/^function newId\(\).*$/m)?.[0];
  const sync = text.match(/^function syncCompanyName\(.*$/m)?.[0];
  assert.ok(newId && sync, 'Career model boundaries');
  return vm.runInContext(`${prefix}\n${newId}\n${sync}\n
    function render() {} function essayFilteringActive() { return false; }
    function patchEssayHeadings() {} function refreshSchedulePicker() {}
    function goTo() {} function routeCareer() {} function showToast() {}
    ({sampleCareer,parseData,setState,payload,persist,loadCareer,syncCompanyName,
      resetCareerSample,
      add(value) {events.push(value); companies.push(companyFromEvent(value));},
      changeAnswer(id, answer) {events.find(e => e.id === id).questions[0].answer = answer;}
    })`, context);
}
function travelModel(storage = new MemoryStorage()) {
  let text = source('projects/travel/planner.js');
  text = text.replace('(() => {', 'globalThis.travelTest = (() => {');
  assert.ok(text.includes('render();save();'), 'Travel bootstrap boundary');
  text = text.replace('render();save();', 'render();save(); return {read:()=>structuredClone(data),update,render,reset:window.resetPortfolioSample};');
  const document = mockDocument();
  const context = sandbox(storage, { document });
  vm.runInContext(text, context);
  return { model: context.travelTest, document };
}

let passed = 0, failed = 0;
function test(name, run) {
  try { run(); passed++; console.log(`PASS ${name}`); }
  catch (error) { failed++; console.error(`FAIL ${name}: ${error.message}`); }
}

test('Public JavaScript syntax', () => {
  const scripts = publicFiles.filter(path => path.endsWith('.js'));
  for (const path of scripts) new vm.Script(source(path), { filename: path });
  assert.ok(scripts.length > 0);
});
test('Eight catalog entries resolve under a repository subpath', () => {
  const context = sandbox();
  vm.runInContext(source('assets/catalog.js'), context);
  assert.equal(context.portfolioCatalog.length, 8);
  assert.equal(new Set(context.portfolioCatalog.map(item => item.id)).size, 8);
  for (const item of context.portfolioCatalog) {
    const url = new URL(item.url, 'https://example.invalid/my-portfolio/');
    assert.ok(url.pathname.startsWith('/my-portfolio/'));
    const path = resolve(root, url.pathname.slice('/my-portfolio/'.length), item.url.split('#')[0].endsWith('/') ? 'index.html' : '');
    assert.ok(existsSync(path) && statSync(path).isFile(), item.url);
    if (url.hash) assert.ok(source('projects/career/career.js').includes(`${url.hash.slice(1)}:`));
  }
});
test('HTML links, scripts, styles, anchors and unique IDs', () => {
  for (const path of publicFiles.filter(path => path.endsWith('.html'))) {
    const text = source(path), ids = [...text.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, `Duplicate ID in ${path}`);
    assert.ok(text.includes('name="viewport"'), `Viewport missing in ${path}`);
    for (const [, attribute, value] of text.matchAll(/\b(href|src)="([^"]*)"/g)) {
      if (!value || /^(https?:|mailto:|data:|about:)/.test(value)) continue;
      assert.ok(!value.startsWith('/'), `Absolute path in ${path}: ${value}`);
      const url = new URL(value, `https://example.invalid/my-portfolio/${path}`);
      assert.ok(url.pathname.startsWith('/my-portfolio/'), `Escapes repository: ${path}: ${value}`);
      let target = resolve(root, decodeURIComponent(url.pathname.slice('/my-portfolio/'.length)));
      if (existsSync(target) && statSync(target).isDirectory()) target = resolve(target, 'index.html');
      assert.ok(existsSync(target), `Missing ${attribute} in ${path}: ${value}`);
      if (url.hash && value.startsWith('#') && !['#calendar','#companies','#essays'].includes(url.hash)) {
        assert.ok(ids.includes(url.hash.slice(1)), `Missing anchor in ${path}: ${value}`);
      }
    }
  }
});
test('Public source has no private contact patterns or local service endpoints', () => {
  const privateTerms = /에피소드 [A-Z]-\d|\b01[016789][- ]?\d{3,4}[- ]?\d{4}\b|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|[CD]:\\|file:\/\/|https?:\/\/(?:localhost|127\.0\.0\.1)/;
  for (const path of publicFiles) assert.ok(!privateTerms.test(source(path)), `Private or local-only content in ${path}`);
});

test('Career sample, shared company name and essay survive serialization', () => {
  const storage = new MemoryStorage(), model = careerModel(storage);
  model.loadCareer();
  const state = model.payload(), company = state.companies[0];
  model.syncCompanyName(company, '가상 새이름');
  model.changeAnswer(company.eventId, '검증용 답변');
  assert.equal(model.persist(), true);
  const reloaded = careerModel(storage); reloaded.loadCareer();
  const result = reloaded.payload();
  assert.equal(result.companies[0].name, '가상 새이름');
  assert.equal(result.events.find(e => e.id === company.eventId).name, '가상 새이름');
  assert.equal(result.events.find(e => e.id === company.eventId).questions[0].answer, '검증용 답변');
});
test('Career manual posting links to a company and retains questions', () => {
  const model = careerModel(); model.loadCareer();
  model.add({id:'manual-test',name:'가상 공고',date:'2030-05-17',time:'18:00',questions:[{id:'q-test',prompt:'검증 문항',answer:'입력 답변',limit:500}]});
  const result = model.parseData(JSON.stringify(model.payload()));
  assert.equal(result.companies.find(c => c.eventId === 'manual-test').name, '가상 공고');
  assert.equal(result.events.find(e => e.id === 'manual-test').questions[0].answer, '입력 답변');
});
test('Career duplicate records rejected and unavailable storage reported', () => {
  const storage = new MemoryStorage(), model = careerModel(storage); model.loadCareer();
  const state = clone(model.payload()); state.events.push(clone(state.events[0]));
  assert.throws(() => model.parseData(JSON.stringify(state)));
  storage.fail = true;
  assert.equal(model.persist(), false);
});
test('Career sample reset works when browser storage is unavailable', () => {
  const storage = new MemoryStorage(), model = careerModel(storage); model.loadCareer();
  model.changeAnswer('harbor','초기화할 내용');
  storage.fail = true;
  assert.equal(model.resetCareerSample(),false);
  assert.ok(model.payload().events[0].questions[0].answer.startsWith('가상 사례입니다.'));
});

test('Lesson 50 minutes, overnight 20 minutes and weekly subitem totals', () => {
  const context = swimContext(), model = moveModel(context), state = context.SwimPortfolio.read();
  assert.equal(model.lessonDuration({start:'10:00',end:'10:50'}), 50);
  assert.equal(model.lessonDuration({start:'23:50',end:'00:10'}), 20);
  assert.equal(model.lessonDuration({start:'',end:'00:10'}), 0);
  const report = model.categoryTimeReport(state.planner.categories[0], Object.values(state.planner.entries));
  assert.equal(report.actual, 45); assert.equal(report.target, 100);
  assert.equal(report.items.find(p => p.id === 'easy').actual, 25);
  assert.equal(report.items.find(p => p.id === 'drill').actual, 20);
});
test('Lesson addition appears once and MOVELOG edit returns to journal', () => {
  const storage = new MemoryStorage(), a = swimContext(storage), b = swimContext(storage);
  const journal = a.SwimPortfolio, move = moveModel(b), base = journal.read(), draft = clone(base.journal);
  const no = draft.next++;
  draft.entries.push({no,date:'2030-05-17',start:'10:00',end:'10:50',place:'가상 수영장',notes:'추가 내용',training:'다음 연습'});
  const added = journal.saveJournal(base.generation, base.journal, draft);
  const derived = move.syncLessonsIntoMove(added.planner, added.journal).state;
  assert.equal(Object.values(derived.entries).filter(e => e.journalLink?.no === no).length, 1);
  assert.equal(Object.values(derived.entries).find(e => e.journalLink?.no === no).actual, 50);
  const entry = added.journal.entries.find(e => e.no === no);
  const patch = move.prepareJournalPatch(added.journal, {no,base:entry,changes:{...entry,end:'11:00',notes:'MOVELOG에서 수정'}});
  assert.equal(patch.ok, true);
  const changed = clone(added.journal); changed.entries = changed.entries.map(e => e.no === no ? patch.entry : e);
  b.SwimPortfolio.saveJournal(added.generation, added.journal, changed);
  const reloaded = swimContext(storage).SwimPortfolio.read();
  assert.equal(reloaded.journal.entries.find(e => e.no === no).notes, 'MOVELOG에서 수정');
  assert.equal(move.lessonDuration(reloaded.journal.entries.find(e => e.no === no)), 60);
});
test('Lesson deletion removes only linked exercise and keeps independent exercise', () => {
  const context = swimContext(), repo = context.SwimPortfolio, move = moveModel(context);
  const base = repo.read(), derived = move.syncLessonsIntoMove(base.planner, base.journal).state;
  const draft = clone(base.journal); draft.entries = draft.entries.filter(e => e.no !== 2);
  const saved = repo.saveJournal(base.generation, base.journal, draft);
  const result = move.syncLessonsIntoMove(derived, saved.journal).state;
  assert.ok(!Object.values(result.entries).some(e => e.journalLink?.no === 2));
  assert.equal(result.entries['sample-practice'].actual, 45);
});
test('Different records and planner changes merge across two simulated tabs', () => {
  const storage = new MemoryStorage(), a = swimContext(storage).SwimPortfolio, b = swimContext(storage).SwimPortfolio;
  const base = a.read(), first = clone(base.journal), second = clone(base.journal);
  first.entries[0].notes = '첫 기록 수정'; second.entries[1].notes = '다른 기록 수정';
  a.saveJournal(base.generation, base.journal, first);
  b.saveJournal(base.generation, base.journal, second);
  const planner = clone(base.planner); planner.entries['sample-practice'].actual = 50;
  b.savePlanner(base.generation, base.planner, planner);
  const result = a.read();
  assert.equal(result.journal.entries[0].notes, '첫 기록 수정');
  assert.equal(result.journal.entries[1].notes, '다른 기록 수정');
  assert.equal(result.planner.entries['sample-practice'].actual, 50);
});
test('Repeated journal autosave preserves a concurrently updated different row', () => {
  const storage = new MemoryStorage(), a = swimContext(storage), b = swimContext(storage).SwimPortfolio;
  const editor = lessonEditor(a), base = b.read(), draft = clone(base.journal);
  draft.entries[1].notes = '다른 탭 최신 내용';
  b.saveJournal(base.generation, base.journal, draft);
  editor.change(1, '첫 번째 입력'); editor.change(1, '이어지는 두 번째 입력');
  assert.equal(b.read().journal.entries[1].notes, '다른 탭 최신 내용');
  assert.equal(editor.read().entries[1].notes, '다른 탭 최신 내용');
});
test('Same-record conflict, deleted record and stale reset generation rejected', () => {
  const context = swimContext(), repo = context.SwimPortfolio, move = moveModel(context), base = repo.read();
  const first = clone(base.journal); first.entries[0].notes = '최신 내용';
  repo.saveJournal(base.generation, base.journal, first);
  const stale = clone(base.journal); stale.entries[0].notes = '오래된 변경';
  assert.throws(() => repo.saveJournal(base.generation, base.journal, stale));
  assert.equal(repo.read().journal.entries[0].notes, '최신 내용');
  assert.equal(move.prepareJournalPatch({...base.journal,entries:[]},{no:1,base:base.journal.entries[0],changes:base.journal.entries[0]}).ok, false);
  repo.reset();
  assert.throws(() => repo.saveJournal(base.generation, base.journal, stale));
});
test('Swim reset leaves other applications intact and storage failure is explicit', () => {
  const storage = new MemoryStorage(); storage.setItem('mph.portfolio.v1.career.planner', 'retained');
  const repo = swimContext(storage).SwimPortfolio;
  const initial = repo.read(); repo.reset();
  assert.notEqual(repo.read().generation, initial.generation);
  assert.equal(storage.getItem('mph.portfolio.v1.career.planner'), 'retained');
  storage.fail = true; const base = repo.read(), draft = clone(base.journal); draft.entries[0].notes = '메모리 기록';
  repo.saveJournal(base.generation, base.journal, draft);
  assert.equal(repo.persistent, false); assert.equal(repo.read().journal.entries[0].notes, '메모리 기록');
});

test('DAYNOTE sample and baseline survive serialization without mutation', () => {
  const model = dayModel(), sample = model.samplePlan(), before = JSON.stringify(sample);
  const result = model.normalize(JSON.parse(before));
  assert.equal(JSON.stringify(sample), before);
  assert.equal(result.version, 6);
  assert.equal(Object.keys(result.baselineWeek).length, 7);
  assert.equal(result.settings.taskCatalog.length, 3);
});
test('DAYNOTE overnight intervals and same-day invalid interval', () => {
  const model = dayModel();
  assert.equal(model.recordMinutes({start:'23:50',end:'00:10',nextDay:true}), 20);
  assert.equal(model.recordMinutes(model.applyPlannerOffsets({start:'00:00',end:'00:30',nextDay:false})), 30);
  assert.equal(model.recordMinutes(model.applyPlannerOffsets({start:'02:50',end:'03:00',nextDay:false})), 10);
  assert.ok(model.recordMinutes({start:'23:50',end:'00:10',nextDay:false}) < 0);
});
test('DAYNOTE weekly total counts overnight time once on its original date', () => {
  const model = dayModel(), data = model.samplePlan();
  data.days = {}; data.recurringTasks = [];
  const definition = data.settings.taskCatalog[0], day = model.blankDay(), task = model.makeTaskInstance(definition, data);
  day.tasks.push(task); day.timeRecords.push({id:'night',taskId:task.id,start:'23:50',end:'00:10',nextDay:true});
  data.days['2030-05-19'] = day;
  assert.equal(model.weeklyTotals('2030-05-19', data).actual, 20);
  assert.equal(model.weeklyTotals('2030-05-20', data).actual, 0);
  const result = model.normalize(data);
  assert.equal(model.taskMinutes(result.days['2030-05-19'].tasks[0], result.days['2030-05-19']), 20);
});
test('DAYNOTE baseline overwrite retains the unpainted portions', () => {
  const model = dayModel(), week = model.emptyBaselineWeek();
  week[1].push({id:'old',trackId:'review',start:'09:00',end:'10:00',nextDay:false});
  const result = model.baselineWeekOverlay(week,[1],[[570,590]],'draft');
  assert.equal(model.baselineTrackMinutes(result,'review'),40);
  assert.equal(model.baselineTrackMinutes(result,'draft'),20);
  const erased = model.baselineWeekOverlay(result,[1],[[570,580]],null,'draft');
  assert.equal(model.baselineTrackMinutes(erased,'review'),40);
  assert.equal(model.baselineTrackMinutes(erased,'draft'),10);
});
test('DAYNOTE importing baseline twice does not duplicate recorded time', () => {
  const model = dayModel(), data = model.samplePlan();
  data.days = {}; data.recurringTasks = []; data.baselineWeek = model.emptyBaselineWeek();
  data.baselineWeek[1].push({id:'copy-test',trackId:'review',start:'09:00',end:'09:40',nextDay:false});
  model.set(data); model.select('2030-05-13');
  const first = model.baselineCopyPreview(['review'],1);
  assert.equal(first.added,40);
  model.set(first.database);
  const second = model.baselineCopyPreview(['review'],1);
  assert.equal(second.added,0); assert.equal(second.skipped,40);
  assert.equal(second.database.days['2030-05-13'].timeRecords.length,1);
});
test('DAYNOTE Sunday overnight baseline and Monday overwrite share the boundary', () => {
  const model = dayModel(), week = model.emptyBaselineWeek();
  week[0].push({id:'sunday',trackId:'review',start:'23:50',end:'00:20',nextDay:true});
  const result = model.baselineWeekOverlay(week,[1],[[0,10]],'draft');
  assert.equal(model.baselineTrackMinutes(result,'review'),20);
  assert.equal(model.baselineTrackMinutes(result,'draft'),10);
});
test('DAYNOTE goal updates today and future plans while preserving past records', () => {
  const model = dayModel(), data = model.samplePlan(); model.set(data);
  const dates = Object.keys(data.days).sort(), previous = dates[0], today = dates[1];
  model.select(today);
  const future = model.blankDay();
  future.tasks.push(model.makeTaskInstance(data.settings.taskCatalog[0],data));
  data.days['2090-05-17'] = future;
  model.updateDefinition('review', {minutes:75});
  const result = model.read();
  assert.equal(result.settings.taskCatalog.find(t => t.id === 'review').minutes,75);
  assert.equal(result.days[today].tasks.find(t => t.trackId === 'review').minutes,75);
  assert.equal(result.days['2090-05-17'].tasks[0].minutes,75);
  assert.equal(result.days[previous].tasks.find(t => t.trackId === 'review').minutes,40);
  assert.equal(result.recurringTasks[0].minutes,75);
});

test('Travel expense edit updates totals and survives simulated reload', () => {
  const storage = new MemoryStorage(), {model,document} = travelModel(storage);
  const row = {dataset:{group:'costs',id:'transit'}};
  model.update({target:{dataset:{field:'actual'},type:'number',validity:{valid:true},value:'2600',closest:()=>row}});
  assert.equal(model.read().costs[0].actual,2600);
  const html = document.getElementById('budgetTotals').innerHTML;
  assert.ok(html.includes('4,200엔') && html.includes('2,600엔') && html.includes('1,600엔'));
  assert.equal(travelModel(storage).model.read().costs[0].actual,2600);
});
test('Travel invalid negative expense ignored and reset is scoped', () => {
  const storage = new MemoryStorage(); storage.setItem('mph.portfolio.v1.daynote.planner','retained');
  const {model} = travelModel(storage), initial = model.read().costs[0].actual;
  model.update({target:{dataset:{field:'actual'},type:'number',validity:{valid:false},value:'-1',closest:()=>({dataset:{group:'costs',id:'transit'}})}});
  assert.equal(model.read().costs[0].actual,initial);
  model.reset(); assert.equal(storage.getItem('mph.portfolio.v1.daynote.planner'),'retained');
});

console.log(`\n${passed} passed, ${failed} failed. Scope: source and data models; browser UI not covered.`);
process.exitCode = failed ? 1 : 0;
