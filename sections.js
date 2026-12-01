/* Разделы «Нового горизонта»: публикации, улики, коды и досье. */
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isAdmin = () => typeof outrideIsAdmin !== 'undefined' && !!outrideIsAdmin;
  const loggedIn = () => typeof currentUser !== 'undefined' && !!currentUser;
  const nick = () => typeof currentNickname !== 'undefined' ? currentNickname : 'УЧАСТНИК';
  const db = () => supabaseClient;
  const date = (v) => v ? new Date(v).toLocaleDateString('ru-RU') : '';
  const notify = (msg) => alert(msg);
  const safeImage = (url) => {
    try { const u = new URL(url); return ['https:','http:'].includes(u.protocol) ? u.href : ''; }
    catch { return ''; }
  };
  const imagesMarkup = (urls) => (Array.isArray(urls) ? urls : []).map(url => {
    const safe = safeImage(url);
    return safe ? `<img src="${esc(safe)}" alt="Изображение к материалу" loading="lazy">` : '';
  }).join('');
  const mediaMarkup = (urls) => (Array.isArray(urls) ? urls : []).map(url => {
    const safe = safeImage(url); if (!safe) return '';
    const path = new URL(safe).pathname.toLowerCase();
    if (/\.(mp4|webm|mov|m4v|ogv)$/.test(path)) return `<video controls preload="metadata" src="${esc(safe)}"></video>`;
    if (/\.(mp3|wav|ogg|m4a|aac|flac)$/.test(path)) return `<audio controls preload="metadata" src="${esc(safe)}"></audio>`;
    return '';
  }).join('');

  async function uploadFiles(files, mode='image') {
    const urls = [];
    for (const file of Array.from(files || [])) {
      const image = file.type.startsWith('image/');
      const audio = file.type.startsWith('audio/');
      const video = file.type.startsWith('video/');
      if (mode === 'image' && !image) throw new Error('Выбери изображения.');
      if (mode === 'media' && !(audio || video)) throw new Error('Можно загружать только аудио- и видеофайлы.');
      const max = image ? 5 : 50;
      if (file.size > max * 1024 * 1024) throw new Error(`Размер файла не должен превышать ${max} МБ.`);
      const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g,'') || 'bin';
      const path = `${currentUser.id}/sections/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const { error } = await db().storage.from('nh-article-media').upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      urls.push(db().storage.from('nh-article-media').getPublicUrl(path).data.publicUrl);
    }
    return urls;
  }

  function adminTools() {
    if (!isAdmin()) return '';
    return '<div class="nh-admin-tools"><button data-nh-admin="news">+ НОВОСТЬ</button><button data-nh-admin="info">ИЗМЕНИТЬ ИНФОРМАЦИЮ</button><button data-nh-admin="crew">+ ПЕРСОНАЖ</button><button data-nh-admin="code">+ КОД И ДОСЬЕ</button></div>';
  }

  async function loadNews(target, limit) {
    if (!target) return;
    const { data, error } = await db().from('nh_news').select('*').order('created_at',{ascending:false}).limit(limit || 100);
    if (error) { target.innerHTML = '<p>НОВОСТИ ПОКА НЕДОСТУПНЫ. ПРОВЕРЬ SQL.</p>'; return; }
    target.innerHTML = adminTools() + ((data||[]).map(n => `
      <article class="nh-news-card" data-news-id="${esc(n.id)}">
        ${imagesMarkup(n.image_urls)}
        <small>${date(n.created_at)}</small><h3>${esc(n.title)}</h3>
        <p>${esc(n.excerpt || n.body)}</p>
        <details><summary>ЧИТАТЬ ПОЛНОСТЬЮ</summary><p>${esc(n.body).replace(/\n/g,'<br>')}</p></details>
        ${isAdmin()?`<div class="nh-card-actions"><button data-nh-edit-news="${esc(n.id)}">РЕДАКТИРОВАТЬ</button><button data-nh-delete-news="${esc(n.id)}">УДАЛИТЬ</button></div>`:''}
      </article>`).join('') || '<p>ПОКА НЕТ ВЕСТЕЙ</p>');
  }

  async function loadCrew() {
    const host=$('#nhCrewGrid'); if(!host)return;
    const {data,error}=await db().from('nh_crew').select('*').order('sort_order');
    if(error){host.textContent='НЕ УДАЛОСЬ ЗАГРУЗИТЬ ЭКИПАЖ. ПРОВЕРЬ SQL.';return;}
    host.innerHTML=adminTools()+((data||[]).map(c=>`<article class="nh-crew-card">${c.image_url?`<img src="${esc(safeImage(c.image_url))}" alt="${esc(c.name)}">`:''}<h3>${esc(c.name)}</h3><p>РОСТ: ${esc(c.height||'—')}<br>ВЕС: ${esc(c.weight||'—')}<br>РОД ДЕЯТЕЛЬНОСТИ: ${esc(c.role||'—')}</p>${c.song_url?`<audio controls src="${esc(safeImage(c.song_url))}"></audio>`:''}${isAdmin()?`<button data-nh-delete-crew="${esc(c.id)}">УДАЛИТЬ</button>`:''}</article>`).join('')||'<p>ПЕРСОНАЖИ ПОКА НЕ ДОБАВЛЕНЫ.</p>');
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
    host.innerHTML=(data||[]).map(c=>`
      <article class="nh-clue-card">
        <small>${c.dossier_id?'РАСКРЫТОЕ ДОСЬЕ':'УЛИКА'} · ${date(c.created_at)}</small>
        <h3>${esc(c.title)}</h3><p>${esc(c.body).replace(/\n/g,'<br>')}</p>
        ${imagesMarkup(c.image_urls)}
        ${mediaMarkup(c.media_urls)}
        <small>${esc(c.author_nickname||'АРХИВ')}</small>
        ${isAdmin()?`<div class="nh-card-actions"><button data-nh-edit-clue="${esc(c.id)}">РЕДАКТИРОВАТЬ</button><button data-nh-delete-clue="${esc(c.id)}">УДАЛИТЬ</button></div>`:''}
      </article>`).join('')||'<p>УЛИК ПОКА НЕТ.</p>';
    const add = $('#nhAddClue');
    if (add) add.hidden = !loggedIn();
  }

  async function loadHome(){
    const host=$('#nhHomeNews');if(!host)return;
    const {data,error}=await db().from('nh_news').select('id,title,excerpt,body,created_at,image_urls').order('created_at',{ascending:false}).limit(3);
    host.innerHTML='<div class="nh-home-head"><b>ПОСЛЕДНИЕ ВЕСТИ</b><span>LV–01 / LATEST</span></div>'+(error?'':(data||[]).map(n=>`<article class="nh-home-card">${imagesMarkup(n.image_urls)}<small>${date(n.created_at)}</small><h3>${esc(n.title)}</h3><p>${esc(n.excerpt||n.body).slice(0,170)}</p></article>`).join(''));
  }

  function openEditor({kind, row=null}) {
    if (kind !== 'clue' && !isAdmin()) return;
    if (kind === 'clue' && !loggedIn()) { $('#profileButton')?.click(); return; }
    let modal = $('#nhContentEditor');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'nhContentEditor';
      modal.className = 'nh-admin-editor';
      modal.hidden = true;
      modal.innerHTML = `<section class="nh-admin-editor-window" role="dialog" aria-modal="true">
        <h3 id="nhEditorHeading">НОВЫЙ МАТЕРИАЛ</h3>
        <form id="nhEditorForm">
          <label for="nhEditorTitle">НАЗВАНИЕ МАТЕРИАЛА</label><input id="nhEditorTitle" maxlength="160" required>
          <label for="nhEditorBody">ПОДРОБНОЕ ОПИСАНИЕ</label><textarea id="nhEditorBody" required></textarea>
          <label for="nhEditorImages">ФОТОГРАФИИ (ДО 8 ШТУК, ДО 5 МБ КАЖДАЯ)</label>
          <input id="nhEditorImages" type="file" accept="image/*" multiple>
          <div id="nhEditorMediaWrap"><label for="nhEditorMedia">АУДИО И ВИДЕО (ДО 50 МБ КАЖДЫЙ)</label>
          <input id="nhEditorMedia" type="file" accept="audio/*,video/mp4,video/webm,video/quicktime" multiple></div>
          <div class="nh-editor-preview" id="nhEditorPreview"></div>
          <div id="nhEditorCodeWrap" hidden><label for="nhEditorCode">КОД ДОСТУПА</label><input id="nhEditorCode" maxlength="80" autocomplete="off"></div>
          <p id="nhEditorStatus" aria-live="polite"></p>
          <div class="nh-admin-editor-actions"><button type="submit" id="nhEditorSave">СОХРАНИТЬ</button><button type="button" id="nhEditorCancel">ОТМЕНА</button></div>
        </form></section>`;
      document.body.append(modal);
      modal.querySelector('#nhEditorCancel').addEventListener('click', () => modal.hidden = true);
      modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
      const showPreview = () => {
        const preview = modal.querySelector('#nhEditorPreview'); preview.replaceChildren();
        Array.from(modal.querySelector('#nhEditorImages').files || []).slice(0,8).forEach(file => { const img=document.createElement('img'); img.src=URL.createObjectURL(file); preview.append(img); });
        Array.from(modal.querySelector('#nhEditorMedia').files || []).forEach(file => { const item=document.createElement('p'); item.textContent=(file.type.startsWith('video/')?'ВИДЕО: ':'АУДИО: ')+file.name; preview.append(item); });
      };
      modal.querySelector('#nhEditorImages').addEventListener('change', showPreview);
      modal.querySelector('#nhEditorMedia').addEventListener('change', showPreview);
      modal.querySelector('#nhEditorForm').addEventListener('submit', saveEditor);
    }
    modal.dataset.kind = kind;
    modal.dataset.id = row?.id || '';
    modal.dataset.existingImages = JSON.stringify(row?.image_urls || []);
    modal.dataset.existingMedia = JSON.stringify(row?.media_urls || []);
    modal.querySelector('#nhEditorHeading').textContent =
      kind === 'news' ? (row ? 'РЕДАКТИРОВАТЬ ВЕСТЬ' : 'НОВАЯ ВЕСТЬ') :
      kind === 'clue' ? (row ? 'АНКЕТА УЛИКИ — РЕДАКТИРОВАНИЕ' : 'АНКЕТА НОВОЙ УЛИКИ') : 'СОЗДАТЬ КОД И ДОСЬЕ';
    modal.querySelector('#nhEditorTitle').value = row?.title || '';
    modal.querySelector('#nhEditorBody').value = row?.body || '';
    modal.querySelector('#nhEditorCodeWrap').hidden = kind !== 'code';
    modal.querySelector('#nhEditorMediaWrap').hidden = kind === 'news';
    modal.querySelector('#nhEditorCode').value = '';
    modal.querySelector('#nhEditorImages').value = '';
    modal.querySelector('#nhEditorMedia').value = '';
    modal.querySelector('#nhEditorPreview').replaceChildren();
    (row?.image_urls || []).forEach(url => {
      const safe = safeImage(url); if (!safe) return;
      const img = document.createElement('img'); img.src = safe; modal.querySelector('#nhEditorPreview').append(img);
    });
    modal.querySelector('#nhEditorStatus').textContent = (row?.image_urls?.length || row?.media_urls?.length) ? 'ТЕКУЩИЕ ФАЙЛЫ СОХРАНЯТСЯ. НОВЫЕ МОЖНО ДОБАВИТЬ НИЖЕ.' : '';
    (row?.media_urls || []).forEach(url => { const item=document.createElement('p'); item.textContent='УЖЕ ПРИКРЕПЛЁН МЕДИАФАЙЛ: '+url.split('/').pop(); modal.querySelector('#nhEditorPreview').append(item); });
    modal.hidden = false;
  }

  async function saveEditor(event) {
    event.preventDefault();
    const modal = $('#nhContentEditor');
    const kind = modal.dataset.kind;
    if (kind !== 'clue' && !isAdmin()) return;
    if (kind === 'clue' && !loggedIn()) return;
    const title = $('#nhEditorTitle').value.trim();
    const body = $('#nhEditorBody').value.trim();
    const code = $('#nhEditorCode').value.trim();
    const files = Array.from($('#nhEditorImages').files || []);
    const mediaFiles = Array.from($('#nhEditorMedia').files || []);
    const status = $('#nhEditorStatus');
    const save = $('#nhEditorSave');
    if (!title || !body) { status.textContent = 'ЗАПОЛНИ ЗАГОЛОВОК И ТЕКСТ.'; return; }
    if (files.length > 8) { status.textContent = 'МОЖНО ДОБАВИТЬ НЕ БОЛЕЕ 8 ФОТО.'; return; }
    if (kind === 'code' && code.length < 3) { status.textContent = 'КОД ДОЛЖЕН СОДЕРЖАТЬ НЕ МЕНЕЕ 3 СИМВОЛОВ.'; return; }
    save.disabled = true; status.textContent = 'СОХРАНЕНИЕ...';
    try {
      const oldImages = JSON.parse(modal.dataset.existingImages || '[]');
      const image_urls = [...oldImages, ...await uploadFiles(files, 'image')];
      const oldMedia = JSON.parse(modal.dataset.existingMedia || '[]');
      const media_urls = kind === 'news' ? [] : [...oldMedia, ...await uploadFiles(mediaFiles, 'media')];
      if (kind === 'news') {
        const payload = {title, body, excerpt: body.slice(0,180), image_urls};
        const q = modal.dataset.id
          ? db().from('nh_news').update(payload).eq('id',modal.dataset.id)
          : db().from('nh_news').insert({...payload,author_id:currentUser.id});
        const {error} = await q; if (error) throw error;
        await Promise.all([loadNews($('#nhNewsGrid')),loadHome()]);
      } else if (kind === 'clue') {
        const payload = {title,body,image_urls,media_urls};
        const q = modal.dataset.id
          ? db().from('nh_clues').update(payload).eq('id',modal.dataset.id)
          : db().from('nh_clues').insert({...payload,author_id:currentUser.id,author_nickname:nick()});
        const {error} = await q; if (error) throw error;
        await loadClues();
      } else if (kind === 'code') {
        const {error} = await db().rpc('nh_admin_create_code',{
          p_code:code,p_title:title,p_body:body,p_image_urls:image_urls,p_media_urls:media_urls
        });
        if (error) throw error;
        status.textContent = `КОД СОЗДАН: ${code}. СОХРАНИ ЕГО — ОН БУДЕТ ИСПОЛЬЗОВАН ОДИН РАЗ.`;
        modal.querySelector('#nhEditorForm').reset();
        modal.dataset.existingImages = '[]';
        modal.dataset.existingMedia = '[]';
        modal.querySelector('#nhEditorPreview').replaceChildren();
        return;
      }
      modal.hidden = true;
    } catch (error) {
      console.error(error);
      status.textContent = 'ОШИБКА: ' + (error.message || 'не удалось сохранить материал');
    } finally { save.disabled = false; }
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

  document.addEventListener('click',async e=>{
    const a=e.target.closest('[data-nh-admin]');
    if(a){if(a.dataset.nhAdmin==='news')openEditor({kind:'news'});if(a.dataset.nhAdmin==='info')saveInfo();if(a.dataset.nhAdmin==='crew')saveCrew();if(a.dataset.nhAdmin==='code')openEditor({kind:'code'});}
    const en=e.target.closest('[data-nh-edit-news]');
    if(en&&isAdmin()){const {data}=await db().from('nh_news').select('*').eq('id',en.dataset.nhEditNews).single();if(data)openEditor({kind:'news',row:data});}
    const dn=e.target.closest('[data-nh-delete-news]');
    if(dn&&isAdmin()&&confirm('УДАЛИТЬ ВЕСТЬ?')){const {error}=await db().from('nh_news').delete().eq('id',dn.dataset.nhDeleteNews);if(error)notify(error.message);else{loadNews($('#nhNewsGrid'));loadHome();}}
    const enC=e.target.closest('[data-nh-edit-clue]');
    if(enC&&isAdmin()){const {data}=await db().from('nh_clues').select('*').eq('id',enC.dataset.nhEditClue).single();if(data)openEditor({kind:'clue',row:data});}
    const dnC=e.target.closest('[data-nh-delete-clue]');
    if(dnC&&isAdmin()&&confirm('УДАЛИТЬ УЛИКУ ИЛИ ДОСЬЕ?')){const {error}=await db().from('nh_clues').delete().eq('id',dnC.dataset.nhDeleteClue);if(error)notify(error.message);else loadClues();}
    const dc=e.target.closest('[data-nh-delete-crew]');
    if(dc&&isAdmin()&&confirm('УДАЛИТЬ ПЕРСОНАЖА?')){const {error}=await db().from('nh_crew').delete().eq('id',dc.dataset.nhDeleteCrew);if(error)notify(error.message);else loadCrew();}
  });

  $('#nhAddClue')?.addEventListener('click',()=>openEditor({kind:'clue'}));
  $('#nhCodeForm')?.addEventListener('submit',async e=>{
    e.preventDefault();const input=$('#nhAccessCode');const out=$('#nhCodeResult');const code=input.value.trim();if(!code)return;
    if(!loggedIn()){out.textContent='ТРЕБУЕТСЯ ВХОД В АККАУНТ.';return;}
    out.textContent='> VERIFYING...';const {data,error}=await db().rpc('nh_redeem_code',{p_code:code});
    if(error||!data?.ok){out.innerHTML='<span class="nh-error">ОШИБКА СИСТЕМЫ ♡</span>';input.value='';return;}
    out.textContent='> ACCESS GRANTED. ДОСЬЕ ДОБАВЛЕНО В РАЗДЕЛ «УЛИКИ».';input.value='';loadClues();
  });
  const keys='1234567890QWERTYUIOPASDFGHJKLZXCVBNM';$('#nhFakeKeys')?.insertAdjacentHTML('beforeend',keys.split('').map(k=>`<span>${k}</span>`).join('')+'<span>SPACE</span><span>↵</span>');
  window.nhLoadSection=(page)=>{if(page==='home')loadHome();if(page==='info')loadInfo();if(page==='crew')loadCrew();if(page==='news')loadNews($('#nhNewsGrid'));if(page==='clues')loadClues();};
  window.addEventListener('load',()=>{loadHome();loadClues();});
  window.addEventListener('nh-auth-changed',()=>loadClues());
})();
