(() => {
  const items = window.portfolioCatalog.filter(item=>item.id!=='hub');
  const groups = window.portfolioGroups;
  const store = 'mph.portfolio.v1.hub.preferences';
  const colors = {career:'#5967a8',swim:'#278c9c',planning:'#426e55',travel:'#9b6b38'};
  const initial = () => ({favorites:['calendar','lessons'],list:false});
  function load() {
    try {
      const value=JSON.parse(localStorage.getItem(store));
      if (value && Array.isArray(value.favorites)) return {favorites:value.favorites.filter(id=>items.some(i=>i.id===id)),list:value.list===true};
    } catch {}
    return initial();
  }
  let pref=load(), view='all';
  function save() {
    try { localStorage.setItem(store,JSON.stringify(pref)); }
    catch { $('#pageDescription').textContent='현재 브라우저의 저장 공간을 사용할 수 없어 설정이 이 탭에서만 유지됩니다.'; }
  }
  function closeMenu() {
    $('#sidebar').classList.remove('mobile-open');
    $('#mobileMenu').setAttribute('aria-expanded','false');
  }
  function showList() {
    $('#toolFrame').removeAttribute('src');
    $('#preview').classList.add('hidden');$('#workspace').classList.remove('hidden');
  }
  function render(){
    const label=view==='all'?'모든 도구':view==='favorites'?'즐겨찾기':groups[view];
    $('#breadcrumbTitle').textContent=label;
    $('#pageTitle').textContent=view==='all'?'나의 도구를, 한곳에서.':label;
    $('#allCount').textContent=items.length;$('#favoriteCount').textContent=pref.favorites.length;
    $('#favoriteStat').innerHTML=pref.favorites.length+'<small>개</small>';
    $('#projectNav').innerHTML=Object.keys(colors).map(id=>'<button class="nav-button project-button" data-view="'+id+'"><span class="project-dot" style="--project-color:'+colors[id]+'"></span>'+groups[id]+'<span class="nav-count">'+items.filter(i=>i.group===id).length+'</span></button>').join('');
    for(const btn of $$('[data-view]')) btn.classList.toggle('active',btn.dataset.view===view);
    const query=$('#searchInput').value.toLowerCase().trim();
    const subset=items.filter(i=>(view==='all'||view==='favorites'&&pref.favorites.includes(i.id)||view===i.group)&&[i.name,groups[i.group],i.features,i.solution].join(' ').toLowerCase().includes(query));
    if($('#sortSelect').value==='name')subset.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
    $('#listTitle').textContent=label+' · '+subset.length;
    $('#toolGrid').classList.toggle('list-layout',pref.list);
    $('#layoutButton').innerHTML=icon(pref.list?'grid':'list');
    $('#layoutButton').setAttribute('aria-label',pref.list?'카드 보기로 전환':'목록 보기로 전환');
    $('#toolGrid').innerHTML=subset.map(i=>{
      const fav=pref.favorites.includes(i.id);
      return '<article class="tool-card" style="--project-color:'+colors[i.group]+'"><div class="card-top"><span class="tool-symbol">'+icon('code')+'</span><span class="project-tag">'+groups[i.group]+'</span><button class="icon-button favorite-button '+(fav?'is-favorite':'')+'" data-fav="'+i.id+'" aria-label="'+esc(i.name)+' 즐겨찾기" aria-pressed="'+fav+'">'+icon('star')+'</button></div><div class="card-body"><button class="tool-name" data-open="'+i.id+'">'+esc(i.name)+'</button><p class="tool-description">'+esc(i.features)+'</p></div><div class="card-bottom"><button class="text-button launch-button" data-open="'+i.id+'">도구 열기</button><a href="../'+i.url+'" class="icon-button" target="_blank" rel="noopener" aria-label="'+esc(i.name)+' 새 창">'+icon('external')+'</a></div></article>';
    }).join('');
    $('#emptyState').classList.toggle('hidden',subset.length>0);
  }
  function route() {
    const hash=decodeURIComponent(location.hash.slice(1));
    const tool=hash.startsWith('open/') && items.find(i=>i.id===hash.slice(5));
    closeMenu();
    if(tool){
      $('#workspace').classList.add('hidden');$('#preview').classList.remove('hidden');
      $('#previewTitle').textContent=tool.name;$('#previewPath').textContent=groups[tool.group];
      $('#toolFrame').title=tool.name;$('#toolFrame').src='../'+tool.url;$('#previewNewWindow').href='../'+tool.url;
      $('#breadcrumbTitle').textContent=tool.name;window.scrollTo(0,0);
    }else{
      view=['all','favorites',...Object.keys(colors)].includes(hash)?hash:'all';
      showList();render();
    }
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b){if(!e.target.closest('.sidebar'))closeMenu();return;}
    if(b.dataset.view){location.hash=b.dataset.view;closeMenu();}
    if(b.dataset.open)location.hash='open/'+b.dataset.open;
    if(b.dataset.fav){const id=b.dataset.fav;pref.favorites=pref.favorites.includes(id)?pref.favorites.filter(x=>x!==id):[...pref.favorites,id];save();render();$('#toolGrid [data-fav="'+id+'"]')?.focus();}
  });
  $('#layoutButton').onclick=()=>{pref.list=!pref.list;save();render();};
  $('#searchInput').oninput=render;$('#sortSelect').onchange=render;
  $('#mobileMenu').onclick=()=>{const open=$('#sidebar').classList.toggle('mobile-open');$('#mobileMenu').setAttribute('aria-expanded',String(open));};
  $('#backToTools').onclick=()=>location.hash=view;
  $('#resetHub').onclick=()=>{if(confirm('허브의 즐겨찾기와 보기 방식을 초기화할까요?')){pref=initial();save();render();}};
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu();});
  window.addEventListener('storage',e=>{if(e.key===store){pref=load();if($('#preview').classList.contains('hidden'))render();}});
  window.addEventListener('hashchange',route);hydrateIcons();route();
})();