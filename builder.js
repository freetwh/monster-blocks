'use strict';

function createBuilder(book, toys) {
  const byId=new Map(toys.map(t=>[t.id,t]));
  const order=['red','blue','brick','triangle','window','door','wood','ladder','tree','flower','light','flag','wheel','star','rocket','ball',...GEAR];
  const tool={id:null,turn:0,erase:false};
  const world=createWorld($('land'),{tool:()=>tool,tap,battle:(...args)=>play.battle(...args)});
  const play=createPlay(world,{explain,speak,selectBulb,wear,stopWords,cheer:actorCheer});
  let moving=false, nextGear, nextLook='light';
  const islands=book.islands.map(cells=>({cells,past:[],future:[]}));
  let island, pieces, lastPlaced;
  let current='build', palettePage=0, recent=[];
  let guide, lastSpoken, wasSaved=true;
  let speaking=Promise.resolve(), wordVersion=0;
  const narrow=matchMedia('(max-width: 550px)');
  const perPage=()=>narrow.matches ? 4 : 8;

  function stopWords() {
    clearTimeout(guide);
    wordVersion++;
    sound.stop();
  }
  function speak(id) {
    wordVersion++;
    lastSpoken=id;
    const name=vocabulary[id]?.[0] || byId.get(id).name;
    speaking=sound.say({name,id});
    stage.nod();
    return speaking;
  }
  function explain(id, subtitle, force=false) {
    current=id;
    const [name,zh]=vocabulary[id] || [byId.get(id).name,byId.get(id).zh];
    $('phrase').textContent=name;
    $('meaning').textContent=subtitle || zh;
    $('announcement').textContent=name;
    const version=++wordVersion;
    let done=speaking;
    if (force) done=speak(id);
    else if (id!==lastSpoken && !sound.muted && !document.hidden) {
      // Finish the previous word, then read just the most recent move.
      sound.prepare(id);
      done=speaking.then(()=>{
        if (version===wordVersion && !document.hidden) return speak(id);
      });
    }
    recent=[id,...recent.slice(0,2)];
    clearTimeout(guide);
    return done;
  }
  function refreshSound() {
    if (sound.muted) wordVersion++;
    $('teacher').querySelector(':scope > svg use').setAttribute('href',sound.muted?'#mute':'#volume');
  }
  function save() {
    const saved=book.save();
    if (!saved && wasSaved) notify('作品暂时存不下来，请先保留这个页面');
    wasSaved=saved;
  }
  function updateHistoryButtons() {
    $('undo').disabled=!island.past.length;
    $('redo').disabled=!island.future.length;
  }
  function apply(change,forward,placed) {
    const from=forward ? change.before : change.after;
    const to=forward ? change.after : change.before;
    // Replacing a piece in place preserves its position in the play order.
    const kept=new Set(to.map(cellKey));
    for (const b of from) if (!kept.has(cellKey(b))) island.cells.delete(cellKey(b));
    for (const b of to) island.cells.set(cellKey(b),b);
    lastPlaced=placed;
    world.setBlocks(island.cells,placed);
    play.cancel();
    updateHistoryButtons();
    save();
  }
  function edit(before, after, placed) {
    const change={before,after};
    island.past.push(change);
    if (island.past.length>160) island.past.shift();
    island.future.length=0;
    apply(change,true,placed);
  }
  function historyMove(forward) {
    if (world.arena.live || $('wardrobe').open) return;
    const source=forward ? island.future : island.past;
    const destination=forward ? island.past : island.future;
    if (!source.length) return;
    const item=source.pop();
    destination.push(item);
    apply(item,forward);
    sound.effect(forward?290:490,forward?720:140);
    wordVersion++;
    notify(forward?'已重做':'已撤销',750);
  }

  function setMoving(value) {
    moving=value;
    world.setPan(value);
    $('panMode').setAttribute('aria-pressed',value);
  }
  $('panMode').onclick=()=>{
    play.cancel();
    setMoving(!moving);
    notify(moving?'拖动地图，再点一次继续搭':'点草地放积木',1250);
  };
  function refreshPieces() {
    pieces=order.filter(id=>book.found.has(id) && (book.found.size>=UNLOCK || id==='light' || GEAR.includes(id)));
    $('island').classList.toggle('practice',book.found.size<UNLOCK);
    $('gallery').hidden=book.found.size<UNLOCK;
    $('prevPieces').hidden=$('nextPieces').hidden=pieces.length<=perPage();
  }
  function selectBulb() {
    learnToy('light');
    refreshPieces();
    setMoving(false);
    nextLook='light';
    tool.id='light'; tool.turn=0; tool.erase=false;
    lastPlaced=null;
    showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
    explain('light',bulbHint(),true);
  }
  function bulbHint() {
    const {canPlay,roster}=world.arena;
    if (canPlay) return '点小人换装，点开打比赛';
    if (roster.length>1) return '点小人，换一队';
    return roster.length?'再放一个，自动开打':'点两块草地，摆小人';
  }
  function wear(block,team,gear,look=block.look) {
    const dressed={...block,team};
    if (look && look!=='light') dressed.look=look;
    else delete dressed.look;
    if (gear) {
      learnToy(gear);
      dressed.gear=gear;
    } else delete dressed.gear;
    nextGear=gear;
    edit([block],[dressed],dressed);
    refreshPieces();
    showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
  }
  function tap({block,target,friend,water,hero,sky},longPress,drag=false) {
    if (world.arena.live) return;
    if (sky) { notify('点右边的取景框回到地面'); return; }
    if (friend && !tool.erase && !longPress) {
      play.cancel();
      world.greet(friend);
      const id=friend.actor?lookWord(friend.id):friend.id;
      if (friend.actor && LOOKS.includes(friend.id) && tool.id==='light') {
        nextLook=friend.id;
        showPalette(palettePage);
        explain(id,'点草地摆一个'+vocabulary[id][1],true);
      } else explain(id,'',true);
      return;
    }
    if (tool.erase || longPress) {
      if (!block) { notify('点要拆下来的积木'); return; }
      edit([block],[]);
      sound.effect(340,95);
      explain('off');
      return;
    }
    if (hero && GEAR.includes(tool.id)) {
      wear(block,world.arena.roster.find(p=>p.block===block)?.team ?? 1,tool.id);
      sound.effect(420,960);
      play.ready();
      return;
    }
    if (hero && !drag) return play.dress(block);
    if (!target) return;
    if (!validCell(target) || island.cells.has(cellKey(target))) {
      notify(target.y>=HEIGHT ? '已经搭到最高啦' : '试试另一面吧');
      return;
    }
    const b={...target,id:tool.id,turn:tool.turn};
    if (b.id==='light') {
      if (nextLook!=='light') b.look=nextLook;
      const roster=world.arena.roster;
      const blue=roster.filter(p=>p.team===1).length;
      b.team=blue*2<=roster.length?1:0;
      const choices=[...book.found].filter(id=>GEAR.includes(id));
      const gear=nextGear ?? (choices.length && choices[roster.length%choices.length]);
      if (gear) b.gear=gear;
    }
    edit([], [b], b);
    if (b.id==='light') {
      sound.effect(320,1040,.14);
      if (!world.arena.roster.some(p=>p.block===b)) {
        notify('上面留空，灯泡就会变成小人');
        return;
      }
      play.ready();
      return;
    }
    const shape=[];
    const word=describePlacement(island.cells,b,world.horizontal,recent,shape);
    if (shape.length) {
      world.highlight(shape);
      actorCheer();
    }
    sound.effect(150,395,.11,.1,'triangle');
    if (water) explain('river','小河上可以搭桥');
    else if (b.id==='ladder') explain(b.y?'higher':'ladder',b.y>=12?'点取景框回到地面':'点梯子，接着往上搭');
    else explain(word);
  }

  let smileTimer;
  function actorCheer() {
    clearTimeout(smileTimer);
    $('actor').classList.add('happy');
    smileTimer=setTimeout(()=>$('actor').classList.remove('happy'),950);
  }

  function markTool() {
    world.hidePreview();
    $('eraser').setAttribute('aria-pressed',tool.erase);
    $('turnPiece').disabled=tool.erase;
    for (const el of $('pieces').children) el.setAttribute('aria-pressed',!tool.erase && el.dataset.id===tool.id);
  }
  function allowDrag(button, id) {
    let drag;
    function finish() {
      if (drag?.token) drag.token.remove();
      drag=null;
      world.hidePreview();
    }
    button.addEventListener('pointerdown',event=>{
      if (!event.isPrimary || event.button!==0) return;
      button.setPointerCapture(event.pointerId);
      drag={x:event.clientX,y:event.clientY};
    });
    button.addEventListener('pointermove',event=>{
      if (!drag || !event.isPrimary) return;
      const x=event.clientX,y=event.clientY;
      if (!drag.token && Math.hypot(x-drag.x,y-drag.y)<9) return;
      if (!drag.token) {
        if (tool.id!==id) tool.turn=0;
        play.cancel();
        setMoving(false);
        tool.id=id;
        if (GEAR.includes(id)) nextGear=id;
        tool.erase=false;
        lastPlaced=null;
        markTool();
        drag.token=button.querySelector('img').cloneNode();
        drag.token.className='flying drag-piece';
        $('island').append(drag.token);
      }
      drag.token.style.left=x+'px';
      drag.token.style.top=y+'px';
      drag.token.hidden=world.preview(x,y,true);
    });
    button.addEventListener('pointerup',event=>{
      if (drag?.token && event.isPrimary) {
        const {clientX:x,clientY:y}=event;
        // Ignore the synthetic click that follows pointerup after a drop.
        const blockClick=e=>e.stopImmediatePropagation();
        button.addEventListener('click',blockClick,{once:true,capture:true});
        setTimeout(()=>button.removeEventListener('click',blockClick,true),160);
        if (document.elementFromPoint(x,y)===$('land')) tap(world.pick(x,y),false,true);
      }
      finish();
    });
    button.addEventListener('lostpointercapture',finish);
    button.addEventListener('pointercancel',finish);
  }

  function showPalette(page, selectFirst=false) {
    const count=perPage();
    const pages=Math.ceil(pieces.length/count);
    palettePage=(page+pages)%pages;
    $('pieces').replaceChildren();
    for (const id of pieces.slice(palettePage*count,palettePage*count+count)) {
      const toy=byId.get(id);
      const button=document.createElement('button');
      button.className='piece';
      button.dataset.id=id;
      button.setAttribute('aria-label',toy.name);
      button.title=toy.name;
      const preview=id==='light' && nextLook!=='light' ? {id:'hero-'+nextLook} : toy;
      button.innerHTML='<img src="'+imageOf(preview)+'" alt="">';
      allowDrag(button,id);
      button.onclick=()=>{
        play.cancel();
        setMoving(false);
        tool.id=id;
        if (id==='light') {
          nextLook='light';
          button.querySelector('img').src=imageOf(toy);
        }
        if (GEAR.includes(id)) nextGear=id;
        tool.erase=false;
        tool.turn=0;
        lastPlaced=null;
        markTool();
        const hint=GEAR.includes(id)?'点小人，给它装备':id==='light'?bulbHint():id==='ladder'?'点梯子往上接':undefined;
        explain(id,hint,true);
        stage.pop(button);
      };
      $('pieces').append(button);
    }
    if (selectFirst) $('pieces').firstElementChild.click();
    else markTool();
  }

  function showGallery() {
    play.cancel();
    wordVersion++;
    const preview=world.snapshot();
    try { localStorage.setItem('monster-blocks.thumbnail.'+book.index,preview); } catch {}
    $('slots').replaceChildren();
    $('confirmWipe').hidden=true;
    $('wipe').hidden=!island.cells.size;
    $('saveState').textContent=book.saved ? '作品已自动保存在这台设备上' : '作品暂时存不下来，请保留这个页面';
    islands.forEach(({cells},index)=>{
      const el=document.createElement('button');
      const active=index===book.index;
      el.className='slot'+(active?' current':'');
      let thumb=active ? preview : null;
      if (!active) {
        try { thumb=localStorage.getItem('monster-blocks.thumbnail.'+index); } catch {}
      }
      const frame=document.createElement('span');
      frame.className='thumbnail';
      if (cells.size && thumb?.startsWith('data:image/')) {
        const img=new Image();
        img.src=thumb;
        img.alt='';
        frame.append(img);
      } else frame.innerHTML=icon(cells.size ? 'i-cube' : 'i-plus');
      el.append(frame);
      el.insertAdjacentHTML('beforeend','<b>积木岛 '+(index+1)+'</b><small>'+(active?'当前 · ':'')+(cells.size ? cells.size+' 块积木' : '空地')+'</small>');
      el.onclick=()=>{
        $('projects').close();
        if (active) return;
        book.index=index;
        enter(false);
        save();
      };
      $('slots').append(el);
    });
    $('projects').showModal();
  }

  $('teacher').onclick=()=>{
    if (!sound.muted) speak(current);
    else stage.nod();
  };
  $('undo').onclick=()=>historyMove(false);
  $('redo').onclick=()=>historyMove(true);
  $('eraser').onclick=()=>{
    play.cancel();
    setMoving(false);
    tool.erase=!tool.erase;
    lastPlaced=null;
    markTool();
    if (tool.erase) explain('off','点积木拆除，再点橡皮退出',true);
    else explain(tool.id,'点草地或积木继续搭',true);
  };
  $('closer').onclick=()=>world.zoom(1.27);
  $('farther').onclick=()=>world.zoom(1/1.27);
  $('resetView').onclick=()=>{
    setMoving(false);
    if (world.resetView(true)) notify('回到地面啦，再点一次看塔顶');
  };
  $('prevPieces').onclick=()=>showPalette(palettePage-1,true);
  $('nextPieces').onclick=()=>showPalette(palettePage+1,true);
  $('turnPiece').onclick=()=>{
    play.cancel();
    tool.turn=(tool.turn+1)%4;
    if (lastPlaced) {
      const turned={...lastPlaced,turn:tool.turn};
      edit([lastPlaced],[turned],turned);
    }
    world.hidePreview();
    explain('turn',(lastPlaced?'转动刚放的积木':'下一块的朝向')+' · '+tool.turn*90+'°',true);
  };
  $('gallery').onclick=showGallery;
  $('wipe').onclick=()=>{
    $('wipe').hidden=true;
    $('confirmWipe').hidden=false;
  };
  $('cancelWipe').onclick=()=>{
    $('wipe').hidden=false;
    $('confirmWipe').hidden=true;
  };
  $('doWipe').onclick=()=>{
    if (island.cells.size) edit([...island.cells.values()],[]);
    $('projects').close();
    world.resetView();
    notify('空地准备好啦，点撤销可恢复');
  };
  narrow.addEventListener('change',()=>{
    if (phase==='build') {refreshPieces(); showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));}
  });
  document.addEventListener('keydown',e=>{
    if (phase!=='build' || $('projects').open) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='z') {
      e.preventDefault();
      historyMove(e.shiftKey);
    }
  });

  function enter(skipGreeting,withBulb=false) {
    play.stop(true);
    nextGear=undefined;
    nextLook='light';
    setMoving(false);
    island=islands[book.index];
    lastPlaced=null;
    refreshPieces();
    if (!pieces.includes(tool.id)) tool.id=pieces[0];
    tool.erase=false;
    world.start(island.cells);
    play.button();
    showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
    updateHistoryButtons();
    recent=[];
    refreshSound();
    sound.preload(['ready','go','jump',...pieces,...Object.keys(vocabulary)]);
    if (withBulb) return selectBulb();
    // A reload or the end of the celebration should not replay the greeting.
    if (skipGreeting) lastSpoken='build';
    explain('build',island.cells.size?'点积木的面，接着搭':'点草地放第一块',!skipGreeting);
    guide=setTimeout(()=>{
      $('meaning').textContent='双指移动地图或缩放';
      guide=setTimeout(()=>{ $('meaning').textContent='点积木拼接，长按拆除'; },4800);
    },4500);
  }
  function leave() {
    play.stop(true);
    clearTimeout(guide);
    clearTimeout(smileTimer);
    wordVersion++;
    world.stop();
  }
  return {enter,leave,refreshSound,bulbTool:play.bulbTool};
}
