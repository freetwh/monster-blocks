'use strict';

function createBuilder(book, toys) {
  const byId=new Map(toys.map(t=>[t.id,t]));
  const order=['red','blue','brick','triangle','window','door','wood','ladder','tree','flower','light','flag','wheel','star','rocket','ball'];
  const tool={id:null,turn:0,erase:false};
  const world=createWorld($('land'),{tool:()=>tool,tap});
  const islands=book.islands.map(cells=>({cells,past:[],future:[]}));
  let island, pieces, lastPlaced;
  let current='build', palettePage=0, recent=[];
  let guide, lastSpoken, wasSaved=true;
  let speaking=Promise.resolve(), wordVersion=0;
  const narrow=matchMedia('(max-width: 550px)');
  const perPage=()=>narrow.matches ? 4 : 8;

  function speak(id) {
    wordVersion++;
    lastSpoken=id;
    const name=vocabulary[id]?.[0] || byId.get(id).name;
    speaking=sound.say({name,id});
    stage.nod();
  }
  function explain(id, subtitle, force=false) {
    current=id;
    const [name,zh]=vocabulary[id] || [byId.get(id).name,byId.get(id).zh];
    $('phrase').textContent=name;
    $('meaning').textContent=subtitle || zh;
    $('announcement').textContent=name;
    const version=++wordVersion;
    if (force) speak(id);
    else if (id!==lastSpoken && !sound.muted && !document.hidden) {
      // Finish the previous word, then read just the most recent move.
      sound.prepare(id);
      speaking.then(()=>{
        if (version===wordVersion && !document.hidden) speak(id);
      });
    }
    recent=[id,...recent.slice(0,2)];
    clearTimeout(guide);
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
    for (const b of from) island.cells.delete(cellKey(b));
    for (const b of to) island.cells.set(cellKey(b),b);
    lastPlaced=placed;
    world.setBlocks(island.cells,placed);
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

  function tap({block,target},longPress) {
    if (tool.erase || longPress) {
      if (!block) { notify('点要拆下来的积木'); return; }
      edit([block],[]);
      sound.effect(340,95);
      explain('off');
      return;
    }
    if (!target) return;
    if (!validCell(target) || island.cells.has(cellKey(target))) {
      notify(target.y>=HEIGHT ? '已经搭到最高啦' : '试试另一面吧');
      return;
    }
    const b={...target,id:tool.id,turn:tool.turn};
    edit([], [b], b);
    const shape=[];
    const word=describePlacement(island.cells,b,world.horizontal,recent,shape);
    if (shape.length) {
      world.highlight(shape);
      actorCheer();
    }
    sound.effect(150,395,.11,.1,'triangle');
    explain(word);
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
        tool.id=id;
        tool.erase=false;
        lastPlaced=null;
        markTool();
        drag.token=button.querySelector('img').cloneNode();
        drag.token.className='flying drag-piece';
        $('island').append(drag.token);
      }
      drag.token.style.left=x+'px';
      drag.token.style.top=y+'px';
      drag.token.hidden=world.preview(x,y);
    });
    button.addEventListener('pointerup',event=>{
      if (drag?.token && event.isPrimary) {
        const {clientX:x,clientY:y}=event;
        // Ignore the synthetic click that follows pointerup after a drop.
        const blockClick=e=>e.stopImmediatePropagation();
        button.addEventListener('click',blockClick,{once:true,capture:true});
        setTimeout(()=>button.removeEventListener('click',blockClick,true),160);
        if (document.elementFromPoint(x,y)===$('land')) tap(world.pick(x,y),false);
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
      button.innerHTML='<img src="'+imageOf(toy)+'" alt="">';
      allowDrag(button,id);
      button.onclick=()=>{
        tool.id=id;
        tool.erase=false;
        tool.turn=0;
        lastPlaced=null;
        markTool();
        explain(id,undefined,true);
        stage.pop(button);
      };
      $('pieces').append(button);
    }
    if (selectFirst) $('pieces').firstElementChild.click();
    else markTool();
  }

  function showGallery() {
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
    tool.erase=!tool.erase;
    lastPlaced=null;
    markTool();
    if (tool.erase) explain('off','点积木拆除，再点橡皮退出',true);
    else explain(tool.id,'点草地或积木继续搭',true);
  };
  $('closer').onclick=()=>world.zoom(1.27);
  $('farther').onclick=()=>world.zoom(1/1.27);
  $('resetView').onclick=()=>world.resetView();
  $('prevPieces').onclick=()=>showPalette(palettePage-1,true);
  $('nextPieces').onclick=()=>showPalette(palettePage+1,true);
  $('turnPiece').onclick=()=>{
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
    if (phase==='build') showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
  });
  document.addEventListener('keydown',e=>{
    if (phase!=='build' || $('projects').open) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='z') {
      e.preventDefault();
      historyMove(e.shiftKey);
    }
  });

  function enter(skipGreeting) {
    island=islands[book.index];
    lastPlaced=null;
    pieces=order.filter(id=>book.found.has(id));
    if (!pieces.includes(tool.id)) tool.id=pieces[0];
    tool.erase=false;
    world.start(island.cells);
    showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
    updateHistoryButtons();
    recent=[];
    refreshSound();
    sound.preload([...Object.keys(vocabulary), ...pieces]);
    // A reload or the end of the celebration should not replay the greeting.
    if (skipGreeting) lastSpoken='build';
    explain('build',island.cells.size?'点积木的面，接着搭':'点草地放第一块',!skipGreeting);
    guide=setTimeout(()=>{
      $('meaning').textContent='滑动转视角，双指缩放';
      guide=setTimeout(()=>{ $('meaning').textContent='点积木拼接，长按拆除'; },4800);
    },4500);
  }
  function leave() {
    clearTimeout(guide);
    clearTimeout(smileTimer);
    wordVersion++;
    world.stop();
  }
  return {enter,leave,refreshSound};
}
