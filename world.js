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

  // A small illustrated garden borders the playable square. Decoration never intercepts taps.
  const cube = make('red').children[0].geometry;
  function batch(geometry, rows, material = new T.MeshStandardMaterial({roughness:.78})) {
    const mesh = new T.InstancedMesh(geometry,material,rows.length);
    const dummy = new T.Object3D();
    rows.forEach(([x,y,z,sx,sy,sz,color,angle=0],i) => {
      dummy.position.set(x,y,z);
      dummy.rotation.y=angle;
      dummy.scale.set(sx,sy,sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,new T.Color(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  const boxes = [
    [0,-1.38,0,11.92,.74,11.92,0x9c552c],
    [0,-1.15,0,12.22,.77,12.22,0xe59648],
    [0,-.76,0,12.24,.38,12.24,0xffbd57],
    [0,-.64,0,12.43,.48,12.43,0x55a535],
    [0,-.42,0,12.45,.34,12.45,0x77c844]
  ];
  for (let x=-GRID;x<=GRID;x++) for (let z=-GRID;z<=GRID;z++) {
    boxes.push([x,-.17,z,.997,.17,.997,(x+z)%2 ? 0xa3d958 : 0xb0e467]);
  }
  let seed = 3207;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  const bushes = [];
  function decorate(id,x,z,size,angle) {
    const toy = make(id);
    toy.scale.setScalar(size);
    toy.position.set(x,-.1,z);
    toy.rotation.y=angle;
    scene.add(toy);
  }
  for (const [x,z,h] of [[-5.78,-4.35,1.47],[-5.8,-3.38,.87],[5.7,-5.7,1.5],[4.8,-5.82,1.02]]) {
    decorate('tree',x,z,h,random()*Math.PI);
  }
  for (let side=0;side<4;side++) {
    const swap = side%2;
    const rim = (side<2 ? -1 : 1)*5.83;
    const position=(d,r)=>swap ? [r,d] : [d,r];
    for (let i=0;i<20;i++) {
      const d = (random()-.5)*11.6;
      const [x,z]=position(d,rim+(random()-.5)*.36);
      const r = .065 + random()*.17;
      bushes.push([x,-.067,z,r*1.12,r*(random()+.61),r,[0x4eae40,0x6ac32e,0x9fdd39,0xd4eb50][i%4]]);
      if (i%5===2) decorate('flower',x,z,.42+random()*.24,random()*1.6-.3);
    }
    if (side<2) {
      const mid=side ? 1.72 : -2.45;
      for (let i=-2; i<=2; i++) {
        const [x,z]=position(mid+i*.58,rim);
        boxes.push([x,-.13,z,.21,.7,.21,0xffdf93]);
      }
      for (const h of [.05,.31]) {
        const [x,z]=position(mid,rim);
        boxes.push([x,h,z,swap ? .11:2.92,.13,swap?2.92:.11,0xfff0b3]);
      }
    }
    for (let i=0; i<18; i++) {
      const d=(random()-.5)*11.3;
      const [x,z]=position(d, Math.sign(rim)*6.1);
      boxes.push([x,-1.05+random()*.24,z,swap ? .06:.22+random()*.27,.055+random()*.1,swap ? .25+random()*.2:.06, i%2 ? 0xce7738:0xffb559]);
    }
  }
  batch(cube,boxes);
  batch(new T.SphereGeometry(1,9,7),bushes);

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
    glow.count=blocks.length;
    for (const [i,b] of blocks.entries()) glow.setMatrixAt(i,placeMatrix(b,1.035));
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
    bounds.length = 0;
    const parts = new Map();
    for (const b of cells.values()) {
      if (!parts.has(b.id)) parts.set(b.id,[]);
      parts.get(b.id).push(b);
      bounds.push({
        b, box:new T.Box3(new T.Vector3(b.x-.5,b.y,b.z-.5),new T.Vector3(b.x+.5,b.y+1,b.z+.5))
      });
    }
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
      blocks.forEach((block,i)=>{
        group.setMatrixAt(i,placeMatrix(block));
        if (block===placed && !reduced.matches) animation = {block,group,i,start:performance.now()};
      });
      group.instanceMatrix.needsUpdate=true;
    }
    hidePreview();
    if (placed) fitPiece(placed);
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
  }

  function fitPiece(b) {
    updateView();
    // Track taller towers as they approach the controls, without jumping after every placement.
    const tip = new T.Vector3(b.x,b.y+1,b.z).project(camera);
    const upper=1-2*($('teacher').getBoundingClientRect().bottom+pixel*.45)/height;
    if (tip.y>upper) cy+=(tip.y-upper+.09)*height/(2*pixel*Math.cos(pitch));
    else if (tip.y<-.53) cy-=(-.5-tip.y)*height/(2*pixel*Math.cos(pitch));
    cy=Math.max(-2,Math.min(HEIGHT,cy));
  }
  function resetView() {
    yaw=.48; pitch=.565; scale=1;
    cx=cz=0; cy=.3;
    updateView();
    // Fit the actual projected corners, including tall structures at the back.
    const upper=$('teacher').getBoundingClientRect().bottom+height*.018;
    const lower=$('dock').getBoundingClientRect().top-height*.01;
    let top=0;
    for (const b of cells.values()) {
      const depth=(b.x-.5)*Math.sin(yaw)+(b.z-.5)*Math.cos(yaw);
      top=Math.max(top,(b.y+1)*Math.cos(pitch)-depth*Math.sin(pitch));
    }
    const middle=height*(width < height ? .485 : .442);
    if (top && middle-pixel*(top-cy*Math.cos(pitch)) < upper) {
      const bottom=5.65;
      scale=Math.min(1,(lower-upper)/(pixel*(top+bottom)));
      cy=(top+(upper-middle)/(pixel*scale))/Math.cos(pitch);
    }
    hidePreview();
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
    let block=null, normal, distance=Infinity;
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
      return {block, target:{x:block.x+normal[0], y:block.y+normal[1], z:block.z+normal[2]}};
    }
    if (!ray.intersectPlane(ground,hit)) return {};
    const target={x:Math.round(hit.x), y:0, z:Math.round(hit.z)};
    return validCell(target) ? {target} : {};
  }
  function hidePreview() {
    ghost.visible=outline.visible=false;
    invalidate();
  }
  function preview(x,y) {
    const {block,target} = pick(x,y);
    const {id,turn,erase}=handlers.tool();
    const cell=erase ? block : target;
    if (!cell || !validCell(cell) || (!erase && cells.has(cellKey(cell)))) {
      hidePreview();
      return false;
    }
    ghost.geometry = erase ? cube : make(id).children[0].geometry;
    ghost.material = erase ? erasingMat : ghostMat;
    ghost.position.set(cell.x,cell.y,cell.z);
    ghost.rotation.y=turn*Math.PI/2;
    ghost.scale.setScalar(erase ? 1.02 : 1);
    outline.position.set(cell.x,cell.y+.5,cell.z);
    ghost.visible=outline.visible=true;
    invalidate();
    return true;
  }
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
  function zoom(ratio) {
    scale=clamp(scale*ratio,.32,3.6);
    hidePreview();
  }
  function pan(dx,dy) {
    cx=clamp(cx-dx*Math.cos(yaw)/pixel,-6,6);
    cz=clamp(cz+dx*Math.sin(yaw)/pixel,-6,6);
    cy=clamp(cy+dy/(pixel*Math.cos(pitch)),-5,HEIGHT);
    invalidate();
  }
  const pointers=new Map();
  let press, timer, pair;
  function pinch() {
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.max(2,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function cancel() {
    clearTimeout(timer);
    pointers.clear();
    press=pair=null;
    hidePreview();
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
    if (e.pointerType==='mouse' && e.button!==0 && e.button!==2) return;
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
    press={x,y,drag:false,pan:e.shiftKey || e.button===2};
    preview(x,y);
    timer=setTimeout(()=>{
      if (press && !press.drag && pick(x,y).block) {
        press=null;
        handlers.tap(pick(x,y),true);
        hidePreview();
      }
    },520);
  });
  canvas.addEventListener('pointermove',e=>{
    const x=e.clientX, y=e.clientY;
    const old=pointers.get(e.pointerId);
    if (!old) {
      if (e.pointerType==='mouse' && !pointers.size) preview(x,y);
      return;
    }
    pointers.set(e.pointerId,{x,y});
    if (pair && pointers.size>=2) {
      const current=pinch();
      zoom(current.dist/pair.dist);
      pan(current.x-pair.x,current.y-pair.y);
      pair=current;
    } else if (press) {
      if (Math.hypot(x-press.x,y-press.y)>6) press.drag=true;
      if (press.drag) {
        clearTimeout(timer);
        hidePreview();
        if (press.pan) pan(x-old.x,y-old.y);
        else {
          yaw-=(x-old.x)*.009;
          pitch=clamp(pitch+(y-old.y)*.008,.15,1.45);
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
  new ResizeObserver(invalidate).observe(canvas);
  canvas.addEventListener('webglcontextrestored', invalidate);

  function snapshot() {
    const output=document.createElement('canvas');
    output.width=288; output.height=180;
    const context=output.getContext('2d');
    renderer.render(scene,camera);
    const factor=Math.min(output.width/canvas.width,output.height/canvas.height);
    const w=canvas.width*factor, h=canvas.height*factor;
    context.drawImage(canvas,(288-w)/2,(180-h)/2,w,h);
    return output.toDataURL('image/webp',.75);
  }
  return {
    start(list) { active=true; setBlocks(list); resetView(); updateView(); },
    stop() { active=false; cancel(); },
    snapshot, setBlocks, zoom, resetView, hidePreview, preview, pick, highlight,
    horizontal:(x,z)=> x*Math.cos(yaw)-z*Math.sin(yaw)
  };
}
