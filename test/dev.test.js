// The developer switch: it changes what may be opened, never the progress.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const pack = require('../js/pack.js');
const Progress = require('../js/progress.js');
const Dev = require('../js/dev.js');

function store(text) {
  const kept = text === undefined ? {} : { [Dev.KEY]: text };
  return { kept, getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); } };
}
// As js/ui.js asks it.
const mayOpen = (dev, p, i) => dev.unlockAll || Progress.levelOpen(p, pack, i);
const opened = (dev, p) => pack.levels.map((lv, i) => i).filter((i) => mayOpen(dev, p, i));

test('the switch starts off, opens every level while on, and gives the real locks back', () => {
  const s = store(), dev = Dev.create(s), p = Progress.empty();
  assert.strictEqual(dev.unlockAll, false);
  assert.deepStrictEqual(opened(dev, p), [0]);
  dev.unlockAll = true;
  assert.strictEqual(opened(dev, p).length, pack.levels.length);
  dev.unlockAll = false;
  assert.deepStrictEqual(opened(dev, p), [0]);
});

test('it is remembered under its own key, and leaves the progress alone', () => {
  const s = store(), p = Progress.empty();
  Progress.record(p, pack, 0, 1);
  const before = Progress.serialize(p);
  Dev.create(s).unlockAll = true;
  assert.strictEqual(Dev.create(s).unlockAll, true);
  opened(Dev.create(s), p);
  assert.strictEqual(Progress.serialize(p), before);
  assert.deepStrictEqual(Object.keys(s.kept), [Dev.KEY]);
  assert.ok(![Progress.KEY, Progress.OLD_KEY, 'lumen.trial'].includes(Dev.KEY));
  Dev.create(s).unlockAll = false;
  assert.strictEqual(Dev.create(s).unlockAll, false);
});

test('a level solved while it is on is saved by the normal rules, which open no more for it', () => {
  const dev = Dev.create(store()), p = Progress.empty(), last = pack.levels.length - 1;
  dev.unlockAll = true;
  Progress.record(p, pack, last, 12);
  dev.unlockAll = false;
  const again = Progress.parse(Progress.serialize(p));
  assert.strictEqual(Progress.best(again, pack.levels[last]), 12);
  const real = Progress.empty();
  Progress.record(real, pack, last, 12);
  assert.deepStrictEqual(opened(dev, again), opened(dev, real));
  assert.ok(!mayOpen(dev, again, pack.chapters[1].start), 'chapter 2 stays locked');
});

test('without usable storage it still works for as long as the page', () => {
  for (const s of [null, store('nonsense'), store('5'), { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } }]) {
    const dev = Dev.create(s);
    assert.strictEqual(dev.unlockAll, false);
    dev.unlockAll = true;
    assert.strictEqual(dev.unlockAll, true);
  }
});

test('the way to the trial and back keeps the place and the other parameters', () => {
  for (const page of ['file:///C:/games/Lumen/index.html', 'https://someone.github.io/lumen/', 'https://someone.github.io/lumen/index.html']) {
    assert.strictEqual(Dev.address(page, true), page + '?trial');
    assert.strictEqual(Dev.address(page + '?trial', false), page);
    assert.strictEqual(Dev.address(page + '?light=60', true), page + '?light=60&trial');
    assert.strictEqual(Dev.address(page + '?trial&light=60#x', false), page + '?light=60');
    assert.strictEqual(Dev.address(page + '?trial=1', true), page + '?trial');
  }
});
