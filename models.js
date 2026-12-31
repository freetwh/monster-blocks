'use strict';

// Each toy sits in one grid cell, y=0..1, with the front facing +Z.
// Bake the small painted parts into a single mesh once per design.
function createToyModels(THREE) {
  const cache = new Map();
  const paint = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .43, metalness: 0
  });
  const PI = Math.PI;
  const horizontal = [PI / 2, 0, 0];
  const cream = 0xfff5cc;
  const yellow = 0xffbe16;
  const poppy = 0xff3924;
  const sky = 0x1489f4;

  // ExtrudeGeometry splits vertices at each bevel. Give coincident corners
  // a common normal to remove faceting across the rounded lips.
  function smoothBevel(g) {
    const {position, normal} = g.attributes;
    const groups = new Map();
    const keys = [];
    for (let i = 0; i < position.count; i++) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)]
        .map(n => Math.round(1e5 * n)).join(',');
      keys.push(key);
      if (!groups.has(key)) groups.set(key, new THREE.Vector3());
      groups.get(key).add(new THREE.Vector3().fromBufferAttribute(normal, i));
    }
    for (let i = 0; i < position.count; i++) {
      const n = groups.get(keys[i]).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }

  function bake(id) {
    const positions = [], normals = [], colors = [], indices = [];
    const v = new THREE.Vector3();
    let rotor;

    // Store colors in linear space and softly darken the underside of each part.
    function add(g, color, at = [0, 0, 0], turn) {
      if (turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)));
      g.translate(...at);
      const {position, normal} = g.attributes;
      const offset = positions.length / 3;
      const c = new THREE.Color(color);
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i);
        positions.push(v.x, v.y, v.z);
        const shade = (.9 + .14 * v.y) * (1 + .08 * Math.min(0, normal.getY(i)));
        colors.push(c.r * shade, c.g * shade, c.b * shade);
        normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      }
      for (let i = 0; i < (g.index?.count ?? position.count); i++) {
        indices.push(offset + (g.index ? g.index.getX(i) : i));
      }
      g.dispose();
    }

    // Project each face of the subdivided cube onto a smaller box plus a round
    // rim. The broad flat middle stays planar, including for very thin parts.
    function box(color, at, size, radius, turn, divisions = 3) {
      if (!radius) return add(new THREE.BoxGeometry(...size), color, at, turn);
      const g = new THREE.BoxGeometry(1, 1, 1, divisions, divisions, divisions);
      const {position, normal} = g.attributes;
      const r = Math.min(radius, Math.min(...size) * .499);
      const corner = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i);
        for (let a = 0; a < 3; a++) {
          const u = v.getComponent(a);
          corner.setComponent(a, Math.sign(u) * (size[a] / 2 - r));
          v.setComponent(a, Math.sign(u) * Math.max(0, Math.abs(u) - .5 / divisions - 1e-6));
        }
        v.normalize();
        normal.setXYZ(i, v.x, v.y, v.z);
        corner.addScaledVector(v, r);
        position.setXYZ(i, corner.x, corner.y, corner.z);
      }
      add(g, color, at, turn);
    }

    function oval(color, at, radii, tilt = 0, segments = 10) {
      const g = new THREE.SphereGeometry(1, segments, Math.max(6, segments / 2));
      g.scale(...radii);
      add(g, color, at, tilt ? [0, 0, tilt] : undefined);
    }

    function lathe(color, points, at, turn, segments = 20) {
      const profile = points.map(([r, y]) => new THREE.Vector2(r, y));
      add(new THREE.LatheGeometry(profile, segments), color, at, turn);
    }

    function disc(color, at, r, h, turn, segments = 16) {
      add(new THREE.CylinderGeometry(r, r, h, segments), color, at, turn);
    }

    // Round the corners in the XY outline before beveling its front and back.
    function prism(color, points, softness, depth, edge, at, turn) {
      const shape = new THREE.Shape();
      const corners = points.map(([x, y]) => new THREE.Vector2(x, y));
      corners.forEach((p, i) => {
        const before = p.clone().lerp(corners[(i + corners.length - 1) % corners.length], softness);
        const after = p.clone().lerp(corners[(i + 1) % corners.length], softness);
        if (i === 0) shape.moveTo(before.x, before.y);
        else shape.lineTo(before.x, before.y);
        shape.quadraticCurveTo(p.x, p.y, after.x, after.y);
      });
      shape.closePath();
      extrude(color, shape, depth, edge, at, turn);
    }

    function extrude(color, shape, depth, edge, at, turn, segments = 3) {
      const g = new THREE.ExtrudeGeometry(shape, {
        curveSegments: segments, depth: depth - 2 * edge,
        bevelThickness: edge, bevelSize: edge, bevelSegments: 2
      });
      smoothBevel(g);
      g.translate(0, 0, edge - depth / 2);
      add(g, color, at, turn);
    }

    function arch() {
      const wall = new THREE.Shape();
      wall.moveTo(-.46,.04);
      wall.lineTo(-.46,.96);
      wall.lineTo(.46,.96);
      wall.lineTo(.46,.04);
      wall.lineTo(.323,.04);
      wall.absarc(0,.443,.323,0,PI,false);
      wall.lineTo(-.323,.04);
      wall.closePath();
      extrude(0xffce55,wall,.58,.04,undefined,undefined,10);
      // An inset, open horseshoe on each face leaves a real passage.
      const trim = new THREE.Shape();
      trim.absarc(0,.443,.426,0,PI,false);
      trim.absarc(0,.443,.329,PI,0,true);
      trim.closePath();
      for (const side of [-1,1]) {
        extrude(0xff8a23,trim,.046,.012,[0,0,.287*side],undefined,10);
        prism(0xfff3b3,[[-.061,.755],[.061,.755],[.089,.912],[-.089,.912]],
          .18,.048,.013,[0,0,.308*side]);
        for (const x of [-.377,.377]) {
          box(0xff8a23,[x,.24,.288*side],[.12,.435,.045],.014);
        }
      }
      for (const x of [-.392,.392]) {
        for (const y of [.054,.438]) box(0xffa121,[x,y,0],[.216,.108,.672],.025);
      }
    }

    // Two thin brush strokes and a knot follow the tread of each step.
    function stairs() {
      for (let i=0; i<3; i++) {
        const h=(i+1)/3, z=(1-i)/3;
        box(i===1 ? 0xe68731 : 0xd9782a,[0,(h-.062)/2,z],[.945,h-.062,1/3],.031);
        box(0xffb654,[0,h-.045,z],[1,.09,1/3],.03);
        const knot=i===1 ? -.166 : .232;
        for (const sign of [-1,1]) {
          const grain = new THREE.PlaneGeometry(.865,.013,14,1);
          const p=grain.attributes.position;
          for (let j=0;j<p.count;j++) {
            const x=p.getX(j);
            p.setY(j,p.getY(j)+sign*(.039+.044*Math.exp(-52*(x-knot)**2))+.015*Math.sin(11*x+i));
          }
          add(grain,sign>0 ? 0xe18b31 : 0xffcf77,[0,h+.0008,z],[-PI/2,0,0]);
        }
        add(new THREE.RingGeometry(.45,1,12).scale(.059,.029,1),0xdd8029,
          [knot,h+.001,z],[-PI/2,0,0]);
      }
    }

    function fence() {
      for (const y of [.264,.646]) box(0xffecbc,[0,y,-.044],[1,.132,.085],.021);
      for (const x of [-.412,.412]) {
        box(0xe99136,[x,.431,0],[.165,.862,.168],.034);
        box(0xffb945,[x,.849,0],[.176,.096,.189],.028);
        oval(0xffac21,[x,.914,0],[.083,.086,.083]);
      }
      const slat=[[-.07,.054],[.07,.054],[.07,.738],[0,.824],[-.07,.738]];
      for (const x of [-.214,0,.214]) {
        prism(0xfff9e7,slat,.091,.101,.016,[x,0,.039]);
        for (const y of [.264,.646]) disc(0xe18b32,[x,y,.09],.024,.012,horizontal,8);
      }
    }

    function water() {
      // The tint runs from deep blue to turquoise on all four edges.
      box(0xffffff,[0,.4995,0],[.999,.999,.999],.025,null,5);
      const deep=new THREE.Color(0x107de0), surface=new THREE.Color(0x24d8eb);
      const c=new THREE.Color();
      for (let i=0;i<positions.length;i+=3) {
        c.copy(deep).lerp(surface,positions[i+1]**2);
        colors[i]*=c.r; colors[i+1]*=c.g; colors[i+2]*=c.b;
      }
      // Thin, tapering paint strokes on the top and all four sides.
      function ripple(color, x, y, width, thickness, turn) {
        const g=new THREE.PlaneGeometry(width,thickness,20,1);
        const p=g.attributes.position;
        for (let i=0;i<p.count;i++) {
          const t=p.getX(i)/width;
          const wave=(Math.sin(PI*(3.65*t+.41))-.36*Math.cos(PI*7.3*t))*.068*width;
          p.setX(i,p.getX(i)+x);
          p.setY(i,y+wave+p.getY(i)*Math.sqrt(Math.max(0,1-4*t*t)));
        }
        g.translate(0,0,.5);
        add(g,color,[0,.5,0],turn);
      }
      const top=[-PI/2,0,0];
      ripple(0xe9ffff,-.082,.239,.615,.052,top);
      ripple(0x91ffff,.118,.022,.531,.045,top);
      ripple(0xf4ffff,-.03,-.21,.704,.057,top);
      for (let i=0;i<4;i++) {
        const turn=[0,i*PI/2,0];
        ripple(0xd8fffe,-.043,.245,.718,.06,turn);
        ripple(0x70e6f8,.128,.079,.427,.038,turn);
        ripple(0x43c7ed,-.122,-.155,.484,.026,turn);
      }
    }

    function bridge() {
      // Adjacent decks and rails meet at x = ±.5, rising slightly at mid-span.
      const start=positions.length;
      for (let i=-2;i<=2;i++) {
        box(i%2 ? 0xf19e47 : 0xffbf69,[.2*i,.268,0],[.2,.114,.954],.024);
      }
      // Bend the deck vertically so the plank edges keep their common x coordinates.
      for (let i=start;i<positions.length;i+=3) {
        const x=positions[i];
        positions[i+1]-=.36*x*x;
        v.fromArray(normals,i);
        v.x+=.72*x*v.y;
        v.normalize().toArray(normals,i);
      }
      for (const side of [-1,1]) {
        const z=.401*side;
        for (const x of [-.378,.378]) {
          box(0xb85c25,[x,.468,z],[.131,.936,.139],.026);
          box(0xffbc51,[x,.927,z],[.161,.146,.167],.037);
          disc(0xffdd87,[x,.568,z+.071*side],.032,.017,horizontal,10);
        }
        for (const y of [.161,.884]) {
          const beam=new THREE.BoxGeometry(1,.107,.111,12,1,1);
          const p=beam.attributes.position;
          for (let i=0;i<p.count;i++) p.setY(i,p.getY(i)-.45*p.getX(i)**2);
          beam.computeVertexNormals();
          add(beam,y>.5 ? 0xf49c3c : 0x9c4c1d,[0,y,z]);
        }
      }
    }

    function windmill() {
      // Tapered plaster tower, a tiled cap, brass finial and teal door.
      lathe(cream,[[0,.02],[.345,.02],[.22,.672],[0,.672]]);
      lathe(0xd5702b,[[0,0],[.352,0],[.363,.018],[.359,.073],[.345,.088],[0,.088]]);
      lathe(poppy,[[0,.641],[.287,.641],[.307,.668],[.298,.7],
        [.167,.807],[.091,.91],[.034,.96],[0,.96]]);
      oval(yellow,[0,.959,0],[.041,.041,.041]);
      for (let i=0;i<4;i++) {
        const a=i*PI/2;
        const at=(r,y)=>[r*Math.sin(a),y,r*Math.cos(a)];
        const door=i%2===0;
        const y=door ? .136 : .357;
        const r=door ? .324 : .284;
        box(0xae5521,at(r,y),[.148,door ? .257 : .174,.036],.017,[0,a,0]);
        box(0x167f9b,at(r+.015,y),[.111,door ? .241 : .134,.027],.013,[0,a,0]);
        if (door) oval(yellow,at(r+.03,y),[.016,.016,.016]);
        else box(cream,at(r+.028,y),[.109,.018,.016],0,[0,a,0]);
      }
      const hub=[0,.573,.374];
      disc(0x994824,[0,hub[1],.316],.072,.21,horizontal);
      rotor={start:positions.length/3, x:hub[0], y:hub[1], z:hub[2]};
      for (let i=0;i<4;i++) {
        const a=PI*.205+i*PI/2;
        const at=(r,z)=>[r*Math.sin(a),hub[1]+r*Math.cos(a),z];
        const turn=[0,0,-a];
        box(0x9d4b19,at(.198,.37),[.051,.395,.052],.015,turn);
        box(0xe78721,at(.275,.382),[.135,.277,.047],.017,turn);
        box(0xffeb87,at(.274,.404),[.099,.237,.019],.009,turn);
        for (const r of [.226,.315]) box(0xe58a24,at(r,.414),[.103,.014,.011],0,turn);
      }
      disc(0xe97b20,hub,.089,.088,horizontal);
      oval(yellow,[0,hub[1],.425],[.07,.07,.046],0,14);
      rotor.end=positions.length/3;
    }

    function boat() {
      const hull=[[-.456,.228],[-.346,.035],[.306,.035],[.456,.228]];
      prism(0x167cc9,hull,.261,.4,.041);
      box(0xffaf32,[0,.252,0],[1,.071,.397],.034);
      disc(0xb25a26,[.072,.604,0],.028,.694,null,12);
      oval(yellow,[.072,.966,0],[.035,.035,.035]);
      prism(poppy,[[.095,.949],[.32,.889],[.095,.851]],.095,.053,.012);
      prism(poppy,[[-.406,.341],[.011,.341],[.011,.885]],.081,.086,.022);
      prism(cream,[[-.329,.417],[.01,.417],[.01,.502],[-.263,.502]],.085,.098,.009);
      prism(cream,[[.137,.341],[.416,.341],[.137,.751]],.105,.08,.019);
      for (const z of [-.205,.205]) {
        for (const x of [-.214,0,.214]) {
          disc(0xffdf7b,[x,.143,z],.057,.021,horizontal);
          disc(0x184f8e,[x,.143,z*1.05],.035,.017,horizontal);
        }
      }
    }

    function planks() {
      for (let i = 0; i < 3; i++) {
        const y = (i + .5) / 3;
        box([0xe98b3a, 0xf3a958, 0xee9842][i], [0, y, 0], [1, 1 / 3, .991], .034);
        for (const side of [-1, 1]) {
          const knot = i === 1 ? -.19 : .23;
          for (const sign of [-1, 1]) {
            const line = new THREE.PlaneGeometry(.902, .015, 12, 1);
            const p = line.attributes.position;
            for (let j = 0; j < p.count; j++) {
              const x = p.getX(j);
              const swell = .061 * Math.exp(-46 * (x-knot) ** 2);
              p.setY(j, p.getY(j) + sign*(.033+swell) + .021*Math.sin(9*x+i));
            }
            add(line, sign > 0 ? 0xcf742d : 0xffbb6a, [0,y,.496*side],
              side < 0 ? [0,PI,0] : null);
          }
          const ring = new THREE.RingGeometry(.55, 1, 12).scale(.062,.037,1);
          add(ring, 0xb96021, [knot*side, y, .497*side], side < 0 ? [0,PI,0] : null);
        }
      }
    }

    function windowBlock() {
      box(0x158bda, [0, .5, 0], [1, 1, .96], .046);
      for (const side of [-1, 1]) {
        box(0x84e5fc, [0, .5, .467*side], [.83, .83, .036], .012);
        for (const offset of [-.205, .205]) {
          box(0xd5fbff, [offset, .72, .485*side], [.07, .22, .005], 0, [0, 0, -.62]);
          box(0xb9f5ff, [offset, .29, .485*side], [.046, .255, .005], 0, [0, 0, -.62]);
        }
      }
      box(cream, [0, .5, 0], [.071, .85, 1], .015);
      box(cream, [0, .5, 0], [.85, .071, .999], .015);
    }

    function door() {
      box(0x9f4c1d, [0, .5, 0], [1, 1, .88], .05);
      const arch = new THREE.Shape();
      arch.moveTo(-.407, 0);
      arch.lineTo(-.407, .51);
      arch.absarc(0, .51, .407, PI, 0, true);
      arch.lineTo(.407, 0);
      arch.closePath();
      const board = new THREE.ExtrudeGeometry(arch, {depth:.914, bevelEnabled:false, curveSegments:9});
      board.translate(0, 0, -.457);
      add(board, 0xf2993e);
      for (const x of [-.205, 0, .205]) {
        const h = x === 0 ? .917 : .861;
        box(0xb95619, [x, h/2, 0], [.014, h, .919], 0);
      }
      for (const side of [-1, 1]) {
        for (const y of [.175, .595]) {
          box(0x793c24, [-.325*side, y, .46*side], [.166, .072, .032], .015);
        }
        oval(yellow, [.27*side, .408, .46*side], [.075, .075, .04]);
      }
    }

    function star() {
      const points = Array.from({length:10}, (_, i) => {
        const a = i * PI / 5;
        const r = i % 2 ? .235 : .49;
        return [Math.sin(a) * r, Math.cos(a) * r];
      });
      prism(0xffc307, points, .29, .32, .065);
    }

    function ball() {
      for (const [from, to, color] of [[0,8,0x8ad912],[8,11,cream],[11,19,0x87d410]]) {
        const g = new THREE.SphereGeometry(.5, 28, to-from, 0, 2*PI, PI*from/19, PI*(to-from)/19);
        add(g, color, [0,.5,0], [.14,0,.56]);
      }
    }

    function wheel() {
      const center = [0,.5,0];
      lathe(0x243451, [[.235,-.14],[.355,-.151],[.423,-.126],[.461,-.073],
        [.461,.073],[.423,.126],[.355,.151],[.235,.14]], center, horizontal, 24);
      for (let i = 0; i < 16; i++) {
        const a = i * PI / 8;
        box(0x314566, [.459*Math.sin(a), .5+.459*Math.cos(a), 0], [.125,.081,.218], 0, [0,0,-a]);
      }
      disc(0xee7017, center, .27, .284, horizontal, 24);
      for (const side of [-1,1]) {
        add(new THREE.TorusGeometry(.226, .043, 6, 24), yellow, [0,.5,.14*side]);
      }
      disc(0x8b9ab2, center, .1, .34, horizontal);
      disc(0xf4f7fb, center, .071, .35, horizontal);
    }

    function rocket() {
      lathe(cream, [[0,.112],[.14,.112],[.211,.31],[.216,.55],[.185,.73],[0,.73]]);
      lathe(poppy, [[.185,.73],[.17,.786],[.097,.928],[.038,.99],[0,1]]);
      disc(0x56637e, [0,.105,0], .139,.117);
      disc(poppy, [0,.154,0], .173,.063);
      const fin = [[.116,.43],[.307,.321],[.377,.023],[.288,.038],[.142,.192]];
      for (let i = 0; i < 4; i++) {
        prism(poppy, fin, .18, .092, .022, [0,0,0], [0,i*PI/2,0]);
      }
      disc(0xf7a11b, [0,.527,.192], .14, .055, horizontal, 20);
      oval(0x0973ce, [0,.527,.218], [.115,.115,.036], 0, 16);
      oval(0xcafcff, [-.038,.57,.246], [.028,.024,.008]);
    }

    function tree() {
      lathe(0xae5723, [[0,0],[.157,0],[.125,.09],[.09,.49],[0,.49]], undefined, undefined, 10);
      oval(0x52a622, [0,.52,0], [.354,.24,.29], 0, 14);
      oval(0x70be1b, [-.195,.59,0], [.279,.243,.27], 0, 14);
      oval(0x61b523, [.195,.59,0], [.279,.243,.27], 0, 14);
      oval(0x7dca23, [0,.744,0], [.286,.263,.275], 0, 14);
    }

    function flower() {
      disc(0x44a72d, [0,.33,0], .035,.66, undefined, 10);
      oval(0x7bc936, [-.115,.225,0], [.17,.076,.063], -.51);
      oval(0x54bb22, [.122,.162,0], [.17,.076,.063], .51);
      for (let i = 0; i < 5; i++) {
        const a = i * PI * 2/5;
        oval(i % 2 ? 0xff5499 : 0xff78b1,
          [Math.sin(a)*.195,.65+Math.cos(a)*.195,0], [.147,.187,.094], -a, 14);
      }
      oval(0xffcb11, [0,.65,0], [.154,.154,.116], 0,16);
    }

    function light() {
      disc(0x2665b7, [0,.167,0], .142,.267);
      for (let i = 0; i < 3; i++) {
        disc(sky, [0, .071+i*.091,0], .169,.047);
      }
      lathe(0xffce19, [[0,.281],[.167,.281],[.173,.362],[.217,.427],
        [.285,.528],[.32,.641],[.309,.765],[.272,.845],[.209,.918],
        [.133,.968],[.071,.993],[0,1]], undefined, undefined, 24);
      oval(0xfff8ac, [-.161,.826,.201], [.048,.097,.048], -.59);
      oval(0xfffadc, [-.229,.688,.218], [.027,.03,.026]);
    }

    function ladder() {
      for (const x of [-.253,.253]) {
        box(0xf38626, [x,.5,0], [.098,1,.125],.039);
      }
      for (let i = 0; i < 4; i++) {
        box(0xffb329, [0,.16+.224*i,0], [.43,.083,.092],.025);
      }
    }

    function flag() {
      lathe(0xe88521, [[0,0],[.221,0],[.226,.077],[.201,.11],[.118,.121],[0,.121]], [-.12,0,0]);
      disc(0xffbd4d, [-.12,.5,0], .04,.88,undefined,10);
      oval(yellow, [-.12,.934,0], [.066,.066,.066]);
      const banner = new THREE.BoxGeometry(.593,.339,.036, 10, 3, 1);
      const p = banner.attributes.position;
      for (let i=0; i<p.count; i++) {
        const t = p.getX(i)/.593+.5;
        p.setY(i, p.getY(i)*(1.15-.75*t**2) + .034*Math.sin(2*PI*t) - t*.062);
        p.setZ(i, p.getZ(i) + .081*Math.sin(2*PI*t));
      }
      banner.computeVertexNormals();
      add(banner, poppy, [.193,.705,0]);
    }

    const designs = {
      red: () => box(poppy, [0,.5,0], [1,1,1], .071, null, 5),
      blue: () => box(sky, [0,.5,0], [1,1,1], .071, null, 5),
      green: () => box(0x70c524, [0,.5,0], [1,1,1], .071, null, 5),
      arch, stairs, fence, water, bridge, windmill, boat,
      brick: () => {
        box(yellow, [0,.25,0], [1,.5,1], .044);
        for (const x of [-.25,.25]) box(0xffc321, [x,.75,0], [.5,.5,1], .038);
      },
      triangle: () => prism(0xff7620, [[-.5,0],[.5,0],[0,1]], .07, 1, .032),
      wood: planks, window: windowBlock, door, star, ball, wheel, rocket, tree, flower, light, ladder, flag
    };
    designs[id]();

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(v).clone();
    const center = geometry.boundingBox.getCenter(v);
    if (rotor) {
      rotor.x-=center.x;
      rotor.y=(rotor.y-geometry.boundingBox.min.y)/size.y;
      rotor.z-=center.z;
      geometry.userData.rotor=rotor;
    }
    geometry.translate(-center.x, -geometry.boundingBox.min.y, -center.z);
    // Preserve the width of stackable blocks, including the rounded roof.
    geometry.scale(1 / (id === 'triangle' ? size.x : Math.max(size.x, 1)), 1 / size.y, 1 / Math.max(size.z, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }

  return function makeToy(id) {
    if (!cache.has(id)) cache.set(id, bake(id));
    const mesh = new THREE.Mesh(cache.get(id), paint);
    mesh.castShadow = mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.name = id;
    group.add(mesh);
    return group;
  };
}
