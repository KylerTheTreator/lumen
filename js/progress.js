// Saved progress and the unlock rules. Works in the browser and Node.
// Everything is stored by level name, so adding, removing or moving a level
// leaves the rest of a player's progress right. Renaming a level loses its score.
//   { version: 2, best: { "First Light": 1 }, opened: ["First Light", ...] }
// Names that are not in the game (any more) are kept.
// Saved under KEY. OLD_KEY belongs to the first version of the game: it is read
// when there is no KEY yet and never written, so an old tab does no harm.
(function (root) {
  'use strict';

  var KEY = 'lumen.progress.2';
  var OLD_KEY = 'lumen.progress';

  // The first version stored { unlocked, best: { index: moves } } for these ten
  // levels. Never change this list, also when chapter 1 changes.
  var LEGACY = ['First Light', 'Two Birds', 'Red and Blue', 'Stained Glass', 'Fork',
    'Prism Garden', 'Rusted Hinges', 'Crossed Purposes', 'Gatekeeper', 'Lumen'];

  function empty() { return { best: Object.create(null), opened: Object.create(null) }; }

  function isScore(n) { return typeof n === 'number' && n >= 0 && isFinite(n); }

  // Reads the stored text. Anything unusable is skipped, never thrown.
  function parse(text) {
    var p = empty(), data;
    try { data = JSON.parse(text); } catch (e) { return p; }
    if (!data || typeof data !== 'object') return p;
    var best = data.best && typeof data.best === 'object' ? data.best : {};
    if (data.version === undefined) {
      var unlocked = isScore(data.unlocked) ? Math.floor(data.unlocked) : -1;
      LEGACY.forEach(function (name, i) {
        if (isScore(best[i])) p.best[name] = Math.floor(best[i]);
        if (i <= unlocked) p.opened[name] = true;
      });
      return p;
    }
    Object.keys(best).forEach(function (name) {
      if (isScore(best[name])) p.best[name] = Math.floor(best[name]);
    });
    if (Array.isArray(data.opened)) data.opened.forEach(function (name) {
      if (typeof name === 'string') p.opened[name] = true;
    });
    return p;
  }

  // get(key) returns the stored text or null, like localStorage.getItem.
  function load(get) {
    var text = get(KEY);
    return parse(text === null ? get(OLD_KEY) : text);
  }

  // Both players' levels, with the lower score of each. Changes neither.
  function merge(a, b) {
    var p = empty();
    [a, b].forEach(function (from) {
      Object.keys(from.best).forEach(function (name) {
        if (p.best[name] === undefined || from.best[name] < p.best[name]) p.best[name] = from.best[name];
      });
      Object.keys(from.opened).forEach(function (name) { p.opened[name] = true; });
    });
    return p;
  }

  function serialize(p) {
    return JSON.stringify({ version: 2, best: p.best, opened: Object.keys(p.opened) });
  }

  function best(p, level) { return p.best[level.name]; }
  function solved(p, level) { return p.best[level.name] !== undefined; }

  function chapterOf(pack, i) {
    var c = 0;
    while (c + 1 < pack.chapters.length && pack.chapters[c + 1].start <= i) c++;
    return c;
  }

  // "3.7": chapter number and place in the chapter.
  function label(pack, i) {
    var ch = pack.chapters[chapterOf(pack, i)];
    return ch.number + '.' + (i - ch.start + 1);
  }

  function levelsOf(pack, c) {
    var ch = pack.chapters[c];
    return pack.levels.slice(ch.start, ch.start + ch.count);
  }

  // need: how many solved levels here open the next chapter.
  function stats(p, pack, c) {
    var levels = levelsOf(pack, c);
    var done = levels.filter(function (lv) { return solved(p, lv); });
    return {
      count: levels.length,
      solved: done.length,
      atPar: done.filter(function (lv) { return best(p, lv) <= lv.par; }).length,
      need: Math.ceil(levels.length / 2)
    };
  }

  // A chapter opens when half of the one before it is solved. One that was open
  // before stays open, also if the chapter before it has grown since.
  function chapterOpen(p, pack, c) {
    if (c === 0) return true;
    var before = stats(p, pack, c - 1);
    return before.solved >= before.need || levelsOf(pack, c).some(function (lv) {
      return solved(p, lv) || p.opened[lv.name];
    });
  }

  // Inside a chapter: everything up to the level after the last solved one.
  function levelOpen(p, pack, i) {
    if (i < 0 || i >= pack.levels.length) return false;
    var c = chapterOf(pack, i), start = pack.chapters[c].start;
    if (!chapterOpen(p, pack, c)) return false;
    if (i === start) return true;
    return levelsOf(pack, c).some(function (lv, k) {
      return (solved(p, lv) && start + k + 1 >= i) || (p.opened[lv.name] && start + k >= i);
    });
  }

  function record(p, pack, i, moves) {
    var level = pack.levels[i];
    if (!solved(p, level) || moves < best(p, level)) p.best[level.name] = moves;
    pack.levels.forEach(function (lv, k) { if (levelOpen(p, pack, k)) p.opened[lv.name] = true; });
  }

  // Where to start: the first unsolved open level of the furthest chapter the
  // player has solved something in, else of the next one, else of any.
  function startLevel(p, pack) {
    function firstIn(c) {
      if (c >= pack.chapters.length) return -1;
      var ch = pack.chapters[c];
      for (var i = ch.start; i < ch.start + ch.count; i++) {
        if (!solved(p, pack.levels[i]) && levelOpen(p, pack, i)) return i;
      }
      return -1;
    }
    var far = 0, c, i;
    for (c = 0; c < pack.chapters.length; c++) if (stats(p, pack, c).solved) far = c;
    var order = [far, far + 1];
    for (c = 0; c < pack.chapters.length; c++) order.push(c);
    for (c = 0; c < order.length; c++) if ((i = firstIn(order[c])) >= 0) return i;
    return pack.levels.length - 1;
  }

  var api = {
    KEY: KEY, OLD_KEY: OLD_KEY, LEGACY: LEGACY, empty: empty, parse: parse, load: load, merge: merge, serialize: serialize, best: best, solved: solved,
    chapterOf: chapterOf, label: label, stats: stats, chapterOpen: chapterOpen, levelOpen: levelOpen,
    record: record, startLevel: startLevel
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LumenProgress = api;
})(typeof window !== 'undefined' ? window : this);
