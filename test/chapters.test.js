'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const first = require('../js/levels.js');
const pack = require('../js/pack.js');
const Progress = require('../js/progress.js');
const check = require('../tools/check.js');
const { solve } = require('../tools/solve.js');

test('every chapter file loads and has a name, a blurb and a list of levels', () => {
  assert.deepStrictEqual(pack.broken, []);
  for (const f of pack.files) {
    const c = require('../' + f);
    assert.ok(c.name && Array.isArray(c.levels), f);
    if (c.levels.length) assert.ok(c.blurb, f + ' needs a blurb');
  }
});

test('pack.js joins the chapters in order; empty ones are left out', () => {
  const expected = [[1, first]].concat(pack.files.map((f) => [parseInt(path.basename(f), 10), require('../' + f).levels]))
    .filter(([, levels]) => levels.length);
  assert.deepStrictEqual(pack.chapters.map((c) => [c.number, pack.levels.slice(c.start, c.start + c.count)]), expected);
  assert.strictEqual(pack.levels.length, expected.reduce((n, [, levels]) => n + levels.length, 0));
});

test('index.html loads the chapters pack.js lists, in the right order', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.deepStrictEqual([...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]),
    ['js/levels.js', ...pack.files, 'js/pack.js', 'js/progress.js', 'js/engine.js', 'js/light.js', 'js/dev.js', 'js/ui.js']);
});

test('level names are unique (progress is stored by name)', () => {
  const names = pack.levels.map((l) => l.name);
  assert.deepStrictEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
});

test('the fast solver agrees with the exhaustive one on chapter 1', () => {
  for (const level of first) {
    const slow = solve(level), fast = check.solve(level);
    assert.deepStrictEqual([fast.par, fast.paths], [slow.par, slow.pathCount], level.name);
  }
});

pack.levels.forEach((level, i) => {
  test(Progress.label(pack, i) + ' "' + level.name + '": tools/check.js finds no error', () => {
    assert.deepStrictEqual(check.analyse(level).errors, []);
  });
});
