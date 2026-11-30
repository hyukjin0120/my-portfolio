(() => {
  const cases = window.portfolioCatalog;
  const groups = window.portfolioGroups;
  const list = document.querySelector('#projectList');
  const filters = document.querySelector('#filters');
  function element(tag, content, cls) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (cls) node.className = cls;
    return node;
  }
  function display(group) {
    list.replaceChildren();
    const matches = cases.filter(item => group === 'all' || item.group === group);
    for (const item of matches) {
      const details = element('details');
      details.dataset.case = item.id;
      const summary = element('summary');
      const sign = element('i','+');
      sign.setAttribute('aria-hidden','true');
      summary.append(element('span',groups[item.group]),element('strong',item.name),sign);
      const body = element('div','','case-detail');
      const dl = element('dl');
      for (const [label,value] of [['문제',item.problem],['해결 방식',item.solution],['구현 기능',item.features],['활용 기술',item.tech]]) {
        dl.append(element('dt',label),element('dd',value));
      }
      const action = element('div','','try-line');
      const link = element('a',item.name+' 체험','launch');
      link.href = item.url;
      action.append(link,element('p',item.try));
      body.append(dl,action);
      details.append(summary,body);
      list.append(details);
    }
    for (const button of filters.children) button.setAttribute('aria-pressed',String(button.dataset.group === group));
  }
  for (const [key,label] of Object.entries({all:'전체',...groups})) {
    const btn = element('button',label);
    btn.type = 'button';
    btn.dataset.group = key;
    btn.addEventListener('click',()=>display(key));
    filters.append(btn);
  }
  const steps = [
    ['공고 등록','운영기획 직무의 마감일과 시간을 입력합니다.','마감 시간','18:00','calendar'],
    ['기업 정보 관리','같은 공고에 연결된 기업 행에서 직무와 전형 상태를 관리합니다.','지원 상태','작성 중','companies'],
    ['문항과 답변','운영기획 공고의 문항을 열어 답변 초안과 글자 수를 확인합니다.','문항 제한','500자','essays']
  ];
  const stageButtons = document.querySelectorAll('[data-stage]');
  stageButtons.forEach((button,index)=>button.addEventListener('click',()=>{
    const [title,desc,field,value,id] = steps[index];
    const item = cases.find(row=>row.id===id);
    document.querySelector('#caseType').textContent=title;
    document.querySelector('#caseText').textContent=desc;
    document.querySelector('#caseFields div:last-child dt').textContent=field;
    document.querySelector('#caseFields div:last-child dd').textContent=value;
    const link=document.querySelector('#caseLink');
    link.href=item.url;
    link.textContent=item.name+'에서 체험';
    stageButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn===button)));
  }));
  display('all');
})();
