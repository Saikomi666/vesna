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
    const leaves = ['🍂','🍁','🍃','✦'];
    for (let i = 0; i < count; i++) {
      const leaf = document.createElement('span');
      leaf.className = 'autumn-vn-leaf';
      leaf.textContent = leaves[i % leaves.length];
      leaf.style.setProperty('--x', `${(i * 47) % 100}%`);
      leaf.style.setProperty('--delay', `${(i % 16) * 320}ms`);
      leaf.style.setProperty('--drift', `${((i % 7) - 3) * 30}px`);
      leaf.style.setProperty('--spin', `${(i % 2 ? 1 : -1) * (260 + i * 31)}deg`);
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

  function createGoldenPortal(scene) {
    // Build the portal as real DOM layers rather than pseudo-elements, so it
    // remains visible even if other scene styles or browser motion settings interfere.
    scene.querySelector('.autumn-golden-portal')?.remove();
    const portal = document.createElement('div');
    portal.className = 'autumn-golden-portal';
    portal.setAttribute('aria-hidden', 'true');
    const halo = document.createElement('div'); halo.className = 'autumn-golden-halo';
    const ring = document.createElement('div'); ring.className = 'autumn-golden-ring';
    const inner = document.createElement('div'); inner.className = 'autumn-golden-inner';
    const core = document.createElement('div'); core.className = 'autumn-golden-core';
    const orbit = document.createElement('div'); orbit.className = 'autumn-golden-orbit';
    portal.append(halo, ring, inner, core, orbit);
    for (let i = 0; i < 44; i++) {
      const spark = document.createElement('i');
      spark.className = 'autumn-golden-spark';
      spark.style.setProperty('--spark-angle', `${i * 8.1818}deg`);
      spark.style.setProperty('--spark-delay', `${(i % 11) * 0.13}s`);
      spark.style.setProperty('--spark-distance', `${110 + (i % 7) * 19}px`);
      portal.appendChild(spark);
    }
    scene.appendChild(portal);

    // Inject the finale's critical animation rules at runtime. This deliberately
    // comes after the site's many legacy autumn rules, so older !important
    // declarations and reduced-motion settings cannot silently cancel the gate.
    scene.querySelector('#autumn-golden-runtime-style')?.remove();
    const runtimeStyle = document.createElement('style');
    runtimeStyle.id = 'autumn-golden-runtime-style';
    runtimeStyle.textContent = `
      .autumn-vn-scene.is-farewell .autumn-golden-portal {
        display:block!important; visibility:visible!important; position:absolute!important;
        z-index:2!important; left:50%!important; top:44%!important;
        width:min(66vw,760px)!important; aspect-ratio:1!important;
        opacity:0!important; transform:translate(-50%,-50%) scale(.25)!important;
        pointer-events:none!important; filter:drop-shadow(0 0 34px #ffc15f)!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-portal.is-opening {
        animation:autumnGatePop 1.35s cubic-bezier(.16,.72,.2,1) .05s forwards!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-ring {
        width:68%!important;height:68%!important;border:5px solid #ffe4a8!important;
        box-shadow:0 0 12px #fff0c8,0 0 30px #ffc15f,0 0 70px #e79a42,inset 0 0 24px #ffc15f!important;
        opacity:0!important; transform:translate(-50%,-50%) scale(.2) rotate(-80deg)!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-portal.is-opening .autumn-golden-ring {
        animation:autumnGateRing 5s ease-out .15s forwards!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-halo {
        width:92%!important;height:92%!important;opacity:0!important;
        background:radial-gradient(ellipse,rgba(255,244,208,.72),rgba(255,183,76,.32) 42%,transparent 72%)!important;
        filter:blur(18px)!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-portal.is-opening .autumn-golden-halo {
        animation:autumnGateHalo 4s ease-out .1s forwards!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-inner {
        width:51%!important;height:51%!important;border:2px solid rgba(255,237,190,.9)!important;
        box-shadow:0 0 24px #ffc15f,inset 0 0 42px rgba(255,205,126,.65)!important;opacity:0!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-portal.is-opening .autumn-golden-inner {
        animation:autumnGateInner 3s ease-out .35s forwards!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-core {
        width:42%!important;height:42%!important;opacity:0!important;
        background:radial-gradient(ellipse,rgba(255,255,225,.98),rgba(255,207,126,.72) 30%,rgba(224,132,49,.24) 62%,transparent 74%)!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-portal.is-opening .autumn-golden-core {
        animation:autumnGateCore 2.8s ease-in-out .5s infinite alternate!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-orbit {
        width:80%!important;height:80%!important;border:2px dashed rgba(255,224,166,.8)!important;opacity:0!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-portal.is-opening .autumn-golden-orbit {
        animation:autumnGateOrbit 16s linear .3s infinite!important;
      }
      .autumn-vn-scene.is-farewell .autumn-golden-spark { opacity:0!important; }
      .autumn-vn-scene.is-farewell .autumn-golden-portal.is-opening .autumn-golden-spark {
        animation:autumnGateSpark 3.4s ease-out var(--spark-delay) infinite!important;
      }
      .autumn-vn-scene.is-farewell .autumn-vn-girl.is-departing {
        z-index:3!important; animation:autumnGirlLeaves 18s cubic-bezier(.22,.68,.18,1) 2.8s forwards!important;
      }
      @keyframes autumnGatePop { 0%{opacity:0;transform:translate(-50%,-50%) scale(.25)} 100%{opacity:1;transform:translate(-50%,-50%) scale(1)} }
      @keyframes autumnGateRing { 0%{opacity:0;transform:translate(-50%,-50%) scale(.2) rotate(-80deg)} 35%{opacity:1} 100%{opacity:1;transform:translate(-50%,-50%) scale(1) rotate(280deg)} }
      @keyframes autumnGateHalo { 0%{opacity:0;transform:translate(-50%,-50%) scale(.2)} 55%{opacity:1;transform:translate(-50%,-50%) scale(1.1)} 100%{opacity:.9;transform:translate(-50%,-50%) scale(1)} }
      @keyframes autumnGateInner { 0%{opacity:0;transform:translate(-50%,-50%) scale(.25)} 100%{opacity:.9;transform:translate(-50%,-50%) scale(1)} }
      @keyframes autumnGateCore { from{opacity:.55;transform:translate(-50%,-50%) scale(.8)} to{opacity:1;transform:translate(-50%,-50%) scale(1.2)} }
      @keyframes autumnGateOrbit { from{opacity:.8;transform:translate(-50%,-50%) rotate(0)} to{opacity:.8;transform:translate(-50%,-50%) rotate(360deg)} }
      @keyframes autumnGateSpark { 0%{opacity:0;transform:rotate(var(--spark-angle)) translateX(0) scale(.2)} 25%{opacity:1} 100%{opacity:0;transform:rotate(var(--spark-angle)) translateX(calc(var(--spark-distance) * 1.8)) scale(.1)} }
      @keyframes autumnGirlLeaves { 0%{opacity:1;transform:translateX(-50%) translateY(0) scale(1);filter:drop-shadow(0 0 22px #ffc15f)} 25%{opacity:1;transform:translateX(-50%) translateY(-20px) scale(1.02);filter:brightness(1.5) drop-shadow(0 0 48px #ffd58a)} 60%{opacity:.75;transform:translateX(-50%) translateY(-95px) scale(.8);filter:brightness(2) sepia(.25) blur(2px)} 100%{opacity:0;transform:translateX(-50%) translateY(-230px) scale(.22);filter:brightness(2.8) blur(20px)} }
      @media(max-width:700px){.autumn-vn-scene.is-farewell .autumn-golden-portal{width:94vw!important;top:42%!important}}
    `;
    scene.appendChild(runtimeStyle);

    // Force style calculation before activating the portal.
    void portal.offsetWidth;
    requestAnimationFrame(() => portal.classList.add('is-opening'));
    return portal;
  }

  function playAutumnFarewell(sceneParts) {
    const {scene, leaves, girl, dialogue, transformCaption} = sceneParts;

    // Avoid double-clicks triggering multiple overlapping farewell timers.
    if (scene.dataset.farewellStarted === '1') return;
    scene.dataset.farewellStarted = '1';

    dialogue.classList.add('is-fading');
    girl.classList.add('is-departing');
    transformCaption.textContent = 'Я ОСТАНУСЬ В КАЖДОЙ ИСТОРИИ…';
    transformCaption.classList.remove('is-hidden');
    scene.classList.add('is-farewell', 'is-portal-opening');
    createGoldenPortal(scene);
    // Add a visible light wash and a second wave of fine sparks around the girl.
    const lightWash = document.createElement('div');
    lightWash.className = 'autumn-farewell-lightwash';
    lightWash.setAttribute('aria-hidden', 'true');
    scene.appendChild(lightWash);

    // Оригинальная торжественная мелодия звучит только в финальной сцене.
    stopFarewellMusic();
    farewellAudio = new Audio(`${ASSET}autumn-farewell-theme.wav`);
    farewellAudio.preload = 'auto';
    farewellAudio.volume = 0.78;
    const musicStart = farewellAudio.play();
    if (musicStart && typeof musicStart.catch === 'function') {
      musicStart.catch(error => console.warn('Не удалось запустить музыку финала:', error));
    }

    // Новый вихрь листьев раскрывается постепенно на протяжении всей кат-сцены.
    leaves.replaceChildren();
    makeAutumnLeaves(leaves, 112);

    // Плавно приглушаем музыку перед финальным золотым затуханием.
    window.setTimeout(() => {
      if (!farewellAudio) return;
      const startedAt = Date.now();
      const initialVolume = farewellAudio.volume;
      farewellFadeTimer = window.setInterval(() => {
        if (!farewellAudio) { clearInterval(farewellFadeTimer); farewellFadeTimer = null; return; }
        const progress = Math.min(1, (Date.now() - startedAt) / 2600);
        farewellAudio.volume = initialVolume * (1 - progress);
        if (progress >= 1) { clearInterval(farewellFadeTimer); farewellFadeTimer = null; }
      }, 80);
    }, 24200);

    // 25 секунд на портал и прощание, затем мягкий переход к коду памяти.
    window.setTimeout(() => {
      scene.classList.add('is-dissolving');
      window.setTimeout(() => {
        scene.remove();
        showMemoryCode();
      }, 1700);
    }, 25000);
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
