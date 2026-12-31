'use strict';

// One rigidly skinned mesh and one soft halo per fighter. Geometry, textures
// and paint are shared, while each character has a private set of joints.
function createBulbFactory(T) {
  const teams = [
    { main: 0xff3638, dark: 0xbe1232, gloss: 0xff9581 },
    { main: 0x098dfa, dark: 0x174dbb, gloss: 0x75e7ff }
  ];
  const ivory = 0xfff8dd, ink = 0x32182c;
  const vec = (x, y, z) => new T.Vector3(x, y, z);
  const front = vec(0, 0, 1);
  const headY = 1.17;
  const handX = .474;
  const joints = [
    ['body', null, 0, .416, 0],
    ['head', 'body', 0, headY, 0],
    ['face', 'head', 0, headY, 0],
    ['eyes', 'face', 0, headY+.042, .47],
    ['smile', 'face', 0, headY-.144, .516],
    ['armL', 'body', -.205, .474, .005],
    ['armR', 'body', .205, .474, .005],
    ['mittL', 'body', -handX, .458, .21],
    ['mittR', 'body', handX, .458, .21],
    ['legL', null, -.152, .115, .055],
    ['legR', null, .152, .115, .055],
    ['shoeL', null, -.152, .115, .055],
    ['shoeR', null, .152, .115, .055]
  ];
  const indexOf = Object.fromEntries(joints.map(([key], i) => [key, i]));

  // Tiny emissive palette: clothing, golden glass, white reflections.
  const glow = new T.DataTexture(new Uint8Array([
    0,0,0,255, 114,58,1,255, 255,244,215,255
  ]), 3, 1);
  glow.needsUpdate = true;
  const paint = new T.MeshStandardMaterial({
    vertexColors:true, roughness:.38, emissive:0xffffff, emissiveMap:glow
  });

  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i=0; i<4096; i++) {
    const d = Math.hypot(i%64-31.5, Math.floor(i/64)-31.5)/32;
    pixels.set([255,205,58, Math.round(113*Math.max(0, 1-d*d)**3)], i*4);
  }
  const haze = new T.DataTexture(pixels,64,64);
  haze.magFilter = haze.minFilter = T.LinearFilter;
  haze.needsUpdate = true;
  const aura = new T.SpriteMaterial({
    map:haze, transparent:true, blending:T.AdditiveBlending, depthWrite:false
  });

  function build(team,look) {
    const colors=teams[team];
    const {part, oval, lathe, badge, finish}=bulbParts(T,indexOf);

    if (team===1) {
      // Gold coronet with sapphire headband and five rounded tips.
      lathe('head',0xffaf08,[[0,1.636],[.251,1.636],[.262,1.76],[0,1.76]]);
      lathe('head',0x0c75f9,[[.249,1.627],[.267,1.638],[.27,1.69],[.259,1.704],[.249,1.704]]);
      for (let i=0;i<5;i++) {
        const a=i*2*Math.PI/5;
        const p=new T.Shape();
        p.moveTo(-.181,0); p.lineTo(0,.211); p.lineTo(.181,0); p.closePath();
        const point=new T.ExtrudeGeometry(p,{depth:.049,bevelSize:.012,bevelThickness:.01,bevelSegments:1});
        point.translate(0,0,-.025).rotateX(.36).translate(0,1.717,.218).rotateY(a);
        part('head',point,0xffc514,[0,0,0]);
        oval('head',0xffac00,[.291*Math.sin(a),1.925,.291*Math.cos(a)],[.046,.046,.046]);
        oval('head',0x13baf5,[.252*Math.sin(a),1.775,.252*Math.cos(a)],[.036,.05,.036]);
      }
    }
    if (look==='light') {
      // Rounded, flared glass with a short neck above the screw cap.
      lathe('head',0xff9d02,[
        [0,.625],[.215,.625],[.233,.684],[.278,.727],[.382,.794],
        [.459,.886],[.513,.982],[.541,1.073],[.55,headY],
        [.54,1.264],[.513,1.355],[.461,1.451],[.379,1.546],
        [.294,1.612],[.197,1.663],[.101,1.69],[0,1.7]
      ],1,32);
      // Place facial details on the glass, then tip the whole face toward the camera.
      function mark(joint, color, x, y, rx, ry, depth, offset, tilt=0, emission=0) {
        const z = Math.sqrt(Math.max(0,.547**2-x*x-y*y));
        const n=vec(x,y,z).normalize();
        const q=new T.Quaternion().setFromUnitVectors(front,n);
        if (tilt) q.multiply(new T.Quaternion().setFromAxisAngle(front,tilt));
        n.multiplyScalar(.547+offset);
        oval(joint,color,[n.x,headY+n.y,n.z],[rx,ry,depth],q,emission,16);
      }
      mark('face',ivory,-.265,.334,.111,.047,.017,.001,.59,2);
      mark('face',ivory,-.372,.226,.032,.033,.017,.001,0,2);
      for (const side of [-1,1]) {
        const x=side*.226;
        mark('eyes',ivory,x,.042,.123,.148,.038,.003);
        mark('eyes',ink,x,.042,.102,.129,.038,.022);
        mark('eyes',ivory,x-.031,.089,.032,.034,.021,.056,0,2);
        mark('eyes',ivory,x+.031,.015,.011,.012,.01,.059,0,2);
        mark('face',0xff664c,side*.336,-.119,.093,.059,.024,.002);
        mark('face',0xffb886,side*.32,-.11,.019,.012,.009,.026);
      }
      const grin = new T.Shape();
      grin.moveTo(-.115,.037);
      grin.quadraticCurveTo(0,.016,.115,.037);
      grin.bezierCurveTo(.095,-.114,-.095,-.114,-.115,.037);
      badge('smile',ink,grin,[0,1.051,.516]);
      oval('smile',0xff5072,[0,1.012,.533],[.069,.034,.017]);
    } else {
      // Fit each village face between the screw cap and the crown. Eyes and
      // smiles stay on their own joints for blinking and cheering.
      const [center,width,height] = {
        village:[1.031,1.34,1.425], guard:[1.384,1.028,1.445], zombie:[1.191,1.14,1.197]
      }[look];
      createVillagers(T).drawHead(look,(joint,shape,color)=>{
        shape.translate(0,-center,0).scale(width,height,width);
        part(joint,shape,color,[0,headY-.013,0]);
      });
    }

    // A colored suit, ribbed metal neck and a little lightning-bolt patch.
    oval('body',colors.main,[0,.365,0],[.274,.207,.226],null,0,18);
    lathe('body',0x364363,[[0,.466],[.217,.466],[.205,.654],[0,.654]]);
    for (const y of [.537,.618]) {
      lathe('body',0xb8cede,[[.196,y-.038],[.231,y-.032],[.241,y],
        [.231,y+.031],[.196,y+.036]]);
    }
    const bolt = new T.Shape();
    bolt.moveTo(.012,.106);
    for (const [x,y] of [[-.075,-.012],[-.015,-.012],[-.044,-.104],
      [.074,.019],[.014,.019],[.04,.106]]) bolt.lineTo(x,y);
    bolt.closePath();
    badge('body',ivory,bolt,[0,.364,.208]);

    for (const sign of [-1,1]) {
      const hand = sign<0?'mittL':'mittR';
      const arm = sign<0?'armL':'armR';
      const leg = sign<0?'shoeL':'shoeR';
      const x=sign*handX;
      // A short sleeve stretches between shoulder and the moving wrist.
      oval(arm,0x374967,[sign*.205,.474,.158],[.076,.076,.218]);
      oval(hand,colors.dark,[x,.426,.16],[.176,.179,.169]);
      oval(hand,ivory,[x,.385,.131],[.159,.127,.159]);
      oval(hand,colors.main,[x,.48,.238],[.192,.182,.19],null,0,16);
      oval(hand,colors.main,[x-sign*.122,.427,.299],[.098,.112,.091],sign*.42);
      oval(hand,colors.gloss,[x-.058,.588,.364],[.053,.021,.027],.46);

      const sx=sign*.152;
      oval(sign<0?'legL':'legR',0x354164,[sx,.115,.18],[.084,.084,.17]);
      oval(leg,colors.dark,[sx,.057,.061],[.151,.057,.201]);
      oval(leg,ivory,[sx,.086,.061],[.154,.054,.204]);
      oval(leg,colors.main,[sx,.128,.052],[.154,.102,.195]);
    }

    return finish();
  }

  const designs=teams.map(()=>new Map());
  function design(team,look) {
    const cache=designs[team];
    if (!cache.has(look)) cache.set(look,build(team,look));
    return cache.get(look);
  }
  let serial=0;
  return function makeBulb(team=0) {
    const root=new T.Group();
    const puppet=new T.SkinnedMesh(design(team,'light'),paint);
    puppet.castShadow=true;
    puppet.frustumCulled=false;
    root.add(puppet);
    const bones={};
    const skeleton=new T.Skeleton(joints.map(([name,parent,x,y,z])=>{
      const b=new T.Bone();
      bones[name]=b;
      b.name=name;
      b.position.set(x,y,z);
      if (parent) {
        const p=joints[indexOf[parent]];
        b.position.sub(vec(p[2],p[3],p[4]));
      }
      (bones[parent] || puppet).add(b);
      return b;
    }));
    puppet.bind(skeleton);
    const halo=new T.Sprite(aura);
    bones.head.add(halo);
    const seed=(serial++ * 2.39996) % (Math.PI*2);
    const direction=team===0?-1:1;
    const {head,body,face,eyes,smile}=bones;
    function dress(look='light') {
      if (!['village','guard','zombie'].includes(look)) look='light';
      puppet.geometry=design(team,look);
      halo.visible=look==='light';
      face.rotation.x=halo.visible ? -.31 : -.13;
    }
    dress();
    const reach=vec(0,0,0);

    const grip = new T.Group();
    (direction===1 ? bones.mittR : bones.mittL).add(grip);
    let gear=null;
    function equip(id) {
      if (gear===id) return;
      gear=id;
      grip.clear();
      if (!id) return;
      const model=createGearModel(T,id);
      const frontGrip=id==='shield'||id==='bow';
      const scale=id==='shield' ? .74 : id==='bow' ? .91 : 1.05;
      model.scale.setScalar(scale);
      model.position.y=-(frontGrip ? .5 : .165)*scale;
      grip.position.set(direction*.083,id==='bow' ? .096 : .033,frontGrip ? .193 : .048);
      grip.add(model);
    }
    function pose({time=0,run=0,punch=0,hit=0,cheer=0}={}) {
      const breath=Math.sin(3.1*time+seed);
      const stride=time*15+seed;
      const step=Math.sin(stride)*run;
      const jump=cheer*(.16+.15*Math.sin(10*time+seed));
      const jab=punch*(1-hit);
      const bob=.015*breath+.057*Math.abs(step);
      body.position.set(step*.032,.416+bob+jump-.063*hit,.064*run+.091*jab-.125*hit);
      body.rotation.set(.092*run+.075*jab-.21*hit, -.28*step-.35*direction*jab,
        -.055*step+.036*breath-.15*direction*hit);
      head.rotation.set(-.056*breath-.15*run-.12*cheer-.18*hit,
        .17*step+.24*direction*jab+.34*direction*hit, .065*breath+direction*hit*.35);
      const blink=(time+.44*seed)%3.91;
      const close=Math.max(0,1-Math.abs(blink-1.24)/.094);
      eyes.scale.y=Math.max(.055,1-Math.max(.94*close,.914*hit));
      smile.scale.set(1-.49*hit,1+.33*cheer-.33*jab,1);
      halo.scale.setScalar(1.98+.064*breath+.26*cheer);

      if (gear==='shield') grip.rotation.set(-.21,.55*direction,.1*step);
      else if (gear==='bow') grip.rotation.set(-.12,-Math.PI/2-direction*(.72-.48*jab),.14*step);
      else grip.rotation.set((gear==='hammer' ? .55 : .35)+.38*jab+.14*step,.35*direction,-direction*(.34-.16*jab+.12*cheer));
      for (const sign of [-1,1]) {
        const leg=sign<0?bones.legL:bones.legR;
        const shoe=sign<0?bones.shoeL:bones.shoeR;
        const mitt=sign<0?bones.mittL:bones.mittR;
        const arm=sign<0?bones.armL:bones.armR;
        const swing=sign*step;
        const lift=Math.max(0,Math.cos(stride)*sign)*run;
        const extension=sign===direction ? jab : 0;
        const holding=sign===direction && gear;
        shoe.position.y=.115+jump+.125*lift;
        shoe.position.z=.055+.198*swing;
        shoe.rotation.x=-.24*swing;
        leg.position.copy(shoe.position);
        reach.copy(body.position);
        reach.x+=sign*.12;
        reach.y-=.072;
        reach.sub(leg.position);
        leg.scale.z=reach.length()/.25;
        leg.quaternion.setFromUnitVectors(front,reach.normalize());
        mitt.position.x=sign*(handX+.205*cheer-.137*extension+.09*hit);
        mitt.position.y=.042+.043*breath+.075*Math.abs(swing)+.65*cheer+.205*extension;
        mitt.position.z=.21-.171*swing+(holding ? .277 : .618)*extension+.075*hit;
        mitt.scale.setScalar(1+(holding ? .03 : .185)*extension);
        mitt.rotation.set(.37*extension,sign*.15,sign*(.32*cheer-.071*breath));
        reach.subVectors(mitt.position,arm.position);
        arm.scale.z=reach.length()/.35;
        arm.quaternion.setFromUnitVectors(front,reach.normalize());
      }
    }
    pose();
    return {root, pose, equip, dress, dispose:()=>skeleton.dispose()};
  };
}

