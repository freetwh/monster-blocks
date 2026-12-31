'use strict';

const toys = [
  ['red','Red block',70,'红积木'], ['blue','Blue block',81,'蓝积木'],
  ['star','Star',76,'星星'], ['ball','Ball',70,'球'], ['wheel','Wheel',73,'车轮'],
  ['rocket','Rocket',67,'火箭'], ['brick','Yellow brick',78,'黄砖'],
  ['triangle','Triangle',73,'三角形'], ['window','Window',65,'窗户'],
  ['door','Door',62,'门'], ['wood','Wood',78,'木头'],
  ['tree','Tree',65,'树'], ['flower','Flower',53,'花'], ['light','Light',47,'灯'],
  ['ladder','Ladder',58,'梯子'], ['flag','Flag',59,'旗子'],
  ['sword','Sword',60,'剑'], ['bow','Bow',63,'弓箭'],
  ['hammer','Hammer',66,'锤子'], ['shield','Shield',66,'盾牌']
].map(([id, name, width, zh]) => ({id,name,width,zh}));
const trays = [toys.slice(0,6), toys.slice(6,11), toys.slice(11,16), toys.slice(16)];
const book = createBook(toys);
let page = 0;
let builder;
let launching = false;
let reviewing = false;
let boxVoice;
let flashTimer;
const $ = id => document.getElementById(id);
const icon = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const assetPath = path => window.embeddedFiles?.[path] || path;
const imageOf = toy => assetPath('assets/toys/' + toy.id + '.webp');
const stage = createStage();
const buttons = new Map();
let mode = 'listen';
let phase = 'request';
let request = toys[0];

let selected = null;
let round = 0;

