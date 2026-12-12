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

  function showMemoryCode() {
    stopRoam();
    if (animationTimer) { clearTimeout(animationTimer); animationTimer = null; }
    widget.querySelector('.pet-farewell-overlay')?.remove();
    widget.classList.remove('pet-transforming');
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
    if (state && !devEvolutionPreview) {
      state.memoryCodeShown = true;
      saveState();
    }
  }

  function playAutumnFarewell() {
    stopRoam();
    if (animationTimer) { clearTimeout(animationTimer); animationTimer = null; }

    const old = widget.querySelector('.pet-farewell-overlay');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.className = 'pet-farewell-overlay';
    overlay.setAttribute('aria-hidden', 'true');

    // Листья появляются по очереди, закручиваются вокруг Осени и уносятся вверх.
    const leafTypes = ['🍂','🍁','🍂','🍃','🍁','🍂','🍃','🍁','🍂','🍃','🍁','🍂'];
    leafTypes.forEach((leaf, i) => {
      const particle = document.createElement('span');
      particle.className = 'pet-farewell-leaf';
      particle.textContent = leaf;
      particle.style.setProperty('--leaf-x', `${(i * 37) % 94}%`);
      particle.style.setProperty('--leaf-delay', `${(i % 6) * 150}ms`);
      particle.style.setProperty('--leaf-drift', `${((i % 5) - 2) * 18}px`);
      particle.style.setProperty('--leaf-spin', `${(i % 2 ? 1 : -1) * (240 + i * 35)}deg`);
      overlay.appendChild(particle);
    });

    widget.appendChild(overlay);
    widget.classList.add('pet-transforming');
    $('petStory').hidden = true;

    // Финальная сцена длится достаточно долго, чтобы увидеть превращение.
    window.setTimeout(() => {
      showMemoryCode();
    }, 3300);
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
      $('petStory').hidden = true;
      $('petStory').classList.remove('pet-memory-code');
      widget.classList.remove('has-story','memory-reveal');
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
    const story=$('petStory'); widget.classList.add('has-story'); story.hidden=false; story.textContent='';
    const paragraphs=[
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
    let index=0;
    const next=document.createElement('button'); next.type='button';
    const text=document.createElement('div');
    const renderStep=()=>{text.textContent=paragraphs[index];next.textContent=index===paragraphs.length-1?'ЗАВЕРШИТЬ':'ДАЛЬШЕ';};
    next.addEventListener('click',()=>{
      if(index<paragraphs.length-1){index++;renderStep();}
      else{playAutumnFarewell();}
    });
    story.append(text,next); renderStep();
  }

  $('petResetButton').addEventListener('click',()=>{
    if(!window.confirm('Начать новую историю? Текущий прогресс питомца будет заменён.'))return;
    stopRoam(); if(animationTimer)clearTimeout(animationTimer);
    state=null; devAgeOverride=null; devEvolutionPreview=false; if(devCountTimer)clearInterval(devCountTimer); devCountTimer=null; saveState(); selectedPet='autumn'; $('petNameInput').value='';
    widget.querySelectorAll('.pet-choice').forEach(item=>item.classList.toggle('selected',item.dataset.pet==='autumn'));
    $('petStartButton').disabled=true; $('petStory').hidden=true;
    widget.classList.remove('has-story','memory-reveal'); const head=widget.querySelector('.pet-widget-head'); if(head)head.hidden=false; $('petResetButton').textContent='НАЧАТЬ ЗАНОВО'; render();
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
