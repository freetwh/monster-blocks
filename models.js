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
      const g = new THREE.ExtrudeGeometry(shape, {
        curveSegments: 3, depth: depth - 2 * edge,
        bevelThickness: edge, bevelSize: edge, bevelSegments: 2
      });
      smoothBevel(g);
      g.translate(0, 0, edge - depth / 2);
      add(g, color, at, turn);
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
    geometry.translate(-center.x, -geometry.boundingBox.min.y, -center.z);
    // Preserve the width of stackable blocks, including the rounded roof.
    geometry.scale(1 / (id === 'triangle' ? size.x : Math.max(size.x, 1)), 1 / size.y, 1 / Math.max(size.z, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }

  return function makeToy(id) {
    if (GEAR.includes(id)) return createGearModel(THREE,id);
    if (!cache.has(id)) cache.set(id, bake(id));
    const mesh = new THREE.Mesh(cache.get(id), paint);
    mesh.castShadow = mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.name = id;
    group.add(mesh);
    return group;
  };
}