function shuffle(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const firstRequest = list => list.find(t => !book.found.has(t.id)) || list[0];
const freePlay = () => book.found.size === toys.length && !reviewing;

function collectionPage() {
  const missing = list => list.some(t => !book.found.has(t.id));
  if (missing(trays[page])) return page;
  const target = trays.findIndex(missing);
  return target < 0 ? page : target;
}

function nextRequest() {
  const target = collectionPage();
  if (target !== page) return {page: target, toy: firstRequest(trays[target])};
  if (!book.found.has(request.id)) return {page, toy: request};
  const others = trays[page].filter(t => t !== request);
  const unseen = others.filter(t => !book.found.has(t.id));
  return {page, toy: shuffle(unseen.length ? unseen : others)[0]};
}

function colored(toy) {
  const [noun, second] = toy.name.split(' ');
  return '<span class="' + toy.id + '">' + noun + '</span>' + (second ? ' ' + second : '');
}

function message(markup, announcement) {
  $('words').innerHTML = markup;
  $('announcement').textContent = announcement;
  stage.pop($('bubble'));
}

function control(enabled) {
  for (const button of [...buttons.values(), ...$('answers').children]) button.disabled = !enabled;
  $('tickle').disabled = !enabled;
}

function replay() {
  if (phase === 'action' || launching) return;
  if (phase === 'complete') return startReview();
  if (phase === 'waiting') renderRequest();
  stage.nod();
  if (sound.muted && phase === 'guess') {
    for (const button of $('answers').children) {
      if (button.textContent === selected.name) {
        button.classList.add('hint-answer');
        stage.pop(button);
      }
    }
  } else if (phase === 'request') {
    if (sound.muted) stage.pop(buttons.get(request).querySelector('.item'));
    else sound.say(request, true);
  }
  else if (phase === 'guess') sound.say(selected);
  else sound.effect(260, 1080, .22);
}

function syncHints() {
  if (phase === 'request') {
    const hint = sound.muted ? '看看是哪个' : '再听一次';
    $('tickle').setAttribute('aria-label', hint);
    const prompt = $('words').firstElementChild;
    prompt.setAttribute('aria-label', hint + ' ' + request.name + ', please!');
    prompt.querySelector('use').setAttribute('href', sound.muted ? '#spark' : '#volume');
  } else if (phase === 'guess') {
    $('hint').innerHTML = sound.muted ? icon('spark') + '看答案' : icon('volume') + '听答案';
    $('tickle').setAttribute('aria-label', sound.muted ? '看看答案' : '听听这个玩具的英文');
  }
}

function startReview() {
  if (launching) return;
  reviewing = true;
  changeTray(page);
}

function showRequest() {
  if (freePlay()) {
    phase = 'complete';
    $('tickle').setAttribute('aria-label', '再玩一轮');
    message(`<button class="director-msg" id="review"><span class="title">${icon('spark')}都收齐啦！</span>
      <span class="chip">再玩一轮</span></button>`, '玩具都收齐啦！点玩具听英文，也可以再玩一轮。');
    $('review').onclick = startReview;
    return;
  }
  if ($('collection').open || sound.muted || document.hidden) return renderRequest();
  // The first question must be tappable even if the browser blocks autoplay.
  if (!$('words').hasChildNodes()) {
    renderRequest();
    sound.say(request, true);
    return;
  }

  // Keep a reply visible until playback starts. After manual navigation,
  // remove the previous prompt so it can't refer to the wrong tray.
  phase = 'waiting';
  if (!$('words').querySelector('.response')) $('words').textContent = '…';
  const token = round;
  function reveal() {
    if (token === round && phase === 'waiting') renderRequest();
  }
  sound.say(request, true, reveal).then(reveal);
}

function renderRequest() {
  phase = 'request';
  message(`<button class="request">
    <span lang="en"><span class="line">${colored(request)},</span>please!</span>
    <span class="replay">${icon('volume')}</span></button>`, request.name + ', please!');
  $('words').firstElementChild.onclick = replay;
  syncHints();
}

function showPick() {
  phase = 'pick';
  selected = null;
  $('tickle').setAttribute('aria-label', '逗逗豆豆');
  const title = '小导演，挑一个！';
  message(`<div class="director-msg"><div class="title">${icon('clap')}${title}</div>
    <small>点个玩具，让大人猜英文</small></div>`, title + '点个玩具，让大人猜英文');
}

function setMode(value) {
  round++;
  mode = value;
  $('pages').hidden = false;
  stage.reset();
  if (!$('collection').open) sound.stop();
  selected = null;
  $('listen').setAttribute('aria-pressed', mode === 'listen');
  $('direct').setAttribute('aria-pressed', mode === 'direct');
  $('answers').hidden = true;
  $('tray').hidden = false;
  $('tray').classList.toggle('choosing', mode === 'direct');
  for (const b of buttons.values()) b.classList.remove('taken');
  control(true);
  if (mode === 'listen') showRequest();
  else showPick();
}

function guessPrompt(retry) {
  phase = 'guess';
  const title = retry ? '小导演，帮帮忙！' : '大人来猜英文！';
  message(`<div class="director-msg">${title}
    <div class="actions"><button class="chip" id="hint">${icon('volume')}听答案</button>
    <button class="chip again" id="change">重新选</button></div></div>`, title);
  syncHints();
  $('hint').onclick = replay;
  $('change').onclick = () => setMode('direct');
  control(true);
}

async function pick(toy) {
  phase = 'action';
  const token = ++round;
  selected = toy;
  control(false);
  sound.stop();
  const source = buttons.get(toy);
  $('pages').hidden = true;
  collect(toy, source);
  source.classList.add('taken');
  await stage.catchToy(toy, source.querySelector('img'));
  if (token !== round) return;
  $('tray').hidden = true;
  $('answers').hidden = false;
  $('answers').replaceChildren();
  const answers = shuffle([toy, ...shuffle(toys.filter(t => t !== toy)).slice(0, 2)]);
  sound.preload(answers.map(t => t.id));
  for (const answer of answers) {
    const button = document.createElement('button');
    button.className = 'answer';
    button.lang = 'en';
    button.textContent = answer.name;
    button.onclick = () => perform(answer, button);
    $('answers').append(button);
    stage.pop(button);
  }
  guessPrompt(false);
}

async function perform(toy, button) {
  if (phase === 'action' || launching) return;
  const token = ++round;
  const fromTable = mode === 'listen';
  const correct = fromTable ? freePlay() || toy === request : toy === selected;
  phase = 'action';
  control(false);
  if (fromTable) {
    collect(toy, button);
    button.classList.add('taken');
    // The next tap may interrupt a gag, even while the monster is rolling away.
    for (const b of buttons.values()) b.disabled = false;
  }
  else if (!correct) button.classList.add('tried');
  const confirmation = sound.say(toy);
  const next = fromTable && !launching && !freePlay() ? nextRequest() : null;
  if (next) sound.prepare('request-' + next.toy.id);
  const reply = correct ? (fromTable ? '谢谢你！' : '猜对啦！') : '';
  const mark = !fromTable && !correct ? '?' : '!';
  message(`<div class="response"><span lang="en">${colored(toy)}${mark}</span>
    ${reply ? '<small>' + reply + '</small>' : ''}</div>`, toy.name + mark + reply);
  await Promise.all([
    stage.act(toy, fromTable ? button.querySelector('img') : button, correct),
    confirmation
  ]);
  if (token !== round) return;
  if (fromTable) {
    if (launching) return celebrate();
    if (next && next.page !== page) return changeTray(next.page);
    if (next) request = next.toy;
    setMode('listen');
  } else if (correct) {
    setMode('direct');
  } else {
    stage.reset();
    stage.hold(selected);
    guessPrompt(true);
  }
}

function setupFullscreen() {
  const button = $('fullscreen');
  const root = document.documentElement;
  if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) return;
  button.hidden = false;
  const full = () => document.fullscreenElement || document.webkitFullscreenElement;
  const update = () => {
    button.setAttribute('aria-label', full() ? '退出全屏' : '全屏');
    button.querySelector('use').setAttribute('href', full() ? '#shrink' : '#expand');
  };
  document.addEventListener('fullscreenchange', update);
  document.addEventListener('webkitfullscreenchange', update);
  button.onclick = async () => {
    try {
      if (full()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
    } catch {
      button.hidden = true;
    }
  };
}

function notify(text, duration=2100) {
  clearTimeout(flashTimer);
  $('notice').textContent = text;
  $('notice').hidden = false;
  flashTimer = setTimeout(() => { $('notice').hidden = true; }, duration);
}

function updateBox() {
  const count = book.found.size;
  const ready = count >= UNLOCK;
  $('game').classList.toggle('unlocked', ready);
  $('go').hidden = !ready;
  $('count').textContent = count + '/' + (ready ? toys.length : UNLOCK);
  $('sum').textContent = count + ' / ' + toys.length;
  $('openIsland').textContent = ready ? '去搭建' : '再选 ' + (UNLOCK-count) + ' 种，就能搭积木啦';
  $('openIsland').disabled = !ready;
  for (const node of [...buttons.values(), ...$('allToys').children]) {
    const found = book.found.has(node.dataset.id);
    node.classList.toggle('found', found);
    node.setAttribute('aria-pressed', found);
  }
}

function learnToy(id) {
  if (book.found.has(id)) return false;
  book.found.add(id);
  if (!book.save()) notify('这次可以玩，进度暂时存不下来');
  updateBox();
  return true;
}

function collect(toy, source) {
  if (!learnToy(toy.id)) return;
  if (!$('collection').open && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const from = source.getBoundingClientRect(), to = $('box').getBoundingClientRect();
    const img = document.createElement('img');
    img.src = imageOf(toy);
    img.className = 'flying';
    img.alt = '';
    const tx = to.left+to.height*.53, ty = to.top+to.height/2;
    img.style.left = tx+'px';
    img.style.top = ty+'px';
    const dx = from.left+from.width/2-tx, dy = from.top+from.height*.43-ty;
    $('game').append(img);
    const motion = img.animate([
      { transform:'translate('+dx+'px,'+dy+'px) scale(.3)', opacity:0 },
      { transform:'translate('+dx*.65+'px,'+dy*.4+'px) rotate(-16deg)', opacity:1, offset:.47 },
      { transform:'scale(.38)', opacity:.9 }
    ],{duration:680,easing:'ease-in-out'});
    motion.onfinish = () => { img.remove(); stage.pop($('box')); };
  }
  if (book.found.size === UNLOCK && (mode === 'listen' || $('collection').open)) {
    launching = true;
    sound.prepare('build');
    sound.preload(Object.keys(vocabulary));
  }
}

async function celebrate() {
  if ($('collection').open) $('collection').close();
  round++;
  stage.reset();
  $('fanfare').hidden = false;
  await Promise.all([delay(1650), sound.say({id:'build',name:"Let's build!"})]);
  $('fanfare').hidden = true;
  launching = false;
  enterBuild(true);
}

function changeTray(index, nextMode = mode) {
  page = (index + trays.length) % trays.length;
  const list = trays[page];
  $('tray').style.setProperty('--columns',list.length);
  $('tray').replaceChildren(...list.map(t => buttons.get(t)));
  $('dots').innerHTML = trays.map((_,i) => i === page ? '<b></b>' : '<i></i>').join('');
  request = firstRequest(list);
  updateBox();
  setMode(nextMode);
  sound.preload([request.id, ...list.map(t => t.id), ...list.map(t => 'request-' + t.id)]);
}

function enterBuild(skipGreeting = false, withBulb = false) {
  if (launching || (!withBulb && book.found.size < UNLOCK)) return;
  if ($('collection').open) $('collection').close();
  round++;
  stage.reset();
  sound.stop();
  $('playroom').hidden = true;
  $('roomModes').hidden = true;
  document.querySelector('.build-links').hidden = false;
  $('island').hidden = false;
  $('game').classList.add('building');
  $('buddy').append($('actor'));
  phase = 'build';
  try {
    builder ??= createBuilder(book, toys);
    builder.enter(skipGreeting,withBulb);
  } catch (err) {
    console.error(err);
    backRoom();
    notify('积木岛没能打开，请用支持 3D 的浏览器重试');
  }
}

function backRoom() {
  builder?.leave();
  $('bulbTool').querySelector('span').textContent = '灯泡小人';
  $('bulbTool').setAttribute('aria-label','灯泡小人');
  $('playroom').hidden = false;
  $('roomModes').hidden = false;
  document.querySelector('.build-links').hidden = true;
  $('island').hidden = true;
  $('game').classList.remove('building');
  $('tickle').before($('actor'));
  reviewing = false;
  changeTray(collectionPage());
  stage.arrive();
}

$('bulbTool').onclick = () => {
  if (launching) return;
  if (phase==='build') return builder.bulbTool();
  learnToy('light');
  enterBuild(true,true);
};
$('backRoom').onclick = backRoom;
$('go').onclick = $('openIsland').onclick = () => enterBuild();
$('box').onclick = () => {
  if (launching) return;
  sound.stop();
  $('collection').showModal();
  if (mode === 'listen' && phase === 'action') setMode('listen');
  sound.preload(toys.map(t => t.id));
};
$('collection').onclose = async () => {
  // The child may have collected the requested toy inside the box.
  if (launching || phase !== 'request' || reviewing || !book.found.has(request.id)) return;
  const token = round;
  phase = 'action';
  $('words').textContent = '…';
  await boxVoice;
  if (token === round && !$('collection').open) changeTray(collectionPage());
};
for (const close of document.querySelectorAll('dialog .close')) close.onclick = () => close.closest('dialog').close();
$('earlier').onclick = () => !launching && changeTray(page-1);
$('later').onclick = () => !launching && changeTray(page+1);

for (const toy of toys) {
  const b = document.createElement('button');
  b.className = 'toy';
  b.lang = 'en';
  b.setAttribute('aria-label', toy.name);
  b.dataset.id = toy.id;
  b.style.setProperty('--w', toy.width + '%');
  b.innerHTML = `<span class="item"><img src="${imageOf(toy)}" alt=""></span>
    <span class="label">${toy.name}</span>`;
  const choice = b.cloneNode(true);
  choice.className = 'choice';
  choice.innerHTML = '<img src="' + imageOf(toy) + '" alt=""><span>' + toy.name + '</span>';
  choice.onclick = async () => {
    if (launching) return;
    boxVoice = sound.say(toy);
    collect(toy, choice);
    stage.pop(choice);
    if (launching) {
      round++; // Discard a director turn still running behind the collection.
      await Promise.all([delay(1450), boxVoice]);
      celebrate();
    }
  };
  $('allToys').append(choice);
  b.onclick = () => {
    if (launching) return;
    if (phase === 'action' && mode === 'listen') {
      round++;
      stage.reset();
      for (const other of buttons.values()) other.classList.remove('taken');
      phase = 'request';
    }
    if (phase === 'pick') pick(toy);
    else if (phase === 'request' || phase === 'waiting' || phase === 'complete') perform(toy, b);
  };
  buttons.set(toy, b);
}
$('tickle').onclick = replay;
$('listen').onclick = () => !launching && changeTray(collectionPage(), 'listen');
$('direct').onclick = () => !launching && setMode('direct');
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sound.stop();
});
setupFullscreen();
sound.setup(muted => {
  if (phase === 'build') return builder.refreshSound();
  if ($('collection').open) return;
  syncHints();
  if (!muted && phase === 'request') replay();
});
// Unlocking is permanent for this save. Returning to the room is always optional.
$('game').hidden = false;
if (book.found.size >= UNLOCK) enterBuild(true);
else backRoom();
