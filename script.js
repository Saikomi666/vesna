/* Навигация Нового Горизонта подключается после объявления функций разделов. */

/* =========================================
   ПОЧТА
========================================= */

document.querySelector('.mail')?.addEventListener('click', () => {
    if (!currentUser) {
        profileButton?.click();
        return;
    }
    openSocialModal('messages');
});


/* =========================================
   PAINT: ЗАКРЫТИЕ И ПОВТОРНОЕ ОТКРЫТИЕ
========================================= */

const paintWindow = document.querySelector('#paintWindow');
const paintCloseButton = document.querySelector('#paintCloseButton');

if (paintWindow && paintCloseButton) {
    const reopenPaintButton = document.createElement('button');
    reopenPaintButton.type = 'button';
    reopenPaintButton.className = 'paint-reopen';
    reopenPaintButton.textContent = 'ОТКРЫТЬ ЭКИПАЖ LV–01';
    reopenPaintButton.hidden = true;
    paintWindow.parentNode.insertBefore(reopenPaintButton, paintWindow);

    paintCloseButton.addEventListener('click', () => {
        paintWindow.hidden = true;
        reopenPaintButton.hidden = false;
    });

    reopenPaintButton.addEventListener('click', () => {
        paintWindow.hidden = false;
        reopenPaintButton.hidden = true;
    });
}


/* =========================================
   БОКОВАЯ ПАНЕЛЬ
========================================= */

document.querySelector('.close')?.addEventListener('click', () => {
    const panel = document.querySelector('.right');
    panel.style.display = 'none';

    let reopen = document.querySelector('.reopen-panel');

    if (!reopen) {
        reopen = document.createElement('button');
        reopen.className = 'reopen-panel';
        reopen.textContent = '☰';
        reopen.setAttribute('aria-label', 'Открыть панель');

        document.body.appendChild(reopen);

        reopen.addEventListener('click', () => {
            panel.style.display = '';
            reopen.remove();
        });
    }
});


document.querySelector('.hand')?.addEventListener('click', () => {
    document.body.classList.toggle('hand-mode');

    alert(
        document.body.classList.contains('hand-mode')
            ? 'Режим указателя включён'
            : 'Режим указателя выключен'
    );
});


let siteSearchInput = null;
let siteSearchTimer = null;
let pinModeEnabled = false;

document.querySelector('.magnify')?.addEventListener('click', () => {
    const rightPanel = document.querySelector('.right');
    if (!rightPanel) return;

    if (siteSearchInput) {
        siteSearchInput.remove();
        siteSearchInput = null;
        if (typeof loadPublicArticles === 'function') loadPublicArticles();
        return;
    }

    siteSearchInput = document.createElement('input');
    siteSearchInput.type = 'search';
    siteSearchInput.className = 'site-search';
    siteSearchInput.placeholder = 'ПОИСК ПО ВСЕМ новостьМ...';
    siteSearchInput.setAttribute('aria-label', 'Поиск по всем новостям');
    rightPanel.appendChild(siteSearchInput);
    siteSearchInput.focus();

    siteSearchInput.addEventListener('input', () => {
        clearTimeout(siteSearchTimer);
        const query = siteSearchInput.value.trim();
        siteSearchTimer = setTimeout(() => {
            if (typeof searchAllPublicArticles === 'function') {
                searchAllPublicArticles(query);
            }
        }, 220);
    });

    siteSearchInput.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            clearTimeout(siteSearchTimer);
            siteSearchInput.remove();
            siteSearchInput = null;
            if (typeof loadPublicArticles === 'function') loadPublicArticles();
        }
    });
});

document.querySelector('.pin')?.addEventListener('click', () => {
    pinModeEnabled = !pinModeEnabled;
    document.body.classList.toggle('pin-mode', pinModeEnabled);

    const pinButton = document.querySelector('.pin');
    pinButton?.setAttribute('aria-pressed', String(pinModeEnabled));

    if (typeof updatePinModeHint === 'function') {
        updatePinModeHint();
    } else {
        alert(pinModeEnabled
            ? 'РЕЖИМ ЗАКРЕПЛЕНИЯ ВКЛЮЧЁН. Нажми на карточку новости.'
            : 'РЕЖИМ ЗАКРЕПЛЕНИЯ ВЫКЛЮЧЕН.');
    }
});


document.querySelector('.info')?.addEventListener('click', () => {
    alert(
        'НОВЫЙ ГОРИЗОНТ\n\n' +
        'Личное пространство в интернете.\n' +
        'Здесь собраны заметки, мысли, приключения и немного хаоса.'
    );
});


/* =========================================
   НАСТРОЕНИЕ СООБЩЕСТВА НОВЫЙ ГОРИЗОНТ
   Учитывается последнее настроение каждого пользователя.
========================================= */

const moodButtons = document.querySelectorAll('.swatches button');
const communityMoodDisplay = document.querySelector('.percent');
let communityMoodChannel = null;

function setSelectedMood(level) {
    moodButtons.forEach(button => {
        const selected = Number(button.dataset.level) === Number(level);
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-pressed', String(selected));
    });
}

async function loadMyMood() {
    if (!currentUser) {
        setSelectedMood(null);
        return;
    }

    const { data, error } = await supabaseClient
        .from('nh_community_moods')
        .select('mood_level')
        .eq('user_id', currentUser.id)
        .maybeSingle();

    if (error) {
        console.error('Не удалось загрузить твоё настроение:', error.message);
        return;
    }

    setSelectedMood(data?.mood_level ?? null);
}

async function refreshCommunityMood() {
    if (!communityMoodDisplay) return;

    const { data, error } = await supabaseClient
        .from('nh_community_moods')
        .select('mood_level');

    if (error) {
        console.error('Не удалось загрузить настроение сообщества:', error.message);
        communityMoodDisplay.textContent = '—%';
        communityMoodDisplay.title = 'Не удалось загрузить данные о настроении';
        return;
    }

    if (!data || data.length === 0) {
        communityMoodDisplay.textContent = '—%';
        communityMoodDisplay.title = 'Пока никто не поделился настроением';
        return;
    }

    const average = data.reduce((sum, item) => sum + Number(item.mood_level), 0) / data.length;
    // Шкала 1–6 переводится в проценты: 1 = 0%, 6 = 100%.
    const percentage = Math.round(((average - 1) / 5) * 100);
    communityMoodDisplay.textContent = `${percentage}%`;
    communityMoodDisplay.title = `Среднее настроение сообщества: ${average.toFixed(2)} из 6 · участников: ${data.length}`;
}

function subscribeCommunityMood() {
    if (communityMoodChannel) {
        supabaseClient.removeChannel(communityMoodChannel);
    }

    communityMoodChannel = supabaseClient
        .channel('nh-community-mood')
        .on('postgres_changes', {
            event: '*', schema: 'public', table: 'nh_community_moods'
        }, () => {
            refreshCommunityMood();
            loadMyMood();
        })
        .subscribe();
}

