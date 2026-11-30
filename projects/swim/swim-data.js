/* The lesson journal owns each lesson. MOVELOG builds its calendar from that journal. */
window.SwimPortfolio = (() => {
  'use strict';
  const key = 'mph.portfolio.v1.swim.data';
  const journalKey = 'mph.portfolio.v1.swim.lessons';
  const defaultPlace = '해솔 수영센터';
  const clone = value => structuredClone(value);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let cached;
  let persistent = true;

  function sampleDate(offset) {
    const day = new Date();
    day.setDate(day.getDate() + offset);
    return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
  }

  function freshSample() {
    const today = sampleDate(0);
    const lesson = (no, date, start, end, notes, training) =>
      ({no, date, start, end, place: defaultPlace, placeMode: 'default', notes, training});
    return {
      generation: globalThis.crypto?.randomUUID?.() || String(Date.now()) + Math.random(),
      journal: {key: journalKey, revision: Date.now(), next: 3, entries: [
        lesson(1, sampleDate(-3), '09:00', '09:40', '킥판을 잡고 호흡 리듬을 맞추는 연습.', '다음 연습에서 두 번의 왕복을 같은 속도로 마쳐 보기.'),
        lesson(2, today, '10:00', '10:50', '자유형에서 고개를 돌리는 타이밍을 연습했다.', '오른쪽과 왼쪽 호흡을 번갈아 연습할 것.')
      ]},
      planner: {
        version: 1, demo: false,
        categories: [
          {id: 'swim', name: '자유수영', color: '#3978eb', weeklyGoal: 100, subitems: [
            {id: 'easy', name: '자유형 왕복', planned: 30, weeklyGoal: 60},
            {id: 'drill', name: '호흡 드릴', planned: 20, weeklyGoal: 40}
          ]},
          {id: 'swim-lesson', name: '수영 레슨', color: '#479fa8', weeklyGoal: 50, subitems: []},
          {id: 'stretch', name: '스트레칭', color: '#8862d7', weeklyGoal: 30, subitems: []}
        ],
        entries: {
          'sample-practice': {id: 'sample-practice', categoryId: 'swim', title: '자유수영', date: today, time: '17:30',
            planned: 50, actual: 45, status: 'done', note: '호흡 연습을 두 구간으로 나눈 가상 운동 기록.', parts: [
              {id: 'easy', name: '자유형 왕복', planned: 30, actual: 25}, {id: 'drill', name: '호흡 드릴', planned: 20, actual: 20}
            ]}
        },
        routines: [{id: 'weekly-stretch', categoryId: 'stretch', title: '스트레칭', weekdays: [1, 4], start: sampleDate(-7),
          end: '', time: '18:00', planned: 15, note: '어깨와 종아리를 천천히 풀기.', parts: []}],
        overrides: {}, modifiedAt: new Date().toISOString()
      }
    };
  }

  function write(data) {
    cached = clone(data);
    if (persistent) {
      try { localStorage.setItem(key, JSON.stringify(data)); }
      catch { persistent = false; }
    }
    return clone(data);
  }

  function read() {
    if (persistent) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          const data = JSON.parse(raw);
          if (typeof data.generation !== 'string' || data.journal?.key !== journalKey ||
              !Array.isArray(data.journal.entries) || data.planner?.version !== 1) throw new Error('자료 형식 오류');
          cached = data;
          return clone(data);
        }
        return write(freshSample());
      } catch { persistent = false; }
    }
    cached ||= freshSample();
    return clone(cached);
  }

  const changedElsewhere = () => new Error('다른 화면에서 이 기록을 변경했어요. 최신 기록을 확인한 뒤 다시 수정해 주세요.');
  function currentGeneration(expected) {
    const data = read();
    if (data.generation !== expected) throw changedElsewhere();
    return data;
  }

  // Apply only the records the visitor actually changed. Unrelated edits in another tab are retained.
  function mergeMap(base, draft, current) {
    const out = {...current};
    for (const id of new Set([...Object.keys(base), ...Object.keys(draft)])) {
      if (same(base[id], draft[id])) continue;
      if (!same(base[id], current[id]) && !same(current[id], draft[id])) throw changedElsewhere();
      if (Object.hasOwn(draft, id)) out[id] = draft[id];
      else delete out[id];
    }
    return out;
  }
  function mergeList(base, draft, current, id) {
    const keyed = list => Object.fromEntries(list.map(item => [item[id], item]));
    return Object.values(mergeMap(keyed(base), keyed(draft), keyed(current)));
  }
  function saveJournal(generation, base, draft) {
    const data = currentGeneration(generation);
    data.journal.entries = mergeList(base.entries, draft.entries, data.journal.entries, 'no');
    data.journal.next = Math.max(data.journal.next, draft.next);
    data.journal.revision = Math.max(Date.now(), data.journal.revision + 1);
    return write(data);
  }
  function savePlanner(generation, base, draft) {
    const data = currentGeneration(generation);
    for (const field of ['categories', 'routines'])
      data.planner[field] = mergeList(base[field], draft[field], data.planner[field], 'id');
    for (const field of ['entries', 'overrides'])
      data.planner[field] = mergeMap(base[field], draft[field], data.planner[field]);
    data.planner.modifiedAt = new Date().toISOString();
    return write(data);
  }
  function reset() {
    persistent = true;
    const data = write(freshSample());
    window.dispatchEvent(new Event('swim-sample-reset'));
    return data;
  }
  return {key, journalKey, defaultPlace, read, saveJournal, savePlanner, reset, get persistent() { return persistent; }};
})();
window.resetPortfolioSample = () => { window.SwimPortfolio.reset(); };
