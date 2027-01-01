'use strict';

// Orthographic projection keeps adjacent cells equally sized, even on a small phone.
function createWorld(canvas, handlers) {
  const T = THREE;
  const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true, powerPreference:'low-power'});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-10,10,10,-10,.1,160);
  const make = createToyModels(T);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const light = new T.DirectionalLight(0xfff2d9,2.25);
  light.position.set(-8,15,7);
  light.castShadow = true;
  light.shadow.mapSize.set(1024,1024);
  Object.assign(light.shadow.camera,{left:-10,right:10,top:16,bottom:-10,near:.1,far:50});
  light.shadow.normalBias = .022;
  light.shadow.bias = -.00017;
  scene.add(new T.HemisphereLight(0xfffcf5,0xffdeb8,2.02), light);
  const fill = new T.DirectionalLight(0xfffdf8,.55);
  fill.position.set(5,3,-5);
  scene.add(fill);

  const cube = make('red').children[0].geometry;
  const meadow=createMeadow(T,scene,make);
  scene.fog=new T.Fog(0xc4edff,74,101);
  let panMode=false;
  let anchor={x:0,z:0};

  // Batch the entire player world by toy type. A new placement gets its own brief pop.
  const groups = new Map();
  const glow = new T.InstancedMesh(cube,new T.MeshBasicMaterial({
    color:0xfff69b,transparent:true,opacity:.38,depthWrite:false
  }), 4*HEIGHT);
  glow.visible = false;
  glow.frustumCulled = false;
  let shineAt=0;
  scene.add(glow);
  function highlight(blocks) {
    if (reduced.matches) return;
    shineAt=performance.now();
    glow.count=Math.min(blocks.length,glow.instanceMatrix.count);
    for (let i=0;i<glow.count;i++) glow.setMatrixAt(i,placeMatrix(blocks[i],1.035));
    glow.instanceMatrix.needsUpdate=true;
    glow.visible=true;
    invalidate();
  }
  const bounds = [];
  const dummy = new T.Object3D();
  const ghostMat = new T.MeshBasicMaterial({transparent:true,opacity:.55,vertexColors:true,depthWrite:false});
  const ghost = new T.Mesh(cube,ghostMat);
  const outline = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1,1,1)),
    new T.LineBasicMaterial({color:0xfffee5,transparent:true,opacity:.98}));
  ghost.visible = outline.visible = false;
  scene.add(ghost,outline);
  const erasingMat = new T.MeshBasicMaterial({color:0xff4c24,transparent:true,opacity:.6});
  let cells = new Map(), animation = null, frame = 0, active = false;
  let yaw, pitch, scale;
  let cx = 0, cy = 0, cz = 0, pixel = 1;
  let width = 0, height = 0;
  function placeMatrix(block, size=1) {
    dummy.position.set(block.x,block.y,block.z);
    dummy.scale.set(size,size,size);
    dummy.rotation.y=block.turn*Math.PI/2;
    dummy.updateMatrix();
    return dummy.matrix;
  }
  function setBlocks(list, placed) {
    glow.visible=false;
    cells = list;
    stopMotion();
    let extent=0;
    bounds.length = 0;
    const parts = new Map();
    for (const b of cells.values()) {
      extent=Math.max(extent,Math.abs(b.x),Math.abs(b.z));
      if (!parts.has(b.id)) parts.set(b.id,[]);
      parts.get(b.id).push(b);
      bounds.push({
        b, box:new T.Box3(new T.Vector3(b.x-.5,b.y,b.z-.5),new T.Vector3(b.x+.5,b.y+1,b.z+.5))
      });
    }
    meadow.expand(extent+2);
    for (const group of groups.values()) group.count=0;
    animation = null;
    for (const [id, blocks] of parts) {
      let group = groups.get(id);
      if (!group || group.instanceMatrix.count < blocks.length) {
        if (group) { scene.remove(group); group.dispose(); }
        const {geometry,material}=make(id).children[0];
        group = new T.InstancedMesh(geometry,material,Math.max(16,blocks.length*2));
        group.castShadow = group.receiveShadow = true;
        group.frustumCulled = false;
        scene.add(group);
        groups.set(id,group);
      }
      group.count = blocks.length;
      group.userData.blocks=blocks;
      blocks.forEach((block,i)=>{
        group.setMatrixAt(i,placeMatrix(block));
        if (block===placed && !reduced.matches) animation = {block,group,i,start:performance.now()};
      });
      group.instanceMatrix.needsUpdate=true;
    }
    hidePreview();
    if (placed) {
      anchor={x:placed.x,z:placed.z};
      fitPiece(placed);
      if (!reduced.matches && ['windmill','rocket','boat','ball','wheel','light','star'].includes(placed.id)) play(placed);
    }
    invalidate();
  }

  function updateView() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (width!==w || height!==h) {
      width=w; height=h;
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,2,1800/Math.max(w,h)));
      renderer.setSize(w,h,false);
    }
    const portrait = width < height;
    const middle = portrait ? .485 : .442;
    pixel = Math.min(width/(portrait ? 17 : 19.2), height/(portrait ? 15 : 15.25)) * scale;
    camera.left=-w*.5/pixel;
    camera.right=w*.5/pixel;
    camera.top=h*middle/pixel;
    camera.bottom=h*(middle-1)/pixel;
    camera.position.set(cx+60*Math.cos(pitch)*Math.sin(yaw),cy+60*Math.sin(pitch),cz+60*Math.cos(pitch)*Math.cos(yaw));
    camera.lookAt(cx,cy,cz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    light.target.position.set(cx,cy,cz);
    light.position.set(cx-8,cy+15,cz+7);
    light.target.updateMatrixWorld();
  }

  function fitPiece(b) {
    updateView();
    // Track taller towers as they approach the controls, without jumping after every placement.
    const tip = new T.Vector3(b.x,b.y+1,b.z).project(camera);
    const upper=1-2*($('teacher').getBoundingClientRect().bottom+pixel*.45)/height;
    if (Math.abs(tip.x)>.91) { cx=b.x; cz=b.z; cy=b.y+.3; }
    else if (tip.y>upper) cy+=(tip.y-upper+.09)*height/(2*pixel*Math.cos(pitch));
    else if (tip.y<-.53) cy-=(-.5-tip.y)*height/(2*pixel*Math.cos(pitch));
    cy=Math.max(-2,Math.min(HEIGHT,cy));
  }
  function resetView(toggle=false) {
    const wasHigh=cy>8;
    yaw=.48; pitch=.565; scale=1;
    cx=anchor.x; cz=anchor.z;
    cy=.3;
    updateView();
    // Fit the actual projected corners, including tall structures at the back.
    const upper=$('teacher').getBoundingClientRect().bottom+height*.018;
    const lower=$('dock').getBoundingClientRect().top-height*.01;
    let top=0;
    for (const b of cells.values()) {
      if (Math.max(Math.abs(b.x-cx),Math.abs(b.z-cz))>7) continue;
      const depth=(b.x-cx-.5)*Math.sin(yaw)+(b.z-cz-.5)*Math.cos(yaw);
      top=Math.max(top,(b.y+1)*Math.cos(pitch)-depth*Math.sin(pitch));
    }
    const middle=height*(width < height ? .485 : .442);
    if (top && middle-pixel*(top-cy*Math.cos(pitch)) < upper) {
      const bottom=5.65;
      scale=clamp((lower-upper)/(pixel*(top+bottom)),.62,1);
      cy=(top+(upper-middle)/(pixel*scale))/Math.cos(pitch);
    }
    const ground=toggle && wasHigh && cy>8;
    if (ground) { cy=.3; scale=1; }
    updateView();
    hidePreview();
    invalidate();
    return ground;
  }

  // Motion only changes display matrices. The saved model and picking grid
  // stay put, even if the child edits or changes islands mid-performance.
  let show, rotor;
  const pivot=new T.Matrix4();
  function spinBlades(geometry,angle) {
    const blades=geometry.userData.rotor;
    if (!blades) return;
    const {position,normal}=geometry.attributes;
    rotor ??= {geometry,vertices:position.array.slice(),normals:normal.array.slice()};
    const {x,y,start,end}=blades;
    const c=Math.cos(angle), s=Math.sin(angle);
    for (let i=start;i<end;i++) {
      const j=i*3;
      const px=rotor.vertices[j]-x, py=rotor.vertices[j+1]-y;
      const nx=rotor.normals[j], ny=rotor.normals[j+1];
      position.setXY(i,x+c*px-s*py,y+s*px+c*py);
      normal.setXY(i,c*nx-s*ny,s*nx+c*ny);
    }
    position.needsUpdate=normal.needsUpdate=true;
  }
  function stopMotion() {
    if (!show) return;
    for (const {group,i,b} of show.items) {
      group.setMatrixAt(i,placeMatrix(b));
      group.instanceMatrix.needsUpdate=true;
    }
    if (rotor) spinBlades(rotor.geometry,0);
    show=null;
  }
  function play(one) {
    stopMotion();
    const items=[];
    for (const [id,group] of groups) {
      for(let i=0;i<group.count;i++) {
        const b=group.userData.blocks[i];
        if (one && b!==one) continue;
        const above=cells.has(cellKey({...b,y:b.y+1}));
        if (above && id!=='door' && id!=='windmill') continue;
        const delay=one?0:((b.x+b.z+1000000)%8)*.048;
        items.push({b,i,group,delay});
      }
    }
    if (!items.length) return;
    show={items,start:performance.now(),duration:one?1.55:2.8};
    invalidate();
  }
  function animateToys(now) {
    if (!show) return;
    const age=(now-show.start)/1000;
    if (age>=show.duration+.36) {stopMotion();return;}
    let blades=false;
    for (const {b,i,group,delay} of show.items) {
      const t=clamp((age-delay)/show.duration,0,1);
      const up=Math.sin(t*Math.PI), wave=Math.sin(t*6*Math.PI)*up;
      if (b.id==='windmill') {
        if (!blades) spinBlades(group.geometry,2*Math.PI*(3*t-Math.sin(2*Math.PI*t)*.45));
        blades=true;
        continue;
      }
      const mat=placeMatrix(b);
      if (b.id==='rocket') {
        mat.elements[13]+=up*up*3.35;
        mat.elements[12]+=.09*wave;
      } else if (b.id==='ball') {
        const u=(t*3)%1;
        mat.elements[13]+=4*u*(1-u)*(1.55-.43*Math.floor(t*3));
      } else if (b.id==='boat') {
        mat.elements[13]+=.13*up+.08*wave;
        mat.multiply(pivot.makeRotationZ(.17*wave));
      } else if (b.id==='wheel') {
        mat.multiply(pivot.makeTranslation(0,.5,0)).multiply(pivot.makeRotationZ(-4*Math.PI*t)).multiply(pivot.makeTranslation(0,-.5,0));
      } else if (b.id==='star') {
        mat.elements[13]+=.52*up;
        mat.multiply(pivot.makeRotationY(4*Math.PI*t));
      } else if (b.id==='door') {
        mat.multiply(pivot.makeTranslation(-.45,0,0)).multiply(pivot.makeRotationY(-1.45*up)).multiply(pivot.makeTranslation(.45,0,0));
      } else if (['tree','flower','flag'].includes(b.id)) {
        mat.multiply(pivot.makeRotationZ(wave*.29));
      } else if (b.id==='water') {
        mat.elements[13]+=.04*wave;
      } else {
        const lift=b.id==='light'?.4:.13;
        mat.elements[13]+=lift*Math.abs(wave);
      }
      group.setMatrixAt(i,mat);
      group.instanceMatrix.needsUpdate=true;
    }
    invalidate();
  }

  function render(now) {
    frame = 0;
    if (!active) return;
    updateView();
    if (glow.visible) {
      const t=(now-shineAt)/1200;
      glow.material.opacity=.55*Math.cos(t*6)**2*(1-t);
      if (t>=1) glow.visible=false;
      else invalidate();
    }
    if (animation) {
      const {group,i,block,start}=animation;
      const t=Math.max(0,Math.min(1,(now-start)/250));
      const size=1-.43*(1-t)**3*Math.cos(t*Math.PI*2.9);
      group.setMatrixAt(i,placeMatrix(block,size));
      group.instanceMatrix.needsUpdate=true;
      if (t===1) animation=null;
      else invalidate();
    }
    animateToys(now);
    renderer.render(scene,camera);
  }
  function invalidate() {
    if (active && !frame) frame=requestAnimationFrame(render);
  }

  const caster = new T.Raycaster();
  const ground = new T.Plane(new T.Vector3(0,1,0),0);
  const hit = new T.Vector3();
  function pick(x,y) {
    updateView();
    const rect=canvas.getBoundingClientRect();
    caster.setFromCamera(new T.Vector2((x-rect.left)*2/width-1,1-(y-rect.top)*2/height),camera);
    const ray=caster.ray;
    const visibleDepth=(scene.fog.far-3)**2;
    let block=null, normal, distance=visibleDepth;
    for (const {box,b} of bounds) {
      if (!ray.intersectBox(box,hit)) continue;
      const d=hit.distanceToSquared(ray.origin);
      if (d>=distance) continue;
      distance=d;
      block=b;
      const delta=[hit.x-b.x,hit.y-b.y-.5,hit.z-b.z];
      const axis=delta.map(Math.abs).indexOf(Math.max(...delta.map(Math.abs)));
      normal=delta.map((v,i)=> i===axis ? Math.sign(v) : 0);
    }
    if (block) {
      if (block.id==='ladder' && handlers.tool().id==='ladder') {
        const target={x:block.x,y:block.y+1,z:block.z};
        while(cells.get(cellKey(target))?.id==='ladder') target.y++;
        return {block,target};
      }
      return {block, target:{x:block.x+normal[0], y:block.y+normal[1], z:block.z+normal[2]}};
    }
    if (!ray.intersectPlane(ground,hit)) return {};
    if (hit.distanceToSquared(ray.origin)>=visibleDepth) return {sky:true};
    const target={x:Math.round(hit.x), y:0, z:Math.round(hit.z)};
    return validCell(target) && meadow.contains(target.x,target.z) ? {target} : {};
  }
  function hidePreview() {
    ghost.visible=outline.visible=false;
    invalidate();
  }
  function preview(x,y) {
    const {block,target} = pick(x,y);
    const {id,turn,erase,edit}=handlers.tool();
    const cell=erase || edit ? block : target;
    if (!cell || !validCell(cell) || (!erase && !edit && cells.has(cellKey(cell)))) {
      hidePreview();
      return false;
    }
    ghost.geometry = erase ? cube : make(id).children[0].geometry;
    ghost.material = erase ? erasingMat : ghostMat;
    ghost.position.set(cell.x,cell.y,cell.z);
    ghost.rotation.y=turn*Math.PI/2;
    ghost.scale.setScalar(erase ? 1.02 : 1);
    outline.position.set(cell.x,cell.y+.5,cell.z);
    ghost.visible=!edit;
    outline.visible=true;
    invalidate();
    return true;
  }
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
  function zoom(ratio) {
    scale=clamp(scale*ratio,.32,3.6);
    hidePreview();
  }
  function pan(dx,dy,unit=pixel) {
    const along=dx/unit, depth=dy/(unit*Math.sin(pitch));
    cx=clamp(cx-along*Math.cos(yaw)-depth*Math.sin(yaw),-GRID,GRID);
    cz=clamp(cz+along*Math.sin(yaw)-depth*Math.cos(yaw),-GRID,GRID);
    meadow.expand(Math.max(Math.abs(cx),Math.abs(cz))+8);
    invalidate();
  }
  const pointers=new Map();
  let press, timer, pair;
  function pinch() {
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.max(2,Math.hypot(a.x-b.x,a.y-b.y)),scale,pixel,cx,cz};
  }
  function cancel() {
    clearTimeout(timer);
    pointers.clear();
    press=pair=null;
    hidePreview();
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
    if ((e.pointerType==='mouse' && e.button!==0 && e.button!==2)) return;
    const x=e.clientX, y=e.clientY;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x,y});
    clearTimeout(timer);
    if (pointers.size>1) {
      hidePreview();
      press=null;
      pair=pinch();
      return;
    }
    press={x,y,drag:false,pan:panMode || e.shiftKey || e.button===2};
    if (press.pan) return;
    preview(x,y);
    timer=setTimeout(()=>{
      if (!press || press.drag) return;
      const hit=pick(x,y);
      // Consume the hold so lifting the finger can't place a replacement.
      press=null;
      hidePreview();
      if (hit.block) handlers.tap(hit,true);
    },520);
  });
  canvas.addEventListener('pointermove',e=>{
    const x=e.clientX, y=e.clientY;
    const old=pointers.get(e.pointerId);
    if (!old) {
      if (!panMode && e.pointerType==='mouse' && !pointers.size) preview(x,y);
      return;
    }
    pointers.set(e.pointerId,{x,y});
    if (pair && pointers.size>=2) {
      const current=pinch();
      // Use the gesture start as reference. A pair of touch moves arrives as
      // two separate events and the first can briefly cross a zoom limit.
      scale=clamp(pair.scale*current.dist/pair.dist,.52,3.6);
      cx=pair.cx; cz=pair.cz;
      pan(current.x-pair.x,current.y-pair.y,pair.pixel);
    } else if (press) {
      if (Math.hypot(x-press.x,y-press.y)>6) press.drag=true;
      if (press.drag) {
        clearTimeout(timer);
        hidePreview();
        if (press.pan) pan(x-old.x,y-old.y);
        else {
          yaw-=(x-old.x)*.009;
          pitch=clamp(pitch+(y-old.y)*.008,.42,1.45);
        }
      }
    }
  });
  canvas.addEventListener('pointerup',e=>{
    if (!pointers.has(e.pointerId)) return;
    clearTimeout(timer);
    pointers.delete(e.pointerId);
    if (!pointers.size && press && !press.drag && !press.pan) handlers.tap(pick(press.x,press.y),false);
    press=null;
    pair=pointers.size>=2 ? pinch() : null;
    hidePreview();
  });
  canvas.addEventListener('pointercancel',cancel);
  canvas.addEventListener('pointerleave',hidePreview);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(Math.exp(-e.deltaY*.0017));
  },{passive:false});
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',invalidate);
  document.addEventListener('visibilitychange',invalidate);
  new ResizeObserver(invalidate).observe(canvas);
  canvas.addEventListener('webglcontextrestored', invalidate);

  function snapshot() {
    const output=document.createElement('canvas');
    output.width=288; output.height=180;
    stopMotion();
    const context=output.getContext('2d');
    renderer.render(scene,camera);
    const factor=Math.min(output.width/canvas.width,output.height/canvas.height);
    const w=canvas.width*factor, h=canvas.height*factor;
    context.drawImage(canvas,(288-w)/2,(180-h)/2,w,h);
    return output.toDataURL('image/webp',.75);
  }
  return {
    start(list) {
      cancel(); active=true; meadow.reset(); setBlocks(list);
      const last=bounds[bounds.length-1]?.b;
      anchor=last && Math.max(Math.abs(last.x),Math.abs(last.z))>5 ? {x:last.x,z:last.z} : {x:0,z:0};
      resetView();
    },
    setPan(value) { panMode=value;cancel(); },
    focus(point) {anchor={x:point.x,z:point.z};resetView();},
    get center() {return {x:cx,z:cz};},
    play,
    stop() { active=false; stopMotion(); cancel(); },
    snapshot, setBlocks, zoom, resetView, hidePreview, preview, pick, highlight,
    horizontal:(x,z)=> x*Math.cos(yaw)-z*Math.sin(yaw)
  };
}