moodButtons.forEach(button => {
    button.addEventListener('click', async () => {
        if (!currentUser) {
            alert('Чтобы поделиться настроением, сначала войди в профиль.');
            profileButton?.click();
            return;
        }

        const moodLevel = Number(button.dataset.level);
        moodButtons.forEach(item => { item.disabled = true; });

        const { error } = await supabaseClient
            .from('nh_community_moods')
            .upsert({
                user_id: currentUser.id,
                mood_level: moodLevel,
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' });

        moodButtons.forEach(item => { item.disabled = false; });

        if (error) {
            console.error('Не удалось сохранить настроение:', error.message);
            alert('Не удалось сохранить настроение. Попробуй ещё раз.');
            return;
        }

        setSelectedMood(moodLevel);
        await refreshCommunityMood();
    });
});

// Индикатор сообщества и realtime-подписка запускаются после инициализации Supabase ниже.



/* =========================================
   PAINT: РАСТЯГИВАНИЕ ОКНА ПО ВЫСОТЕ
========================================= */

const paintMainArea = document.querySelector('#paintWindow .paint-main');
const paintTitleBar = document.querySelector('#paintTitleBar');

if (paintWindow && paintMainArea) {
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'paint-resize-handle';
    resizeHandle.setAttribute('role', 'separator');
    resizeHandle.setAttribute('aria-label', 'Изменить высоту окна чата');
    resizeHandle.title = 'Потяни вниз, чтобы увеличить окно';
    paintWindow.appendChild(resizeHandle);

    let resizingPaint = false;
    let resizeStartY = 0;
    let resizeStartHeight = 0;

    resizeHandle.addEventListener('pointerdown', event => {
        resizingPaint = true;
        resizeStartY = event.clientY;
        resizeStartHeight = paintMainArea.getBoundingClientRect().height;
        resizeHandle.setPointerCapture(event.pointerId);
        event.preventDefault();
    });

    resizeHandle.addEventListener('pointermove', event => {
        if (!resizingPaint) return;

        const nextHeight = Math.max(
            260,
            Math.min(1000, resizeStartHeight + event.clientY - resizeStartY)
        );

        paintMainArea.style.height = `${nextHeight}px`;
    });

    const stopResize = () => {
        resizingPaint = false;
    };

    resizeHandle.addEventListener('pointerup', stopResize);
    resizeHandle.addEventListener('pointercancel', stopResize);
}


/* =========================================
   PAINT: ЧАТ, РИСОВАНИЕ И СТИКЕРЫ
========================================= */

const paintTools = document.querySelectorAll('.toolbar button');
const toolDescription = document.querySelector('.tool-box');

const chatInput = document.querySelector('#chatInput');
const sendButton = document.querySelector('#sendMessage');
const userMessages = document.querySelector('.user-messages');
const colorButtons = document.querySelectorAll('.colors button');

let selectedChatColor = '#ef9fbd';
let selectedMessage = null;
let activeChatTool = '';


/* ЦВЕТ СООБЩЕНИЙ */

document.querySelector(
    '.colors button[data-color="#ef9fbd"]'
)?.classList.add('selected');


/* СОЗДАНИЕ И ОТОБРАЖЕНИЕ СОХРАНЯЕМОГО СООБЩЕНИЯ */
function renderPaintMessage(row) {
    if (!userMessages || !row || userMessages.querySelector(`[data-message-id="${row.id}"]`)) return;
    const item = document.createElement('div');
    item.className = `message-item ${row.user_id === currentUser?.id ? 'own' : 'other'}`;
    item.dataset.messageId = row.id;
    const nick = document.createElement('div');
    nick.className = 'message-nick profile-link';
    nick.textContent = row.nickname || 'ПОЛЬЗОВАТЕЛЬ';
    nick.title = 'Открыть профиль';
    nick.addEventListener('click', () => openPublicProfile(row.user_id));
    const bubble = document.createElement('div');
    bubble.className = 'user-message';
    bubble.style.backgroundColor = row.color || '#ef9fbd';
    const formatting = row.formatting && typeof row.formatting === 'object' ? row.formatting : {};
    item.dataset.formatting = JSON.stringify(formatting);
    if (formatting.italic) bubble.classList.add('message-italic');
    if (formatting.border) bubble.classList.add('message-double-border');
    if (formatting.zoom) bubble.classList.add('message-zoomed');
    if (formatting.align && ['left', 'center', 'right'].includes(formatting.align)) {
        bubble.style.textAlign = formatting.align;
        bubble.dataset.textAlign = formatting.align;
    }
    if (row.message_type === 'image') {
        const image = document.createElement('img');
        image.src = row.content;
        image.alt = 'Изображение в чате';
        image.className = 'chat-image';
        image.loading = 'lazy';
        bubble.appendChild(image);
    } else if (row.message_type === 'sticker') {
        const sticker = document.createElement('span');
        sticker.className = 'chat-sticker';
        sticker.textContent = row.content;
        bubble.appendChild(sticker);
    } else {
        bubble.textContent = row.content;
        if (formatting.link) {
            try {
                const safeLink = new URL(formatting.link);
                if (['http:', 'https:'].includes(safeLink.protocol)) {
                    const link = document.createElement('a');
                    link.href = safeLink.href;
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.className = 'message-link';
                    link.textContent = safeLink.href;
                    bubble.append(document.createElement('br'), link);
                }
            } catch { /* ignore invalid saved links */ }
        }
    }
    item.append(nick, bubble);
    userMessages.appendChild(item);
    const distanceFromBottom =
    userMessages.scrollHeight -
    userMessages.clientHeight -
    userMessages.scrollTop;

if (distanceFromBottom < 100) {
    requestAnimationFrame(() => {
        userMessages.scrollTop = userMessages.scrollHeight;
    });
}
    return item;
}

async function savePaintImage(dataUrl) {
    if (!dataUrl.startsWith('data:')) return dataUrl;
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
    const path = `${currentUser.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { error } = await supabaseClient.storage.from('nh-paint-uploads').upload(path, blob, {
        contentType: blob.type || 'image/png', upsert: false
    });
    if (error) throw error;
    return supabaseClient.storage.from('nh-paint-uploads').getPublicUrl(path).data.publicUrl;
}

async function addChatMessage(content, type = 'text') {
    if (!currentUser) {
        alert('Чтобы писать в Paint Chat, войди в аккаунт.');
        return;
    }
    try {
        let savedContent = content;
        if (type === 'image') savedContent = await savePaintImage(content);
        const { data, error } = await supabaseClient.from('nh_paint_messages').insert({
            user_id: currentUser.id,
            nickname: currentNickname || 'ПОЛЬЗОВАТЕЛЬ',
            content: savedContent,
            message_type: type,
            color: selectedChatColor
        }).select().single();
        if (error) throw error;
        renderPaintMessage(data);
    } catch (error) {
        console.error('Ошибка сохранения Paint Chat:', error);
        alert('Не удалось сохранить сообщение. Проверь подключение и настройки Supabase Storage.');
    }
}

async function loadPaintMessages() {
    if (!currentUser || !userMessages) return;
    const { data, error } = await supabaseClient.from('nh_paint_messages')
        .select('*').order('created_at', { ascending: true }).limit(200);
    if (error) { console.error('Ошибка загрузки Paint Chat:', error); return; }
    userMessages.replaceChildren();
    (data || []).forEach(renderPaintMessage);
}

let paintRealtimeChannel = null;
function subscribePaintMessages() {
    if (!currentUser) return;
    if (paintRealtimeChannel) supabaseClient.removeChannel(paintRealtimeChannel);
    paintRealtimeChannel = supabaseClient.channel('nh-paint-chat')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'nh_paint_messages' }, payload => {
            if (payload.eventType === 'INSERT') renderPaintMessage(payload.new);
            if (payload.eventType === 'UPDATE') {
                const oldNode = userMessages?.querySelector(`[data-message-id="${CSS.escape(String(payload.new.id))}"]`);
                if (oldNode) oldNode.remove();
                renderPaintMessage(payload.new);
            }
            if (payload.eventType === 'DELETE') {
                userMessages?.querySelector(`[data-message-id="${CSS.escape(String(payload.old.id))}"]`)?.remove();
            }
        }).subscribe();
}

/* ОТПРАВКА ТЕКСТА */

function sendChatMessage() {
    if (!chatInput) return;

    const message = chatInput.value.trim();

    if (!message) return;

    addChatMessage(message);

    chatInput.value = '';
}

sendButton?.addEventListener('click', sendChatMessage);

chatInput?.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
        sendChatMessage();
    }
});

/* ОКНА */

function openPaintModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = false;
}

function closePaintModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = true;
}

document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () => {
        closePaintModal(button.dataset.close);
    });
});

document.querySelectorAll('.paint-modal').forEach(modal => {
    modal.addEventListener('click', event => {
        if (event.target === modal) {
            modal.hidden = true;
        }
    });
});


/* =========================================
   ОТДЕЛЬНОЕ ОКНО РИСОВАНИЯ
========================================= */

const drawingModal = document.querySelector('#drawingModal');
const drawingCanvas = document.querySelector('#drawingCanvas');
const drawingContext = drawingCanvas?.getContext('2d');

const drawingColor = document.querySelector('#drawingColor');
const drawingSize = document.querySelector('#drawingSize');

let isDrawing = false;
let lastX = 0;
let lastY = 0;
let isEraser = false;

if (drawingContext) {
    drawingContext.fillStyle = '#ffffff';
    drawingContext.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);

    drawingContext.lineCap = 'round';
    drawingContext.lineJoin = 'round';
}

function getDrawingPosition(event) {
    const rect = drawingCanvas.getBoundingClientRect();

    return {
        x: (event.clientX - rect.left) * drawingCanvas.width / rect.width,
        y: (event.clientY - rect.top) * drawingCanvas.height / rect.height
    };
}

drawingCanvas?.addEventListener('pointerdown', event => {
    if (!drawingContext) return;

    event.preventDefault();

    isDrawing = true;
    drawingCanvas.setPointerCapture(event.pointerId);

    const position = getDrawingPosition(event);

    lastX = position.x;
    lastY = position.y;

    drawingContext.beginPath();
    drawingContext.moveTo(lastX, lastY);
});


drawingCanvas?.addEventListener('pointermove', event => {
    if (!isDrawing || !drawingContext) return;

    event.preventDefault();

    const position = getDrawingPosition(event);

    drawingContext.strokeStyle = isEraser
        ? '#ffffff'
        : drawingColor.value;

    drawingContext.lineWidth = isEraser
        ? Number(drawingSize.value) * 3
        : Number(drawingSize.value);

    drawingContext.beginPath();
    drawingContext.moveTo(lastX, lastY);
    drawingContext.lineTo(position.x, position.y);
    drawingContext.stroke();

    lastX = position.x;
    lastY = position.y;
});


/* ПЕРЕКЛЮЧАТЕЛЬ ЛАСТИКА */

const eraserButton = document.querySelector('#toggleEraser');

eraserButton?.addEventListener('click', () => {
    isEraser = !isEraser;

    eraserButton.textContent = isEraser
        ? 'ЛАСТИК: ВКЛ'
        : 'ЛАСТИК: ВЫКЛ';

    eraserButton.style.background = isEraser
        ? '#f2a0a0'
        : '#ef9fbd';
});


function stopDrawing() {
    isDrawing = false;
}

drawingCanvas?.addEventListener('pointerup', stopDrawing);
drawingCanvas?.addEventListener('pointercancel', stopDrawing);
drawingCanvas?.addEventListener('lostpointercapture', stopDrawing);


/* ОЧИСТКА ХОЛСТА */

document.querySelector('#clearDrawing')?.addEventListener('click', () => {
    if (!drawingContext) return;

    drawingContext.fillStyle = '#ffffff';
    drawingContext.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);
});


/* ОТПРАВКА РИСУНКА */

document.querySelector('#sendDrawing')?.addEventListener('click', () => {
    if (!drawingCanvas) return;

    const image = drawingCanvas.toDataURL('image/png');

    addChatMessage(image, 'image');
    closePaintModal('drawingModal');
});


/* =========================================
   СТИКЕРЫ И GIF
========================================= */

/* Готовые эмодзи */

document.querySelectorAll('.preset-sticker').forEach(button => {
    button.addEventListener('click', () => {
        addChatMessage(button.textContent.trim(), 'sticker');
        closePaintModal('stickerModal');
    });
});


/* Загрузка картинки или GIF с компьютера */

const stickerFile = document.querySelector('#stickerFile');

stickerFile?.addEventListener('change', () => {
    const file = stickerFile.files?.[0];

    if (!file) return;

    if (!file.type.startsWith('image/')) {
        alert('Пожалуйста, выбери файл изображения или GIF.');
        stickerFile.value = '';
        return;
    }

    if (file.size > 8 * 1024 * 1024) {
        alert('Файл слишком большой. Максимальный размер — 8 МБ.');
        stickerFile.value = '';
        return;
    }

    const reader = new FileReader();

    reader.onload = () => {
        addChatMessage(reader.result, 'image');
        closePaintModal('stickerModal');
        stickerFile.value = '';
    };

    reader.readAsDataURL(file);
});


/* Добавление картинки по ссылке */

document.querySelector('#sendStickerUrl')?.addEventListener('click', () => {
    const input = document.querySelector('#stickerUrl');
    const url = input.value.trim();

    if (!url) {
        alert('Сначала вставь ссылку на изображение.');
        return;
    }

    try {
        const parsedUrl = new URL(url);

        if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
            throw new Error('Недопустимая ссылка');
        }

        const image = new Image();

        image.onload = () => {
            addChatMessage(url, 'image');
            input.value = '';
            closePaintModal('stickerModal');
        };

        image.onerror = () => {
            alert('Не удалось загрузить изображение. Проверь ссылку.');
        };

        image.src = url;
    } catch {
        alert('Введи корректную ссылку на GIF или картинку.');
    }
});


/* =========================================
   ИНСТРУМЕНТЫ PAINT — ПОЛНАЯ ЛОГИКА
========================================= */

let movingMessage = null;
let movePointerId = null;
let moveStartX = 0;
let moveStartY = 0;
let moveBaseX = 0;
let moveBaseY = 0;

function setPaintToolMessage(message) {
    if (toolDescription) toolDescription.textContent = message;
}

function selectChatMessage(item) {
    if (!item) return;

    document.querySelectorAll('.user-messages .message-item').forEach(message => {
        message.classList.toggle('message-selected', message === item);
    });

    selectedMessage = item;
}

function getSelectedBubble() {
    return selectedMessage?.querySelector('.user-message') || null;
}

function messageIsOwnedByCurrentUser(item) {
    return Boolean(item?.classList.contains('own') && currentUser);
}

async function persistPaintMessage(item, changes, successText = 'Изменения сохранены') {
    if (!messageIsOwnedByCurrentUser(item)) {
        setPaintToolMessage('Можно менять только свои сообщения');
        return false;
    }
    const id = item.dataset.messageId;
    const { data, error } = await supabaseClient.from('nh_paint_messages')
        .update(changes).eq('id', id).eq('user_id', currentUser.id).select().single();
    if (error) {
        console.error('Ошибка изменения сообщения:', error);
        setPaintToolMessage('Не удалось сохранить: ' + error.message);
        return false;
    }
    item.remove();
    const updated = renderPaintMessage(data);
    if (updated) selectChatMessage(updated);
    setPaintToolMessage(successText);
    return true;
}

async function editSelectedMessage() {
    const item = selectedMessage;
    const bubble = getSelectedBubble();
    if (!bubble || !item) return;
    if (!messageIsOwnedByCurrentUser(item)) {
        setPaintToolMessage('Можно редактировать только свои сообщения');
        return;
    }
    if (item.querySelector('img, .chat-sticker')) {
        setPaintToolMessage('Изображения и стикеры нельзя редактировать как текст');
        return;
    }
    const oldText = bubble.childNodes[0]?.textContent || bubble.textContent || '';
    const newText = prompt('Измени текст сообщения:', oldText);
    if (newText === null) return;
    const cleanText = newText.trim();
    if (!cleanText) {
        setPaintToolMessage('Пустое сообщение нельзя сохранить');
        return;
    }
    await persistPaintMessage(item, { content: cleanText }, 'Текст сообщения сохранён');
}

async function applyPaintToolToMessage(item, tool) {
    if (!item) return;
    const bubble = item.querySelector('.user-message');
    if (!bubble) return;
    selectChatMessage(item);

    const formatting = (() => {
        try { return JSON.parse(item.dataset.formatting || '{}'); }
        catch { return {}; }
    })();

    switch (tool) {
        case 'Выделить сообщения': {
            const willSelect = !item.classList.contains('message-selected');
            item.classList.toggle('message-selected', willSelect);
            selectedMessage = willSelect ? item : null;
            setPaintToolMessage(willSelect ? 'Сообщение выделено' : 'Выделение снято');
            break;
        }
        case 'Изменить фон сообщения':
        case 'Залить выбранным цветом':
            await persistPaintMessage(item, { color: selectedChatColor }, 'Цвет сообщения сохранён');
            break;
        case 'Изменить масштаб':
            formatting.zoom = !formatting.zoom;
            await persistPaintMessage(item, { formatting }, 'Масштаб сообщения сохранён');
            break;
        case 'Редактировать сообщение':
        case 'Изменить текст':
            await editSelectedMessage();
            break;
        case 'Удалить сообщение': {
            if (!messageIsOwnedByCurrentUser(item)) {
                setPaintToolMessage('Можно удалять только свои сообщения');
                break;
            }
            if (!confirm('Удалить своё сообщение?')) break;
            const { error } = await supabaseClient.from('nh_paint_messages')
                .delete().eq('id', item.dataset.messageId).eq('user_id', currentUser.id);
            if (error) {
                setPaintToolMessage('Не удалось удалить: ' + error.message);
                break;
            }
            item.remove();
            selectedMessage = null;
            setPaintToolMessage('Сообщение удалено');
            break;
        }
        case 'Ответить на сообщение': {
            const nick = item.querySelector('.message-nick')?.textContent?.trim() || 'Пользователь';
            if (chatInput) {
                chatInput.value = `@${nick}: `;
                chatInput.focus();
                chatInput.setSelectionRange(chatInput.value.length, chatInput.value.length);
            }
            setPaintToolMessage(`Ответ пользователю ${nick}`);
            break;
        }
        case 'Курсив':
            formatting.italic = !formatting.italic;
            await persistPaintMessage(item, { formatting }, 'Курсив сохранён');
            break;
        case 'Добавить ссылку': {
            const enteredUrl = prompt('Вставь ссылку (https://...):');
            if (!enteredUrl) return;
            let parsed;
            try { parsed = new URL(enteredUrl.trim()); }
            catch { alert('Проверь ссылку. Например: https://example.com'); return; }
            if (!['http:', 'https:'].includes(parsed.protocol)) {
                alert('Разрешены только ссылки http:// и https://');
                return;
            }
            formatting.link = parsed.href;
            await persistPaintMessage(item, { formatting }, 'Ссылка сохранена');
            break;
        }
        case 'Добавить рамку':
            formatting.border = !formatting.border;
            await persistPaintMessage(item, { formatting }, 'Рамка сохранена');
            break;
        case 'Расположение текста': {
            const alignments = ['left', 'center', 'right'];
            const current = formatting.align || 'left';
            formatting.align = alignments[(alignments.indexOf(current) + 1) % alignments.length];
            await persistPaintMessage(item, { formatting }, 'Выравнивание сохранено');
            break;
        }
        case 'Очистить оформление':
            await persistPaintMessage(item, { formatting: {}, color: '#ef9fbd' }, 'Оформление сброшено');
            break;
        default:
            setPaintToolMessage('Для этого инструмента выбери соответствующее действие');
    }
}

/* Выбор инструмента на панели */
paintTools.forEach(button => {
    button.addEventListener('click', () => {
        const tool = (button.getAttribute('title') || '').trim();
        if (!tool) return;

        activeChatTool = activeChatTool === tool ? '' : tool;

        paintTools.forEach(item => item.classList.toggle('active', item === button && activeChatTool !== ''));

        if (!activeChatTool) {
            setPaintToolMessage('Выбери инструмент');
            return;
        }

        if (tool === 'Рисовать от руки') {
            setPaintToolMessage('Рисование открыто');
            openPaintModal('drawingModal');
            return;
        }

        if (tool === 'Добавить стикер или GIF') {
            setPaintToolMessage('Выбери стикер или загрузи изображение');
            openPaintModal('stickerModal');
            return;
        }

        if (tool === 'Переместить сообщение') {
            setPaintToolMessage('Зажми сообщение мышкой и перетащи его');
            return;
        }

        setPaintToolMessage(`«${tool}»: нажми на сообщение в чате`);
    });
});

/* Нажатие на сообщение выполняет выбранный инструмент */
userMessages?.addEventListener('click', event => {
    const item = event.target.closest('.message-item');
    if (!item || !userMessages.contains(item)) return;

    // Не обрабатываем клик по ссылке как команду инструмента.
    if (event.target.closest('a')) return;

    if (!activeChatTool || activeChatTool === 'Переместить сообщение') {
        selectChatMessage(item);
        if (!activeChatTool) setPaintToolMessage('Сообщение выбрано');
        return;
    }

    if (activeChatTool === 'Рисовать от руки' || activeChatTool === 'Добавить стикер или GIF') {
        return;
    }

    applyPaintToolToMessage(item, activeChatTool);
});

/* Перетаскивание сообщений — pointer events на документе,
   чтобы курсор не терял сообщение при выходе за его границы. */
userMessages?.addEventListener('pointerdown', event => {
    if (activeChatTool !== 'Переместить сообщение') return;
    if (event.button !== 0) return;

    const item = event.target.closest('.message-item');
    if (!item || !userMessages.contains(item)) return;

    movingMessage = item;
    movePointerId = event.pointerId;
    selectChatMessage(item);

    moveStartX = event.clientX;
    moveStartY = event.clientY;
    moveBaseX = Number(item.dataset.moveX || 0);
    moveBaseY = Number(item.dataset.moveY || 0);

    item.classList.add('message-moving');
    event.preventDefault();
});

document.addEventListener('pointermove', event => {
    if (!movingMessage || event.pointerId !== movePointerId) return;

    const dx = event.clientX - moveStartX;
    const dy = event.clientY - moveStartY;

    const nextX = moveBaseX + dx;
    const nextY = moveBaseY + dy;

    movingMessage.dataset.moveX = String(nextX);
    movingMessage.dataset.moveY = String(nextY);
    movingMessage.style.transform = `translate(${nextX}px, ${nextY}px)`;
});

function stopPaintMessageMove(event) {
    if (!movingMessage) return;
    if (event && movePointerId !== null && event.pointerId !== movePointerId) return;

    movingMessage.classList.remove('message-moving');
    movingMessage = null;
    movePointerId = null;
}

document.addEventListener('pointerup', stopPaintMessageMove);
document.addEventListener('pointercancel', stopPaintMessageMove);

/* При закрытии модальных окон снимаем активный режим инструмента */
document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () => {
        activeChatTool = '';
        paintTools.forEach(item => item.classList.remove('active'));
        setPaintToolMessage('Выбери инструмент');
    });
});

/* Выбор цвета меняет цвет новых сообщений и доступен инструментам заливки */
colorButtons.forEach(button => {
    button.addEventListener('click', async () => {
        const color = button.dataset.color;
        if (!color) return;

        selectedChatColor = color;
        colorButtons.forEach(item => item.classList.toggle('selected', item === button));
        setPaintToolMessage(`Выбран цвет ${color}`);

        if (selectedMessage && (activeChatTool === 'Изменить фон сообщения' || activeChatTool === 'Залить выбранным цветом')) {
            if (selectedMessage) await persistPaintMessage(selectedMessage, { color: selectedChatColor }, 'Цвет сообщения сохранён');
        }
    });
});

/* =========================================
   SUPABASE И ПРОФИЛЬ
========================================= */

const authModal = document.querySelector('#authModal');
const profileButton = document.querySelector('#profileButton');
const closeAuthButton = document.querySelector('#closeAuth');

const profilePage = document.querySelector('#profilePage');
const homeButton = document.querySelector('#homeButton');

const mainHomeSections = document.querySelectorAll(
    '.main > .hero, .main > .nav, .main > .lower'
);

const authEmailGroup = document.querySelector('#authEmailGroup');
const registerButton = document.querySelector('#registerButton');
const loginButton = document.querySelector('#loginButton');
const authTitle = document.querySelector('.auth-content h3');

const authNickname = document.querySelector('#authNickname');
const authEmail = document.querySelector('#authEmail');
const authPassword = document.querySelector('#authPassword');
const authStatus = document.querySelector('#authStatus');

const logoutButton = document.querySelector('#logoutButton');
const profileLogout = document.querySelector('#profileLogout');

// Элементы фотографии профиля
const avatarUpload = document.querySelector('#avatarUpload');
const profileAvatar = document.querySelector('#profileAvatar');

// ВАЖНО: укажи URL и publishable/anon key ИМЕННО ОТ ОТДЕЛЬНОГО Supabase-проекта «Новый Горизонт».
const NH_SUPABASE_URL = 'https://vvfqsqchzkddonxdoesy.supabase.co';
const NH_SUPABASE_KEY = 'sb_publishable_VeuJZcBpjDr-FWWy-gSrxQ_53-zxK9Q';
const nhSupabaseConfigured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(NH_SUPABASE_URL)
    && !NH_SUPABASE_URL.includes('ВСТАВЬ')
    && NH_SUPABASE_KEY.length > 30
    && !NH_SUPABASE_KEY.includes('ВСТАВЬ');
// Пока ключи не внесены, используем технический адрес-заглушку, чтобы не обрывать весь JS сайта.
// Запросы к базе заработают только после указания URL и publishable/anon key своего проекта.
const supabaseClient = window.supabase.createClient(
    nhSupabaseConfigured ? NH_SUPABASE_URL : 'https://placeholder.supabase.co',
    nhSupabaseConfigured ? NH_SUPABASE_KEY : 'placeholder-anon-key'
);
if (!nhSupabaseConfigured) {
    const setupNotice = document.createElement('div');
    setupNotice.className = 'nh-setup-notice';
    setupNotice.textContent = 'SUPABASE НЕ ПОДКЛЮЧЕНА: ВСТАВЬ URL И PUBLISHABLE/ANON KEY ОТ НОВОГО ПРОЕКТА В SCRIPT.JS';
    document.body.prepend(setupNotice);
}

let currentUser = null;

/* УВЕДОМЛЕНИЯ О НОВЫХ ЛИЧНЫХ СООБЩЕНИЯХ */

function setMailNotification(hasUnread) {
    const mailButton = document.querySelector('.mail');

    if (!mailButton) return;

    mailButton.classList.toggle('has-unread', hasUnread);
}

async function refreshUnreadMailNotification() {
    if (!currentUser) {
        setMailNotification(false);
        return;
    }

    const { count, error } = await supabaseClient
        .from('nh_private_messages')
        .select('id', { count: 'exact', head: true })
        .eq('receiver_id', currentUser.id)
        .eq('is_read', false);

    if (error) {
        console.error('Ошибка проверки новых сообщений:', error);
        return;
    }

    setMailNotification((count || 0) > 0);
}

// Индикатор сообщества доступен гостям; выбирать настроение могут только вошедшие пользователи.
refreshCommunityMood();
subscribeCommunityMood();

let currentNickname = '';
let viewedProfileId = null;

// Индикатор сообщества доступен гостям; выбирать настроение могут только вошедшие пользователи.
refreshCommunityMood();
subscribeCommunityMood();


/* =========================================
   ОТКРЫТИЕ ПРОФИЛЯ
========================================= */

function openProfile() {
    if (!currentUser) return;
    viewedProfileId = null;
    setOwnProfileControlsVisible(true);

    mainHomeSections.forEach(section => {
        section.style.display = 'none';
    });

    profilePage.hidden = false;
    profilePage.style.display = 'block';

    // Та же кнопка в шапке теперь возвращает на главную.
    profileButton.textContent = 'НА ГЛАВНУЮ';
    profileButton.setAttribute('aria-label', 'Вернуться на главную');

    document.querySelector('#profileNickname').textContent =
        currentNickname || 'ПОЛЬЗОВАТЕЛЬ';

    // Убираем отдельную дублирующую кнопку в верхней части профиля,
    // поскольку возврат теперь выполняется кнопкой в шапке сайта.
    profilePage.querySelector('#profileHomeTopButton')?.remove();
}


/* =========================================
   ВОЗВРАТ НА ГЛАВНУЮ
========================================= */

function closeProfile() {
    viewedProfileId = null;
    setOwnProfileControlsVisible(true);
    profilePage.hidden = true;
    profilePage.style.display = 'none';

    mainHomeSections.forEach(section => {
        section.style.display = '';
    });

    profileButton.textContent = currentNickname || 'ПРОФИЛЬ';
    profileButton.setAttribute('aria-label', 'Открыть профиль');
}


function setOwnProfileControlsVisible(isOwn) {
    ['#editProfileButton', '.avatar-upload', '#createPostButton', '#sortPostsButton',
     '#deletePostButton', '#profileLogout'].forEach(selector => {
        const element = profilePage.querySelector(selector);
        if (element) element.hidden = !isOwn;
    });
    const tools = profilePage.querySelector('.profile-post-tools');
    if (tools) tools.hidden = !isOwn;
    const heading = profilePage.querySelector('.profile-publications h3');
    if (heading) heading.textContent = isOwn ? 'МОИ ПУБЛИКАЦИИ' : 'ПУБЛИКАЦИИ';
}

async function openPublicProfile(userId) {
    if (!userId || !currentUser) return;
    if (userId === currentUser.id) {
        closeSocialModal();
        openProfile();
        return;
    }
    try {
        const { data: profile, error } = await supabaseClient
            .from('nh_profiles').select('id,nickname,avatar_url,bio').eq('id', userId).maybeSingle();
        if (error) throw error;
        if (!profile) {
            setSocialStatus('Профиль пользователя не найден.');
            return;
        }

        viewedProfileId = userId;
        closeSocialModal();
        mainHomeSections.forEach(section => { section.style.display = 'none'; });
        profilePage.hidden = false;
        profilePage.style.display = 'block';
        setOwnProfileControlsVisible(false);
        profileButton.textContent = 'НА ГЛАВНУЮ';
        profileButton.setAttribute('aria-label', 'Вернуться на главную');

        document.querySelector('#profileNickname').textContent = profile.nickname || 'ПОЛЬЗОВАТЕЛЬ';
        document.querySelector('#profileBio').textContent = profile.bio || 'Пользователь пока ничего не рассказал о себе.';
        document.querySelector('#profileAvatar').src = profile.avatar_url || 'loading.png';

        // Дата регистрации недоступна через публичную таблицу profiles.
        document.querySelector('#profileJoinDate').textContent = '—';

        const [{ data: articles, error: articlesError }, { data: friends, error: friendsError }] = await Promise.all([
            supabaseClient.from('nh_articles').select('id,title,excerpt,created_at').eq('author_id', userId).order('created_at', { ascending: false }),
            supabaseClient.from('nh_friendships').select('friend_id').eq('user_id', userId)
        ]);
        if (articlesError) throw articlesError;
        if (friendsError) throw friendsError;

        document.querySelector('#profilePostCount').textContent = String(articles?.length || 0);
        document.querySelector('#profileFriendCount').textContent = String(new Set((friends || []).map(x => x.friend_id)).size);
        document.querySelector('#profileFavoriteCount').textContent = '0';

        const posts = document.querySelector('#profilePosts');
        posts.replaceChildren();
        if (!articles?.length) {
            posts.textContent = 'ЗДЕСЬ ПОКА НЕТ ПУБЛИКАЦИЙ...';
        } else {
            articles.forEach(article => {
                const card = document.createElement('article');
                card.className = 'profile-article-item';
                const title = document.createElement('strong');
                title.textContent = article.title || 'БЕЗ НАЗВАНИЯ';
                const excerpt = document.createElement('span');
                excerpt.textContent = article.excerpt || '';
                const date = document.createElement('small');
                date.textContent = article.created_at ? new Date(article.created_at).toLocaleDateString() : '';
                card.append(title, excerpt, date);
                posts.append(card);
            });
        }
    } catch (error) {
        console.error('Не удалось открыть профиль пользователя:', error);
        alert('Не удалось загрузить профиль пользователя.');
    }
}

homeButton?.addEventListener('click', closeProfile);

// Редактирование ника и информации о себе — отдельное удобное окно.
const editProfileButton = document.querySelector('#editProfileButton');

function openProfileEditor() {
    if (!currentUser) return;

    let modal = document.querySelector('#profileEditModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'profileEditModal';
        modal.className = 'profile-edit-modal';
        modal.innerHTML = `
            <section class="profile-edit-window" role="dialog" aria-modal="true" aria-labelledby="profileEditTitle">
                <header class="profile-edit-heading">
                    <strong id="profileEditTitle">НОВЫЙ ГОРИЗОНТ — EDIT PROFILE</strong>
                    <button type="button" id="closeProfileEdit" aria-label="Закрыть">×</button>
                </header>
                <div class="profile-edit-content">
                    <label for="editNicknameInput">ТВОЙ НИКНЕЙМ</label>
                    <input id="editNicknameInput" type="text" maxlength="20" minlength="2" placeholder="От 2 до 20 символов">
                    <label for="editBioInput">О СЕБЕ</label>
                    <textarea id="editBioInput" rows="6" maxlength="500" placeholder="Напиши несколько слов о себе..."></textarea>
                    <small class="profile-edit-hint">Можно написать до 500 символов.</small>
                    <p id="profileEditStatus" aria-live="polite"></p>
                    <div class="profile-edit-actions">
                        <button type="button" id="cancelProfileEdit">ОТМЕНА</button>
                        <button type="button" id="saveProfileEdit">СОХРАНИТЬ</button>
                    </div>
                </div>
            </section>`;
        document.body.append(modal);

        const close = () => { modal.hidden = true; document.body.classList.remove('modal-open'); };
        modal.querySelector('#closeProfileEdit').addEventListener('click', close);
        modal.querySelector('#cancelProfileEdit').addEventListener('click', close);
        modal.addEventListener('click', event => { if (event.target === modal) close(); });
        modal.querySelector('#saveProfileEdit').addEventListener('click', async () => {
            const nickname = modal.querySelector('#editNicknameInput').value.trim();
            const bio = modal.querySelector('#editBioInput').value.trim();
            const status = modal.querySelector('#profileEditStatus');
            const saveButton = modal.querySelector('#saveProfileEdit');

            if (nickname.length < 2 || nickname.length > 20) {
                status.textContent = 'Никнейм должен содержать от 2 до 20 символов.';
                return;
            }

            saveButton.disabled = true;
            status.textContent = 'СОХРАНЯЕМ...';
            try {
                const { error } = await supabaseClient.from('nh_profiles').upsert({
                    id: currentUser.id,
                    nickname,
                    bio
                }, { onConflict: 'id' });
                if (error) throw error;

                currentNickname = nickname;
                document.querySelector('#profileNickname').textContent = nickname;
                profileButton.textContent = (!profilePage.hidden && profilePage.style.display !== 'none') ? 'НА ГЛАВНУЮ' : nickname;
                const bioElement = document.querySelector('#profileBio');
                if (bioElement) bioElement.textContent = bio || 'Пользователь пока ничего не рассказал о себе.';
                status.textContent = 'ПРОФИЛЬ СОХРАНЁН!';
                await loadMyArticles();
                setTimeout(close, 450);
            } catch (error) {
                console.error('Ошибка сохранения профиля:', error);
                status.textContent = 'НЕ УДАЛОСЬ СОХРАНИТЬ. ПРОВЕРЬ, ЧТО В profiles ЕСТЬ КОЛОНКА bio.';
            } finally {
                saveButton.disabled = false;
            }
        });
    }

    modal.querySelector('#editNicknameInput').value = currentNickname || '';
    const currentBio = document.querySelector('#profileBio')?.textContent || '';
    modal.querySelector('#editBioInput').value = currentBio === 'Пользователь пока ничего не рассказал о себе.' ? '' : currentBio;
    modal.querySelector('#profileEditStatus').textContent = '';
    modal.hidden = false;
    document.body.classList.add('modal-open');
    modal.querySelector('#editNicknameInput').focus();
}

editProfileButton?.addEventListener('click', openProfileEditor);


/* =========================================
   КНОПКА ПРОФИЛЯ
========================================= */

profileButton.addEventListener('click', () => {
    if (!currentUser) {
        authModal.hidden = false;
        return;
    }

    const profileIsOpen = !profilePage.hidden && profilePage.style.display !== 'none';

    if (profileIsOpen) {
        closeProfile();
    } else {
        openProfile();
    }
});


/* =========================================
   ЗАКРЫТИЕ ОКНА АВТОРИЗАЦИИ
========================================= */

closeAuthButton.addEventListener('click', () => {
    authModal.hidden = true;
});

authModal.addEventListener('click', event => {
    if (event.target === authModal) {
        authModal.hidden = true;
    }
});


/* =========================================
   ПЕРЕКЛЮЧЕНИЕ РЕГИСТРАЦИИ И ВХОДА
========================================= */

registerButton.addEventListener('click', () => {
    authEmailGroup.style.display = 'flex';
    authEmailGroup.style.flexDirection = 'column';
    authEmailGroup.style.gap = '10px';

    authTitle.textContent = 'СОЗДАНИЕ ПРОФИЛЯ';
});

loginButton.addEventListener('click', () => {
    authEmailGroup.style.display = 'none';

    authTitle.textContent = 'ВХОД В ПРОФИЛЬ';
});


/* =========================================
   ЗАГРУЗКА ДАННЫХ ПОЛЬЗОВАТЕЛЯ
========================================= */

async function loadUserProfile(user) {
    currentUser = user;

    const { data, error } = await supabaseClient
        .from('nh_profiles')
        .select('nickname, avatar_url, bio')
        .eq('id', user.id)
        .single();

    if (error) {
        console.error('Ошибка загрузки профиля:', error.message);
    }

    currentNickname =
        data?.nickname ||
        user.user_metadata?.nickname ||
        'ПОЛЬЗОВАТЕЛЬ';

    const profileIsOpen = !profilePage.hidden && profilePage.style.display !== 'none';
    profileButton.textContent = profileIsOpen ? 'НА ГЛАВНУЮ' : currentNickname;
    profileButton.setAttribute('aria-label', profileIsOpen ? 'Вернуться на главную' : 'Открыть профиль');

    document.querySelector('#profileNickname').textContent = currentNickname;
    const bioElement = document.querySelector('#profileBio');
    if (bioElement) bioElement.textContent = data?.bio || 'Пользователь пока ничего не рассказал о себе.';

    if (data?.avatar_url) {
        profileAvatar.src = data.avatar_url;
    } else {
        profileAvatar.src = 'loading.png';
    }

    logoutButton.hidden = false;

    if (typeof loadMyArticles === 'function') {
        await loadMyArticles();
    }
    await Promise.all([loadPaintMessages(), refreshSocialData(), loadMyMood(), refreshCommunityMood()]);
    subscribePaintMessages();
    subscribeSocialRealtime();
}


/* =========================================
   ЗАГРУЗКА ФОТОГРАФИИ ПРОФИЛЯ
========================================= */

avatarUpload?.addEventListener('change', async () => {
    const file = avatarUpload.files[0];

    if (!file) return;

    if (!currentUser) {
        alert('Сначала войди в свой аккаунт.');
        avatarUpload.value = '';
        return;
    }
        // Проверяем авторизацию
    if (!currentUser) {
        alert('Сначала войди в свой аккаунт.');
        avatarUpload.value = '';
        return;
    }

    // Проверяем формат фотографии
    const allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
        alert('Можно загрузить только JPG, PNG или WEBP.');
        avatarUpload.value = '';
        return;
    }

    // Проверяем размер фотографии
    if (file.size > 5 * 1024 * 1024) {
        alert('Фотография должна быть не больше 5 МБ.');
        avatarUpload.value = '';
        return;
    }

    const originalButtonText = document.querySelector('.avatar-upload')?.textContent;

    const uploadLabel = document.querySelector('.avatar-upload');

    if (uploadLabel) {
        uploadLabel.textContent = 'ЗАГРУЗКА...';
        uploadLabel.style.pointerEvents = 'none';
    }

    try {
        // Показываем предварительный просмотр
        const previewUrl = URL.createObjectURL(file);
        profileAvatar.src = previewUrl;

        // Определяем расширение файла
        const extensions = {
            'image/jpeg': 'jpg',
            'image/png': 'png',
            'image/webp': 'webp'
        };

        const extension = extensions[file.type];

        // Создаём уникальный путь внутри папки пользователя
        const filePath =
            `${currentUser.id}/${Date.now()}.${extension}`;

        // Загружаем фотографию в Supabase Storage
        const { error: uploadError } = await supabaseClient
            .storage
            .from('nh-avatars')
            .upload(filePath, file, {
                cacheControl: '3600',
                upsert: false,
                contentType: file.type
            });

        if (uploadError) {
            throw uploadError;
        }

        // Получаем публичную ссылку
        const { data: publicData } = supabaseClient
            .storage
            .from('nh-avatars')
            .getPublicUrl(filePath);

        const avatarUrl = publicData.publicUrl;

        // Сохраняем ссылку в таблице profiles
        const { error: updateError } = await supabaseClient
            .from('nh_profiles')
            .update({
                avatar_url: avatarUrl
            })
            .eq('id', currentUser.id);

        if (updateError) {
            throw updateError;
        }

        // Показываем загруженную фотографию
        profileAvatar.src = avatarUrl;

        alert('Фотография профиля успешно обновлена!');

    } catch (error) {
        console.error('Ошибка загрузки фотографии:', error);

        profileAvatar.src = 'loading.png';

        alert(
            'Не удалось загрузить фотографию.\n\n' +
            'Проверь настройки Supabase Storage и подключение к интернету.'
        );

    } finally {
        if (uploadLabel) {
            uploadLabel.textContent = originalButtonText || 'ЗАГРУЗИТЬ ФОТО';
            uploadLabel.style.pointerEvents = '';
        }

        avatarUpload.value = '';
    }
});


/* =========================================
   РЕГИСТРАЦИЯ
========================================= */

registerButton.addEventListener('click', async () => {
    const nickname = authNickname.value.trim();
    const email = authEmail.value.trim();
    const password = authPassword.value;

    authStatus.textContent = '';

    if (nickname.length < 2 || nickname.length > 20) {
        authStatus.textContent =
            'Никнейм должен содержать от 2 до 20 символов.';
        return;
    }

    if (!email || !email.includes('@')) {
        authStatus.textContent = 'Введи правильную почту.';
        return;
    }

    if (password.length < 8) {
        authStatus.textContent =
            'Пароль должен содержать минимум 8 символов.';
        return;
    }

    registerButton.disabled = true;
    authStatus.textContent = 'Создаём профиль...';

    try {
        const { error } = await supabaseClient.auth.signUp({
            email: email,
            password: password,
            options: {
                data: {
                    nickname: nickname
                },
                emailRedirectTo: 'http://127.0.0.1:5500/index.html'
            }
        });

        if (error) throw error;

        authStatus.textContent =
            'Профиль создан! Проверь почту и подтверди регистрацию.';

    } catch (error) {
        authStatus.textContent = error.message;

    } finally {
        registerButton.disabled = false;
    }
});


/* =========================================
   ВХОД ПО НИКНЕЙМУ И ПАРОЛЮ
========================================= */

loginButton.addEventListener('click', async () => {
    const nickname = authNickname.value.trim();
    const password = authPassword.value;

    authStatus.textContent = '';

    if (nickname.length < 2 || password.length < 8) {
        authStatus.textContent = 'Проверь никнейм и пароль.';
        return;
    }

    loginButton.disabled = true;
    authStatus.textContent = 'Выполняется вход...';

    try {
        const { data, error } =
            await supabaseClient.functions.invoke(
                'login-by-nickname',
                {
                    body: {
                        nickname: nickname,
                        password: password
                    }
                }
            );

        if (error) throw error;

        if (!data?.access_token || !data?.refresh_token) {
            throw new Error('Не удалось выполнить вход.');
        }

        const { data: sessionData, error: sessionError } =
            await supabaseClient.auth.setSession({
                access_token: data.access_token,
                refresh_token: data.refresh_token
            });

        if (sessionError) throw sessionError;

        await loadUserProfile(sessionData.user);

        authStatus.textContent = 'Вход выполнен успешно!';

        authModal.hidden = true;

        openProfile();

        authPassword.value = '';

    } catch (error) {
        authStatus.textContent =
            'Ошибка входа. Проверь никнейм и пароль.';

        console.error('Ошибка входа:', error);

    } finally {
        loginButton.disabled = false;
    }
});


/* =========================================
   ВОССТАНОВЛЕНИЕ СЕССИИ
========================================= */

async function restoreSession() {
    const { data, error } =
        await supabaseClient.auth.getSession();

    if (error) {
        console.error(
            'Ошибка восстановления входа:',
            error.message
        );
        return;
    }

    if (data.session) {
        await loadUserProfile(data.session.user);
    }
}

restoreSession();


/* =========================================
   ВЫХОД ИЗ АККАУНТА
========================================= */

async function logout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        console.error('Ошибка выхода:', error.message);
        return;
    }

    currentUser = null;
    currentNickname = '';
    setSelectedMood(null);
    if (paintRealtimeChannel) { supabaseClient.removeChannel(paintRealtimeChannel); paintRealtimeChannel = null; }
    socialRealtimeChannels.forEach(ch => supabaseClient.removeChannel(ch)); socialRealtimeChannels = [];
    userMessages?.replaceChildren();
    closeSocialModal();

    profileButton.textContent = 'ПРОФИЛЬ';

    profileAvatar.src = 'loading.png';

    closeProfile();

    authModal.hidden = true;
    logoutButton.hidden = true;

    authStatus.textContent = '';

    authNickname.value = '';
    authEmail.value = '';
    authPassword.value = '';

    authEmailGroup.style.display = 'flex';
    authTitle.textContent = 'ТВОЙ ПРОФИЛЬ';
}

logoutButton.addEventListener('click', logout);
profileLogout?.addEventListener('click', logout);


/* =========================================
   НОВЫЙ ГОРИЗОНТ — СОЗДАНИЕ И ПРОСМОТР новостей
========================================= */

const articlesList = document.querySelector('#articlesList');
const readerTitle = document.querySelector('#readerTitle');
const readerMeta = document.querySelector('#readerMeta');
const readerBody = document.querySelector('#readerBody');
const readerGallery = document.querySelector('#readerGallery');
const myArticlesList = document.querySelector('#profilePosts');
const myArticlesCount = document.querySelector('#profilePostCount');
const articleEditorModal = document.querySelector('#articleEditorModal');
const articleReaderModal = document.querySelector('#articleReaderModal');
const articleForm = document.querySelector('#articleForm');
const createPostButton = document.querySelector('#createPostButton');
const sortPostsButton = document.querySelector('#sortPostsButton');
const deletePostButton = document.querySelector('#deletePostButton');

const articleTitleInput = document.querySelector('#articleTitle');
const articleBodyInput = document.querySelector('#articleBody');
const articleImagesInput = document.querySelector('#articleImages');
const articleMusicInput = document.querySelector('#articleMusic');
const articleImagePreview = document.querySelector('#articleImagePreview');
const articleMusicName = document.querySelector('#articleMusicName');
const articleExcerptLimit = document.querySelector('#articleExcerptLimit');
const articleExcerpt = document.querySelector('#articleExcerpt');
const articleExcerptCount = document.querySelector('#articleExcerptCount');
const articleExcerptMax = document.querySelector('#articleExcerptMax');
const articleCoverSelect = document.querySelector('#articleCoverSelect');
const articleFormStatus = document.querySelector('#articleFormStatus');
const publishArticleButton = document.querySelector('#publishArticleButton');

let myArticles = [];
let selectedArticleId = null;
let myArticlesAscending = false;
let imagePreviewUrls = [];
let activeArticleSection = 'all';

const ARTICLE_SECTIONS = {
    out: { title: 'OUT', description: 'Путешествия, вечеринки, фестивали, концерты, интересные места и локальные события.' },
    ride: { title: 'RIDE', description: 'Движение, транспорт, маршруты путешествий, поездки и прогулки.' },
    tide: { title: 'TIDE', description: 'Чувства и внутренний мир: отношения, дружба, одиночество, тревога и кризисы.' },
    now: { title: 'NOW', description: 'То, что происходит сейчас: музыка, кино, интернет и события в мире.' },
    who: { title: 'WHO', description: 'Люди, контакты и рекомендации — например, хорошие местные мастера и специалисты.' },
    wtf: { title: 'WTF', description: 'Странности, непонимание, раздражающие события и возможность высказаться.' }
};

// Добавляем выбор раздела в форму новости, не требуя ручного изменения HTML.
const articleSectionSelect = document.createElement('select');
articleSectionSelect.id = 'articleSection';
articleSectionSelect.required = true;
articleSectionSelect.setAttribute('aria-label', 'Раздел новости');
articleSectionSelect.className = 'article-section-select';
articleSectionSelect.style.cssText = 'display:block;width:100%;max-width:100%;min-width:0;box-sizing:border-box;padding:9px 10px;margin:8px 0 6px;border:3px solid #050505;background:#fff;color:#111;font-family:Arial,sans-serif;font-size:12px;line-height:1.35;';
articleSectionSelect.innerHTML = '<option value="">ВЫБЕРИ РАЗДЕЛ новости</option>' + Object.entries(ARTICLE_SECTIONS).map(([key, value]) => `<option value="${key}">${value.title} — ${value.description}</option>`).join('');
Array.from(articleSectionSelect.options).forEach(option => { option.style.fontFamily = 'Arial, sans-serif'; option.style.fontSize = '10px'; });
const articleCardSettingsElement = document.querySelector('.article-card-settings');
if (articleCardSettingsElement) {
    const sectionLabel = document.createElement('label');
    sectionLabel.htmlFor = 'articleSection';
    sectionLabel.textContent = 'РАЗДЕЛ ПУБЛИКАЦИИ';
    const sectionHint = document.createElement('small');
    sectionHint.id = 'articleSectionHint';
    sectionHint.className = 'article-section-hint';
    sectionHint.textContent = 'Выбери раздел, к которому относится твоя новость.';
    articleCardSettingsElement.parentNode.insertBefore(sectionLabel, articleCardSettingsElement);
    articleCardSettingsElement.parentNode.insertBefore(articleSectionSelect, articleCardSettingsElement);
    articleCardSettingsElement.parentNode.insertBefore(sectionHint, articleCardSettingsElement);
    articleSectionSelect.addEventListener('change', () => {
        sectionHint.textContent = ARTICLE_SECTIONS[articleSectionSelect.value]?.description || 'Выбери раздел, к которому относится твоя новость.';
    });
}

// Панель раздела: поиск и случайная публикация. Чата в разделах нет.
(function setupSectionTools() {
    const lower = document.querySelector('.lower');
    const articles = document.querySelector('#articlesList');
    if (!lower || !articles || document.querySelector('#sectionTools')) return;

    const tools = document.createElement('section');
    tools.id = 'sectionTools';
    tools.className = 'section-tools';
    tools.hidden = true;
    tools.innerHTML = `
        <div class="section-intro">
            <div>
                <h2 id="sectionHeading"></h2>
                <p id="sectionDescription"></p>
            </div>
        </div>
        <div class="section-actions">
            <label class="section-search-wrap">
                <span class="sr-only">Поиск по новостям раздела</span>
                <input id="sectionArticleSearch" type="search" placeholder="ПОИСК ПО новостьМ...">
            </label>
            <button type="button" id="randomSectionArticle">ПОКАЗАТЬ СЛУЧАЙНУЮ новость</button>
        </div>`;
    lower.insertBefore(tools, articles);

    const search = tools.querySelector('#sectionArticleSearch');
    let timer;
    search.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => renderSectionArticles(search.value), 160);
    });
    tools.querySelector('#randomSectionArticle').addEventListener('click', () => {
        const q = search.value.trim().toLocaleLowerCase('ru');
        const candidates = (allPublicArticlesCache || []).filter(article =>
            article.section === activeArticleSection &&
            (!q || [article.title, article.excerpt, article.body, article.author_nickname]
                .filter(Boolean).join(' ').toLocaleLowerCase('ru').includes(q))
        );
        if (!candidates.length) {
            alert('В ЭТОМ РАЗДЕЛЕ ПОКА НЕТ новостей ДЛЯ ВЫБОРА.');
            return;
        }
        openArticleReader(candidates[Math.floor(Math.random() * candidates.length)].id);
    });
})();

function renderSectionArticles(query = '') {
    if (!articlesList) return;
    const normalized = query.trim().toLocaleLowerCase('ru');
    let matches = (allPublicArticlesCache || []).filter(article => article.section === activeArticleSection);
    if (normalized) {
        matches = matches.filter(article => [
            article.title, article.excerpt, article.body, article.author_nickname
        ].filter(Boolean).join(' ').toLocaleLowerCase('ru').includes(normalized));
    }
    const pinned = getPinnedArticleIds();
    matches.sort((a, b) => Number(pinned.includes(String(b.id))) - Number(pinned.includes(String(a.id))));
    articlesList.replaceChildren();
    if (!matches.length) {
        const empty = document.createElement('p');
        empty.className = 'articles-empty';
        empty.textContent = normalized ? 'ПО ЭТОМУ ЗАПРОСУ НИЧЕГО НЕ НАЙДЕНО.' : 'В ЭТОМ РАЗДЕЛЕ ПОКА НЕТ новостей.';
        articlesList.append(empty);
        return;
    }
    const count = document.createElement('p');
    count.className = 'articles-search-count';
    count.textContent = `новостей В РАЗДЕЛЕ: ${matches.length}`;
    articlesList.append(count);
    matches.forEach(article => articlesList.append(createHomeArticleCard(article)));
}

function filterArticlesBySection(section) {
    activeArticleSection = section;
    const isHome = section === 'all';
    const paint = document.querySelector('#paintWindow');
    const tools = document.querySelector('#sectionTools');
    const lower = document.querySelector('.lower');
    const folderImage = document.querySelector('.folder-icon');
    const navButtons = document.querySelectorAll('.nav button');

    paint?.classList.toggle('section-chat-hidden', !isHome);
    lower?.classList.toggle('section-page-open', !isHome);
    if (tools) tools.hidden = isHome;

    navButtons.forEach(button => {
        const key = button.textContent.trim().toLowerCase();
        button.classList.toggle('active', isHome ? key === 'out' && section === 'all' : key === section);
        button.setAttribute('aria-pressed', String(isHome ? key === 'out' : key === section));
    });

    if (folderImage) {
        folderImage.src = isHome ? 'folder.png' : `folder-${section}.png`;
        folderImage.alt = isHome ? 'Папка НОВЫЙ ГОРИЗОНТ' : `Папка раздела ${section.toUpperCase()}`;
        folderImage.onerror = () => { folderImage.onerror = null; folderImage.src = 'folder.png'; };
    }

    const heading = document.querySelector('#sectionHeading');
    const description = document.querySelector('#sectionDescription');
    if (heading) heading.textContent = isHome ? '' : ARTICLE_SECTIONS[section]?.title || section.toUpperCase();
    if (description) description.textContent = isHome ? '' : ARTICLE_SECTIONS[section]?.description || '';

    const search = document.querySelector('#sectionArticleSearch');
    if (search) search.value = '';
    loadPublicArticles();
}



/* =========================================
   ОТКРЫТИЕ И ЗАКРЫТИЕ ОКОН
========================================= */

function openArticleEditor() {
    if (!currentUser) {
        alert('Сначала войди в свой аккаунт, чтобы написать новость.');
        authModal.hidden = false;
        return;
    }

    resetArticleForm();
    articleEditorModal.hidden = false;
    document.body.classList.add('modal-open');
    articleTitleInput.focus();
}

function closeArticleEditor() {
    articleEditorModal.hidden = true;
    document.body.classList.remove('modal-open');
    resetArticleForm();
}

function closeArticleReader() {
    articleReaderModal.hidden = true;
    document.body.classList.remove('modal-open');

    const audio = document.querySelector('#readerAudio');
    audio.pause();
    audio.removeAttribute('src');
}

createPostButton?.addEventListener('click', openArticleEditor);
document.querySelector('#closeArticleEditor')?.addEventListener('click', closeArticleEditor);
document.querySelector('#cancelArticleButton')?.addEventListener('click', closeArticleEditor);
document.querySelector('#closeArticleReader')?.addEventListener('click', closeArticleReader);

[articleEditorModal, articleReaderModal].forEach(modal => {
    modal?.addEventListener('click', event => {
        if (event.target === modal) {
            if (modal === articleEditorModal) closeArticleEditor();
            else closeArticleReader();
        }
    });
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        if (articleEditorModal && !articleEditorModal.hidden) closeArticleEditor();
        if (articleReaderModal && !articleReaderModal.hidden) closeArticleReader();
    }
});


/* =========================================
   ОГРАНИЧЕНИЕ ДЛИНЫ АНОНСА
========================================= */

function updateExcerptLimit() {
    const limit = 100;
    if (articleExcerptLimit) {
        articleExcerptLimit.value = limit;
        articleExcerptLimit.max = limit;
        articleExcerptLimit.min = limit;
        articleExcerptLimit.disabled = true;
        articleExcerptLimit.closest('label')?.remove();
        articleExcerptLimit.style.display = 'none';
    }
    articleExcerpt.maxLength = limit;
    if (articleExcerptMax) articleExcerptMax.textContent = String(limit);
    if (articleExcerpt.value.length > limit) articleExcerpt.value = articleExcerpt.value.slice(0, limit);
    if (articleExcerptCount) articleExcerptCount.textContent = String(articleExcerpt.value.length);
}

updateExcerptLimit();
articleExcerpt?.addEventListener('input', () => {
    articleExcerptCount.textContent = articleExcerpt.value.length;
});


/* =========================================
   ПРЕДПРОСМОТР ИЗОБРАЖЕНИЙ
========================================= */

articleImagesInput?.addEventListener('change', () => {
    imagePreviewUrls.forEach(url => URL.revokeObjectURL(url));
    imagePreviewUrls = [];
    articleImagePreview.replaceChildren();
    articleCoverSelect.innerHTML = '<option value="">Без фотографии</option>';

    const files = Array.from(articleImagesInput.files || []);

    if (files.length > 5) {
        alert('Можно добавить не больше пяти изображений.');
        articleImagesInput.value = '';
        return;
    }

    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

    for (const file of files) {
        if (!validTypes.includes(file.type)) {
            alert('Для изображений доступны JPG, PNG, WEBP и GIF.');
            articleImagesInput.value = '';
            articleImagePreview.replaceChildren();
            articleCoverSelect.innerHTML = '<option value="">Без фотографии</option>';
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            alert(`Файл «${file.name}» больше 5 МБ.`);
            articleImagesInput.value = '';
            articleImagePreview.replaceChildren();
            articleCoverSelect.innerHTML = '<option value="">Без фотографии</option>';
            return;
        }
    }

    files.forEach((file, index) => {
        const url = URL.createObjectURL(file);
        imagePreviewUrls.push(url);

        const preview = document.createElement('div');
        preview.className = 'article-image-preview-item';

        const image = document.createElement('img');
        image.src = url;
        image.alt = `Изображение ${index + 1}`;

        const number = document.createElement('span');
        number.textContent = String(index + 1);

        preview.append(image, number);
        articleImagePreview.append(preview);

        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = `ФОТО ${index + 1} — ${file.name}`;
        articleCoverSelect.append(option);
    });
});


/* =========================================
   ВЫБОР МУЗЫКИ
========================================= */

articleMusicInput?.addEventListener('change', () => {
    const file = articleMusicInput.files?.[0];

    if (!file) {
        articleMusicName.textContent = 'МУЗЫКА НЕ ВЫБРАНА';
        return;
    }

    const allowedAudio = [
        'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav',
        'audio/ogg', 'audio/mp4', 'audio/aac', 'audio/x-m4a'
    ];

    if (!allowedAudio.includes(file.type) && !/\.(mp3|wav|ogg|aac|m4a)$/i.test(file.name)) {
        alert('Выбери аудиофайл MP3, WAV, OGG, AAC или M4A.');
        articleMusicInput.value = '';
        articleMusicName.textContent = 'МУЗЫКА НЕ ВЫБРАНА';
        return;
    }

    articleMusicName.textContent = file.name;
});
/* =========================================
   ОЧИСТКА ФОРМЫ новости
========================================= */

function resetArticleForm() {
    articleForm.reset();

    articleImagePreview.replaceChildren();
    articleCoverSelect.innerHTML =
        '<option value="">Без фотографии</option>';

    articleMusicName.textContent = 'МУЗЫКА НЕ ВЫБРАНА';

    articleFormStatus.textContent = '';

    articleExcerptLimit.value = 100;
    articleExcerpt.maxLength = 100;
    articleExcerptMax.textContent = '100';
    articleExcerptCount.textContent = '0';
    articleSectionSelect.value = '';

    imagePreviewUrls.forEach(url => URL.revokeObjectURL(url));
    imagePreviewUrls = [];

    publishArticleButton.disabled = false;
    publishArticleButton.textContent = 'ОПУБЛИКОВАТЬ';
}


/* =========================================
   ПУБЛИКАЦИЯ новости
========================================= */

articleForm?.addEventListener('submit', async event => {
    event.preventDefault();

    if (!currentUser) {
        articleFormStatus.textContent = 'СНАЧАЛА ВОЙДИ В АККАУНТ.';
        return;
    }

    const title = articleTitleInput.value.trim();
    const body = articleBodyInput.value.trim();
    const excerpt = articleExcerpt.value.trim();
    const excerptLimit = 100;
    const section = articleSectionSelect.value;

    if (!title || !body || !excerpt || !section) {
        articleFormStatus.textContent = 'ЗАПОЛНИ ЗАГОЛОВОК, ТЕКСТ, АНОНС И ВЫБЕРИ РАЗДЕЛ.';
        return;
    }

    if (excerpt.length > 100) {
        articleFormStatus.textContent =
            'АНОНС ПРЕВЫШАЕТ УСТАНОВЛЕННОЕ ОГРАНИЧЕНИЕ.';
        return;
    }

    const imageFiles = Array.from(articleImagesInput.files || []);

    if (imageFiles.length > 5) {
        articleFormStatus.textContent =
            'МОЖНО ЗАГРУЗИТЬ НЕ БОЛЬШЕ 5 ФОТОГРАФИЙ.';
        return;
    }

    publishArticleButton.disabled = true;
    publishArticleButton.textContent = 'ПУБЛИКАЦИЯ...';
    articleFormStatus.textContent = 'ЗАГРУЖАЕМ МАТЕРИАЛЫ...';

    try {
        const imageUrls = [];

        // Загружаем фотографии
        for (let i = 0; i < imageFiles.length; i++) {
            const file = imageFiles[i];
            const extension = file.name.split('.').pop().toLowerCase();

            const filePath =
                `${currentUser.id}/${Date.now()}-${i}.${extension}`;

            const { error: uploadError } = await supabaseClient
                .storage
                .from('nh-article-media')
                .upload(filePath, file, {
                    cacheControl: '3600',
                    upsert: false,
                    contentType: file.type
                });

            if (uploadError) throw uploadError;

            const { data: publicData } = supabaseClient
                .storage
                .from('nh-article-media')
                .getPublicUrl(filePath);

            imageUrls.push(publicData.publicUrl);
        }

        // Загружаем музыку
        let audioUrl = null;
        const audioFile = articleMusicInput.files?.[0];

        if (audioFile) {
            const extension = audioFile.name.split('.').pop().toLowerCase();

            const audioPath =
                `${currentUser.id}/${Date.now()}-music.${extension}`;

            const { error: audioError } = await supabaseClient
                .storage
                .from('nh-article-media')
                .upload(audioPath, audioFile, {
                    cacheControl: '3600',
                    upsert: false,
                    contentType: audioFile.type
                });

            if (audioError) throw audioError;

            const { data: audioData } = supabaseClient
                .storage
                .from('nh-article-media')
                .getPublicUrl(audioPath);

            audioUrl = audioData.publicUrl;
        }

        // Выбираем обложку для главной страницы
        const coverIndex = articleCoverSelect.value === ''
            ? -1
            : Number(articleCoverSelect.value);

        const coverImageUrl =
            coverIndex >= 0 ? imageUrls[coverIndex] : null;

        // Сохраняем новость в Supabase
        const { error: insertError } = await supabaseClient
            .from('nh_articles')
            .insert({
                author_id: currentUser.id,
                author_nickname: currentNickname,
                section: section,
                title: title,
                body: body,
                excerpt: excerpt,
                excerpt_limit: excerptLimit,
                image_urls: imageUrls,
                cover_image_url: coverImageUrl,
                audio_url: audioUrl
            });

        if (insertError) throw insertError;

        articleFormStatus.textContent = 'новость ОПУБЛИКОВАНА!';

        await Promise.all([
            loadPublicArticles(),
            loadMyArticles()
        ]);

        closeArticleEditor();

        alert('ТВОЯ новость УСПЕШНО ОПУБЛИКОВАНА!');

    } catch (error) {
        console.error('Ошибка публикации новости:', error);

        articleFormStatus.textContent =
            'НЕ УДАЛОСЬ ОПУБЛИКОВАТЬ НОВОСТЬ. ПРОВЕРЬ SUPABASE.';

    } finally {
        publishArticleButton.disabled = false;
        publishArticleButton.textContent = 'ОПУБЛИКОВАТЬ';
    }
});


/* =========================================
   ПОИСК И ЗАКРЕПЛЕНИЕ ПУБЛИКАЦИЙ
========================================= */

let allPublicArticlesCache = [];

function getPinnedArticleIds() {
    try {
        const stored = JSON.parse(localStorage.getItem('outridePinnedArticles') || '[]');
        return Array.isArray(stored) ? stored.map(String) : [];
    } catch {
        return [];
    }
}

function setPinnedArticleIds(ids) {
    try {
        localStorage.setItem('outridePinnedArticles', JSON.stringify([...new Set(ids.map(String))]));
    } catch (error) {
        console.warn('Не удалось сохранить закреплённые новости:', error);
    }
}

function updatePinModeHint() {
    const hint = document.querySelector('.pin-mode-hint');
    if (hint) hint.remove();

    if (!pinModeEnabled) return;

    const notice = document.createElement('div');
    notice.className = 'pin-mode-hint';
    notice.textContent = 'РЕЖИМ ЗАКРЕПЛЕНИЯ: нажми на карточку новости';
    document.body.appendChild(notice);
}

function toggleArticlePin(articleId) {
    const id = String(articleId);
    const pinned = getPinnedArticleIds();
    const isPinned = pinned.includes(id);

    setPinnedArticleIds(isPinned ? pinned.filter(item => item !== id) : [...pinned, id]);

    document.querySelectorAll(`.article[data-article-id="${CSS.escape(id)}"]`).forEach(card => {
        card.classList.toggle('pinned', !isPinned);
    });
}

articlesList?.addEventListener('click', event => {
    if (!pinModeEnabled) return;

    const card = event.target.closest('.article[data-article-id]');
    if (!card || event.target.closest('button')) return;

    toggleArticlePin(card.dataset.articleId);
    event.preventDefault();
});

async function searchAllPublicArticles(query) {
    if (!articlesList) return;

    const normalized = query.trim().toLocaleLowerCase('ru');

    if (!normalized) {
        loadPublicArticles();
        return;
    }

    articlesList.replaceChildren();

    const loading = document.createElement('p');
    loading.className = 'articles-empty';
    loading.textContent = 'ИЩЕМ ПО ВСЕМ ПУБЛИКАЦИЯМ...';
    articlesList.append(loading);

    const { data, error } = await supabaseClient
        .from('nh_articles')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Ошибка поиска новостей:', error);
        articlesList.replaceChildren();
        const failed = document.createElement('p');
        failed.className = 'articles-empty';
        failed.textContent = 'НЕ УДАЛОСЬ ВЫПОЛНИТЬ ПОИСК. ПОПРОБУЙ ПОЗЖЕ.';
        articlesList.append(failed);
        return;
    }

    allPublicArticlesCache = data || [];

    const matches = allPublicArticlesCache.filter(article => {
        const searchable = [
            article.title,
            article.excerpt,
            article.body,
            article.author_nickname,
            ARTICLE_SECTIONS[article.section]?.title,
            article.section
        ].filter(Boolean).join(' ').toLocaleLowerCase('ru');

        return searchable.includes(normalized);
    });

    matches.sort((a, b) => {
        const pinned = getPinnedArticleIds();
        const aPinned = pinned.includes(String(a.id));
        const bPinned = pinned.includes(String(b.id));
        return Number(bPinned) - Number(aPinned);
    });

    articlesList.replaceChildren();

    if (!matches.length) {
        const empty = document.createElement('p');
        empty.className = 'articles-empty';
        empty.textContent = 'ПО ЭТОМУ ЗАПРОСУ НИЧЕГО НЕ НАЙДЕНО.';
        articlesList.append(empty);
        return;
    }

    const heading = document.createElement('p');
    heading.className = 'articles-search-count';
    heading.textContent = `НАЙДЕНО новостей: ${matches.length}`;
    articlesList.append(heading);

    matches.forEach(article => articlesList.append(createHomeArticleCard(article)));
}


/* =========================================
   КАРТОЧКА новости НА ГЛАВНОЙ
========================================= */

function createHomeArticleCard(article) {
    const card = document.createElement('article');
    card.className = 'article';
    card.dataset.articleId = String(article.id);
    card.classList.toggle('pinned', getPinnedArticleIds().includes(String(article.id)));

    const row = document.createElement('div');
    row.className = 'article-row';

    const thumb = document.createElement('div');
    thumb.className = 'thumb';

    if (article.cover_image_url) {
        const image = document.createElement('img');
        image.src = article.cover_image_url;
        image.alt = article.title;
        image.loading = 'lazy';
        thumb.append(image);
    } else {
        thumb.textContent = '✦';
    }

    const description = document.createElement('div');
    description.className = 'article-card-description';

    const title = document.createElement('h3');
    title.textContent = article.title;

    const excerpt = document.createElement('p');
    excerpt.textContent = article.excerpt;

    const category = document.createElement('small');
    category.className = 'article-category';
    category.textContent = ARTICLE_SECTIONS[article.section]?.title || 'НОВЫЙ ГОРИЗОНТ';

    const author = document.createElement('small');
    author.textContent = `АВТОР: ${article.author_nickname || 'ПОЛЬЗОВАТЕЛЬ'}`;

    description.append(category, title, excerpt, author);
    row.append(thumb, description);

    const readButton = document.createElement('button');
    readButton.type = 'button';
    readButton.textContent = 'ЧИТАТЬ';

    readButton.addEventListener('click', () => {
        openArticleReader(article.id);
    });

    card.append(row, readButton);

    return card;
}


/* =========================================
   ЗАГРУЗКА ПУБЛИКАЦИЙ НА ГЛАВНУЮ
========================================= */

async function loadPublicArticles() {
    if (!articlesList) return;

    const { data, error } = await supabaseClient
        .from('nh_articles')
        .select('*')
        .order('created_at', { ascending: false });

    console.log('НОВОСТИ, ПОЛУЧЕННЫЕ С SUPABASE:', data);
    console.log('ОШИБКА ЗАГРУЗКИ НОВОСТЕЙ:', error);

    if (error) {
        console.error('Ошибка загрузки новостей:', error.message);

        articlesList.innerHTML =
            '<p class="articles-empty">НЕ УДАЛОСЬ ЗАГРУЗИТЬ НОВОСТИ.</p>';

        return;
    }

    articlesList.replaceChildren();

    if (!data || data.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'articles-empty';
        empty.textContent = 'ПОКА НЕТ ПУБЛИКАЦИЙ. СТАНЬ ПЕРВЫМ АВТОРОМ!';

        articlesList.append(empty);
        return;
    }

    allPublicArticlesCache = data || [];

    if (activeArticleSection !== 'all') {
        renderSectionArticles(document.querySelector('#sectionArticleSearch')?.value || '');
        return;
    }

    const filtered = [...data];
    const pinnedIds = getPinnedArticleIds();
    filtered.sort((a, b) =>
        Number(pinnedIds.includes(String(b.id))) -
        Number(pinnedIds.includes(String(a.id)))
    );
    // На главной остаются три последние публикации; в разделах выводится вся история.
    filtered.slice(0, 3).forEach(article => articlesList.append(createHomeArticleCard(article)));
}


/* =========================================
   ОТКРЫТИЕ ПОЛНОЙ новости
========================================= */


async function openArticleReader(articleId) {
    const readerTitle = document.querySelector('#readerTitle');
    const readerMeta = document.querySelector('#readerMeta');
    const readerBody = document.querySelector('#readerBody');
    const readerGallery = document.querySelector('#readerGallery');
    const readerAudio = document.querySelector('#readerAudio');

    if (!readerTitle || !readerMeta || !readerBody ||
        !readerGallery || !readerAudio) {
        console.error('Не найдены элементы окна чтения новости.');
        return;
    }

    readerTitle.textContent = 'ЗАГРУЗКА...';
    readerMeta.textContent = '';
    readerBody.textContent = '';
    readerGallery.replaceChildren();

    readerAudio.pause();
    readerAudio.removeAttribute('src');
    readerAudio.hidden = true;

    articleReaderModal.hidden = false;
    document.body.classList.add('modal-open');

    const { data: article, error } = await supabaseClient
        .from('nh_articles')
        .select('*')
        .eq('id', articleId)
        .single();

    if (error || !article) {
        console.error('Ошибка открытия новости:', error);
        readerTitle.textContent = 'НЕ УДАЛОСЬ ЗАГРУЗИТЬ НОВОСТЬ';
        readerBody.textContent = 'Не удалось получить публикацию.';
        return;
    }

    readerTitle.textContent = article.title;

    readerMeta.textContent =
        `${ARTICLE_SECTIONS[article.section]?.title || 'НОВЫЙ ГОРИЗОНТ'} · ` +
        `АВТОР: ${article.author_nickname || 'ПОЛЬЗОВАТЕЛЬ'} · ` +
        new Date(article.created_at).toLocaleDateString('ru-RU');

    readerBody.textContent = article.body;

    (Array.isArray(article.image_urls) ? article.image_urls : [])
        .forEach((url, index) => {
            const image = document.createElement('img');
            image.src = url;
            image.alt = `Фотография ${index + 1}`;
            image.loading = 'lazy';
            readerGallery.append(image);
        });

    if (article.audio_url) {
        readerAudio.src = article.audio_url;
        readerAudio.hidden = false;
        readerAudio.load();
    }
}


/* =========================================
   МОИ новости В ПРОФИЛЕ
========================================= */


/* =========================================
   МОИ новости В ПРОФИЛЕ
========================================= */

function renderMyArticles() {
    if (!myArticlesList) return;

    myArticlesList.replaceChildren();

    if (myArticlesCount) {
        myArticlesCount.textContent = String(myArticles.length);
    }

    if (myArticles.length === 0) {
        myArticlesList.textContent = 'У ТЕБЯ ПОКА НЕТ НОВОСТЕЙ.';
        selectedArticleId = null;
        return;
    }

    myArticles.forEach(article => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'profile-article-item';

        item.classList.toggle(
            'is-selected',
            selectedArticleId === article.id
        );

        const title = document.createElement('strong');
        title.textContent = article.title;

        const excerpt = document.createElement('span');
        excerpt.textContent = article.excerpt;

        const date = document.createElement('small');
        date.textContent =
            new Date(article.created_at).toLocaleDateString('ru-RU');

        item.append(title, excerpt, date);

        item.addEventListener('click', () => {
            selectedArticleId = article.id;
            openArticleReader(article.id);
        });

        myArticlesList.append(item);
    });
}


/* =========================================
   ЗАГРУЗКА МОИХ новостей
========================================= */

async function loadMyArticles() {
    if (!currentUser || !myArticlesList) return;

    const { data, error } = await supabaseClient
        .from('nh_articles')
        .select('*')
        .eq('author_id', currentUser.id)
        .order('created_at', { ascending: myArticlesAscending });

    if (error) {
        console.error('Ошибка загрузки моих новостей:', error);
        myArticlesList.textContent = 'НЕ УДАЛОСЬ ЗАГРУЗИТЬ НОВОСТИ.';
        return;
    }

    myArticles = data || [];

    if (!myArticles.some(article => article.id === selectedArticleId)) {
        selectedArticleId = myArticles[0]?.id || null;
    }

    renderMyArticles();
}


/* =========================================
   СОРТИРОВКА новостей
========================================= */

sortPostsButton?.addEventListener('click', async () => {
    myArticlesAscending = !myArticlesAscending;

    sortPostsButton.textContent = myArticlesAscending
        ? 'СНАЧАЛА СТАРЫЕ'
        : 'СНАЧАЛА НОВЫЕ';

    await loadMyArticles();
});


/* =========================================
   УДАЛЕНИЕ новости
========================================= */

deletePostButton?.addEventListener('click', async () => {
    if (!currentUser || !selectedArticleId) {
        alert('СНАЧАЛА ВЫБЕРИ НОВОСТЬ.');
        return;
    }

    const selected = myArticles.find(
        article => article.id === selectedArticleId
    );

    if (!selected) return;

    if (!confirm(`УДАЛИТЬ новость «${selected.title}»?`)) {
        return;
    }

    const mediaUrls = [
        ...(selected.image_urls || []),
        selected.audio_url
    ].filter(Boolean);

    const storagePaths = mediaUrls
        .map(url => {
            const marker = '/article-media/';
            const index = url.indexOf(marker);

            return index >= 0
                ? decodeURIComponent(url.slice(index + marker.length))
                : null;
        })
        .filter(Boolean);

    if (storagePaths.length) {
        const { error: storageError } = await supabaseClient
            .storage
            .from('nh-article-media')
            .remove(storagePaths);

        if (storageError) {
            console.error('Ошибка удаления медиа:', storageError);
        }
    }

    const { error } = await supabaseClient
        .from('nh_articles')
        .delete()
        .eq('id', selectedArticleId)
        .eq('author_id', currentUser.id);

    if (error) {
        console.error('Ошибка удаления новости:', error);
        alert('НЕ УДАЛОСЬ УДАЛИТЬ НОВОСТЬ. ПРОВЕРЬ ПРАВА ДОСТУПА.');
        return;
    }

    selectedArticleId = null;

    await Promise.all([
        loadMyArticles(),
        loadPublicArticles()
    ]);

    alert('новость УДАЛЕНА.');
});


/* =========================================
   НОВЫЙ ГОРИЗОНТ: ДРУЗЬЯ И ЛИЧНЫЕ СООБЩЕНИЯ
========================================= */
const socialModal = document.querySelector('#socialModal');
const socialStatus = document.querySelector('#socialStatus');
const socialConversations = document.querySelector('#socialConversations');
const privateChatMessages = document.querySelector('#privateChatMessages');
const privateMessageInput = document.querySelector('#privateMessageInput');
const privateMessageSend = document.querySelector('#privateMessageSend');
let activePrivateFriend = null;
let socialRealtimeChannels = [];

function setSocialStatus(message) { if (socialStatus) socialStatus.textContent = message || ''; }
function openSocialModal(tab = 'messages') {
    if (!currentUser) { openAuthModal(); return; }
    socialModal.hidden = false;

    // Активный раздел загружается в switchSocialTab.
    // Остальные разделы загружаем отдельно, чтобы не запускать одну
    // и ту же загрузку дважды одновременно.
    switchSocialTab(tab);

    if (tab === 'messages') {
        Promise.all([loadFriends(), loadFriendRequests()]);
    } else if (tab === 'friends') {
        Promise.all([loadConversations(), loadFriendRequests()]);
    } else if (tab === 'requests') {
        Promise.all([loadConversations(), loadFriends()]);
    }
}
function closeSocialModal() { socialModal.hidden = true; }
function switchSocialTab(tab) {
    document.querySelectorAll('[data-social-tab]').forEach(b => b.classList.toggle('active', b.dataset.socialTab === tab));
    document.querySelector('#socialMessagesPanel').hidden = tab !== 'messages';
    document.querySelector('#socialFriendsPanel').hidden = tab !== 'friends';
    document.querySelector('#socialRequestsPanel').hidden = tab !== 'requests';
    if (tab === 'messages') loadConversations();
    if (tab === 'friends') loadFriends();
    if (tab === 'requests') loadFriendRequests();
}
document.querySelector('#socialClose')?.addEventListener('click', closeSocialModal);
socialModal?.addEventListener('click', e => { if (e.target === socialModal) closeSocialModal(); });
document.querySelectorAll('[data-social-tab]').forEach(b => b.addEventListener('click', () => switchSocialTab(b.dataset.socialTab)));

async function getProfilesByIds(ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return {};
    const { data, error } = await supabaseClient.from('nh_profiles').select('id,nickname,avatar_url').in('id', unique);
    if (error) throw error;
    return Object.fromEntries((data || []).map(p => [p.id, p]));
}
function makeUserRow(profile, actionText, action) {
    const row = document.createElement('div'); row.className = 'social-user-row';
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'social-user-name';
    name.textContent = profile?.nickname || 'ПОЛЬЗОВАТЕЛЬ';
    name.title = 'Открыть профиль';
    name.addEventListener('click', () => openPublicProfile(profile?.id));
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = actionText;
    btn.addEventListener('click', action); row.append(name, btn); return row;
}
async function loadFriends() {
    const target = document.querySelector('#socialFriendsList'); if (!target || !currentUser) return;
    target.replaceChildren();
    const { data, error } = await supabaseClient.from('nh_friendships').select('friend_id').eq('user_id', currentUser.id);
    if (error) { target.textContent = 'Не удалось загрузить друзей.'; return; }
    const uniqueFriendIds = [...new Set((data || []).map(x => x.friend_id).filter(Boolean))];
    const profiles = await getProfilesByIds(uniqueFriendIds);
    if (!uniqueFriendIds.length) { target.textContent = 'Пока нет друзей. Найди пользователя по никнейму выше.'; }
    for (const friendId of uniqueFriendIds) {
        const profile = profiles[friendId];
        if (!profile) continue;
        target.append(makeUserRow(profile, 'НАПИСАТЬ', () => { closeSocialModal(); openSocialModal('messages'); openPrivateConversation(profile); }));
    }
    const count = document.querySelector('#profileFriendCount'); if (count) count.textContent = String(data?.length || 0);
}
async function loadFriendRequests() {
    const target = document.querySelector('#socialFriendRequests'); if (!target || !currentUser) return;
    target.replaceChildren();
    const { data, error } = await supabaseClient.from('nh_friend_requests').select('*').eq('receiver_id', currentUser.id).eq('status', 'pending').order('created_at', { ascending: false });
    if (error) { target.textContent = 'Не удалось загрузить заявки.'; return; }
    const profiles = await getProfilesByIds((data || []).map(x => x.sender_id));
    document.querySelector('#friendRequestCount').textContent = String(data?.length || 0);
    if (!data?.length) target.textContent = 'Новых заявок нет.';
    for (const request of data || []) {
        const row = makeUserRow(profiles[request.sender_id], 'ПРИНЯТЬ', async () => {
            const { error: updateError } = await supabaseClient.from('nh_friend_requests').update({ status: 'accepted' }).eq('id', request.id);
            if (updateError) { setSocialStatus('Не удалось принять заявку: ' + updateError.message); return; }
            setSocialStatus('Теперь вы друзья!'); await refreshSocialData();
        });
        const reject = document.createElement('button'); reject.type = 'button'; reject.textContent = 'ОТКЛОНИТЬ';
        reject.addEventListener('click', async () => {
            const { error: updateError } = await supabaseClient.from('nh_friend_requests').update({ status: 'rejected' }).eq('id', request.id);
            if (updateError) setSocialStatus(updateError.message); else loadFriendRequests();
        }); row.append(reject); target.append(row);
    }
}
document.querySelector('#friendSearchForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const query = document.querySelector('#friendSearchInput').value.trim();
    const target = document.querySelector('#friendSearchResults'); target.replaceChildren();
    if (query.length < 2) { target.textContent = 'Введи минимум 2 символа.'; return; }
    const { data, error } = await supabaseClient.from('nh_profiles').select('id,nickname,avatar_url').ilike('nickname', `%${query}%`).neq('id', currentUser.id).limit(15);
    if (error) { target.textContent = 'Ошибка поиска: ' + error.message; return; }
    if (!data?.length) { target.textContent = 'Пользователи не найдены.'; return; }
    for (const profile of data) {
        const row = makeUserRow(profile, 'ДОБАВИТЬ', async () => {
            const { data: existing } = await supabaseClient.from('nh_friend_requests').select('id,status').eq('sender_id', currentUser.id).eq('receiver_id', profile.id).maybeSingle();
            if (existing) { setSocialStatus(existing.status === 'accepted' ? 'Вы уже друзья.' : 'Заявка этому пользователю уже отправлена.'); return; }
            const { error: sendError } = await supabaseClient.from('nh_friend_requests').insert({ sender_id: currentUser.id, receiver_id: profile.id });
            setSocialStatus(sendError ? 'Не удалось отправить заявку: ' + sendError.message : 'Заявка отправлена!');
        }); target.append(row);
    }
});
let conversationsLoadVersion = 0;

async function loadConversations() {
    if (!currentUser || !socialConversations) return;
    const loadVersion = ++conversationsLoadVersion;
    const userId = currentUser.id;
    socialConversations.replaceChildren();

    const { data, error } = await supabaseClient
        .from('nh_friendships')
        .select('friend_id')
        .eq('user_id', userId);

    // Если за время запроса началась новая загрузка или сменился аккаунт,
    // устаревший результат не должен добавлять строки в список.
    if (loadVersion !== conversationsLoadVersion || currentUser?.id !== userId) return;

    if (error) {
        socialConversations.textContent = 'Не удалось загрузить друзей.';
        return;
    }

    const uniqueFriendIds = [...new Set((data || []).map(x => x.friend_id).filter(Boolean))];
    const profiles = await getProfilesByIds(uniqueFriendIds);

    if (loadVersion !== conversationsLoadVersion || currentUser?.id !== userId) return;

    if (!uniqueFriendIds.length) {
        socialConversations.textContent = 'Добавь друзей, чтобы начать переписку.';
        return;
    }

    for (const friendId of uniqueFriendIds) {
        const profile = profiles[friendId];
        if (!profile) continue;
        const row = document.createElement('div');
        row.className = 'mail-friend-card';

        const name = document.createElement('button');
        name.type = 'button';
        name.className = 'mail-friend-profile';
        name.textContent = profile.nickname || 'ПОЛЬЗОВАТЕЛЬ';
        name.title = 'Посмотреть профиль пользователя';
        name.addEventListener('click', () => openPublicProfile(profile.id));

        const chat = document.createElement('button');
        chat.type = 'button';
        chat.className = 'mail-friend-chat';
        chat.textContent = 'ОТКРЫТЬ ЧАТ';
        chat.title = 'Перейти к личной переписке';
        chat.addEventListener('click', () => openPrivateConversation(profile));

        row.append(name, chat);
        socialConversations.append(row);
    }
}
async function openPrivateConversation(profile) {
    if (!profile || !currentUser) return;
    activePrivateFriend = profile;
    document.querySelector('#privateChatHeading').textContent = profile.nickname || 'ЛИЧНЫЕ СООБЩЕНИЯ';
    privateMessageInput.disabled = false; privateMessageSend.disabled = false;
    await loadPrivateMessages();
}
async function loadPrivateMessages() {
    if (!activePrivateFriend || !currentUser) return;
    const friendId = activePrivateFriend.id;
    const { data, error } = await supabaseClient.from('nh_private_messages').select('*')
        .or(`and(sender_id.eq.${currentUser.id},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${currentUser.id})`)
        .order('created_at', { ascending: true }).limit(300);
    if (error) { setSocialStatus('Не удалось загрузить переписку: ' + error.message); return; }
    privateChatMessages.replaceChildren();
    for (const msg of data || []) renderPrivateMessage(msg);
    privateChatMessages.scrollTop = privateChatMessages.scrollHeight;
    const { error: readError } = await supabaseClient.from('nh_private_messages')
        .update({ is_read: true }).eq('sender_id', friendId)
        .eq('receiver_id', currentUser.id).eq('is_read', false);
    if (readError) console.error('Не удалось отметить сообщения прочитанными:', readError);
    await refreshUnreadMailNotification();
}
function renderPrivateMessage(msg) {
    if (privateChatMessages.querySelector(`[data-private-id="${msg.id}"]`)) return;
    const item = document.createElement('div'); item.className = 'private-message ' + (msg.sender_id === currentUser.id ? 'mine' : 'theirs'); item.dataset.privateId = msg.id;
    const senderId = msg.sender_id;
    const senderNickname = senderId === currentUser.id
        ? (currentNickname || 'Я')
        : (activePrivateFriend?.nickname || 'ПОЛЬЗОВАТЕЛЬ');
    const nick = document.createElement('button');
    nick.type = 'button'; nick.className = 'private-message-nick profile-link';
    nick.textContent = senderNickname; nick.title = 'Открыть профиль';
    nick.addEventListener('click', () => openPublicProfile(senderId));
    const text = document.createElement('p'); text.textContent = msg.content;
    const time = document.createElement('small'); time.textContent = new Date(msg.created_at).toLocaleString();
    item.append(nick, text, time); privateChatMessages.append(item); privateChatMessages.scrollTop = privateChatMessages.scrollHeight;
}
document.querySelector('#privateMessageForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const content = privateMessageInput.value.trim();
    if (!content || !activePrivateFriend || !currentUser) return;
    privateMessageSend.disabled = true;
    const { data, error } = await supabaseClient.from('nh_private_messages').insert({ sender_id: currentUser.id, receiver_id: activePrivateFriend.id, content }).select().single();
    privateMessageSend.disabled = false;
    if (error) { setSocialStatus('Не удалось отправить сообщение: ' + error.message); return; }
    privateMessageInput.value = ''; renderPrivateMessage(data);
});
async function refreshSocialData() {
    await Promise.all([loadFriends(), loadFriendRequests(), loadConversations()]);
}

function subscribeSocialRealtime() {
    socialRealtimeChannels.forEach(ch => supabaseClient.removeChannel(ch));
    socialRealtimeChannels = [];

    if (!currentUser) return;

    const requests = supabaseClient.channel('nh-friend-requests-' + currentUser.id)
        .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'nh_friend_requests',
            filter: `receiver_id=eq.${currentUser.id}`
        }, () => {
            loadFriendRequests();
        }).subscribe();

    const messages = supabaseClient.channel('nh-private-messages-' + currentUser.id)
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'nh_private_messages',
            filter: `receiver_id=eq.${currentUser.id}`
        }, async payload => {

            // Проверяем, открыта ли переписка с отправителем
            const chatIsOpen =
                activePrivateFriend?.id === payload.new.sender_id;

            if (chatIsOpen) {
                renderPrivateMessage(payload.new);

                // Отмечаем сообщение прочитанным
                const { error } = await supabaseClient
                    .from('nh_private_messages')
                    .update({ is_read: true })
                    .eq('id', payload.new.id)
                    .eq('receiver_id', currentUser.id);

                if (error) {
                    console.error('Ошибка отметки сообщения:', error);
                }
            }

            // Обновляем красный индикатор почты
            await refreshUnreadMailNotification();

            loadConversations();
        }).subscribe();

    const sent = supabaseClient.channel('nh-private-sent-' + currentUser.id)
        .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'nh_private_messages',
            filter: `sender_id=eq.${currentUser.id}`
        }, payload => {
            if (activePrivateFriend?.id === payload.new.receiver_id) {
                renderPrivateMessage(payload.new);
            }
        }).subscribe();

    socialRealtimeChannels.push(requests, messages, sent);

    // Проверяем непрочитанные сообщения при подключении
    refreshUnreadMailNotification();
}


/* =========================================
   ПЕРВИЧНАЯ ЗАГРУЗКА ЛЕНТЫ НА ГЛАВНОЙ
========================================= */

loadPublicArticles();


/* =========================================================
   НОВЫЙ ГОРИЗОНТ ADMIN + ОБЩИЕ УВЕДОМЛЕНИЯ
   Доступ только при app_metadata.role === 'admin'.
========================================================= */
let outrideIsAdmin = false;
let outrideNoticeChannel = null;

function outrideBuildAdminUI() {
    if (document.querySelector('#outrideAdminModal')) return;
    const modal = document.createElement('div');
    modal.id = 'outrideAdminModal';
    modal.className = 'nh-admin-modal';
    modal.hidden = true;
    modal.innerHTML = `
      <section class="nh-admin-window" role="dialog" aria-modal="true" aria-labelledby="outrideAdminTitle">
        <header class="nh-admin-head">
          <h2 id="outrideAdminTitle">НОВЫЙ ГОРИЗОНТ / ADMIN DESK</h2>
          <button type="button" id="outrideAdminClose" aria-label="Закрыть">×</button>
        </header>
        <nav class="nh-admin-tabs">
          <button type="button" data-admin-tab="messages">ЭКИПАЖ LV–01</button>
          <button type="button" data-admin-tab="articles">новости</button>
          <button type="button" data-admin-tab="broadcast">РАССЫЛКА</button>
        </nav>
        <p class="nh-admin-status" id="outrideAdminStatus" aria-live="polite"></p>
        <div class="nh-admin-content" id="outrideAdminContent"></div>
      </section>`;
    document.body.append(modal);
    modal.querySelector('#outrideAdminClose').addEventListener('click', () => modal.hidden = true);
    modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
    modal.querySelectorAll('[data-admin-tab]').forEach(btn => btn.addEventListener('click', () => outrideAdminTab(btn.dataset.adminTab)));
}

function outrideStatus(message) {
    const node = document.querySelector('#outrideAdminStatus');
    if (node) node.textContent = message || '';
}
function outrideEl(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
}
async function outrideAdminTab(tab) {
    if (!outrideIsAdmin || !currentUser) return;
    const host = document.querySelector('#outrideAdminContent');
    if (!host) return;
    host.replaceChildren();
    outrideStatus('ЗАГРУЗКА...');
    document.querySelectorAll('[data-admin-tab]').forEach(b => b.classList.toggle('active', b.dataset.adminTab === tab));

    if (tab === 'messages') {
        const { data, error } = await supabaseClient.from('nh_paint_messages')
            .select('id,user_id,nickname,content,message_type,created_at')
            .order('created_at', { ascending: false }).limit(250);
        if (error) { outrideStatus('Не удалось загрузить чат: ' + error.message); return; }
        outrideStatus(`СООБЩЕНИЙ: ${(data || []).length} · последние 250`);
        (data || []).forEach(row => {
            const card = outrideEl('article', undefined, 'nh-admin-item');
            const meta = outrideEl('small', `${row.nickname || 'ПОЛЬЗОВАТЕЛЬ'} · ${row.message_type || 'text'} · ${new Date(row.created_at).toLocaleString('ru-RU')}`);
            const body = outrideEl('p', row.message_type === 'image' ? '[ИЗОБРАЖЕНИЕ]' : row.content);
            const actions = outrideEl('div', undefined, 'nh-admin-actions');
            const edit = outrideEl('button', 'РЕДАКТИРОВАТЬ');
            const del = outrideEl('button', 'УДАЛИТЬ');
            edit.addEventListener('click', async () => {
                if (row.message_type !== 'text' && row.message_type !== 'sticker') {
                    alert('Редактирование доступно для текстовых сообщений и стикеров.');
                    return;
                }
                const value = prompt('Измени текст сообщения:', row.content);
                if (value === null || !value.trim()) return;
                const { error: updateError } = await supabaseClient.from('nh_paint_messages')
                    .update({ content: value.trim() }).eq('id', row.id);
                if (updateError) { outrideStatus('Ошибка: ' + updateError.message); return; }
                outrideStatus('СООБЩЕНИЕ ОБНОВЛЕНО.');
                await loadPaintMessages();
                await outrideAdminTab('messages');
            });
            del.addEventListener('click', async () => {
                if (!confirm('Удалить это сообщение из общего чата?')) return;
                const { error: deleteError } = await supabaseClient.from('nh_paint_messages').delete().eq('id', row.id);
                if (deleteError) { outrideStatus('Ошибка: ' + deleteError.message); return; }
                document.querySelector(`.message-item[data-message-id="${CSS.escape(String(row.id))}"]`)?.remove();
                outrideStatus('СООБЩЕНИЕ УДАЛЕНО.');
                await outrideAdminTab('messages');
            });
            actions.append(edit, del); card.append(meta, body, actions); host.append(card);
        });
    } else if (tab === 'articles') {
        const { data, error } = await supabaseClient.from('nh_articles').select('*').order('created_at', { ascending: false }).limit(250);
        if (error) { outrideStatus('Не удалось загрузить новости: ' + error.message); return; }
        outrideStatus(`новостей: ${(data || []).length} · последние 250`);
        (data || []).forEach(article => {
            const card = outrideEl('article', undefined, 'nh-admin-item');
            card.append(outrideEl('strong', article.title || 'БЕЗ НАЗВАНИЯ'));
            card.append(outrideEl('small', `Автор: ${article.author_nickname || article.author_id} · ${new Date(article.created_at).toLocaleString('ru-RU')}`));
            card.append(outrideEl('p', article.excerpt || ''));
            const actions = outrideEl('div', undefined, 'nh-admin-actions');
            const edit = outrideEl('button', 'РЕДАКТИРОВАТЬ');
            const del = outrideEl('button', 'УДАЛИТЬ');
            edit.addEventListener('click', async () => {
                const title = prompt('Заголовок новости:', article.title || '');
                if (title === null) return;
                const body = prompt('Полный текст новости:', article.body || '');
                if (body === null) return;
                const excerpt = prompt('Краткое описание:', article.excerpt || '');
                if (excerpt === null) return;
                const { error: updateError } = await supabaseClient.from('nh_articles')
                    .update({ title: title.trim(), body: body.trim(), excerpt: excerpt.trim() }).eq('id', article.id);
                if (updateError) { outrideStatus('Ошибка сохранения: ' + updateError.message); return; }
                outrideStatus('новость ОБНОВЛЕНА.');
                await Promise.all([loadPublicArticles(), loadMyArticles()]);
                await outrideAdminTab('articles');
            });
            del.addEventListener('click', async () => {
                if (!confirm(`Удалить новость «${article.title}»?`)) return;
                const { error: deleteError } = await supabaseClient.from('nh_articles').delete().eq('id', article.id);
                if (deleteError) { outrideStatus('Ошибка удаления: ' + deleteError.message); return; }
                await Promise.all([loadPublicArticles(), loadMyArticles()]);
                outrideStatus('новость УДАЛЕНА.');
                await outrideAdminTab('articles');
            });
            actions.append(edit, del); card.append(actions); host.append(card);
        });
    } else if (tab === 'broadcast') {
        const titleLabel = outrideEl('label', 'ЗАГОЛОВОК УВЕДОМЛЕНИЯ');
        const title = document.createElement('input'); title.maxLength = 100; title.placeholder = 'Например: Важная новость';
        const bodyLabel = outrideEl('label', 'ТЕКСТ ДЛЯ ВСЕХ ПОЛЬЗОВАТЕЛЕЙ');
        const body = document.createElement('textarea'); body.rows = 7; body.maxLength = 2000; body.placeholder = 'Напиши объявление от имени администрации...';
        const send = outrideEl('button', 'ОТПРАВИТЬ ВСЕМ');
        send.addEventListener('click', async () => {
            if (!title.value.trim() || !body.value.trim()) { outrideStatus('ЗАПОЛНИ ЗАГОЛОВОК И ТЕКСТ.'); return; }
            send.disabled = true;
            const { error } = await supabaseClient.from('nh_admin_notifications').insert({
                title: title.value.trim(), body: body.value.trim(), author_id: currentUser.id
            });
            send.disabled = false;
            if (error) { outrideStatus('Не удалось отправить: ' + error.message); return; }
            outrideStatus('УВЕДОМЛЕНИЕ ОТПРАВЛЕНО ВСЕМ ПОЛЬЗОВАТЕЛЯМ.');
            title.value = ''; body.value = '';
        });
        host.append(titleLabel, title, bodyLabel, body, send);
    }
}
async function outrideOpenAdmin() {
    if (!currentUser) { authModal.hidden = false; return; }
    if (!outrideIsAdmin) {
        await outrideOpenNotifications();
        return;
    }
    outrideBuildAdminUI();
    document.querySelector('#outrideAdminModal').hidden = false;
    await outrideAdminTab('messages');
}

/* Окно уведомлений — доступно каждому вошедшему пользователю. */
async function outrideOpenNotifications() {
    if (!currentUser) { authModal.hidden = false; return; }
    let modal = document.querySelector('#outrideNotificationsModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'outrideNotificationsModal';
        modal.className = 'nh-admin-modal';
        modal.innerHTML = `<section class="nh-admin-window" role="dialog" aria-modal="true">
          <header class="nh-admin-head"><h2>УВЕДОМЛЕНИЯ НОВЫЙ ГОРИЗОНТ</h2><button type="button" id="outrideNoticesClose">×</button></header>
          <div class="nh-admin-content" id="outrideNoticesList"></div></section>`;
        document.body.append(modal);
        modal.querySelector('#outrideNoticesClose').addEventListener('click', () => modal.hidden = true);
        modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
    }
    modal.hidden = false;
    const list = modal.querySelector('#outrideNoticesList');
    list.textContent = 'ЗАГРУЗКА...';
    const { data, error } = await supabaseClient.from('nh_admin_notifications').select('*').order('created_at', { ascending: false }).limit(100);
    list.replaceChildren();
    if (error) { list.textContent = 'Не удалось загрузить уведомления. Проверь SQL-настройку таблицы.'; return; }
    if (!data?.length) { list.textContent = 'ПОКА НЕТ УВЕДОМЛЕНИЙ.'; return; }
    data.forEach(item => {
        const card = outrideEl('article', undefined, 'nh-admin-item');
        card.append(outrideEl('strong', item.title), outrideEl('p', item.body), outrideEl('small', new Date(item.created_at).toLocaleString('ru-RU')));
        list.append(card);
    });
}
function outrideSubscribeNotifications() {
    if (outrideNoticeChannel) supabaseClient.removeChannel(outrideNoticeChannel);
    outrideNoticeChannel = supabaseClient.channel('nh-admin-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'nh_admin_notifications' }, () => {
          document.querySelector('.trash')?.classList.add('has-admin-notice');
      }).subscribe();
}
document.querySelector('.trash')?.addEventListener('click', outrideOpenAdmin);
outrideBuildAdminUI();

/* Оборачиваем существующую загрузку профиля: права берём только из защищённых app_metadata. */
const outrideOriginalLoadUserProfile = loadUserProfile;
loadUserProfile = async function(user) {
    await outrideOriginalLoadUserProfile(user);
    outrideIsAdmin = user?.app_metadata?.role === 'admin';
    document.querySelector('.trash')?.setAttribute('title', outrideIsAdmin ? 'Админ-панель / уведомления' : 'Уведомления');
    outrideSubscribeNotifications();
};

/* ===== НОВЫЙ ГОРИЗОНТ: разделы и расширения ===== */
const nhPageHost=document.querySelector('#nhPageHost');
let nhCurrentPage='home';
function nhNode(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function nhPage(title,sub){const p=nhNode('section',null,'nh-page'),h=nhNode('header',null,'nh-page-heading');h.append(nhNode('p','МЕЖЗВЁЗДНАЯ МИССИЯ / LV–01','nh-eyebrow'),nhNode('h2',title),nhNode('p',sub||'','nh-page-subtitle'));p.append(h);const back=nhNode('button','← НА ГЛАВНУЮ','nh-back-button');back.onclick=()=>nhNavigate('home');p.append(back);return p;}
function nhSwitch(page){nhCurrentPage=page;const home=page==='home';document.querySelectorAll('.main > .hero,.main > .nav,.main > .lower').forEach(x=>x.style.display=home?'':'none');nhPageHost.hidden=home;nhPageHost.replaceChildren();document.querySelectorAll('.nav [data-nh-page]').forEach(b=>b.classList.toggle('active',b.dataset.nhPage===page));}
async function nhNavigate(page){nhSwitch(page);if(page==='home')return;if(page==='information')return nhInformation();if(page==='crew')return nhCrew();if(page==='connection')return nhConnection();if(page==='news')return nhNews();if(page==='clues')return nhClues();if(page==='development')return nhDevelopment();}
document.querySelectorAll('.nav [data-nh-page]').forEach(b=>b.addEventListener('click',()=>nhNavigate(b.dataset.nhPage)));
function nhAdminHint(p){if(outrideIsAdmin)p.append(nhNode('p','РЕЖИМ АДМИНИСТРАТОРА. Управление содержимым находится в панели разработчика (иконка корзины).','nh-admin-hint'));}
async function nhInformation(){const p=nhPage('ИНФО','Справочник миссии и материалы проекта.');nhAdminHint(p);const c=nhNode('div','ЗАГРУЗКА...','nh-wiki-content');p.append(c);nhPageHost.append(p);const {data,error}=await supabaseClient.from('nh_pages').select('*').eq('slug','information').maybeSingle();c.replaceChildren();if(error){c.textContent='Не удалось загрузить информацию.';return;}if(!data){c.textContent='ИНФО ПОКА НЕ ДОБАВЛЕНО.';return;}const text=nhNode('div',data.body||'','nh-wiki-text');c.append(text);(data.image_urls||[]).forEach(url=>{const img=document.createElement('img');img.src=url;img.alt='Иллюстрация';c.append(img);});}
async function nhCrew(){const p=nhPage('ЭКИПАЖ LV–01','Личные дела участников экспедиции.');nhAdminHint(p);const grid=nhNode('div','ЗАГРУЗКА...','nh-crew-grid');p.append(grid);nhPageHost.append(p);const {data,error}=await supabaseClient.from('nh_crew').select('*').order('sort_order');grid.replaceChildren();if(error){grid.textContent='Не удалось загрузить экипаж.';return;}if(!data?.length){grid.textContent='ЛИЧНЫЕ ДЕЛА ПОКА НЕ ДОБАВЛЕНЫ.';return;}data.forEach(person=>{const card=nhNode('article',null,'nh-crew-card'),portrait=nhNode('div',null,'nh-crew-portrait'),info=nhNode('div',null,'nh-crew-info');if(person.image_url){const img=document.createElement('img');img.src=person.image_url;img.alt=person.name;portrait.append(img);}else portrait.textContent='✦';info.append(nhNode('p','PERSONNEL FILE / LV–01','nh-eyebrow'),nhNode('h3',person.name));[['РОСТ',person.height],['ВЕС',person.weight],['РОД ДЕЯТЕЛЬНОСТИ',person.role]].forEach(([k,v])=>{if(v){const d=nhNode('p',null,'nh-crew-detail');d.append(nhNode('b',k),document.createTextNode(v));info.append(d);}});if(person.song_url){const audio=document.createElement('audio');audio.controls=true;audio.src=person.song_url;audio.className='nh-crew-song';info.append(nhNode('small','ТЕМА ПЕРСОНАЖА'),audio);}card.append(portrait,info);grid.append(card);});}
function nhConnection(){const p=nhPage('СВЯЗЬ','Зашифрованный канал связи с экипажем.'),box=nhNode('div',null,'nh-connection-terminal');box.append(nhNode('p','SIGNAL LOST // CHANNEL LOCKED','nh-terminal-label'),nhNode('div','▓▒░  ░▒▓  ▒░▓  ░▒░','nh-static'),nhNode('h3','КАНАЛ ЗАКРЫТ'),nhNode('p','Ожидание разрешения центрального узла...'));const keys=nhNode('div',null,'nh-fake-keyboard');'QWERTYUIOPASDFGHJKLZXCVBNM'.split('').forEach(k=>keys.append(nhNode('span',k)));keys.append(nhNode('span','ENTER'),nhNode('span','⌫'));keys.setAttribute('aria-disabled','true');box.append(keys,nhNode('small','INPUT DISABLED / ACCESS DENIED'));p.append(box);nhPageHost.append(p);}
async function nhNews(){const p=nhPage('НОВОСТИ','Официальные сообщения и журналы экспедиции.');nhAdminHint(p);const list=nhNode('div','ЗАГРУЗКА...','nh-news-list');p.append(list);nhPageHost.append(p);const {data,error}=await supabaseClient.from('nh_articles').select('*').order('created_at',{ascending:false});list.replaceChildren();if(error){list.textContent='Не удалось загрузить новости.';return;}if(!data?.length){list.textContent='НОВОСТЕЙ ПОКА НЕТ.';return;}data.forEach(a=>list.append(createHomeArticleCard(a)));}
function nhOpenClue(){if(!currentUser){openAuthModal();return;}const overlay=nhNode('div',null,'nh-form-overlay'),form=nhNode('form',null,'nh-form-window'),title=document.createElement('input'),body=document.createElement('textarea'),status=nhNode('p','');form.append(nhNode('h3','НОВАЯ УЛИКА'));title.required=true;title.maxLength=120;title.placeholder='Название улики';body.required=true;body.rows=7;body.maxLength=8000;body.placeholder='Опиши, что удалось обнаружить...';const actions=nhNode('div',null,'nh-form-actions'),cancel=nhNode('button','ОТМЕНА'),send=nhNode('button','ОПУБЛИКОВАТЬ');cancel.type='button';send.type='submit';cancel.onclick=()=>overlay.remove();actions.append(cancel,send);form.append(title,body,actions,status);overlay.append(form);document.body.append(overlay);form.onsubmit=async e=>{e.preventDefault();send.disabled=true;const {error}=await supabaseClient.from('nh_clues').insert({title:title.value.trim(),body:body.value.trim(),author_id:currentUser.id,author_nickname:currentNickname||'УЧАСТНИК',dossier_id:null});send.disabled=false;if(error){status.textContent='ОШИБКА: '+error.message;return;}overlay.remove();nhClues();};}
async function nhClues(){const p=nhPage('УЛИКИ','Собранные сведения, находки и рассекреченные материалы.'),add=nhNode('button',currentUser?'+ ДОБАВИТЬ УЛИКУ':'ВОЙТИ, ЧТОБЫ ДОБАВИТЬ УЛИКУ','nh-action-button');add.onclick=nhOpenClue;p.append(add);const list=nhNode('div','ЗАГРУЗКА...','nh-clue-list');p.append(list);nhPageHost.append(p);const {data,error}=await supabaseClient.from('nh_clues').select('*').order('created_at',{ascending:false});list.replaceChildren();if(error){list.textContent='Не удалось загрузить улики.';return;}if(!data?.length){list.textContent='УЛИКИ ЕЩЁ НЕ ОБНАРУЖЕНЫ.';return;}data.forEach(clue=>{const card=nhNode('article',null,'nh-clue-card');card.append(nhNode('p',clue.dossier_id?'РАССЕКРЕЧЕНО / SYSTEM':'USER ENTRY','nh-eyebrow'),nhNode('h3',clue.title),nhNode('p',clue.body),nhNode('small',`${clue.author_nickname||'СИСТЕМА'} · ${new Date(clue.created_at).toLocaleString('ru-RU')}`));list.append(card);});}
function nhSystemError(){const t=nhNode('div',null,'nh-error-toast');t.append(nhNode('strong','ОШИБКА СИСТЕМЫ'),nhNode('span','♥'));document.body.append(t);setTimeout(()=>t.remove(),2600);}
function nhDevelopment(){const p=nhPage('КОД','Технический терминал. Некоторые материалы скрыты.'),box=nhNode('div',null,'nh-dev-terminal'),form=nhNode('form',null,'nh-code-form'),input=document.createElement('input'),button=nhNode('button','EXECUTE'),output=nhNode('div','AWAITING INPUT...','nh-dev-output');box.append(nhNode('p','// NH SYSTEM ACCESS TERMINAL','nh-dev-comment'),nhNode('p','// ВВЕДИ КОД ДОСТУПА ДЛЯ РАССЕКРЕЧИВАНИЯ ДОСЬЕ','nh-dev-comment'));input.placeholder='ENTER ACCESS CODE';input.maxLength=100;button.type='submit';form.append(input,button);box.append(form,output);p.append(box);nhPageHost.append(p);form.onsubmit=async e=>{e.preventDefault();if(!currentUser){output.textContent='AUTH REQUIRED.';openAuthModal();return;}const code=input.value.trim();if(!code)return;button.disabled=true;output.textContent='CHECKING...';const {data,error}=await supabaseClient.rpc('nh_redeem_code',{p_code:code});button.disabled=false;input.value='';if(error||!data?.ok){nhSystemError();output.textContent='SYSTEM ERROR ♥';return;}output.textContent='ACCESS GRANTED ♥ DOSSIER UNLOCKED.';nhClues();};}
async function nhUpload(file,folder){if(!file||!currentUser||!outrideIsAdmin)throw new Error('Недостаточно прав.');const name=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),path=`${folder}/${Date.now()}-${crypto.randomUUID()}-${name}`;const {error}=await supabaseClient.storage.from('nh-media').upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;return supabaseClient.storage.from('nh-media').getPublicUrl(path).data.publicUrl;}
function nhAdminField(label,el){const wrap=nhNode('label',null,'nh-admin-field');wrap.append(nhNode('span',label),el);return wrap;}
async function nhAdminTab(tab){if(!outrideIsAdmin||!currentUser)return;const host=document.querySelector('#outrideAdminContent');if(!host)return;host.replaceChildren();outrideStatus('ЗАГРУЗКА...');document.querySelectorAll('[data-admin-tab]').forEach(b=>b.classList.toggle('active',b.dataset.adminTab===tab));
if(tab==='messages'){const {data,error}=await supabaseClient.from('nh_paint_messages').select('id,nickname,content,message_type').order('created_at',{ascending:false}).limit(250);if(error){outrideStatus(error.message);return;}(data||[]).forEach(row=>{const card=nhNode('article',null,'outride-admin-item');card.append(nhNode('strong',row.nickname||'УЧАСТНИК'),nhNode('p',row.message_type==='image'?'[ИЗОБРАЖЕНИЕ]':row.content));const del=nhNode('button','УДАЛИТЬ');del.onclick=async()=>{if(confirm('Удалить сообщение?')){await supabaseClient.from('nh_paint_messages').delete().eq('id',row.id);loadPaintMessages();nhAdminTab('messages');}};card.append(del);host.append(card);});outrideStatus(`СООБЩЕНИЙ: ${(data||[]).length}`);}
else if(tab==='news'){const create=nhNode('button','+ НАПИСАТЬ НОВОСТЬ','nh-admin-primary');create.onclick=()=>{document.querySelector('#outrideAdminModal').hidden=true;openArticleEditor();};host.append(create);const {data,error}=await supabaseClient.from('nh_articles').select('*').order('created_at',{ascending:false});if(error){outrideStatus(error.message);return;}(data||[]).forEach(a=>{const card=nhNode('article',null,'outride-admin-item');card.append(nhNode('strong',a.title));const del=nhNode('button','УДАЛИТЬ');del.onclick=async()=>{if(confirm('Удалить новость?')){await supabaseClient.from('nh_articles').delete().eq('id',a.id);loadPublicArticles();nhAdminTab('news');}};card.append(del);host.append(card);});}
else if(tab==='information'){const {data}=await supabaseClient.from('nh_pages').select('*').eq('slug','information').maybeSingle();const body=document.createElement('textarea');body.rows=12;body.value=data?.body||'';body.placeholder='Текст справочника...';const images=document.createElement('input');images.type='file';images.accept='image/png,image/jpeg,image/webp';images.multiple=true;const save=nhNode('button','СОХРАНИТЬ ИНФОРМАЦИЮ','nh-admin-primary'),status=nhNode('p','');host.append(nhAdminField('ТЕКСТ ИНФОРМАЦИИ',body),nhAdminField('ДОБАВИТЬ ИЗОБРАЖЕНИЯ',images),save,status);save.onclick=async()=>{save.disabled=true;try{const urls=[...(data?.image_urls||[])];for(const f of [...images.files])urls.push(await nhUpload(f,'information'));const {error}=await supabaseClient.from('nh_pages').upsert({slug:'information',title:'Информация',body:body.value,image_urls:urls,updated_by:currentUser.id,updated_at:new Date().toISOString()},{onConflict:'slug'});if(error)throw error;status.textContent='СОХРАНЕНО.';if(nhCurrentPage==='information')nhInformation();}catch(e){status.textContent='ОШИБКА: '+e.message;}save.disabled=false;};}
else if(tab==='crew'){const fields={name:document.createElement('input'),height:document.createElement('input'),weight:document.createElement('input'),role:document.createElement('input')};fields.name.placeholder='Имя персонажа';fields.height.placeholder='Рост';fields.weight.placeholder='Вес';fields.role.placeholder='Род деятельности';const image=document.createElement('input');image.type='file';image.accept='image/png,image/webp,image/jpeg';const song=document.createElement('input');song.type='file';song.accept='audio/*';const sort=document.createElement('input');sort.type='number';sort.value='0';const add=nhNode('button','ДОБАВИТЬ ПЕРСОНАЖА','nh-admin-primary'),status=nhNode('p','');Object.entries(fields).forEach(([k,v])=>host.append(nhAdminField(k.toUpperCase(),v)));host.append(nhAdminField('ПОРТРЕТ НА ПРОЗРАЧНОМ ФОНЕ',image),nhAdminField('ПЕСНЯ ПЕРСОНАЖА',song),nhAdminField('ПОРЯДОК',sort),add,status);add.onclick=async()=>{if(!fields.name.value.trim())return status.textContent='УКАЖИ ИМЯ.';add.disabled=true;try{const image_url=image.files[0]?await nhUpload(image.files[0],'crew'):null,song_url=song.files[0]?await nhUpload(song.files[0],'crew-audio'):null;const {error}=await supabaseClient.from('nh_crew').insert({name:fields.name.value.trim(),height:fields.height.value,weight:fields.weight.value,role:fields.role.value,image_url,song_url,sort_order:Number(sort.value)||0});if(error)throw error;status.textContent='ПЕРСОНАЖ ДОБАВЛЕН.';if(nhCurrentPage==='crew')nhCrew();}catch(e){status.textContent='ОШИБКА: '+e.message;}add.disabled=false;};const {data}=await supabaseClient.from('nh_crew').select('*').order('sort_order');(data||[]).forEach(person=>{const row=nhNode('div',person.name,'outride-admin-item'),del=nhNode('button','УДАЛИТЬ');del.onclick=async()=>{if(confirm('Удалить персонажа?')){await supabaseClient.from('nh_crew').delete().eq('id',person.id);nhAdminTab('crew');}};row.append(del);host.append(row);});}
else if(tab==='codes'){const code=document.createElement('input'),title=document.createElement('input'),body=document.createElement('textarea');code.placeholder='Секретный код';title.placeholder='Название досье';body.placeholder='Содержимое досье...';body.rows=8;const add=nhNode('button','СОЗДАТЬ КОД И ДОСЬЕ','nh-admin-primary'),status=nhNode('p','');host.append(nhAdminField('КОД ДОСТУПА',code),nhAdminField('НАЗВАНИЕ ДОСЬЕ',title),nhAdminField('СОДЕРЖИМОЕ ДОСЬЕ',body),add,status);add.onclick=async()=>{add.disabled=true;const {data,error}=await supabaseClient.rpc('nh_admin_create_code',{p_code:code.value.trim(),p_title:title.value.trim(),p_body:body.value.trim()});add.disabled=false;status.textContent=error||!data?.ok?'НЕ УДАЛОСЬ СОЗДАТЬ КОД.':'КОД СОЗДАН. ОН СРАБОТАЕТ ОДИН РАЗ И ДОБАВИТ ДОСЬЕ В УЛИКИ.';if(!error&&data?.ok){code.value='';title.value='';body.value='';}};}
else if(tab==='broadcast'){const title=document.createElement('input'),body=document.createElement('textarea'),send=nhNode('button','ОТПРАВИТЬ ВСЕМ');title.placeholder='Заголовок';body.placeholder='Сообщение';send.onclick=async()=>{const {error}=await supabaseClient.from('nh_admin_notifications').insert({title:title.value,body:body.value,author_id:currentUser.id});outrideStatus(error?error.message:'ОТПРАВЛЕНО.');};host.append(title,body,send);}}
function outrideBuildAdminUI(){if(document.querySelector('#outrideAdminModal'))return;const modal=nhNode('div',null,'outride-admin-modal');modal.id='outrideAdminModal';modal.hidden=true;modal.innerHTML=`<section class="outride-admin-window"><header class="outride-admin-head"><h2>НОВЫЙ ГОРИЗОНТ / DEVELOPER DESK</h2><button id="outrideAdminClose" type="button">×</button></header><nav class="outride-admin-tabs"><button data-admin-tab="messages">ЧАТ</button><button data-admin-tab="news">НОВОСТИ</button><button data-admin-tab="information">ИНФО</button><button data-admin-tab="crew">ЭКИПАЖ</button><button data-admin-tab="codes">КОДЫ / ДОСЬЕ</button><button data-admin-tab="broadcast">РАССЫЛКА</button></nav><p class="outride-admin-status" id="outrideAdminStatus"></p><div class="outride-admin-content" id="outrideAdminContent"></div></section>`;document.body.append(modal);modal.querySelector('#outrideAdminClose').onclick=()=>modal.hidden=true;modal.addEventListener('click',e=>{if(e.target===modal)modal.hidden=true;});modal.querySelectorAll('[data-admin-tab]').forEach(b=>b.onclick=()=>nhAdminTab(b.dataset.adminTab));}
function outrideOpenAdmin(){if(!currentUser){openAuthModal();return;}if(!outrideIsAdmin){outrideOpenNotifications();return;}outrideBuildAdminUI();document.querySelector('#outrideAdminModal').hidden=false;nhAdminTab('news');}
const nhOldLoadProfile=loadUserProfile;
loadUserProfile=async function(user){await nhOldLoadProfile(user);outrideIsAdmin=user?.app_metadata?.role==='admin';const create=document.querySelector('#createPostButton');if(create)create.hidden=!outrideIsAdmin;};
const nhTrash=document.querySelector('.trash');if(nhTrash){nhTrash.onclick=outrideOpenAdmin;}
const nhOldOpenProfile=openProfile,nhOldCloseProfile=closeProfile;
openProfile=function(){nhSwitch('home');nhOldOpenProfile();};
closeProfile=function(){nhOldCloseProfile();nhSwitch('home');};
document.querySelector('#createPostButton')?.addEventListener('click',e=>{if(!outrideIsAdmin){e.preventDefault();e.stopImmediatePropagation();alert('Публиковать новости может только администратор.');}},true);
document.querySelector('#articleExcerptLimit')?.setAttribute('disabled','disabled');
document.querySelector('#articleExcerptLimit')?.setAttribute('value','100');
document.querySelector('#articleExcerpt')?.setAttribute('maxlength','100');
document.querySelector('#articleExcerptMax')?.replaceChildren(document.createTextNode('100'));

/* Обновление общего списка улик в реальном времени. */
if (typeof supabaseClient !== 'undefined') {
  supabaseClient.channel('nh-clues-live')
    .on('postgres_changes',{event:'*',schema:'public',table:'nh_clues'},()=>{
      if(nhCurrentPage==='clues') nhClues();
    }).subscribe();
}
if (typeof nhTrash !== 'undefined' && nhTrash) {
  nhTrash.onclick=()=>{
    if(!currentUser){openAuthModal();return;}
    if(!outrideIsAdmin){outrideOpenNotifications();return;}
    outrideBuildAdminUI();
    document.querySelector('#outrideAdminModal').hidden=false;
    nhAdminTab('news');
  };
}

if (typeof ARTICLE_SECTIONS !== 'undefined') {
  ARTICLE_SECTIONS.news = {title:'НОВОСТИ',description:'Официальные новости миссии «Новый Горизонт».'};
}
if (typeof articleSectionSelect !== 'undefined' && articleSectionSelect) {
  articleSectionSelect.innerHTML='<option value="news">НОВОСТИ</option>';
  articleSectionSelect.value='news';
  articleSectionSelect.disabled=true;
}
if (typeof nhTrash !== 'undefined' && nhTrash) {
  nhTrash.removeEventListener('click', outrideOpenAdmin);
}

/* Ограничиваем инструменты публикации новостей только администратору даже при повторном открытии профиля. */
const nhOriginalSetOwnControls = setOwnProfileControlsVisible;
setOwnProfileControlsVisible = function(isOwn) {
  nhOriginalSetOwnControls(isOwn);
  if (!outrideIsAdmin) {
    ['#createPostButton','#sortPostsButton','#deletePostButton'].forEach(sel=>{
      const el=document.querySelector(sel); if(el)el.hidden=true;
    });
  }
};
