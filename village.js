'use strict';

// Reuse the same landscape around the camera. Player blocks use absolute
// coordinates and never wrap when the scenery moves to the next valley.
function createVillage(T,scene,make,invalidate) {
  const village=createVillagers(T);
  const span=32, root=new T.Group(), tile=32;
  scene.add(root);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=span*tile;
  const c=canvas.getContext('2d');
  let seed=572;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const stream=z=>8+Math.round(1.4*Math.sin((z+3)*Math.PI/16));
  for (let x=-16;x<16;x++) for (let z=-16;z<16;z++) {
    const water=Math.abs(x-stream(z))<=1;
    const path=(z===-5 && x>=-11 && x<12) || (x===-6 && z>=-5 && z<=9);
    const sand=Math.abs(x-stream(z))===2;
    const green=['#a5d65e','#b0df69','#a9dc60','#a2d658'];
    const turf=Math.abs(x)<=5 && Math.abs(z)<=5;
    c.save();
    c.translate((x+16)*tile,(z+16)*tile);
    c.fillStyle=water?'#16a9d8':path?'#efc17c':sand?'#ded67e':turf?'#93cb50':'#98ce53';
    c.fillRect(0,0,tile,tile);
    c.fillStyle=water?'#28beeb':path?'#ffdc98':sand?'#f6e495':turf?green[(x+z+32)%2]:green[Math.floor(rand()*4)];
    c.fillRect(.5,.5,31,31);
    c.fillStyle=water?'#b7fcff':'#ffffff40';
    for (let i=0;i<3;i++) c.fillRect(rand()*24+2,rand()*25+3,water?3+rand()*6:2,2);
    if (rand()<.13 && !water && !path && !turf) {
      c.fillStyle='#82bc47';
      c.fillRect(11,15,3,5); c.fillRect(15,12,3,7); c.fillRect(19,16,3,4);
    }
    c.restore();
  }
  const tex=new T.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(9,9);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  const ground=new T.Mesh(new T.PlaneGeometry(span*9,span*9),
    new T.MeshStandardMaterial({map:tex,roughness:1}));
  ground.rotation.x=-Math.PI/2;
  ground.position.set(-.5,-.018,-.5);
  ground.receiveShadow=true;
  root.add(ground);

  const boxes=[], liquid=[], shrubs=[], flowers=[], houses=[], solids=[], walkers=[];
  const props=(x,y,z,w,h,d,color)=>boxes.push([x,y,z,w,h,d,color]);
  const box=(x,z,w,h,d)=>new T.Box3(new T.Vector3(x-w/2,0,z-d/2),new T.Vector3(x+w/2,h,z+d/2));
  for (const [x,z] of [[-7,0],[-3,-7],[2,-9],[12,4],[-11,7]]) {
    houses.push([x,0,z,1,1,1]);
    solids.push({id:'village',box:box(x,z,3,3.4,3)});
  }
  // Give each ridge a different silhouette. Pick only the visible steps,
  // so that taps just above a slope can reach the meadow behind it.
  for (const [x,z,h,slope] of [[-12,-6,7,-.21],[-8,-11,5,.26],[-3,-14,4,-.24],[5,-12,6,.26],[13,-6,5,-.15],[3,13,4,.22]]) {
    for (let i=0;i<h;i++) {
      const w=.52+(h-i)*.98, depth=w*.84;
      const px=x+i*slope, pz=z+Math.sin(i+x)*.17;
      const top=i===h-1, snow=h>=5 && (top || i>=4);
      const color=snow?0xf8feff:i<2?0x89d347:0x52b967;
      props(px,i+.42,pz,w,.92,depth,snow?0x85a6b9:i<2?0xb98248:0x779089);
      props(px,i+.9,pz,w+.09,.24,depth+.09,color);
      solids.push({id:'mountain',box:box(px,pz,w+.09,i+1.02,depth+.09)});
      if (snow) {
        props(px+w*.18,i+.78,pz+depth*.5,w*.24,.42,.13,0xe6f7ff);
        props(px-w*.5,i+.78,pz-depth*.14,.14,.51,depth*.31,0xe6f7ff);
      } else if (i===1 || top) {
        const tx=top?px:px-Math.sign(slope)*(w*.5-.32);
        const tz=top?pz:pz+depth*.28;
        props(tx,i+1.34,tz,.18,.63,.18,0x975428);
        for (let j=0;j<3;j++) {
          const size=.88-j*.23;
          props(tx,i+1.52+j*.31,tz,size,.36,size,[0x168c61,0x24b67c,0x5ede86][j]);
        }
      }
    }
  }
  for (let z=-16;z<16;z++) {
    const x=stream(z);
    liquid.push([x,.012,z,3,.03,1,0x64f8ff]);
    props(x+rand()*2-.9,.041,z+.16,.25+rand()*.37,.018,.047,0xbffaff);
    if (z===-5 || z===4) {
      for(let j=-4;j<=4;j++) props(x+j*.51,.115,z,.50,.26,1.55,0xffc170);
      for(const dir of [-1,1]) {
        for (const i of [-2,0,2]) props(x+i,.32,z+dir*.73,.13,.71,.13,0xa55c29);
        props(x,.53,z+dir*.73,4.3,.12,.11,0xffeb9c);
      }
    }
  }
  for(const [x,z] of [[-5,-6],[-9,2],[4,-7],[10,-8],[-10,-3],[-7,4],[5,5],
      [1,8],[-2,9],[-12,4],[13,0],[11,8],[-12,10],[6,11],[-4,11]]) {
    const s=1.45+rand()*.83;
    shrubs.push([x,0,z,s,s,s]);
  }
  for (let i=0;i<28;i++) {
    const x=i%2 ? -5.25+rand()*.38 : 5.4+rand()*.22;
    const z=rand()*10-5;
    flowers.push([x,0,z,.41,.41,.41]);
  }
  for(const [x,z] of [[-4,-5.7],[.2,-5.7],[-6.8,2.25],[4,5.62]]) {
    for(let i=-2;i<=2;i++) props(x+i*.51,.35,z,.15,.71,.16,0xfff0bb);
    for (const y of [.25,.52]) props(x,y,z,2.64,.1,.1,0xffd380);
  }
  const dummy=new T.Object3D();
  const cube=new T.BoxGeometry(1,1,1);
  const solidMat=new T.MeshStandardMaterial({roughness:.87});
  // A single instanced mesh normally draws every copy, including eight
  // neighbouring villages. Refresh the detailed batches only on camera moves.
  const detail=[], frustum=new T.Frustum(), view=new T.Matrix4(), lastView=new T.Matrix4();
  function cull(camera) {
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    view.multiply(root.matrix);
    if (lastView.equals(view)) return;
    lastView.copy(view);
    frustum.setFromProjectionMatrix(view);
    for (const {mesh,instances} of detail) {
      mesh.count=0;
      for (const {sphere,matrix} of instances) {
        if (frustum.intersectsSphere(sphere)) mesh.setMatrixAt(mesh.count++,matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function scatter(rows, model, copies, shadows=true) {
    const mesh=new T.InstancedMesh(model.geometry,model.material,rows.length*(2*copies+1)**2);
    const instances=[];
    if (!model.geometry.boundingSphere) model.geometry.computeBoundingSphere();
    let i=0;
    for (let r=-copies;r<=copies;r++) for (let s=-copies;s<=copies;s++) {
      for(const [x,y,z,w,h,d,color] of rows) {
        dummy.position.set(x+span*r,y,z+span*s);
        dummy.scale.set(w,h,d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
        if(color) mesh.setColorAt(i,new T.Color(color));
        if (model.geometry!==cube) {
          const sphere=model.geometry.boundingSphere.clone().applyMatrix4(dummy.matrix);
          if (shadows) sphere.radius+=2;
          instances.push({sphere,matrix:dummy.matrix.clone()});
        }
        i++;
      }
    }
    mesh.castShadow=shadows;
    mesh.receiveShadow=shadows;
    if (instances.length) {
      mesh.frustumCulled=false;
      detail.push({mesh,instances});
    }
    root.add(mesh);
  }
  scatter(boxes,{geometry:cube,material:solidMat},1);
  scatter(liquid,{geometry:cube,material:new T.MeshStandardMaterial({transparent:true,opacity:.43,roughness:.15})},1,false);
  scatter(shrubs,make('tree').children[0],1);
  scatter(flowers,make('flower').children[0],0,false);
  scatter(houses,village('house').children[0],1);

  for(const [id,x,z] of [['cow',-4.4,3.5],['sheep',3,4.3],['pig',-2.5,4.6],
    ['village',-4.1,-3.9],['guard',3.5,-3.5],['zombie',5,1]]) {
    const actor=village(id);
    scene.add(actor);
    walkers.push({id,x,z,actor,phase:rand()*6,box:box(x,z,1.08,id==='guard'?2:1.42,1.05)});
  }
  let previous=0, selected, start=0;
  const relative=new T.Ray(), p=new T.Vector3(), offset=new T.Vector3();
  function update(cx,cz,time,cells,reduced,camera) {
    root.position.set(span*Math.round(cx/span),0,span*Math.round(cz/span));
    root.updateMatrix();
    cull(camera);
    const awake=selected && time-start<690;
    if (previous && !awake && time-previous<55) return;
    previous=time;
    for(const walker of walkers) {
      const {actor,x,z,phase,box}=walker;
      const dx=x+span*Math.round((cx-x)/span), dz=z+span*Math.round((cz-z)/span);
      const t=reduced ? phase : time*.00072+phase;
      const a=walker===selected&&awake ? Math.sin((time-start)/690*Math.PI) : 0;
      actor.position.set(dx+Math.sin(t)*.56,.033*Math.abs(Math.sin(t*5))+.52*a,dz+Math.cos(t)*.33);
      actor.rotation.y=.47+.58*Math.cos(t)+a*.55;
      actor.rotation.z=.042*Math.sin(t*5);
      actor.visible=!cells.has(cellKey({x:Math.round(actor.position.x),y:0,z:Math.round(actor.position.z)}));
      box.translate(offset.set(actor.position.x-(box.min.x+box.max.x)*.5,0,
        actor.position.z-(box.min.z+box.max.z)*.5));
    }
    if(awake) invalidate();
  }
  function find(ray,distance) {
    let chosen;
    for(const walker of walkers) {
      if(walker.actor.visible && ray.intersectBox(walker.box,p) && p.distanceToSquared(ray.origin)<distance) {
        distance=p.distanceToSquared(ray.origin);
        chosen=walker;
      }
    }
    // Test the surrounding tiles in their local space.
    for(let r=-1;r<=1;r++) for(let s=-1;s<=1;s++){
      relative.copy(ray);
      relative.origin.sub(root.position);
      relative.origin.x-=r*span; relative.origin.z-=s*span;
      for(const obj of solids) if(relative.intersectBox(obj.box,p) && p.distanceToSquared(relative.origin)<distance){
        distance=p.distanceToSquared(relative.origin);
        chosen=obj;
      }
    }
    return chosen;
  }
  function greet(obj) {
    selected=obj;
    start=performance.now();
    invalidate();
  }
  const local=n=>n-span*Math.floor((n+16)/span);
  return {update,find,greet,isWater:(x,z)=>Math.abs(local(x)-stream(local(z)))<=1};
}
