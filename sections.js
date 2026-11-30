/* Дополнительные разделы «Нового горизонта». Работают на отдельной схеме nh_*. */
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isAdmin = () => typeof outrideIsAdmin !== 'undefined' && !!outrideIsAdmin;
  const loggedIn = () => typeof currentUser !== 'undefined' && !!currentUser;
  const nick = () => typeof currentNickname !== 'undefined' ? currentNickname : 'УЧАСТНИК';
  const db = () => supabaseClient;
  const date = (v) => v ? new Date(v).toLocaleDateString('ru-RU') : '';
  const notify = (msg) => alert(msg);

  function adminTools() {
    if (!isAdmin()) return '';
    return '<div class="nh-admin-tools"><button data-nh-admin="news">+ НОВОСТЬ</button><button data-nh-admin="info">ИЗМЕНИТЬ ИНФОРМАЦИЮ</button><button data-nh-admin="crew">+ ПЕРСОНАЖ</button><button data-nh-admin="code">+ КОД И ДОСЬЕ</button></div>';
  }
  async function loadNews(target, limit) {
    const { data, error } = await db().from('nh_news').select('*').order('created_at',{ascending:false}).limit(limit || 100);
    if (error) { target.innerHTML = '<p>НОВОСТИ ПОКА НЕДОСТУПНЫ. ПРОВЕРЬ SQL.</p>'; return; }
    target.innerHTML = adminTools() + ((data||[]).map(n => `<article class="nh-news-card">${n.image_urls?.[0]?`<img src="${esc(n.image_urls[0])}" alt="">`:''}<small>${date(n.created_at)}</small><h3>${esc(n.title)}</h3><p>${esc(n.excerpt || n.body)}</p><details><summary>ЧИТАТЬ ПОЛНОСТЬЮ</summary><p>${esc(n.body).replace(/\n/g,'<br>')}</p></details>${isAdmin()?`<button data-nh-delete-news="${esc(n.id)}">УДАЛИТЬ</button>`:''}</article>`).join('') || '<p>ПЕРЕДАЧ ПОКА НЕТ.</p>');
  }
  async function loadCrew() {
    const host=$('#nhCrewGrid'); if(!host)return;
    const {data,error}=await db().from('nh_crew').select('*').order('sort_order');
    if(error){host.textContent='НЕ УДАЛОСЬ ЗАГРУЗИТЬ ЭКИПАЖ. ПРОВЕРЬ SQL.';return;}
    host.innerHTML=adminTools()+((data||[]).map(c=>`<article class="nh-crew-card">${c.image_url?`<img src="${esc(c.image_url)}" alt="${esc(c.name)}">`:''}<h3>${esc(c.name)}</h3><p>РОСТ: ${esc(c.height||'—')}<br>ВЕС: ${esc(c.weight||'—')}<br>РОД ДЕЯТЕЛЬНОСТИ: ${esc(c.role||'—')}</p>${c.song_url?`<audio controls src="${esc(c.song_url)}"></audio>`:''}${isAdmin()?`<button data-nh-delete-crew="${esc(c.id)}">УДАЛИТЬ</button>`:''}</article>`).join('')||'<p>ПЕРСОНАЖИ ПОКА НЕ ДОБАВЛЕНЫ.</p>');
  }
  async function loadInfo(){
    const host=$('#nhInfoContent'); if(!host)return;
    const {data,error}=await db().from('nh_pages').select('*').eq('slug','info').maybeSingle();
    host.innerHTML=adminTools()+(error?'НЕ УДАЛОСЬ ЗАГРУЗИТЬ ИНФОРМАЦИЮ.':(data?.body||'ИНФОРМАЦИЯ ПОКА НЕ ДОБАВЛЕНА.'));
  }
  async function loadClues(){
    const host=$('#nhCluesList');if(!host)return;
    const {data,error}=await db().from('nh_clues').select('*').order('created_at',{ascending:false});
    if(error){host.textContent='НЕ УДАЛОСЬ ЗАГРУЗИТЬ УЛИКИ. ПРОВЕРЬ SQL.';return;}
    host.innerHTML=(data||[]).map(c=>`<article class="nh-clue-card"><small>${c.dossier_id?'РАСКРЫТОЕ ДОСЬЕ':'УЛИКА'} · ${date(c.created_at)}</small><h3>${esc(c.title)}</h3><p>${esc(c.body).replace(/\n/g,'<br>')}</p><small>${esc(c.author_nickname||'АРХИВ')}</small></article>`).join('')||'<p>УЛИК ПОКА НЕТ.</p>';
  }
  async function loadHome(){
    const host=$('#nhHomeNews');if(!host)return;
    const {data,error}=await db().from('nh_news').select('id,title,excerpt,body,created_at,image_urls').order('created_at',{ascending:false}).limit(3);
    host.innerHTML='<div class="nh-home-head"><b>ПОСЛЕДНИЕ НОВОСТИ</b><span>LV–01 / LATEST</span></div>'+(error?'':(data||[]).map(n=>`<article class="nh-home-card">${n.image_urls?.[0]?`<img src="${esc(n.image_urls[0])}" alt="">`:''}<small>${date(n.created_at)}</small><h3>${esc(n.title)}</h3><p>${esc(n.excerpt||n.body).slice(0,170)}</p></article>`).join('')||'<p>ОЖИДАНИЕ ПЕРВОЙ ПЕРЕДАЧИ...</p>');
  }
  async function saveNews(){
    if(!isAdmin())return notify('ТОЛЬКО АДМИНИСТРАТОР МОЖЕТ ПУБЛИКОВАТЬ НОВОСТИ.');
    const title=prompt('ЗАГОЛОВОК НОВОСТИ');if(!title?.trim())return;
    const body=prompt('ТЕКСТ НОВОСТИ');if(!body?.trim())return;
    const excerpt=body.trim().slice(0,180);
    const {error}=await db().from('nh_news').insert({author_id:currentUser.id,title:title.trim(),body:body.trim(),excerpt,image_urls:[]});
    if(error)return notify('ОШИБКА: '+error.message);
    await loadNews($('#nhNewsGrid'));await loadHome();
  }
  async function saveInfo(){
    if(!isAdmin())return;
    const {data}=await db().from('nh_pages').select('body').eq('slug','info').maybeSingle();
    const body=prompt('HTML/ТЕКСТ ИНФОРМАЦИОННОЙ СТРАНИЦЫ',data?.body||'');if(body===null)return;
    const {error}=await db().from('nh_pages').upsert({slug:'info',title:'Информация',body,updated_by:currentUser.id},{onConflict:'slug'});
    if(error)notify('ОШИБКА: '+error.message);else loadInfo();
  }
  async function saveCrew(){
    if(!isAdmin())return;
    const name=prompt('ИМЯ ПЕРСОНАЖА');if(!name?.trim())return;
    const role=prompt('РОД ДЕЯТЕЛЬНОСТИ')||'';const height=prompt('РОСТ')||'';const weight=prompt('ВЕС')||'';const image_url=prompt('URL ПОРТРЕТА (можно оставить пустым)')||'';const song_url=prompt('URL АУДИО (можно оставить пустым)')||'';
    const {error}=await db().from('nh_crew').insert({name:name.trim(),role,height,weight,image_url,song_url});if(error)notify('ОШИБКА: '+error.message);else loadCrew();
  }
  async function createCode(){
    if(!isAdmin())return;
    const code=prompt('НОВЫЙ КОД ДОСТУПА');if(!code?.trim())return;
    const title=prompt('НАЗВАНИЕ ДОСЬЕ');if(!title?.trim())return;
    const body=prompt('СОДЕРЖИМОЕ ДОСЬЕ');if(!body?.trim())return;
    const {error}=await db().rpc('nh_admin_create_code',{p_code:code.trim(),p_title:title.trim(),p_body:body.trim()});
    notify(error?'ОШИБКА: '+error.message:'КОД СОЗДАН. СОХРАНИ ЕГО: '+code.trim());
  }
  document.addEventListener('click',async e=>{
    const a=e.target.closest('[data-nh-admin]');if(a){if(a.dataset.nhAdmin==='news')saveNews();if(a.dataset.nhAdmin==='info')saveInfo();if(a.dataset.nhAdmin==='crew')saveCrew();if(a.dataset.nhAdmin==='code')createCode();}
    const dn=e.target.closest('[data-nh-delete-news]');if(dn&&isAdmin()&&confirm('УДАЛИТЬ НОВОСТЬ?')){await db().from('nh_news').delete().eq('id',dn.dataset.nhDeleteNews);loadNews($('#nhNewsGrid'));loadHome();}
    const dc=e.target.closest('[data-nh-delete-crew]');if(dc&&isAdmin()&&confirm('УДАЛИТЬ ПЕРСОНАЖА?')){await db().from('nh_crew').delete().eq('id',dc.dataset.nhDeleteCrew);loadCrew();}
  });
  $('#nhAddClue')?.addEventListener('click',async()=>{
    if(!loggedIn()){document.querySelector('#profileButton')?.click();return;}
    const title=prompt('НАЗВАНИЕ УЛИКИ');if(!title?.trim())return;const body=prompt('ОПИСАНИЕ УЛИКИ');if(!body?.trim())return;
    const {error}=await db().from('nh_clues').insert({title:title.trim(),body:body.trim(),author_id:currentUser.id,author_nickname:nick()});if(error)notify('ОШИБКА: '+error.message);else loadClues();
  });
  $('#nhCodeForm')?.addEventListener('submit',async e=>{
    e.preventDefault();const input=$('#nhAccessCode');const out=$('#nhCodeResult');const code=input.value.trim();if(!code)return;
    if(!loggedIn()){out.textContent='ТРЕБУЕТСЯ ВХОД В АККАУНТ.';return;}
    out.textContent='> VERIFYING...';const {data,error}=await db().rpc('nh_redeem_code',{p_code:code});
    if(error||!data?.ok){out.innerHTML='<span class="nh-error">ОШИБКА СИСТЕМЫ ♡</span>';input.value='';return;}
    out.textContent='> ACCESS GRANTED. ДОСЬЕ ДОБАВЛЕНО В РАЗДЕЛ «УЛИКИ».';input.value='';loadClues();
  });
  const keys='1234567890QWERTYUIOPASDFGHJKLZXCVBNM';$('#nhFakeKeys')?.insertAdjacentHTML('beforeend',keys.split('').map(k=>`<span>${k}</span>`).join('')+'<span>SPACE</span><span>↵</span>');
  window.nhLoadSection=(page)=>{if(page==='home')loadHome();if(page==='info')loadInfo();if(page==='crew')loadCrew();if(page==='news')loadNews($('#nhNewsGrid'));if(page==='clues')loadClues();};
  window.addEventListener('load',()=>{loadHome();});
})();
