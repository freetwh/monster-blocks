'use strict';

// One tiled surface, four lightweight borders. The pattern stays locked to
// integer world coordinates when more meadow appears at the edge.
function createMeadow(T,scene,make) {
  const size=64, repeat=12;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size*repeat;
  const ctx=canvas.getContext('2d');
  let seed=215;
  function random() {seed=seed*16807%2147483647;return seed/2147483647;}
  ctx.fillStyle='#84bb4b';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  for (let z=0;z<repeat;z++) for(let x=0;x<repeat;x++) {
    ctx.save();
    ctx.translate(x*size,z*size);
    ctx.fillStyle='#c0e97a';
    ctx.fillRect(1,1,62,62);
    ctx.fillStyle=(x+z)%2?'#a5d85e':'#afe26b';
    ctx.fillRect(1,2,62,61);
    for(let i=0;i<3;i++) {
      ctx.fillStyle=i?'#fff7b933':'#7ac44645';
      ctx.fillRect(random()*51+5,random()*51+5,2+random()*3,3);
    }
    if (random()<.07) {
      ctx.fillStyle='#82c6497a';
      ctx.fillRect(14,47,3,5);
      ctx.fillRect(19,44,3,8);
      ctx.fillRect(24,47,3,5);
    }
    ctx.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  const surface=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshStandardMaterial({map,roughness:.9}));
  surface.rotation.x=-Math.PI/2;
  surface.receiveShadow=true;
  scene.add(surface);
  const layers=[[-.21,.38,.24,0x83c643],[-.46,.36,.33,0x58a53b],[-.75,.36,.22,0xffbd57],
    [-1.06,.46,.17,0xe59648],[-1.34,.23,.08,0xa85f37]].map(([y,h,inset,color])=>{
      const layer=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color}));
      layer.position.y=y;
      layer.scale.y=h;
      scene.add(layer);
      return {layer,inset};
    });
  const plants=[];
  function plant(id,x,z,scale) {
    const model=make(id);
    model.scale.setScalar(scale);
    model.rotation.y=random()*.9-.2;
    plants.push({model,x,z});
    scene.add(model);
  }
  for (let i=0;i<4;i++) {
    const swap=i%2, side=i<2?1:-1;
    const rim=(d,offset=0)=>swap?[d,side*(1+offset)]:[side*(1+offset),d];
    for (let j=0;j<6;j++) plant('flower',...rim(-.86+j*.33+random()*.14),.36+random()*.25);
    if (side<0) for (const t of [-.75,-.64,.24,.78]) plant('tree',...rim(t),1.1+random()*.7);
  }

  let radius;
  function expand(need) {
    if (need<=radius) return;
    radius=Math.min(GRID,Math.ceil(need));
    const width=radius*2+1;
    surface.scale.set(width,width,1);
    map.repeat.set(width/repeat,width/repeat);
    map.offset.set(-radius/repeat,-radius/repeat);
    for (const {layer,inset} of layers) layer.scale.x=layer.scale.z=width+inset*2;
    for (const {model,x,z} of plants) {
      model.position.set(x*(radius+.65),-.14,z*(radius+.65));
      model.visible=radius<70;
    }
  }
  function reset() {radius=0;expand(10);}
  reset();
  return {reset,expand,contains:(x,z)=>Math.abs(x)<=radius && Math.abs(z)<=radius};
}
