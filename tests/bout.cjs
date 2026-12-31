// Run with node tests/bout.cjs. The match simulation needs no DOM or WebGL.
'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = ['blocks.js', 'bulb-match.js']
  .map(name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')).join('\n');
const store = new Map();
const localStorage = {getItem:key => store.get(key) ?? null, setItem:(key, value) => store.set(key, value)};
const {cellKey, createBook, bulbLineup, createBout, chooseFighters} = vm.runInNewContext(
  source + '\n;({cellKey, createBook, bulbLineup, createBout, chooseFighters})', {localStorage});
const RED = 0, BLUE = 1;
const bulb = (x, options = {}) => ({id:'light', x, y:0, z:0, turn:0, ...options});
const board = (...blocks) => new Map(blocks.map(b => [cellKey(b), b]));

function match(cells, first = RED) {
  const events = [];
  function record(type, team, target, score) {
    events.push({type, team, target:target?.block, score:score && [...score]});
  }
  const bout = createBout(chooseFighters(bulbLineup(cells)), record, () => first === RED ? .25 : .75);
  const ofType = type => events.filter(e => e.type === type);
  // Advance the match clock with a finite budget so a stalled fight fails fast.
  function until(condition, dt = 1/60) {
    const deadline = bout.time + 30;
    while (!condition()) {
      assert.ok(bout.time < deadline, 'Timed out waiting for ' + condition);
      bout.step(dt);
    }
  }
  return {bout, events, ofType, until};
}

test('an empty board or a single team cannot start a match', () => {
  const empty = board({id:'wood', x:0, y:0, z:0});
  assert.equal(bulbLineup(empty).length, 0);
  assert.throws(() => match(empty), /Both teams/);
  for (const team of [RED, BLUE]) {
    assert.throws(() => match(board(bulb(0, {team}), bulb(1, {team}))), /Both teams/);
  }
});

test('old saves alternate blue and red, skipping covered lights', () => {
  const bottom = bulb(0), top = bulb(0, {y:1}), other = bulb(1);
  const legacy = {version:2, index:0, found:['light'], islands:[[bottom, top, other], [], []]};
  store.set('monster-blocks.worlds.v2', JSON.stringify(legacy));
  const cells = createBook([{id:'light'}]).islands[0];
  const lineup = bulbLineup(cells);
  assert.deepEqual(Array.from(lineup, p => cellKey(p.block)), [cellKey(top), cellKey(other)]);
  assert.deepEqual(Array.from(lineup, p => [p.team, p.gear]), [[BLUE, null], [RED, null]]);
  const cap = {id:'brick', x:0, y:2, z:0, turn:0};
  cells.set(cellKey(cap), cap);
  assert.deepEqual(Array.from(bulbLineup(cells), p => cellKey(p.block)), [cellKey(other)]);
  cells.delete(cellKey(cap));
  cells.delete(cellKey(top));
  assert.equal(bulbLineup(cells)[0].block, cells.get(cellKey(bottom)));
});

test('all exposed bulbs come alive, eight nearby players enter with both teams', () => {
  const lights = Array.from({length:10}, (_, i) => bulb(i - 5));
  const cells = board(...lights, {id:'wood', x:-5, y:1, z:0, turn:0});
  const all=bulbLineup(cells);
  assert.deepEqual(Array.from(all, p => p.block), lights.slice(1));
  assert.equal(chooseFighters(all)[0].block,lights[9]);
  assert.equal(chooseFighters(all,lights[2])[0].block,lights[2]);
  const crowded=bulbLineup(board(...lights.map((b,i)=>({...b,team:i?BLUE:RED}))));
  assert.ok(chooseFighters(crowded).some(p=>p.team===RED));
  const {bout, until} = match(cells);
  assert.equal(bout.players.length, 8);
  until(() => bout.settled);
  assert.equal(bout.won, RED);
});

for (const first of [RED, BLUE]) {
  test((first === RED ? 'red' : 'blue') + ' opens, wins 3–2 and cannot score again', () => {
    const {bout, events, ofType, until} = match(board(bulb(-1), bulb(1)), first);
    const second = 1 - first;
    assert.equal(bout.won, null);
    until(() => bout.won !== null, first === RED ? 1/60 : .085);
    assert.equal(bout.won, first);
    assert.equal(bout.settled, false);
    assert.deepEqual(ofType('warn').map(e => e.team), [second, first, second, first, second]);
    assert.deepEqual(ofType('hit').map(e => [e.score[first], e.score[second]]),
      [[1,0], [1,1], [2,1], [2,2], [3,2]]);
    assert.deepEqual(ofType('win').map(e => e.team), [first]);
    const count = events.length;
    assert.equal(bout.jump(second), false);
    until(() => bout.settled);
    bout.step(1);
    assert.equal(events.length, count);
    assert.equal(bout.score[first], 3);
    assert.equal(bout.score[second], 2);
  });
}

test('each weapon changes attack range and still scores a single point', () => {
  const distances = [];
  for (const gear of [null, 'sword', 'hammer', 'bow']) {
    const attacker = bulb(1, {team:RED, gear}), target = bulb(-1, {team:BLUE});
    const {bout, ofType, until} = match(board(attacker, target));
    until(() => ofType('hit').length > 0);
    const {a, b} = bout.exchange;
    assert.equal(a.gear, gear);
    assert.equal(b.block, target);
    distances.push(Math.abs(a.x - b.x));
    assert.deepEqual([...bout.score], [1, 0]);
  }
  const [bare, sword, hammer, bow] = distances;
  assert.ok(bare < sword && sword < hammer && hammer < bow);
});

test('a timed team jump dodges, preserves the shield and respects cooldown', () => {
  const cells = board(bulb(0, {team:RED, gear:'bow'}), bulb(1, {team:BLUE, gear:'shield'}));
  const {bout, ofType, until} = match(cells);
  until(() => ofType('warn').length === 1);
  assert.equal(bout.jump(BLUE), true);
  assert.equal(bout.jump(BLUE), false);
  until(() => ofType('dodge').length === 1);
  assert.equal(bout.exchange.b.shield, true);
  assert.deepEqual([...bout.score], [0, 0]);
  until(() => ofType('block').length === 1);
  assert.equal(bout.exchange.b.shield, false);
  assert.deepEqual([...bout.score], [0, 1]);
  until(() => bout.won !== null);
  assert.equal(ofType('block').length, 1);
  assert.deepEqual([...bout.score], [1, 3]);
});

test('the nearest opposing player is hit if their team jumps too early', () => {
  const far = bulb(1, {team:BLUE, z:2}), near = bulb(2, {team:BLUE, z:-2});
  const cells = board(far, near, bulb(-1, {team:RED, z:2}), bulb(-2, {team:RED, z:-2}));
  const {bout, ofType, until} = match(cells);
  assert.equal(bout.jump(BLUE), true);
  until(() => ofType('hit').length === 1);
  assert.equal(ofType('hit')[0].target, near);
  assert.deepEqual([...bout.score], [1, 0]);
});

test('team members take turns and jump together without editing saved cells', () => {
  const back = bulb(-1, {team:RED, z:2, turn:1, gear:'hammer'});
  const front = bulb(0, {team:RED, z:-2, turn:3, gear:'sword'});
  const blue = bulb(2, {team:BLUE, y:3, gear:'shield'});
  const cells = board(back, front, blue);
  const before = JSON.stringify([...cells]);
  for (const block of cells.values()) Object.freeze(block);
  const {bout, ofType, until} = match(cells);
  until(() => !!bout.exchange);
  assert.equal(bout.exchange.a.block, front);
  until(() => ofType('warn').length === 2);
  assert.equal(bout.jump(RED), true);
  until(() => ofType('dodge').length === 1);
  assert.ok(bout.players.filter(p => p.team === RED).every(p => p.y > 0));
  until(() => ofType('warn').length === 3);
  assert.equal(bout.exchange.a.block, back);
  assert.equal(bout.jump(RED), true);
  until(() => bout.settled);
  assert.equal(JSON.stringify([...cells]), before);
  const rematch = match(cells).bout;
  assert.deepEqual([...rematch.score], [0, 0]);
  assert.equal(rematch.players.find(p => p.block === blue).shield, true);
});
