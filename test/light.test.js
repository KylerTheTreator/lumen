'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Engine = require('../js/engine.js');
const Light = require('../js/light.js');
const pack = require('../js/pack.js');
const solve = require('../tools/check.js').solve;

const CELL = 40, DELAY = 80, STEP = CELL / 2;
const make = (level, opts) => Light.create(level, Object.assign({ cellMs: CELL, mirrorDelay: DELAY }, opts));

// Half cells lit at time t, as "x1,y1;x2,y2;colour" in half-cell coordinates.
function shownHalves(light, t) {
  const out = new Set();
  const edges = light.edges();
  for (const key in edges) {
    const e = edges[key], i = e.info;
    const spans = light.spans(e, t);
    if (!spans.length) continue;
    assert.deepStrictEqual(spans, [[0, 1]], 'edge ' + key + ' is not fully lit');
    const d = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[i.dir];
    out.add(half([i.hx, i.hy], [i.hx + d[0], i.hy + d[1]], i.color));
  }
  return [...out].sort();
}
function half(a, b, color) {
  const x = a.join(','), y = b.join(',');
  return (x < y ? x + ';' + y : y + ';' + x) + ';' + color;
}
// The same for the engine's segments.
function tracedHalves(trace) {
  const out = new Set();
  for (const s of trace.segments) {
    const a = [2 * s.x1, 2 * s.y1], b = [2 * s.x2, 2 * s.y2];
    if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) === 1) out.add(half(a, b, s.color));
    else {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      out.add(half(a, m, s.color));
      out.add(half(m, b, s.color));
    }
  }
  return [...out].sort();
}

function assertSettled(light, game, t, what) {
  const trace = Engine.trace(game);
  assert.ok(t >= light.settledAt(), what + ': not settled');
  assert.deepStrictEqual(shownHalves(light, t), tracedHalves(trace), what + ': stretches');
  assert.deepStrictEqual(light.lit(t), trace.lit, what + ': crystals');
  assert.deepStrictEqual(light.openGates(t), trace.openGates, what + ': gates');
  assert.strictEqual(light.winAt() < Infinity, trace.won, what + ': won');
  for (const key in light.edges()) {
    const e = light.edges()[key];
    assert.strictEqual(e.iv.length >= 1 && e.iv[e.iv.length - 1][1] === Infinity, light.target().includes(key), what + ': pulse left on ' + key);
  }
}

