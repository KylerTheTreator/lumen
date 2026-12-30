'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/engine.js');

const src = (x, y, dir, color = 'white') => ({ type: 'source', x, y, dir, color });
const mirror = (x, y, orient, locked = false) => ({ type: 'mirror', x, y, orient, locked });
const crystal = (x, y, id = 'a', color = 'white') => ({ type: 'crystal', x, y, id, color });
const piece = (type, x, y, extra) => Object.assign({ type, x, y }, extra);
const level = (...pieces) => ({ width: 5, height: 5, pieces });
const run = (...pieces) => E.trace(E.createGame(level(...pieces)));
const seg = (r, x1, y1, x2, y2) =>
  r.segments.some((s) => s.x1 === x1 && s.y1 === y1 && s.x2 === x2 && s.y2 === y2);

test('beam goes straight and ends half a cell in at the edge', () => {
  const r = run(src(0, 2, 'E'));
  assert.ok(seg(r, 0, 2, 1, 2));
  assert.ok(seg(r, 4, 2, 4.5, 2));
  assert.strictEqual(r.segments.length, 5);
});

test('both mirror orientations reflect all four directions', () => {
  const table = {
    '/': { E: 'N', N: 'E', W: 'S', S: 'W' },
    '\\': { E: 'S', S: 'E', W: 'N', N: 'W' }
  };
  const step = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  for (const orient of ['/', '\\']) {
    for (const dir of ['N', 'E', 'S', 'W']) {
      const [dx, dy] = step[dir], [ox, oy] = step[table[orient][dir]];
      const r = run(src(2 - dx, 2 - dy, dir), mirror(2, 2, orient));
      assert.ok(seg(r, 2, 2, 2 + ox, 2 + oy), orient + ' ' + dir);
      assert.ok(!seg(r, 2, 2, 2 + dx, 2 + dy), 'does not also go straight');
    }
  }
});

test('walls and sources stop a beam', () => {
  for (const blocker of [piece('wall', 2, 2), src(2, 2, 'N')]) {
    const r = run(src(0, 2, 'E'), blocker, crystal(4, 2));
    assert.ok(seg(r, 1, 2, 1.5, 2));
    assert.deepStrictEqual(r.lit, []);
  }
});

test('splitter goes straight on and reflects', () => {
  const r = run(src(0, 2, 'E'), piece('splitter', 2, 2, { orient: '/' }), crystal(4, 2, 'a'), crystal(2, 0, 'b'));
  assert.deepStrictEqual(r.lit, ['a', 'b']);
  assert.ok(r.won);
});

test('filter colours white, passes its own colour, stops others', () => {
  const filter = (x, color) => piece('filter', x, 2, { color });
  assert.ok(run(src(0, 2, 'E'), filter(2, 'red'), crystal(4, 2, 'a', 'red')).won);
  assert.ok(run(src(0, 2, 'E', 'red'), filter(2, 'red'), crystal(4, 2, 'a', 'red')).won);
  const blocked = run(src(0, 2, 'E', 'blue'), filter(2, 'red'), crystal(4, 2, 'a', 'blue'));
  assert.ok(!blocked.won);
  assert.ok(!seg(blocked, 2, 2, 3, 2));
});

test('crystal needs exactly its colour and lets the beam through', () => {
  assert.ok(!run(src(0, 2, 'E', 'red'), crystal(2, 2)).won);
  assert.ok(!run(src(0, 2, 'E'), crystal(2, 2, 'a', 'green')).won);
  assert.ok(run(src(0, 2, 'E'), crystal(1, 2, 'a'), crystal(3, 2, 'b')).won);
});

test('gate opens only while its crystal is lit', () => {
  const gate = piece('gate', 2, 2, { crystal: 'k' });
  const shut = run(src(0, 2, 'E'), gate, crystal(4, 2, 'a'), crystal(4, 4, 'k'));
  assert.deepStrictEqual([shut.openGates, shut.lit], [[], []]);
  const open = run(src(0, 2, 'E'), gate, crystal(4, 2, 'a'), src(0, 4, 'E'), crystal(4, 4, 'k'));
  assert.deepStrictEqual(open.openGates, [1]);
  assert.ok(open.won);
});

test('a gate cannot hold itself open', () => {
  const r = run(src(0, 2, 'E'), piece('gate', 2, 2, { crystal: 'a' }), crystal(4, 2, 'a'));
  assert.deepStrictEqual(r.openGates, []);
  assert.ok(!r.won);
});

test('chained gates open one after another', () => {
  const r = run(
    src(0, 0, 'E'), crystal(4, 0, 'a'),
    src(0, 2, 'E'), piece('gate', 2, 2, { crystal: 'a' }), crystal(4, 2, 'b'),
    src(0, 4, 'E'), piece('gate', 2, 4, { crystal: 'b' }), crystal(4, 4, 'c'));
  assert.ok(r.won);
  assert.strictEqual(r.openGates.length, 2);
});

test('beam loops terminate without duplicate segments', () => {
  const r = run(src(0, 1, 'E'), piece('splitter', 1, 1, { orient: '\\' }),
    mirror(3, 1, '\\'), mirror(3, 3, '/'), mirror(1, 3, '\\'));
  const keys = r.segments.map((s) => [[s.x1, s.y1].join(), [s.x2, s.y2].join()].sort().join(';') + s.color);
  assert.strictEqual(new Set(keys).size, keys.length);
});

test('a level with no crystals is never won', () => {
  assert.ok(!run(src(0, 2, 'E')).won);
});

test('turn, win, undo, restart and the move counter', () => {
  const lv = level(src(0, 2, 'E'), mirror(2, 2, '\\'), crystal(2, 0), mirror(4, 4, '/', true),
    piece('splitter', 0, 4, { orient: '/' }));
  const before = JSON.stringify(lv);
  const g = E.createGame(lv);
  assert.ok(!E.trace(g).won);
  assert.strictEqual(E.undo(g), false);
  assert.strictEqual(E.turn(g, 4, 4), false, 'locked');
  assert.strictEqual(E.turn(g, 0, 4), false, 'splitter');
  assert.strictEqual(E.turn(g, 3, 3), false, 'empty');
  assert.strictEqual(g.moves, 0);
  assert.strictEqual(E.turn(g, 2, 2), true);
  assert.ok(E.trace(g).won);
  assert.strictEqual(g.moves, 1);
  assert.strictEqual(E.undo(g), true);
  assert.strictEqual(g.moves, 0);
  assert.ok(!E.trace(g).won);
  E.turn(g, 2, 2);
  E.turn(g, 2, 2);
  E.turn(g, 2, 2);
  E.restart(g);
  assert.deepStrictEqual([g.moves, g.history, g.orients[1]], [0, [], '\\']);
  assert.strictEqual(JSON.stringify(lv), before, 'level is not mutated');
});
