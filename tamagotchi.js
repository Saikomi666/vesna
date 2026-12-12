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

  function createCosmicRift(scene, leaves, girl) {
    scene.querySelector('.cosmic-finale-layer')?.remove();
    const layer = document.createElement('div');
    layer.className = 'cosmic-finale-layer';
    layer.setAttribute('aria-hidden', 'true');

    const starfield = document.createElement('div'); starfield.className = 'cosmic-starfield';
    for (let i = 0; i < 84; i++) {
      const star = document.createElement('i');
      star.className = 'cosmic-star';
      star.style.setProperty('--sx', `${(i * 73.17) % 100}%`);
      star.style.setProperty('--sy', `${(i * 37.91) % 100}%`);
      star.style.setProperty('--ss', `${1 + (i % 4) * .65}px`);
      star.style.setProperty('--sd', `${(i % 17) * -.23}s`);
      starfield.appendChild(star);
    }

    const rift = document.createElement('div'); rift.className = 'cosmic-rift';
    const riftBack = document.createElement('div'); riftBack.className = 'cosmic-rift-back';
    const galaxy = document.createElement('div'); galaxy.className = 'cosmic-galaxy';
    const galaxyArm = document.createElement('div'); galaxyArm.className = 'cosmic-galaxy-arm';
    const galaxyCore = document.createElement('div'); galaxyCore.className = 'cosmic-galaxy-core';
    const riftEdge = document.createElement('div'); riftEdge.className = 'cosmic-rift-edge';
    const riftCracks = document.createElement('div'); riftCracks.className = 'cosmic-rift-cracks';
    rift.append(riftBack, galaxy, galaxyArm, galaxyCore, riftEdge, riftCracks);

    const lens = document.createElement('div'); lens.className = 'cosmic-lens-flare';
    const vortex = document.createElement('div'); vortex.className = 'cosmic-vortex';
    layer.append(starfield, rift, lens, vortex);

    // Separate leaf/star motes follow a spiral around the untouched character art.
    const motes = document.createElement('div'); motes.className = 'cosmic-leaf-motes';
    for (let i = 0; i < 54; i++) {
      const mote = document.createElement('i');
      mote.className = 'cosmic-mote' + (i % 3 === 0 ? ' is-star' : ' is-leaf');
      mote.style.setProperty('--a', `${i * 5}deg`);
      mote.style.setProperty('--delay', `${(i % 18) * .11}s`);
      mote.style.setProperty('--radius', `${76 + (i % 7) * 18}px`);
      mote.style.setProperty('--size', `${9 + (i % 4) * 3}px`);
      motes.appendChild(mote);
    }
    scene.appendChild(layer);
    scene.appendChild(motes);

    // Inject critical animation rules at runtime to avoid stale stylesheet/cache issues.
    scene.querySelector('#cosmic-finale-runtime-style')?.remove();
    const style = document.createElement('style');
    style.id = 'cosmic-finale-runtime-style';
    style.textContent = `
      .autumn-vn-scene.cosmic-finale{overflow:hidden!important;background:#050611!important;isolation:isolate!important;}
      .cosmic-finale-layer{position:absolute!important;inset:0!important;z-index:1!important;overflow:hidden!important;pointer-events:none!important;opacity:0;animation:cosmicLayerIn 2.2s ease-out .15s forwards!important;}
      .cosmic-starfield{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 48%,rgba(70,48,42,.16),transparent 64%);}
      .cosmic-star{position:absolute;left:var(--sx);top:var(--sy);width:var(--ss);height:var(--ss);border-radius:50%;background:#fff5d8;box-shadow:0 0 4px 1px rgba(238,207,162,.42);opacity:0;animation:cosmicTwinkle 2.8s ease-in-out var(--sd) infinite alternate;}
      .cosmic-rift{position:absolute;left:50%;top:43%;width:min(42vw,610px);height:min(104vh,980px);transform:translate(-50%,-50%) scaleX(.04) scaleY(.1);opacity:0;filter:drop-shadow(0 0 9px rgba(231,177,104,.42)) drop-shadow(0 0 30px rgba(135,91,55,.24));}
      .cosmic-rift-back{position:absolute;inset:0;clip-path:polygon(47% 0,55% 7%,51% 16%,61% 24%,54% 33%,62% 42%,55% 51%,63% 59%,54% 68%,59% 77%,51% 87%,55% 100%,42% 100%,46% 88%,37% 79%,43% 68%,35% 58%,43% 49%,36% 39%,44% 30%,38% 20%,46% 11%);background:linear-gradient(90deg,rgba(180,126,69,.08),rgba(226,190,133,.88) 48%,rgba(245,214,164,.92) 51%,rgba(180,126,69,.08));box-shadow:0 0 18px rgba(220,177,119,.42);}
      .cosmic-galaxy{position:absolute;inset:3% 12%;clip-path:polygon(47% 0,56% 8%,51% 17%,59% 26%,53% 35%,60% 44%,54% 53%,60% 62%,53% 71%,57% 81%,50% 100%,42% 100%,46% 85%,38% 76%,44% 65%,37% 55%,44% 45%,38% 35%,45% 25%,40% 15%);background:radial-gradient(ellipse at 50% 48%,#fff0ce 0%,#d9aa70 5%,#8d6a56 15%,#40344a 30%,#17182d 52%,#090b18 76%,#03040b 100%);box-shadow:inset 0 0 42px rgba(241,203,146,.34);}
      .cosmic-galaxy:before{content:'';position:absolute;inset:-20%;background:repeating-conic-gradient(from 25deg at 50% 50%,rgba(255,223,164,.0) 0deg,rgba(255,223,164,.0) 13deg,rgba(255,223,164,.65) 15deg,rgba(193,157,112,.0) 19deg,rgba(193,157,112,.0) 30deg);filter:blur(10px);animation:cosmicGalaxySpin 16s linear infinite;}
      .cosmic-galaxy-arm{position:absolute;left:50%;top:50%;width:115%;height:28%;border-radius:50%;transform:translate(-50%,-50%) rotate(-24deg);background:linear-gradient(90deg,transparent,rgba(255,214,164,.12),rgba(255,239,207,.85),rgba(210,176,132,.18),transparent);filter:blur(14px);animation:cosmicArm 8s ease-in-out infinite alternate;}
      .cosmic-galaxy-core{position:absolute;left:50%;top:50%;width:17%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle,#fff 0%,#fff3c8 15%,#ffc36d 34%,rgba(255,170,93,.2) 65%,transparent 72%);box-shadow:0 0 35px 12px rgba(255,221,167,.8);animation:cosmicCorePulse 2.2s ease-in-out infinite alternate;}
      .cosmic-rift-edge{position:absolute;inset:-2%;clip-path:polygon(47% 0,55% 7%,51% 16%,61% 24%,54% 33%,62% 42%,55% 51%,63% 59%,54% 68%,59% 77%,51% 87%,55% 100%,42% 100%,46% 88%,37% 79%,43% 68%,35% 58%,43% 49%,36% 39%,44% 30%,38% 20%,46% 11%);border:4px solid rgba(255,235,191,.9);box-shadow:0 0 22px #fff0c8,0 0 50px #ffb75d;}
      .cosmic-rift-cracks{position:absolute;inset:0;background:linear-gradient(78deg,transparent 0 28%,rgba(255,231,190,.34) 28.15%,transparent 28.5% 61%,rgba(255,231,190,.22) 61.2%,transparent 61.5%),linear-gradient(103deg,transparent 0 43%,rgba(255,231,190,.2) 43.15%,transparent 43.5%);mix-blend-mode:screen;opacity:.34;filter:blur(.5px);}
      .cosmic-lens-flare{position:absolute;left:50%;top:43%;width:125vw;height:1px;transform:translate(-50%,-50%) scaleX(0);background:linear-gradient(90deg,transparent,rgba(255,226,172,.1),rgba(255,245,220,.78),rgba(255,202,123,.12),transparent);box-shadow:0 0 18px 5px rgba(255,205,127,.2);}
      .cosmic-vortex{position:absolute;left:50%;top:45%;width:min(80vw,1000px);aspect-ratio:1;border:1px solid rgba(255,215,163,.25);border-radius:50%;opacity:0;transform:translate(-50%,-50%) scale(.3);box-shadow:0 0 45px rgba(255,186,100,.18),inset 0 0 45px rgba(255,186,100,.13);}
      .cosmic-leaf-motes{position:absolute;left:50%;top:57%;width:0;height:0;z-index:7;pointer-events:none;}
      .cosmic-mote{position:absolute;left:0;top:0;width:var(--size);height:var(--size);font-style:normal;opacity:0;transform:rotate(var(--a)) translateX(0);}.cosmic-mote.is-leaf:before{content:'';position:absolute;inset:1px 2px 1px 1px;background:linear-gradient(135deg,#d9a45d,#8c5737);clip-path:polygon(50% 0,68% 18%,100% 34%,82% 55%,70% 82%,48% 100%,34% 76%,8% 59%,0 35%,31% 22%);box-shadow:0 0 5px rgba(219,166,98,.3)}.cosmic-mote.is-star:before{content:'✦';position:absolute;inset:-2px;color:#f5dfb6;font-size:var(--size);line-height:1;text-shadow:0 0 5px rgba(245,223,182,.55)}
      .cosmic-finale .cosmic-mote{animation:cosmicMoteOrbit 7s cubic-bezier(.2,.65,.25,1) var(--delay) infinite;}
      .cosmic-finale .cosmic-mote.is-star{color:#fff2cf;text-shadow:0 0 6px rgba(255,226,165,.6);}
      .autumn-vn-scene.cosmic-finale.is-farewell .autumn-vn-girl.is-departing{z-index:5!important;animation:cosmicGirlRelease 13s cubic-bezier(.18,.7,.2,1) 11s forwards!important;}
      .cosmic-finale .autumn-vn-leaves{z-index:4!important;}
      .autumn-vn-scene.cosmic-finale.is-farewell .autumn-vn-leaf{animation:cosmicLeafLift 12s ease-in-out infinite!important;}
      .cosmic-finale .autumn-vn-glow{z-index:0!important;opacity:.75!important;background:radial-gradient(ellipse at 50% 56%,rgba(197,145,91,.16),rgba(74,58,66,.08) 34%,transparent 72%)!important;}
      .cosmic-finale .autumn-vn-transform-caption{z-index:12!important;text-shadow:0 0 12px #ffd99c,0 0 34px #ffb45c!important;}
      .cosmic-finale .autumn-vn-dialogue{z-index:15!important;}
      .cosmic-finale.is-rift-opening .cosmic-rift{animation:cosmicRiftOpen 3.8s cubic-bezier(.15,.78,.2,1) .2s forwards;}
      .cosmic-finale.is-rift-opening .cosmic-lens-flare{animation:cosmicLens 1.7s ease-out .65s forwards;}
      .cosmic-finale.is-rift-opening .cosmic-vortex{animation:cosmicVortexIn 4s ease-out 1s forwards,cosmicVortexSpin 18s linear 5s infinite;}
      .cosmic-finale.is-rift-opening .cosmic-galaxy{animation:cosmicGalaxyBreathe 5s ease-in-out infinite alternate;}
      .cosmic-finale.is-leaf-release .cosmic-mote{animation:cosmicMoteIntoRift 5s cubic-bezier(.3,.1,.7,.9) var(--delay) forwards;}
      .cosmic-finale.is-galaxy-reveal .cosmic-rift{animation:cosmicRiftClose 2.8s ease-in forwards;}
      .cosmic-finale.is-galaxy-reveal .cosmic-galaxy{animation:cosmicGalaxyExpand 3.2s ease-out forwards;}
      .cosmic-finale.is-galaxy-reveal .cosmic-finale-layer{animation:cosmicLayerBrighten 3.5s ease-out forwards!important;}
      .cosmic-finale.is-dissolving .cosmic-finale-layer{animation:cosmicFinalFade 1.5s ease-in forwards!important;}
      @keyframes cosmicLayerIn{to{opacity:1}}
      @keyframes cosmicTwinkle{from{opacity:.18;transform:scale(.6)}to{opacity:1;transform:scale(1.7)}}
      @keyframes cosmicRiftOpen{0%{opacity:0;transform:translate(-50%,-50%) scaleX(.04) scaleY(.1);filter:brightness(2)}55%{opacity:1;transform:translate(-50%,-50%) scaleX(1.16) scaleY(1.02)}100%{opacity:1;transform:translate(-50%,-50%) scaleX(1) scaleY(1)}}
      @keyframes cosmicLens{0%{transform:translate(-50%,-50%) scaleX(0);opacity:0}25%{opacity:1}100%{transform:translate(-50%,-50%) scaleX(1);opacity:0}}
      @keyframes cosmicVortexIn{to{opacity:.65;transform:translate(-50%,-50%) scale(1)}}
      @keyframes cosmicVortexSpin{to{transform:translate(-50%,-50%) rotate(360deg) scale(1)}}
      @keyframes cosmicGalaxySpin{to{transform:rotate(360deg)}}
      @keyframes cosmicGalaxyBreathe{from{filter:saturate(.9) brightness(.92)}to{filter:saturate(1.35) brightness(1.3)}}
      @keyframes cosmicArm{from{transform:translate(-50%,-50%) rotate(-35deg) scaleX(.75)}to{transform:translate(-50%,-50%) rotate(28deg) scaleX(1.15)}}
      @keyframes cosmicCorePulse{from{transform:translate(-50%,-50%) scale(.78);opacity:.72}to{transform:translate(-50%,-50%) scale(1.25);opacity:1}}
      @keyframes cosmicMoteOrbit{0%{opacity:0;transform:rotate(var(--a)) translateX(var(--radius)) scale(.5)}20%{opacity:1}75%{opacity:.95;transform:rotate(calc(var(--a) + 230deg)) translateX(calc(var(--radius) * .58)) scale(1.1)}100%{opacity:0;transform:rotate(calc(var(--a) + 430deg)) translateX(12px) scale(.15)}}
      @keyframes cosmicLeafLift{0%{opacity:0;transform:translate3d(0,8vh,0) rotate(0) scale(.5)}20%{opacity:1}100%{opacity:0;transform:translate3d(calc(var(--drift) * .6),-110vh,0) rotate(var(--spin)) scale(.3)}}
      @keyframes cosmicGirlRelease{0%{opacity:1;transform:translateX(-50%) translateY(0) scale(1);filter:drop-shadow(0 0 12px rgba(224,175,112,.38))}25%{opacity:1;transform:translateX(-50%) translateY(-28px) scale(1.02);filter:brightness(1.45) drop-shadow(0 0 48px #ffe2a5)}55%{opacity:.72;transform:translateX(-50%) translateY(-100px) scale(.8);filter:brightness(1.9) sepia(.35) blur(3px)}100%{opacity:0;transform:translateX(-50%) translateY(-210px) scale(.18);filter:brightness(2.5) blur(20px)}}
      @keyframes cosmicMoteIntoRift{0%{opacity:0;transform:rotate(var(--a)) translateX(var(--radius)) scale(.7)}25%{opacity:1}100%{opacity:0;transform:rotate(calc(var(--a) + 900deg)) translateX(0) scale(.1)}}
      @keyframes cosmicRiftClose{0%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) scaleX(.025) scaleY(1.25)}}
      @keyframes cosmicGalaxyExpand{0%{filter:brightness(1);transform:scale(1)}100%{filter:brightness(2.4);transform:scale(2.8)}}
      @keyframes cosmicLayerBrighten{0%{opacity:1;filter:brightness(1)}65%{opacity:1;filter:brightness(2.5)}100%{opacity:.12;filter:brightness(2.8)}}
      @keyframes cosmicFinalFade{to{opacity:0;filter:brightness(2.2)}}
      @media(max-width:700px){.cosmic-rift{width:95vw;height:100vh;top:42%}.cosmic-leaf-motes{top:60%}}
      @media(prefers-reduced-motion:reduce){.autumn-vn-scene.cosmic-finale .cosmic-finale-layer{animation:cosmicLayerIn 2.2s ease-out .15s forwards!important}.autumn-vn-scene.cosmic-finale.is-rift-opening .cosmic-rift{animation:cosmicRiftOpen 3.8s cubic-bezier(.15,.78,.2,1) .2s forwards!important}.autumn-vn-scene.cosmic-finale.is-rift-opening .cosmic-lens-flare{animation:cosmicLens 1.7s ease-out .65s forwards!important}.autumn-vn-scene.cosmic-finale.is-rift-opening .cosmic-star{animation:cosmicTwinkle 2.8s ease-in-out var(--sd) infinite alternate!important}.autumn-vn-scene.cosmic-finale.is-leaf-release .cosmic-mote{animation:cosmicMoteIntoRift 5s cubic-bezier(.3,.1,.7,.9) var(--delay) forwards!important}.autumn-vn-scene.cosmic-finale.is-farewell .autumn-vn-girl.is-departing{animation:cosmicGirlRelease 13s cubic-bezier(.18,.7,.2,1) 11s forwards!important}}
    `;
    scene.appendChild(style);
    void layer.offsetWidth;
    return {layer, rift, motes};
  }

  function playAutumnFarewell(sceneParts) {
    const {scene, leaves, girl, dialogue, transformCaption} = sceneParts;
    if (scene.dataset.farewellStarted === '1') return;
    scene.dataset.farewellStarted = '1';

    dialogue.classList.add('is-fading');
    girl.classList.add('is-departing');
    transformCaption.textContent = 'ВСЁ, ЧТО МЫ ЛЮБИЛИ, СТАНЕТ ЧАСТЬЮ ЗВЁЗД…';
    transformCaption.classList.remove('is-hidden');
    scene.classList.add('is-farewell', 'cosmic-finale', 'is-rift-opening');
    const cosmic = createCosmicRift(scene, leaves, girl);

    stopFarewellMusic();
    farewellAudio = new Audio(`${ASSET}autumn-farewell-theme.wav`);
    farewellAudio.preload = 'auto';
    farewellAudio.volume = 0.9;
    const musicStart = farewellAudio.play();
    if (musicStart && typeof musicStart.catch === 'function') musicStart.catch(error => console.warn('Не удалось запустить музыку финала:', error));

    leaves.replaceChildren();
    makeAutumnLeaves(leaves, 112);

    // 0–8s: space tears open; 8–15s: the autumn world loses gravity.
    window.setTimeout(() => {
      scene.classList.add('is-leaf-release');
      transformCaption.textContent = 'ОСЕНЬ СТАНОВИТСЯ ЧАСТЬЮ ВСЕЛЕННОЙ';
    }, 8500);

    // 15–23s: the character dissolves into leaves and stardust.
    window.setTimeout(() => {
      girl.classList.add('is-cosmic-release');
      transformCaption.textContent = 'ДО ВСТРЕЧИ СРЕДИ ЗВЁЗД';
    }, 11000);

    // 23–27s: the rift collapses into a final galaxy-wide flare.
    window.setTimeout(() => {
      scene.classList.add('is-galaxy-reveal');
      transformCaption.classList.add('is-hidden');
    }, 23000);

    // 27–30s: fade to the memory code. Keep the complete scene at 30 seconds.
    window.setTimeout(() => {
      scene.classList.add('is-dissolving');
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