function random(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

test('after it settles the light matches Engine.trace, on every level, through turns, undos and restarts', () => {
  const rnd = random(7);
  pack.levels.forEach((level) => {
    const game = Engine.createGame(level);
    const light = make(level, { afterglow: 300 });
    const mirrors = level.pieces.filter((p) => p.type === 'mirror' && !p.locked);
    // More than the longest path can need: every half cell of every colour.
    const bound = level.width * level.height * 16 * STEP + DELAY + 300;
    let t = 1000;
    light.change(game, t);
    for (let n = 0; n < 300; n++) {
      // Mostly quicker than the light: from the same instant up to well settled.
      const r = rnd();
      t += r < 0.1 ? 0 : r < 0.6 ? Math.floor(rnd() * 120) : r < 0.9 ? Math.floor(rnd() * 600) : 4000;
      const what = rnd();
      if (what < 0.08) Engine.restart(game);
      else if (what < 0.3) Engine.undo(game);
      else {
        const m = mirrors[Math.floor(rnd() * mirrors.length)];
        Engine.turn(game, m.x, m.y);
      }
      light.change(game, t);
      assert.ok(light.settledAt() <= t + bound, level.name + ': settles too late');
      if (n % 25 === 24) {
        t = Math.max(t, light.settledAt());
        assertSettled(light, game, t, level.name + ' step ' + n);
      }
    }
    assertSettled(light, game, Math.max(t, light.settledAt()), level.name + ' end');
  });
});

test('the same with instant light', () => {
  const rnd = random(11);
  pack.levels.forEach((level) => {
    const game = Engine.createGame(level);
    const light = make(level, { cellMs: 0 });
    const mirrors = level.pieces.filter((p) => p.type === 'mirror' && !p.locked);
    light.change(game, 0);
    assertSettled(light, game, 0, level.name);
    for (let n = 1; n <= 40; n++) {
      const m = mirrors[Math.floor(rnd() * mirrors.length)];
      if (rnd() < 0.2) Engine.undo(game); else Engine.turn(game, m.x, m.y);
      light.change(game, n);
      assert.ok(light.settledAt() <= n);
      assertSettled(light, game, n, level.name + ' step ' + n);
    }
  });
});

test('anchored light never goes dark', () => {
  const rnd = random(3);
  pack.levels.forEach((level) => {
    const game = Engine.createGame(level);
    const light = make(level);
    const mirrors = level.pieces.filter((p) => p.type === 'mirror' && !p.locked);
    let t = 0;
    light.change(game, t);
    for (let n = 0; n < 60; n++) {
      t += Math.floor(rnd() * 500);
      // Lit before the turn and on the unbroken part of the path: what was lit
      // and does not go through the turned mirror stays lit.
      const before = beforeMirror(level, game, mirrors[Math.floor(rnd() * mirrors.length)]);
      const lit = before.keys.filter((k) => {
        const e = light.edges()[k], last = e && e.iv[e.iv.length - 1];
        return e && last[1] === Infinity && last[0] <= t;
      });
      Engine.turn(game, before.mirror.x, before.mirror.y);
      light.change(game, t);
      for (const k of lit) {
        for (const at of [t, t + 1, t + 37, t + 200, t + 5000]) {
          assert.ok(light.lightAt(light.edges()[k], at, 0), level.name + ': ' + k + ' went dark at +' + (at - t));
        }
      }
    }
  });
});

// Edges of the current picture that are reached from a source without passing
// `mirror` or any gate.
function beforeMirror(level, game, mirror) {
  const fresh = make(level, { cellMs: 0 });
  fresh.change(game, 0);
  const edges = fresh.edges(), keys = [], seen = {};
  const queue = Object.keys(edges).filter((k) => {
    const i = edges[k].info;
    return i.out && i.piece !== undefined && level.pieces[i.piece].type === 'source';
  });
  while (queue.length) {
    const k = queue.pop();
    if (seen[k]) continue;
    seen[k] = true;
    const i = edges[k].info;
    if (i.gate !== undefined) continue;
    keys.push(k);
    if (!i.out && level.pieces[i.piece] === mirror) continue;
    queue.push(...edges[k].next);
  }
  return { keys, mirror };
}

// One row: a source, a mirror that sends the beam north ('/') or south ('\'),
// and a crystal three cells to the north.
const bend = {
  width: 6, height: 7, pieces: [
    { type: 'source', x: 0, y: 3, dir: 'E', color: 'white' },
    { type: 'mirror', x: 3, y: 3, orient: '\\' },
    { type: 'crystal', x: 3, y: 0, color: 'white', id: 'a' }
  ]
};

test('a level lights up from the source, and a crystal waits for the front', () => {
  const game = Engine.createGame(bend);
  game.orients[1] = '/';
  const light = make(bend);
  light.change(game, 0);
  // Six cells from the source to the crystal.
  assert.deepStrictEqual(light.lit(6 * CELL - 1), []);
  assert.deepStrictEqual(light.lit(6 * CELL), ['a']);
  assert.strictEqual(light.winAt(), 6 * CELL);
  assert.deepStrictEqual(light.spans(light.edges()['0,6,E,white'], STEP / 2), [[0, 0.5]]);
});

test('a turn: the tail leaves at once, the new front after the mirror delay', () => {
  const game = Engine.createGame(bend);
  const light = make(bend);
  light.change(game, 0);
  Engine.turn(game, 3, 3);
  light.change(game, 1000);
  const north = light.edges()['6,6,N,white'], south = light.edges()['6,6,S,white'];
  assert.deepStrictEqual(light.spans(south, 1000 + STEP / 2), [[0.5, 1]]);
  assert.deepStrictEqual(light.spans(north, 1000 + DELAY), []);
  assert.deepStrictEqual(light.spans(north, 1000 + DELAY + STEP / 2), [[0, 0.5]]);
  assert.deepStrictEqual(light.lit(1000 + DELAY + 3 * CELL - 1), []);
  assert.deepStrictEqual(light.lit(1000 + DELAY + 3 * CELL), ['a']);
  assert.strictEqual(light.winAt(), 1000 + DELAY + 3 * CELL);
  // The beam up to the mirror has not moved.
  assert.deepStrictEqual(light.edges()['0,6,E,white'].iv, [[0, Infinity]]);
});

test('turned back before the new front leaves: the crystal never lights', () => {
  const game = Engine.createGame(bend);
  const light = make(bend);
  light.change(game, 0);
  Engine.turn(game, 3, 3);
  light.change(game, 1000);
  Engine.undo(game);
  light.change(game, 1000 + DELAY - 10);
  for (let t = 1000; t < 2000; t += 5) assert.deepStrictEqual(light.lit(t), []);
  assertSettled(light, game, 3000, 'undone');
});

test('turned back with the front on its way: a short pulse carries on', () => {
  const game = Engine.createGame(bend);
  const light = make(bend);
  light.change(game, 0);
  Engine.turn(game, 3, 3);
  light.change(game, 1000);
  Engine.undo(game);
  const T = 1000 + DELAY + CELL;
  light.change(game, T);
  const arrives = 1000 + DELAY + 3 * CELL;
  assert.deepStrictEqual(light.lit(arrives - 1), []);
  assert.deepStrictEqual(light.lit(arrives), ['a']);
  assert.deepStrictEqual(light.lit(arrives + CELL), []);
  assert.strictEqual(light.winAt(), Infinity);
  assertSettled(light, game, 3000, 'undone');
});

// A turnable mirror feeds crystal a, which opens the gate on another beam.
const gated = {
  width: 9, height: 5, pieces: [
    { type: 'source', x: 0, y: 0, dir: 'E', color: 'white' },
    { type: 'mirror', x: 2, y: 0, orient: '/' },
    { type: 'crystal', x: 2, y: 2, color: 'white', id: 'a' },
    { type: 'source', x: 0, y: 4, dir: 'E', color: 'red' },
    { type: 'gate', x: 3, y: 4, crystal: 'a' },
    { type: 'crystal', x: 5, y: 4, color: 'red', id: 'b' },
    { type: 'gate', x: 6, y: 4, crystal: 'b' },
    { type: 'crystal', x: 8, y: 4, color: 'red', id: 'c' }
  ]
};

test('a chain of gates: each waits for its crystal, and closes when the crystal goes dark', () => {
  const game = Engine.createGame(gated);
  const light = make(gated);
  light.change(game, 0);
  assert.deepStrictEqual(light.lit(9000), []);
  Engine.turn(game, 2, 0);
  const T = 10000;
  light.change(game, T);
  const first = (id) => { let t = T; while (!light.lit(t).includes(id)) t++; return t - T; };
  const a = first('a'), b = first('b'), c = first('c');
  assert.strictEqual(a, DELAY + 2 * CELL);
  // The red beam waits at the first gate's border: 2.5 cells on to b.
  assert.strictEqual(b, a + 2.5 * CELL);
  // b's gate is already open when the front gets there: 3 cells more.
  assert.strictEqual(c, b + 3 * CELL);
  assert.deepStrictEqual(light.openGates(T + a - 1), []);
  assert.deepStrictEqual(light.openGates(T + a), [4]);
  assert.deepStrictEqual(light.openGates(T + b), [4, 6]);
  assertSettled(light, game, light.settledAt(), 'open');

  const U = 20000;
  Engine.turn(game, 2, 0);
  light.change(game, U);
  const gone = (id) => { let t = U; while (light.lit(t).includes(id)) t++; return t - U; };
  assert.strictEqual(gone('a'), 2 * CELL);
  assert.strictEqual(gone('b'), 2 * CELL + 2.5 * CELL);
  assert.strictEqual(gone('c'), 2 * CELL + 5 * CELL);
  // Up to the first gate the red beam has not moved.
  assert.deepStrictEqual(light.edges()['0,8,E,red'].iv, [[0, Infinity]]);
  assertSettled(light, game, light.settledAt(), 'closed');
});

test('a gate cannot hold itself open', () => {
  // The crystal that opens the gate is behind the gate, on a loop through it
  // once the first way to it is gone.
  const loop = {
    width: 7, height: 5, pieces: [
      { type: 'source', x: 0, y: 1, dir: 'E', color: 'white' },
      { type: 'gate', x: 3, y: 1, crystal: 'a' },
      { type: 'splitter', x: 1, y: 1, orient: '\\' },
      { type: 'mirror', x: 1, y: 3, orient: '\\' },
      { type: 'mirror', x: 5, y: 3, orient: '/' },
      { type: 'splitter', x: 5, y: 1, orient: '\\' },
      { type: 'crystal', x: 4, y: 1, color: 'white', id: 'a' }
    ]
  };
  const game = Engine.createGame(loop);
  const light = make(loop);
  light.change(game, 0);
  assertSettled(light, game, light.settledAt(), 'start');
  assert.deepStrictEqual(light.lit(light.settledAt()), ['a']);
  Engine.turn(game, 1, 3);
  light.change(game, 10000);
  assertSettled(light, game, light.settledAt(), 'after');
  assert.deepStrictEqual(light.lit(light.settledAt()), []);
});

// Every stretch lit in two or more colours at time t, with those colours.
function mixed(light, t) {
  const stretches = {};
  const edges = light.edges();
  for (const key in edges) {
    const e = edges[key], i = e.info;
    if (!light.spans(e, t).length) continue;
    const d = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[i.dir];
    const at = (2 * i.hx + d[0]) + ',' + (2 * i.hy + d[1]);
    (stretches[at] = stretches[at] || new Set()).add(i.color);
  }
  return Object.entries(stretches).filter(([, colors]) => colors.size > 1);
}

function assertLanes(light, T, what) {
  const until = light.sharing().colors;
  for (let t = T; t <= light.settledAt(); t += 15) {
    for (const [at, colors] of mixed(light, t)) {
      for (const c of colors) assert.ok(until[c] > t, what + ': ' + c + ' has no lane on ' + at + ' at +' + (t - T));
    }
  }
}

test('two colours that are on a stretch together are always given two lanes', () => {
  // Every turn of every answer, and random quick turns.
  const rnd = random(5);
  pack.levels.forEach((level) => {
    const game = Engine.createGame(level);
    const light = make(level, { afterglow: 300 });
    let t = 0;
    light.change(game, t);
    solve(level).solution.forEach((c, n) => {
      t = Math.max(t, light.settledAt());
      Engine.turn(game, c.x, c.y);
      light.change(game, t);
      assertLanes(light, t, level.name + ' answer turn ' + (n + 1));
    });
    const mirrors = level.pieces.filter((p) => p.type === 'mirror' && !p.locked);
    for (let n = 0; n < 8; n++) {
      t += Math.floor(rnd() * 250);
      const m = mirrors[Math.floor(rnd() * mirrors.length)];
      Engine.turn(game, m.x, m.y);
      light.change(game, t);
      assertLanes(light, t, level.name + ' quick turn ' + n);
    }
  });
});

// Red from the left and blue from above meet a mirror on one face and share both
// stretches; turning it takes them apart.
const lanes = {
  width: 7, height: 7, pieces: [
    { type: 'source', x: 0, y: 3, dir: 'E', color: 'red' },
    { type: 'source', x: 3, y: 0, dir: 'S', color: 'blue' },
    { type: 'mirror', x: 3, y: 3, orient: '/' }
  ]
};

test('the lanes close only when the old light and its afterglow have gone', () => {
  const game = Engine.createGame(lanes);
  const light = make(lanes, { afterglow: 300 });
  light.change(game, 0);
  assert.deepStrictEqual(Object.keys(light.sharing().colors).sort(), ['blue', 'red']);
  Engine.turn(game, 3, 3);
  light.change(game, 1000);
  const until = light.sharing().colors;
  // Blue drains off the stretch to the left, red off the one above: three cells.
  for (const c of ['red', 'blue']) {
    assert.ok(until[c] >= 1000 + 3 * CELL + 300 - STEP && until[c] <= 1000 + 4 * CELL + 300, c + ' until +' + (until[c] - 1000));
  }
});

test('the old path glows for a while after the tail, and not with instant light', () => {
  const game = Engine.createGame(bend);
  game.orients[1] = '/';
  const light = make(bend, { afterglow: 300 });
  light.change(game, 0);
  const north = () => light.edges()['6,6,N,white'];
  assert.deepStrictEqual(light.afterglow(north(), 900), []);
  Engine.turn(game, 3, 3);
  light.change(game, 1000);
  assert.deepStrictEqual(light.spans(north(), 1000 + STEP), []);
  assert.deepStrictEqual(light.afterglow(north(), 1000 + STEP / 2), [{ from: 0, to: 0.5, k: 1 }]);
  const [half] = light.afterglow(north(), 1000 + STEP / 2 + 150);
  assert.strictEqual(half.k, 0.5);
  assert.deepStrictEqual(light.afterglow(north(), 1000 + STEP / 2 + 300), []);
  assert.ok(light.settledAt() >= 1000 + 3 * CELL + 300);
  // Another change soon after keeps it; a much later one forgets it.
  light.change(game, 1100);
  assert.strictEqual(light.afterglow(north(), 1100).length, 1);
  light.change(game, 5000);
  assert.strictEqual(north(), undefined);

  const quick = make(bend, { cellMs: 0, afterglow: 300 });
  const g2 = Engine.createGame(bend);
  g2.orients[1] = '/';
  quick.change(g2, 0);
  Engine.turn(g2, 3, 3);
  quick.change(g2, 1000);
  assert.deepStrictEqual(quick.spans(quick.edges()['6,6,N,white'], 1000), []);
  assert.deepStrictEqual(quick.afterglow(quick.edges()['6,6,N,white'], 1000), []);
  assert.ok(quick.settledAt() <= 1000);
});
