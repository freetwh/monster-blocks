'use strict';

const toys = [
  { id: 'red',    name: 'Red block',  width: 68 },
  { id: 'blue',   name: 'Blue block', width: 78 },
  { id: 'star',   name: 'Star',       width: 72 },
  { id: 'ball',   name: 'Ball',       width: 67 },
  { id: 'wheel',  name: 'Wheel',      width: 70 },
  { id: 'rocket', name: 'Rocket',     width: 65 }
];
const $ = id => document.getElementById(id);
const icon = id => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>';
const assetPath = path => window.embeddedFiles?.[path] || path;
const imageOf = toy => assetPath('assets/toys/' + toy.id + '.webp');
const stage = createStage();
const buttons = new Map();
let mode = 'listen';
let phase = 'request';
let request = toys[0];
let handoff = true;
let selected = null;
let next = [];
let round = 0;

function shuffle(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function nextRequest() {
  // Cover every toy once per cycle without repeating at a cycle boundary.
  if (!next.length) {
    next = shuffle(toys);
    if (next[0] === request) next.push(next.shift());
  }
  request = next.shift();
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
  if (phase === 'action') return;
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

function showRequest() {
  phase = 'request';
  message(`<button class="request">
    <span lang="en"><span class="line">${colored(request)},</span>please!</span>
    <span class="replay">${icon('volume')}</span></button>`, request.name + ', please!');
  $('words').firstElementChild.onclick = replay;
  syncHints();
  sound.say(request, true);
}

function showPick(first = false) {
  phase = 'pick';
  selected = null;
  $('tickle').setAttribute('aria-label', '逗逗豆豆');
  const title = first ? '轮到你当导演啦！' : '小导演，挑一个！';
  message(`<div class="director-msg"><div class="title">${icon('clap')}${title}</div>
    <small>点个玩具，让大人猜英文</small></div>`, title + '点个玩具，让大人猜英文');
}

function setMode(value, first = false) {
  round++;
  mode = value;
  if (mode === 'direct') handoff = false;
  stage.reset();
  sound.stop();
  selected = null;
  $('listen').setAttribute('aria-pressed', mode === 'listen');
  $('direct').setAttribute('aria-pressed', mode === 'direct');
  $('answers').hidden = true;
  $('tray').hidden = false;
  $('tray').classList.toggle('choosing', mode === 'direct');
  for (const b of buttons.values()) b.classList.remove('taken');
  control(true);
  if (mode === 'listen') showRequest();
  else showPick(first);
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
  source.classList.add('taken');
  await stage.catchToy(toy, source.querySelector('img'));
  if (token !== round) return;
  $('tray').hidden = true;
  $('answers').hidden = false;
  $('answers').replaceChildren();
  const others = shuffle(toys.filter(t => t !== toy)).slice(0, 2);
  for (const answer of shuffle([toy, ...others])) {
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
  if (phase === 'action') return;
  const token = ++round;
  const correct = toy === (mode === 'listen' ? request : selected);
  const fromTable = mode === 'listen';
  phase = 'action';
  control(false);
  if (fromTable) button.classList.add('taken');
  else if (!correct) button.classList.add('tried');
  sound.say(toy);
  const reply = correct ? (fromTable ? '谢谢你！' : '猜对啦！') : '';
  const mark = !fromTable && !correct ? '?' : '!';
  message(`<div class="response"><span lang="en">${colored(toy)}${mark}</span>
    ${reply ? '<small>' + reply + '</small>' : ''}</div>`, toy.name + mark + reply);
  await stage.act(toy, fromTable ? button.querySelector('img') : button, correct);
  if (token !== round) return;
  stage.reset();
  if (fromTable) {
    if (correct) nextRequest();
    setMode(correct && handoff ? 'direct' : 'listen', true);
  } else if (correct) {
    setMode('direct');
  } else {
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

for (const toy of toys) {
  const b = document.createElement('button');
  b.className = 'toy';
  b.lang = 'en';
  b.setAttribute('aria-label', toy.name);
  b.dataset.id = toy.id;
  b.style.setProperty('--w', toy.width + '%');
  b.innerHTML = `<span class="item"><img src="${imageOf(toy)}" alt=""></span>
    <span class="label">${toy.name}</span>`;
  b.onclick = () => {
    if (phase === 'pick') pick(toy);
    else if (phase === 'request') perform(toy, b);
  };
  buttons.set(toy, b);
  $('tray').append(b);
}
$('tickle').onclick = replay;
$('listen').onclick = () => setMode('listen');
$('direct').onclick = () => setMode('direct');
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sound.stop();
});
next = shuffle(toys.slice(1));
setupFullscreen();
sound.setup(muted => {
  syncHints();
  if (!muted && phase === 'request') replay();
});
setMode('listen');
stage.arrive();