// A tiny vertex-color batcher for both the toys and the animated parts.
function bulbParts(T,indexOf) {
  const xyz=[], normals=[], tint=[], uv=[], skin=[], weight=[], triangles=[];
  function part(bone, shape, color, pos, rotation, brightness=0) {
    if (rotation?.isQuaternion) shape.applyQuaternion(rotation);
    else if (rotation) shape.rotateZ(rotation);
    shape.translate(...pos);
    const c = new T.Color(color);
    const {position,normal} = shape.attributes;
    const base=xyz.length/3;
    for (let i=0; i<position.count; i++) {
      const y=position.getY(i);
      xyz.push(position.getX(i), y, position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      const wash = brightness===1 ? Math.max(0,(y-.92)*.58) : 0;
      tint.push(c.r, c.g+wash, c.b+wash*.42);
      if (indexOf) {
        uv.push((brightness+.5)/3,.5);
        skin.push(indexOf[bone],0,0,0);
        weight.push(1,0,0,0);
      }
    }
    const count = shape.index?.count ?? position.count;
    for (let i=0; i<count; i++) triangles.push(base + (shape.index ? shape.index.getX(i) : i));
    shape.dispose();
  }
  function oval(joint, color, pos, sizes, turn, glow=0, segments=12) {
    const shape = new T.SphereGeometry(1,segments,Math.max(6,segments/2));
    part(joint,shape.scale(...sizes),color,pos,turn,glow);
  }
  function lathe(joint, color, outline, glow=0, count=20) {
    part(joint,new T.LatheGeometry(outline.map(([x,y])=>new T.Vector2(x,y)),count),
      color,[0,0,0],null,glow);
  }
  function badge(joint, color, shape, pos) {
    const g = new T.ExtrudeGeometry(shape, {
      depth:.018, curveSegments:6, bevelSize:.004, bevelThickness:.005, bevelSegments:1
    });
    part(joint,g,color,pos);
  }

  function finish() {
    const geometry = new T.BufferGeometry();
    geometry.setIndex(triangles);
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    if (indexOf) {
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4));
      geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weight,4));
    }
    return geometry;
  }

  return {part,oval,lathe,badge,finish};
}

