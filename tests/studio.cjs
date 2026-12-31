// Run with node tests/studio.cjs. No browser or external packages required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
// Only load the catalog declaration from the room, before its DOM setup.
const catalog = read('game.js').match(/const toys\s*=[^;]+;/)[0];
const src = [catalog, ...['blocks.js', 'scenes.js', 'studio.js'].map(read)].join('\n');
const {toys, SCENES, MISSIONS, placeScene, missionProgress, cellKey, validCell, GRID, HEIGHT} =
  vm.runInNewContext(src + '\n;({toys, SCENES, MISSIONS, placeScene, missionProgress, cellKey, validCell, GRID, HEIGHT})');
const ids = new Set(toys.map(t => t.id));
const block = (id, x=0, y=0, z=0, turn=0) => ({id, x, y, z, turn});
const occupied = blocks => new Map(blocks.map(b => [cellKey(b), b]));
const missions = new Map(MISSIONS.map(m => [m.key, m]));
assert.equal(ids.size, 24);
assert.equal(toys.length, ids.size);
assert.equal(missions.size, 11);
assert.equal(MISSIONS.length, missions.size);

const features = {
  cottage: ['door', 'window', 'triangle', 'fence'],
  river: ['water', 'bridge', 'boat', 'stairs'],
  castle: ['arch', 'flag', 'star'],
  farm: ['windmill', 'fence', 'flower']
};
assert.deepEqual(Array.from(SCENES, s => s.id).sort(), Object.keys(features).sort());
for (const {id, name, en, cells} of SCENES) {
  assert.ok(name && en, id);
  const byCell = occupied(cells);
  assert.equal(byCell.size, cells.length, id + ' contains overlapping pieces');
  for (const feature of features[id]) {
    assert.ok(cells.some(b => b.id === feature), id + ' is missing ' + feature);
  }
  for (const b of cells) {
    assert.ok(ids.has(b.id) && validCell(b) && [0, 1, 2, 3].includes(b.turn), JSON.stringify(b));
    const below = byCell.get(cellKey({...b, y:b.y-1}));
    assert.ok(!b.y || below, id + ' floating piece at ' + cellKey(b));
    if (b.id === 'bridge' || b.id === 'boat') assert.equal(below?.id, 'water');
  }

  // The scene picker can shift a whole design but cannot edit the template or the island.
  const original = JSON.stringify(cells);
  const empty = new Map();
  const first = placeScene(cells, empty, {x:-6.6, z:2.4});
  assert.equal(empty.size, 0);
  assert.equal(first.length, cells.length);
  first.forEach((b, i) => {
    const template = cells[i];
    assert.notEqual(b, template);
    assert.deepEqual({...b}, {...template, x:template.x-7, z:template.z+2});
  });
  first[0].turn = (first[0].turn + 1) % 4;
  assert.equal(JSON.stringify(cells), original);

  // An elevated piece and even a piece just outside the footprint require a new plot.
  const width = Math.max(...cells.map(b => Math.abs(b.x)));
  const depth = Math.max(...cells.map(b => Math.abs(b.z)));
  for (const center of [{x:0,z:0}, {x:GRID,z:-GRID}]) {
    const world = occupied([block('flag', center.x, HEIGHT-1, center.z)]);
    for (let i=0; i<4; i++) {
      const before = [...world.values()];
      const copy = placeScene(cells, world, center);
      assert.equal(copy?.length, cells.length, id + ' cannot find room');
      assert.equal(world.size, before.length);
      const x = copy[0].x - cells[0].x, z = copy[0].z - cells[0].z;
      for (const old of before) {
        assert.equal(world.get(cellKey(old)), old);
        assert.ok(Math.abs(old.x-x) > width+1 || Math.abs(old.z-z) > depth+1, 'missing gap');
      }
      copy.forEach((b, j) => {
        const t = cells[j];
        assert.ok(validCell(b));
        assert.deepEqual({...b}, {...t, x:t.x+x, z:t.z+z});
        assert.ok(!world.has(cellKey(b)));
        world.set(cellKey(b), b);
      });
    }
    // No preset, no matter how many copies, counts as a child's placement.
    for (const m of MISSIONS) assert.equal(missionProgress(m, world, new Set()).length, 0, id + '/' + m.key);
  }
  const adjacent = occupied([block('blue', width+1)]);
  const shifted = placeScene(cells, adjacent, {x:0, z:0});
  assert.ok(shifted[0].x !== cells[0].x || shifted[0].z !== cells[0].z);
  assert.equal(JSON.stringify(cells), original);
}
console.log('Four editable scenes, safe placement, grid edges and preset exclusion passed.');

