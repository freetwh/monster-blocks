'use strict';

// The builder owns saved edits. This controller only schedules a round,
// dresses the chosen piece and reflects match events in the touch controls.
function createPlay(world,{explain,speak,selectBulb,wear,stopWords,cheer}) {
  const arena=world.arena;
  const teams=[$('teamRed'),$('teamBlue')];
  let timer, dressing, look, gear, side;
  const label=$('bulbTool').querySelector('span');
  function button() {
    const text=timer?'先不打':arena.canPlay?'开打！':'灯泡小人';
    label.textContent=text;
    $('bulbTool').dataset.play=arena.canPlay?'yes':'no';
    $('bulbTool').setAttribute('aria-label',text);
    $('bulbTool').classList.toggle('armed',!!timer);
  }
  function cancel() {
    clearTimeout(timer);
    timer=null;
    button();
  }
  function ready() {
    cancel();
    if (!arena.canPlay) {
      const character=arena.roster.at(-1)?.block.look || 'light';
      explain(lookWord(character),arena.roster.length<2?'再放一个，自动开打':'点小人换一队');
      return;
    }
    const spoken=explain('ready','点小人换造型和装备');
    const pending=timer=setTimeout(async ()=>{
      await spoken;
      if (timer!==pending) return;
      cancel();
      if (!document.hidden && phase==='build' && !$('projects').open && !$('wardrobe').open) start();
    },2550);
    button();
  }
  function bulbTool() {
    if (timer) {
      cancel();
      explain('light','点小人换装备');
    } else if (arena.canPlay) start();
    else selectBulb();
  }
  function drawScore(points) {
    teams.forEach((node,i)=>{
      const score=node.querySelector('.score');
      score.innerHTML=Array.from({length:3},(_,j)=>'<span class="'+(j<points[i]?'got':'')+'">'+icon('i-star')+'</span>').join('');
      score.setAttribute('aria-label',(i?'蓝队':'红队')+points[i]+' 星');
      node.querySelector('.jump').classList.remove('warn');
    });
  }
  function battle(type,team,score) {
    if (type==='warn') {
      teams[team].querySelector('.jump').classList.add('warn');
      sound.effect(480,720,.1,.026);
    } else if (type==='jump') {
      sound.effect(225,1050,.2,.085);
      if (arena.live) explain('jump','跳起来，躲一躲');
    } else if (type==='win') {
      $('duel').classList.add('finished');
      $('againMatch').hidden=false;
      $('pauseMatch').hidden=true;
      explain(team?'blue-wins':'red-wins',undefined,true);
      cheer();
    } else {
      drawScore(score);
      if (type==='hit') sound.effect(340,84,.16,.14,'triangle');
      if (type==='block') sound.effect(1240,590,.24,.09);
      if (type==='dodge') sound.effect(610,1280,.15);
    }
  }
  function start() {
    if (!arena.canPlay) return;
    cancel();
    world.cancel();
    stopWords();
    arena.start();
    $('game').classList.add('fighting');
    $('duel').classList.remove('finished');
    for (const id of ['stopMatch','pauseMatch','duel']) $(id).hidden=false;
    $('againMatch').hidden=true;
    drawScore([0,0]);
    pause(false);
    explain('go','按钮亮时跳起来！',true);
  }
  function stop(silent=false) {
    cancel();
    if (!arena.live) return;
    stopWords();
    arena.end();
    $('game').classList.remove('fighting');
    for (const id of ['stopMatch','pauseMatch','duel','playOn']) $(id).hidden=true;
    if (!silent) explain('light','点小人换装备');
  }
  function pause(value) {
    if (!arena.live || arena.finished) return;
    arena.pause(value);
    if (value) stopWords();
    $('playOn').hidden=!value;
    $('pauseMatch').querySelector('use').setAttribute('href',value?'#i-play':'#i-pause');
    $('pauseMatch').setAttribute('aria-label',value?'继续比赛':'暂停对战');
    teams.forEach(node=>node.querySelector('.jump').disabled=value);
  }
  $('pauseMatch').onclick=()=>pause(!arena.paused);
  $('playOn').onclick=()=>pause(false);
  $('stopMatch').onclick=()=>stop();
  $('againMatch').onclick=start;
  teams.forEach((node,i)=>node.querySelector('.jump').onclick=()=>arena.jump(i));
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && phase==='build') {
      cancel();
      pause(true);
    }
  });

  const wardrobe=$('wardrobe');
  for (const id of LOOKS) {
    const choice=document.createElement('button');
    const word=lookWord(id);
    const name=id==='light'?'Light':vocabulary[word][0].replace('!','');
    choice.dataset.look=id;
    choice.innerHTML='<img alt="" src="'+imageOf({id:'hero-'+id})+'"><span>'+name+'</span>';
    choice.onclick=()=>{
      look=id;
      speak(word);
      updateDress();
    };
    $('lookList').append(choice);
  }
  for (const id of ['',...GEAR]) {
    const choice=document.createElement('button');
    const toy=toys.find(t=>t.id===id);
    choice.dataset.gear=id;
    choice.innerHTML=toy?'<img alt="" src="'+imageOf(toy)+'"><span>'+toy.name+'</span>':icon('i-bulb')+'空手';
    choice.onclick=()=>{
      gear=id;
      if (toy) speak(id);
      updateDress();
    };
    $('gearList').append(choice);
  }
  function updateDress() {
    for (const b of $('lookList').children) b.setAttribute('aria-pressed',b.dataset.look===look);
    for (const b of wardrobe.querySelectorAll('[data-team]')) b.setAttribute('aria-pressed',+b.dataset.team===side);
    for (const b of $('gearList').children) b.setAttribute('aria-pressed',b.dataset.gear===gear);
  }
  for(const b of wardrobe.querySelectorAll('[data-team]')) b.onclick=()=>{
    side=+b.dataset.team;
    updateDress();
    sound.effect(side?390:580,side?880:270);
  };
  function dress(block) {
    cancel();
    stopWords();
    dressing=block;
    look=block.look || 'light';
    side=arena.roster.find(p=>p.block===block)?.team ?? 1;
    gear=block.gear||'';
    updateDress();
    wardrobe.showModal();
  }
  $('wear').onclick=()=>{
    wardrobe.close();
    wear(dressing,side,gear,look);
    ready();
  };
  return {cancel,ready,bulbTool,dress,battle,button,stop};
}
