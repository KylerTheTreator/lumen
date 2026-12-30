'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/progress.js');
const first = require('../js/levels.js');

// A made-up game from lists of level names, one string per chapter.
function game(...chapters) {
  const pack = { levels: [], chapters: [] };
  chapters.forEach((names, c) => {
    names = names.split(' ');
    pack.chapters.push({ number: c + 1, name: 'C' + (c + 1), blurb: '', start: pack.levels.length, count: names.length });
    pack.levels.push(...names.map((name) => ({ name, par: 2 })));
  });
  return pack;
}
const open = (p, g) => g.levels.filter((_, i) => P.levelOpen(p, g, i)).map((l) => l.name).join(' ');
const play = (p, g, names) => { for (const n of names.split(' ')) P.record(p, g, g.levels.findIndex((l) => l.name === n), 3); return p; };
const again = (p) => P.parse(P.serialize(p));

test('levels open in order; half a chapter opens the next', () => {
  const g = game('1a 1b 1c 1d 1e', '2a 2b 2c 2d', '3a 3b'), p = P.empty();
  assert.strictEqual(open(p, g), '1a');
  play(p, g, '1a 1b');
  assert.strictEqual(open(p, g), '1a 1b 1c', '2 of 5 is less than half');
  play(p, g, '1c');
  assert.strictEqual(open(p, g), '1a 1b 1c 1d 2a');
  play(p, g, '2a 2b');
  assert.strictEqual(open(p, g), '1a 1b 1c 1d 2a 2b 2c 3a');
  assert.deepStrictEqual(P.stats(p, g, 0), { count: 5, solved: 3, atPar: 0, need: 3 });
});

test('the best score is kept, and labels count inside the chapter', () => {
  const g = game('1a 1b', '2a 2b'), p = P.empty();
  for (const moves of [5, 3, 4]) P.record(p, g, 0, moves);
  assert.strictEqual(P.best(p, g.levels[0]), 3);
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => P.label(g, i)), ['1.1', '1.2', '2.1', '2.2']);
});

test('play starts where the player left off', () => {
  const g = game('1a 1b 1c 1d', '2a 2b 2c 2d');
  const at = (names) => g.levels[P.startLevel(play(P.empty(), g, names), g)].name;
  assert.strictEqual(at('1a'), '1b');
  assert.strictEqual(at('1a 1b 2a'), '2b', 'not back at the skipped 1c');
  assert.strictEqual(at('1a 1b 1c 1d'), '2a');
  assert.strictEqual(at('1a 1b 2a 2b 2c 2d'), '1c', 'what is left over');
  assert.strictEqual(at('1a 1b 1c 1d 2a 2b 2c 2d'), '2d', 'all solved');
});

test('the first format is carried over: scores and open levels', () => {
  assert.deepStrictEqual(P.LEGACY, first.map((l) => l.name), 'if chapter 1 has changed, drop this check, not the list');
  const g = game('a b c d e f g h i j', 'new');
  P.LEGACY.forEach((name, i) => { g.levels[i].name = name; });
  const some = P.parse('{"unlocked":3,"best":{"0":1,"1":2,"2":5}}');
  assert.deepStrictEqual(g.levels.map((l) => P.best(some, l)).slice(0, 4), [1, 2, 5, undefined]);
  assert.strictEqual(P.startLevel(some, g), 3);
  assert.ok(!P.levelOpen(some, g, 4) && !P.levelOpen(some, g, 10));
  const all = P.parse('{"unlocked":9,"best":{"0":1,"1":2,"2":2,"3":3,"4":3,"5":4,"6":3,"7":5,"8":3,"9":8}}');
  assert.strictEqual(P.stats(all, g, 0).solved, 10);
  assert.strictEqual(P.startLevel(all, g), 10, 'on to the new chapter');
  assert.deepStrictEqual(again(all), all, 'saving in the new format loses nothing');
  const gap = P.parse('{"unlocked":6,"best":{}}');
  assert.ok(P.levelOpen(gap, g, 6) && !P.levelOpen(gap, g, 7), 'open levels stay open without scores');
});

test('adding or removing levels keeps the rest right', () => {
  const p = again(play(P.empty(), game('1a 1b 1c 1d', '2a 2b 2c'), '1a 1b 2a'));
  const bigger = game('n1 n2 n3 n4 1a 1b 1c 1d', '2a 2b 2c');
  assert.strictEqual(open(p, bigger), 'n1 n2 n3 n4 1a 1b 1c 2a 2b', 'chapter 2 stays open at 2 of 8');
  assert.strictEqual(P.best(p, bigger.levels[4]), 3);
  const smaller = game('1b 1c 1d', '2a 2b 2c');
  assert.strictEqual(open(p, smaller), '1b 1c 2a 2b');
  assert.strictEqual(P.best(again(play(p, smaller, '1b')), { name: '1a' }), 3, 'a removed level keeps its score');
});

test('corrupt or odd data never throws and gives a playable state', () => {
  const g = game('1a 1b 1c 1d', '2a 2b');
  for (const text of [null, undefined, '', '{oops', 'null', '7', '"x"', '[]', '{"best":null,"unlocked":-4}',
    '{"unlocked":"9","best":{"0":-5,"3":"a","99":1}}', '{"version":2,"best":7,"opened":{"a":1}}',
    '{"version":2,"best":{"1a":"3","1b":-1,"1c":null,"__proto__":4,"constructor":2},"opened":[1,null,["1d"]]}']) {
    const p = again(P.parse(text));
    assert.strictEqual(open(p, g), '1a', String(text));
    assert.strictEqual(P.startLevel(p, g), 0);
  }
  assert.ok(!P.solved(P.empty(), { name: 'toString' }));
});

test('the new key wins; the old one is read only while there is no new one', () => {
  const old = '{"unlocked":1,"best":{"0":1}}';
  const load = (store) => P.load((key) => (key in store ? store[key] : null));
  assert.strictEqual(P.best(load({ [P.OLD_KEY]: old }), first[0]), 1);
  const reset = load({ [P.OLD_KEY]: old, [P.KEY]: P.serialize(P.empty()) });
  assert.deepStrictEqual(reset, P.empty(), 'old scores do not come back after a reset');
  assert.deepStrictEqual(load({}), P.empty());
});

test('merging two tabs keeps the lower scores and everything opened', () => {
  const a = P.parse('{"version":2,"best":{"x":3,"y":5},"opened":["x","y"]}');
  const b = P.parse('{"version":2,"best":{"y":4,"z":2,"x":9},"opened":["z"]}');
  const before = P.serialize(a) + P.serialize(b);
  const want = P.parse('{"version":2,"best":{"x":3,"y":4,"z":2},"opened":["x","y","z"]}');
  assert.deepStrictEqual(P.merge(a, b), want);
  assert.deepStrictEqual(P.merge(b, a), want);
  assert.deepStrictEqual(P.merge(P.empty(), a), a);
  assert.strictEqual(P.serialize(a) + P.serialize(b), before, 'neither is changed');
});
