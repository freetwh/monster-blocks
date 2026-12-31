'use strict';

// Each scene is a collection of ordinary, editable pieces. Find an empty
// footprint near the camera, leaving at least one cell between projects.
function placeScene(template, cells, center) {
  const width=Math.max(...template.map(b=>Math.abs(b.x)));
  const depth=Math.max(...template.map(b=>Math.abs(b.z)));
  const occupied=new Set([...cells.values()].map(b=>b.x+','+b.z));
  function tryAt(x,z) {
    if (Math.abs(x)+width>GRID || Math.abs(z)+depth>GRID) return;
    for (let i=x-width-1;i<=x+width+1;i++) {
      for (let j=z-depth-1;j<=z+depth+1;j++) if (occupied.has(i+','+j)) return;
    }
    return template.map(b=>({...b,x:x+b.x,z:z+b.z}));
  }
  const sx=width*2+2, sz=depth*2+2;
  const x=Math.round(center.x), z=Math.round(center.z);
  const here=tryAt(x,z);
  if (here) return here;
  // One more ring than occupied plots always contains a vacant plot.
  for (let r=1;r<=Math.ceil(Math.sqrt(cells.size))+1;r++) {
    for (let i=0;i<=r;i++) for (const sign of [1,-1]) {
      const match=tryAt(x+r*sx,z+sign*i*sz) || tryAt(x-r*sx,z+sign*i*sz) ||
        tryAt(x+sign*i*sx,z+r*sz) || tryAt(x+sign*i*sx,z-r*sz);
      if (match) return match;
    }
  }
}

// A mission is optional. Only the child's new placements count towards it.
// A support such as water or a wall may already be in the scene.
const MISSIONS=[
  ['red','Find a red block!','找一块红积木，放下来','red'],
  ['tower','Build a tower!','把三块积木叠起来','blue',3],
  ['trees','Plant two trees!','种两棵树','tree',2],
  ['flowers','Plant three flowers!','种三朵花','flower',3],
  ['window','Add a window!','装一扇窗','window'],
  ['roof','Add a roof!','给积木加屋顶','triangle',2,'brick'],
  ['star','Put a star on top!','把星星放在积木上','star',2,'green'],
  ['steps','Add some stairs!','放一段楼梯','stairs'],
  ['bridge','Build a bridge!','把两段小桥连起来','bridge',2],
  ['boat','Put a boat on the water!','把船放在水上','boat',2,'water'],
  ['flag','Put up a flag!','插一面旗','flag']
].map(([key,en,zh,toy,goal=1,base])=>({id:'mission-'+key,key,en,zh,toy,goal,base}));

const towerBlock=b=>b && ['red','green','blue','brick','wood','door','window','arch'].includes(b.id);
function missionProgress(mission,cells,added) {
  const {key,toy,goal,base}=mission;
  const fresh=[...added].filter(b=>cells.get(cellKey(b))===b);
  const at=(b,x,y,z)=>cells.get(cellKey({x:b.x+x,y:b.y+y,z:b.z+z}));
  const pieces=fresh.filter(b=>b.id===toy);
  if (key==='tower') {
    let best=[];
    for (const b of fresh.filter(towerBlock)) {
      const column=[b];
      for (const dir of [-1,1]) for (let i=1;i<goal;i++) {
        const next=at(b,0,dir*i,0);
        if (!towerBlock(next)) break;
        column.push(next);
      }
      if (column.length>best.length) best=column.slice(0,goal);
    }
    return best;
  }
  if (key==='bridge') {
    for (const b of pieces) {
      const step=b.turn%2;
      for (const direction of [-1,1]) {
        const other=at(b,direction*(1-step),0,direction*step);
        if (other?.id===toy && other.turn%2===step) return [b,other];
      }
    }
    return pieces.slice(0,1);
  }
  if (base) {
    const support=b=>base==='water'?b?.id==='water':towerBlock(b);
    for (const b of pieces) {
      const below=at(b,0,-1,0);
      if (support(below) && !at(b,0,1,0)) return [below,b];
    }
    return fresh.filter(b=>support(b) && !at(b,0,1,0)).slice(0,1);
  }
  return pieces.slice(0,goal);
}
