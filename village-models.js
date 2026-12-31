'use strict';

// Each design is one rigid mesh. Clones can be posed or instanced independently.
// Local +Z is forward and the sole (or floor) is at y = 0.
function createVillagers(T) {
  const library = createVillagers.library ??= new WeakMap();
  if (library.has(T)) return library.get(T);
  const models = new Map();
  const paint = new T.MeshStandardMaterial({vertexColors:true, roughness:.49});
  const sides = [-1,1];
  const ivory = 0xfff6d9, ink = 0x302338, coal = 0x34344a, gold = 0xffb91c;
  const rose = 0xff7a6d, walnut = 0x7d3921, toast = 0xb6562c;
  const teal = 0x179b9f, blue = 0x24528c;

  function bake(id, drawHead) {
    const positions=[], normals=[], colors=[], indices=[];
    let joint = 'face';
    const bevelSign = t => Math.abs(t)>.4 ? Math.sign(t) : 0;
    const normal = new T.Vector3();
    function add(shape,color,x=0,y=0,z=0,twist=0) {
      if (twist) shape.rotateZ(twist);
      if (drawHead) return drawHead(joint, shape.translate(x,y,z), color);
      const c = new T.Color(color);
      const {position:p,normal:n} = shape.attributes;
      const offset = positions.length/3;
      for (let i=0; i<p.count; ++i) {
        positions.push(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z);
        normals.push(n.getX(i),n.getY(i),n.getZ(i));
        const shade = 1+.17*Math.min(0,n.getY(i));
        colors.push(c.r*shade,c.g*shade,c.b*shade);
      }
      for (let i=0; i<(shape.index?.count ?? p.count); ++i) {
        indices.push(offset+(shape.index ? shape.index.getX(i) : i));
      }
      shape.dispose();
    }
    // A single small bevel on a broad, flat face keeps the silhouettes soft
    // without spending lots of triangles on parts seen from far overhead.
    function box(c,x,y,z,w,h,d,r=0,a=0) {
      if (!r) return add(new T.BoxGeometry(w,h,d),c,x,y,z,a);
      const g = new T.BoxGeometry(1,1,1,3,3,3);
      const {position:p,normal:n} = g.attributes;
      const cut = Math.min(r,w*.49,h*.49,d*.49);
      for (let i=0; i<p.count; i++) {
        const u=p.getX(i),v=p.getY(i),q=p.getZ(i);
        normal.set(bevelSign(u),bevelSign(v),bevelSign(q)).normalize();
        n.setXYZ(i,normal.x,normal.y,normal.z);
        p.setXYZ(i,Math.sign(u)*(w/2-cut)+cut*normal.x,
          Math.sign(v)*(h/2-cut)+cut*normal.y,Math.sign(q)*(d/2-cut)+cut*normal.z);
      }
      add(g,c,x,y,z,a);
    }
    function oval(c,x,y,z,w,h=w,d=w,a=0,segments=drawHead ? 14 : 8) {
      const g = new T.SphereGeometry(1,segments,Math.max(4,segments/2));
      add(g.scale(w,h,d),c,x,y,z,a);
    }
    function disc(c,x,y,z,top,bottom,h,segments=14,a=0) {
      add(new T.CylinderGeometry(top,bottom,h,segments),c,x,y,z,a);
    }
    function cable(c,points,r) {
      const path = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      add(new T.TubeGeometry(path,points.length*2,r,5),c);
    }
    function eye(x,y,z,size=1) {
      oval(ink,x,y,z,.046*size,.065*size,.023*size);
      oval(0xffffff,x-.011*size,y+.022*size,z+.019*size,.014*size,.016*size,.01*size,0,6);
    }
    function smile(c,x,y,z,w) {
      cable(c,[[x-w,y,z],[x,y-w*.43,z],[x+w,y,z]],w*.157);
    }
    function hooves(c,foot) {
      for (const i of sides) for (const j of sides) {
        const x=i*.256, z=j*.288-.057;
        box(c,x,.191,z,.168,.272,.17);
        box(foot,x,.054,z,.177,.108,.183);
      }
    }
    function pig() {
      const pink = 0xff8494, light = 0xffadac, plum = 0xb13555;
      hooves(pink,plum);
      box(pink,0,.51,-.1,.84,.61,.99,.207);
      box(light,0,.547,.382,.91,.702,.678,.207);
      for (const s of sides) {
        oval(pink,.36*s,.842,.374,.137,.2,.09,-.51*s);
        oval(0xe35379,.36*s,.855,.432,.09,.133,.048,-.51*s);
        eye(.205*s,.601,.72,1.04);
        oval(rose,.296*s,.494,.69,.072,.04,.036);
      }
      box(0xff6981,0,.436,.753,.355,.212,.154,.074);
      for (const s of sides) oval(plum,s*.079,.445,.83,.027,.052,.012);
      cable(0xf57287,[[0,.502,-.59],[.066,.517,-.687],[.122,.596,-.7],
        [.048,.651,-.716],[-.002,.577,-.73],[.106,.551,-.755],[.186,.624,-.75]],.028);
    }
    function cow() {
      hooves(ivory,coal);
      box(ivory,0,.538,-.123,.798,.662,1.058,.181);
      for (const s of sides) {
        oval(coal,s*.39,.588,-.26,.029,.153,.207);
        oval(coal,s*.378,.426,-.115,.034,.084,.125);
        oval(coal,s*.263,.83,-.022,.126,.048,.195);
        oval(coal,s*.455,.802,.375,.172,.098,.08,s*.31);
        oval(rose,s*.48,.812,.425,.115,.057,.044,s*.31);
        disc(0xffbd48,s*.268,.941,.364,.024,.079,.231,8,-s*.34);
      }
      cable(coal,[[0,.635,-.628],[.148,.543,-.731],[.203,.29,-.72]],.025);
      oval(coal,.203,.273,-.72,.061,.087,.063);
      disc(0xe94139,0,.335,.35,.284,.266,.081);
      disc(gold,0,.226,.542,.055,.104,.129,10);
      oval(walnut,0,.175,.542,.04);
      box(ivory,0,.62,.39,.858,.627,.615,.165);
      oval(coal,-.196,.693,.68,.16,.181,.041,-.23);
      for (const s of sides) {
        oval(0xfffdf2,s*.183,.649,.723,.067,.086,.024);
        eye(s*.183,.651,.744);
      }
      box(0xffad9b,0,.45,.665,.613,.247,.254,.112);
      for (const s of sides) oval(0x8c4241,.143*s,.48,.79,.03,.04,.012);
      smile(0x822e3d,0,.43,.798,.059);
    }
    function sheep() {
      const fleece = 0xfff9e9, cocoa = 0x784739;
      hooves(cocoa,0x493039);
      oval(ivory,0,.528,-.119,.47,.372,.643,0,12);
      for (const s of sides) {
        for (let i=0; i<3; i++) {
          const z = i*.28-.43;
          oval(fleece,.285*s,.49,z,.214,.261,.229);
          oval(fleece,.171*s,.706,z,.244,.228,.246);
        }
        oval(cocoa,.368*s,.687,.484,.18,.087,.087,.31*s);
        oval(0xf89977,.391*s,.701,.536,.103,.049,.045,.31*s);
      }
      oval(fleece,0,.521,-.721,.127,.129,.129);
      box(cocoa,0,.562,.483,.64,.572,.554,.2);
      for (const s of sides) {
        oval(ivory,s*.138,.566,.753,.069,.085,.029);
        eye(s*.136,.572,.777,.94);
        oval(rose,.218*s,.48,.724,.051,.033,.027);
        oval(fleece,.193*s,.825,.551,.154,.151,.185);
      }
      oval(fleece,0,.86,.564,.174,.18,.201);
      oval(0xffaba1,0,.461,.761,.048,.03,.023);
      smile(ink,0,.419,.759,.055);
    }
    function boots(c,shoe) {
      for (const s of sides) {
        box(c,.137*s,.226,0,.168,.267,.215);
        box(shoe,.137*s,.082,.031,.208,.164,.302,.063);
      }
    }
    const skin = 0xffbd83;
    function villager() {
      boots(blue,walnut);
      box(teal,0,.504,0,.528,.538,.396,.108);
      box(0xff6d29,0,.716,.002,.566,.132,.435,.055);
      for (const s of sides) {
        oval(teal,.315*s,.536,.008,.106,.197,.128,.249*s);
        oval(skin,.355*s,.387,.033,.092,.094,.101);
        box(gold,s*.14,.591,.195,.066,.188,.034);
      }
      box(0x13617d,0,.421,.189,.336,.181,.048,.022);
      villagerHead();
      // Straw hat, turquoise hatband, and a flower tucked under the brim.
      disc(gold,0,1.292,0,.562,.564,.062,24,-.056);
      disc(0xffcc51,0,1.438,0,.303,.37,.319,20,-.056);
      disc(0x117785,0,1.36,0,.366,.382,.087,20,-.056);
      for (let i=0; i<5; i++) {
        const a=i*Math.PI*.4;
        oval(0xff5367,.222+Math.sin(a)*.076,1.406+Math.cos(a)*.076,.297,.057,.059,.032);
      }
      oval(0xffeb68,.222,1.406,.33,.049);
    }
    function villagerHead() {
      box(walnut,0,1.002,-.104,.816,.57,.6,.191);
      box(skin,0,1.005,.024,.726,.599,.652,.188);
      for (const s of sides) {
        oval(skin,.363*s,1,.065,.078,.084,.078);
        oval(rose,s*.228,.949,.334,.062,.04,.023);
        oval(walnut,s*.239,1.202,.251,.154,.086,.103,-.38*s);
      }
      if (drawHead) {
        box(walnut,0,1.224,-.018,.809,.274,.737,.131);
        oval(toast,-.099,1.211,.305,.213,.104,.093,.239,14);
        oval(walnut,.126,1.232,.309,.167,.087,.084,-.313,14);
      }
      joint='eyes';
      for (const s of sides) eye(s*.15,1.032,.353,drawHead ? 1.35 : 1.15);
      joint='smile';
      smile(ink,0,.949,.36,.064);
    }
    const steel = 0x7893b5, pearl = 0xe2f1fc, glow = 0x71ffdd, visor = 0x18345b;
    function guard() {
      for (const s of sides) {
        box(steel,.212*s,.316,0,.239,.374,.244);
        box(visor,.212*s,.135,.028,.346,.27,.469,.093);
        box(pearl,.212*s,.167,.127,.331,.142,.287,.067);
        disc(steel,s*.55,.723,.03,.114,.129,.507,10);
        oval(pearl,s*.497,.894,.027,.221,.177,.224);
        box(blue,s*.544,.546,.102,.318,.331,.379,.113);
        disc(gold,.542*s,.677,.047,.165,.164,.098,12);
      }
      box(steel,0,.732,0,.82,.699,.582,.162);
      box(pearl,0,.782,.09,.771,.464,.52,.139);
      box(blue,0,.445,0,.798,.115,.577,.051);
      oval(gold,0,.787,.35,.156,.156,.048);
      oval(0x18b1ad,0,.787,.378,.108,.108,.047);
      disc(visor,0,1.08,0,.252,.252,.203);
      guardHead();
    }
    function guardHead() {
      box(pearl,0,1.384,0,.998,.652,.766,.187);
      box(visor,0,1.365,.225,.879,.489,.446,.178);
      for (const s of sides) {
        oval(gold,.498*s,1.367,0,.103,.152,.177);
      }
      joint='eyes';
      for (const s of sides) oval(glow,s*.179,1.4,.451,.056,.088,.023);
      joint='smile';
      smile(glow,0,1.323,.452,.09);
      if (drawHead) return;
      box(blue,0,1.647,0,1.067,.135,.85,.063);
      oval(0x2b87d1,0,1.617,0,.506,.265,.392,0,14);
      box(gold,0,1.723,0,.093,.128,.823,.044);
      oval(0xff503a,0,1.893,-.089,.093,.117,.301);
      oval(gold,0,1.676,.435,.108,.107,.04);
      oval(0xfff5bb,0,1.684,.465,.063,.069,.024);
    }
    const pea = 0x8ed856, leaf = 0x3b9a54, plum = 0x804abe;
    function zombie() {
      boots(0x4a397d,0x4b3154);
      box(plum,0,.539,0,.555,.616,.453,.126);
      box(0xffb62d,-.134,.463,.231,.133,.131,.032,0,.28);
      for (const s of sides) {
        oval(plum,s*.33,.686,.013,.127,.134,.167);
        const z = s===1 ? .496 : .388;
        const y = s===1 ? .713 : .545;
        oval(leaf,s*.362,y,z*.5,.081,.094,z*.501);
        box(pea,s*.362,y,z,.193,.189,.192,.073);
      }
      zombieHead();
    }
    function zombieHead() {
      for (const s of sides) oval(pea,s*.447,1.142,0,.083,.108,.083);
      box(pea,0,1.191,0,.946,.791,.73,.224);
      oval(leaf,-.165,1.391,.345,.155,.065,.024,-.23);
      oval(leaf,.182,1.491,.316,.059,.042,.024);
      joint='eyes';
      for (const s of sides) {
        const r = s===1 ? .119 : .151;
        oval(0xfaffdc,s*.19,1.211-s*.032,.365,r,r,.069);
        eye(s*.161,1.221-s*.024,.424,1.11);
      }
      joint='smile';
      box(ink,0,.996,.349,.324,.166,.064,.031,-.1);
      box(ivory,.083,1.047,.385,.067,.084,.038,.013,-.1);
      oval(0xff7871,-.038,.954,.379,.083,.047,.021);
    }
    function house() {
      const beam=0x974827, honey=0xffbe64, pane=0x39c6ed;
      const roof=0xf05229, tile=0xc43828;
      box(0x868994,0,.168,0,2.61,.336,2.502);
      box(0xffd787,0,1.179,0,2.427,1.758,2.398);
      for (const s of sides) {
        for (const t of sides) box(beam,1.168*s,1.152,1.16*t,.186,1.835,.178);
        box(beam,s*1.213,.365,0,.083,.105,2.38);
        box(beam,0,.365,1.19*s,2.405,.105,.062);
        box(beam,0,1.985,1.197*s,2.7,.124,.182);
        for (let i=0; i<5; i++) {
          const y=.61+i*.283;
          box(honey,s*1.214,y,0,.015,.024,2.32);
          box(honey,0,y,1.197*s,2.32,.024,.015);
        }
        // Windows and flower boxes on both side walls.
        for (const z of [-.529,.529]) {
          box(beam,1.224*s,1.233,z,.113,.827,.723);
          box(pane,1.275*s,1.233,z,.066,.712,.612);
          box(ivory,1.304*s,1.233,z,.036,.058,.62);
          box(ivory,1.304*s,1.233,z,.036,.715,.058);
          box(toast,1.312*s,.755,z,.251,.194,.851);
          box(0x5fa727,s*1.372,.892,z,.176,.125,.685);
          for (let i=-1; i<=1; ++i) add(new T.IcosahedronGeometry(.097),
            i ? 0xff5661 : gold,s*1.39,.979,z+i*.222);
        }
      }
      box(beam,0,1.979,0,2.806,.172,2.737);
      // Timber gable with overlapping courses of terracotta shingles.
      const slope = .852, pitch = Math.atan(slope);
      const gable = new T.Shape([new T.Vector2(-1.238,2.044),
        new T.Vector2(1.238,2.044),new T.Vector2(0,3.097)]);
      add(new T.ExtrudeGeometry(gable,{depth:2.397,bevelEnabled:false}),ivory,0,0,-1.1985);
      for (const s of sides) {
        box(tile,.712*s,2.54,0,1.906,.184,2.848,0,-s*pitch);
        for (let i=0; i<4; i++) {
          const x=.257+.343*i, y=3.301-x*slope-i*.017;
          box(i%2 ? roof : 0xff6734,s*x,y,0,.522,.139,2.862,0,-s*pitch);
        }
        for (const t of sides) box(beam,.707*s,2.469,1.389*t,1.835,.134,.185,0,-s*pitch);
        // Round attic window, visible from either end.
        for (const [r,z,c] of [[.246,1.213,beam],[.179,1.242,pane]]) {
          add(new T.CircleGeometry(r,14).rotateY(s<0 ? Math.PI : 0),c,0,2.466,s*(z+.03));
        }
        box(ivory,0,2.466,s*1.277,.049,.355,.035);
        box(ivory,0,2.466,s*1.277,.355,.049,.035);
      }
      box(tile,0,3.207,0,.254,.153,2.882);
      box(beam,.82,2.997,-.587,.359,.846,.378);
      box(0xe07845,.82,3.411,-.587,.498,.169,.512);
      box(0x683426,.82,3.497,-.587,.329,.006,.351);
      box(0xb55c31,0,.129,1.315,1.133,.258,.369);
      box(beam,-.299,1.024,1.205,1.047,1.576,.136);
      box(teal,-.299,.994,1.266,.874,1.443,.098);
      for (const x of [-.53,-.299,-.068]) box(0x107587,x,.993,1.318,.023,1.4,.013);
      oval(gold,-.024,.959,1.348,.083);
      for (const z of [1.193,-1.193]) {
        const s=Math.sign(z);
        for (const x of s>0 ? [.665] : [-.591,.591]) {
          box(beam,x,1.223,z,.656,.814,.131);
          box(pane,x,1.223,s*1.267,.532,.69,.06);
          box(ivory,x,1.223,s*1.296,.054,.687,.053);
          box(ivory,x,1.223,s*1.296,.53,.061,.053);
          box(beam,x,.811,s*1.276,.782,.095,.197);
        }
      }
    }

    if (drawHead) return {village:villagerHead,guard:guardHead,zombie:zombieHead}[id]();
    const designs = {pig,cow,sheep,village:villager,guard,zombie,house};
    if (!Object.prototype.hasOwnProperty.call(designs,id)) throw new Error('Unknown village model: '+id);
    designs[id]();
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    const bounds=geometry.boundingBox;
    const centre=bounds.getCenter(new T.Vector3());
    geometry.translate(-centre.x,-bounds.min.y,-centre.z);
    if (id==='house') geometry.scale(3/(bounds.max.x-bounds.min.x),1,1);
    if (['pig','cow','sheep'].includes(id)) geometry.scale(1,1,.85);
    const mesh = new T.Mesh(geometry,paint);
    mesh.castShadow = mesh.receiveShadow = true;
    const model = new T.Group();
    model.name = id;
    model.add(mesh);
    return model;
  }

  function make(id) {
    if (!models.has(id)) models.set(id,bake(id));
    return models.get(id).clone();
  }
  make.drawHead = (id, draw) => bake(id, draw);
  library.set(T,make);
  return make;
}
