'use strict';

// The order on the board determines sides for old saves. Explicit crowns and
// equipment belong to a light's cell. A match only moves temporary actors.
function bulbLineup(cells) {
  const roster=[];
  for (const b of cells.values()) {
    if (b.id!=='light' || cells.has(cellKey({...b,y:b.y+1}))) continue;
    roster.push({block:b,team:b.team ?? (1-roster.length%2),gear:b.gear || null});
  }
  return roster;
}

// Everyone can live in the village. Keep each match readable on a phone,
// starting with the last bulb placed or dressed, then its neighbours.
function chooseFighters(roster,focus) {
  if (roster.length<=8) return roster;
  const lead=roster.find(p=>p.block===focus) || roster.at(-1);
  const distance=({block:b})=>(b.x-lead.block.x)**2+(b.z-lead.block.z)**2+(b.y-lead.block.y)**2;
  const nearby=[...roster].sort((a,b)=>distance(a)-distance(b));
  const team=nearby.slice(0,8);
  const opponent=nearby.find(p=>p.team!==lead.team);
  if (opponent && !team.includes(opponent)) team[7]=opponent;
  return team;
}

// Animate one exchange at a time. Each team sends its next player against
// the closest opponent. A timed hop or a fresh shield can deflect the hit.
function createBout(lineup, emit, random=Math.random) {
  const teams=[[],[]], score=[0,0], turns=[0,0];
  const players=lineup.map(({team,block,gear})=>{
    const seat=teams[team].length;
    const p={team,gear,block,seat,hop:-10,shield:gear==='shield'};
    teams[team].push(p);
    return p;
  });
  if (!teams[0].length || !teams[1].length) throw new Error('Both teams need a bulb');
  // Preserve front/back order within each team, spreading the two teams apart.
  for (const [side,list] of teams.entries()) {
    list.sort((a,b)=>a.block.z-b.block.z || a.block.x-b.block.x);
    list.forEach((p,i)=>{
      const angle=(i-(list.length-1)/2)*Math.min(.75,2.24/Math.max(1,list.length-1));
      const dist=list.length===1 ? 2.5 : 3.45;
      p.homeX=(side ? 1 : -1)*dist*Math.cos(angle);
      p.homeZ=dist*Math.sin(angle);
      p.x=p.homeX; p.z=p.homeZ;
      p.face=side ? -.72 : .72;
    });
  }
  const lerp=(a,b,f)=>a+(b-a)*f;
  const clamp=t=>Math.min(1,Math.max(0,t));
  const ease=t=>clamp(t)**2*(3-2*clamp(t));
  let time=0, start=.68, side=random()<.5?0:1, exchange, won=null, finishTime;
  function next() {
    const attackers=teams[side];
    const a=attackers[turns[side]++%attackers.length];
    const dist=p=>Math.hypot(p.x-a.x,p.z-a.z);
    const b=teams[1-side].reduce((near,p)=> dist(p)<dist(near)?p:near);
    const reach=a.gear==='bow'?2.05:a.gear==='hammer'?1.02:a.gear==='sword'?.94:.74;
    const z=(a.homeZ+b.homeZ)*.24;
    exchange={a,b,z,reach,sign:side?-1:1,warn:false,resolved:false};
  }
  function jump(team) {
    if (won!==null || time-teams[team][0].hop<1.05) return false;
    for (const p of teams[team]) p.hop=time;
    emit('jump',team);
    return true;
  }
  function step(dt) {
    time+=dt;
    for (const p of players) {
      const h=clamp((time-p.hop)/.76);
      p.y=4*h*(1-h)*1.34;
      p.cheer=won===null ? (time<.6?Math.sin(time/.6*Math.PI):0) :
        (p.team===won ? .65+.35*Math.sin(time*9) : .05);
      p.run=p.punch=p.hit=0;
      if (won!==null) {
        p.face*=Math.exp(-6*dt);
        if (p.team===won) p.y+=Math.abs(Math.sin((time-finishTime)*6))*.36;
      }
    }
    if (won!==null || time<start) return;
    if (!exchange) next();
    const e=exchange, {a,b,reach,sign,z}=e;
    const t=time-start;
    const move=ease(t/.55)*(1-ease((t-1.39)/.50));
    a.run=b.run=4*move*(1-move);
    const strike=ease((t-.78)/.28)*(1-ease((t-1.13)/.33));
    a.punch=strike;
    a.face=sign*(.72+.62*move);
    b.face=-a.face;
    a.x=lerp(a.homeX,-sign*reach,move)+sign*(a.gear==='bow'?0:.34)*strike;
    a.z=lerp(a.homeZ,z,move);
    b.x=lerp(b.homeX,sign*reach,move);
    b.z=lerp(b.homeZ,z,move);
    if (t>=.52 && !e.warn) {
      e.warn=true;
      emit('warn',b.team);
    }
    if (t>=1.09 && !e.resolved) {
      e.resolved=true;
      const dodged=b.y>.15;
      const blocked=!dodged && b.shield;
      if (blocked) b.shield=false;
      e.hit=!dodged && !blocked;
      if (e.hit) score[a.team]++;
      emit(e.hit?'hit':blocked?'block':'dodge', a.team, b, score);
    }
    if (e.hit && t<1.65) {
      const f=clamp((t-1.09)/.56);
      b.hit=Math.sin(f*Math.PI);
      b.y+=.52*b.hit;
      b.x+=sign*b.hit*.82;
    }
    if (t>=1.9) {
      if (score[side]>=3) {
        won=side;
        finishTime=time;
        emit('win',won);
      }
      exchange=null;
      side=1-side;
      start=time;
    }
  }
  return {players,score,step,jump,get time(){return time;},get exchange(){return exchange;},
    get progress(){return time-start;},get won(){return won;},get settled(){return won!==null && time-finishTime>2.5;}};
}

