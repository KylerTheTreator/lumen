// The blind trial page: the running order and the results text.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const pack = require('../js/pack.js');
const running = require('../js/trialpack.js');
const Trial = require('../js/trialmode.js');
const Progress = require('../js/progress.js');

const trial = require('../js/trial.js');
const named = running.order.filter((e) => typeof e === 'string');
const numbers = running.order.filter((e) => typeof e === 'number');

test('every entry of the running order is a level, none twice, and every trial level is in it', () => {
  const built = Trial.build(running, trial, pack.levels);
  assert.strictEqual(built.levels.length, running.order.length);
  assert.strictEqual(new Set(built.keys).size, built.keys.length);
  assert.deepStrictEqual(numbers.slice().sort((a, b) => a - b), trial.map((lv, i) => i));
});

test('without js/trial.js the page still has the existing levels', () => {
  assert.deepStrictEqual(Trial.build(running, undefined, pack.levels).keys, named);
});

test('the numbers are levels of LumenTrial, in the order given', () => {
  const made = numbers.map((n) => ({ name: 'Made ' + n, hint: 'secret', idea: 'secret', width: 4, height: 4, par: 1, pieces: [] }));
  const byNumber = [];
  numbers.forEach((n, k) => { byNumber[n] = made[k]; });
  const built = Trial.build(running, byNumber, pack.levels);
  assert.deepStrictEqual(built.keys, running.order.map((e) => (typeof e === 'string' ? e : 'Made ' + e)));
  assert.ok(named.length >= 2 && named.length <= 3, 'two or three existing levels are mixed in');
});

test('the levels are blind: numbered names, no hint, no idea; the originals are left alone', () => {
  const before = JSON.stringify(pack.levels);
  const built = Trial.build(running, trial, pack.levels);
  built.levels.forEach((lv, i) => {
    assert.strictEqual(lv.name, 'Trial ' + (i + 1));
    assert.strictEqual(lv.hint, '');
    assert.strictEqual(lv.idea, '');
  });
  assert.strictEqual(JSON.stringify(pack.levels), before);
});

test('the results of the real order name no level', () => {
  const keys = Trial.build(running, trial, pack.levels).keys;
  const records = {};
  keys.forEach((key) => { records[key] = Object.assign(Trial.blank(), { opened: true, solved: true, moves: 5, hard: 3, good: 3 }); });
  const text = Trial.results(records, keys);
  keys.forEach((key) => assert.ok(!text.includes(key), key));
  assert.strictEqual(text.split('\n').length, keys.length + 1);
});

test('the results are one line per level', () => {
  const keys = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'];
  const records = {
    Alpha: Object.assign(Trial.blank(), { opened: true, solved: true, moves: 7, ms: 372400, turns: 23, undos: 4, restarts: 2, hard: 4, good: 3 }),
    Beta: Object.assign(Trial.blank(), { opened: true, gaveUp: true, ms: 61000, turns: 31, restarts: 1, hard: 5 }),
    Gamma: Object.assign(Trial.blank(), { opened: true, ms: 9000, turns: 2 }),
    Delta: Object.assign(Trial.blank(), { opened: true, solved: true, gaveUp: true, moves: 9, ms: 600000, turns: 40 })
  };
  assert.strictEqual(Trial.results(records, keys), [
    'Lumen trial ' + Trial.setCode(keys),
    'Trial 1: solved in 7, time 6:12, turns 23, undos 4, restarts 2, hard 4, good 3',
    'Trial 2: gave up, time 1:01, turns 31, undos 0, restarts 1, hard 5, good -',
    'Trial 3: not solved, time 0:09, turns 2, undos 0, restarts 0, hard -, good -',
    'Trial 4: solved in 9 after giving up, time 10:00, turns 40, undos 0, restarts 0, hard -, good -',
    'Trial 5: not opened'
  ].join('\n'));
  assert.notStrictEqual(Trial.setCode(keys), Trial.setCode(keys.slice().reverse()));
});

test('records survive storing, and rubbish in storage is skipped', () => {
  const records = { Alpha: Object.assign(Trial.blank(), { opened: true, turns: 3, ms: 1500.5 }) };
  assert.deepStrictEqual(Object.assign({}, Trial.parse(Trial.serialize(records))), records);
  for (const text of [null, '', 'nonsense', '{}', '{"levels":5}', '[1]']) assert.deepStrictEqual(Object.keys(Trial.parse(text)), [], String(text));
  const odd = Trial.parse('{"levels":{"A":null,"B":{"turns":-1,"ms":"x","solved":"yes"}}}');
  assert.deepStrictEqual(odd.A, Trial.blank());
  assert.deepStrictEqual(odd.B, Trial.blank());
});

test('the trial has its own key, apart from the normal progress', () => {
  assert.ok(![Progress.KEY, Progress.OLD_KEY].includes(Trial.KEY));
});
