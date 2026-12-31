'use strict';

// A padded, open-front arena. The playable disc stays flat at y = 0.
function createBulbRing(T) {
  const ring = new T.Group();
  ring.name = 'bulb-ring';
  const tau = Math.PI * 2;
  const red = 0xff3d43, blue = 0x1187ef, gold = 0xffb614;
  const cream = 0xfff7da, navy = 0x224a77, aqua = 0x16c3b7;

  // Print the lines and corner markings directly on the mat. This also keeps
  // the centre emblem and the player's shadow on exactly the same surface.
  function makeMat() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const radius = 4.65;
    const unit = 512 / radius;
    ctx.translate(512, 512);
    ctx.scale(unit, unit);
    ctx.lineCap = ctx.lineJoin = 'round';
    function arc(r, color, width, start = 0, end = tau) {
      ctx.beginPath();
      ctx.arc(0, 0, r, start, end);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    const padding = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    for (const [t,c] of [[0,'#ffefbc'],[.65,'#f9e399'],[.84,'#ffde7e'],
      [.88,'#ffe595'],[.89,'#fffbe1'],[.98,'#ffe8a0'],[1,'#d99041']]) {
      padding.addColorStop(t,c);
    }
    ctx.fillStyle = padding;
    ctx.fillRect(-radius, -radius, radius*2, radius*2);
    ctx.fillStyle = '#e99f341b';
    for (let i=-27; i<=27; ++i) {
      for (let j=-27; j<=27; ++j) {
        ctx.beginPath();
        ctx.arc(.18*i+.09*(j%2), .18*j, .021, 0, tau);
        ctx.fill();
      }
    }
    arc(4.25, '#119e9b', .36);
    arc(4.27, '#43d7be', .27);
    arc(4.03, '#fffde7', .09);
    ctx.setLineDash([.135, .157]);
    arc(3.72, '#fff9df', .063);
    ctx.setLineDash([]);
    for (const [angle, color, light] of [[0, '#148bea', '#8fe4ff'], [Math.PI, '#fa4544', '#ffb797']]) {
      ctx.save();
      ctx.rotate(angle);
      arc(4.25, '#fffeea', .43, -.46, .46);
      arc(4.25, color, .34, -.45, .45);
      arc(4.36, light, .046, -.45, .45);
      for (const x of [3.21, 3.49]) {
        ctx.beginPath();
        ctx.moveTo(x, -.33);
        ctx.lineTo(x-.18, 0);
        ctx.lineTo(x, .33);
        ctx.lineWidth = .135;
        ctx.strokeStyle = '#ffffeb';
        ctx.stroke();
        ctx.lineWidth = .084;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      ctx.restore();
    }

    // A big version of the lightning patch on the two fighters' suits.
    arc(1.45, '#fffcdb', .12);
    arc(1.31, '#ffcf5c', .042);
    ctx.beginPath();
    ctx.moveTo(.13, -1.08);
    for (const [x,z] of [[-.76,.14],[-.15,.14],[-.47,1.09],[.78,-.18],[.17,-.18],[.47,-1.08]]) {
      ctx.lineTo(x,z);
    }
    ctx.closePath();
    ctx.strokeStyle = '#fffef1';
    ctx.lineWidth = .25;
    ctx.stroke();
    ctx.strokeStyle = '#f59c21';
    ctx.lineWidth = .09;
    ctx.stroke();
    const bolt = ctx.createLinearGradient(0,-1,0,1);
    bolt.addColorStop(0,'#ffdf37');
    bolt.addColorStop(1,'#ffad18');
    ctx.fillStyle = bolt;
    ctx.fill();
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    const mat = new T.Mesh(new T.CircleGeometry(radius, 112).rotateX(-Math.PI/2),
      new T.MeshStandardMaterial({map:texture, roughness:.87}));
    mat.receiveShadow = true;
    return mat;
  }
  ring.add(makeMat());

  // Bake the rest of the set into one opaque mesh, with the paint on vertices.
  const vertices = [], normals = [], colors = [], indices = [];
  function add(g, color, x=0, y=0, z=0) {
    const {position:p, normal:n} = g.attributes;
    const offset = vertices.length / 3;
    const c = new T.Color(color);
    for (let i=0; i<p.count; i++) {
      vertices.push(x+p.getX(i), y+p.getY(i), z+p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      const shade = 1 + .16 * Math.min(0, n.getY(i));
      colors.push(c.r*shade, c.g*shade, c.b*shade);
    }
    for (let i=0; i<(g.index?.count ?? p.count); ++i) {
      indices.push(offset + (g.index ? g.index.getX(i) : i));
    }
    g.dispose();
  }
  function profile(color, points, x=0, z=0, sides=112) {
    add(new T.LatheGeometry(points.map(([r,y]) => new T.Vector2(r,y)), sides), color, x,0,z);
  }
  function oval(color, x,y,z, w,h,d, angle=0, detail=16) {
    add(new T.SphereGeometry(1,detail,detail/2).scale(w,h,d).rotateY(angle), color, x,y,z);
  }
  function star(color, x,y,z, radius) {
    const shape = new T.Shape();
    for (let i=0; i<10; i++) {
      const a = i*tau/10, r = radius * (i%2 ? .52 : 1);
      const u = Math.sin(a)*r, v = Math.cos(a)*r;
      if (i) shape.lineTo(u,v);
      else shape.moveTo(u,v);
    }
    shape.closePath();
    add(new T.ExtrudeGeometry(shape,{depth:.027,bevelSize:.018,
      bevelThickness:.018,bevelSegments:2}), color, x,y,z);
  }

  // From bottom to top: recessed foot, gold piping, enamel fascia, soft lip.
  profile(0x14375b, [[0,-1.22],[4.12,-1.22],[4.38,-1.18],[4.59,-1.03],[4.62,-.87]]);
  profile(gold, [[4.49,-1.08],[4.65,-1.08],[4.77,-1.04],[4.82,-.95],[4.82,-.86],[4.68,-.84]]);
  profile(navy, [[4.65,-.94],[4.8,-.93],[4.89,-.83],[4.9,-.68],[4.9,-.25],[4.8,-.2]]);
  profile(aqua, [[4.87,-.44],[4.94,-.4],[4.96,-.33],[4.94,-.21],[4.85,-.18]]);
  profile(0xff9a12, [[4.77,-.29],[4.98,-.28],[5.03,-.21],[5.03,-.15],[4.95,-.1]]);
  profile(gold, [[4.95,-.19],[5.03,-.17],[5.04,-.105],[5.01,-.04],[4.94,.013],
    [4.85,.038],[4.75,.038],[4.66,.018],[4.6,-.006],[4.6,-.09]]);

  // A row of tiny frosted bulbs around the stage and a winged star badge.
  for (let i=0; i<48; i++) {
    const a = tau*i/48;
    if (Math.cos(a)>.95) continue;
    const x = 4.899*Math.sin(a), z = 4.899*Math.cos(a);
    oval(0x163252,x,-.645,z,.14,.14,.055,a,10);
    oval(i%2 ? cream : 0xffda33,x,-.63,z,.102,.102,.093,a,10);
  }
  for (const sign of [-1,1]) {
    for (let i=0; i<3; i++) {
      const length = .57-.115*i;
      const g = new T.SphereGeometry(1,12,6).scale(length,.089,.082);
      g.rotateZ(.13*sign).rotateY(.153*sign);
      add(g,i===1 ? gold : cream,sign*(.59+length*.49),-.43-i*.195,4.886);
    }
  }
  oval(0xcc6412,0,-.619,4.906,.584,.577,.183);
  oval(gold,0,-.585,4.915,.568,.541,.195);
  oval(0x146083,0,-.57,4.974,.463,.427,.168);
  star(cream,0,-.55,5.116,.319);

  // Four cushioned posts, all behind the fighters. The rear pair also hold
  // the pennants, which are gently curved rather than flat camera billboards.
  const rail = 4.83;
  const angles = [-.25,-.088,.088,.25].map(t=>t*tau);
  for (const angle of angles) {
    const sign = Math.sign(angle);
    const x = rail*Math.sin(angle), z = -rail*Math.cos(angle);
    const color = sign<0 ? red : blue;
    const rear = Math.abs(angle)<1;
    profile(navy,[[.28,-.02],[.31,.048],[.28,.14],[0,.16]],x,z,20);
    profile(gold,[[.27,.11],[.28,.18],[.25,.22],[0,.22]],x,z,20);
    profile(rear ? aqua : color,[[.191,.17],[.247,.24],[.258,.34],[.258,1.04],
      [.25,1.19],[.207,1.257],[.138,1.297],[0,1.307]],x,z,24);
    profile(cream, [[.254,.94],[.262,.945],[.262,1.045],[.254,1.05]],x,z,20);
    if (!rear) {
      star(cream,x,.623,z+.244,.177);
      continue;
    }
    profile(navy,[[.055,1.25],[.055,2.19]],x,z,12);
    oval(gold,x,2.215,z,.107,.107,.107);
    const flag = new T.BoxGeometry(.9,.5,.05,12,1,1);
    const p = flag.attributes.position;
    for (let i=0; i<p.count; ++i) {
      const t = (p.getX(i)+.45)/.9;
      p.setXYZ(i,sign*(-.45+t*.9),p.getY(i)*(1-.79*t)-.052*Math.sin(t*tau),
        p.getZ(i)*sign+.084*Math.sin(t*tau));
    }
    flag.computeVertexNormals();
    add(flag,color,x+sign*.45,1.886,z);
  }
  for (let i=0; i<angles.length-1; ++i) {
    const color = [red,cream,blue][i];
    for (let row=0; row<2; row++) {
      const points = [];
      for (let j=0; j<=10; ++j) {
        const t=j/10;
        const a=angles[i]+t*(angles[i+1]-angles[i]);
        points.push(new T.Vector3(rail*Math.sin(a),.475+.491*row-.19*4*t*(1-t),-rail*Math.cos(a)));
      }
      const curve = new T.CatmullRomCurve3(points);
      add(new T.TubeGeometry(curve,24,row ? .078 : .055,8,false),row ? color : cream);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const trim = new T.Mesh(geometry, new T.MeshStandardMaterial({vertexColors:true,roughness:.42}));
  trim.castShadow = trim.receiveShadow = true;
  ring.add(trim);
  return ring;
}
