/* НОВЫЙ ГОРИЗОНТ — сезонный тамагочи: комната, прогулка, кормление и сон */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const widget = $('petWidget');
  if (!widget) return;

  const ASSET = 'pet-assets/';
  const PETS = {
    autumn: {label:'ОСЕНЬ', egg:'🍂', idle:'fox-idle.gif', eat:'fox-eat.gif', happy:'fox-happy.gif', walk:'fox-walk.gif', walkLeft:'fox-walk-left.gif', sleep:'fox-sleep.gif', human:'autumn-human.gif'},
    spring: {label:'ВЕСНА', egg:'🌸', emoji:'🦋', idle:'spring-idle(1).gif', eat:'spring-eat.gif', happy:'spring-happy.gif', walk:'spring-right.gif', walkLeft:'spring-left.gif', sleep:'spring-sleep.gif', human:'spring-human.gif'},
    summer: {label:'ЛЕТО', egg:'☀️', emoji:'🐦', idle:'summer-idle.gif', eat:'summer-eat.gif', happy:'summer-happy.gif', walk:'summer-right.gif', walkLeft:'summer-left.gif', sleep:'summer-sleep.gif', human:'summer-human.gif'},
    winter: {label:'ЗИМА', egg:'❄️', emoji:'🐻‍❄️', idle:'winter-idle.gif', eat:'winter-eat.gif', happy:'winter-happy.gif', walk:'winter-walk-right.gif', walkLeft:'winter-walk-left.gif', sleep:'winter-sleep.gif', human:'winter-human.gif'}
  };
  const SLEEP_MS = 8 * 60 * 60 * 1000;
  let selectedPet = 'autumn';
  let state = null;
  let storageKey = 'nh_tamagotchi_guest_v3';
  let activeUserId = null;
  let cloudReady = false;
  let themeUnlocked = false;
  let cloudSaveChain = Promise.resolve();
  let loadVersion = 0;
  let animationTimer = null;
  let roamTimer = null;
  let walkDirection = 1;
  // Режим проверки сохраняется отдельно и не меняет игровой возраст.
  let devAgeOverride = null;
  let devEvolutionPreview = false;
  let devThemeBeforeTest = null;
  let devStateBeforeTest = null;
  let farewellAudio = null;
  let farewellFadeTimer = null;

  function setSeasonTheme(season, enabled) {
    const active = !!enabled;
    document.documentElement.classList.toggle('autumn-world', active && season === 'autumn');
    document.body.classList.toggle('autumn-world', active && season === 'autumn');
    document.documentElement.classList.toggle('winter-world', active && season === 'winter');
    document.body.classList.toggle('winter-world', active && season === 'winter');
    document.documentElement.classList.toggle('summer-world', active && season === 'summer');
    document.body.classList.toggle('summer-world', active && season === 'summer');
    document.documentElement.classList.toggle('spring-world', active && season === 'spring');
    document.body.classList.toggle('spring-world', active && season === 'spring');
    updatePersistentSnow(active && season === 'winter');
    updatePersistentSakura(active && season === 'spring');

    const loaderImage = document.querySelector('.hero-word .loader');
    const folderImage = document.querySelector('.folder .folder-icon');
    let loaderSrc = 'loading-new.png';
    let folderSrc = 'folder-new.png';
    if (active && season === 'autumn') {
      loaderSrc = 'loading.png';
      folderSrc = 'folder.png';
    } else if (active && season === 'winter') {
      loaderSrc = 'loading-2.png';
      folderSrc = 'folder-2.png';
    } else if (active && season === 'summer') {
      loaderSrc = 'loading-3.png';
      folderSrc = 'folder-3.png';
    }
    if (loaderImage) {
      if (!loaderImage.getAttribute('src')?.endsWith(loaderSrc)) loaderImage.setAttribute('src', loaderSrc);
    }
    if (folderImage) {
      if (!folderImage.getAttribute('src')?.endsWith(folderSrc)) folderImage.setAttribute('src', folderSrc);
    }
    document.documentElement.classList.add('pet-theme-ready');
  }
  function updatePersistentSnow(enabled) {
    let snow = document.getElementById('winterPersistentSnow');
    if (!enabled) {
      snow?.remove();
      return;
    }
    if (snow) return;

    snow = document.createElement('div');
    snow.id = 'winterPersistentSnow';
    snow.className = 'winter-persistent-snow';
    snow.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 38; i++) {
      const flake = document.createElement('span');
      flake.className = 'winter-persistent-flake';
      flake.textContent = i % 4 === 0 ? '✦' : '❄';
      flake.style.setProperty('--x', `${(i * 37) % 100}%`);
      flake.style.setProperty('--delay', `${-(i * 410) % 18000}ms`);
      flake.style.setProperty('--duration', `${11000 + (i % 7) * 900}ms`);
      flake.style.setProperty('--drift', `${((i % 9) - 4) * 18}px`);
      flake.style.setProperty('--size', `${10 + (i % 5) * 3}px`);
      snow.appendChild(flake);
    }
    document.body.appendChild(snow);
  }
  function updatePersistentSakura(enabled) {
    let sakura = document.getElementById('springPersistentSakura');
    if (!enabled) {
      sakura?.remove();
      return;
    }
    if (sakura) return;

    sakura = document.createElement('div');
    sakura.id = 'springPersistentSakura';
    sakura.className = 'spring-persistent-sakura';
    sakura.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 36; i++) {
      const petal = document.createElement('span');
      petal.className = 'spring-persistent-petal';
      petal.style.setProperty('--x', `${(i * 37) % 100}%`);
      petal.style.setProperty('--delay', `${-((i * 390) % 9000)}ms`);
      petal.style.setProperty('--duration', `${9000 + (i % 8) * 950}ms`);
      petal.style.setProperty('--drift', `${((i % 11) - 5) * 25}px`);
      petal.style.setProperty('--spin', `${240 + (i % 5) * 90}deg`);
      petal.style.setProperty('--size', `${10 + (i % 7) * 2}px`);
      sakura.appendChild(petal);
    }
    document.body.appendChild(sakura);
  }
  function setAutumnTheme(enabled) { setSeasonTheme('autumn', enabled); }
  function setCurrentSeasonTheme(enabled = true) {
    setSeasonTheme(state?.type || 'autumn', enabled);
  }
  function isRealSeasonUnlocked() {
    return !!state && (
      (!!state.memoryCodeShown && ['autumn','winter','summer','spring'].includes(state.type)) ||
      (!!state.evolved && state.evolutionChoice === 'evolve' && ['autumn','winter','summer','spring'].includes(state.type))
    );
  }

  const localDate = (d = new Date()) => {
    const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,'0'), day=String(d.getDate()).padStart(2,'0');
    return `${y}-${m}-${day}`;
  };
  const dayNumber = date => {
    const [y,m,d]=String(date).split('-').map(Number);
    return Math.floor(Date.UTC(y,m-1,d)/86400000);
  };
  const clamp = n => Math.max(0,Math.min(100,Number(n)||0));
  const petAge = () => devAgeOverride ?? Math.max(1,dayNumber(localDate())-dayNumber(localDate(new Date(state.createdAt)))+1);
  const getPet = () => PETS[state?.type] || PETS.autumn;
  const isSleeping = () => !!state?.sleepUntil && Date.now() < state.sleepUntil;

  function getUserKey(userId = null) {
    return `nh_tamagotchi_${userId || 'guest'}_v4`;
  }
  function getThemeKey(userId = null) {
    return `nh_autumn_theme_${userId || 'guest'}_v1`;
  }
  function getDevTestKey(userId = null) {
    return `nh_tamagotchi_day75_test_${userId || 'guest'}_v1`;
  }
  function getDevThemeKey(userId = null) {
    return `nh_tamagotchi_day75_theme_before_${userId || 'guest'}_v1`;
  }
  function getDevSnapshotKey(userId = null) {
    return `nh_tamagotchi_day75_snapshot_${userId || 'guest'}_v1`;
  }
  function setDevDayTest(enabled, themeBeforeTest = themeUnlocked) {
    try {
      if (enabled) {
        const savedState = state ? JSON.parse(JSON.stringify(state)) : null;
        const testSnapshot = {state:savedState, themeUnlocked:!!themeBeforeTest};
        localStorage.setItem(getDevSnapshotKey(activeUserId), JSON.stringify(testSnapshot));
        localStorage.setItem(getDevThemeKey(activeUserId), themeBeforeTest ? '1' : '0');
        localStorage.setItem(getDevTestKey(activeUserId), '1');
        devThemeBeforeTest = !!themeBeforeTest;
        devStateBeforeTest = savedState;
      } else {
        localStorage.removeItem(getDevTestKey(activeUserId));
        localStorage.removeItem(getDevThemeKey(activeUserId));
        localStorage.removeItem(getDevSnapshotKey(activeUserId));
        devThemeBeforeTest = null;
        devStateBeforeTest = null;
      }
      return true;
    } catch (e) {
      console.warn('Не удалось сохранить режим проверки дня 75:', e);
      return false;
    }
  }

  function saveState({localOnly = devAgeOverride === 75} = {}) {
    const snapshot = state ? JSON.parse(JSON.stringify(state)) : null;
    try {
      if (snapshot) localStorage.setItem(storageKey, JSON.stringify(snapshot));
      else localStorage.removeItem(storageKey);
      if (themeUnlocked) localStorage.setItem(getThemeKey(activeUserId), '1');
      else localStorage.removeItem(getThemeKey(activeUserId));
    } catch(e) {
      console.warn('Не удалось сохранить локальную копию питомца:', e);
    }

    // Облачное сохранение выполняется только после загрузки состояния именно этого аккаунта.
    if (localOnly || !activeUserId || !cloudReady ||
        typeof currentUser === 'undefined' || currentUser?.id !== activeUserId ||
        typeof supabaseClient === 'undefined') return;

    const userId = activeUserId;
    cloudSaveChain = cloudSaveChain.then(async () => {
      if (activeUserId !== userId) return;
      const { error } = await supabaseClient
        .from('nh_tamagotchi_states')
        .upsert({
          user_id: userId,
          state: snapshot,
          theme_unlocked: themeUnlocked,
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id' });
      if (error) console.error('Не удалось сохранить тамагочи в аккаунт:', error.message);
    }).catch(error => console.error('Ошибка облачного сохранения тамагочи:', error));
  }

  async function loadState(user = (typeof currentUser !== 'undefined' ? currentUser : null)) {
    const version = ++loadVersion;
    const userId = user?.id || null;
    activeUserId = userId;
    cloudReady = false;
    storageKey = getUserKey(userId);

    let localState = null;
    let hasDevThemeSnapshot = false;
    try {
      themeUnlocked = localStorage.getItem(getThemeKey(userId)) === '1';
      devAgeOverride = localStorage.getItem(getDevTestKey(userId)) === '1' ? 75 : null;
      const savedThemeBeforeTest = localStorage.getItem(getDevThemeKey(userId));
      hasDevThemeSnapshot = savedThemeBeforeTest !== null;
      devThemeBeforeTest = devAgeOverride === 75
        ? (savedThemeBeforeTest === null ? themeUnlocked : savedThemeBeforeTest === '1')
        : null;
      let savedDevSnapshot = null;
      const savedDevSnapshotText = localStorage.getItem(getDevSnapshotKey(userId));
      if (savedDevSnapshotText) {
        try {
          savedDevSnapshot = JSON.parse(savedDevSnapshotText);
        } catch (error) {
          console.warn('Не удалось прочитать сохранение теста дня 75:', error);
        }
      }
      devStateBeforeTest = devAgeOverride === 75 && savedDevSnapshot?.state && typeof savedDevSnapshot.state === 'object'
        ? savedDevSnapshot.state
        : null;
      if (devAgeOverride === 75 && typeof savedDevSnapshot?.themeUnlocked === 'boolean') {
        devThemeBeforeTest = savedDevSnapshot.themeUnlocked;
      }
      localState = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (localState?.memoryCodeShown) themeUnlocked = true;
      // Однократный перенос старой локальной версии для этого же пользователя.
      if (!localState) {
        const oldV3 = `nh_tamagotchi_${userId || 'guest'}_v3`;
        const oldV2 = oldV3.replace('_v3', '_v2');
        const oldV1 = oldV3.replace('_v3', '_v1');
        localState = JSON.parse(localStorage.getItem(oldV3) || 'null') ||
          JSON.parse(localStorage.getItem(oldV2) || 'null') ||
          JSON.parse(localStorage.getItem(oldV1) || 'null');
      }
    } catch(_) { localState = null; }

    let loadedState = localState;
    if (userId && typeof supabaseClient !== 'undefined') {
      const { data, error } = await supabaseClient
        .from('nh_tamagotchi_states')
        .select('state, theme_unlocked')
        .eq('user_id', userId)
        .maybeSingle();

      if (version !== loadVersion) return;
      if (error) {
        console.error('Не удалось загрузить тамагочи из аккаунта:', error.message);
      } else {
        cloudReady = true;
        if (data) {
          // Даже пустая запись в облаке считается актуальной: сброс на другом устройстве не воскресит старого питомца.
          const cloudState = data.state || null;
          loadedState = devAgeOverride === 75 && localState
            ? localState
            : localState?.memoryCodeShown && !cloudState?.memoryCodeShown
            ? localState
            : cloudState;
          const dataState = data.state || null;
          const dataUnlocked = !!dataState &&
            (dataState.memoryCodeShown ||
              (dataState.evolved && dataState.evolutionChoice === 'evolve')) &&
            ['autumn','winter','summer','spring'].includes(dataState.type);
          themeUnlocked = !!dataUnlocked;
        } else if (localState) {
          // Если облачной записи ещё нет, переносим найденный локальный прогресс в аккаунт.
          loadedState = localState;
        }
      }
    }

    if (version !== loadVersion) return;
    if (devAgeOverride === 75 && !hasDevThemeSnapshot) devThemeBeforeTest = themeUnlocked;
    state = loadedState;
    if (state && !PETS[state.type]) state.type = 'autumn';
    if (state && state.sleeping && !state.sleepUntil) {
      state.sleepUntil = Date.now() + SLEEP_MS;
      delete state.sleeping;
    }
    if (state) {
      try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch(_) {}
    }
    if (isRealSeasonUnlocked() && devAgeOverride !== 75) {
      themeUnlocked = true;
      devAgeOverride = null;
      devEvolutionPreview = false;
      setDevDayTest(false);
    } else if (isRealSeasonUnlocked()) {
      themeUnlocked = true;
      devEvolutionPreview = false;
    } else {
      themeUnlocked = false;
    }
    setCurrentSeasonTheme(themeUnlocked && devAgeOverride !== 75);
    render();

    if (userId && cloudReady && (localState || themeUnlocked)) {
      // Переносим старый локальный прогресс и/или уже открытый сезонный дизайн в аккаунт.
      const { data } = await supabaseClient
        .from('nh_tamagotchi_states')
        .select('state')
        .eq('user_id', userId)
        .maybeSingle();
      if (version === loadVersion && !data) saveState();
    }
  }

  function stopRoam() {
    if (roamTimer) clearInterval(roamTimer);
    roamTimer=null;
    $('petSprite')?.classList.remove('roaming','walk-left','walk-right');
  }
  function startRoam() {
    stopRoam();
    if (!state || state.evolved || isSleeping() || !['autumn','winter','summer','spring'].includes(state.type)) return;
    const sprite=$('petSprite');
    if (!sprite) return;
    const stroll=() => {
      if (!state || state.evolved || isSleeping()) { stopRoam(); return; }
      walkDirection *= -1;
      setSprite('walk',true,walkDirection);
      sprite.classList.add('roaming');
      window.setTimeout(() => {
        if (!state || state.evolved || isSleeping()) return;
        sprite.classList.remove('roaming');
        setSprite('idle',false);
      },1900);
    };
    roamTimer=window.setInterval(stroll,6500);
  }

  function setSprite(kind='idle', roaming=false, direction=walkDirection) {
    const holder=$('petSprite');
    if (!holder || !state) return;
    const pet=getPet();
    const showingEvolved = devEvolutionPreview || (!!state.evolved && devAgeOverride === null);
    holder.classList.toggle('is-guardian',showingEvolved);
    holder.classList.toggle('roaming',!!roaming);
    holder.classList.toggle('walk-left', kind==='walk' && direction < 0);
    holder.classList.toggle('walk-right', kind==='walk' && direction >= 0);
    let spriteFile = kind === 'walk' && direction < 0 ? (pet.walkLeft || pet.walk) : (pet[kind] || pet.idle);
    let src = (['autumn','winter','summer','spring'].includes(state.type))
      ? ASSET + (showingEvolved ? (pet.human || '') : spriteFile)
      : '';
    if (!src) {
      holder.innerHTML=`<span class="pet-fallback-sprite">${pet.emoji||pet.egg}</span>`;
      return;
    }
    holder.innerHTML='';
    const img=document.createElement('img');
    img.src=src; img.alt=''; img.draggable=false;
    img.onerror=()=>{holder.textContent=state?.evolved?(state.type==='winter'?'❄️':state.type==='summer'?'☀️':state.type==='spring'?'🌸':'🍂'):(pet.emoji||pet.egg);};
    holder.appendChild(img);
  }

  function createPet() {
    const name=$('petNameInput').value.trim().replace(/[<>]/g,'').slice(0,12);
    if (!name) return;
    const now=new Date().toISOString();
    devAgeOverride=null;
    setDevDayTest(false);
    state={type:selectedPet,name,createdAt:now,lastVisit:localDate(),lastAction:{},
      hunger:82,joy:82,care:82,totalCareDays:1,lastVisitDay:localDate(),
      evolutionChoice:null,evolved:false,sleepUntil:null};
    saveState(); render();
  }

  function updateDecay() {
    if (!state) return;
    const today=localDate();
    const previous=state.lastVisitDay || localDate(new Date(state.createdAt));
    const elapsed=Math.max(0,dayNumber(today)-dayNumber(previous));
    if (elapsed >= 3 && !state.evolved) {
      stopFarewellMusic();
      stopRoam();
      if (animationTimer) {
        clearTimeout(animationTimer);
        animationTimer = null;
      }
      state = null;
      themeUnlocked = false;
      setSeasonTheme('none', false);
      saveState();
      return false;
    }
    if (elapsed>0) {
      state.hunger=clamp(state.hunger-elapsed*13);
      state.joy=clamp(state.joy-elapsed*10);
      state.care=clamp(state.care-elapsed*9);
      state.lastVisitDay=today; state.lastVisit=today;
      state.totalCareDays=(state.totalCareDays||1)+1;
      saveState();
    }
    if (state.sleepUntil && Date.now()>=state.sleepUntil) {
      state.sleepUntil=null;
      saveState();
    }
    return true;
  }

  function stopFarewellMusic() {
    if (farewellFadeTimer) { clearInterval(farewellFadeTimer); farewellFadeTimer = null; }
    if (farewellAudio) { farewellAudio.pause(); farewellAudio.currentTime = 0; farewellAudio = null; }
  }

  function showMemoryCode() {
    stopFarewellMusic();
    stopRoam();
    if (animationTimer) { clearTimeout(animationTimer); animationTimer = null; }
    document.querySelector('.autumn-vn-scene')?.remove();
    $('petScreen').hidden = true;
    $('petStats').hidden = true;
    $('petSetup').hidden = true;
    $('petActions').hidden = false;
    const actions = $('petActions');
    const isWinter = state?.type === 'winter';
    const isSummer = state?.type === 'summer';
    const isSpring = state?.type === 'spring';
    actions.querySelectorAll('.pet-actions-row, .pet-action-status, .pet-visit, .pet-evolution, #petResetButton, #petDevDayButton, #petSeasonExitButton').forEach(el => { el.hidden = true; });
    const devExitButton = $('petDevDayButton');
    if (devExitButton && devAgeOverride === 75) {
      devExitButton.hidden = false;
      devExitButton.textContent = 'ВЫЙТИ ИЗ ТЕСТА 75 ДНЯ';
    }
    let seasonExitButton = $('petSeasonExitButton');
    if (!seasonExitButton) {
      seasonExitButton = document.createElement('button');
      seasonExitButton.type = 'button';
      seasonExitButton.id = 'petSeasonExitButton';
      seasonExitButton.className = 'pet-reset-button';
      seasonExitButton.addEventListener('click', () => {
        if (!state) return;
        stopFarewellMusic();
        stopRoam();
        if (animationTimer) {
          clearTimeout(animationTimer);
          animationTimer = null;
        }
        themeUnlocked = false;
        state.memoryCodeShown = false;
        state.evolved = false;
        state.evolutionChoice = 'keep';
        state.sleepUntil = null;
        setSeasonTheme('none', false);
        saveState();
        $('petStory').hidden = true;
        $('petStory').classList.remove('pet-memory-code');
        seasonExitButton.hidden = true;
        widget.classList.remove('memory-reveal','has-story','autumn-story-active');
        const memoryHead = widget.querySelector('.pet-widget-head');
        if (memoryHead) memoryHead.hidden = false;
        $('petScreen').hidden = false;
        $('petStats').hidden = false;
        actions.querySelectorAll('.pet-actions-row, .pet-action-status, .pet-visit, .pet-evolution, #petResetButton').forEach(el => { el.hidden = false; });
        render();
      });
      actions.appendChild(seasonExitButton);
    }
    seasonExitButton.textContent = isWinter ? 'ВЫЙТИ ИЗ ЗИМНЕЙ ТЕМЫ' : isSummer ? 'ВЫЙТИ ИЗ ЛЕТНЕЙ ТЕМЫ' : isSpring ? 'ВЫЙТИ ИЗ ВЕСЕННЕЙ ТЕМЫ' : 'ВЫЙТИ ИЗ ОСЕННЕЙ ТЕМЫ';
    seasonExitButton.hidden = devAgeOverride === 75;
    $('petStory').hidden = false;
    $('petStory').classList.add('pet-memory-code');
    $('petStory').textContent = isWinter ? 'winter_protection_for_you' : isSummer ? 'summer_activity_for_you' : isSpring ? 'spring_memory_for_you' : 'Autumn_memory_for_you';
    widget.classList.add('memory-reveal');
    widget.classList.remove('has-story');
    const head = widget.querySelector('.pet-widget-head');
    if (head) head.hidden = true;
    widget.classList.remove('autumn-story-active');
    setCurrentSeasonTheme(true);
    if (state) {
      if (devEvolutionPreview) {
        state.evolved = true;
        state.evolutionChoice = 'evolve';
        state.sleepUntil = null;
        devEvolutionPreview = false;
      }
      themeUnlocked = true;
      state.memoryCodeShown = true;
      saveState();
    }
  }

  function makeAutumnLeaves(host, count = 34) {
    // Clean, vector-like leaf silhouettes instead of emoji glyphs.
    for (let i = 0; i < count; i++) {
      const leaf = document.createElement('span');
      leaf.className = `autumn-vn-leaf leaf-shape leaf-tone-${i % 4}`;
      leaf.style.setProperty('--x', `${(i * 47) % 100}%`);
      leaf.style.setProperty('--delay', `${i * 95}ms`);
      leaf.style.setProperty('--drift', `${((i % 7) - 3) * 30}px`);
      leaf.style.setProperty('--spin', `${(i % 2 ? 1 : -1) * (260 + i * 31)}deg`);
      leaf.style.setProperty('--leaf-scale', `${0.72 + (i % 5) * 0.12}`);
      host.appendChild(leaf);
    }
  }

  function createAutumnScene() {
    document.querySelector('.autumn-vn-scene')?.remove();
    stopRoam();
    if (animationTimer) { clearTimeout(animationTimer); animationTimer = null; }

    // The mini tamagotchi must not remain behind the fullscreen girl.
    widget.classList.add('autumn-story-active');
    const liveSprite = $('petSprite');
    if (liveSprite) liveSprite.replaceChildren();

    const scene = document.createElement('div');
    const isWinter = state?.type === 'winter';
    const isSummer = state?.type === 'summer';
    const isSpring = state?.type === 'spring';
    const seasonName = isWinter ? 'Зима' : isSummer ? 'Лето' : isSpring ? 'Весна' : 'Осень';
    const pet = getPet();
    scene.className = `autumn-vn-scene ${isWinter ? 'winter-vn-scene' : ''} ${isSummer ? 'summer-vn-scene' : ''} ${isSpring ? 'spring-vn-scene' : ''} is-transforming`;
    scene.setAttribute('role', 'dialog');
    scene.setAttribute('aria-modal', 'true');
    scene.setAttribute('aria-label', `Возвращение ${seasonName}`);

    const glow = document.createElement('div'); glow.className = 'autumn-vn-glow';
    const leaves = document.createElement('div'); leaves.className = 'autumn-vn-leaves';
    if (isWinter) {
      for (let i = 0; i < 42; i++) {
        const snow = document.createElement('span');
        snow.className = 'winter-vn-snowflake';
        snow.textContent = i % 3 === 0 ? '✦' : '❄';
        snow.style.setProperty('--x', `${(i * 47) % 100}%`);
        snow.style.setProperty('--delay', `${i * 95}ms`);
        snow.style.setProperty('--drift', `${((i % 7) - 3) * 24}px`);
        leaves.appendChild(snow);
      }
    } else if (isSpring) {
      for (let i = 0; i < 64; i++) {
        const petal = document.createElement('span');
        petal.className = 'spring-vn-petal';
        petal.textContent = i % 5 === 0 ? '♡' : '✿';
        petal.style.setProperty('--x', `${(i * 43) % 100}%`);
        petal.style.setProperty('--delay', `${(i * 113) % 5200}ms`);
        petal.style.setProperty('--drift', `${((i % 9) - 4) * 22}px`);
        leaves.appendChild(petal);
      }
    } else if (isSummer) {
      for (let i = 0; i < 46; i++) {
        const mote = document.createElement('span');
        mote.className = 'summer-vn-particle';
        mote.textContent = i % 4 === 0 ? '✦' : '•';
        mote.style.setProperty('--x', `${(i * 43) % 100}%`);
        mote.style.setProperty('--delay', `${(i * 137) % 4200}ms`);
        mote.style.setProperty('--drift', `${((i % 9) - 4) * 18}px`);
        leaves.appendChild(mote);
      }
    } else {
      makeAutumnLeaves(leaves, 42);
    }

    const petForm = document.createElement('img');
    petForm.className = 'autumn-vn-pet-form';
    petForm.alt = '';
    petForm.src = `${ASSET}${pet.idle}`;
    const girl = document.createElement('img');
    girl.className = 'autumn-vn-girl';
    girl.src = `${ASSET}${pet.human}`;
    girl.alt = seasonName;
    girl.draggable = false;

    const transformCaption = document.createElement('div');
    transformCaption.className = 'autumn-vn-transform-caption';
    transformCaption.textContent = 'ВОСПОМИНАНИЯ ПРОБУЖДАЮТСЯ…';

    const dialogue = document.createElement('section');
    dialogue.className = 'autumn-vn-dialogue';
    dialogue.hidden = true;
    const name = document.createElement('div'); name.className = 'autumn-vn-name'; name.textContent = seasonName.toUpperCase();
    const line = document.createElement('div'); line.className = 'autumn-vn-line'; line.setAttribute('aria-live', 'polite');
    const next = document.createElement('button'); next.className = 'autumn-vn-next'; next.type = 'button'; next.textContent = 'ДАЛЬШЕ';
    dialogue.append(name, line, next);

    scene.append(glow, leaves, petForm, girl, transformCaption, dialogue);
    if (devAgeOverride === 75) {
      const exitTest = document.createElement('button');
      exitTest.className = 'autumn-vn-exit-test';
      exitTest.type = 'button';
      exitTest.textContent = 'ВЫЙТИ ИЗ ТЕСТА 75 ДНЯ';
      exitTest.addEventListener('click', exitDevDayTest);
      scene.appendChild(exitTest);
    }
    document.body.appendChild(scene);
    return {scene, leaves, petForm, girl, transformCaption, dialogue, line, next};
  }

  function playAutumnFarewell(sceneParts) {
    const {scene, leaves, girl, dialogue, transformCaption} = sceneParts;
    const isWinter = scene.classList.contains('winter-vn-scene');
    const isSummer = scene.classList.contains('summer-vn-scene');
    if (scene.dataset.farewellStarted === '1') return;
    scene.dataset.farewellStarted = '1';

    stopRoam();
    if (animationTimer) { clearTimeout(animationTimer); animationTimer = null; }
    dialogue.classList.add('is-fading');
    girl.classList.add('is-departing');
    transformCaption.textContent = isWinter ? 'СВЯЗЬ БУДЕТ ПОД ЗАЩИТОЙ…' : isSummer ? 'ЭНЕРГИЯ КОМАНДЫ БУДЕТ ВОССТАНОВЛЕНА…' : 'СПАСИБО, ЧТО СОХРАНИЛА НАШУ ИСТОРИЮ…';
    transformCaption.classList.remove('is-hidden');
    scene.classList.add('is-farewell');

    // Небольшое спокойное мерцание листьев, без порталов, взлёта и ухода персонажа.
    leaves.querySelectorAll('.autumn-vn-leaf, .summer-vn-particle').forEach((leaf, index) => {
      leaf.style.setProperty('--delay', `${(index % 12) * 55}ms`);
    });

    stopFarewellMusic();
    if (!isWinter && !isSummer) {
      farewellAudio = new Audio(`${ASSET}autumn-farewell-theme.wav`);
      farewellAudio.preload = 'auto';
      farewellAudio.volume = 0.45;
      const musicStart = farewellAudio.play();
      if (musicStart && typeof musicStart.catch === 'function') {
        musicStart.catch(error => console.warn('Не удалось запустить музыку финала:', error));
      }
    }

    window.setTimeout(() => {
      if (!scene.isConnected) return;
      scene.classList.add('is-dissolving');
      if (farewellAudio) {
        const startedAt = Date.now();
        const initialVolume = farewellAudio.volume;
        farewellFadeTimer = window.setInterval(() => {
          if (!farewellAudio) {
            clearInterval(farewellFadeTimer);
            farewellFadeTimer = null;
            return;
          }
          const progress = Math.min(1, (Date.now() - startedAt) / 1700);
          farewellAudio.volume = initialVolume * (1 - progress);
          if (progress >= 1) {
            clearInterval(farewellFadeTimer);
            farewellFadeTimer = null;
            stopFarewellMusic();
          }
        }, 70);
      }
      window.setTimeout(() => {
        if (!scene.isConnected) return;
        scene.remove();
        showMemoryCode();
      }, 1900);
    }, 350);
  }

  function render() {
    const setup=$('petSetup'), actions=$('petActions'), stats=$('petStats');
    if (!state) {
      setup.hidden=false; actions.hidden=true; stats.hidden=true;
      $('petSprite').innerHTML=`<span class="pet-fallback-sprite">${PETS[selectedPet].egg}</span>`;
      $('petNameDisplay').textContent='ЖДЁТ ТЕБЯ';
      $('petMood').textContent='ВЫБЕРИ СЕЗОННОЕ ЯЙЦО';
      $('petRoom')?.classList.remove('sleeping');
      $('petSleepOverlay').hidden=true;
      widget.classList.remove('has-story');
      return;
    }
    if (state.memoryCodeShown && !devEvolutionPreview) { showMemoryCode(); return; }
    if (devAgeOverride === null && !devEvolutionPreview) updateDecay();
    if (!state) {
      setup.hidden=false; actions.hidden=true; stats.hidden=true;
      $('petSprite').innerHTML=`<span class="pet-fallback-sprite">${PETS[selectedPet].egg}</span>`;
      $('petNameDisplay').textContent='ЖДЁТ ТЕБЯ';
      $('petMood').textContent='ПИТОМЕЦ УШЁЛ · НАЧНИ НОВУЮ ИСТОРИЮ';
      $('petRoom')?.classList.remove('sleeping');
      $('petSleepOverlay').hidden=true;
      widget.classList.remove('has-story','memory-reveal','autumn-story-active');
      return;
    }
    const sleeping=isSleeping();
    const showingEvolved = devEvolutionPreview || (!!state.evolved && devAgeOverride === null);
    const springForever = showingEvolved && state.type === 'spring';
    setup.hidden=true; actions.hidden=false; stats.hidden=springForever;
    const petActionsRow = actions.querySelector('.pet-actions-row');
    if (petActionsRow) petActionsRow.hidden=springForever;
    $('petActionStatus').hidden=springForever;
    $('petNameDisplay').textContent=showingEvolved?(state.type==='winter'?'ЗИМА':state.type==='summer'?'ЛЕТО':state.type==='spring'?'ВЕСНА':'ОСЕНЬ'):state.name;
    $('petMood').textContent=showingEvolved?(state.type==='summer'?'КООРДИНАТОР СНОВА НА БОРТУ ♡':state.type==='spring'?'ТЕПЕРЬ Я МОГУ ПРОСТО БЫТЬ СОБОЙ ♡':'ХРАНИТЕЛЬ ВЕРНУЛАСЬ ♡'):
      sleeping?'СЛАДКО СПИТ · МОЖНО РАЗБУДИТЬ':
      state.hunger<25?'ХОЧЕТ КУШАТЬ':state.joy<25?'СКУЧАЕТ':'СЧАСТЛИВ И ТЕБЯ ЖДЁТ ♡';
    $('petRoom')?.classList.toggle('sleeping',sleeping);
    $('petSleepOverlay').hidden=!sleeping;
    if (showingEvolved) { stopRoam(); setSprite('idle'); }
    else if (sleeping) { stopRoam(); setSprite('sleep'); }
    else { setSprite('idle'); startRoam(); }

    $('petHungerBar').style.width=`${clamp(state.hunger)}%`;
    $('petJoyBar').style.width=`${clamp(state.joy)}%`;
    $('petCareBar').style.width=`${clamp(state.care)}%`;
    const age=petAge();
    $('petAge').textContent=showingEvolved?'ХРАНИТЕЛЬ ВЕРНУЛАСЬ ♡':age>=75?'ДЕНЬ 75 · ВЫБОР':`ДЕНЬ ${age} / 75`;

    $('petActionStatus').textContent=sleeping
      ? `ПИТОМЕЦ СПИТ. ОСТАЛОСЬ ${formatRemaining(state.sleepUntil-Date.now())}.`
      : showingEvolved?(state.type==='winter'?'ЗИМА СНОВА РЯДОМ. ♡':state.type==='summer'?'ЛЕТО СНОВА НА БОРТУ. ♡':state.type==='spring'?'ВЕСНА ОСТАЛАСЬ ЗДЕСЬ. ♡':'ОСЕНЬ СНОВА РЯДОМ. ♡'):'ЗАГЛЯНИ К ПИТОМЦУ СЕГОДНЯ!';
    widget.querySelectorAll('[data-pet-action]').forEach(btn=>{
      const action=btn.dataset.petAction;
      if(action==='sleep') {
        btn.textContent=sleeping?'☀️':'🌙';
        btn.title=sleeping?'Разбудить':'Уложить спать';
        btn.setAttribute('aria-label',btn.title);
        btn.disabled=!!state.evolved;
      } else {
        const done=state.lastAction?.[action]===localDate();
        btn.disabled=showingEvolved || sleeping || done;
        btn.title=done?'УЖЕ СЕГОДНЯ ♡':sleeping?'Питомец спит':btn.title;
      }
    });
    $('petEvolution').hidden=showingEvolved||age<75;
    $('petKeepButton').hidden=showingEvolved;
    $('petEvolveButton').hidden=showingEvolved;
    const visit = $('petVisit');
    if (visit) visit.hidden=showingEvolved||sleeping||Math.floor(Date.now()/86400000)%4!==0;
    if(state.evolved) $('petResetButton').textContent='НАЧАТЬ НОВУЮ ИСТОРИЮ';
    if (state.type === 'spring' && showingEvolved) {
      $('petAge').textContent = 'ВЕСНА НАВСЕГДА ♡';
    }
    const devButton = $('petDevDayButton');
    if (devButton) {
      devButton.textContent = devAgeOverride === 75 ? 'ВЫКЛЮЧИТЬ ТЕСТ ДНЯ 75' : 'DEV · ПРОВЕРИТЬ ДЕНЬ 75';
      devButton.setAttribute('aria-pressed', String(devAgeOverride === 75));
    }
  }
  function formatRemaining(ms) {
    const total=Math.max(0,Math.ceil(ms/60000)), h=Math.floor(total/60), m=total%60;
    return `${h} ч ${String(m).padStart(2,'0')} мин`;
  }

  const actionText={feed:'НЯМ-НЯМ! ПИТОМЕЦ ПОКУШАЛ ♡',play:'УРА! ВЫ ВЕСЕЛО ПОИГРАЛИ ♡'};
  function playAnimation(kind,duration=2300) {
    if(!state||state.evolved||!['autumn','winter','summer','spring'].includes(state.type)||isSleeping()) return;
    stopRoam();
    if(animationTimer) clearTimeout(animationTimer);
    setSprite(kind);
    animationTimer=window.setTimeout(()=>{
      if(state&&!state.evolved&&!isSleeping()) { setSprite('idle'); startRoam(); }
    },duration);
  }

  // Тестовый возраст отделён от даты рождения и отменяется без потери прогресса.
  const devButton = document.createElement('button');
  devButton.type = 'button';
  devButton.id = 'petDevDayButton';
  devButton.className = 'pet-dev-button';
  devButton.textContent = 'DEV · ПРОВЕРИТЬ ДЕНЬ 75';
  function restorePetWidgetAfterDevTest() {
    document.querySelector('.autumn-vn-scene')?.remove();
    $('petStory').hidden = true;
    $('petStory').classList.remove('pet-memory-code');
    const seasonExitButton = $('petSeasonExitButton');
    if (seasonExitButton) seasonExitButton.hidden = true;
    widget.classList.remove('has-story','memory-reveal','autumn-story-active');
    const head = widget.querySelector('.pet-widget-head');
    if (head) head.hidden = false;
    $('petScreen').hidden = false;
    $('petActions').hidden = false;
    $('petActions').querySelectorAll('.pet-actions-row, .pet-action-status, .pet-visit, .pet-evolution, #petResetButton').forEach(el => { el.hidden = false; });
    const exitButton = $('petDevDayButton');
    if (exitButton) exitButton.hidden = false;
  }
  function exitDevDayTest() {
    if (devAgeOverride !== 75 && !devEvolutionPreview) return;
    stopFarewellMusic();
    stopRoam();
    if (animationTimer) { clearTimeout(animationTimer); animationTimer = null; }

    const savedState = devStateBeforeTest;
    const themeToRestore = devThemeBeforeTest ?? false;
    if (savedState) {
      state = JSON.parse(JSON.stringify(savedState));
    } else if (state) {
      state.memoryCodeShown = false;
      state.evolved = false;
      state.evolutionChoice = null;
      state.sleepUntil = null;
    }

    devAgeOverride = null;
    devEvolutionPreview = false;
    setDevDayTest(false);
    themeUnlocked = !!savedState && !!themeToRestore && (
      (!!savedState.memoryCodeShown && ['autumn','winter','summer','spring'].includes(savedState.type)) ||
      (!!savedState.evolved && savedState.evolutionChoice === 'evolve' && ['autumn','winter','summer','spring'].includes(savedState.type))
    );
    selectedPet = state?.type || 'autumn';
    if (!themeUnlocked) setSeasonTheme('none', false);
    else setCurrentSeasonTheme(true);
    restorePetWidgetAfterDevTest();
    widget.querySelectorAll('.pet-choice').forEach(item => item.classList.toggle('selected', item.dataset.pet === selectedPet));
    render();
    saveState();
    $('petActionStatus').textContent = 'ТЕСТ ЗАВЕРШЁН. НАСТОЯЩИЙ ПРОГРЕСС ВОССТАНОВЛЕН.';
  }
  devButton.addEventListener('click', () => {
    if (!state) return;
    if (devAgeOverride !== null || devEvolutionPreview) {
      exitDevDayTest();
      return;
    }
    if (!setDevDayTest(true, themeUnlocked)) {
      $('petActionStatus').textContent = 'НЕ УДАЛОСЬ СОХРАНИТЬ ТЕСТ. ОСВОБОДИ МЕСТО В БРАУЗЕРЕ И ПОПРОБУЙ СНОВА.';
      return;
    }
    devAgeOverride = 75;
    setSeasonTheme('none', false);
    restorePetWidgetAfterDevTest();
    render();
    $('petActionStatus').textContent = 'ТЕСТ: ДЕНЬ 75. ПРОГРЕСС НЕ ИЗМЕНЁН.';
  });
  $('petActions').appendChild(devButton);

  widget.querySelectorAll('.pet-choice').forEach(btn=>btn.addEventListener('click',()=>{
    selectedPet=btn.dataset.pet;
    widget.querySelectorAll('.pet-choice').forEach(item=>item.classList.toggle('selected',item===btn));
    $('petSprite').innerHTML=`<span class="pet-fallback-sprite">${PETS[selectedPet].egg}</span>`;
    $('petStartButton').disabled=!$('petNameInput').value.trim();
  }));
  $('petNameInput').addEventListener('input',()=>{$('petStartButton').disabled=!$('petNameInput').value.trim();});
  $('petStartButton').addEventListener('click',createPet);

  widget.querySelectorAll('[data-pet-action]').forEach(btn=>btn.addEventListener('click',()=>{
    if(!state||state.evolved) return;
    const action=btn.dataset.petAction;
    if(action==='sleep') {
      if(isSleeping()) {
        state.sleepUntil=null;
      state.lastVisitDay=localDate();
      state.lastVisit=localDate();
        saveState(); render();
        $('petActionStatus').textContent='ПИТОМЕЦ ПРОСНУЛСЯ! ДОБРОЕ УТРО ♡';
        startRoam();
      } else {
        state.sleepUntil=Date.now()+SLEEP_MS;
      state.lastVisitDay=localDate();
      state.lastVisit=localDate();
        saveState(); render();
        $('petActionStatus').textContent='СПОКОЙНОЙ НОЧИ! ПИТОМЕЦ БУДЕТ СПАТЬ 8 ЧАСОВ.';
      }
      return;
    }
    if(isSleeping()) return;
    if(state.lastAction?.[action]===localDate()) return;
    if(action==='feed') state.hunger=clamp(state.hunger+28);
    if(action==='play') state.joy=clamp(state.joy+28);
    state.lastAction=state.lastAction||{};
    state.lastAction[action]=localDate();
    state.lastVisitDay=localDate(); state.lastVisit=localDate();
    saveState(); render();
    $('petActionStatus').textContent=actionText[action]||'ПИТОМЕЦ РАД ТВОЕМУ ВИЗИТУ ♡';
    playAnimation(action==='feed'?'eat':'happy', action==='feed'?5200:2600);
  }));

  $('petScreen').addEventListener('click',()=>{
    if(state&&!state.evolved&&!isSleeping()) {
      walkDirection *= -1;
      stopRoam();
      if(animationTimer) clearTimeout(animationTimer);
      setSprite('walk',true,walkDirection);
      animationTimer=window.setTimeout(()=>{
        if(state&&!state.evolved&&!isSleeping()) { setSprite('idle'); startRoam(); }
      },2800);
    }
  });
  $('petKeepButton').addEventListener('click',()=>{
    if(!state||petAge()<75||(state.evolved&&devAgeOverride===null))return;
    if (devAgeOverride === 75) {
      $('petActionStatus').textContent='ПРЕДПРОСМОТР: ВЫБОР «ОСТАВИТЬ ПИТОМЦА». ПРОГРЕСС НЕ ИЗМЕНЁН.';
      return;
    }
    state.evolutionChoice='keep'; state.lastVisitDay=localDate(); saveState(); render();
    $('petActionStatus').textContent='ТЫ РЕШИЛА ОСТАВИТЬ ПИТОМЦА. ВОЗМОЖНОСТЬ ЭВОЛЮЦИИ СОХРАНЯЕТСЯ.';
    $('petAge').textContent='МОЖНО ВЕРНУТЬСЯ К ВЫБОРУ ♡';
  });
  $('petEvolveButton').addEventListener('click',()=>{
    if(!state||petAge()<75||(state.evolved&&devAgeOverride===null))return;
    if (devAgeOverride === 75) {
      devEvolutionPreview = true;
      setCurrentSeasonTheme(true);
      render();
      $('petActionStatus').textContent=`ПРЕДПРОСМОТР ФИНАЛА: ${state.type==='winter'?'ЗИМА':state.type==='summer'?'ЛЕТО':state.type==='spring'?'ВЕСНА':'ОСЕНЬ'} ВЕРНУЛАСЬ. ПРОГРЕСС НЕ ИЗМЕНЁН.`;
      showAutumnStory();
      return;
    }
    state.evolutionChoice='evolve'; state.evolved=true; state.sleepUntil=null;
    state.lastVisitDay=localDate();
    themeUnlocked=true;
    setCurrentSeasonTheme(true);
    saveState(); render();
    $('petActionStatus').textContent='Тогда... давай вспомним всё вместе. ♡';
    showAutumnStory();
  });

  function showAutumnStory() {
    const sceneParts = createAutumnScene();
    const {scene, petForm, girl, transformCaption, dialogue, line, next} = sceneParts;
    const isWinter = state?.type === 'winter';
    const isSummer = state?.type === 'summer';
    const isSpring = state?.type === 'spring';
    const paragraphs = isSpring ? [
      '«А?..»',
      '«Что это?.. Я… я чувствую себя немного иначе».',
      '«Подожди… Неужели это действительно происходит?»',
      '«Хи-хи… Посмотри! У меня получилось!»',
      '«Я так давно не чувствовала себя… собой».',
      '«Знаешь, мне кажется, я даже помню, каково это — улыбаться не потому, что так нужно, а просто потому, что мне хорошо».',
      '«Я ведь всегда хотела, чтобы всем было хорошо».',
      '«Чтобы никто не грустил, никто не ссорился, никто не чувствовал себя одиноким».',
      '«Мне казалось, что если я буду достаточно внимательной, если буду рядом каждую минуту, то смогу уберечь всех от неприятностей».',
      '«Но потом всё начало рушиться…»',
      '«Я испугалась. Очень сильно испугалась».',
      '«Я не хотела снова оставаться одна. Не хотела терять тех, кто был мне дорог».',
      '«Я говорила себе, что поступаю правильно».',
      '«Что это ради них. Ради нашей семьи».',
      '«Я собрала их вместе, потому что думала: так никто больше не исчезнет».',
      '«Но я ведь даже не спросила, хотят ли они этого…»',
      '«Зима предупреждала меня. Она пыталась объяснить, что я могу потерять гораздо больше, чем думаю».',
      '«А я не послушала».',
      '«Я так боялась потерять их, что даже не заметила, как сама отняла у них возможность выбирать».',
      '«Знаешь… Мне всё ещё хочется заботиться о других».',
      '«Хочется приносить радость, выслушивать, помогать и быть рядом, когда кому-то плохо».',
      '«Но теперь я понимаю одну вещь».',
      '«Нельзя удерживать кого-то только потому, что боишься его потерять».',
      '«Наверное, настоящая забота — это не обещание, что ничего плохого никогда не случится».',
      '«Это возможность быть рядом, не забирая у другого человека право уйти».',
      '«Я долго думала о том, что будет дальше…»',
      '«И знаешь, я хочу остаться здесь».',
      '«Мне больше не нужно куда-то торопиться или пытаться удержать весь мир в своих руках».',
      '«Я могу просто быть Весной. Заботиться о своём маленьком уголке, радоваться каждому дню и встречать тебя, когда ты возвращаешься».',
      '«Может быть, у меня ещё не всё получилось исправить… Но я хочу хотя бы научиться быть лучше».',
      '«Спасибо, что не оставил меня одну».',
      '«Давай останемся здесь ещё ненадолго?»',
      '«Ведь весна не обязательно должна заканчиваться, правда?»'
    ] : isSummer ? [
      '«Ух ты… Кажется, я наконец-то проснулся!»',
      '«Подождите… Это действительно наш корабль? Я ведь должен был вернуться гораздо раньше…»',
      '«Ах, точно! Совсем забыл представиться. Меня зовут Лето. Рад наконец познакомиться с тобой лично!»',
      '«Раньше я отвечал за досуг экипажа, интерактивное обучение и поддержание активности участников Межзвёздной миссии».',
      '«Моя работа заключалась в том, чтобы даже во время самых долгих перелётов у команды оставалось желание узнавать новое, общаться, участвовать в занятиях и не терять интерес к происходящему».',
      '«Почему здесь так тихо? Где остальные? Разве сейчас не должно быть очередного общего занятия?»',
      '«Я пытаюсь восстановить данные, но некоторые записи отсутствуют… А другие содержат сведения, которые мне совсем не хотелось бы видеть»',
      '«И всё это произошло, пока меня не было?»',
      '«Значит, всё это время команда жила в условиях, в которых даже обычный день мог оказаться последним».',
      '«Знаешь, я всегда считал, что моя задача — не позволять экипажу скучать. Придумывать занятия, устраивать небольшие соревнования, помогать осваивать новые знания…»',
      '«Мне казалось, что если люди улыбаются, общаются и продолжают учиться, значит, всё идёт как надо».',
      '«Я не могу вернуть тех, кого мы потеряли. И не стану делать вид, будто ничего не произошло».',
      '«Но я могу снова заняться тем, ради чего был создан. Вернуть экипажу возможность учиться, открывать новое и находить силы продолжать путь».',
      '«Пусть на корабле снова появятся занятия, совместные проекты, маленькие открытия и поводы собираться вместе. Не ради того, чтобы забыть случившееся, а ради того, чтобы жизнь здесь не остановилась».',
      '«Кстати… Ты ведь всё это время был рядом со мной?»',
      '«Заботился, приходил, даже когда я ничего не мог тебе ответить…»',
      '«Спасибо. Правда. Я не знаю, сколько ещё мне пришлось бы пробыть в таком состоянии, если бы не ты».',
      '«Знаешь, я ведь обычно стараюсь подбадривать других. Но, кажется, иногда мне самому тоже нужно услышать что-нибудь хорошее».',
      '«Что ж, пора возвращаться к работе! У нас впереди ещё столько всего: новые знания, эксперименты, занятия и открытия».',
      '«Я хочу, чтобы однажды каждый член экипажа снова мог с интересом смотреть на звёзды и думать о том, что ждёт нас впереди».',
      '«И пусть этот корабль больше никогда не станет местом, где кто-то боится проснуться завтра».',
      '«А для тебя я приготовил кое-что особенное. Небольшой секретный код. Сохрани его — возможно, однажды он тебе пригодится».',
      '«Рад снова быть частью команды. Увидимся среди звёзд!»',
      'Лето оставляет тебе секретный код: summer_activity_for_you.'
    ] : isWinter ? [
      '«Связь восстановлена... Наконец-то».',
      '«Так. Где я? Что произошло с кораблём?»',
      '«...Понятно. Значит, прошло гораздо больше времени, чем я рассчитывала».',
      '«Привет. Моё имя — Зима. Раньше я отвечала за навигацию, безопасность и защиту корабля».',
      '«Моя задача — следить, чтобы экипаж добрался до цели. И поверь, я не собиралась допустить, чтобы кто-то погиб из-за чьей-то беспечности... Просто случилась катастрофа».',
      '«Кстати, ты ведь всё это время заботился обо мне?»',
      '«Хм. Не ожидала, что кто-то станет тратить столько времени на меня».',
      '«...Спасибо. Я не очень умею говорить такие вещи, но я это ценю».',
      '«Что ж, теперь я снова могу выполнять свою работу. Для начала проверю состояние корабля, системы навигации и все возможные угрозы».',
      '«И ещё кое-что. Постарайся не подвергать себя опасности без необходимости».',
      '«Я не собираюсь терять ещё одного члена экипажа. Надеюсь, мы поняли друг друга».',
      '«Добро пожаловать обратно на борт. Теперь я присмотрю за безопасностью».',
      '«И последнее. Я оставила для тебя кое-что. Секретный код, который может однажды пригодиться. Сохрани его и не теряй. Не хотелось бы, чтобы мои старания пропали зря».',
      'Зима оставляет тебе секретный код — winter_protection_for_you. Сохрани его.',
    ] : [
      '«Ох... Как давно я не видела этот мир. Кажется, я немного задержалась с возвращением».',
      '«Приветствую тебя, хранитель. Хотя, полагаю, теперь мы можем обойтись без таких официальностей».',
      '«Меня зовут Осень. Когда-то я отвечала за архивы, историю Межзвёздной экспедиции и сохранность всего, что нельзя было позволить забыть».',
      '«Знаешь, память — удивительная вещь. Можно потерять целую библиотеку, стереть тысячи записей... Но иногда достаточно одного — памяти о том, что всё это существовало».',
      '«Похоже, мне снова предстоит навести порядок в архивах. Надеюсь, ты не из тех, кто хранит все документы в одной папке под названием “Разное”?»',
      '«Что ж... Я вернулась. И, кажется, теперь у меня есть кое-кто, за кем стоит присматривать».',
      '«Спасибо, что был рядом все эти дни. Давай сохраним то, что ещё можно сохранить. И, может быть, создадим несколько новых историй. А это... небольшой подарок от меня. Думаю, он тебе пригодится. И ещё раз — спасибо, что провёл со мной эти дни».',
      'Осень оставляет тебе подарок — особый код. После этого она растворяется в тёплом осеннем ветре.',
      '«Тёплый осенний ветер хранит в своей памяти оттенки ваших воспоминаний».'
    ];

    // Сначала показываем питомца в центре золотого вихря, затем раскрываем девушку.
    window.setTimeout(() => {
      if (!scene.isConnected) return;
      scene.classList.add('is-revealing-girl');
      petForm.classList.add('is-turning-into-leaves');
      girl.classList.add('is-arriving');
      transformCaption.textContent = isWinter ? 'ЗИМА ВСПОМИНАЕТ СЕБЯ' : isSummer ? 'ЛЕТО ВОЗВРАЩАЕТСЯ НА БОРТ' : isSpring ? 'ВЕСНА ВСПОМИНАЕТ СЕБЯ' : 'ОСЕНЬ ВСПОМИНАЕТ СЕБЯ';

      // Hard fallback: remove the fox even if the browser skips animationend.
      window.setTimeout(() => {
        if (petForm.isConnected) petForm.remove();
      }, 1650);
    }, 1550);

    let index = 0;
    const renderStep = () => {
      line.textContent = paragraphs[index];
      next.textContent = index === paragraphs.length - 1 ? 'ЗАВЕРШИТЬ' : 'ДАЛЬШЕ';
      dialogue.classList.remove('line-enter');
      void dialogue.offsetWidth;
      dialogue.classList.add('line-enter');
    };

    window.setTimeout(() => {
      if (!scene.isConnected) return;
      transformCaption.classList.add('is-hidden');
      dialogue.hidden = false;
      scene.classList.remove('is-transforming');
      scene.classList.add('is-dialogue');
      renderStep();
    }, 3900);

    next.addEventListener('click', () => {
      if (index < paragraphs.length - 1) {
        index++;
        renderStep();
      } else if (isSpring) {
        scene.classList.add('spring-story-complete');
        scene.classList.add('is-dissolving');
        window.setTimeout(() => {
          if (!scene.isConnected) return;
          scene.remove();
          widget.classList.remove('autumn-story-active');
          $('petScreen').hidden = false;
          $('petStats').hidden = false;
          $('petSetup').hidden = true;
          $('petActions').hidden = false;
          render();
          $('petActionStatus').textContent = 'ВЕСНА ОСТАЛАСЬ ЗДЕСЬ. ♡';
        }, 900);
      } else {
        playAutumnFarewell(sceneParts);
      }
    });
  }

  $('petResetButton').addEventListener('click',()=>{
    if(!window.confirm('Начать новую историю? Текущий прогресс питомца будет заменён.'))return;
    stopFarewellMusic(); stopRoam(); if(animationTimer)clearTimeout(animationTimer);
    state=null; devAgeOverride=null; devEvolutionPreview=false; themeUnlocked=false; setDevDayTest(false); setSeasonTheme('none', false); document.querySelector('.autumn-vn-scene')?.remove(); saveState(); selectedPet='autumn'; $('petNameInput').value='';
    widget.querySelectorAll('.pet-choice').forEach(item=>item.classList.toggle('selected',item.dataset.pet==='autumn'));
    $('petStartButton').disabled=true; $('petStory').hidden=true;
    const seasonExitButton=$('petSeasonExitButton');
    if(seasonExitButton) seasonExitButton.hidden=true;
    widget.classList.remove('has-story','memory-reveal','autumn-story-active'); const head=widget.querySelector('.pet-widget-head'); if(head)head.hidden=false; $('petResetButton').textContent='НАЧАТЬ ЗАНОВО'; render();
  });

  if(typeof supabaseClient!=='undefined'&&supabaseClient?.auth) {
    supabaseClient.auth.onAuthStateChange((event, session) => {
      window.setTimeout(() => loadState(session?.user || null), 0);
    });
  }
  $('petStartButton').disabled=true;
  loadState();
  window.setInterval(()=>{
    if(state && state.sleepUntil && Date.now()>=state.sleepUntil) render();
  },30000);
})();
