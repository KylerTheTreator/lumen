'use strict';
const test = require('node:test');
const assert = require('node:assert');
const levels = require('../js/levels.js');
const E = require('../js/engine.js');
const { solve } = require('../tools/solve.js');

const results = levels.map(solve);
const without = (level, match) => Object.assign({}, level, { pieces: level.pieces.filter((p) => !match(p)) });
const has = (n, type) => levels[n - 1].pieces.some((p) => p.type === type);

test('ten well formed levels', () => {
  assert.strictEqual(levels.length, 10);
  for (const l of levels) {
    assert.ok(l.name && typeof l.hint === 'string');
    const cells = new Set();
    for (const p of l.pieces) {
      assert.ok(p.x >= 0 && p.x < l.width && p.y >= 0 && p.y < l.height, l.name);
      cells.add(p.x + ',' + p.y);
      if (p.type === 'gate') assert.ok(l.pieces.some((q) => q.type === 'crystal' && q.id === p.crystal));
    }
    assert.strictEqual(cells.size, l.pieces.length, l.name + ': pieces overlap');
  }
});

levels.forEach((level, n) => {
  test(`level ${n + 1} "${level.name}": solvable, par correct, one winning path`, () => {
    const r = results[n];
    assert.ok(r.solvable);
    assert.strictEqual(level.par, r.par);
    assert.strictEqual(r.pathCount, 1);
    const game = E.createGame(level);
    assert.ok(!E.trace(game).won, 'does not start won');
    for (const c of r.solution) assert.ok(E.turn(game, c.x, c.y));
    assert.ok(E.trace(game).won);
    assert.strictEqual(game.moves, level.par);
  });
});

test('par rises roughly: only the lock and gate intros step back down', () => {
  assert.strictEqual(levels[0].par, 1);
  for (let i = 1; i < levels.length; i++) {
    if (i !== 6 && i !== 8) assert.ok(levels[i].par >= levels[i - 1].par, 'level ' + (i + 1));
  }
  assert.strictEqual(Math.max(...levels.map((l) => l.par)), levels[9].par);
});

test('gates start closed, with their crystal unlit', () => {
  for (const level of [levels[8], levels[9]]) {
    const r = E.trace(E.createGame(level));
    assert.deepStrictEqual(r.openGates, [], level.name);
    for (const p of level.pieces) if (p.type === 'gate') assert.ok(!r.lit.includes(p.crystal));
  }
});

test('features appear at their intro level and not before', () => {
  const firstWith = (fn) => levels.findIndex((l) => l.pieces.some(fn)) + 1;
  assert.strictEqual(firstWith((p) => p.color && p.color !== 'white'), 3);
  assert.strictEqual(firstWith((p) => p.type === 'filter'), 4);
  assert.strictEqual(firstWith((p) => p.type === 'splitter'), 5);
  assert.strictEqual(firstWith((p) => p.locked), 7);
  assert.strictEqual(firstWith((p) => p.type === 'gate'), 9);
  assert.ok(has(10, 'gate') && has(10, 'filter') && has(10, 'splitter'));
});

test('the new feature is required in its intro level', () => {
  assert.ok(!solve(without(levels[3], (p) => p.type === 'filter')).solvable);
  assert.ok(!solve(without(levels[4], (p) => p.type === 'splitter')).solvable);
  const unlocked = Object.assign({}, levels[6], {
    pieces: levels[6].pieces.map((p) => (p.locked ? Object.assign({}, p, { locked: false }) : p))
  });
  assert.ok(solve(unlocked).par < levels[6].par, 'the locks force a longer route');
  const gateAsWall = Object.assign({}, levels[8], {
    pieces: levels[8].pieces.map((p) => (p.type === 'gate' ? { type: 'wall', x: p.x, y: p.y } : p))
  });
  assert.ok(!solve(gateAsWall).solvable);
});

test('solver reports an impossible level', () => {
  const r = solve({ width: 3, height: 3, pieces: [
    { type: 'source', x: 0, y: 1, dir: 'E', color: 'white' },
    { type: 'wall', x: 1, y: 1 },
    { type: 'crystal', x: 2, y: 1, color: 'white', id: 'a' }
  ] });
  assert.deepStrictEqual([r.solvable, r.par, r.solution, r.solutionCount], [false, null, null, 0]);
});

// The playtester's two naive players: turn a not-yet-turned mirror that the beam
// hits (always the first, or always the last, along the trace), never turn back.
function followSolves(level, takeLast) {
  const game = E.createGame(level);
  const done = new Set();
  for (;;) {
    const r = E.trace(game);
    if (r.won) return true;
    const hit = [];
    for (const s of r.segments) {
      const p = level.pieces.find((q) => q.type === 'mirror' && !q.locked && q.x === s.x2 && q.y === s.y2);
      if (p && !done.has(p) && !hit.includes(p)) hit.push(p);
    }
    if (!hit.length) return false;
    const p = takeLast ? hit[hit.length - 1] : hit[0];
    done.add(p);
    E.turn(game, p.x, p.y);
  }
}

test('levels 6, 8 and 10 resist beam-following', () => {
  for (const n of [6, 8, 10]) {
    assert.ok(!followSolves(levels[n - 1], false), `level ${n}, first mirror`);
    assert.ok(!followSolves(levels[n - 1], true), `level ${n}, last mirror`);
  }
});

test('level 10: the gate and a lock both matter', () => {
  const level = levels[9], r = results[9];
  const easier = (v) => v.par < r.par || v.pathCount > r.pathCount;
  assert.ok(easier(solve(without(level, (p) => p.type === 'gate'))));
  assert.ok(easier(solve(Object.assign({}, level, {
    pieces: level.pieces.map((p) => (p.locked ? Object.assign({}, p, { locked: false }) : p))
  }))));
});