// The hand prop and its building-block counterpart use the same sculpt.
function createGearModel(T,id) {
  const library=createGearModel.library ??= new WeakMap();
  if (!library.has(T)) library.set(T,new Map());
  const cache=library.get(T);
  if (cache.has(id)) return cache.get(id).clone();

  const {part,oval,finish}=bulbParts(T);
  const gold=0xffbd13, berry=0xff437a, plum=0x653ac5, aqua=0x17d7db;
  const dot=(color,x,y,z,r)=>oval(null,color,[x,y,z],[r,r,r],null,0,10);
  function cut(color,xy,thickness,z=0,edge=.012) {
    const s = new T.Shape();
    const points = xy.map(([x,y])=>new T.Vector2(x,y));
    points.forEach((p,i)=>{
      const first = p.clone().lerp(points[(i+points.length-1)%points.length],.095);
      const last = p.clone().lerp(points[(i+1)%points.length],.095);
      if (i===0) s.moveTo(first.x,first.y);
      else s.lineTo(first.x,first.y);
      s.quadraticCurveTo(p.x,p.y,last.x,last.y);
    });
    s.closePath();
    const g = new T.ExtrudeGeometry(s,{
      depth:thickness, bevelSize:edge, bevelThickness:edge, bevelSegments:2, curveSegments:3
    });
    part(null,g,color,[0,0,z-thickness/2]);
  }
  function star(x,y,r,z) {
    const outline=Array.from({length:10},(_,i)=>{
      const a=i*Math.PI/5, d=i%2 ? .51*r : r;
      return [x+Math.sin(a)*d,y+Math.cos(a)*d];
    });
    cut(gold,outline,.024,z,.007);
  }
  function shaft(color,a,b,r) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b);
    const g=new T.CylinderGeometry(r,r,start.distanceTo(end),18);
    const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize());
    part(null,g,color,start.lerp(end,.5).toArray(),rot);
  }

  if (id==='hammer' || id==='sword') {
    shaft(plum,[0,.07,0],[0,id==='hammer' ? .78 : .36,0],.058);
    shaft(gold,[0,.08,0],[0,.15,0],.07);
    dot(gold,0,.074,0,.078);
  }
  if (id==='sword') {
    cut(0x48c2fa,[[-.104,.307],[.104,.307],[.104,.834],[.02,.973],[-.02,.973],[-.104,.834]],.077);
    cut(0xb5fbff,[[-.001,.332],[.081,.332],[.081,.835],[0,.951]],.096,0,.004);
    cut(gold,[[-.235,.266],[-.16,.277],[0,.305],[.16,.277],[.235,.266],[.215,.336],[0,.378],[-.215,.336]],.093);
    dot(berry,0,.328,.038,.07);
    dot(berry,0,.328,-.038,.07);
  } else if (id==='hammer') {
    shaft(0x2869d3,[-.322,.772,0],[.322,.772,0],.19);
    shaft(gold,[0,.521,0],[0,.603,0],.09);
    for (const d of [-1,1]) {
      shaft(gold,[.196*d,.772,0],[.245*d,.772,0],.202);
      const cap = new T.LatheGeometry([[0,.232],[.19,.232],[.213,.246],[.222,.273],
        [.222,.335],[.212,.366],[.19,.378],[0,.378]].map(([r,h])=>new T.Vector2(r,h)),22);
      part(null,cap,aqua,[0,.772,0],-d*Math.PI/2);
      shaft(0x1bb3d0,[.376*d,.772,0],[.383*d,.772,0],.136);
      star(0,.772,.128,d*.187);
    }
  } else if (id==='bow') {
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(-.16,.047,0),
      new T.Vector3(.469,.5,0),new T.Vector3(-.16,.953,0));
    part(null,new T.TubeGeometry(curve,18,.053,8),plum,[0,0,0]);
    const notch=[-.391,.5,0];
    for (const y of [.047,.953]) {
      dot(gold,-.16,y,0,.068);
      shaft(0xad5c27,notch,[-.16,y,0],.015);
    }
    shaft(gold,notch,[.335,.5,0],.031);
    cut(berry,[[.273,.388],[.454,.5],[.273,.612]],.062);
    for (const side of [-1,1]) {
      cut(aqua,[[-.293,.5],[-.204,.5],[-.293,.5+.082*side],[-.382,.5+.082*side]],.033);
    }
  } else if (id==='shield') {
    const outline=[[0,.017],[-.266,.172],[-.421,.439],[-.421,.802],[0,.985],[.421,.802],[.421,.439],[.266,.172]];
    cut(gold,outline,.102,0,.022);
    cut(0x643cce,outline.map(([x,y])=>[x*.813,.5+(y-.5)*.813]),.158);
    for (const side of [-1,1]) {
      star(0,.526,.257,side*.103);
      for (const [x,y] of [[-.3,.737],[.3,.737],[0,.166]]) dot(0xffe58c,x,y,side*.087,.023);
    }
  } else throw new Error('Unknown toy equipment: '+id);

  const g=finish();
  g.center();
  g.computeBoundingBox();
  const size=g.boundingBox.getSize(new T.Vector3());
  g.scale(1/Math.max(1,size.x),1/size.y,1/Math.max(1,size.z));
  g.translate(0,.5,0);
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.41}));
  mesh.castShadow=mesh.receiveShadow=true;
  const model=new T.Group();
  model.name=id;
  model.add(mesh);
  cache.set(id,model);
  return model.clone();
}