function createBulbArena(T,scene,emit,invalidate) {
  let factory, ring, camera, arrow, contest, previous, paused=false, born=0;
  const pool=[[],[]], sparks=[];
  let lineup=[], actors=[], newest, focus;
  const screen=new T.Vector3();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function sync(cells,placed) {
    lineup=bulbLineup(cells);
    newest=placed && placed.id==='light' ? placed : null;
    if (newest || !lineup.some(p=>p.block===focus)) focus=newest;
    born=performance.now();
    return new Set(lineup.map(p=>p.block));
  }
  function present(players,parent) {
    const used=[0,0];
    actors=players.map(({team,gear,block})=>{
      const i=used[team]++;
      factory ??= createBulbFactory(T);
      const a=pool[team][i] ??= factory(team);
      a.dress(block.look || 'light');
      a.equip(gear);
      if (a.root.parent!==parent) parent.add(a.root);
      return a;
    });
    pool.forEach((group,team)=>{
      for (let i=used[team];i<group.length;i++) group[i].root.removeFromParent();
    });
  }
  function idle(now,yaw,view) {
    const age=Math.max(0,(now-born)/1000);
    const visible=lineup.filter(({block:b})=>{
      screen.set(b.x,b.y+.8,b.z).project(view);
      return Math.abs(screen.x)<1.32 && Math.abs(screen.y)<1.66 && Math.abs(screen.z)<1;
    });
    present(visible,scene);
    actors.forEach((a,i)=>{
      const {block}=visible[i], pop=block===newest && !reduced.matches;
      const f=pop && age<.55 ? Math.sin(age/.55*Math.PI) : 0;
      a.root.rotation.y=yaw+block.turn*Math.PI/2;
      a.root.position.set(block.x,block.y+f*.3,block.z);
      a.root.scale.setScalar(.82+f*.12);
      a.pose({time:Math.min(age,1.4),run:0,punch:0,hit:0,cheer:f});
    });
    if (actors.length && age<1.4 && !reduced.matches) invalidate();
  }
  function prepareRing() {
    if (ring) return;
    ring=new T.Scene();
    camera=new T.OrthographicCamera(-6,6,5,-5,.1,90);
    camera.position.set(0,14,28);
    camera.lookAt(0,0,0);
    const sun=new T.DirectionalLight(0xfff1d6,2.25);
    sun.position.set(-7,14,7);
    sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6});
    sun.shadow.normalBias=.02;
    sun.shadow.mapSize.set(1024,1024);
    ring.add(new T.HemisphereLight(0xfffcf5,0xffdeb8,2.02),sun,createBulbRing(T));
    arrow=new T.Group();
    const shaft=new T.Mesh(new T.CylinderGeometry(.04,.04,.7,8),new T.MeshStandardMaterial({color:0xffe150}));
    shaft.rotation.z=Math.PI/2;
    const tip=new T.Mesh(new T.ConeGeometry(.16,.28,8),new T.MeshStandardMaterial({color:0xf14545}));
    tip.rotation.z=-Math.PI/2;
    tip.position.x=.39;
    arrow.add(shaft,tip);
    ring.add(arrow);
    const star=new T.Shape();
    for(let i=0;i<10;i++) {
      const a=Math.PI*i/5+Math.PI/2, r=i%2?.48:1;
      star[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r);
    }
    const geo=new T.ShapeGeometry(star);
    const paints=[0xfff450,0xff8b19,0xffffff,0x39efef,0xff5973].map(color=>
      new T.MeshBasicMaterial({color,side:T.DoubleSide}));
    for (let i=0;i<25;i++) {
      const star=new T.Mesh(geo,paints[i%paints.length]);
      star.visible=false;
      ring.add(star); sparks.push(star);
    }
  }
  let burst;
  function event(type,team,b,score) {
    if (type==='win' || type==='hit' || type==='block') {
      burst={x:b?.x||0,z:b?.z||0,t:contest.time,win:type==='win'};
    }
    emit(type,team,score);
  }
  function start() {
    prepareRing();
    previous=null;
    paused=false;
    burst=null;
    const fighters=chooseFighters(lineup,focus);
    contest=createBout(fighters,event);
    present(fighters,ring);
    invalidate();
  }
  function end() {
    if (!contest) return;
    contest=null;
    paused=false;
    invalidate();
  }
  function paint(renderer,now,w,h) {
    const dt=previous===null || paused ? 0 : Math.min(.085,(now-previous)/1000);
    previous=now;
    if (!paused && !contest.settled) contest.step(dt);
    const {time,players,exchange:e,progress:t}=contest;
    const pixel=Math.min(w/11.6,h/9.25);
    camera.left=-w*.5/pixel; camera.right=-camera.left;
    camera.top=h*.51/pixel; camera.bottom=-h*.49/pixel;
    camera.updateProjectionMatrix();
    actors.forEach((a,i)=>{
      const p=players[i];
      a.root.rotation.y=p.face;
      a.root.position.set(p.x,p.y,p.z);
      a.root.scale.setScalar(players.length<=3 ? 1.17 : .98);
      a.pose({time,run:p.run,punch:p.punch,hit:p.hit,cheer:p.cheer});
    });
    arrow.visible=e?.a.gear==='bow' && t>.81 && t<1.09;
    if (arrow.visible) {
      const u=(t-.81)/.28;
      arrow.rotation.y=e.sign===1?0:Math.PI;
      arrow.position.set(e.a.x+(e.b.x-e.a.x)*u,1.1+.21*Math.sin(u*Math.PI),e.z);
    }
    sparks.forEach((s,i)=>{
      const u=burst ? (time-burst.t)/(burst.win?2:.55) : 1;
      s.visible=!!burst && u<1 && i<(reduced.matches?4:burst.win?25:10);
      if (!s.visible) return;
      const a=i*2.4+1.5, r=burst.win ? 4.65 : u*1.7;
      s.position.set(burst.x+Math.cos(a)*r,burst.win ? 4+(i%5)*.4-u*5 :
        1.45+Math.sin(a)*r+u*.55,burst.z+.65+(i%3)*.17);
      s.rotation.set(-.46,0,a+u*4);
      s.scale.setScalar((1-u)*(.17+(i%4)*.04));
    });
    renderer.render(ring,camera);
    if (!paused && !contest.settled) invalidate();
  }
  return {sync,idle,paint,start,end,
    get roster(){return lineup;},
    get live(){return !!contest;},
    get canPlay(){return lineup.some(p=>p.team===0) && lineup.some(p=>p.team===1);},
    get paused(){return paused;},
    get finished(){return contest?.won!=null;},
    pause(value){paused=value;previous=null;invalidate();},
    jump(team){if (contest && !paused) contest.jump(team);}
  };
}
