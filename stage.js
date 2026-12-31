'use strict';

function createStage() {
  const actor = $('actor');
  const head = $('head');
  const holder = $('stunt');
  const bubble = $('bubble');
  const effects = $('effects');
  const gaze = $('gaze');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const timers = new Set();
  const running = new Set();
  let complete = null;

  // A round owns its timers and tweens. Switching roles cancels the whole performance.
  function at(ms, fn) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  }

  function wait(ms) {
    return new Promise(resolve => {
      complete = resolve;
      at(ms, () => {
        complete = null;
        resolve();
      });
    });
  }

  function animate(node, frames, duration, options = {}) {
    const motion = node.animate(frames, { duration, easing: 'ease-in-out', ...options });
    running.add(motion);
    motion.onfinish = () => {
      if (motion.effect.getTiming().fill !== 'forwards') running.delete(motion);
    };
    return motion;
  }

  function reset() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    for (const motion of running) motion.cancel();
    running.clear();
    complete?.();
    complete = null;
    actor.className = '';
    holder.replaceChildren();
    effects.replaceChildren();
    gaze.style.transform = '';
  }

  function pop(node) {
    if (reduced.matches) return;
    animate(node, [{transform:'scale(.87)'}, {transform:'scale(1.035)'}, {transform:'scale(1)'}], 300);
  }

  function arrive() {
    if (reduced.matches) return;
    animate(head, [
      {transform: 'translateY(76%) rotate(-9deg)'},
      {transform: 'translateY(-3%) rotate(3deg)', offset: .65},
      {transform: 'rotate(-1.5deg)'}
    ], 610);
    for (const paw of actor.querySelectorAll('.paw')) {
      animate(paw, [{transform:'scale(.08)'}, {transform:'scale(1.08)'}, {transform:'scale(1)'}], 320);
    }
  }

  function nod() {
    if (reduced.matches) return;
    animate(head, [{transform: 'none'}, {transform:'translateY(5%) rotate(6deg)'}, {transform:'translateY(-1%) rotate(-2deg)'}], 430);
  }

  function lookAt(x, y) {
    const rect = actor.getBoundingClientRect();
    const dx = (x - rect.left - rect.width / 2) / rect.width;
    const dy = (y - rect.top - rect.width * .39) / rect.width;
    gaze.style.transform = 'translate(' + Math.tanh(dx * 2) * 3.2 + '%, ' + Math.tanh(dy * 2) * 9 + '%)';
  }

  document.addEventListener('pointermove', event => {
    if (!$('playroom').hidden && event.pointerType === 'mouse' && !actor.classList.contains('acting')) lookAt(event.clientX, event.clientY);
  });
  document.addEventListener('pointerleave', () => { gaze.style.transform = ''; });

  function prop(toy, left, top, width) {
    const item = document.createElement('img');
    item.alt = '';
    item.src = imageOf(toy);
    item.style.cssText = `left:${left}%;top:${top}%;width:${width}%`;
    holder.append(item);
    return item;
  }

  function flyFrom(item, source, angle = 0, duration = 440) {
    const a = source.getBoundingClientRect();
    const b = item.getBoundingClientRect();
    lookAt(a.left + a.width / 2, a.bottom);
    at(220, () => { gaze.style.transform = ''; });
    const x = a.left + a.width / 2 - b.left - b.width / 2;
    const y = a.top + a.height / 2 - b.top - b.height / 2;
    const scale = source.tagName === 'IMG' ? a.width / b.width : .3;
    const lift = actor.offsetWidth * .27;
    const frames = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const u = 1 - t;
      const height = y * u - lift * 4 * u * t;
      frames.push({transform:`translate(${x * u}px, ${height}px) rotate(${-22*u + angle*t}deg) scale(${scale * u + t})`});
    }
    if (!reduced.matches) animate(item, frames, duration, {easing:'ease-out'});
    item.style.transform = 'rotate(' + angle + 'deg)';
    sound.effect(360, 990);
  }

  function hold(toy) {
    actor.classList.add('holding');
    const item = prop(toy, 50, 76, toy.id === 'rocket' ? 26 : 31);
    item.className = 'held';
    return item;
  }

  function catchToy(toy, source) {
    const item = hold(toy);
    flyFrom(item, source);
    nod();
    at(400, () => {
      actor.classList.add('happy');
      sound.effect(600, 200);
    });
    at(610, () => actor.classList.remove('happy'));
    return wait(620);
  }

  function scatter(x, y, style, count, spread) {
    if (reduced.matches) return;
    const colors = ['#fffdd7', '#ffda36', '#ff7252', '#16d398', '#2ca9ff', '#f596c4'];
    const size = actor.offsetWidth;
    for (let i = 0; i < count; i++) {
      const spark = style === 'spark';
      const bit = document.createElement(spark ? 'div' : 'i');
      bit.className = style;
      bit.style.left = x + 'px';
      bit.style.top = y + 'px';
      if (spark) {
        bit.innerHTML = icon('spark');
        bit.style.color = colors[i % 2];
      } else if (style === 'confetti') bit.style.backgroundColor = colors[i % colors.length];
      const theta = i / count * Math.PI * 2 + Math.random() * .4;
      const r = size * spread * (.6 + Math.random() * .4);
      const dx = Math.sin(theta) * r;
      const dy = Math.cos(theta) * r * .8;
      const spin = spark ? 35 : Math.random() * 480;
      effects.append(bit);
      const particle = animate(bit, [
        {opacity: 0, transform:'scale(.15)'},
        {opacity:1, transform:`translate(${dx*.68}px, ${dy*.76}px) rotate(${spin*.4}deg) scale(1)`, offset:.3},
        {opacity:0, transform:`translate(${dx}px, ${dy + r*.38}px) rotate(${spin}deg) scale(.55)`}
      ], 520 + Math.random() * 450, {easing:'ease-out'});
      particle.addEventListener('finish', () => bit.remove());
    }
  }

  function burst(node, count = 8, spread = .34, style = 'spark') {
    const r = node.getBoundingClientRect();
    scatter(r.left + r.width / 2, r.top + r.height / 2, style, count, spread);
  }

  function gesture(emotion, start, duration) {
    at(start, () => actor.classList.add(emotion));
    at(start + duration, () => actor.classList.remove(emotion));
  }

  function vanish(item, start) {
    at(start, () => {
      burst(item, 6, .27, 'puff');
      animate(item, [{opacity:1}, {opacity:0}], 160, {fill:'forwards'});
      sound.effect(450, 170, .14, .05);
    });
  }

  function hat(toy, source) {
    // Lower the head behind the sill to leave room for the hat.
    const item = prop(toy, 50, 9, 31);
    flyFrom(item, source, -9);
    animate(head, [
      {transform:'none'}, {transform:'translateY(15%) scale(.98,.85)',offset:.2},
      {transform:'translateY(3%) rotate(-6deg) scale(1,.89)',offset:.37},
      {transform:'translateY(4%) rotate(5deg) scale(1,.91)',offset:.62},
      {transform:'translateY(4%) rotate(-4deg) scale(1,.92)',offset:.85},
      {transform:'none'}
    ], 2050);
    at(425, () => {
      burst(item);
      sound.effect(300, 100, .19, .13);
      animate(item, [
        {transform:'rotate(-9deg)'}, {transform:'translate(13%, 13%) rotate(0deg)',offset:.09},
        {transform:'translate(-16%, -8%) rotate(-16deg)',offset:.27},
        {transform:'translate(12%, 0) rotate(9deg)',offset:.65},
        {transform:'rotate(-9deg)'}
      ], 1330);
    });
    gesture('happy', 550, 840);
    vanish(item, 1680);
    return wait(2050);
  }

  function phone(toy, source) {
    const item = prop(toy, 12, 48, 37);
    flyFrom(item, source, 74);
    const paw = actor.querySelector('.left');
    actor.classList.add('calling');
    animate(paw, [
      {transform: 'none'},
      {transform: 'translate(-14%, -114%) rotate(67deg)', offset: .24},
      {transform: 'translate(-14%, -128%) rotate(80deg)', offset: .5},
      {transform: 'translate(-14%, -114%) rotate(67deg)', offset: .83},
      {transform: 'none'}
    ], 1930);
    gesture('surprised', 430, 300);
    gesture('happy', 890, 720);
    at(430, () => {
      burst(item, 8, .33);
      animate(item, [
        {transform:'rotate(74deg)'}, {transform:'translateY(-8%) rotate(81deg)'},
        {transform:'rotate(74deg)'}
      ], 1250);
      for (const t of [0, 130, 600, 730]) at(t, () => sound.effect(540, 790, .17, .06, 'triangle'));
    });
    animate(head, [
      {transform:'none'}, {transform:'rotate(-11deg)', offset:.28},
      {transform:'rotate(-5deg)', offset:.53}, {transform:'rotate(-12deg)', offset:.79},
      {transform:'none'}
    ], 1930);
    vanish(item, 1650);
    return wait(1950);
  }

  function star(toy, source) {
    const item = prop(toy, 37, 38, 27);
    flyFrom(item, source, 360);
    at(430, () => {
      const other = prop(toy, 63, 38, 27);
      actor.classList.add('starry');
      pop(other);
      burst(other, 14, .51);
      for (const eye of [other, item]) {
        animate(eye, [{transform:'rotate(0deg)'}, {transform:'rotate(360deg)'}], 1250);
      }
      sound.effect(770, 1700, .25, .058);
      at(450, () => burst(item, 11, .56));
      vanish(other, 1190);
    });
    animate(head, [{transform:'none'}, {transform:'translateY(3%)'}, {transform:'none'}], 1350);
    vanish(item, 1620);
    at(1690, () => actor.classList.remove('starry'));
    gesture('happy', 1690, 430);
    return wait(2020);
  }

  function bounce(toy, source) {
    const item = prop(toy, 65, 49, 28);
    flyFrom(item, source, 130);
    gesture('surprised', 240, 1240);
    at(430, () => {
      // The ball traverses short parabolic arcs between paws.
      const positions = [[0,0], [-1.44,.57], [.66,.49], [-.53,.12]];
      const frames = [];
      for (let i = 0; i < positions.length - 1; i++) {
        const [x0,y0] = positions[i];
        const [x1,y1] = positions[i + 1];
        at(i * 450, () => {
          sound.effect(290, 740, .22, .09);
          if (i) animate(actor.querySelector(i === 1 ? '.left' : '.right'),
            [{transform:'none'}, {transform:'translateY(-44%)'}, {transform:'none'}], 260);
        });
        for (let j = 0; j < 15; j++) {
          const t = j / 15;
          const x = x0 + t * (x1-x0);
          const y = y0 + t * (y1-y0) - (4.9 - i*.38) * t * (1-t);
          frames.push({transform:`translate(${x*100}%,${y*100}%) rotate(${130+200*(i+t)}deg)`});
        }
      }
      frames.push({transform:'translate(-53%,12%) rotate(730deg)'});
      animate(item, frames, 1350, {easing:'linear', fill:'forwards'});
    });
    at(900, () => { gaze.style.transform = 'translate(-3%, 4%)'; });
    at(1350, () => { gaze.style.transform = 'translate(3%, 4%)'; });
    gesture('happy', 1690, 420);
    vanish(item, 1790);
    return wait(2100);
  }

  function ride(toy, source) {
    const wheel = toy.id === 'wheel';
    const item = wheel ? prop(toy, 71, 105, 49) : prop(toy, 88, 75, 51);
    const rect = actor.getBoundingClientRect();
    const size = rect.width;
    const exit = (innerWidth - rect.left) / size * 100;
    const hop = wheel ? 'rotate(-7deg)' : 'rotate(13deg)';
    const seated = `translate(7%, -11%) ${hop} scale(.76)`;
    // The body pivots towards screen left, the wheel drives backwards to the right.
    actor.classList.add('riding');
    animate(actor.querySelector('.body'), [
      {transform: 'translateY(-36%) scale(' + (wheel ? '.44' : '-.44') + ',.44)'},
      {transform: wheel ? 'none' : 'scaleX(-1)'}
    ], 270);
    if (!wheel) actor.classList.add('launch');
    flyFrom(item, source, 0, 530);
    gesture('surprised', 80, 740);
    gesture('happy', 940, 890);
    animate(head, [
      {transform:'none'}, {transform:wheel ? 'translateX(-9%) rotate(-5deg)' : 'translateX(-5%) rotate(5deg)'}
    ], 530, {fill:'forwards'});
    const travel = wheel ? [
      {transform:'translate(-4%, -14%) rotate(-13deg) scale(.74)', offset:.51},
      {transform:'translate(35%, -7%) rotate(-17deg) scale(.75)', offset:.66},
      {transform:`translate(${exit+30}%, -12%) rotate(-23deg) scale(.75)`}
    ] : [
      {transform:'translate(6%, -1%) rotate(22deg) scale(.75)', offset:.51},
      {transform:'translate(30%, -37%) rotate(32deg) scale(.74)', offset:.69},
      {transform:'translate(135%, -255%) rotate(34deg) scale(.6)'}
    ];
    animate(actor, [
      {transform:'none'},
      {transform:'translate(0,-18%) scale(.76)',offset:.15},
      {transform:seated,offset:.28},
      {transform:seated,offset:.42},
      ...travel
    ], 2000, {easing:'linear', fill:'forwards'});
    animate(bubble, [{opacity:1}, {opacity:0,offset:.4}, {opacity:0}], 1300, {delay:750, fill:'forwards'});
    at(525, () => {
      burst(item, 10);
      sound.effect(180, 68, .18, .14, 'triangle');
    });
    at(955, () => {
      if (wheel) animate(item, [{transform:'none'}, {transform:'rotate(1540deg)'}], 1040, {easing:'ease-in'});
      sound.effect(wheel ? 150 : 220, wheel ? 720 : 1350, 1.1, .12, 'triangle');
      for (let t = 0; t < 800; t += 100) {
        at(t, () => {
          const pos = item.getBoundingClientRect();
          scatter(pos.left, pos.bottom, 'puff', 4, .2);
        });
      }
    });
    at(2050, () => {
      actor.classList.remove('riding','launch');
      holder.replaceChildren();
      for (const anim of [...running]) {
        if ([head, actor, bubble].includes(anim.effect.target)) anim.cancel();
      }
      arrive();
      sound.effect(230, 760, .3);
    });
    return wait(2640);
  }

  function discover(toy, source) {
    if (['triangle','brick'].includes(toy.id)) return hat(toy, source);
    const item = hold(toy);
    flyFrom(item, source);
    const lift = ['ladder','tree','flag'].includes(toy.id);
    gesture('happy', 490, 880);
    at(450, () => {
      if (toy.id === 'light') item.style.filter = 'drop-shadow(0 0 1.6em gold)';
      burst(item, 12, .46);
      sound.effect(410,1030,.18);
      animate(item, [
        {transform:'none'}, {transform:lift ? 'translateY(-32%) rotate(-14deg)' : 'rotate(-14deg)'},
        {transform:'rotate(13deg)'}, {transform:'none'}
      ], 860);
      nod();
    });
    vanish(item, 1370);
    return wait(1570);
  }

  function act(toy, source, correct) {
    actor.classList.remove('holding');
    actor.classList.add('acting');
    holder.replaceChildren();
    if (correct) at(520, () => burst(bubble, 32, .75, 'confetti'));
    if (reduced.matches) {
      hold(toy);
      gesture('happy', 240, 950);
      return wait(1470);
    }
    const reactions = {red:hat, blue:phone, star, ball:bounce, wheel:ride, rocket:ride};
    return (reactions[toy.id] || discover)(toy, source);
  }

  return {arrive, pop, reset, nod, catchToy, hold, act};
}
