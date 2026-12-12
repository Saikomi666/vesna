/* ==========================================
   НОВЫЙ ГОРИЗОНТ — СЕЗОННЫЙ ТАМАГОЧИ
   GIF-анимации + выбор эволюции на 75-й день
   Сохранение отдельно для каждого аккаунта
========================================== */
(() => {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const widget = $('petWidget');
    if (!widget) return;

    const ASSET = 'pet-assets/';
    const PETS = {
        autumn: { label: 'ОСЕНЬ', egg: '🍂', idle: 'fox-idle.gif', eat: 'fox-eat.gif', happy: 'fox-happy.gif', walk: 'fox-walk.gif', sleep: 'fox-sleep.gif' },
        spring: { label: 'ВЕСНА', egg: '🌸', emoji: '🦋' },
        summer: { label: 'ЛЕТО', egg: '☀️', emoji: '🐦' },
        winter: { label: 'ЗИМА', egg: '❄️', emoji: '🐻‍❄️' }
    };

    let selectedPet = 'autumn';
    let state = null;
    let storageKey = 'nh_tamagotchi_guest_v2';
    let animationTimer = null;

    const localDate = (date = new Date()) => {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };
    const dayNumber = (date) => {
        const [y, m, d] = String(date).split('-').map(Number);
        return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    };
    const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));
    const petAge = () => Math.max(1, dayNumber(localDate()) - dayNumber(localDate(new Date(state.createdAt))) + 1);

    function getUserKey() {
        const id = (typeof currentUser !== 'undefined' && currentUser?.id) ? currentUser.id : 'guest';
        return `nh_tamagotchi_${id}_v2`;
    }

    function migrateLegacy(data) {
        if (!data || data.type in PETS) return data;
        // Старые питомцы сохраняются, но для новой сезонной системы получают Осень.
        data.type = 'autumn';
        return data;
    }

    function loadState() {
        storageKey = getUserKey();
        try {
            state = migrateLegacy(JSON.parse(localStorage.getItem(storageKey) || 'null'));
            // Подхватываем прежнее сохранение v1, если новое ещё не создано.
            if (!state) {
                const oldKey = storageKey.replace('_v2', '_v1');
                state = migrateLegacy(JSON.parse(localStorage.getItem(oldKey) || 'null'));
                if (state) saveState();
            }
        } catch (_) { state = null; }
        render();
    }

    function saveState() {
        try { localStorage.setItem(storageKey, JSON.stringify(state)); }
        catch (error) { console.warn('Не удалось сохранить питомца:', error); }
    }

    function getPet() { return PETS[state?.type] || PETS.autumn; }

    function setSprite(kind = 'idle') {
        const holder = $('petSprite');
        if (!holder || !state) return;
        const pet = getPet();
        holder.classList.toggle('is-guardian', !!state.evolved);
        let src = '';
        if (state.evolved) {
            src = ASSET + 'autumn-human.gif';
        } else if (state.type === 'autumn') {
            src = ASSET + (pet[kind] || pet.idle);
        } else {
            holder.innerHTML = `<span class="pet-fallback-sprite">${pet.emoji || pet.egg}</span>`;
            return;
        }
        holder.innerHTML = '';
        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        img.draggable = false;
        img.onerror = () => {
            holder.textContent = state.evolved ? '🍂' : (pet.emoji || pet.egg);
            console.warn('Не найдена анимация:', src);
        };
        holder.appendChild(img);
    }

    function createPet() {
        const name = $('petNameInput').value.trim().replace(/[<>]/g, '').slice(0, 12);
        if (!name || !selectedPet) return;
        const now = new Date().toISOString();
        state = {
            type: selectedPet,
            name,
            createdAt: now,
            lastVisit: localDate(),
            lastAction: {},
            hunger: 82,
            joy: 82,
            care: 82,
            totalCareDays: 1,
            lastVisitDay: localDate(),
            evolutionChoice: null,
            evolved: false,
            sleeping: false
        };
        saveState();
        render();
    }

    function updateDecay() {
        if (!state) return;
        const today = localDate();
        const elapsed = Math.max(0, dayNumber(today) - dayNumber(state.lastVisitDay || localDate(new Date(state.createdAt))));
        if (elapsed > 0) {
            state.hunger = clamp(state.hunger - elapsed * 13);
            state.joy = clamp(state.joy - elapsed * 10);
            state.care = clamp(state.care - elapsed * 9);
        }
        // После трёх дней отсутствия питомец спит, но не теряется.
        state.sleeping = elapsed > 3;
        if (!state.sleeping && state.lastVisitDay !== today) {
            state.lastVisitDay = today;
            state.lastVisit = today;
            state.totalCareDays = (state.totalCareDays || 0) + 1;
            saveState();
        }
    }

    function render() {
        const setup = $('petSetup');
        const actions = $('petActions');
        const stats = $('petStats');

        if (!state) {
            setup.hidden = false;
            actions.hidden = true;
            stats.hidden = true;
            $('petSprite').innerHTML = `<span class="pet-fallback-sprite">${PETS[selectedPet].egg}</span>`;
            $('petNameDisplay').textContent = 'ЖДЁТ ТЕБЯ';
            $('petMood').textContent = 'ВЫБЕРИ СЕЗОННОЕ ЯЙЦО';
            widget.classList.remove('has-story');
            return;
        }

        updateDecay();
        setup.hidden = true;
        actions.hidden = false;
        stats.hidden = false;

        const age = petAge();
        $('petNameDisplay').textContent = state.evolved ? 'ОСЕНЬ' : state.name;
        $('petMood').textContent = state.evolved ? 'ХРАНИТЕЛЬ ВЕРНУЛАСЬ ♡' :
            state.sleeping ? 'СЛАДКО СПИТ · НАЖМИ ДЛЯ ПРОБУЖДЕНИЯ' :
            state.hunger < 25 ? 'ХОЧЕТ КУШАТЬ' :
            state.joy < 25 ? 'СКУЧАЕТ' :
            state.care < 25 ? 'НУЖЕН УХОД' : 'СЧАСТЛИВ И ТЕБЯ ЖДЁТ ♡';

        if (state.evolved) setSprite('idle');
        else setSprite(state.sleeping ? 'sleep' : 'idle');

        $('petHungerBar').style.width = `${clamp(state.hunger)}%`;
        $('petJoyBar').style.width = `${clamp(state.joy)}%`;
        $('petCareBar').style.width = `${clamp(state.care)}%`;

        if (state.evolved) {
            $('petAge').textContent = 'ХРАНИТЕЛЬ ВЕРНУЛАСЬ ♡';
        } else if (age >= 75) {
            $('petAge').textContent = 'ДЕНЬ 75 · ВЫБОР';
        } else {
            $('petAge').textContent = `ДЕНЬ ${age} / 75`;
        }

        const status = $('petActionStatus');
        status.textContent = state.sleeping
            ? 'ПИТОМЕЦ ЗАСНУЛ. НАЖМИ ЗАБОТУ, ЧТОБЫ РАЗБУДИТЬ.'
            : state.evolved ? 'ОСЕНЬ СНОВА РЯДОМ. СПАСИБО, ЧТО ПОМОГ(ЛА) ЕЙ ВСПОМНИТЬ.'
            : 'ЗАГЛЯНИ К ПИТОМЦУ СЕГОДНЯ!';

        const buttons = widget.querySelectorAll('[data-pet-action]');
        buttons.forEach((button) => {
            const done = state.lastAction?.[button.dataset.petAction] === localDate();
            button.disabled = !!state.evolved || done;
            button.title = done ? 'УЖЕ СЕГОДНЯ ♡' : button.title;
        });

        const evolution = $('petEvolution');
        evolution.hidden = state.evolved || age < 75;
        $('petKeepButton').hidden = !!state.evolved;
        $('petEvolveButton').hidden = !!state.evolved;

        $('petVisit').hidden = state.evolved || state.sleeping || Math.floor(Date.now() / 86400000) % 4 !== 0;
        if (state.evolved) {
            $('petResetButton').textContent = 'НАЧАТЬ НОВУЮ ИСТОРИЮ';
        }
    }

    const actionText = {
        feed: 'НЯМ-НЯМ! ПИТОМЕЦ ПОКУШАЛ ♡',
        play: 'УРА! ВЫ ВЕСЕЛО ПОИГРАЛИ ♡',
        clean: 'ТЕПЕРЬ ВОКРУГ ЧИСТО ♡'
    };

    function playAnimation(kind, duration = 1800) {
        if (!state || state.evolved || state.type !== 'autumn') return;
        if (animationTimer) clearTimeout(animationTimer);
        setSprite(kind);
        if (kind !== 'idle' && kind !== 'sleep') {
            animationTimer = setTimeout(() => {
                if (state && !state.evolved) setSprite(state.sleeping ? 'sleep' : 'idle');
            }, duration);
        }
    }

    widget.querySelectorAll('.pet-choice').forEach((button) => {
        button.addEventListener('click', () => {
            selectedPet = button.dataset.pet;
            widget.querySelectorAll('.pet-choice').forEach((item) => item.classList.toggle('selected', item === button));
            $('petSprite').innerHTML = `<span class="pet-fallback-sprite">${PETS[selectedPet].egg}</span>`;
            $('petStartButton').disabled = !$('petNameInput').value.trim();
        });
    });

    $('petNameInput').addEventListener('input', () => {
        $('petStartButton').disabled = !$('petNameInput').value.trim();
    });
    $('petStartButton').addEventListener('click', createPet);

    widget.querySelectorAll('[data-pet-action]').forEach((button) => {
        button.addEventListener('click', () => {
            if (!state || state.evolved) return;
            const action = button.dataset.petAction;
            if (state.lastAction?.[action] === localDate()) return;

            if (state.sleeping) {
                state.sleeping = false;
                state.hunger = Math.max(state.hunger, 45);
                state.joy = Math.max(state.joy, 45);
                state.care = Math.max(state.care, 45);
            }
            if (action === 'feed') state.hunger = clamp(state.hunger + 28);
            if (action === 'play') state.joy = clamp(state.joy + 28);
            if (action === 'clean') state.care = clamp(state.care + 28);

            state.lastAction = state.lastAction || {};
            state.lastAction[action] = localDate();
            state.lastVisitDay = localDate();
            state.lastVisit = localDate();
            state.totalCareDays = state.totalCareDays || 1;
            saveState();
            render();
            $('petActionStatus').textContent = actionText[action];
            playAnimation(action === 'feed' ? 'eat' : action === 'play' ? 'happy' : 'idle', 2200);
        });
    });

    $('petScreen').addEventListener('click', () => {
        if (state && !state.evolved && !state.sleeping) playAnimation('walk', 1400);
    });

    $('petKeepButton').addEventListener('click', () => {
        if (!state || petAge() < 75 || state.evolved) return;
        state.evolutionChoice = 'keep';
        state.lastVisitDay = localDate();
        saveState();
        render();
        $('petActionStatus').textContent = 'ТЫ РЕШИЛ(А) ОСТАВИТЬ ПИТОМЦА. ВОЗМОЖНОСТЬ ЭВОЛЮЦИИ СОХРАНЯЕТСЯ.';
        $('petAge').textContent = 'МОЖНО ВЕРНУТЬСЯ К ВЫБОРУ ♡';
    });

    $('petEvolveButton').addEventListener('click', () => {
        if (!state || petAge() < 75 || state.evolved) return;
        state.evolutionChoice = 'evolve';
        state.evolved = true;
        state.sleeping = false;
        state.lastVisitDay = localDate();
        saveState();
        render();
        playAnimation('idle');
        $('petActionStatus').textContent = 'Тогда... давай вспомним всё вместе. ♡';
        showAutumnStory();
    });

    function showAutumnStory() {
        const story = $('petStory');
        widget.classList.add('has-story');
        story.hidden = false;
        story.textContent = '';
        const paragraphs = [
            '«Ох... Как давно я не видела этот мир. Кажется, я немного задержалась с возвращением».',
            '«Приветствую тебя, хранитель. Хотя, полагаю, теперь мы можем обойтись без таких официальностей».',
            '«Меня зовут Осень. Когда-то я отвечала за архивы, историю Межзвёздной экспедиции и сохранность всего, что нельзя было позволить забыть».',
            '«Знаешь, память — удивительная вещь. Можно потерять целую библиотеку, стереть тысячи записей... Но иногда достаточно одного — памяти о том, что всё это существовало».',
            '«Похоже, мне снова предстоит навести порядок в архивах. Надеюсь, ты не из тех, кто хранит все документы в одной папке под названием "Разное"?»',
            '«Что ж... Я вернулась. И, кажется, теперь у меня есть кое-кто, за кем стоит присматривать».',
            '«Спасибо, что был рядом все эти дни. Давай сохраним то, что ещё можно сохранить. И, может быть, создадим несколько новых историй. А это... небольшой подарок от меня. Думаю, он тебе пригодится. И ещё раз — спасибо, что провёл со мной эти дни».',
            'Осень оставляет тебе подарок — особый код. После этого она растворяется в тёплом осеннем ветре.',
            '«Тёплый осенний ветер хранит в своей памяти оттенки ваших воспоминаний».'
        ];
        let index = 0;
        const next = document.createElement('button');
        next.type = 'button';
        next.textContent = 'ДАЛЬШЕ';
        const text = document.createElement('div');
        const renderStep = () => {
            text.textContent = paragraphs[index];
            next.textContent = index === paragraphs.length - 1 ? 'ЗАВЕРШИТЬ' : 'ДАЛЬШЕ';
        };
        next.addEventListener('click', () => {
            if (index < paragraphs.length - 1) {
                index++;
                renderStep();
            } else {
                story.hidden = true;
                widget.classList.remove('has-story');
                $('petActionStatus').textContent = 'ОСЕНЬ ВЕРНУЛАСЬ. ЕЁ ПОДАРОК ЖДЁТ ТЕБЯ В ИСТОРИИ.';
            }
        });
        story.append(text, next);
        renderStep();
    }

    $('petResetButton').addEventListener('click', () => {
        if (!window.confirm('Начать новую историю? Текущий прогресс питомца будет заменён.')) return;
        state = null;
        saveState();
        selectedPet = 'autumn';
        $('petNameInput').value = '';
        widget.querySelectorAll('.pet-choice').forEach((item) => item.classList.toggle('selected', item.dataset.pet === selectedPet));
        $('petStartButton').disabled = true;
        $('petStory').hidden = true;
        widget.classList.remove('has-story');
        $('petResetButton').textContent = 'НАЧАТЬ ЗАНОВО';
        render();
    });

    if (typeof supabaseClient !== 'undefined' && supabaseClient?.auth) {
        supabaseClient.auth.onAuthStateChange(() => window.setTimeout(loadState, 0));
    }

    $('petStartButton').disabled = true;
    loadState();
})();