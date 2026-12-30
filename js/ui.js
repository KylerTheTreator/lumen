(function () {
  'use strict';

  /* ---------- tuning: timing and looks ----------
     Times in ms, sizes in cells (1 = the width of a board cell). */
  var LIGHT_MS_PER_CELL = 40;  // light crossing one cell; index.html?light=60 overrides, ?light=0 is instant
  var MIRROR_DELAY = 80;       // from the click until the new front leaves the turned mirror
  var SPIN_MS = 120;           // a mirror turning
  var LANE_OPEN_MS = 80;       // beams moving apart at a click: done before new light arrives
  var SHIFT_MS = 150;          // beams coming back together once one of them has gone
  var WIN_DELAY = 2000;        // from the last crystal lighting up to the dialog
  // The bright dot at the front of moving light.
  var HEAD = { radius: 0.08, glow: 0.32, alpha: 0.85 };
  // The fading trace of the old path, under the beams. none with reduced motion or ?light=0.
  var AFTERGLOW = { ms: 300, main: { width: 0.07, alpha: 0.4 }, glow: { width: 0.17, alpha: 0.2 } };
  // White light's travelling diamond is dark, so that it shows on the white beam.
  var WHITE_SYMBOL = { size: 0.1, fill: '#26337a', outline: 0.018 };
  var WIRE_CLEAR = 0.43;       // gate wires stop this far from the middle of a mirror: they pass under it
  // The mirror bar, drawn over the light.
  var BAR = {
    halfLength: 0.33,
    width: 0.2,
    outline: 0.045,  // dark edge that keeps the light apart from the bar
    gap: 0.025,      // beams end this far outside the outline
    stack: 0.055,    // a further colour on the same face ends this much further out
    turnable: { face: '#cfe6fb', body: '#4f7cab' },
    locked: { face: '#bfc4d1', body: '#585e6e' },
    dark: '#04060e'
  };

  var Engine = window.LumenEngine;
  var Light = window.LumenLight;
  var DIRS = Engine && Engine.DIRS, REFLECT = Engine && Engine.REFLECT;
  var Progress = window.LumenProgress;
  var PACK = window.LumenPack;
  var LEVELS = PACK && PACK.levels;

  var COLORS = {
    white: { main: '#e9f0ff', glow: '#8fa6ff', letter: 'W', label: 'white' },
    red:   { main: '#ff5a5f', glow: '#ff1f35', letter: 'R', label: 'red' },
    green: { main: '#4dea7a', glow: '#10c84a', letter: 'G', label: 'green' },
    blue:  { main: '#55a8ff', glow: '#1668ff', letter: 'B', label: 'blue' }
  };

  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('board');
  var ctx = canvas.getContext('2d');
  var overlay = $('overlay');

  if (!Engine || !Light || !Progress || !LEVELS || !LEVELS.length) {
    $('hint').textContent = 'Lumen could not load: a file in the js folder is missing or has an error.';
    return;
  }

  // Phones and tablets: no keyboard hints, and the cursor shows only once keys are used.
  var touch = !!window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  // Phones have up to 3.5 pixels to the point; past 2 it only costs battery.
  function pixelRatio() {
    var r = window.devicePixelRatio || 1;
    return touch ? Math.min(2, r) : r;
  }

  var reducedMotion = !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function lightSpeed() {
    if (reducedMotion) return 0;
    var asked = /[?&]light=(\d+(\.\d+)?)(&|$)/.exec(window.location.search);
    return asked ? Number(asked[1]) : LIGHT_MS_PER_CELL;
  }

  // The one clock for everything that moves. It can be stopped and set, see
  // window.lumen.clock.
  var frozen = null, clockShift = 0;
  function now() { return frozen !== null ? frozen : performance.now() + clockShift; }

  // Level hints say "click".
  function wording(text) {
    return touch ? text.replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap') : text;
  }

  var state = {
    index: 0,
    level: null,
    game: null,
    trace: null,
    signature: '',
    orients: [],
    cursor: { x: 0, y: 0 },
    hover: null,
    showCursor: !touch,
    cell: 64,
    pad: 14,
    spin: {},        // piece index -> start time of turn animation
    light: null,     // where the light is on its way, see js/light.js
    ease: {},        // values that slide to a new setting, see aim()
    wonAt: 0,        // time of the winning move, 0 while unsolved
    winAt: 0,        // time the last crystal lights up on screen
    resultDue: false, // the win screen is still to come
    result: null,    // what the last win changed, for the win screen
    wires: [],       // gate links with their curves, see buildWires
    view: 0,         // chapter shown in the level list
    screen: null     // null | 'levels' | 'win' | 'end'
  };

  /* ---------- progress ---------- */

  // The rules and the format are in js/progress.js.
  function loadProgress() {
    try { return Progress.load(function (key) { return window.localStorage.getItem(key); }); }
    catch (e) { return Progress.empty(); } // storage unavailable
  }

  function saveProgress() {
    try { window.localStorage.setItem(Progress.KEY, Progress.serialize(progress)); }
    catch (e) { /* play on without saving */ }
  }

  var progress = loadProgress();

  function chapterTitle(c) { return 'Chapter ' + PACK.chapters[c].number + ', ' + PACK.chapters[c].name; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* ---------- game flow ---------- */

  function announce(text) { $('live').textContent = text; }

  function loadLevel(i) {
    i = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(i)) || 0));
    closeOverlay();
    state.index = i;
    state.level = LEVELS[i];
    state.game = Engine.createGame(state.level);
    state.signature = '';
    state.spin = {};
    state.wonAt = 0;
    state.resultDue = false;
    state.result = null;
    state.hover = null;
    state.ease = {};
    state.light = Light.create(state.level, { cellMs: lightSpeed(), mirrorDelay: MIRROR_DELAY, afterglow: AFTERGLOW.ms });
    var first = state.level.pieces.filter(isTurnable)[0];
    state.cursor = first ? { x: first.x, y: first.y } : { x: 0, y: 0 };
    var chapter = Progress.chapterOf(PACK, i);
    $('level-number').textContent = Progress.label(PACK, i);
    $('chapter-name').textContent = PACK.chapters[chapter].name;
    $('level-name').textContent = state.level.name;
    $('par').textContent = state.level.par;
    $('hint').textContent = wording(state.level.hint || 'Light every crystal.');
    // On a phone held upright the board gets the height it needs, see style.css.
    $('stage').style.setProperty('--cols', state.level.width);
    $('stage').style.setProperty('--rows', state.level.height);
    buildLegend();
    $('legend').scrollTop = 0;
    sync();
    layout();
    announce('Level ' + Progress.label(PACK, i) + ', ' + state.level.name + '. ' + (state.level.hint || ''));
  }

  function isTurnable(p) { return p.type === 'mirror' && !p.locked; }

  function pieceIndexAt(x, y) {
    var ps = state.level.pieces;
    for (var i = 0; i < ps.length; i++) if (ps[i].x === x && ps[i].y === y) return i;
    return -1;
  }

  // Re-reads the game object; also picks up changes made through window.lumen.game.
  // The game moves at once; state.light says what is to be seen of it and when.
  function sync() {
    var g = state.game;
    var sig = g.orients.join(',') + '|' + g.moves;
    if (sig === state.signature) return;
    var fresh = state.signature === '';
    var t = now();
    if (!fresh && !reducedMotion) {
      for (var i = 0; i < g.orients.length; i++) {
        if (g.orients[i] !== state.orients[i]) state.spin[i] = t;
      }
    }
    state.signature = sig;
    state.orients = g.orients.slice();
    state.trace = Engine.trace(g);
    state.light.change(g, t, state.trace);
    aimShifts(t, fresh);
    updateHud();
    if (state.trace.won && !state.wonAt) onWin(t);
    else if (!state.trace.won && state.wonAt) {
      state.wonAt = 0;
      state.resultDue = false;
      if (state.screen === 'win' || state.screen === 'end') closeOverlay();
    }
  }

  function updateHud() {
    $('moves').textContent = state.game.moves;
    updateCrystals(now());
    $('btn-undo').disabled = !state.game.history.length;
    $('btn-restart').disabled = !state.game.moves && !state.game.history.length;
    updateNext();
  }

  // The counter goes with the light on screen.
  function updateCrystals(t) {
    var total = state.level.pieces.filter(function (p) { return p.type === 'crystal'; }).length;
    var text = state.light.lit(t).length + '/' + total;
    if ($('crystals').textContent !== text) $('crystals').textContent = text;
  }

  function isLast() { return state.index === LEVELS.length - 1; }

  function canGoNext() { return !isLast() && Progress.levelOpen(progress, PACK, state.index + 1); }

  function updateNext() { $('btn-next').disabled = !canGoNext(); }

  function onWin(t) {
    var i = state.index;
    var c = Progress.chapterOf(PACK, i), ch = PACK.chapters[c];
    var moves = state.game.moves;
    var more = c + 1 < PACK.chapters.length;
    // Another tab may have saved something since this one started.
    progress = Progress.merge(progress, loadProgress());
    var before = Progress.stats(progress, PACK, c);
    var wasOpen = more && Progress.chapterOpen(progress, PACK, c + 1);
    state.wonAt = t;
    state.winAt = Math.max(t, state.light.winAt());
    state.resultDue = true; // frame() shows it, WIN_DELAY after winAt
    Progress.record(progress, PACK, i, moves);
    saveProgress();
    var after = Progress.stats(progress, PACK, c);
    state.result = {
      // The chapter's last level, or the win that fills its last gap.
      chapterEnd: i === ch.start + ch.count - 1 || (after.solved === ch.count && before.solved < ch.count),
      opened: more && !wasOpen && Progress.chapterOpen(progress, PACK, c + 1) ? c + 1 : 0
    };
    updateNext();
    announce('Solved in ' + plural(moves, 'move') + '.');
  }

  function doTurn(x, y) {
    if (state.wonAt || state.screen) return;
    if (Engine.turn(state.game, x, y)) sync();
  }

  function doUndo() {
    if (state.screen === 'levels') return;
    if (Engine.undo(state.game)) sync();
  }

  function doRestart() {
    if (state.screen === 'levels') return;
    closeOverlay();
    Engine.restart(state.game);
    state.wonAt = 0;
    state.resultDue = false;
    sync();
    announce('Level restarted.');
  }

  function doNext() {
    if (state.screen === 'end') return;
    if (canGoNext()) loadLevel(state.index + 1);
    else if (state.wonAt) showResult();
  }

  /* ---------- overlays ---------- */

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function button(label, onClick, primary) {
    var b = el('button', primary ? 'primary' : '', label);
    // The key in "Levels (Esc)" is hidden on touch screens.
    var key = / \((N|R|Esc)\)$/.exec(label);
    if (key) {
      b.textContent = label.slice(0, key.index);
      b.appendChild(el('span', 'key', key[0]));
    }
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function openOverlay(screen, title, small) {
    state.screen = screen;
    $('dialog').className = small ? 'small' : '';
    $('dialog-title').textContent = title;
    $('dialog-body').textContent = '';
    $('dialog-buttons').textContent = '';
    // Win screens sit to the side so the solved light path stays in view.
    overlay.className = screen === 'levels' ? '' : 'side';
    overlay.hidden = false;
    $('app').inert = true;
  }

  function closeOverlay() {
    state.screen = null;
    overlay.hidden = true;
    $('app').inert = false;
  }

  function focusIn(node) { if (node) node.focus({ preventScroll: true }); }

  function showResult() {
    state.resultDue = false;
    if (isLast()) showEnd(); else showWin();
  }

  function showWin() {
    var result = state.result || {};
    var c = Progress.chapterOf(PACK, state.index), ch = PACK.chapters[c];
    var st = Progress.stats(progress, PACK, c);
    var complete = result.chapterEnd && st.solved === st.count;
    openOverlay('win', complete ? 'Chapter ' + ch.number + ' complete!' : 'Level solved!', true);
    $('dialog').classList.toggle('chapter-end', !!complete);
    var moves = state.game.moves;
    var par = state.level.par;
    var stars = moves <= par ? 3 : moves <= par + 2 ? 2 : 1;
    var body = $('dialog-body');
    if (complete) body.appendChild(el('p', 'chapter-title', ch.name));
    var s = el('div', 'stars', '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars));
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', stars + ' of 3 stars');
    body.appendChild(s);
    body.appendChild(el('p', '', 'Moves: ' + moves + '   ·   Par: ' + par));
    if (!complete) body.appendChild(el('p', '', moves <= par ? 'Perfect: you matched par.' : 'Solved. Can you do it in ' + par + '?'));
    if (result.chapterEnd) {
      body.appendChild(el('p', '', 'Chapter ' + ch.number + ': ' + (complete ? 'all ' + st.count + ' levels' : st.solved + ' of ' + st.count) + ' solved, ' +
        st.atPar + ' at par.'));
    }
    var onward = canGoNext();
    var atEnd = state.index === ch.start + ch.count - 1; // so the next level is in the next chapter
    if (atEnd && !onward) body.appendChild(el('p', 'note', lockReason(c + 1)));
    else if (atEnd) {
      body.appendChild(el('p', 'note', 'Next: ' + chapterTitle(c + 1) + '. ' + PACK.chapters[c + 1].blurb));
    } else if (result.opened) {
      body.appendChild(el('p', 'note', chapterTitle(result.opened) + ', is now open in the level list.'));
    }
    var next = onward ? button(atEnd ? 'Next chapter (N)' : 'Next level (N)', doNext, true) : null;
    var list = button('Levels (Esc)', showLevels, !onward);
    if (next) $('dialog-buttons').append(next);
    $('dialog-buttons').append(button('Replay (R)', doRestart), list);
    focusIn(next || list);
  }

  function showEnd() {
    openOverlay('end', 'All light restored!', true);
    var total = 0, parTotal = 0, atPar = 0, solved = 0;
    LEVELS.forEach(function (lv) {
      var best = Progress.best(progress, lv);
      parTotal += lv.par;
      if (best === undefined) return;
      solved++;
      total += best;
      if (best <= lv.par) atPar++;
    });
    var body = $('dialog-body');
    body.appendChild(el('div', 'stars', '✦ ✦ ✦'));
    body.appendChild(el('p', '', solved === LEVELS.length
      ? 'You finished all ' + LEVELS.length + ' levels in ' + plural(PACK.chapters.length, 'chapter') + '. Thank you for playing.'
      : 'You reached the last light. ' + solved + ' of ' + LEVELS.length + ' levels solved.'));
    body.appendChild(el('p', '', 'This level: ' + state.game.moves + (state.game.moves === 1 ? ' move' : ' moves') + ' (par ' + state.level.par + ')'));
    body.appendChild(el('p', '', 'Best moves in total: ' + total + (solved === LEVELS.length ? ' (par ' + parTotal + ')' : '') +
      '   ·   Levels at par: ' + atPar + '/' + LEVELS.length));
    var list = button('Level list (Esc)', showLevels, true);
    $('dialog-buttons').append(list, button('Play from level 1', function () { loadLevel(0); }), button('Replay (R)', doRestart));
    focusIn(list);
  }

  // Why chapter c is closed and what opens it.
  function lockReason(c) {
    var before = Progress.stats(progress, PACK, c - 1);
    return 'Chapter ' + PACK.chapters[c].number + ' is locked. Solve ' + (before.need - before.solved) + ' more in ' +
      chapterTitle(c - 1) + ', to open it (' + before.solved + ' of the ' + before.need + ' needed).';
  }

  function showLevels() {
    state.resultDue = false;
    openOverlay('levels', 'Choose a level', false);
    var tabs = el('div', 'chapters');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Chapters');
    PACK.chapters.forEach(function (ch, c) {
      var st = Progress.stats(progress, PACK, c);
      var open = Progress.chapterOpen(progress, PACK, c);
      var b = button('', function () { enterChapter(c); });
      b.append(el('span', 'num', String(ch.number)), el('span', 'name', ch.name),
        el('span', 'state', !open ? '🔒' : (st.atPar === st.count ? '★ ' : '') + st.solved + '/' + st.count));
      b.setAttribute('aria-label', chapterTitle(c) + ', ' + (open ? st.solved + ' of ' + st.count + ' solved' : 'locked'));
      b.title = ch.name;
      if (!open) b.classList.add('locked');
      if (st.solved === st.count) b.classList.add('done');
      tabs.appendChild(b);
    });
    var picker = el('div', 'picker');
    picker.append(tabs, el('div', 'chapter'));
    $('dialog-body').appendChild(picker);
    viewChapter(Progress.chapterOf(PACK, state.index));

    var armed = false;
    var reset = button('Reset progress', function () {
      if (!armed) {
        armed = true;
        reset.textContent = 'Press again to erase progress';
        return;
      }
      progress = Progress.empty();
      saveProgress();
      loadLevel(0);
      showLevels();
    });
    var back = button('Back to board (Esc)', closeLevels, true);
    $('dialog-buttons').append(back, reset);
    var here = document.querySelector('.levels .current');
    if (here && !here.disabled) here.focus(); // scrolls to it on a small screen
    else focusIn(back);
  }

  // Shows one chapter's levels in the open level list.
  function viewChapter(c) {
    state.view = c;
    var ch = PACK.chapters[c];
    var st = Progress.stats(progress, PACK, c);
    var open = Progress.chapterOpen(progress, PACK, c);
    Array.prototype.forEach.call(document.querySelectorAll('.chapters button'), function (b, i) {
      b.setAttribute('aria-pressed', String(i === c));
    });
    var panel = document.querySelector('.chapter');
    panel.textContent = '';
    panel.appendChild(el('h3', '', 'Chapter ' + ch.number + ': ' + ch.name));
    panel.appendChild(el('p', 'blurb', ch.blurb));
    var bar = el('div', 'bar');
    bar.appendChild(el('span'));
    bar.firstChild.style.width = 100 * st.solved / st.count + '%';
    panel.appendChild(bar);
    var text = st.solved + ' of ' + st.count + ' solved   ·   ' + st.atPar + ' at par';
    if (open && c + 1 < PACK.chapters.length && !Progress.chapterOpen(progress, PACK, c + 1)) {
      text += '   ·   ' + (st.need - st.solved) + ' more to open chapter ' + PACK.chapters[c + 1].number;
    }
    panel.appendChild(el('p', open ? 'status' : 'status locked', open ? text : '🔒 ' + lockReason(c)));

    var grid = el('div', 'levels');
    LEVELS.slice(ch.start, ch.start + ch.count).forEach(function (lv, k) {
      var i = ch.start + k;
      var locked = !Progress.levelOpen(progress, PACK, i);
      var best = Progress.best(progress, lv);
      var b = button('', function () { loadLevel(i); });
      b.disabled = locked;
      b.append(el('span', 'num', Progress.label(PACK, i)), el('span', 'name', lv.name),
        el('span', 'state', locked ? '🔒 locked'
          : best === undefined ? 'par ' + lv.par
          : (best <= lv.par ? '★ ' : '✓ ') + 'best ' + best + ' / par ' + lv.par));
      if (best !== undefined) b.classList.add('done');
      if (i === state.index) b.classList.add('current');
      grid.appendChild(b);
    });
    panel.appendChild(grid);
  }

  // Enter or a click on a chapter: on to its first open level, if it has one.
  function enterChapter(c) {
    viewChapter(c);
    var level = document.querySelector('.levels button:not(:disabled)');
    if (level) level.focus();
    else announceChapter();
  }

  // Page Up and Page Down in the level list.
  function stepChapter(d) {
    var c = Math.max(0, Math.min(PACK.chapters.length - 1, state.view + d));
    if (c === state.view) return;
    viewChapter(c);
    focusIn(document.querySelectorAll('.chapters button')[c]);
    announceChapter();
  }

  function announceChapter() {
    announce(chapterTitle(state.view) + '. ' + document.querySelector('.chapter .status').textContent);
  }

  function closeLevels() {
    // A solved board would be stuck (no turning), so offer the win screen again.
    if (state.wonAt) { showResult(); return; }
    closeOverlay();
    updateNext();
  }

  /* ---------- layout ---------- */

  function layout() {
    if (!state.level) return;
    var stage = $('stage');
    var w = stage.clientWidth, h = stage.clientHeight;
    var lv = state.level;
    var pad = state.pad = w < 480 ? 8 : 14; // style.css counts on the 8
    var cell = Math.max(16, Math.min(112, Math.floor(Math.min((w - 2 * pad) / lv.width, (h - 2 * pad) / lv.height))));
    state.cell = cell;
    var cssW = cell * lv.width + 2 * pad, cssH = cell * lv.height + 2 * pad;
    var dpr = pixelRatio();
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.style.left = Math.max(0, Math.floor((w - cssW) / 2)) + 'px';
    canvas.style.top = Math.max(0, Math.floor((h - cssH) / 2)) + 'px';
    var pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    state.wires = buildWires();
    draw(now());
  }

  /* ---------- drawing primitives ---------- */

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function poly(c, points) {
    c.beginPath();
    points.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
    c.closePath();
  }

  // Each colour has its own shape: white diamond, red triangle, green square, blue circle.
  function symbolPath(c, color, x, y, r) {
    if (color === 'red') poly(c, [[x, y - r], [x + r * 0.95, y + r * 0.7], [x - r * 0.95, y + r * 0.7]]);
    else if (color === 'green') poly(c, [[x - r * 0.75, y - r * 0.75], [x + r * 0.75, y - r * 0.75], [x + r * 0.75, y + r * 0.75], [x - r * 0.75, y + r * 0.75]]);
    else if (color === 'blue') { c.beginPath(); c.arc(x, y, r * 0.85, 0, Math.PI * 2); c.closePath(); }
    else poly(c, [[x, y - r], [x + r * 0.7, y], [x, y + r], [x - r * 0.7, y]]);
  }

  // Small dark tag holding the colour's shape and letter.
  function colorTag(c, color, x, y, s) {
    var col = COLORS[color] || COLORS.white;
    var w = s * 0.38, h = s * 0.22;
    roundRect(c, x - w / 2, y - h / 2, w, h, h / 2);
    c.fillStyle = 'rgba(6, 8, 18, .92)';
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = col.main;
    c.stroke();
    symbolPath(c, color, x - w * 0.2, y, h * 0.34);
    c.fillStyle = col.main;
    c.fill();
    c.fillStyle = '#fff';
    c.font = '700 ' + Math.max(8, h * 0.82) + 'px "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(col.letter, x + w * 0.2, y + h * 0.04);
  }

  // Each gate number has its own wire colour, none of them a beam colour.
  var WIRES = ['#ffd76a', '#e2a0ff', '#6fe0d0', '#ffa56b'];
  function wireColor(n) { return WIRES[(n - 1) % WIRES.length]; }

  function badgeRadius(s) { return Math.max(6.5, s * 0.15); }

  function linkBadge(c, n, x, y, s) {
    var r = badgeRadius(s);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = wireColor(n);
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = '#05070f';
    c.stroke();
    c.fillStyle = '#05070f';
    c.font = '700 ' + Math.max(8, r * 1.5) + 'px "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), x, y + r * 0.08);
  }

  /* ---------- pieces (centred on 0,0; s = cell size) ---------- */

  function diagonal(c, orient, len) {
    var k = orient === '/' ? -1 : 1;
    c.beginPath();
    c.moveTo(-len, -len * k);
    c.lineTo(len, len * k);
  }

  // What the mirror sits on: drawn under the light.
  function drawMirrorBase(c, s, o) {
    var h = s * 0.42;
    c.lineCap = 'round';
    if (o.locked) {
      // Square riveted steel plate; the padlock takes the place of one rivet.
      roundRect(c, -h, -h, 2 * h, 2 * h, s * 0.04);
      c.fillStyle = '#3b3f4a';
      c.fill();
      c.lineWidth = Math.max(2, s * 0.05);
      c.strokeStyle = '#80848f';
      c.stroke();
      c.fillStyle = '#b9bdc8';
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) {
        if (q[1] < 0 && q[0] === (o.orient === '/' ? -1 : 1)) return;
        c.beginPath();
        c.arc(q[0] * h * 0.78, q[1] * h * 0.78, s * 0.03, 0, Math.PI * 2);
        c.fill();
      });
    } else {
      // Round brass turntable with rotate arrows.
      c.beginPath();
      c.arc(0, 0, h, 0, Math.PI * 2);
      c.fillStyle = o.hot ? '#3a3a66' : '#232a4e';
      c.fill();
      c.lineWidth = Math.max(1.5, s * 0.03);
      c.strokeStyle = o.hot ? '#ffe9a8' : '#d5a83c';
      c.stroke();
      c.fillStyle = c.strokeStyle;
      // Arrow heads sit on the corners the mirror line never reaches.
      var a = o.orient === '/' ? -Math.PI * 0.75 : -Math.PI * 0.25;
      [a, a + Math.PI].forEach(function (t) {
        var x = Math.cos(t) * h, y = Math.sin(t) * h;
        var tx = -Math.sin(t), ty = Math.cos(t), nx = Math.cos(t), ny = Math.sin(t);
        var q = s * 0.09;
        poly(c, [[x + tx * q, y + ty * q], [x - tx * q * 0.5 + nx * q * 0.8, y - ty * q * 0.5 + ny * q * 0.8], [x - tx * q * 0.5 - nx * q * 0.8, y - ty * q * 0.5 - ny * q * 0.8]]);
        c.fill();
      });
    }
  }

  // The mirror itself and the padlock: drawn over the light, which ends at its faces.
  function drawMirrorBar(c, s, o) {
    var len = BAR.halfLength * s, w = BAR.width * s;
    var tone = o.locked ? BAR.locked : BAR.turnable;
    c.save();
    c.rotate((o.orient === '/' ? -1 : 1) * Math.PI / 4 + (o.angle || 0));
    roundRect(c, -len, -w / 2, 2 * len, w, w * 0.22);
    c.lineJoin = 'round';
    c.lineWidth = 2 * Math.max(1.5, BAR.outline * s);
    c.strokeStyle = BAR.dark;
    c.stroke();
    // Two bright faces around a darker body.
    var g = c.createLinearGradient(0, -w / 2, 0, w / 2);
    g.addColorStop(0, tone.face);
    g.addColorStop(0.2, tone.face);
    g.addColorStop(0.42, tone.body);
    g.addColorStop(0.58, tone.body);
    g.addColorStop(0.8, tone.face);
    g.addColorStop(1, tone.face);
    c.fillStyle = g;
    c.fill();
    c.restore();
    if (o.locked) {
      // In the corner of the plate, clear of the bar and of the light on it.
      var w2 = s * 0.17;
      var px = (o.orient === '/' ? -1 : 1) * s * 0.265;
      var py = -s * 0.27;
      c.beginPath();
      c.arc(px, py - w2 * 0.1, w2 * 0.32, Math.PI, 0);
      c.lineWidth = Math.max(3, s * 0.065);
      c.strokeStyle = BAR.dark;
      c.stroke();
      c.lineWidth = Math.max(1.5, s * 0.03);
      c.strokeStyle = '#ffd76a';
      c.stroke();
      roundRect(c, px - w2 / 2, py - w2 * 0.1, w2, w2 * 0.72, 2);
      c.lineWidth = Math.max(2, s * 0.035);
      c.strokeStyle = BAR.dark;
      c.stroke();
      c.fillStyle = '#ffd76a';
      c.fill();
    }
  }

  function drawSplitter(c, s, o) {
    var h = s * 0.36;
    roundRect(c, -h, -h, 2 * h, 2 * h, s * 0.06);
    c.fillStyle = 'rgba(120, 220, 230, .14)';
    c.fill();
    c.lineWidth = Math.max(1, s * 0.025);
    c.strokeStyle = '#7fe3e8';
    c.stroke();
    roundRect(c, -h * 0.82, -h * 0.82, 1.64 * h, 1.64 * h, s * 0.04);
    c.strokeStyle = 'rgba(127, 227, 232, .45)';
    c.stroke();
    diagonal(c, o.orient, s * 0.3);
    c.lineCap = 'butt';
    c.setLineDash([s * 0.09, s * 0.055]);
    c.lineWidth = Math.max(2.5, s * 0.075);
    c.strokeStyle = '#c8fbff';
    c.stroke();
    c.setLineDash([]);
  }

  function drawWall(c, s) {
    var h = s * 0.46;
    roundRect(c, -h, -h, 2 * h, 2 * h, s * 0.07);
    c.fillStyle = '#4a4f66';
    c.fill();
    c.lineWidth = Math.max(1, s * 0.025);
    c.strokeStyle = '#747a96';
    c.stroke();
    c.strokeStyle = '#2b2f42';
    c.beginPath();
    [-h / 3, h / 3].forEach(function (y) { c.moveTo(-h, y); c.lineTo(h, y); });
    c.moveTo(0, -h); c.lineTo(0, -h / 3);
    c.moveTo(-h / 2, -h / 3); c.lineTo(-h / 2, h / 3);
    c.moveTo(h / 2, -h / 3); c.lineTo(h / 2, h / 3);
    c.moveTo(0, h / 3); c.lineTo(0, h);
    c.stroke();
  }

  function drawSource(c, s, p) {
    var col = COLORS[p.color] || COLORS.white;
    var d = DIRS[p.dir] || DIRS.E;
    var h = s * 0.34;
    c.save();
    c.rotate(Math.atan2(d[1], d[0]));
    roundRect(c, s * 0.18, -s * 0.13, s * 0.27, s * 0.26, s * 0.04);
    c.fillStyle = '#8b92ad';
    c.fill();
    c.fillStyle = col.main;
    c.fillRect(s * 0.4, -s * 0.09, s * 0.07, s * 0.18);
    c.restore();
    c.beginPath();
    c.arc(0, 0, h, 0, Math.PI * 2);
    c.fillStyle = '#2a3050';
    c.fill();
    c.lineWidth = Math.max(2, s * 0.06);
    c.strokeStyle = col.main;
    c.stroke();
    symbolPath(c, p.color, 0, -h * 0.22, h * 0.42);
    c.fillStyle = col.main;
    c.fill();
    c.fillStyle = '#fff';
    c.font = '700 ' + Math.max(8, s * 0.18) + 'px "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(col.letter, 0, h * 0.5);
  }

  function drawCrystal(c, s, p, o) {
    var col = COLORS[p.color] || COLORS.white;
    var r = s * 0.34;
    var gem = [[0, -r], [r * 0.78, -r * 0.38], [r * 0.78, r * 0.38], [0, r], [-r * 0.78, r * 0.38], [-r * 0.78, -r * 0.38]];
    if (o.lit) {
      var pulse = 0.5 + 0.5 * Math.sin((o.time || 0) / 520);
      c.save();
      c.globalCompositeOperation = 'lighter';
      var g = c.createRadialGradient(0, 0, 0, 0, 0, s * 0.62);
      g.addColorStop(0, col.glow);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = 0.55 + 0.2 * pulse;
      c.fillStyle = g;
      c.fillRect(-s * 0.62, -s * 0.62, s * 1.24, s * 1.24);
      c.restore();
      // Rays: a shape cue for "lit" that does not depend on colour.
      c.strokeStyle = '#fff';
      c.lineCap = 'round';
      c.lineWidth = Math.max(1.5, s * 0.03);
      c.beginPath();
      for (var i = 0; i < 8; i++) {
        var a = i * Math.PI / 4 + Math.PI / 8;
        c.moveTo(Math.cos(a) * s * 0.39, Math.sin(a) * s * 0.39);
        c.lineTo(Math.cos(a) * s * (0.45 + 0.03 * pulse), Math.sin(a) * s * (0.45 + 0.03 * pulse));
      }
      c.stroke();
    }
    poly(c, gem);
    c.fillStyle = o.lit ? col.main : '#151a30';
    c.fill();
    c.lineWidth = Math.max(1.5, s * 0.04);
    c.strokeStyle = o.lit ? '#fff' : col.main;
    c.stroke();
    c.beginPath();
    c.moveTo(-r * 0.78, -r * 0.38); c.lineTo(0, -r * 0.05); c.lineTo(r * 0.78, -r * 0.38);
    c.moveTo(0, -r * 0.05); c.lineTo(0, r);
    c.lineWidth = 1;
    c.strokeStyle = o.lit ? 'rgba(255,255,255,.8)' : 'rgba(255,255,255,.18)';
    c.stroke();
    colorTag(c, p.color, 0, s * 0.33, s);
  }

  function drawFilter(c, s, p) {
    var col = COLORS[p.color] || COLORS.white;
    var h = s * 0.3;
    // Octagonal glass pane with stripes.
    var k = h * 0.45;
    var shape = [[-h + k, -h], [h - k, -h], [h, -h + k], [h, h - k], [h - k, h], [-h + k, h], [-h, h - k], [-h, -h + k]];
    c.save();
    poly(c, shape);
    c.globalAlpha = 0.3;
    c.fillStyle = col.main;
    c.fill();
    c.clip();
    c.globalAlpha = 0.55;
    c.strokeStyle = col.main;
    c.lineWidth = Math.max(1, s * 0.03);
    c.beginPath();
    for (var x = -2 * h; x <= 2 * h; x += h * 0.45) { c.moveTo(x, h); c.lineTo(x + 2 * h, -h); }
    c.stroke();
    c.restore();
    poly(c, shape);
    c.lineWidth = Math.max(2, s * 0.05);
    c.strokeStyle = col.main;
    c.stroke();
    colorTag(c, p.color, 0, s * 0.33, s);
  }

  function drawGate(c, s, o) {
    var h = s * 0.46;
    // Side posts.
    c.fillStyle = '#9a7b33';
    roundRect(c, -h, -h, s * 0.12, 2 * h, 3);
    c.fill();
    roundRect(c, h - s * 0.12, -h, s * 0.12, 2 * h, 3);
    c.fill();
    var inner = h - s * 0.12;
    if (o.open) {
      // Retracted bars: short stubs at each post and a clear middle.
      c.strokeStyle = '#8fe6a8';
      c.lineWidth = Math.max(1.5, s * 0.035);
      c.setLineDash([s * 0.04, s * 0.06]);
      roundRect(c, -inner, -h * 0.8, 2 * inner, 1.6 * h, 3);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#ffd76a';
      [-0.55, 0, 0.55].forEach(function (k) {
        c.fillRect(-inner, k * h - s * 0.025, s * 0.08, s * 0.05);
        c.fillRect(inner - s * 0.08, k * h - s * 0.025, s * 0.08, s * 0.05);
      });
    } else {
      c.fillStyle = '#1b1608';
      c.fillRect(-inner, -h * 0.82, 2 * inner, 1.64 * h);
      c.strokeStyle = '#ffd76a';
      c.lineWidth = Math.max(2, s * 0.065);
      c.lineCap = 'butt';
      c.beginPath();
      for (var i = -1.5; i <= 1.5; i++) {
        var x = i * inner * 0.5;
        c.moveTo(x, -h * 0.82); c.lineTo(x, h * 0.82);
      }
      c.moveTo(-inner, -h * 0.45); c.lineTo(inner, -h * 0.45);
      c.moveTo(-inner, h * 0.05); c.lineTo(inner, h * 0.05);
      c.stroke();
    }
  }

  /* ---------- board ---------- */

  function center(x, y) {
    return [state.pad + (x + 0.5) * state.cell, state.pad + (y + 0.5) * state.cell];
  }

  // One entry per gate: { gate, crystal, n, curve, badge }. Gates that hang on the
  // same crystal share its number.
  function gateLinks() {
    var links = [], numbers = {}, n = 0;
    var ps = state.level.pieces;
    ps.forEach(function (p) {
      if (p.type !== 'gate') return;
      var crystal = ps.filter(function (q) { return q.type === 'crystal' && q.id === p.crystal; })[0];
      if (!crystal) return;
      if (numbers[p.crystal] === undefined) numbers[p.crystal] = ++n;
      links.push({ gate: p, crystal: crystal, n: numbers[p.crystal] });
    });
    return links;
  }

  function buildWires() {
    var s = state.cell, links = gateLinks(), taken = [];
    links.forEach(function (l) {
      l.curve = linkCurve(l);
      // The number on the wire: over an empty cell, near the middle, clear of the others.
      l.badge = null;
      for (var k = 0; k <= 16 && !l.badge; k++) {
        var q = curvePoint(l.curve, 0.5 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.04);
        if (pieceIndexAt(Math.floor((q[0] - state.pad) / s), Math.floor((q[1] - state.pad) / s)) >= 0) continue;
        if (taken.some(function (o) { return Math.hypot(o[0] - q[0], o[1] - q[1]) < 2.4 * badgeRadius(s); })) continue;
        l.badge = q;
        taken.push(q);
      }
    });
    return links;
  }

  function curvePoint(q, t) {
    var a = (1 - t) * (1 - t), b = 2 * t * (1 - t), d = t * t;
    return [a * q.a[0] + b * q.ctrl[0] + d * q.b[0], a * q.a[1] + b * q.ctrl[1] + d * q.b[1]];
  }

  function drawFloor(c, W, H) {
    var s = state.cell, lv = state.level;
    c.clearRect(0, 0, W, H);
    roundRect(c, 0, 0, W, H, 12);
    c.fillStyle = '#0b0f1f';
    c.fill();
    for (var y = 0; y < lv.height; y++) {
      for (var x = 0; x < lv.width; x++) {
        roundRect(c, state.pad + x * s + 1.5, state.pad + y * s + 1.5, s - 3, s - 3, s * 0.1);
        c.fillStyle = (x + y) % 2 ? '#121830' : '#141b35';
        c.fill();
      }
    }
  }

  function drawLinks(c, links, time, focus, W, H) {
    var s = state.cell;
    if (!links.length) return;
    c.save();
    // Keep the line off the pieces it joins: it runs from cell edge to cell edge.
    c.beginPath();
    c.rect(0, 0, W, H);
    var done = {};
    links.forEach(function (l) {
      [l.gate, l.crystal].forEach(function (p) {
        var key = p.x + ',' + p.y;
        if (done[key]) return;
        done[key] = true;
        c.rect(state.pad + p.x * s + 2, state.pad + p.y * s + 2, s - 4, s - 4);
      });
    });
    // Nor over a mirror: the wire passes under it.
    state.level.pieces.forEach(function (p) {
      if (p.type !== 'mirror') return;
      var q = center(p.x, p.y);
      c.moveTo(q[0] + s * WIRE_CLEAR, q[1]);
      c.arc(q[0], q[1], s * WIRE_CLEAR, 0, Math.PI * 2);
    });
    c.clip('evenodd');
    links.forEach(function (l) {
      var q = l.curve;
      var hot = focus && ((focus.x === l.gate.x && focus.y === l.gate.y) || (focus.x === l.crystal.x && focus.y === l.crystal.y));
      c.beginPath();
      c.moveTo(q.a[0], q.a[1]);
      c.quadraticCurveTo(q.ctrl[0], q.ctrl[1], q.b[0], q.b[1]);
      c.lineCap = 'butt';
      // Flat dashes on a dark casing, no glow: a wire, not a beam.
      c.lineWidth = Math.max(5, s * (hot ? 0.13 : 0.1));
      c.strokeStyle = 'rgba(5, 7, 15, .85)';
      c.stroke();
      c.setLineDash([s * 0.13, s * 0.09]);
      c.lineDashOffset = -time / 90;
      c.lineWidth = Math.max(2.5, s * (hot ? 0.075 : 0.05));
      c.strokeStyle = wireColor(l.n);
      c.globalAlpha = hot ? 1 : 0.8;
      c.stroke();
      c.globalAlpha = 1;
      c.setLineDash([]);
      c.lineDashOffset = 0;
    });
    c.restore();
  }

  // Curved, so that it does not follow the straight rows that beams use.
  // Bends to whichever side passes over fewer pieces.
  function linkCurve(l) {
    var s = state.cell, lv = state.level;
    var a = center(l.crystal.x, l.crystal.y), b = center(l.gate.x, l.gate.y);
    var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    var best = null;
    [0.5, -0.5, 0.9, -0.9, 1.4, -1.4, 1.9, -1.9, 2.6, -2.6].forEach(function (bend) {
      var ctrl = [(a[0] + b[0]) / 2 - dy / d * s * bend, (a[1] + b[1]) / 2 + dx / d * s * bend];
      ctrl[0] = Math.max(state.pad, Math.min(state.pad + lv.width * s, ctrl[0]));
      ctrl[1] = Math.max(state.pad, Math.min(state.pad + lv.height * s, ctrl[1]));
      var cost = Math.abs(bend);
      for (var t = 0.05; t < 1; t += 0.05) {
        var q = curvePoint({ a: a, b: b, ctrl: ctrl }, t);
        var cx = Math.floor((q[0] - state.pad) / s), cy = Math.floor((q[1] - state.pad) / s);
        var end = (cx === l.gate.x && cy === l.gate.y) || (cx === l.crystal.x && cy === l.crystal.y);
        if (!end && pieceIndexAt(cx, cy) >= 0) cost += 1;
      }
      if (!best || cost < best.cost) best = { cost: cost, a: a, b: b, ctrl: ctrl };
    });
    return best;
  }

  /* ---------- light ---------- */

  // Values that slide to a new setting. Each has its schedule, a list of slides
  // {from, to, at, ms} in order, so that any time can be drawn.
  function eased(key, t) {
    var list = state.ease[key];
    if (!list || !list.length) return 0;
    var i = list.length - 1;
    while (i && list[i].at > t) i--;
    var e = list[i];
    var k = reducedMotion ? 1 : Math.max(0, Math.min(1, (t - e.at) / e.ms));
    return e.from + (e.to - e.from) * k * k * (3 - 2 * k);
  }

  function aim(key, value, t, ms, snap) {
    var list = state.ease[key] = state.ease[key] || [];
    if (list.length && list[list.length - 1].to === value) return;
    list.push({ from: snap ? value : eased(key, t), to: value, at: t, ms: ms });
  }

  // Is some slide still going on, or still to come?
  function sliding(t) {
    return !reducedMotion && Object.keys(state.ease).some(function (key) {
      return state.ease[key].some(function (e) { return e.from !== e.to && t < e.at + e.ms; });
    });
  }

  var COLOR_ORDER = ['red', 'white', 'green', 'blue'];

  function isMirror(i) { return i !== undefined && state.level.pieces[i].type === 'mirror'; }

  // Where colours share a stretch they are drawn side by side. Each colour gets
  // one (d, d) shift for the whole board, which moves horizontal and vertical
  // runs sideways alike, so corners stay joined. Colours that meet on one face
  // of a mirror also end at different depths, so that each of them shows.
  // The lanes open at the change of the board and close when the light that
  // needed them has gone: the whole schedule is set here.
  function aimShifts(T, snap) {
    var share = state.light.sharing();
    var times = [T];
    function later(until) {
      Object.keys(until).forEach(function (n) {
        if (until[n] > T && until[n] < Infinity && times.indexOf(until[n]) < 0) times.push(until[n]);
      });
    }
    later(share.colors);
    Object.keys(share.faces).forEach(function (key) { later(share.faces[key]); });

    // What was still to come no longer holds.
    Object.keys(state.ease).forEach(function (key) {
      var list = state.ease[key], i = list.length - 1;
      while (i && list[i].at > T) i--;
      state.ease[key] = [list[i]];
    });
    times.sort(function (a, b) { return a - b; }).forEach(function (t) {
      aimAt(share, t, t === T ? LANE_OPEN_MS : SHIFT_MS, snap);
    });
  }

  // The lanes as they are to be from time t on.
  function aimAt(share, t, ms, snap) {
    var names = COLOR_ORDER.filter(function (n) { return share.colors[n] > t; });
    var gap = names.length > 2 ? 0.12 : 0.15;
    var shift = {};
    COLOR_ORDER.forEach(function (n) {
      var k = names.indexOf(n);
      shift[n] = k < 0 ? 0 : (k - (names.length - 1) / 2) * gap;
      aim('d:' + n, shift[n], t, ms, snap);
      aim('n:' + n, k < 0 ? 0 : 1, t, ms, snap); // drawn narrower, less spill on the neighbour
    });

    var depth = {};
    Object.keys(share.faces).forEach(function (key) {
      var part = key.split(','), n = state.orients[part[0]] === '/' ? 2 : 0, side = +part[1];
      var until = share.faces[key];
      // The colour whose path turns nearest the mirror stays nearest to it.
      COLOR_ORDER.filter(function (c) { return until[c] > t; }).sort(function (a, b) {
        return side * n * (shift[a] - shift[b]) || COLOR_ORDER.indexOf(a) - COLOR_ORDER.indexOf(b);
      }).forEach(function (color, rank) { depth['r:' + key + ',' + color] = rank * BAR.stack; });
    });
    Object.keys(state.ease).forEach(function (key) {
      if (key.charAt(0) === 'r' && depth[key] === undefined) aim(key, 0, t, ms, snap);
    });
    Object.keys(depth).forEach(function (key) { aim(key, depth[key], t, ms, snap); });
  }

  // How far from the middle of its mirror (along the edge's direction, in px)
  // the light of an edge meets the face it is on. off: the colour's shift in px.
  function faceAt(info, off, t) {
    var n = state.orients[info.piece] === '/' ? [Math.SQRT1_2, Math.SQRT1_2] : [Math.SQRT1_2, -Math.SQRT1_2];
    var d = DIRS[info.dir], side = state.light.faceSide(info);
    var depth = BAR.width / 2 + BAR.outline + BAR.gap + eased('r:' + info.piece + ',' + side + ',' + info.color, t);
    return (side * depth * state.cell - off * (n[0] + n[1])) / (d[0] * n[0] + d[1] * n[1]);
  }

  // The light to draw at time t: straight pieces (with the edge they are part
  // of), the strips on mirror faces, the heads of moving fronts, and the
  // afterglow of light that has gone (by stretch, so that it is not doubled).
  function beamParts(t) {
    var s = state.cell, light = state.light, edges = light.edges(), step = light.step;
    var parts = { lines: [], strips: [], heads: [], glows: {} };
    function glow(id, color, k, a, b) {
      var had = parts.glows[id];
      if (!had || had.k < k) parts.glows[id] = { color: color, k: k, a: a, b: b };
    }
    var shift = {};
    COLOR_ORDER.forEach(function (n) { shift[n] = eased('d:' + n, t) * s; });

    Object.keys(edges).forEach(function (key) {
      var e = edges[key], info = e.info;
      var spans = light.spans(e, t);
      var d = DIRS[info.dir], off = shift[info.color] || 0;
      var a = center(info.hx / 2, info.hy / 2);
      var start = [a[0] + off, a[1] + off];
      // On a mirror the light starts or ends at a face, not at the middle.
      var face = isMirror(info.piece) ? (info.out ? 0 : 1) + faceAt(info, off, t) / (s / 2) : null;
      function point(u) { return [start[0] + d[0] * u * s / 2, start[1] + d[1] * u * s / 2]; }

      // The part of from..to that is clear of the mirror, or null.
      function clear(from, to) {
        if (face !== null) {
          if (info.out) from = from <= 0 ? face : Math.max(from, face);
          else to = to >= 1 ? face : Math.min(to, face);
        }
        return to > from ? [from, to] : null;
      }

      spans.forEach(function (span) {
        var part = clear(span[0], span[1]);
        if (part) parts.lines.push({ key: key, info: info, from: part[0], to: part[1], a: point(part[0]), b: point(part[1]), start: start });
      });
      light.afterglow(e, t).forEach(function (g) {
        var part = clear(g.from, g.to);
        if (!part) return;
        var id = (2 * info.hx + d[0]) + ',' + (2 * info.hy + d[1]) + ',' + info.color + ',' + part[0];
        glow(id, info.color, g.k, point(part[0]), point(part[1]));
      });

      if (step) {
        e.iv.forEach(function (v) {
          var u = (t - v[0]) / step;
          if (u < 0 || u >= 1 || v[1] <= v[0]) return;
          if (face !== null && (info.out ? u < face : u > face)) return;
          var p = point(u);
          parts.heads.push({ color: info.color, x: p[0], y: p[1] });
        });
      }

      // The strip along the face, from where the light comes in to where it leaves.
      if (face !== null && !info.out) {
        var out = REFLECT[state.orients[info.piece]][info.dir];
        var next = edges[(info.hx + d[0]) + ',' + (info.hy + d[1]) + ',' + out + ',' + info.color];
        if (!next) return;
        var strip = light.corner(e, next, t);
        if (!strip.lit && !strip.glow) return;
        var mid = center(info.x, info.y), far = faceAt(next.info, off, t), o = DIRS[out];
        var end = [mid[0] + off + o[0] * far, mid[1] + off + o[1] * far];
        if (strip.lit) parts.strips.push({ color: info.color, a: point(face), b: end });
        else glow(info.piece + ',' + light.faceSide(info) + ',' + info.color, info.color, strip.glow, point(face), end);
      }
    });
    return parts;
  }

  function drawBeams(c, time) {
    var s = state.cell;
    var parts = beamParts(time);
    var breathe = 0.5 + 0.5 * Math.sin(time / 700);
    c.save();
    c.globalCompositeOperation = 'lighter';
    drawAfterglow(c, time, parts.glows);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    COLOR_ORDER.forEach(function (name) {
      var col = COLORS[name];
      var narrow = eased('n:' + name, time);
      function mix(a, b) { return a + (b - a) * narrow; }
      // One path per colour so overlapping ends do not add up into bright dots.
      var any = false;
      c.beginPath();
      [parts.lines, parts.strips].forEach(function (list) {
        list.forEach(function (g) {
          var color = g.info ? g.info.color : g.color;
          if (color !== name) return;
          any = true;
          c.moveTo(g.a[0], g.a[1]);
          c.lineTo(g.b[0], g.b[1]);
        });
      });
      if (!any) return;
      [[mix(0.3, 0.18) + mix(0.04, 0.03) * breathe, 0.1, col.glow],
        [mix(0.17, 0.11), mix(0.22, 0.25), col.glow],
        [mix(0.085, 0.065), mix(0.75, 0.85), col.main],
        [mix(0.028, 0.018), mix(0.9, name === 'white' ? 0.9 : 0.45), '#ffffff']
      ].forEach(function (pass) {
        c.lineWidth = Math.max(1, s * pass[0]);
        c.globalAlpha = pass[1];
        c.strokeStyle = pass[2];
        c.stroke();
      });
    });
    c.restore();

    drawSymbols(c, time, parts.lines);
    drawHeads(c, parts.heads);
  }

  // One path per colour and step of fading, to keep the number of strokes down.
  function drawAfterglow(c, time, glows) {
    var s = state.cell, STEPS = 15, batches = {};
    Object.keys(glows).forEach(function (id) {
      var g = glows[id];
      var key = g.color + ',' + Math.ceil(g.k * STEPS);
      (batches[key] = batches[key] || []).push(g);
    });
    c.lineCap = 'butt';
    Object.keys(batches).forEach(function (key) {
      var part = key.split(','), col = COLORS[part[0]] || COLORS.white, k = part[1] / STEPS;
      var narrow = eased('n:' + part[0], time);
      c.beginPath();
      batches[key].forEach(function (g) {
        c.moveTo(g.a[0], g.a[1]);
        c.lineTo(g.b[0], g.b[1]);
      });
      c.strokeStyle = col.glow;
      c.globalAlpha = AFTERGLOW.glow.alpha * k;
      c.lineWidth = s * (AFTERGLOW.glow.width - 0.06 * narrow);
      c.stroke();
      c.strokeStyle = col.main;
      c.globalAlpha = AFTERGLOW.main.alpha * k;
      c.lineWidth = s * (AFTERGLOW.main.width - 0.015 * narrow);
      c.stroke();
    });
  }

  // The colour's shape travels along each lit part: shows direction and colour.
  // Symbols keep their places on the board, however much of a beam is lit.
  function drawSymbols(c, time, lines) {
    var s = state.cell, edges = state.light.edges();
    var phase = (time / 1100) % 1;
    var drawn = {};
    lines.forEach(function (g) { drawn[g.key] = true; });
    lines.forEach(function (g) {
      var info = g.info, d = DIRS[info.dir];
      // Light both ways on one stretch: only the older one carries symbols.
      var back = state.light.reverse(info);
      if (drawn[back]) {
        var mine = edges[g.key].iv[edges[g.key].iv.length - 1][0], other = edges[back].iv[edges[back].iv.length - 1][0];
        if (other < mine || (other === mine && (info.dir === 'W' || info.dir === 'N'))) return;
      }
      var base = (info.hx * d[0] + info.hy * d[1]) / 2; // cells along the direction
      var narrow = eased('n:' + info.color, time);
      for (var k = Math.ceil(base + g.from / 2 - phase); k + phase < base + g.to / 2; k++) {
        var along = (k + phase - base) * s;
        var white = info.color === 'white';
        symbolPath(c, info.color, g.start[0] + d[0] * along, g.start[1] + d[1] * along,
          s * (white ? WHITE_SYMBOL.size : 0.075 - 0.015 * narrow));
        c.fillStyle = white ? WHITE_SYMBOL.fill : '#fff';
        c.fill();
        c.lineWidth = white ? Math.max(1, s * WHITE_SYMBOL.outline) : 1;
        c.strokeStyle = white ? '#fff' : (COLORS[info.color] || COLORS.white).glow;
        c.stroke();
      }
    });
  }

  function drawHeads(c, heads) {
    var s = state.cell, r = s * HEAD.glow;
    c.save();
    c.globalCompositeOperation = 'lighter';
    heads.forEach(function (h) {
      var col = COLORS[h.color] || COLORS.white;
      var g = c.createRadialGradient(h.x, h.y, 0, h.x, h.y, r);
      g.addColorStop(0, col.main);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = HEAD.alpha;
      c.fillStyle = g;
      c.fillRect(h.x - r, h.y - r, 2 * r, 2 * r);
      c.beginPath();
      c.arc(h.x, h.y, Math.max(1.5, s * HEAD.radius), 0, Math.PI * 2);
      c.fillStyle = '#fff';
      c.fill();
    });
    c.restore();
  }

  function drawCursor(c, time) {
    var s = state.cell, q = state.cursor;
    var x = state.pad + q.x * s + 2, y = state.pad + q.y * s + 2, w = s - 4, k = s * 0.24;
    c.beginPath();
    c.moveTo(x, y + k); c.lineTo(x, y); c.lineTo(x + k, y);
    c.moveTo(x + w - k, y); c.lineTo(x + w, y); c.lineTo(x + w, y + k);
    c.moveTo(x + w, y + w - k); c.lineTo(x + w, y + w); c.lineTo(x + w - k, y + w);
    c.moveTo(x + k, y + w); c.lineTo(x, y + w); c.lineTo(x, y + w - k);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = Math.max(4, s * 0.075);
    c.strokeStyle = '#05070f';
    c.stroke();
    c.lineWidth = Math.max(2, s * 0.04);
    c.strokeStyle = document.activeElement === canvas || !state.screen ? '#ffffff' : '#8f9bc0';
    c.stroke();
  }

  function drawWinEffect(c, time) {
    var age = (time - state.winAt) / 1000;
    if (age < 0 || age > 1.6) return;
    var s = state.cell;
    var fade = Math.max(0, 1 - age / 1.6);
    c.save();
    c.globalCompositeOperation = 'lighter';
    state.level.pieces.forEach(function (p) {
      if (p.type !== 'crystal') return;
      var col = COLORS[p.color] || COLORS.white;
      var q = center(p.x, p.y);
      c.strokeStyle = col.main;
      [0, 0.25].forEach(function (lag) {
        var t = age - lag;
        if (t <= 0) return;
        c.globalAlpha = Math.max(0, 0.8 - t * 0.65);
        c.lineWidth = s * 0.06;
        c.beginPath();
        c.arc(q[0], q[1], s * (0.35 + t * 1.3), 0, Math.PI * 2);
        c.stroke();
      });
      c.fillStyle = col.main;
      c.globalAlpha = fade;
      for (var i = 0; i < 12; i++) {
        var a = i * 2.39996;
        var dist = s * (0.3 + (0.7 + (i % 4) * 0.25) * (1 - Math.pow(1 - Math.min(1, age), 2)));
        symbolPath(c, p.color, q[0] + Math.cos(a) * dist, q[1] + Math.sin(a) * dist + age * age * s * 0.25, s * 0.05);
        c.fill();
      }
    });
    c.restore();
  }

  function draw(time) {
    if (!state.trace) return;
    var c = ctx, s = state.cell, lv = state.level;
    var W = s * lv.width + 2 * state.pad, H = s * lv.height + 2 * state.pad;
    var dpr = pixelRatio();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFloor(c, W, H);

    var links = state.wires;
    var lit = state.light.lit(time), open = state.light.openGates(time);
    var focus = state.hover || state.cursor;

    function each(types, fn) {
      lv.pieces.forEach(function (p, i) {
        if (types.indexOf(p.type) < 0) return;
        var q = center(p.x, p.y);
        c.save();
        c.translate(q[0], q[1]);
        fn(p, i);
        c.restore();
      });
    }

    function mirrorLook(p, i) {
      var start = state.spin[i], angle = 0;
      if (start !== undefined) {
        var k = Math.max(0, Math.min(1, (time - start) / SPIN_MS));
        angle = -(Math.PI / 2) * Math.pow(1 - k, 2);
      }
      return {
        orient: state.game.orients[i] || p.orient,
        locked: p.locked,
        angle: angle,
        hot: !!state.hover && state.hover.x === p.x && state.hover.y === p.y && !state.wonAt
      };
    }

    // Under the beams: things light passes over or through.
    each(['mirror'], function (p, i) { drawMirrorBase(c, s, mirrorLook(p, i)); });
    each(['splitter'], function (p) { drawSplitter(c, s, p); });
    each(['gate'], function (p, i) {
      drawGate(c, s, { open: open.indexOf(i) >= 0 });
    });

    drawBeams(c, time);

    // Over the beams: solid things, and labels that must stay readable.
    each(['mirror'], function (p, i) { drawMirrorBar(c, s, mirrorLook(p, i)); });
    each(['wall'], function () { drawWall(c, s); });
    each(['source'], function (p) { drawSource(c, s, p); });
    each(['filter'], function (p) { drawFilter(c, s, p); });
    each(['crystal'], function (p) {
      drawCrystal(c, s, p, { lit: lit.indexOf(p.id) >= 0, time: time });
    });
    drawLinks(c, links, time, focus, W, H);
    links.forEach(function (l) {
      [l.gate, l.crystal].forEach(function (p) {
        var q = center(p.x, p.y);
        linkBadge(c, l.n, q[0] + s * 0.33, q[1] - s * 0.33, s);
      });
      if (l.badge) linkBadge(c, l.n, l.badge[0], l.badge[1], s);
    });

    if (state.showCursor) drawCursor(c, time);
    if (state.wonAt) drawWinEffect(c, time);
  }

  /* ---------- legend ---------- */

  function buildLegend() {
    var list = $('legend');
    list.textContent = '';
    var ps = state.level.pieces;
    function has(fn) { return ps.filter(fn); }

    function item(text, paint) {
      var li = el('li');
      var cv = document.createElement('canvas');
      var dpr = window.devicePixelRatio || 1;
      cv.width = cv.height = Math.round(34 * dpr);
      var c = cv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 17 * dpr, 17 * dpr);
      paint(c, 34);
      li.append(cv, el('span', '', text));
      list.appendChild(li);
    }

    function colorsOf(type) {
      var seen = [];
      has(function (p) { return p.type === type; }).forEach(function (p) {
        if (seen.indexOf(p.color) < 0) seen.push(p.color);
      });
      return seen;
    }

    function drawMirror(c, s, o) { drawMirrorBase(c, s, o); drawMirrorBar(c, s, o); }
    if (has(isTurnable).length) item(wording('Mirror: click to turn'), function (c, s) { drawMirror(c, s, { orient: '/' }); });
    if (has(function (p) { return p.type === 'mirror' && p.locked; }).length) {
      item('Locked mirror: cannot turn', function (c, s) { drawMirror(c, s, { orient: '/', locked: true }); });
    }
    var crystals = colorsOf('crystal');
    if (crystals.length) {
      item(crystals.join() === 'white' ? 'Crystal: light it to win' : 'Crystal: needs light of its own colour', function (c, s) {
        drawCrystal(c, s, { color: crystals[crystals.length - 1] }, { lit: false });
      });
    }
    if (has(function (p) { return p.type === 'wall'; }).length) item('Wall: stops light', drawWall);
    var filters = colorsOf('filter');
    if (filters.length) item('Filter: only its colour comes out', function (c, s) { drawFilter(c, s, { color: filters[0] }); });
    if (has(function (p) { return p.type === 'splitter'; }).length) {
      item('Splitter: straight on and reflected', function (c, s) { drawSplitter(c, s, { orient: '/' }); });
    }
    if (has(function (p) { return p.type === 'gate'; }).length) {
      item('Gate: opens while the crystal with the same number is lit', function (c, s) { drawGate(c, s, { open: false }); });
    }
  }

  /* ---------- input ---------- */

  function cellFromEvent(e) {
    var r = canvas.getBoundingClientRect();
    var x = Math.floor((e.clientX - r.left - state.pad) / state.cell);
    var y = Math.floor((e.clientY - r.top - state.pad) / state.cell);
    if (x < 0 || y < 0 || x >= state.level.width || y >= state.level.height) return null;
    return { x: x, y: y };
  }

  // A finger is wider than a small cell: a tap that just misses a mirror still
  // turns it. Only for taps on cells where nothing can be turned.
  var TAP = 24; // reach in px from the middle of a mirror
  function nearestMirror(e, q) {
    var i = q ? pieceIndexAt(q.x, q.y) : -1;
    if (i >= 0 && isTurnable(state.level.pieces[i])) return q;
    var r = canvas.getBoundingClientRect(), best = q, bestDist = TAP;
    state.level.pieces.forEach(function (p) {
      if (!isTurnable(p)) return;
      var m = center(p.x, p.y);
      var d = Math.hypot(e.clientX - r.left - m[0], e.clientY - r.top - m[1]);
      if (d < bestDist) { bestDist = d; best = { x: p.x, y: p.y }; }
    });
    return best;
  }

  var finger = false; // the last press on the board was a finger, not a mouse
  canvas.addEventListener('pointerdown', function (e) {
    finger = e.pointerType === 'touch';
    if (finger) { state.hover = null; state.showCursor = false; }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch') return; // a finger does not hover
    state.showCursor = true;
    state.hover = cellFromEvent(e);
    var i = state.hover ? pieceIndexAt(state.hover.x, state.hover.y) : -1;
    canvas.style.cursor = i >= 0 && isTurnable(state.level.pieces[i]) && !state.wonAt ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointerleave', function () { state.hover = null; });
  canvas.addEventListener('click', function (e) {
    var q = cellFromEvent(e);
    if (finger) q = nearestMirror(e, q);
    if (!q) return;
    state.cursor = q;
    doTurn(q.x, q.y);
    draw(now());
  });

  [['btn-undo', doUndo], ['btn-restart', doRestart], ['btn-levels', showLevels], ['btn-next', doNext]].forEach(function (pair) {
    var b = $(pair[0]);
    // Keep keyboard focus on the board after a mouse click.
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    b.addEventListener('click', pair[1]);
  });

  var ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

  // Arrow keys inside a dialog move to the nearest button in that direction. In
  // the level list, moving along the chapters shows each one; coming back to them
  // from the levels lands on the chapter shown.
  function moveFocus(dir) {
    var buttons = Array.prototype.filter.call($('dialog').querySelectorAll('button'), function (b) { return !b.disabled; });
    var tabs = Array.prototype.slice.call($('dialog').querySelectorAll('.chapters button'));
    var active = document.activeElement;
    var from = buttons.indexOf(active);
    if (from < 0) { focusIn(buttons[0]); return; }
    var a = active.getBoundingClientRect(), best = null, bestScore = Infinity;
    var onTab = tabs.indexOf(active) >= 0;
    buttons.forEach(function (b, i) {
      if (i === from) return;
      var r = b.getBoundingClientRect();
      // Up and down from a level pass the chapter column at its side by.
      if (dir[1] && !onTab && tabs.indexOf(b) >= 0 && tabs[0].getBoundingClientRect().right <= document.querySelector('.levels').getBoundingClientRect().left) return;
      var dx = (r.left + r.right - a.left - a.right) / 2, dy = (r.top + r.bottom - a.top - a.bottom) / 2;
      var along = dx * dir[0] + dy * dir[1];
      var across = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
      if (along < 5) return;
      var score = along + across * (dir[1] ? 0.3 : 3);
      if (score < bestScore) { bestScore = score; best = b; }
    });
    // Chapters in two rows (narrow windows): run on into the other row.
    if (!best && onTab && dir[0] && tabs[1] && tabs[0].offsetTop === tabs[1].offsetTop) best = tabs[tabs.indexOf(active) + dir[0]];
    if (!best) {
      if (state.screen === 'levels') return;
      best = buttons[(from + (dir[0] + dir[1] > 0 ? 1 : buttons.length - 1)) % buttons.length];
    }
    var tab = tabs.indexOf(best);
    if (tab >= 0 && !onTab) best = tabs[state.view];
    best.focus(); // scrolls the dialog when the button is out of view
    if (tab >= 0 && onTab) { viewChapter(tab); announceChapter(); }
  }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var activate = key === 'Enter' || key === ' ';
    var onButton = e.target && e.target.tagName === 'BUTTON';

    if (activate && e.repeat) { e.preventDefault(); return; }

    if (ARROWS[key]) {
      e.preventDefault();
      if (state.screen) { moveFocus(ARROWS[key]); return; }
      var d = ARROWS[key];
      state.cursor = {
        x: Math.max(0, Math.min(state.level.width - 1, state.cursor.x + d[0])),
        y: Math.max(0, Math.min(state.level.height - 1, state.cursor.y + d[1]))
      };
      state.hover = null;
      state.showCursor = true;
      focusIn(canvas);
      describeCursor();
    } else if (activate) {
      if (onButton) return; // the browser clicks the focused button
      e.preventDefault();
      doTurn(state.cursor.x, state.cursor.y);
    } else if ((key === 'PageUp' || key === 'PageDown') && state.screen === 'levels') {
      e.preventDefault();
      stepChapter(key === 'PageDown' ? 1 : -1);
    } else if (key === 'u') doUndo();
    else if (key === 'r') doRestart();
    else if (key === 'n') { if (state.screen !== 'levels') doNext(); }
    else if (key === 'Escape') {
      e.preventDefault();
      if (state.screen === 'levels') closeLevels(); else showLevels();
    }
    draw(now());
  });

  function describeCursor() {
    var i = pieceIndexAt(state.cursor.x, state.cursor.y);
    var text = 'empty';
    if (i >= 0) {
      var p = state.level.pieces[i];
      text = (p.locked ? 'locked ' : '') + (p.color ? p.color + ' ' : '') + p.type;
      if (p.type === 'mirror') text += ' ' + (state.game.orients[i] === '/' ? 'slash' : 'backslash');
    }
    if (i >= 0) {
      state.wires.some(function (l) {
        if (p === l.gate) text += ' ' + l.n + (state.trace.openGates.indexOf(i) >= 0 ? ', open' : ', closed');
        else if (p === l.crystal) text += ' ' + l.n;
        else return false;
        return true;
      });
      if (p.type === 'crystal' && state.trace.lit.indexOf(p.id) >= 0) text += ', lit';
    }
    announce('Column ' + (state.cursor.x + 1) + ', row ' + (state.cursor.y + 1) + ': ' + text);
  }

  /* ---------- start ---------- */

  window.lumen = {
    loadLevel: loadLevel,
    // The middle of a cell on the page, for tools/playtest.js.
    cellCenter: function (x, y) {
      var r = canvas.getBoundingClientRect(), m = center(x, y);
      return [r.left + m[0], r.top + m[1]];
    },
    get game() { return state.game; },
    // Clock time at which the last crystal of a solved board lights up, else 0.
    get winTime() { return state.wonAt ? state.winAt : 0; },
    // Nothing on the board is on its way any more.
    get settled() {
      sync();
      var t = now();
      return t >= state.light.settledAt() &&
        Object.keys(state.spin).every(function (i) { return t >= state.spin[i] + SPIN_MS; }) &&
        !sliding(t);
    },
    // The clock of everything on screen, to take it picture by picture.
    clock: {
      now: now,
      freeze: function () { if (frozen === null) frozen = now(); return frozen; },
      set: function (ms) { frozen = ms; refresh(); },
      resume: function () {
        if (frozen === null) return;
        clockShift = frozen - performance.now();
        frozen = null;
      }
    }
  };

  var queued = false;
  function queueLayout() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; layout(); });
  }
  // Resizing clears the canvas, so layout() redraws at once: no blank frame.
  if (window.ResizeObserver) new ResizeObserver(queueLayout).observe($('stage'));
  window.addEventListener('resize', queueLayout);
  (function watchDpr() {
    if (!window.matchMedia) return;
    var mq = window.matchMedia('(resolution: ' + window.devicePixelRatio + 'dppx)');
    if (mq.addEventListener) mq.addEventListener('change', function () { layout(); buildLegend(); watchDpr(); }, { once: true });
  })();

  function refresh() {
    sync();
    var t = now();
    updateCrystals(t);
    if (state.resultDue && t >= state.winAt + WIN_DELAY) showResult();
    draw(t);
  }

  function frame() {
    refresh();
    requestAnimationFrame(frame);
  }

  loadLevel(Progress.startLevel(progress, PACK));
  focusIn(canvas);
  requestAnimationFrame(frame);
})();