// The returned pieces are the ones highlighted on screen. Deleted or replaced
// pieces must not affect progress, even at the same coordinates.
function progress(key, count, blocks, added=blocks) {
  const m = missions.get(key);
  const cells = occupied(blocks);
  const result = missionProgress(m, cells, new Set(added));
  assert.equal(result.length, count, key + ' with ' + JSON.stringify(blocks));
  assert.ok(count <= m.goal);
  assert.equal(new Set(result).size, count);
  for (const b of result) assert.equal(cells.get(cellKey(b)), b);
}
for (const [key, toy, goal] of [
  ['red','red',1], ['trees','tree',2], ['flowers','flower',3],
  ['window','window',1], ['steps','stairs',1], ['flag','flag',1]
]) {
  const m = missions.get(key);
  assert.equal(m.toy, toy);
  assert.equal(m.goal, goal);
  const all = Array.from({length:goal+1}, (_, x) => block(toy, x));
  progress(key, goal, all);
  progress(key, goal-1, all, all.slice(0, goal-1));
  progress(key, 0, [block('wheel')]);
  progress(key, 0, [], all);
  progress(key, 0, all.map(b => ({...b})), all);
}

assert.equal(missions.get('tower').goal, 3);
const tower = [block('green'), block('brick',0,1), block('blue',0,2)];
progress('tower', 3, tower);
progress('tower', 3, tower, [tower[2]]);
progress('tower', 1, [tower[0], tower[2]]);
progress('tower', 1, [tower[0], block('tree',0,1), tower[2]]);
progress('tower', 1, [tower[0], block('wood',1), block('red',2)]);
progress('tower', 0, tower, [block('red',8)]);

assert.equal(missions.get('bridge').goal, 2);
const bridge = block('bridge');
for (const turn of [0, 1, 2, 3]) {
  const x = 1-turn%2, z = turn%2;
  const a = {...bridge, turn};
  const b = block('bridge', x, 0, z, (turn+2)%4);
  progress('bridge', 2, [a,b], [b]);
  progress('bridge', 1, [a, {...b, turn:(turn+1)%4}]);
  progress('bridge', 1, [a, {...b, x:z, z:x}]);
  progress('bridge', 1, [a, {...b, y:1}]);
  progress('bridge', 1, [a, {...b, x:x*2, z:z*2}]);
}
// A rotated replacement can finish the span. The previous orientation is stale.
const crosswise = block('bridge', 1, 0, 0, 1);
const aligned = {...crosswise, turn:2};
progress('bridge', 1, [bridge, crosswise], [crosswise]);
progress('bridge', 2, [bridge, aligned], [crosswise, aligned]);
progress('bridge', 0, [bridge, aligned], [crosswise]);

for (const [key, toy, base] of [['roof','triangle','brick'], ['star','star','green'], ['boat','boat','water']]) {
  assert.equal(missions.get(key).goal, 2);
  const lower = block(base), upper = block(toy,0,1);
  const wrong = block(base === 'water' ? 'wood' : 'water');
  progress(key, 1, [lower]);
  progress(key, 2, [lower, upper], [upper]);
  progress(key, 0, [lower, upper], [lower]);
  progress(key, 0, [wrong, upper]);
  progress(key, 0, [lower, upper, block('flag',0,2)], [upper]);
  const beside = {...upper, x:1};
  progress(key, 0, [lower, beside], [beside]);
}
console.log('Eleven missions, placement identity, supports and bridge directions passed.');

const expected = ['voice/well-done.mp3', ...SCENES.map(s => 'scenes/'+s.id+'.webp')];
for (const id of ids) {
  expected.push('toys/'+id+'.webp', 'voice/'+id+'.mp3', 'voice/request-'+id+'.mp3');
}
for (const m of MISSIONS) {
  assert.ok(m.en && m.zh && ids.has(m.toy) && (!m.base || ids.has(m.base)), m.key);
  assert.equal(m.id, 'mission-'+m.key);
  expected.push('voice/'+m.id+'.mp3');
}
const missing = expected.filter(file => {
  const stat = fs.statSync(path.join(__dirname, '../assets', file), {throwIfNoEntry:false});
  return !stat?.isFile() || !stat.size;
});
assert.deepEqual(missing, [], 'Missing or empty assets: ' + missing.join(', '));
console.log('Toy icons, word recordings, requests and mission prompts passed.');
