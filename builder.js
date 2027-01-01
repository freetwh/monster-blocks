'use strict';

function createBuilder(book, toys) {
  const byId=new Map(toys.map(t=>[t.id,t]));
  const pieces=[
    'red','blue','green','brick','wood','triangle','arch','stairs',
    'door','window','ladder','tree','flower','fence','light','flag',
    'water','bridge','boat','windmill','ball','wheel','rocket','star'
  ];
  const words={...vocabulary,'well-done':['Well done!','完成啦！']};
  for (const m of MISSIONS) words[m.id]=[m.en,m.zh];
  const tool={id:null,turn:0,erase:false,edit:false};
  const world=createWorld($('land'),{tool:()=>tool,tap});
  const islands=book.islands.map(cells=>({cells,past:[],future:[]}));
  let island, lastPlaced;
  let current='build', palettePage=0, recent=[];
  let guide, lastSpoken, wasSaved=true;
  let speaking=Promise.resolve(), wordVersion=0;
  const narrow=matchMedia('(max-width: 550px)');
  const perPage=()=>narrow.matches ? 4 : 8;

  function speak(id) {
    wordVersion++;
    lastSpoken=id;
    const name=words[id]?.[0] || byId.get(id).name;
    speaking=sound.say({name,id});
    stage.nod();
  }
  function explain(id, subtitle, force=false) {
    current=id;
    const [name,zh]=words[id] || [byId.get(id).name,byId.get(id).zh];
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
    if (mission) showGoal(missionProgress(mission,island.cells,added).length);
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
    const retained=new Set(to.map(cellKey));
    for (const b of from) if (!retained.has(cellKey(b))) island.cells.delete(cellKey(b));
    for (const b of to) island.cells.set(cellKey(b),b);
    lastPlaced=placed;
    world.setBlocks(island.cells,placed);
    if (change.view) world.focus(forward ? change.view.after : change.view.before);
    updateHistoryButtons();
    save();
  }
  function edit(before, after, placed,view) {
    const change={before,after,view};
    island.past.push(change);
    if (island.past.length>160) island.past.shift();
    island.future.length=0;
    apply(change,true,placed);
  }
  function historyMove(forward) {
    dismissEdit();
    const source=forward ? island.future : island.past;
    const destination=forward ? island.past : island.future;
    if (!source.length) return;
    const item=source.pop();
    destination.push(item);
    apply(item,forward);
    checkMission();
    sound.effect(forward?290:490,forward?720:140);
    wordVersion++;
    notify(forward?'已重做':'已撤销',750);
  }

  // Edit mode picks one block. A normal long press always removes it directly.
  let selected=null, relocating=false;
  function dismissEdit() {
    if (tool.edit) {
      tool.edit=false;
      markTool();
    }
    selected=null;
    relocating=false;
    $('editBar').hidden=true;
    $('editBar').classList.remove('moving');
    $('dock').hidden=false;
    world.hidePreview();
  }
  function editPiece(block) {
    tool.edit=false;
    markTool();
    selected=block;
    $('selectedIcon').src=imageOf(byId.get(block.id));
    $('dock').hidden=true;
    $('editBar').hidden=false;
    world.highlight([block]);
    sound.effect(330,570);
  }
  $('editMode').onclick=()=>{
    setMoving(false);
    tool.erase=false;
    tool.edit=!tool.edit;
    markTool();
    notify(tool.edit?'点一块积木，移动、复制或转向':'点草地或积木继续搭',1350);
  };
  function setMoving(value) {
    world.setPan(value);
    $('panMode').setAttribute('aria-pressed',value);
  }
  function choose(id,turn=0) {
    dismissEdit();
    setMoving(false);
    tool.id=id;
    tool.turn=turn;
    tool.erase=false;
    lastPlaced=null;
    showPalette(Math.floor(pieces.indexOf(id)/perPage()));
  }
  $('dismissEdit').onclick=dismissEdit;
  $('copyOne').onclick=()=>{
    const {id,turn}=selected;
    choose(id,turn);
    notify('点空格，放下同样的积木',1250);
  };
  $('moveOne').onclick=()=>{
    relocating=true;
    tool.id=selected.id;
    tool.turn=selected.turn;
    showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
    $('editBar').classList.add('moving');
  };
  $('rotateOne').onclick=()=>{
    const turned={...selected,turn:(selected.turn+1)%4};
    if (added.has(selected)) added.add(turned);
    edit([selected],[turned]);
    selected=turned;
    world.highlight([selected]);
    if (!checkMission()) explain('turn','转了 90°',true);
  };
  $('deleteOne').onclick=()=>{
    const original=selected;
    dismissEdit();
    remove(original);
  };
  function remove(block) {
    edit([block],[]);
    sound.effect(340,95);
    explain('off');
    if (mission) checkMission();
  }
  $('panMode').onclick=()=>{
    dismissEdit();
    const moving=$('panMode').getAttribute('aria-pressed')!=='true';
    setMoving(moving);
    notify(moving?'拖动草地，再点四向箭头接着搭':'点草地放积木',1400);
  };
  $('animate').onclick=()=>{
    dismissEdit();
    if (!island.cells.size) return notify('先放几块积木，再点魔法棒');
    world.play();
    sound.effect(360,1080,.28);
    actorCheer();
  };

  // Selecting a mission borrows the teacher's existing bubble. The child
  // can always tap it to hear the whole instruction again.
  let mission=null;
  const added=new Set();
  function finishMission() {
    mission=null;
    added.clear();
    $('teacher').classList.remove('on-task');
    $('tasks').classList.remove('in-progress');
  }
  function showGoal(count) {
    const {id,en,zh,goal,key}=mission;
    current=id;
    clearTimeout(guide);
    $('teacher').classList.add('on-task');
    $('phrase').textContent=en;
    let hint=zh;
    if (goal>1) hint+='  '+count+' / '+goal;
    if (count && key==='bridge') hint='沿桥面再接一段 · 1 / 2';
    if (count && mission.base) hint=key==='boat'?'点水面，把船放上去':key==='roof'?'点积木顶面，放上屋顶':'点积木顶面，放上星星';
    $('meaning').textContent=hint;
    $('announcement').textContent=en+' '+hint;
  }
  function checkMission(placed) {
    if (!mission) return false;
    if (placed) added.add(placed);
    const progress=missionProgress(mission,island.cells,added);
    if (progress.length>=mission.goal) {
      book.completed.add(mission.id);
      save();
      finishMission();
      world.highlight(progress);
      actorCheer();
      stage.pop($('tasks'));
      explain('well-done','完成啦！接着自由搭');
      return true;
    }
    if (mission.base) {
      const next=progress.length ? mission.toy : mission.base;
      if (placed && tool.id!==next) choose(next);
    }
    if (placed && progress.includes(placed)) {
      sound.effect(450,870,.18);
      if (mission.key==='bridge') {
        const step=placed.turn%2;
        world.highlight([-1,1].map(d=>({...placed,x:placed.x+(1-step)*d,z:placed.z+step*d}))
          .filter(b=>validCell(b) && !island.cells.has(cellKey(b))));
      }
    }
    showGoal(progress.length);
    return true;
  }
  function beginMission(item) {
    finishMission();
    mission=item;
    // Leave the colour choice to the child for the listening challenge.
    choose(item.key==='red'?'blue':item.base || item.toy);
    $('tasks').classList.add('in-progress');
    showGoal(0);
    speak(item.id);
    sound.prepare('well-done');
  }
  function openTasks() {
    dismissEdit();
    const free=$('freeBuild');
    $('taskList').replaceChildren();
    for (const item of MISSIONS) {
      const button=document.createElement('button');
      button.dataset.task=item.key;
      button.className='task';
      button.setAttribute('aria-pressed',mission===item);
      button.innerHTML='<img alt="" src="'+imageOf(byId.get(item.toy))+'"><span><b lang="en">'+item.en+'</b><small>'+item.zh+'</small></span>';
      if (book.completed.has(item.id)) button.insertAdjacentHTML('beforeend',icon('i-check'));
      button.onclick=()=>{
        $('taskSheet').close();
        if (item===mission) {checkMission();speak(item.id);}
        else beginMission(item);
      };
      $('taskList').append(button);
    }
    $('taskList').append(free);
    $('taskSheet').showModal();
    sound.preload(MISSIONS.map(m=>m.id));
  }
  $('tasks').onclick=openTasks;
  $('freeBuild').onclick=()=>{
    $('taskSheet').close();
    finishMission();
    setMoving(false);
    explain('build','点一下搭，长按拆下',true);
  };

  function openScenes() {
    dismissEdit();
    const list=$('sceneList');
    if (!list.hasChildNodes()) for (const scene of SCENES) {
      const button=document.createElement('button');
      button.className='scene';
      button.dataset.scene=scene.id;
      button.innerHTML='<img alt="" src="'+assetPath('assets/scenes/'+scene.id+'.webp')+'"><span>'+scene.name+'</span>';
      button.onclick=()=>{
        const before=world.center;
        const pieces=placeScene(scene.cells,island.cells,before);
        $('sceneSheet').close();
        if (!pieces) return notify('挪到空地上再试试');
        const after={x:pieces[0].x-scene.cells[0].x,z:pieces[0].z-scene.cells[0].z};
        finishMission();
        setMoving(false);
        tool.erase=false;
        markTool();
        edit([],pieces,null,{before,after});
        actorCheer();
        explain('build',scene.name+' · 每一块都能改',true);
      };
      list.append(button);
    }
    $('sceneSheet').showModal();
  }
  $('scenes').onclick=openScenes;

  function tap({block,target,sky},longPress) {
    if (sky) {notify('点取景框回到地面');return;}
    if (tool.edit) {
      if (!block) return notify('点一下要编辑的积木');
      return editPiece(block);
    }
    if (tool.erase || (longPress && !selected)) {
      if (!block) {notify('点要拆下来的积木');return;}
      return remove(block);
    }
    if (selected && !relocating) {dismissEdit();return;}
    if (!target) {notify('用双指拖动地图，扩展草地',1300);return;}
    if (!validCell(target) || island.cells.has(cellKey(target))) {
      notify(target.y>=HEIGHT ? '已经搭到最高啦' : '试试另一面吧');
      return;
    }
    // The child can also choose an existing support by touching its top.
    const top=block && target.y===block.y+1 && !relocating;
    if (top && mission?.base && tool.id===mission.base &&
        (mission.base==='water' ? block.id==='water' : towerBlock(block))) choose(mission.toy);
    const b={...target,id:tool.id,turn:tool.turn};
    const source=relocating?selected:null;
    dismissEdit();
    // A piece placed by hand also counts in the toy box. Inserting a whole
    // scene does not mark the rest of its materials as learned.
    book.found.add(b.id);
    edit(source?[source]:[],[b],b);
    sound.effect(150,395,.11,.1,'triangle');
    if (checkMission(b)) return;
    const shape=[];
    const word=describePlacement(island.cells,b,world.horizontal,recent,shape);
    if (shape.length) {
      world.highlight(shape);
      actorCheer();
    }
    if (b.id==='ladder') explain(b.y?'higher':'ladder',b.y>=12?'点取景框回到地面':'点梯子，一节节往上接');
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
    $('editMode').setAttribute('aria-pressed',tool.edit);
    $('turnPiece').disabled=tool.erase || tool.edit;
    for (const el of $('pieces').children) el.setAttribute('aria-pressed',!tool.erase && !tool.edit && el.dataset.id===tool.id);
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
        setMoving(false);
        if (tool.id!==id) tool.turn=0;
        tool.id=id;
        tool.edit=false;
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
        setMoving(false);
        tool.id=id;
        tool.edit=false;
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
    dismissEdit();
    wordVersion++;
    const preview=island.cells.size ? world.snapshot() : null;
    const thumbnailKey='monster-blocks.thumbnail.'+book.index;
    try {
      if (preview) localStorage.setItem(thumbnailKey,preview);
      else localStorage.removeItem(thumbnailKey);
    } catch {}
    $('slots').replaceChildren();
    $('confirmWipe').hidden=true;
    $('wipe').hidden=!island.cells.size;
    const name='积木岛 '+(book.index+1);
    $('wipe').textContent='清空'+name;
    $('wipeQuestion').textContent='确定清空'+name+'？';
    $('saveState').textContent=book.saved ? '已自动保存到本机' : '作品暂时存不下来，请保留这个页面';
    islands.forEach(({cells},index)=>{
      const el=document.createElement('button');
      const active=index===book.index;
      el.className='slot'+(active?' current':'');
      if (active) el.setAttribute('aria-current','true');
      let thumb=active ? preview : null;
      if (!active && cells.size) {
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
      el.insertAdjacentHTML('beforeend','<b>积木岛 '+(index+1)+'</b><small>'+(cells.size ? cells.size+' 块积木' : '空地')+'</small>');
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
    dismissEdit();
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
    if (world.resetView(true)) notify('再点一次取景框看塔顶');
  };
  $('prevPieces').onclick=()=>showPalette(palettePage-1,true);
  $('nextPieces').onclick=()=>showPalette(palettePage+1,true);
  $('turnPiece').onclick=()=>{
    tool.turn=(tool.turn+1)%4;
    if (lastPlaced) {
      const turned={...lastPlaced,turn:tool.turn};
      if (added.has(lastPlaced)) added.add(turned);
      edit([lastPlaced],[turned],turned);
    }
    world.hidePreview();
    if (!checkMission()) explain('turn',(lastPlaced?'转动刚放的积木':'下一块的朝向')+' · '+tool.turn*90+'°',true);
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
    if (island.cells.size) edit([...island.cells.values()],[],null,{before:world.center,after:{x:0,z:0}});
    $('projects').close();
    finishMission();
    world.start(island.cells);
    explain('build','点草地放第一块');
    notify('空地准备好啦，点撤销可恢复');
  };
  narrow.addEventListener('change',()=>{
    if (phase==='build') showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
  });
  document.addEventListener('keydown',e=>{
    if (phase!=='build' || document.querySelector('dialog[open]')) return;
    if (e.key==='Escape') dismissEdit();
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='z') {
      e.preventDefault();
      historyMove(e.shiftKey);
    }
  });

  function enter(skipGreeting) {
    island=islands[book.index];
    lastPlaced=null;
    finishMission();
    dismissEdit();
    setMoving(false);
    if (!pieces.includes(tool.id)) tool.id=pieces[0];
    tool.erase=false;
    world.start(island.cells);
    showPalette(Math.floor(pieces.indexOf(tool.id)/perPage()));
    updateHistoryButtons();
    recent=[];
    refreshSound();
    sound.preload([...Object.keys(vocabulary), ...pieces,'well-done']);
    // A reload or the end of the celebration should not replay the greeting.
    if (skipGreeting) lastSpoken='build';
    explain('build',island.cells.size?'点积木的面，接着搭':'点草地放第一块',!skipGreeting);
    guide=setTimeout(()=>{
      $('meaning').textContent='双指拖动，草地会变大';
      guide=setTimeout(()=>{ $('meaning').textContent='长按积木，直接拆下'; },4800);
    },4500);
  }
  function leave() {
    finishMission();
    dismissEdit();
    clearTimeout(guide);
    clearTimeout(smileTimer);
    wordVersion++;
    world.stop();
  }
  return {enter,leave,refreshSound};
}
