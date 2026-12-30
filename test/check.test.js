'use strict';
// The checker's "parts that have nothing to do with each other" measures, on small hand-made boards.
const test = require('node:test');
const assert = require('node:assert');
const check = require('../tools/check.js');

const source = (x, y, dir, color) => ({ type: 'source', x, y, dir, color });
const mirror = (x, y, orient) => ({ type: 'mirror', x, y, orient, locked: false });
const crystal = (x, y, color, id) => ({ type: 'crystal', x, y, color, id });
const board = (width, height, par, pieces) => ({ name: 'test', hint: '', width, height, par, pieces });
const APART_WARNING = 'colours do not get in each other\'s way';

// Analyses a board; `found` keeps only the errors these tests are about.
function look(level) {
  const a = check.analyse(level);
  return Object.assign(a, {
    found: a.errors.filter((e) => /apart|idle|free/.test(e)),
    warned: a.warnings.includes(APART_WARNING)
  });
}

// Red from the west and blue from the east, both needing the one mirror turned.
const sharedPair = [
  source(0, 2, 'E', 'red'), source(4, 2, 'W', 'blue'), mirror(2, 2, '/'),
  crystal(2, 3, 'red', 'r'), crystal(2, 1, 'blue', 'b')
];

test('a clean board has no errors', () => {
  const a = look(board(4, 4, 1, [source(0, 2, 'E', 'white'), mirror(2, 2, '\\'), crystal(2, 1, 'white', 'a')]));
  assert.deepStrictEqual(a.errors, []);
  assert.deepStrictEqual([a.apart, a.shared, a.warned], [0, 0, false]);
});

test('sources coupled by a shared mirror are not apart, but are warned about if they agree on it', () => {
  const a = look(board(5, 4, 1, sharedPair));
  assert.deepStrictEqual(a.errors, []);
  assert.deepStrictEqual([a.apart, a.shared, a.warned], [0, 1, true]);
});

test('an apart source is an error; what another beam does after its last crystal does not count', () => {
  // The red beam runs on through the green crystal into the green mirror.
  const a = look(board(5, 6, 2, sharedPair.concat(source(0, 5, 'E', 'green'), mirror(2, 5, '\\'), crystal(2, 4, 'green', 'g'))));
  assert.deepStrictEqual(a.found, ['green source (0,5) is apart: it has nothing to do with the other sources']);
  assert.deepStrictEqual([a.apart, a.shared], [1, 1]);
  assert.deepStrictEqual(a.sources.map((s) => [s.needed.size, s.turns, s.alone]), [[1, 1, 1], [1, 1, 1], [1, 1, 1]]);
});

test('sources coupled by a gate are not apart', () => {
  const pieces = [
    source(0, 1, 'E', 'red'), mirror(2, 1, '\\'), crystal(2, 0, 'red', 'a'),
    source(0, 4, 'E', 'blue'), { type: 'gate', x: 2, y: 4, crystal: 'a' }, mirror(4, 4, '\\'), crystal(4, 3, 'blue', 'b')
  ];
  const a = look(board(6, 6, 2, pieces));
  assert.deepStrictEqual(a.errors, []);
  assert.deepStrictEqual([a.apart, a.shared, a.warned], [0, 0, false]);
  // The same board without the gate falls into two parts.
  const open = look(board(6, 6, 2, pieces.filter((p) => p.type !== 'gate')));
  assert.deepStrictEqual([open.apart, open.warned], [2, true]);
});

test('sources coupled only by competing for mirrors are not apart', () => {
  // Alone, each colour has a one-turn answer; together they need five turns.
  const a = look(board(5, 5, 5, [
    source(0, 1, 'E', 'red'), source(4, 3, 'W', 'blue'),
    mirror(3, 3, '/'), mirror(3, 1, '\\'), mirror(2, 2, '\\'), mirror(4, 2, '/'),
    crystal(1, 3, 'red', 'a'), crystal(4, 1, 'blue', 'b'),
    mirror(0, 3, '/'), mirror(0, 2, '/'), mirror(0, 4, '/'), mirror(2, 1, '/'), mirror(3, 2, '\\')
  ]));
  assert.deepStrictEqual(a.errors, []);
  assert.deepStrictEqual([a.apart, a.shared, a.warned], [0, 0, false]);
  assert.deepStrictEqual(a.sources.map((s) => [s.turns, s.alone]), [[3, 1], [2, 1]]);
});

test('a free crystal is an error', () => {
  const a = look(board(5, 4, 1, [source(0, 2, 'E', 'red'), crystal(1, 2, 'red', 'a'), mirror(3, 2, '\\'), crystal(3, 1, 'red', 'b')]));
  assert.deepStrictEqual(a.found, ['crystal a (1,2) is free: lit however the mirrors are turned']);
});

test('an idle source is an error, and does not make the other one apart', () => {
  const a = look(board(4, 4, 1, [
    source(0, 2, 'E', 'white'), mirror(2, 2, '\\'), crystal(2, 1, 'white', 'a'),
    source(0, 3, 'E', 'green'), { type: 'wall', x: 2, y: 3 }
  ]));
  assert.deepStrictEqual(a.found, ['green source (0,3) is idle: it lights nothing the answer needs']);
  assert.deepStrictEqual([a.apart, a.warned], [0, false]);
});
