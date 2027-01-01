// Run with node tests/rules.cjs. No npm packages or DOM required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname,'../blocks.js'),'utf8');
const store = new Map();
const localStorage = {getItem:k => store.get(k) || null, setItem:(k,v)=>store.set(k,v)};
const {describePlacement,createBook,cellKey,validCell,vocabulary} = vm.runInNewContext(
  src+'\n;({describePlacement,createBook,cellKey,validCell,vocabulary})',{localStorage});
const coord = ([x,y,z,id='red'])=>({x,y,z,id,turn:0});
const base=[0,0,0];
function expect(expected, pts, facing=1) {
  const blocks=pts.map(coord);
  const map=new Map(blocks.map(b=>[cellKey(b),b]));
  const edge=[];
  assert.equal(describePlacement(map,blocks.at(-1),x=>x*facing,[],edge),expected);
  if (expected==='square') assert.ok(edge.length>=4);
}
expect('cube',[base]);
expect('circle',[[0,0,0,'wheel']]);
expect('top',[base,[0,1,0]]);
expect('higher',[base,[0,1,0],[0,2,0]]);
expect('roof',[base,[0,1,0,'triangle']]);
expect('under',[[0,1,0],base]);
expect('left',[base,[-1,0,0]]);
expect('right',[base,[-1,0,0]],-1);
expect('next',[base,[0,0,-1]]);
expect('between',[[1,0,0],[-1,0,0],base]);
expect('long',[base,[1,0,0],[2,0,0],[3,0,0]]);
expect('square',[base,[1,0,0],[1,0,1],[0,0,1]]);
expect('square',[base,[0,0,1],[0,1,1],[0,1,0]]);
expect('rectangle',[base,[0,1,0],[1,0,0],[1,1,0],[2,0,0],[2,1,0]]);
expect('square',[base,[0,0,1],[0,0,2],[2,0,0],[2,0,1],[2,0,2],[1,0,2],[1,0,0]]);
assert.equal(validCell(coord([5,23,-5])),true);
for(const xyz of [[0,24,0],[-6,0,0],[100000,255,-100000]]) assert.equal(validCell(coord(xyz)),true);
for(const xyz of [[0,256,0],[100001,0,0],[0,-1,0],[0,0,5.5]]) assert.equal(validCell(coord(xyz)),false);
for(const name of Object.keys(vocabulary)) {
  assert.ok(fs.existsSync(path.join(__dirname,'../assets/voice/'+name+'.mp3')));
}
const catalog=[{id:'red'}];
const saveKey='monster-blocks.worlds.v2';
const book=createBook(catalog);
assert.equal(book.islands.length,12);
assert.equal(new Set(book.islands).size,12);
book.found.add('red');
book.islands[1].set('0,0,0',coord(base));
book.index=1;
assert.ok(book.save());
book.islands[0].set('0,0,1',coord([0,0,1]));
assert.ok(book.save());
assert.equal(createBook(catalog).islands[0].size,1);
store.set(saveKey,'{');
const restored=createBook(catalog);
assert.equal(restored.index,1);
assert.equal(restored.islands[0].size,0);
assert.equal(restored.islands[1].size,1);
// Retired toys cannot lock an existing player out or discard their distant build.
const oldIds=['red','blue','wood','tree','light','brick','star','ball','sword','hammer','bow','shield'];
const oldBuild={id:'light',x:258,y:72,z:-51,turn:1,look:'village',team:1,gear:'bow'};
const oldData={version:2,index:1,found:oldIds,islands:[[],[oldBuild,{...oldBuild,x:259,id:'bow'}],[]]};
store.set(saveKey,JSON.stringify(oldData));
const upgraded=createBook(oldIds.slice(0,8).map(id=>({id})));
assert.ok(upgraded.unlocked);
assert.equal(upgraded.islands[1].size,1);
assert.deepEqual({...upgraded.islands[1].get('258,72,-51')},{id:'light',x:258,y:72,z:-51,turn:1});
assert.equal(upgraded.found.size,8);
assert.ok(upgraded.save());
assert.ok(createBook(oldIds.slice(0,8).map(id=>({id}))).unlocked);

// Upgrade a full three-island gallery without losing the active island or progress.
const builds=Array.from({length:12},(_,i)=>[coord([i,0,0])]);
const legacy={version:2,index:2,unlocked:true,found:['red'],completed:['mission-red'],islands:builds.slice(0,3)};
store.set(saveKey,JSON.stringify(legacy));
const expanded=createBook(catalog);
assert.equal(expanded.index,2);
assert.equal(expanded.islands.length,12);
for (let i=3;i<12;i++) {
  const block=builds[i][0];
  assert.equal(expanded.islands[i].size,0);
  expanded.islands[i].set(cellKey(block),block);
}
expanded.index=11;
assert.ok(expanded.save());
const reloaded=createBook(catalog);
assert.equal(reloaded.index,11);
assert.ok(reloaded.unlocked);
assert.deepEqual([...reloaded.found],legacy.found);
assert.deepEqual([...reloaded.completed],legacy.completed);
assert.deepEqual(Array.from(reloaded.islands,m=>Array.from(m.values(),b=>({...b}))),builds);

// An out-of-range active slot must fall back to the previous three-island save.
store.set(saveKey,JSON.stringify({...legacy,index:12,islands:builds}));
const fallback=createBook(catalog);
assert.equal(fallback.index,2);
assert.equal(fallback.islands.length,12);
assert.ok(fallback.islands[2].has('2,0,0'));
assert.equal(fallback.islands[11].size,0);
localStorage.setItem=()=>{throw new Error('Storage unavailable')};
assert.equal(restored.save(),false);
console.log('Vocabulary, shapes, bounds, twelve islands and save recovery passed.');
