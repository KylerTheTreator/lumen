// The blind trial page, index.html?trial: a few levels without names, hints, par
// or stars, a rating after each, and the results as text to paste into a chat.
// Loaded only with ?trial (see index.html); js/ui.js asks it wherever TRIAL
// appears. To remove it: js/trial*.js, trial.css, test/trial.test.js, the block
// in index.html and the lines with TRIAL in js/ui.js.
// The order of the levels and the text work in Node too; create() needs the page.
(function (root) {
  'use strict';

  var KEY = 'lumen.trial'; // never the key of the normal game
  var COUNTS = ['ms', 'turns', 'undos', 'restarts', 'moves', 'hard', 'good'];
  var FLAGS = ['opened', 'solved', 'gaveUp'];

  // The levels in running order, renamed so that nothing tells them apart, and
  // for each the name its record is saved under. trial: LumenTrial, or undefined
  // if that file did not load; its places are then left out.
  function build(running, trial, known) {
    var byName = Object.create(null);
    known.forEach(function (lv) { byName[lv.name] = lv; });
    var levels = [], keys = [];
    running.order.forEach(function (entry) {
      var src = typeof entry === 'string' ? byName[entry] : trial && trial[entry];
      if (!src) return;
      var copy = {};
      Object.keys(src).forEach(function (k) { copy[k] = src[k]; });
      copy.name = 'Trial ' + (levels.length + 1);
      copy.hint = copy.idea = '';
      levels.push(copy);
      keys.push(src.name);
    });
    return { levels: levels, keys: keys };
  }

  // What is known about one level. ms: on the board, page visible, until the
  // first solve; turns, undos and restarts stop counting there too.
  function blank() {
    var r = {};
    COUNTS.forEach(function (k) { r[k] = 0; });
    FLAGS.forEach(function (k) { r[k] = false; });
    return r;
  }

  // Reads the stored text into { level name: record }. Skips what it cannot use.
  function parse(text) {
    var out = Object.create(null), data;
    try { data = JSON.parse(text); } catch (e) { return out; }
    var levels = data && typeof data.levels === 'object' && data.levels;
    if (!levels) return out;
    Object.keys(levels).forEach(function (name) {
      var from = levels[name], r = out[name] = blank();
      if (!from) return;
      COUNTS.forEach(function (k) { if (from[k] >= 0 && isFinite(from[k])) r[k] = Number(from[k]); });
      FLAGS.forEach(function (k) { r[k] = from[k] === true; });
    });
    return out;
  }

  function serialize(records) { return JSON.stringify({ version: 1, levels: records }); }

  function clock(ms) {
    var s = Math.round(ms / 1000);
    return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2);
  }

  // Four letters that change when the running order does, so that a pasted text
  // cannot be read against the wrong one.
  function setCode(keys) {
    var h = 5381, text = keys.join('|');
    for (var i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) % 65536;
    return ('000' + h.toString(16)).slice(-4);
  }

  function results(records, keys) {
    var lines = keys.map(function (key, i) {
      var r = records[key], name = 'Trial ' + (i + 1) + ': ';
      if (!r || !r.opened) return name + 'not opened';
      var how = r.solved ? 'solved in ' + r.moves + (r.gaveUp ? ' after giving up' : '') : r.gaveUp ? 'gave up' : 'not solved';
      return name + how + ', time ' + clock(r.ms) + ', turns ' + r.turns + ', undos ' + r.undos + ', restarts ' + r.restarts +
        ', hard ' + (r.hard || '-') + ', good ' + (r.good || '-');
    });
    return ['Lumen trial ' + setCode(keys)].concat(lines).join('\n');
  }

  /* ---------- the page ---------- */

  // ui: what js/ui.js lends (see there).
  function create(ui) {
    var built = build(root.LumenTrialPack, root.LumenTrial, root.LumenPack.levels);
    var keys = built.keys;
    var pack = {
      levels: built.levels,
      chapters: [{ number: 1, name: 'Trial', blurb: '', start: 0, count: built.levels.length }]
    };
    var records = load();
    var begun = false; // the board behind the first list has not been looked at
    var since = null;  // { at, key }: the clock of one level is running
    var PHONE = '(max-width: 680px), (max-width: 1000px) and (orientation: portrait)'; // as in trial.css

    function load() {
      try { return parse(root.localStorage.getItem(KEY)); }
      catch (e) { return parse(null); } // storage unavailable
    }

    function save() {
      try { root.localStorage.setItem(KEY, serialize(records)); }
      catch (e) { /* play on without saving */ }
    }

    function record(key) { return records[key] || (records[key] = blank()); }
    function current() { return record(keys[ui.index()]); }

    // Adds up the time on the board. Runs four times a second, and whenever the
    // page is hidden or the board changes.
    function tick() {
      var t = performance.now();
      if (since) {
        var r = record(since.key);
        r.ms += Math.min(t - since.at, 2000); // a sleeping computer is not thinking
        r.opened = true;
        save();
      }
      var key = keys[ui.index()];
      since = begun && document.visibilityState !== 'hidden' && ui.screen() === null && !record(key).solved
        ? { at: t, key: key } : null;
    }

    // On a phone held upright the win screen is a sheet at the bottom: the board
    // moves up above it, so that the solved light stays in view (trial.css).
    function sheet() {
      var on = window.matchMedia && window.matchMedia(PHONE).matches && ui.screen() === 'win';
      document.body.classList.toggle('trial-sheet', !!on);
      if (on) {
        var top = ui.$('dialog').getBoundingClientRect().top;
        document.documentElement.style.setProperty('--sheet', Math.ceil(window.innerHeight - top + 4) + 'px');
      }
    }

    function begin() {
      begun = true;
      document.body.classList.add('trial');
      ui.$('par').parentNode.hidden = true;
      ui.$('btn-levels').setAttribute('aria-label', 'Trial levels');
      setInterval(tick, 250);
      document.addEventListener('visibilitychange', tick);
      window.addEventListener('pagehide', tick);
      window.addEventListener('pageshow', tick);
      window.addEventListener('resize', sheet);
      showList();
    }

    // A level has been put on the board.
    function loaded(i) {
      ui.$('level-number').textContent = '';
      ui.$('chapter-name').textContent = '';
      ui.announce('Trial ' + (i + 1) + '.');
      if (!begun) return;
      tick();
      record(keys[i]).opened = true;
      save();
    }

    // what: 'turns', 'undos' or 'restarts'.
    function count(what) {
      var r = current();
      if (r.solved) return;
      r.opened = true;
      r[what]++;
      save();
    }

    function solved(moves) {
      tick();
      var r = current();
      since = null;
      if (r.solved) return;
      r.opened = r.solved = true;
      r.moves = moves;
      save();
    }

    // The two questions, one tap each. onRate: called after a tap.
    function rating(r, onRate) {
      var box = ui.el('div', 'trial-rating');
      [['hard', 'How hard was it?', '1 easy, 5 very hard'], ['good', 'How good was it?', '1 poor, 5 great']].forEach(function (q) {
        var group = ui.el('div');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', q[1] + ' ' + q[2]);
        var text = ui.el('p', '', q[1] + ' ');
        text.appendChild(ui.el('span', '', q[2]));
        var row = ui.el('div', 'trial-scale');
        [1, 2, 3, 4, 5].forEach(function (n) {
          var b = ui.button(String(n), function () {
            r[q[0]] = n;
            if (onRate) onRate();
            save();
            Array.prototype.forEach.call(row.children, function (other) { other.setAttribute('aria-pressed', String(other === b)); });
          });
          b.setAttribute('aria-pressed', String(r[q[0]] === n));
          b.setAttribute('aria-label', q[1] + ' ' + n + ' of 5');
          row.appendChild(b);
        });
        group.append(text, row);
        box.appendChild(group);
      });
      return box;
    }

    function showWin() {
      var i = ui.index(), moves = ui.moves();
      ui.openOverlay('win', 'Solved in ' + moves + (moves === 1 ? ' turn' : ' turns'), true);
      ui.$('dialog').classList.add('trial-win');
      ui.$('dialog-body').appendChild(rating(current()));
      var more = i + 1 < keys.length;
      var next = more ? ui.button('Next (N)', ui.next, true) : null;
      var list = ui.button('Levels (Esc)', ui.showLevels, !more);
      if (next) ui.$('dialog-buttons').appendChild(next);
      ui.$('dialog-buttons').appendChild(list);
      sheet();
      ui.focusIn(next || list);
    }

    function status(r) {
      if (!r || !r.opened) return 'new';
      var rated = r.hard && r.good ? ', rated' : '';
      return (r.solved ? '✓ solved' : r.gaveUp ? 'gave up' : 'started') + rated;
    }

    // focus: the level whose row to land on.
    function showList(focus) {
      ui.openOverlay('levels', 'Trial', true);
      ui.$('dialog').classList.add('trial-menu');
      sheet();
      tick();
      var body = ui.$('dialog-body');
      body.appendChild(ui.el('p', 'trial-intro', 'Trial: rate each level after you solve it. Nothing is sent anywhere.'));
      var list = ui.el('div', 'trial-list');
      var target = null;
      keys.forEach(function (key, i) {
        var r = records[key], name = 'Trial ' + (i + 1);
        var row = ui.el('div', 'trial-row');
        var open = ui.button('', function () { ui.loadLevel(i); });
        open.className = 'trial-open' + (r && r.solved ? ' done' : '') + (i === ui.index() ? ' current' : '');
        open.append(ui.el('span', 'name', name), ui.el('span', 'state', status(r)));
        row.appendChild(open);
        if (r && r.opened) {
          var rated = r.solved || r.gaveUp;
          var b = ui.button(rated ? 'Rate' : 'Gave up', function () { showRating(i); });
          b.className = 'trial-side';
          b.setAttribute('aria-label', (rated ? 'Rate ' : 'Gave up on ') + name);
          row.appendChild(b);
        }
        if (i === (focus === undefined ? ui.index() : focus)) target = open;
        list.appendChild(row);
      });
      body.appendChild(list);
      var copy = ui.button('Copy results', function () { copyResults(copy); }, true);
      ui.$('dialog-buttons').append(copy, ui.button('Back to board (Esc)', ui.closeLevels));
      // DEV: back to the normal game, from where the developer screen led here.
      if (root.LumenDev) ui.$('dialog-buttons').append(ui.button('Back to the game', function () {
        window.location.assign(root.LumenDev.address(window.location.href, false));
      }));
      ui.focusIn(target);
    }

    // Rating from the list: a solved level, or one the player gives up on.
    function showRating(i) {
      var r = record(keys[i]), gaveUp = !r.solved;
      ui.openOverlay('levels', 'Trial ' + (i + 1) + (gaveUp ? ': gave up' : ''), true);
      function mark() { if (gaveUp) r.gaveUp = true; }
      ui.$('dialog-body').appendChild(rating(r, mark));
      var done = ui.button('Done', function () { mark(); save(); showList(i); }, true);
      ui.$('dialog-buttons').appendChild(done);
      if (gaveUp) {
        ui.$('dialog-buttons').appendChild(ui.button('Keep trying', function () { r.gaveUp = false; save(); ui.loadLevel(i); }));
      }
      ui.focusIn(done);
    }

    // To the clipboard; where that is not to be had (some file:// pages, old
    // phones), into a field with the text selected.
    function copyResults(button) {
      tick();
      var text = results(records, keys);
      function field() {
        var old = ui.$('trial-results');
        var area = old || ui.el('textarea');
        area.id = 'trial-results';
        area.readOnly = true;
        area.rows = Math.min(14, 2 * keys.length + 1);
        area.value = text;
        area.setAttribute('aria-label', 'Results: copy this text');
        if (!old) ui.$('dialog-body').appendChild(area);
        area.focus();
        area.select();
        area.setSelectionRange(0, text.length);
        button.textContent = 'Select and copy the text';
        ui.announce('Copy the selected text.');
      }
      var clipboard = window.navigator.clipboard;
      if (!clipboard || !clipboard.writeText) { field(); return; }
      clipboard.writeText(text).then(function () {
        button.textContent = 'Copied';
        ui.announce('Results copied.');
      }, field);
    }

    // The overlay was closed: the board has the whole screen again.
    function closed() { sheet(); }

    return {
      pack: pack, keys: keys, begin: begin, loaded: loaded, count: count, solved: solved,
      showWin: showWin, showList: showList, closed: closed
    };
  }

  var api = { KEY: KEY, build: build, blank: blank, parse: parse, serialize: serialize, setCode: setCode, results: results, create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LumenTrialMode = api;
})(typeof window !== 'undefined' ? window : this);
