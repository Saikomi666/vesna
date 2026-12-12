/* НОВЫЙ ГОРИЗОНТ — сезонный тамагочи: комната, прогулка, кормление и сон */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const widget = $('petWidget');
  if (!widget) return;

  const ASSET = 'pet-assets/';
  const PETS = {
    autumn: {label:'ОСЕНЬ', egg:'🍂', idle:'fox-idle.gif', eat:'fox-eat.gif', happy:'fox-happy.gif', walk:'fox-walk.gif', walkLeft:'fox-walk-left.gif', sleep:'fox-sleep.gif'},
    spring: {label:'ВЕСНА', egg:'🌸', emoji:'🦋'},
    summer: {label:'ЛЕТО', egg:'☀️', emoji:'🐦'},
    winter: {label:'ЗИМА', egg:'❄️', emoji:'🐻‍❄️'}
  };
  const SLEEP_MS = 8 * 60 * 60 * 1000;
  let selectedPet = 'autumn';
  let state = null;
  let storageKey = 'nh_tamagotchi_guest_v3';
  let animationTimer = null;
  let roamTimer = null;
  let walkDirection = 1;
  // Временный режим разработчика: не меняет дату создания и сохранённый прогресс.
  let devAgeOverride = null;
  let devCountTimer = null;
  let devEvolutionPreview = false;
  let farewellAudio = null;
  let farewellFadeTimer = null;
  const AUTUMN_THEME_KEY = 'nh_autumn_world_v1';

  function setAutumnTheme(enabled, persist = false) {
    const active = !!enabled;
    document.documentElement.classList.toggle('autumn-world', active);
    document.body.classList.toggle('autumn-world', active);
    if (persist) {
      try {
        if (active) localStorage.setItem(AUTUMN_THEME_KEY, '1');
        else localStorage.removeItem(AUTUMN_THEME_KEY);
      } catch (_) {}
    }
  }

  // Restore the completed season before the page finishes rendering.
  try {
    if (localStorage.getItem(AUTUMN_THEME_KEY) === '1') {
      document.documentElement.classList.add('autumn-world');
      document.body.classList.add('autumn-world');
    }
  } catch (_) {}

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

  function getUserKey() {
    const id=(typeof currentUser!=='undefined' && currentUser?.id) ? currentUser.id : 'guest';
    return `nh_tamagotchi_${id}_v3`;
  }
  function saveState() {
    try { localStorage.setItem(storageKey,JSON.stringify(state)); }
    catch(e) { console.warn('Не удалось сохранить питомца:',e); }
  }
  function loadState() {
    storageKey=getUserKey();
    try {
      state=JSON.parse(localStorage.getItem(storageKey)||'null');
      if (!state) {
        const oldKey=storageKey.replace('_v3','_v2');
        state=JSON.parse(localStorage.getItem(oldKey)||'null');
        if (!state) state=JSON.parse(localStorage.getItem(oldKey.replace('_v2','_v1'))||'null');
        if (state) saveState();
      }
      if (state && !PETS[state.type]) state.type='autumn';
      if (state && state.sleeping && !state.sleepUntil) {
        state.sleepUntil=Date.now()+SLEEP_MS;
        delete state.sleeping;
        saveState();
      }
    } catch(_) { state=null; }
    render();
  }

  function stopRoam() {
    if (roamTimer) clearInterval(roamTimer);
    roamTimer=null;
    $('petSprite')?.classList.remove('roaming','walk-left','walk-right');
  }
  function startRoam() {
    stopRoam();
    if (!state || state.evolved || isSleeping() || state.type!=='autumn') return;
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
    holder.classList.toggle('is-guardian',!!state.evolved || devEvolutionPreview);
    holder.classList.toggle('roaming',!!roaming);
    holder.classList.toggle('walk-left', kind==='walk' && direction < 0);
    holder.classList.toggle('walk-right', kind==='walk' && direction >= 0);
    let spriteFile = kind === 'walk' && direction < 0 ? (pet.walkLeft || pet.walk) : (pet[kind] || pet.idle);
    let src=(state.evolved || devEvolutionPreview) ? ASSET+'autumn-human.gif' :
      state.type==='autumn' ? ASSET+spriteFile : '';
    if (!src) {
      holder.innerHTML=`<span class="pet-fallback-sprite">${pet.emoji||pet.egg}</span>`;
      return;
    }
    holder.innerHTML='';
    const img=document.createElement('img');
    img.src=src; img.alt=''; img.draggable=false;
    img.onerror=()=>{holder.textContent=state?.evolved?'🍂':(pet.emoji||pet.egg);};
    holder.appendChild(img);
  }

  function createPet() {
    const name=$('petNameInput').value.trim().replace(/[<>]/g,'').slice(0,12);
    if (!name) return;
    const now=new Date().toISOString();
    devAgeOverride=null;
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
    actions.querySelectorAll('.pet-actions-row, .pet-action-status, .pet-visit, .pet-evolution, #petResetButton, #petDevDayButton').forEach(el => { el.hidden = true; });
    $('petStory').hidden = false;
    $('petStory').classList.add('pet-memory-code');
    $('petStory').textContent = 'Autumn_memory_for_you';
    widget.classList.add('memory-reveal');
    widget.classList.remove('has-story');
    const head = widget.querySelector('.pet-widget-head');
    if (head) head.hidden = true;
    widget.classList.remove('autumn-story-active');
    setAutumnTheme(true, !devEvolutionPreview);
    if (state && !devEvolutionPreview) {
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
    scene.className = 'autumn-vn-scene is-transforming';
    scene.setAttribute('role', 'dialog');
    scene.setAttribute('aria-modal', 'true');
    scene.setAttribute('aria-label', 'Возвращение Осени');

    const glow = document.createElement('div'); glow.className = 'autumn-vn-glow';
    const leaves = document.createElement('div'); leaves.className = 'autumn-vn-leaves';
    makeAutumnLeaves(leaves, 42);

    const petForm = document.createElement('img');
    petForm.className = 'autumn-vn-pet-form';
    petForm.alt = '';
    // Берём именно исходный образ питомца: к этому моменту обычный спрайт уже мог смениться на девушку.
    petForm.src = `${ASSET}fox-idle.gif`;
    const girl = document.createElement('img');
    girl.className = 'autumn-vn-girl';
    girl.src = `${ASSET}autumn-human.gif`;
    girl.alt = 'Осень';
    girl.draggable = false;

    const transformCaption = document.createElement('div');
    transformCaption.className = 'autumn-vn-transform-caption';
    transformCaption.textContent = 'ВОСПОМИНАНИЯ ПРОБУЖДАЮТСЯ…';

    const dialogue = document.createElement('section');
    dialogue.className = 'autumn-vn-dialogue';
    dialogue.hidden = true;
    const name = document.createElement('div'); name.className = 'autumn-vn-name'; name.textContent = 'ОСЕНЬ';
    const line = document.createElement('div'); line.className = 'autumn-vn-line'; line.setAttribute('aria-live', 'polite');
    const next = document.createElement('button'); next.className = 'autumn-vn-next'; next.type = 'button'; next.textContent = 'ДАЛЬШЕ';
    dialogue.append(name, line, next);

    scene.append(glow, leaves, petForm, girl, transformCaption, dialogue);
    document.body.appendChild(scene);
    return {scene, leaves, petForm, girl, transformCaption, dialogue, line, next};
  }

  function createAutumnDissolve(scene, girl) {
    scene.querySelector('.autumn-dissolve-particles')?.remove();
    const layer = document.createElement('div');
    layer.className = 'autumn-dissolve-particles';
    layer.setAttribute('aria-hidden', 'true');

    const rect = girl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.48;
    const colors = ['#b96b35', '#d18a4d', '#e2ad69', '#8e5938', '#c58a56'];
    for (let i = 0; i < 76; i++) {
      const piece = document.createElement('i');
      const isLeaf = i < 48;
      piece.className = `autumn-dissolve-piece ${isLeaf ? 'is-leaf' : 'is-dust'}`;
      const angle = (i * 137.5) * Math.PI / 180;
      const radius = isLeaf ? 8 + (i % 6) * 5 : 12 + (i % 5) * 7;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius * 1.35;
      const driftX = Math.cos(angle) * (75 + (i % 8) * 19);
      const driftY = Math.sin(angle) * (90 + (i % 7) * 24) - (isLeaf ? 55 : 20);
      piece.style.left = `${x}px`;
      piece.style.top = `${y}px`;
      piece.style.setProperty('--dx', `${driftX}px`);
      piece.style.setProperty('--dy', `${driftY}px`);
      piece.style.setProperty('--turn', `${(i % 2 ? 1 : -1) * (100 + (i % 9) * 53)}deg`);
      piece.style.setProperty('--delay', `${(i % 19) * 0.075}s`);
      piece.style.setProperty('--duration', `${3.8 + (i % 6) * 0.38}s`);
      piece.style.setProperty('--piece-color', colors[i % colors.length]);
      piece.style.setProperty('--piece-size', `${isLeaf ? 8 + (i % 4) * 2 : 2 + (i % 3)}px`);
      layer.appendChild(piece);
    }

    const style = document.createElement('style');
    style.id = 'autumn-dissolve-runtime-style';
    style.textContent = `
      .autumn-vn-scene.is-farewell{background:radial-gradient(ellipse at 50% 56%,rgba(119,75,43,.32),transparent 48%),linear-gradient(180deg,#171311 0%,#211813 58%,#120f0d 100%)!important;}
      .autumn-vn-scene.is-farewell .autumn-vn-glow{opacity:.42!important;filter:blur(28px)!important;background:radial-gradient(ellipse,rgba(190,123,65,.2),transparent 70%)!important;animation:none!important;}
      .autumn-vn-scene.is-farewell .autumn-vn-leaves{display:none!important;}
      .autumn-vn-scene.is-farewell .autumn-vn-girl.is-departing{animation:autumn-girl-soft-dissolve 7.5s cubic-bezier(.35,.05,.65,1) 7.2s forwards!important;}
      .autumn-dissolve-particles{position:fixed;inset:0;z-index:9;pointer-events:none;overflow:hidden;}
      .autumn-dissolve-piece{position:absolute;display:block;opacity:0;will-change:transform,opacity;animation:autumn-piece-release var(--duration) cubic-bezier(.18,.62,.34,1) var(--delay) forwards;}
      .autumn-dissolve-piece.is-leaf{width:var(--piece-size);height:calc(var(--piece-size) * 1.42);background:var(--piece-color);clip-path:polygon(50% 0,68% 17%,100% 34%,82% 55%,70% 82%,48% 100%,34% 76%,8% 59%,0 35%,31% 22%);filter:drop-shadow(0 1px 2px rgba(0,0,0,.25));}
      .autumn-dissolve-piece.is-dust{width:var(--piece-size);height:var(--piece-size);background:var(--piece-color);border-radius:1px;box-shadow:0 0 5px rgba(214,157,92,.35);}
      .autumn-vn-scene.is-farewell .autumn-vn-transform-caption{color:#ead0a8!important;text-shadow:0 2px 8px #000!important;letter-spacing:.08em;}
      @keyframes autumn-piece-release{0%{opacity:0;transform:translate3d(0,0,0) rotate(0) scale(.35)}14%{opacity:1}72%{opacity:.9}100%{opacity:0;transform:translate3d(var(--dx),var(--dy),0) rotate(var(--turn)) scale(.18)}}
      @keyframes autumn-girl-soft-dissolve{0%{opacity:1;filter:none;transform:translateX(-50%) translateY(0) scale(1)}18%{opacity:1;filter:brightness(1.12) sepia(.12);transform:translateX(-50%) translateY(-5px) scale(1)}58%{opacity:.48;filter:brightness(1.28) sepia(.25) blur(2px);transform:translateX(-50%) translateY(-9px) scale(.985)}100%{opacity:0;filter:blur(10px) sepia(.4);transform:translateX(-50%) translateY(-15px) scale(.94)}}
      @media(prefers-reduced-motion:reduce){.autumn-vn-scene.is-farewell .autumn-vn-girl.is-departing{animation:autumn-girl-soft-dissolve 7.5s ease 7.2s forwards!important}.autumn-dissolve-piece{animation:autumn-piece-release var(--duration) ease var(--delay) forwards!important}}
    `;
    scene.append(layer, style);
    return layer;
  }

  function playAutumnFarewell(sceneParts) {
    const {scene, leaves, girl, dialogue, transformCaption} = sceneParts;
    if (scene.dataset.farewellStarted === '1') return;
    scene.dataset.farewellStarted = '1';

    dialogue.classList.add('is-fading');
    girl.classList.add('is-departing');
    transformCaption.textContent = 'ОСЕНЬ ТИХО СТАНОВИТСЯ ЧАСТЬЮ ВОСПОМИНАНИЙ…';
    transformCaption.classList.remove('is-hidden');
    scene.classList.add('is-farewell');
    createAutumnDissolve(scene, girl);

    stopFarewellMusic();
    farewellAudio = new Audio(`${ASSET}autumn-farewell-theme.wav`);
    farewellAudio.preload = 'auto';
    farewellAudio.volume = 0.82;
    const musicStart = farewellAudio.play();
    if (musicStart && typeof musicStart.catch === 'function') musicStart.catch(error => console.warn('Не удалось запустить музыку финала:', error));

    // 0–7s: тишина и лёгкое движение последних осенних листьев.
    window.setTimeout(() => {
      transformCaption.textContent = 'КАЖДЫЙ МОМЕНТ ОСТАЁТСЯ С НАМИ';
    }, 4200);

    // 7–16s: девушка спокойно распадается на листья и тёплые частицы.
    window.setTimeout(() => {
      transformCaption.textContent = 'СПАСИБО ЗА ЭТУ ОСЕНЬ';
    }, 9000);

    // 16–25s: частицы постепенно исчезают, остаётся спокойный тёмный фон.
    window.setTimeout(() => {
      transformCaption.classList.add('is-hidden');
      scene.classList.add('is-dissolving');
    }, 24500);

    // 25–30s: музыка затихает, затем открывается код воспоминания.
    window.setTimeout(() => {
      if (farewellAudio) {
        const startedAt = Date.now();
        const initialVolume = farewellAudio.volume;
        farewellFadeTimer = window.setInterval(() => {
          if (!farewellAudio) { clearInterval(farewellFadeTimer); farewellFadeTimer = null; return; }
          const progress = Math.min(1, (Date.now() - startedAt) / 1400);
          farewellAudio.volume = initialVolume * (1 - progress);
          if (progress >= 1) { clearInterval(farewellFadeTimer); farewellFadeTimer = null; stopFarewellMusic(); }
        }, 70);
      }
      window.setTimeout(() => { scene.remove(); showMemoryCode(); }, 1500);
    }, 28500);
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
    updateDecay();
    const sleeping=isSleeping();
    setup.hidden=true; actions.hidden=false; stats.hidden=false;
    const showingEvolved = !!state.evolved || devEvolutionPreview;
    $('petNameDisplay').textContent=showingEvolved?'ОСЕНЬ':state.name;
    $('petMood').textContent=showingEvolved?'ХРАНИТЕЛЬ ВЕРНУЛАСЬ ♡':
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
      : showingEvolved?'ОСЕНЬ СНОВА РЯДОМ. ♡':'ЗАГЛЯНИ К ПИТОМЦУ СЕГОДНЯ!';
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
    $('petVisit').hidden=showingEvolved||sleeping||Math.floor(Date.now()/86400000)%4!==0;
    if(state.evolved) $('petResetButton').textContent='НАЧАТЬ НОВУЮ ИСТОРИЮ';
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
    if(!state||state.evolved||state.type!=='autumn'||isSleeping()) return;
    stopRoam();
    if(animationTimer) clearTimeout(animationTimer);
    setSprite(kind);
    animationTimer=window.setTimeout(()=>{
      if(state&&!state.evolved&&!isSleeping()) { setSprite('idle'); startRoam(); }
    },duration);
  }

  // Кнопка разработчика нужна только для локальной проверки финального дня.
  // Она временно подменяет отображаемый возраст и не записывает его в localStorage.
  const devButton = document.createElement('button');
  devButton.type = 'button';
  devButton.id = 'petDevDayButton';
  devButton.className = 'pet-dev-button';
  devButton.textContent = 'DEV · ПРОВЕРИТЬ ДЕНЬ 75';
  devButton.addEventListener('click', () => {
    if (!state) return;
    if (devCountTimer) { clearInterval(devCountTimer); devCountTimer = null; }
    if (devAgeOverride !== null || devEvolutionPreview) {
      devAgeOverride = null;
      devEvolutionPreview = false;
      document.querySelector('.autumn-vn-scene')?.remove();
      setAutumnTheme(false, false);
      $('petStory').hidden = true;
      $('petStory').classList.remove('pet-memory-code');
      widget.classList.remove('has-story','memory-reveal','autumn-story-active');
      const head = widget.querySelector('.pet-widget-head'); if (head) head.hidden = false;
      $('petScreen').hidden = false;
      $('petActions').querySelectorAll('.pet-actions-row, .pet-action-status, .pet-visit, .pet-evolution, #petResetButton').forEach(el => { el.hidden = false; });
      render();
      $('petActionStatus').textContent = 'ТЕСТ ЗАВЕРШЁН. НАСТОЯЩИЙ ПРОГРЕСС ВОССТАНОВЛЕН.';
      return;
    }
    devAgeOverride = Math.min(75, Math.max(1, Math.floor(
      dayNumber(localDate()) - dayNumber(localDate(new Date(state.createdAt))) + 1
    )));
    render();
    $('petActionStatus').textContent = 'ТЕСТ: СЧЁТЧИК УСКОРЕННО СЧИТАЕТ ДО 75 ДНЯ…';
    devCountTimer = window.setInterval(() => {
      if (!state || devAgeOverride >= 75) {
        clearInterval(devCountTimer); devCountTimer = null;
        render();
        $('petActionStatus').textContent = 'ДЕНЬ 75! ПОЯВИЛСЯ ФИНАЛЬНЫЙ ЭТАП И ВЫБОР.';
        return;
      }
      devAgeOverride = Math.min(75, devAgeOverride + 1);
      render();
      if (devAgeOverride >= 75) {
        clearInterval(devCountTimer); devCountTimer = null;
        $('petActionStatus').textContent = 'ДЕНЬ 75! ПОЯВИЛСЯ ФИНАЛЬНЫЙ ЭТАП И ВЫБОР.';
      }
    }, 22);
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
        saveState(); render();
        $('petActionStatus').textContent='ПИТОМЕЦ ПРОСНУЛСЯ! ДОБРОЕ УТРО ♡';
        startRoam();
      } else {
        state.sleepUntil=Date.now()+SLEEP_MS;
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
    if(!state||petAge()<75||state.evolved)return;
    if (devAgeOverride === 75) {
      $('petActionStatus').textContent='ПРЕДПРОСМОТР: ВЫБОР «ОСТАВИТЬ ПИТОМЦА». ПРОГРЕСС НЕ ИЗМЕНЁН.';
      return;
    }
    state.evolutionChoice='keep'; state.lastVisitDay=localDate(); saveState(); render();
    $('petActionStatus').textContent='ТЫ РЕШИЛА ОСТАВИТЬ ПИТОМЦА. ВОЗМОЖНОСТЬ ЭВОЛЮЦИИ СОХРАНЯЕТСЯ.';
    $('petAge').textContent='МОЖНО ВЕРНУТЬСЯ К ВЫБОРУ ♡';
  });
  $('petEvolveButton').addEventListener('click',()=>{
    if(!state||petAge()<75||state.evolved)return;
    if (devAgeOverride === 75) {
      devEvolutionPreview = true;
      render();
      $('petActionStatus').textContent='ПРЕДПРОСМОТР ФИНАЛА: ОСЕНЬ ВЕРНУЛАСЬ. ПРОГРЕСС НЕ ИЗМЕНЁН.';
      showAutumnStory();
      return;
    }
    state.evolutionChoice='evolve'; state.evolved=true; state.sleepUntil=null;
    state.lastVisitDay=localDate(); saveState(); render();
    $('petActionStatus').textContent='Тогда... давай вспомним всё вместе. ♡';
    showAutumnStory();
  });

  function showAutumnStory() {
    const sceneParts = createAutumnScene();
    const {scene, petForm, girl, transformCaption, dialogue, line, next} = sceneParts;
    const paragraphs = [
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
      scene.classList.add('is-revealing-girl');
      petForm.classList.add('is-turning-into-leaves');
      girl.classList.add('is-arriving');
      transformCaption.textContent = 'ОСЕНЬ ВСПОМИНАЕТ СЕБЯ';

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
      } else {
        playAutumnFarewell(sceneParts);
      }
    });
  }

  $('petResetButton').addEventListener('click',()=>{
    if(!window.confirm('Начать новую историю? Текущий прогресс питомца будет заменён.'))return;
    stopFarewellMusic(); stopRoam(); if(animationTimer)clearTimeout(animationTimer);
    state=null; devAgeOverride=null; devEvolutionPreview=false; setAutumnTheme(false, true); document.querySelector('.autumn-vn-scene')?.remove(); if(devCountTimer)clearInterval(devCountTimer); devCountTimer=null; saveState(); selectedPet='autumn'; $('petNameInput').value='';
    widget.querySelectorAll('.pet-choice').forEach(item=>item.classList.toggle('selected',item.dataset.pet==='autumn'));
    $('petStartButton').disabled=true; $('petStory').hidden=true;
    widget.classList.remove('has-story','memory-reveal','autumn-story-active'); const head=widget.querySelector('.pet-widget-head'); if(head)head.hidden=false; $('petResetButton').textContent='НАЧАТЬ ЗАНОВО'; render();
  });

  if(typeof supabaseClient!=='undefined'&&supabaseClient?.auth) {
    supabaseClient.auth.onAuthStateChange(()=>window.setTimeout(loadState,0));
  }
  $('petStartButton').disabled=true;
  loadState();
  window.setInterval(()=>{
    if(state && state.sleepUntil && Date.now()>=state.sleepUntil) render();
  },30000);
})();
