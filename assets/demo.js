(() => {
  const app = document.documentElement.dataset.demo;
  if (!app) return;
  const paired = app === 'lessons' || app === 'movelog';
  const bar = document.createElement('portfolio-bar');
  bar.setAttribute('role', 'navigation');
  bar.setAttribute('aria-label', '포트폴리오 체험 메뉴');
  const link = (text, href) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    if (window.top !== window.self) a.target = '_top';
    return a;
  };
  bar.append(link('포트폴리오', '../../index.html#projects'), link('통합 허브', '../../hub/'));
  if (paired) {
    const other = app === 'lessons' ? link('MOVELOG', 'movelog.html') : link('수영강습일지', 'lessons.html');
    other.target = '_self';
    bar.append(other);
  }
  const note = document.createElement('span');
  note.textContent = '가상 샘플 · 이 브라우저에 저장';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = '샘플 초기화';
  reset.dataset.demoReset = '';
  reset.addEventListener('click', () => {
    const scope = paired ? '수영강습일지와 MOVELOG의 기록' : app === 'career' ? '채용달력·지원기업·자기소개서의 기록' : '이 도구의 기록';
    if (window.confirm(scope + '을 처음의 가상 샘플로 되돌릴까요? 직접 입력한 내용도 지워집니다.')) window.resetPortfolioSample();
  });
  bar.append(note, reset);
  document.body.prepend(bar);
})();