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

  // Проверка кода подключается сразу, отдельно от остальной логики разделов.
  // Обрабатываем и клик по кнопке, и Enter в поле ввода.
  let codeCheckInFlight = false;
  const setConsoleScreenStatus = (status) => {
    const screenStatus = $('#nhConsoleScreenStatus');
    if (screenStatus) screenStatus.textContent = status;
  };
  async function submitAccessCode(event) {
    event?.preventDefault();
    if (codeCheckInFlight) return;
    const input = $('#nhAccessCode');
    const out = $('#nhCodeResult');
    if (!input || !out) return;
    const code = input.value.trim();
    if (!code) {
      out.textContent = '> ВВЕДИ КОД ДОСТУПА.';
      setConsoleScreenStatus('INPUT REQUIRED');
      input.focus();
      return;
    }
    if (!loggedIn()) {
      out.textContent = '> СНАЧАЛА ВОЙДИ В СВОЙ АККАУНТ.';
      setConsoleScreenStatus('AUTH REQUIRED');
      return;
    }
    codeCheckInFlight = true;
    const button = $('#nhCodeForm button[type="submit"]');
    if (button) { button.disabled = true; button.textContent = 'ПРОВЕРКА...'; }
    $('#nhCodeKeyboard')?.querySelectorAll('button').forEach(key => { key.disabled = true; });
    out.textContent = '> VERIFYING...';
    setConsoleScreenStatus('VERIFYING');
    try {
      const client = db();
      if (!client || typeof client.rpc !== 'function') throw new Error('Не удалось подключиться к Supabase.');
      const { data, error } = await client.rpc('nh_redeem_code', { p_code: code });
      if (error) throw error;
      if (!data || data.ok !== true) {
        out.textContent = '> КОД НЕ ПРИНЯТ. ПРОВЕРЬ ЕГО И ПОПРОБУЙ ЕЩЁ РАЗ.';
        setConsoleScreenStatus('ACCESS DENIED');
        return;
      }
      out.textContent = '> ACCESS GRANTED. ДОСЬЕ ДОБАВЛЕНО В РАЗДЕЛ «УЛИКИ».';
      setConsoleScreenStatus('ACCESS GRANTED');
      input.value = '';
      await loadClues();
    } catch (error) {
      console.error('Ошибка проверки кода доступа:', error);
      out.textContent = '> ОШИБКА ПРОВЕРКИ: ' + (error?.message || 'неизвестная ошибка');
      setConsoleScreenStatus('CONNECTION ERROR');
    } finally {
      codeCheckInFlight = false;
      if (button) { button.disabled = false; button.textContent = 'EXECUTE ↵'; }
      $('#nhCodeKeyboard')?.querySelectorAll('button').forEach(key => { key.disabled = false; });
    }
  }
  const codeForm = $('#nhCodeForm');
  if (codeForm) {
    codeForm.addEventListener('submit', submitAccessCode);
  }

  const codeKeyboard = $('#nhCodeKeyboard');
  if (codeKeyboard && codeForm) {
    const letterKeys = (letters) => Array.from(letters, value => ({label:value,value}));
    const rows = [
      letterKeys('1234567890'),
      letterKeys('QWERTYUIOP'),
      letterKeys('ASDFGHJKL'),
      [
        {label:'SHIFT',action:'shift'},
        ...letterKeys('ZXCVBNM'),
        {label:'⌫',action:'backspace',ariaLabel:'Удалить символ'}
      ],
      [
        {label:'-',value:'-'},{label:'_',value:'_'},{label:'SPACE',action:'space'},
        {label:'.',value:'.'},{label:'CLR',action:'clear',ariaLabel:'Очистить код'},
        {label:'ENTER ↵',action:'submit'}
      ]
    ];
    let lowerCase = false;
    rows.forEach(keys => {
      const row = document.createElement('div');
      row.className = 'nh-code-key-row';
      keys.forEach(key => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'nh-code-key';
        button.textContent = key.label;
        if (key.value !== undefined) button.dataset.codeValue = key.value;
        if (key.action) button.dataset.codeAction = key.action;
        if (/^[A-Z]$/.test(key.value || '')) button.dataset.codeLetter = key.value;
        if (key.ariaLabel) button.setAttribute('aria-label', key.ariaLabel);
        if (key.action === 'shift') button.setAttribute('aria-pressed', 'false');
        row.appendChild(button);
      });
      codeKeyboard.appendChild(row);
    });
    codeKeyboard.addEventListener('click', event => {
      const button = event.target.closest('.nh-code-key');
      if (!button || button.disabled) return;
      const input = $('#nhAccessCode');
      const action = button.dataset.codeAction;
      if (action === 'shift') {
        lowerCase = !lowerCase;
        button.classList.toggle('is-active', lowerCase);
        button.setAttribute('aria-pressed', String(lowerCase));
        codeKeyboard.querySelectorAll('[data-code-letter]').forEach(letter => {
          letter.textContent = lowerCase ? letter.dataset.codeLetter.toLowerCase() : letter.dataset.codeLetter;
        });
        input.focus();
        return;
      }
      if (action === 'submit') {
        codeForm.requestSubmit();
        return;
      }
      if (action === 'clear') {
        input.value = '';
        input.focus();
        return;
      }

      let start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      if (action === 'backspace' && start === end && start > 0) start--;
      if (action === 'backspace') {
        input.setRangeText('', start, end, 'end');
      } else {
        const value = action === 'space' ? ' ' : button.dataset.codeValue;
        if (!value) return;
        const insertedValue = lowerCase && /^[A-Z]$/.test(value) ? value.toLowerCase() : value;
        if (input.maxLength > 0 && input.value.length - (end - start) + insertedValue.length > input.maxLength) return;
        input.setRangeText(insertedValue, start, end, 'end');
      }
      input.focus();
    });
  }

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
      <article class="nh-news-card nh-news-open" data-news-id="${esc(n.id)}" tabindex="0" role="button" aria-label="Открыть новость ${esc(n.title)}">
        ${imagesMarkup(n.image_urls)}${mediaMarkup(n.media_urls)}
        <small>${date(n.created_at)}</small><h3>${esc(n.title)}</h3>
        <p>${esc(n.excerpt || n.body)}</p>
        ${isAdmin()?`<div class="nh-card-actions"><button data-nh-edit-news="${esc(n.id)}">РЕДАКТИРОВАТЬ</button><button data-nh-delete-news="${esc(n.id)}">УДАЛИТЬ</button></div>`:''}
      </article>`).join('') || '<p>ПОКА НЕТ ВЕСТЕЙ</p>');
  }

  async function loadCrew() {
    const host=$('#nhCrewGrid'); if(!host)return;
    const {data,error}=await db().from('nh_crew').select('*').order('sort_order');
    if(error){host.textContent='НЕ УДАЛОСЬ ЗАГРУЗИТЬ ЭКИПАЖ. ПРОВЕРЬ SQL.';return;}
    host.innerHTML=adminTools()+((data||[]).map(c=>`<article class="nh-crew-card nh-character-card"><div class="nh-character-portrait">${c.image_url?`<img src="${esc(safeImage(c.image_url))}" alt="${esc(c.name)}">`:'<div class="nh-character-no-image">НЕТ ФОТО</div>'}</div><div class="nh-character-info"><small>ЛИЧНОЕ ДЕЛО / CHARACTER FILE</small><h3>${esc(c.name)}</h3><p><b>РОД ДЕЯТЕЛЬНОСТИ:</b> ${esc(c.role||'—')}<br><b>РОСТ:</b> ${esc(c.height||'—')}<br><b>ВЕС:</b> ${esc(c.weight||'—')}</p>${c.bio?`<div class="nh-character-bio">${esc(c.bio).replace(/\n/g,'<br>')}</div>`:''}${c.song_url?`<audio controls src="${esc(safeImage(c.song_url))}"></audio>`:''}${mediaMarkup(c.media_urls)}${isAdmin()?`<div class="nh-card-actions"><button data-nh-edit-crew="${esc(c.id)}">РЕДАКТИРОВАТЬ ДЕЛО</button><button data-nh-delete-crew="${esc(c.id)}">УДАЛИТЬ</button></div>`:''}</div></article>`).join('')||'<p>ПЕРСОНАЖИ ПОКА НЕ ДОБАВЛЕНЫ.</p>');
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
    const {data,error}=await db().from('nh_news').select('id,title,excerpt,body,created_at,image_urls,media_urls').order('created_at',{ascending:false}).limit(5);
    // Новости располагаются справа от окна чата в нижней сетке главной страницы.
    const lower=$('.lower'), paint=$('#paintWindow');
    if(lower && paint && host.parentElement!==lower) lower.insertBefore(host,paint.nextSibling);
    host.innerHTML='<div class="nh-home-head"><b>ПОСЛЕДНИЕ ВЕСТИ</b><span>LV–01 / LATEST</span></div>'+(error?'':(data||[]).map(n=>{const thumb=Array.isArray(n.image_urls)&&n.image_urls[0]?`<img class="nh-home-thumb" src="${esc(safeImage(n.image_urls[0]))}" alt="">`: '<span class="nh-home-thumb nh-home-no-thumb">LV</span>';const excerpt=String(n.excerpt||n.body||'').replace(/\s+/g,' ').slice(0,170);return `<article class="nh-home-card nh-news-open" data-news-id="${esc(n.id)}" tabindex="0" role="button"><div class="nh-home-thumb-wrap">${thumb}</div><div class="nh-home-card-copy"><small>${date(n.created_at)}</small><h3>${esc(n.title)}</h3><p>${esc(excerpt)}</p><span class="nh-home-read">ОТКРЫТЬ ВЕСТЬ →</span></div></article>`}).join(''));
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
          <div id="nhEditorTitleWrap"><label for="nhEditorTitle">НАЗВАНИЕ МАТЕРИАЛА</label><input id="nhEditorTitle" maxlength="160" required></div>
          <div id="nhEditorCharacterFields" hidden><label for="nhEditorRole">РОД ДЕЯТЕЛЬНОСТИ</label><input id="nhEditorRole" maxlength="160"><label for="nhEditorHeight">РОСТ</label><input id="nhEditorHeight" maxlength="40"><label for="nhEditorWeight">ВЕС</label><input id="nhEditorWeight" maxlength="40"></div>
          <div id="nhEditorBodyWrap"><label id="nhEditorBodyLabel" for="nhEditorBody">ПОДРОБНОЕ ОПИСАНИЕ</label>
          <div id="nhInfoToolbar" hidden class="nh-info-toolbar"><button type="button" data-cmd="bold"><b>Ж</b></button><button type="button" data-cmd="italic"><i>К</i></button><button type="button" data-cmd="underline"><u>Ч</u></button><button type="button" data-align="left">ВЛЕВО</button><button type="button" data-align="center">ЦЕНТР</button><button type="button" data-align="right">ВПРАВО</button><button type="button" data-cmd="insertUnorderedList">• СПИСОК</button><button type="button" data-cmd="insertOrderedList">1. СПИСОК</button><button type="button" data-block="h2">ЗАГОЛОВОК</button><button type="button" data-block="p">ОБЫЧНЫЙ ТЕКСТ</button><label class="nh-color-label" title="Цвет выделенного текста">ЦВЕТ ТЕКСТА <input id="nhInfoTextColor" type="color" value="#111111"></label><label class="nh-color-label" title="Цвет фона выделенного текста">ЦВЕТ ФОНА <input id="nhInfoTextBackground" type="color" value="#ffffff"></label><button type="button" id="nhInfoClearFormat">СБРОСИТЬ ФОРМАТ</button><button type="button" id="nhInfoInsertImage">+ КАРТИНКА</button><button type="button" id="nhInfoDeleteImage">УДАЛИТЬ КАРТИНКУ</button><label class="nh-caption-label">ПОДПИСЬ <input id="nhInfoImageCaption" type="text" maxlength="180" placeholder="Подпись к картинке"></label><label>РАЗМЕР <select id="nhInfoImageSize"><option value="25%">25%</option><option value="50%">50%</option><option value="75%">75%</option><option value="100%">100%</option></select></label><button type="button" data-image-align="left">ОБТЕКАНИЕ СЛЕВА</button><button type="button" data-image-align="center">ПО ЦЕНТРУ</button><button type="button" data-image-align="right">ОБТЕКАНИЕ СПРАВА</button><button type="button" id="nhInfoInsertMedia">+ АУДИО / ВИДЕО</button></div>
          <div id="nhInfoRichEditor" class="nh-info-rich-editor" contenteditable="true" hidden></div><textarea id="nhEditorBody"></textarea>
          <input id="nhInfoImageFile" type="file" accept="image/*" multiple hidden><input id="nhInfoMediaFile" type="file" accept="audio/*,video/*" multiple hidden></div>
          <label for="nhEditorImages">ФОТОГРАФИИ (ДО 8 ШТУК, ДО 5 МБ КАЖДАЯ)</label>
          <input id="nhEditorImages" type="file" accept="image/*" multiple>
          <div id="nhEditorMediaWrap"><label for="nhEditorMedia">АУДИО И ВИДЕО (ДО 50 МБ КАЖДЫЙ)</label>
          <input id="nhEditorMedia" type="file" accept="audio/*,video/*" multiple></div>
          <div class="nh-editor-preview" id="nhEditorPreview"></div>
          <div id="nhEditorCodeWrap" hidden><label for="nhEditorCode">КОД ДОСТУПА</label><input id="nhEditorCode" maxlength="80" autocomplete="off"></div>
          <p id="nhEditorStatus" aria-live="polite"></p>
          <div class="nh-admin-editor-actions"><button type="submit" id="nhEditorSave">СОХРАНИТЬ</button><button type="button" id="nhEditorCancel">ОТМЕНА</button></div>
        </form></section>`;
      document.body.append(modal);
      const rich = modal.querySelector('#nhInfoRichEditor');
      let selectedInfoImage = null;
      let savedInfoRange = null;
      const rememberInfoCaret = () => {
        const sel = window.getSelection();
        if (sel && sel.rangeCount && rich.contains(sel.anchorNode)) savedInfoRange = sel.getRangeAt(0).cloneRange();
      };
      const restoreInfoCaret = () => {
        rich.focus();
        const sel = window.getSelection();
        if (savedInfoRange && sel && rich.contains(savedInfoRange.startContainer)) {
          sel.removeAllRanges(); sel.addRange(savedInfoRange);
        }
      };
      const clearInfoCaretMarker = () => {
        const marker = rich.querySelector('[data-nh-info-caret-marker]');
        marker?.remove();
      };
      const captureInfoInsertionPoint = () => {
        clearInfoCaretMarker();
        restoreInfoCaret();
        let sel = window.getSelection();
        let range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
        if (!range || !rich.contains(range.startContainer)) {
          rich.append(document.createElement('p'));
          const p = rich.lastElementChild;
          range = document.createRange();
          range.selectNodeContents(p);
          range.collapse(false);
        }
        const marker = document.createElement('span');
        marker.dataset.nhInfoCaretMarker = 'true';
        marker.className = 'nh-info-caret-marker';
        marker.setAttribute('aria-hidden', 'true');
        range.insertNode(marker);
        const markerRange = document.createRange();
        markerRange.setStartAfter(marker);
        markerRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(markerRange);
        savedInfoRange = markerRange.cloneRange();
      };
      const finishInfoInsertion = () => {
        const marker = rich.querySelector('[data-nh-info-caret-marker]');
        if (!marker) { rememberInfoCaret(); return; }
        const range = document.createRange();
        range.setStartAfter(marker);
        range.collapse(true);
        marker.remove();
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        savedInfoRange = range.cloneRange();
      };
      const selectInfoImage = img => {
        if (selectedInfoImage) selectedInfoImage.classList.remove('nh-info-image-selected');
        selectedInfoImage = img || null;
        if (selectedInfoImage) {
          selectedInfoImage.classList.add('nh-info-image-selected');
          const figure = selectedInfoImage.closest('figure.nh-info-image-figure');
          const width = figure?.style.width || selectedInfoImage.style.width || '75%';
          const size = modal.querySelector('#nhInfoImageSize');
          size.value = ['25%','50%','75%','100%'].includes(width) ? width : '75%';
          const caption = figure?.querySelector(':scope > figcaption');
          modal.querySelector('#nhInfoImageCaption').value = caption?.textContent || '';
        }
      };
      const ensureTextParagraph = range => {
        let node = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
        const block = node?.closest?.('p,div,h1,h2,h3,li,blockquote');
        if (block && rich.contains(block)) return block;
        const p = document.createElement('p');
        p.append(document.createElement('br'));
        range.insertNode(p);
        const r = document.createRange(); r.selectNodeContents(p); r.collapse(false);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        return p;
      };
      const insertNodeAtCaret = node => {
        const marker = rich.querySelector('[data-nh-info-caret-marker]');
        if (marker) {
          marker.before(node);
          return;
        }
        captureInfoInsertionPoint();
        rich.querySelector('[data-nh-info-caret-marker]')?.before(node);
      };
      // Declare caret helpers BEFORE wiring toolbar events; otherwise the first
      // opening of the editor can hit the temporal-dead-zone ReferenceError.
      modal.querySelectorAll('[data-cmd]').forEach(btn => {
        btn.addEventListener('mousedown', rememberInfoCaret);
        btn.addEventListener('click', () => { restoreInfoCaret(); document.execCommand(btn.dataset.cmd, false, null); rememberInfoCaret(); });
      });
      modal.querySelectorAll('[data-align]').forEach(btn => {
        btn.addEventListener('mousedown', rememberInfoCaret);
        btn.addEventListener('click', () => { restoreInfoCaret(); document.execCommand('justify' + btn.dataset.align, false, null); rememberInfoCaret(); });
      });
      modal.querySelectorAll('[data-block]').forEach(btn => btn.addEventListener('mousedown', rememberInfoCaret));
      modal.querySelectorAll('[data-block]').forEach(btn => btn.addEventListener('click', () => { restoreInfoCaret(); document.execCommand('formatBlock', false, btn.dataset.block); rememberInfoCaret(); }));
      modal.querySelector('#nhInfoTextColor').addEventListener('mousedown', rememberInfoCaret);
      modal.querySelector('#nhInfoTextColor').addEventListener('input', e => { restoreInfoCaret(); document.execCommand('foreColor', false, e.target.value); rememberInfoCaret(); });
      modal.querySelector('#nhInfoTextBackground').addEventListener('mousedown', rememberInfoCaret);
      modal.querySelector('#nhInfoTextBackground').addEventListener('input', e => { restoreInfoCaret(); document.execCommand('backColor', false, e.target.value); rememberInfoCaret(); });
      modal.querySelector('#nhInfoClearFormat').addEventListener('mousedown', rememberInfoCaret);
      modal.querySelector('#nhInfoClearFormat').addEventListener('click', () => {
        restoreInfoCaret();
        document.execCommand('removeFormat', false, null);
        document.execCommand('formatBlock', false, 'p');
        rememberInfoCaret();
      });
      rich.addEventListener('keyup', rememberInfoCaret);
      rich.addEventListener('mouseup', rememberInfoCaret);
      rich.addEventListener('input', rememberInfoCaret);
      rich.addEventListener('click', e => { if (e.target?.tagName === 'IMG') selectInfoImage(e.target); else if (!e.target.closest('img')) selectInfoImage(null); rememberInfoCaret(); });
      rich.addEventListener('dragstart', e => { if (e.target?.tagName === 'IMG') { selectInfoImage(e.target); e.dataTransfer.setData('text/plain', 'nh-info-image'); } });
      rich.addEventListener('dragover', e => { if (selectedInfoImage) e.preventDefault(); });
      rich.addEventListener('drop', e => {
        if (!selectedInfoImage) return;
        e.preventDefault();
        const range = document.caretRangeFromPoint?.(e.clientX, e.clientY) || (() => { const pos = document.caretPositionFromPoint?.(e.clientX, e.clientY); if (!pos) return null; const r = document.createRange(); r.setStart(pos.offsetNode, pos.offset); r.collapse(true); return r; })();
        if (range && rich.contains(range.startContainer)) {
          const block = selectedInfoImage.closest('figure.nh-info-image-figure') || selectedInfoImage;
          range.insertNode(block);
          selectInfoImage(selectedInfoImage);
          rememberInfoCaret();
        }
      });
      modal.querySelector('#nhInfoDeleteImage').addEventListener('click', () => {
        if (!selectedInfoImage) { modal.querySelector('#nhEditorStatus').textContent = 'СНАЧАЛА НАЖМИ НА ФОТОГРАФИЮ, ЧТОБЫ ВЫБРАТЬ ЕЁ.'; return; }
        const img = selectedInfoImage;
        const figure = img.closest('figure.nh-info-image-figure');
        const parent = (figure || img).parentElement;
        (figure || img).remove();
        if (parent && parent.tagName === 'P' && !parent.textContent.trim() && !parent.querySelector('img,video,audio')) parent.remove();
        selectedInfoImage = null; rememberInfoCaret();
      });
      modal.querySelector('#nhInfoImageSize').addEventListener('change', e => {
        if (!selectedInfoImage) { modal.querySelector('#nhEditorStatus').textContent = 'СНАЧАЛА НАЖМИ НА ФОТОГРАФИЮ, ЧТОБЫ ВЫБРАТЬ ЕЁ.'; return; }
        const width = e.target.value;
        const figure = selectedInfoImage.closest('figure.nh-info-image-figure');
        if (figure) {
          figure.style.width = width;
          selectedInfoImage.style.width = '100%';
          selectedInfoImage.style.maxWidth = '100%';
        } else {
          selectedInfoImage.style.width = width;
          selectedInfoImage.style.height = 'auto';
          selectedInfoImage.style.maxWidth = '100%';
        }
        selectedInfoImage.dataset.originalWidth = width;
      });
      modal.querySelector('#nhInfoImageCaption').addEventListener('input', e => {
        if (!selectedInfoImage) return;
        const text = e.target.value.trim();
        let figure = selectedInfoImage.closest('figure.nh-info-image-figure');
        if (text) {
          if (!figure) {
            figure = document.createElement('figure');
            figure.className = 'nh-info-image-figure';
            figure.style.cssText = 'display:block;width:75%;max-width:100%;margin:12px auto;';
            selectedInfoImage.replaceWith(figure);
            figure.append(selectedInfoImage);
            selectedInfoImage.style.cssText = 'display:block;width:100%;max-width:100%;height:auto;margin:0;';
            const parent = figure.parentElement;
            if (parent?.tagName === 'P' && !Array.from(parent.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) {
              if (!parent.querySelector(':scope > :not(figure.nh-info-image-figure)') && parent.childNodes.length === 1) parent.replaceWith(figure);
            }
          }
          let caption = figure.querySelector(':scope > figcaption');
          if (!caption) {
            caption = document.createElement('figcaption');
            figure.append(caption);
          }
          caption.textContent = text;
        } else {
          const caption = figure?.querySelector(':scope > figcaption');
          caption?.remove();
          if (figure && !figure.querySelector('figcaption')) {
            const img = figure.querySelector('img');
            if (img) {
              img.style.cssText = 'display:block;width:75%;max-width:100%;height:auto;margin:12px auto;';
              figure.replaceWith(img);
            }
          }
        }
      });
      modal.querySelectorAll('[data-image-align]').forEach(btn => btn.addEventListener('mousedown', rememberInfoCaret));
      modal.querySelectorAll('[data-image-align]').forEach(btn => btn.addEventListener('click', () => {
        if (!selectedInfoImage) { modal.querySelector('#nhEditorStatus').textContent = 'СНАЧАЛА НАЖМИ НА ФОТОГРАФИЮ, ЧТОБЫ ВЫБРАТЬ ЕЁ.'; return; }
        const img = selectedInfoImage, side = btn.dataset.imageAlign;
        // Меняем только выравнивание. Выбранные 25/50/75/100% не перезаписываем.
        const width = img.style.width || img.dataset.originalWidth || modal.querySelector('#nhInfoImageSize').value || '75%';
        const figure = img.closest('figure.nh-info-image-figure');
        if (figure) {
          figure.style.clear = 'none';
          figure.style.float = side === 'center' ? 'none' : side;
          figure.style.display = side === 'center' ? 'block' : 'inline-block';
          figure.style.width = width;
          figure.style.maxWidth = '100%';
          figure.style.margin = side === 'left' ? '5px 18px 12px 0' : side === 'right' ? '5px 0 12px 18px' : '12px auto';
          img.style.display = 'block';
          img.style.width = '100%';
          img.style.maxWidth = '100%';
          img.style.height = 'auto';
          img.style.margin = '0';
          img.dataset.originalWidth = width;
          rememberInfoCaret();
          return;
        }
        img.style.clear = 'none';
        img.style.float = side === 'center' ? 'none' : side;
        img.style.display = side === 'center' ? 'block' : 'inline-block';
        img.style.width = width;
        img.dataset.originalWidth = width;
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
        img.style.margin = side === 'left' ? '5px 18px 12px 0' : side === 'right' ? '5px 0 12px 18px' : '12px auto';
        img.style.verticalAlign = 'top';
        rememberInfoCaret();
      }));
      modal.querySelector('#nhInfoInsertImage').addEventListener('mousedown', rememberInfoCaret);
      modal.querySelector('#nhInfoInsertImage').addEventListener('click', () => { rememberInfoCaret(); captureInfoInsertionPoint(); modal.querySelector('#nhInfoImageFile').click(); });
      modal.querySelector('#nhInfoInsertMedia').addEventListener('mousedown', rememberInfoCaret);
      modal.querySelector('#nhInfoInsertMedia').addEventListener('click', () => { rememberInfoCaret(); captureInfoInsertionPoint(); modal.querySelector('#nhInfoMediaFile').click(); });
      modal.querySelector('#nhInfoImageFile').addEventListener('change', async e => {
        const files = Array.from(e.target.files || []);
        try {
          if (!files.length) return;
          if (files.length > 8) throw new Error('Можно добавить не более 8 изображений за один раз.');
          if (!loggedIn()) throw new Error('Для загрузки изображения необходимо войти в аккаунт.');
          const urls = await uploadFiles(files, 'image');
          urls.forEach(url => {
            const img = document.createElement('img'); img.src = url; img.alt = 'Иллюстрация'; img.draggable = true;
            img.dataset.originalWidth = '75%';
            img.style.cssText = 'float:none;display:block;width:75%;max-width:100%;height:auto;margin:12px auto;vertical-align:top;';
            insertNodeAtCaret(img); selectInfoImage(img);
          });
          modal.querySelector('#nhEditorStatus').textContent = 'ИЗОБРАЖЕНИЕ ДОБАВЛЕНО. НАЖМИ НА НЕГО, ЧТОБЫ ИЗМЕНИТЬ РАЗМЕР, ОБТЕКАНИЕ ИЛИ УДАЛИТЬ.';
        } catch (err) { modal.querySelector('#nhEditorStatus').textContent = 'ОШИБКА ЗАГРУЗКИ: ' + (err.message || err); }
        finally { finishInfoInsertion(); e.target.value = ''; }
      });
      modal.querySelector('#nhInfoMediaFile').addEventListener('change', async e => {
        const files = Array.from(e.target.files || []);
        try {
          if (!files.length) return;
          if (!loggedIn()) throw new Error('Для загрузки медиа необходимо войти в аккаунт.');
          const urls = await uploadFiles(files, 'media');
          urls.forEach(url => { const video = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url); const node = document.createElement(video ? 'video' : 'audio'); node.controls = true; node.src = url; node.style.maxWidth = '100%'; node.style.display = 'block'; node.style.margin = '12px 0'; insertNodeAtCaret(node); });
          modal.querySelector('#nhEditorStatus').textContent = 'МЕДИАФАЙЛ ДОБАВЛЕН.';
        } catch (err) { modal.querySelector('#nhEditorStatus').textContent = 'ОШИБКА ЗАГРУЗКИ: ' + (err.message || err); }
        finally { finishInfoInsertion(); e.target.value = ''; }
      });
      // Keep old images editable after reopening the information editor.
      rich.addEventListener('click', e => { if (e.target?.tagName === 'IMG') selectInfoImage(e.target); });
      modal.querySelector('#nhEditorCancel').addEventListener('click', () => { clearInfoCaretMarker(); modal.hidden = true; });
      modal.addEventListener('click', e => { if (e.target === modal) { clearInfoCaretMarker(); modal.hidden = true; } });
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
    modal.dataset.existingImages = JSON.stringify(row?.image_urls || (row?.image_url ? [row.image_url] : []));
    modal.dataset.existingMedia = JSON.stringify(row?.media_urls || []);
    modal.querySelector('#nhEditorHeading').textContent =
      kind === 'news' ? (row ? 'РЕДАКТИРОВАТЬ ВЕСТЬ' : 'НОВАЯ ВЕСТЬ') :
      kind === 'clue' ? (row ? 'АНКЕТА УЛИКИ — РЕДАКТИРОВАНИЕ' : 'АНКЕТА НОВОЙ УЛИКИ') : kind === 'crew' ? (row ? 'ЛИЧНОЕ ДЕЛО — РЕДАКТИРОВАНИЕ' : 'НОВОЕ ЛИЧНОЕ ДЕЛО ПЕРСОНАЖА') : kind === 'info' ? 'РЕДАКТИРОВАТЬ ИНФОРМАЦИЮ' : 'СОЗДАТЬ КОД И ДОСЬЕ';
    modal.querySelector('#nhEditorTitle').value = row?.title || row?.name || '';
    if (kind !== 'info') modal.querySelector('#nhEditorBody').value = row?.body || row?.bio || '';
    modal.querySelector('#nhEditorCodeWrap').hidden = kind !== 'code';
    modal.querySelector('#nhEditorMediaWrap').hidden = false;
    modal.querySelector('#nhEditorCharacterFields').hidden = kind !== 'crew';
    modal.querySelector('#nhEditorTitleWrap').hidden = kind === 'info';
    modal.querySelector('#nhEditorBodyWrap').hidden = false;
    modal.querySelector('#nhEditorBodyLabel').textContent = kind === 'crew' ? 'БИОГРАФИЯ / ДОПОЛНИТЕЛЬНАЯ ИНФОРМАЦИЯ' : kind === 'info' ? 'ТЕКСТ ИНФОРМАЦИОННОЙ СТРАНИЦЫ' : 'ПОДРОБНОЕ ОПИСАНИЕ';
    modal.querySelector('#nhEditorTitle').required = kind !== 'info';
    modal.querySelector('#nhEditorBody').required = kind !== 'crew';
    modal.querySelector('#nhEditorRole').value = row?.role || '';
    modal.querySelector('#nhEditorHeight').value = row?.height || '';
    modal.querySelector('#nhEditorWeight').value = row?.weight || '';
    modal.querySelector('#nhEditorBody').value = kind === 'info' ? (row?.body || '') : (row?.body || row?.bio || '');
    const rich=modal.querySelector('#nhInfoRichEditor');
    rich.innerHTML=kind==='info'?(row?.body||''):'';
    // Normalize legacy standalone images into text-flow paragraphs so float wrapping works.
    if (kind === 'info') {
      Array.from(rich.querySelectorAll(':scope > img')).forEach(img => { const p=document.createElement('p'); img.replaceWith(p); p.append(img, document.createTextNode(' ')); });
    }
    rich.hidden=kind!=='info';
    modal.querySelector('#nhEditorBody').hidden=kind==='info';
    modal.querySelector('#nhInfoToolbar').hidden=kind!=='info';
    modal.querySelector('#nhEditorImages').previousElementSibling.hidden=kind==='info';
    modal.querySelector('#nhEditorImages').hidden=kind==='info';
    modal.querySelector('#nhEditorMediaWrap').hidden=kind==='info';
    modal.querySelector('#nhEditorCode').value = '';
    modal.querySelector('#nhEditorImages').value = '';
    modal.querySelector('#nhEditorMedia').value = '';
    modal.querySelector('#nhEditorPreview').replaceChildren();
    (row?.image_urls || (row?.image_url ? [row.image_url] : [])).forEach(url => {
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
    $('#nhInfoRichEditor')?.querySelector('[data-nh-info-caret-marker]')?.remove();
    const body = (kind==='info' ? $('#nhInfoRichEditor').innerHTML : $('#nhEditorBody').value).trim();
    const code = $('#nhEditorCode').value.trim();
    const role = $('#nhEditorRole').value.trim(), height = $('#nhEditorHeight').value.trim(), weight = $('#nhEditorWeight').value.trim();
    const files = Array.from($('#nhEditorImages').files || []);
    const mediaFiles = Array.from($('#nhEditorMedia').files || []);
    const status = $('#nhEditorStatus');
    const save = $('#nhEditorSave');
    if (kind !== 'info' && kind !== 'crew' && (!title || !body)) { status.textContent = 'ЗАПОЛНИ ЗАГОЛОВОК И ТЕКСТ.'; return; }
    if (kind === 'crew' && !title) { status.textContent = 'УКАЖИ ИМЯ ПЕРСОНАЖА.'; return; }
    if (kind === 'info' && !body) { status.textContent = 'ДОБАВЬ ИНФОРМАЦИЮ.'; return; }
    if (files.length > 8) { status.textContent = 'МОЖНО ДОБАВИТЬ НЕ БОЛЕЕ 8 ФОТО.'; return; }
    if (kind === 'code' && code.length < 3) { status.textContent = 'КОД ДОЛЖЕН СОДЕРЖАТЬ НЕ МЕНЕЕ 3 СИМВОЛОВ.'; return; }
    save.disabled = true; status.textContent = 'СОХРАНЕНИЕ...';
    try {
      const oldImages = JSON.parse(modal.dataset.existingImages || '[]');
      const image_urls = [...oldImages, ...await uploadFiles(files, 'image')];
      const oldMedia = JSON.parse(modal.dataset.existingMedia || '[]');
      const media_urls = [...oldMedia, ...await uploadFiles(mediaFiles, 'media')];
      if (kind === 'news') {
        const payload = {title, body, excerpt: body.slice(0,180), image_urls, media_urls};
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
      } else if (kind === 'crew') {
        const payload = {name:title, role, height, weight, bio:body, media_urls, ...(image_urls.length ? {image_url:files.length ? image_urls[image_urls.length - 1] : image_urls[0]} : {})};
        const q = modal.dataset.id ? db().from('nh_crew').update(payload).eq('id',modal.dataset.id) : db().from('nh_crew').insert(payload);
        const {error} = await q; if (error) throw error;
        await loadCrew();
      } else if (kind === 'info') {
        const {error} = await db().from('nh_pages').upsert({slug:'info',title:'Информация',body,updated_by:currentUser.id},{onConflict:'slug'});
        if (error) throw error; await loadInfo();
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

  async function openInfoEditor(){
    if(!isAdmin())return;
    const {data,error}=await db().from('nh_pages').select('body').eq('slug','info').maybeSingle();
    if(error){notify('ОШИБКА: '+error.message);return;}
    openEditor({kind:'info',row:{body:data?.body||''}});
  }



  async function openNewsDetail(id){
    const {data,error}=await db().from('nh_news').select('*').eq('id',id).single();
    if(error||!data){notify('Не удалось открыть новость.');return;}
    let modal=$('#nhNewsDetail');
    if(!modal){modal=document.createElement('div');modal.id='nhNewsDetail';modal.className='nh-admin-editor';document.body.append(modal);}
    modal.innerHTML=`<section class="nh-admin-editor-window nh-news-detail" role="dialog" aria-modal="true"><button type="button" class="nh-detail-close">ЗАКРЫТЬ ✕</button><small>${date(data.created_at)}</small><h2>${esc(data.title)}</h2><div class="nh-detail-images">${imagesMarkup(data.image_urls)}</div><div class="nh-detail-body">${esc(data.body||'').replace(/\n/g,'<br>')}</div><div class="nh-detail-media">${mediaMarkup(data.media_urls)}</div></section>`;
    modal.hidden=false;modal.querySelector('.nh-detail-close').onclick=()=>modal.hidden=true;modal.onclick=e=>{if(e.target===modal)modal.hidden=true;};
  }
  document.addEventListener('click',async e=>{
    const newsCard=e.target.closest('.nh-news-open');
    if(newsCard&&!e.target.closest('button,a,audio,video')){openNewsDetail(newsCard.dataset.newsId);return;}

    const a=e.target.closest('[data-nh-admin]');
    if(a){if(a.dataset.nhAdmin==='news')openEditor({kind:'news'});if(a.dataset.nhAdmin==='info')openInfoEditor();if(a.dataset.nhAdmin==='crew')openEditor({kind:'crew'});if(a.dataset.nhAdmin==='code')openEditor({kind:'code'});}
    const en=e.target.closest('[data-nh-edit-news]');
    if(en&&isAdmin()){const {data}=await db().from('nh_news').select('*').eq('id',en.dataset.nhEditNews).single();if(data)openEditor({kind:'news',row:data});}
    const dn=e.target.closest('[data-nh-delete-news]');
    if(dn&&isAdmin()&&confirm('УДАЛИТЬ ВЕСТЬ?')){const {error}=await db().from('nh_news').delete().eq('id',dn.dataset.nhDeleteNews);if(error)notify(error.message);else{loadNews($('#nhNewsGrid'));loadHome();}}
    const enC=e.target.closest('[data-nh-edit-clue]');
    if(enC&&isAdmin()){const {data}=await db().from('nh_clues').select('*').eq('id',enC.dataset.nhEditClue).single();if(data)openEditor({kind:'clue',row:data});}
    const dnC=e.target.closest('[data-nh-delete-clue]');
    if(dnC&&isAdmin()&&confirm('УДАЛИТЬ УЛИКУ ИЛИ ДОСЬЕ?')){const {error}=await db().from('nh_clues').delete().eq('id',dnC.dataset.nhDeleteClue);if(error)notify(error.message);else loadClues();}
    const ec=e.target.closest('[data-nh-edit-crew]');
    if(ec&&isAdmin()){const {data}=await db().from('nh_crew').select('*').eq('id',ec.dataset.nhEditCrew).single();if(data)openEditor({kind:'crew',row:data});}
    const dc=e.target.closest('[data-nh-delete-crew]');
    if(dc&&isAdmin()&&confirm('УДАЛИТЬ ПЕРСОНАЖА?')){const {error}=await db().from('nh_crew').delete().eq('id',dc.dataset.nhDeleteCrew);if(error)notify(error.message);else loadCrew();}
  });

  document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.nh-news-open')){e.preventDefault();openNewsDetail(e.target.dataset.newsId);}});
  $('#nhAddClue')?.addEventListener('click',()=>openEditor({kind:'clue'}));
  const keys='1234567890QWERTYUIOPASDFGHJKLZXCVBNM';$('#nhFakeKeys')?.insertAdjacentHTML('beforeend',keys.split('').map(k=>`<span>${k}</span>`).join('')+'<span>SPACE</span><span>↵</span>');
  window.nhLoadSection=(page)=>{if(page==='home')loadHome();if(page==='info')loadInfo();if(page==='crew')loadCrew();if(page==='news')loadNews($('#nhNewsGrid'));if(page==='clues')loadClues();};
  window.addEventListener('load',()=>{loadHome();loadClues();});
  window.addEventListener('nh-auth-changed',()=>loadClues());
})();
