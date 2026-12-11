/* ==========================================
   НОВЫЙ ГОРИЗОНТ — MINI TAMAGOTCHI
   Сохранение локально отдельно для каждого аккаунта
========================================== */
(() => {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const widget = $('petWidget');
    if (!widget) return;

    const PETS = {
        bunny: { emoji: '🐰', label: 'ЗАЙЧИК' },
        cat:   { emoji: '🐱', label: 'КОТИК' },
        chick: { emoji: '🐣', label: 'ПТЕНЧИК' }
    };

    let selectedPet = 'bunny';
    let state = null;
    let storageKey = 'nh_tamagotchi_guest_v1';

    const today = () => new Date().toISOString().slice(0, 10);
    const dayNumber = (date) => Math.floor(new Date(date).getTime() / 86400000);
    const clamp = (n) => Math.max(0, Math.min(100, Number(n) || 0));

    function getUserKey() {
        const id = (typeof currentUser !== 'undefined' && currentUser?.id)
            ? currentUser.id
            : 'guest';
        return `nh_tamagotchi_${id}_v1`;
    }

    function loadState() {
        storageKey = getUserKey();
        try { state = JSON.parse(localStorage.getItem(storageKey) || 'null'); }
        catch (_) { state = null; }
        render();
    }

    function saveState() {
        try { localStorage.setItem(storageKey, JSON.stringify(state)); }
        catch (error) { console.warn('Не удалось сохранить питомца:', error); }
    }

    function createPet() {
        const name = $('petNameInput').value.trim().replace(/[<>]/g, '').slice(0, 12);
        if (!name || !selectedPet) return;
        const now = new Date().toISOString();
        state = {
            type: selectedPet,
            name,
            createdAt: now,
            lastVisit: today(),
            lastAction: {},
            hunger: 82,
            joy: 82,
            care: 82,
            totalCareDays: 1,
            lastVisitDay: today()
        };
        saveState();
        render();
    }

    function updateDecay() {
        if (!state) return;
        const elapsed = Math.max(0, dayNumber(today()) - dayNumber(state.lastVisitDay || state.createdAt));
        if (elapsed > 0) {
            state.hunger = clamp(state.hunger - elapsed * 13);
            state.joy = clamp(state.joy - elapsed * 10);
            state.care = clamp(state.care - elapsed * 9);
        }
        // После трёх дней питомец не исчезает: он засыпает до возвращения пользователя.
        state.sleeping = elapsed > 3;
        if (!state.sleeping && state.lastVisitDay !== today()) {
            state.lastVisitDay = today();
            state.lastVisit = today();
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
            $('petSprite').textContent = PETS[selectedPet].emoji;
            $('petNameDisplay').textContent = 'ЖДЁТ ТЕБЯ';
            $('petMood').textContent = 'НОВЫЙ ДРУГ';
            return;
        }

        updateDecay();
        setup.hidden = true;
        actions.hidden = false;
        stats.hidden = false;

        const pet = PETS[state.type] || PETS.bunny;
        $('petSprite').textContent = state.sleeping ? '💤' : pet.emoji;
        $('petNameDisplay').textContent = state.name;
        $('petMood').textContent = state.sleeping
            ? 'СЛАДКО СПИТ · НАЖМИ ДЛЯ ПРОБУЖДЕНИЯ'
            : state.hunger < 25 ? 'ХОЧЕТ КУШАТЬ'
            : state.joy < 25 ? 'СКУЧАЕТ'
            : state.care < 25 ? 'НУЖЕН УХОД'
            : 'СЧАСТЛИВ И ТЕБЯ ЖДЁТ ♡';

        $('petHungerBar').style.width = `${clamp(state.hunger)}%`;
        $('petJoyBar').style.width = `${clamp(state.joy)}%`;
        $('petCareBar').style.width = `${clamp(state.care)}%`;

        const age = Math.max(1, Math.floor((Date.now() - new Date(state.createdAt).getTime()) / 86400000) + 1);
        $('petAge').textContent = age >= 60 ? 'ВЗРОСЛЫЙ ПИТОМЕЦ ♡' : `ДЕНЬ ${age} / 60`;

        const status = $('petActionStatus');
        status.textContent = state.sleeping
            ? 'ПИТОМЕЦ СОСУЧИЛСЯ. НАЖМИ ЛЮБУЮ ЗАБОТУ, ЧТОБЫ РАЗБУДИТЬ.'
            : 'ЗАГЛЯНИ К ПИТОМЦУ СЕГОДНЯ!';
        const actionsButtons = widget.querySelectorAll('[data-pet-action]');
        actionsButtons.forEach((button) => {
            const done = state.lastAction?.[button.dataset.petAction] === today();
            button.disabled = done;
            button.title = done ? 'УЖЕ СЕГОДНЯ ♡' : button.title;
        });

        const visit = $('petVisit');
        const dayOfYear = Math.floor(Date.now() / 86400000);
        visit.hidden = state.sleeping || dayOfYear % 4 !== 0;
    }

    const actionText = {
        feed: 'НЯМ-НЯМ! ПИТОМЕЦ ПОКУШАЛ ♡',
        play: 'УРА! ВЫ ВЕСЕЛО ПОИГРАЛИ ♡',
        clean: 'ТЕПЕРЬ ВОКРУГ ЧИСТО ♡'
    };

    widget.querySelectorAll('.pet-choice').forEach((button) => {
        button.addEventListener('click', () => {
            selectedPet = button.dataset.pet;
            widget.querySelectorAll('.pet-choice').forEach((item) => item.classList.toggle('selected', item === button));
            $('petSprite').textContent = PETS[selectedPet].emoji;
            $('petStartButton').disabled = !$('petNameInput').value.trim();
        });
    });

    $('petNameInput').addEventListener('input', () => {
        $('petStartButton').disabled = !$('petNameInput').value.trim();
    });

    $('petStartButton').addEventListener('click', createPet);

    widget.querySelectorAll('[data-pet-action]').forEach((button) => {
        button.addEventListener('click', () => {
            if (!state) return;
            const action = button.dataset.petAction;
            if (state.lastAction?.[action] === today()) return;

            if (state.sleeping) {
                state.sleeping = false;
                state.hunger = Math.max(state.hunger, 45);
                state.joy = Math.max(state.joy, 45);
                state.care = Math.max(state.care, 45);
                state.lastVisitDay = today();
            }

            if (action === 'feed') state.hunger = clamp(state.hunger + 28);
            if (action === 'play') state.joy = clamp(state.joy + 28);
            if (action === 'clean') state.care = clamp(state.care + 28);

            state.lastAction = state.lastAction || {};
            state.lastAction[action] = today();
            state.lastVisitDay = today();
            state.lastVisit = today();
            state.totalCareDays = state.totalCareDays || 1;
            saveState();
            render();
            $('petActionStatus').textContent = actionText[action];
        });
    });

    $('petResetButton').addEventListener('click', () => {
        if (!window.confirm('Начать новую историю с другим питомцем? Текущий питомец будет заменён.')) return;
        state = null;
        saveState();
        selectedPet = 'bunny';
        $('petNameInput').value = '';
        widget.querySelectorAll('.pet-choice').forEach((item) => item.classList.toggle('selected', item.dataset.pet === selectedPet));
        $('petStartButton').disabled = true;
        render();
    });

    // При входе/выходе переключаем отдельное сохранение для текущего аккаунта.
    if (typeof supabaseClient !== 'undefined' && supabaseClient?.auth) {
        supabaseClient.auth.onAuthStateChange(() => {
            window.setTimeout(loadState, 0);
        });
    }

    widget.querySelector('[data-pet="bunny"]')?.classList.add('selected');
    $('petStartButton').disabled = true;
    loadState();
})();
