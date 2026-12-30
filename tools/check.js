// Level checker: a fast solver plus quality measures, for one chapter or all.
//   node tools/check.js            every chapter, one line per level
//   node tools/check.js 5          chapter 5 only
//   node tools/check.js 5 3        chapter 5 level 3 in detail, with a drawing
//   node tools/check.js path.js 3  the same for any file exporting a chapter or a list of levels
// Exits non-zero if any level has an ERROR.
'use strict';
const path = require('path');
const fs = require('fs');
const Engine = require(path.join(__dirname, '..', 'js', 'engine.js'));

const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const REFLECT = { '/': { E: 'N', N: 'E', W: 'S', S: 'W' }, '\\': { E: 'S', S: 'E', W: 'N', N: 'W' } };
const COLORS = ['white', 'red', 'green', 'blue'];
const flip = (o) => (o === '/' ? '\\' : '/');
const turnable = (p) => p.type === 'mirror' && !p.locked;
const MAX_LEAVES = 400000;

// Beam trace in which an undecided mirror (orients[i] === null) stops the beam.
// Lit crystals and open gates only ever grow as mirrors are decided, so the
// search below may branch on just the mirrors a beam is waiting at.
// Given a Map as `routes`, it also notes for each lit crystal the light's way
// there: {source, piece, prev}, a chain of the mirrors and gates passed.
function trace(level, at, orients, routes) {
  const ps = level.pieces, open = new Set();
  for (;;) {
    const lit = new Set(), waiting = new Set(), seen = new Set(), touched = new Map();
    const queue = [];
    ps.forEach((p, i) => { if (p.type === 'source') queue.push([p.x, p.y, p.dir, p.color || 'white', routes && { source: i }]); });
    while (queue.length) {
      // Routes need the shortest way first; the plain search does not care.
      let [x, y, dir, color, way] = routes ? queue.shift() : queue.pop();
      const key = x + ',' + y + dir + color;
      if (seen.has(key)) continue;
      seen.add(key);
      const nx = x + DIRS[dir][0], ny = y + DIRS[dir][1];
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
      const i = at.get(nx + ny * level.width);
      if (i === undefined) { queue.push([nx, ny, dir, color, way]); continue; }
      const p = ps[i];
      if (p.type === 'wall' || p.type === 'source' || (p.type === 'gate' && !open.has(i))) continue;
      if (p.type === 'mirror') {
        const o = orients[i];
        if (!touched.has(i)) touched.set(i, new Set());
        touched.get(i).add(dir);
        if (o === null) { waiting.add(i); continue; }
        queue.push([nx, ny, REFLECT[o][dir], color, way && { source: way.source, piece: i, prev: way }]);
      } else if (p.type === 'splitter') {
        queue.push([nx, ny, dir, color, way], [nx, ny, REFLECT[p.orient][dir], color, way]);
      } else if (p.type === 'filter') {
        if (color === 'white' || color === p.color) queue.push([nx, ny, dir, p.color, way]);
      } else {
        if (p.type === 'crystal' && color === (p.color || 'white')) {
          lit.add(p.id);
          // Kept from the earliest round, so a gate's crystal never rests on that gate.
          if (routes && !routes.has(p.id)) routes.set(p.id, way);
        } else if (p.type === 'gate' && way) way = { source: way.source, piece: i, prev: way };
        queue.push([nx, ny, dir, color, way]);
      }
    }
    let grew = false;
    ps.forEach((p, i) => { if (p.type === 'gate' && !open.has(i) && lit.has(p.crystal)) { open.add(i); grew = true; } });
    if (!grew) return { lit, waiting, touched, open };
  }
}

// par: fewest turns. minimal: how many different answers use exactly par turns.
// paths: how many different answers there are, counting only mirrors a beam touches.
// states: how many different light pictures the board can show at all.
// always: the crystals lit in every one of them.
// Given `goal` (crystal ids), only par is worked out: the fewest turns that light those.
function solve(level, goal) {
  const ps = level.pieces, at = new Map();
  ps.forEach((p, i) => at.set(p.x + p.y * level.width, i));
  const orients = ps.map((p) => (turnable(p) ? null : p.orient || null));
  const crystals = ps.filter((p) => p.type === 'crystal').length;
  const out = { par: null, solution: null, minimal: 0, paths: 0, states: 0, capped: false, reached: new Set(), used: new Set(), always: null };
  (function go(turns, turned) {
    if (out.states >= MAX_LEAVES) { out.capped = true; return; }
    if (goal && out.par !== null && turns >= out.par) return;
    const r = trace(level, at, orients);
    // Lit crystals stay lit however the undecided mirrors are set.
    if (goal && goal.every((id) => r.lit.has(id))) { out.par = turns; return; }
    if (r.waiting.size) {
      const i = r.waiting.values().next().value;
      out.reached.add(i);
      for (const o of [ps[i].orient, flip(ps[i].orient)]) {
        orients[i] = o;
        const t = o === ps[i].orient ? 0 : 1;
        if (t) turned.push(i);
        go(turns + t, turned);
        if (t) turned.pop();
      }
      orients[i] = null;
      return;
    }
    out.states++;
    if (goal) return;
    out.always = new Set([...r.lit].filter((id) => !out.always || out.always.has(id)));
    if (!crystals || r.lit.size < crystals) return;
    out.paths++;
    r.touched.forEach((_, i) => out.used.add(i));
    if (out.par === null || turns < out.par) {
      out.par = turns; out.minimal = 1;
      out.solution = turned.map((i) => ({ x: ps[i].x, y: ps[i].y }));
      out.touched = r.touched;
    } else if (turns === out.par) out.minimal++;
  })(0, []);
  return out;
}

// Naive player: turns a mirror the beam touches, each at most once.
function follow(level, pick) {
  const g = Engine.createGame(level), done = new Set();
  for (;;) {
    const r = Engine.trace(g);
    if (r.won) return true;
    const hit = [];
    for (const s of r.segments) {
      const i = level.pieces.findIndex((p) => turnable(p) && p.x === s.x2 && p.y === s.y2);
      if (i >= 0 && !done.has(i) && !hit.includes(i)) hit.push(i);
    }
    if (!hit.length) return false;
    const i = pick(hit);
    done.add(i);
    Engine.turn(g, level.pieces[i].x, level.pieces[i].y);
  }
}
function followRandom(level, runs) {
  let seed = 1, wins = 0;
  const pick = (c) => { seed = (seed * 48271) % 2147483647; return c[seed % c.length]; };
  for (let k = 0; k < runs; k++) if (follow(level, pick)) wins++;
  return Math.round(100 * wins / runs);
}

// Lazy players, as a person would do it, one beam at a time. Both look only at
// the beam in hand and turn the last mirror on it, never the same one twice in a row.
//   chase: goes on until that beam lights something new, then takes the next beam.
//   grab:  first takes any single turn that lights one more crystal; otherwise
//          turns the last mirror that does not put out a lit crystal.
// Returns the fewest moves either needs over all beam orders, or null if both fail.
function lazy(level, limit) {
  const ps = level.pieces, at = new Map();
  ps.forEach((p, i) => at.set(p.x + p.y * level.width, i));
  const sources = ps.map((p, i) => i).filter((i) => ps[i].type === 'source');
  const crystals = ps.filter((p) => p.type === 'crystal').length;
  const orders = [];
  (function go(rest, order) {
    if (!rest.length) orders.push(order);
    rest.forEach((s, k) => go(rest.filter((_, j) => j !== k), order.concat(s)));
  })(sources.slice(0, 4), []);
  // Turnable mirrors on one source's beam, in the order the light meets them.
  function along(source, orients, open) {
    const p0 = ps[source], queue = [[p0.x, p0.y, p0.dir, p0.color || 'white']], seen = new Set(), hit = [];
    while (queue.length) {
      const [x, y, dir, color] = queue.shift(), key = x + ',' + y + dir + color;
      if (seen.has(key)) continue;
      seen.add(key);
      const nx = x + DIRS[dir][0], ny = y + DIRS[dir][1];
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
      const i = at.get(nx + ny * level.width), p = i === undefined ? null : ps[i];
      if (!p || p.type === 'crystal' || (p.type === 'gate' && open.has(i))) { queue.push([nx, ny, dir, color]); continue; }
      if (p.type === 'mirror') {
        if (!p.locked) { const k = hit.indexOf(i); if (k >= 0) hit.splice(k, 1); hit.push(i); }
        queue.push([nx, ny, REFLECT[orients[i]][dir], color]);
      } else if (p.type === 'splitter') queue.push([nx, ny, dir, color], [nx, ny, REFLECT[p.orient][dir], color]);
      else if (p.type === 'filter' && (color === 'white' || color === p.color)) queue.push([nx, ny, dir, p.color]);
    }
    return hit;
  }
  let best = null;
  for (const grab of [false, true]) for (const order of orders) {
    const orients = ps.map((p) => p.orient || null);
    let moves = 0, turn = 0, stuck = 0, state = trace(level, at, orients);
    let tried = new Set();
    const lit = (i) => { orients[i] = flip(orients[i]); const n = trace(level, at, orients); orients[i] = flip(orients[i]); return n.lit; };
    while (state.lit.size < crystals && moves < limit && stuck < order.length) {
      const c = along(order[turn % order.length], orients, state.open).filter((i) => !tried.has(i));
      let pick;
      if (grab) {
        pick = c.find((i) => lit(i).size > state.lit.size);
        if (pick === undefined) pick = c.slice().reverse().find((i) => { const n = lit(i); return [...state.lit].every((id) => n.has(id)); });
      } else pick = c[c.length - 1];
      if (pick === undefined) { turn++; stuck++; tried = new Set(); continue; }
      orients[pick] = flip(orients[pick]);
      tried.add(pick); moves++; stuck = 0;
      const next = trace(level, at, orients);
      if (next.lit.size > state.lit.size) { turn++; tried = new Set(); }
      state = next;
    }
    if (state.lit.size === crystals && (best === null || moves < best)) best = moves;
  }
  return best;
}

// How the sources depend on each other in the answer. For each source:
//   crystals  those its light reaches first
//   needed    turnable mirrors on the light's way to them (what it does later does not count)
//   shared    needed mirrors that another source needs too
//   turns     how many needed mirrors the answer turns
//   alone     the fewest turns that light its crystals, ignoring all others
//   idle      it lights nothing
//   apart     it has nothing to do with the other sources that light something
function dependence(level, solution) {
  const ps = level.pieces, at = new Map();
  ps.forEach((p, i) => at.set(p.x + p.y * level.width, i));
  const turned = new Set(solution.map((c) => at.get(c.x + c.y * level.width)));
  const routes = new Map();
  trace(level, at, ps.map((p, i) => (turned.has(i) ? flip(p.orient) : p.orient || null)), routes);
  const sources = ps.map((p, i) => i).filter((i) => ps[i].type === 'source')
    .map((i) => ({ i, crystals: [], needed: new Set(), linked: false }));
  const of = new Map(sources.map((s) => [s.i, s]));
  routes.forEach((way, id) => {
    const s = of.get(way.source);
    s.crystals.push(id);
    for (let w = way; w.prev; w = w.prev) {
      const p = ps[w.piece];
      if (turnable(p)) s.needed.add(w.piece);
      if (p.type !== 'gate') continue;
      const opener = of.get(routes.get(p.crystal).source);
      if (opener !== s) s.linked = opener.linked = true;
    }
  });
  const users = new Map();
  for (const s of sources) s.needed.forEach((i) => users.set(i, (users.get(i) || 0) + 1));
  const working = sources.filter((s) => s.crystals.length).length;
  for (const s of sources) {
    s.shared = [...s.needed].filter((i) => users.get(i) > 1);
    s.turns = [...s.needed].filter((i) => turned.has(i)).length;
    s.idle = !s.crystals.length;
    s.alone = s.idle ? null : solve(level, s.crystals).par;
    s.apart = !s.idle && working > 1 && !s.shared.length && !s.linked && s.alone === s.turns;
  }
  return { sources, shared: [...users.values()].filter((n) => n > 1).length };
}

function shapeErrors(level) {
  const e = [], cells = new Set(), ids = new Set();
  if (!level.name) e.push('no name');
  if (typeof level.hint !== 'string') e.push('hint must be a string');
  else if (level.hint.length > 110) e.push('hint longer than 110 characters');
  if (!(level.width >= 4 && level.width <= 12 && level.height >= 4 && level.height <= 9)) e.push('board must be 4-12 wide and 4-9 high');
  for (const p of level.pieces) {
    const where = p.type + ' (' + p.x + ',' + p.y + ')';
    if (!Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.y < 0 || p.x >= level.width || p.y >= level.height) e.push(where + ' is off the board');
    const c = p.x + ',' + p.y;
    if (cells.has(c)) e.push(where + ' overlaps another piece');
    cells.add(c);
    if (!['source', 'mirror', 'splitter', 'wall', 'crystal', 'filter', 'gate'].includes(p.type)) e.push(where + ': unknown type');
    if (p.type === 'source' && !DIRS[p.dir]) e.push(where + ': bad dir');
    if (['source', 'crystal', 'filter'].includes(p.type) && !COLORS.includes(p.color)) e.push(where + ': bad color');
    if (p.type === 'filter' && p.color === 'white') e.push(where + ': white filter');
    if (['mirror', 'splitter'].includes(p.type) && !REFLECT[p.orient]) e.push(where + ': bad orient');
    if (p.type === 'mirror' && typeof p.locked !== 'boolean') e.push(where + ': locked must be true or false');
    if (p.type === 'crystal') { if (!p.id || ids.has(p.id)) e.push(where + ': missing or repeated id'); ids.add(p.id); }
  }
  for (const p of level.pieces) if (p.type === 'gate' && !ids.has(p.crystal)) e.push('gate (' + p.x + ',' + p.y + ') has no crystal ' + p.crystal);
  return e;
}

const at2 = (p) => '(' + p.x + ',' + p.y + ')';
const sourceName = (p) => (p.color || 'white') + ' source ' + at2(p);

function analyse(level) {
  const errors = shapeErrors(level), warnings = [];
  if (errors.length) return { errors, warnings };
  const r = solve(level), ps = level.pieces;
  if (r.par === null) { errors.push('UNSOLVABLE' + (r.capped ? ' within the search limit' : '')); return { errors, warnings, r }; }
  if (r.capped) errors.push('too many states to check fully (over ' + MAX_LEAVES + ')');
  if (r.par === 0) errors.push('starts won');
  if (level.par !== r.par) errors.push('par is ' + level.par + ', solver says ' + r.par);
  if (r.minimal !== 1) errors.push(r.minimal + ' different answers at par (want 1)');
  if (r.paths > 1) (r.paths > 4 ? errors : warnings).push(r.paths + ' different answers in all (want 1, at most 4)');

  const dep = dependence(level, r.solution);
  for (const s of dep.sources) {
    if (s.idle) errors.push(sourceName(ps[s.i]) + ' is idle: it lights nothing the answer needs');
    if (s.apart) errors.push(sourceName(ps[s.i]) + ' is apart: it has nothing to do with the other sources');
  }
  // Nothing but, at most, one mirror they happen to agree on ties the colours.
  const working = dep.sources.filter((s) => !s.idle);
  if (working.length > 1 && dep.shared <= 1 && working.every((s) => !s.linked && s.alone === s.turns)) warnings.push('colours do not get in each other\'s way');
  // A search cut short has not seen every picture.
  if (!r.capped) for (const p of ps) if (p.type === 'crystal' && r.always.has(p.id)) errors.push('crystal ' + p.id + ' ' + at2(p) + ' is free: lit however the mirrors are turned');

  const vary = (fn) => { const v = solve(Object.assign({}, level, { pieces: fn(ps) })); return v.par === null || v.par !== r.par || v.paths !== r.paths; };
  const idle = [];
  ps.forEach((p, i) => {
    if (p.type === 'crystal' || p.type === 'source' || turnable(p)) return;
    const matters = p.type === 'mirror'
      ? vary((a) => a.map((q, j) => (j === i ? Object.assign({}, q, { locked: false }) : q)))
      : vary((a) => a.filter((_, j) => j !== i));
    if (!matters) idle.push(p.type + ' ' + at2(p));
  });
  const mirrors = ps.map((p, i) => i).filter((i) => turnable(ps[i]));
  const never = mirrors.filter((i) => !r.reached.has(i)).map((i) => at2(ps[i]));
  const decoys = mirrors.filter((i) => r.reached.has(i) && !r.used.has(i)).map((i) => at2(ps[i]));
  const turnedKeys = new Set(r.solution.map(at2));
  const keep = mirrors.filter((i) => r.touched.has(i) && !turnedKeys.has(at2(ps[i])));
  const twoSided = [...r.touched].filter(([i, dirs]) => {
    // Sides of a mirror: '/' has E,S beams on its upper left... group by the face hit.
    const o = turnedKeys.has(at2(ps[i])) ? flip(ps[i].orient) : ps[i].orient;
    const face = (d) => (o === '/' ? (d === 'E' || d === 'S' ? 0 : 1) : (d === 'E' || d === 'N' ? 0 : 1));
    return new Set([...dirs].map(face)).size > 1;
  }).length;
  if (never.length) errors.push('mirrors no beam can ever reach: ' + never.join(' '));
  if (idle.length) warnings.push('changes nothing if removed or unlocked: ' + idle.join(', '));
  if (decoys.length > mirrors.length / 3) warnings.push('many decoy mirrors: ' + decoys.join(' '));
  const lazyMoves = lazy(level, 2 * r.par + 6);
  if (lazyMoves !== null && lazyMoves <= r.par) warnings.push('a lazy player (turning the last mirror on each beam) solves it at par');
  const g = Engine.createGame(level), start = Engine.trace(g);
  r.solution.forEach((c) => Engine.turn(g, c.x, c.y));
  if (!Engine.trace(g).won) errors.push('engine disagrees with this solver');
  return {
    errors, warnings, r, sources: dep.sources, shared: dep.shared, apart: dep.sources.filter((s) => s.apart).length, mirrors: mirrors.length, keep: keep.length, decoys: decoys.length, twoSided,
    litAtStart: start.lit.length, crystals: ps.filter((p) => p.type === 'crystal').length,
    first: follow(level, (c) => c[0]), last: follow(level, (c) => c[c.length - 1]), random: followRandom(level, 200), lazy: lazyMoves
  };
}

/* ---------- look-alikes: the same board turned, mirrored or shifted ---------- */

function variants(level) {
  const base = level.pieces.filter((p) => p.type !== 'wall').map((p) => [p.x, p.y, p.type]);
  const out = [];
  for (let k = 0; k < 8; k++) {
    let a = base.map(([x, y, t]) => { if (k & 1) x = -x; if (k & 2) y = -y; return k & 4 ? [y, x, t] : [x, y, t]; });
    const mx = Math.min(...a.map((c) => c[0])), my = Math.min(...a.map((c) => c[1]));
    out.push(new Set(a.map(([x, y, t]) => (x - mx) + ',' + (y - my) + t)));
  }
  return out;
}
function similarity(a, b) {
  const one = variants(a)[0];
  let best = 0;
  for (const v of variants(b)) {
    let same = 0;
    one.forEach((c) => { if (v.has(c)) same++; });
    best = Math.max(best, same / (one.size + v.size - same));
  }
  return best;
}

/* ---------- drawing ---------- */

// Two characters a cell. Sources > < ^ v; mirrors / \ ; locked [/ [\ ; splitters %/ %\ ;
// wall ## ; crystal letter + colour (aR) ; filter =R ; gate G + crystal letter.
function draw(level, orients) {
  const grid = Array.from({ length: level.height }, () => Array(level.width).fill(' .'));
  const L = (c) => (c || 'white')[0].toUpperCase();
  level.pieces.forEach((p, i) => {
    const o = orients ? orients[i] : p.orient;
    grid[p.y][p.x] = p.type === 'source' ? { N: '^', S: 'v', E: '>', W: '<' }[p.dir] + L(p.color)
      : p.type === 'mirror' ? (p.locked ? '[' : ' ') + o : p.type === 'splitter' ? '%' + p.orient
      : p.type === 'wall' ? '##' : p.type === 'crystal' ? p.id[0] + L(p.color)
      : p.type === 'filter' ? '=' + L(p.color) : 'G' + p.crystal[0];
  });
  return ['     ' + grid[0].map((_, x) => String(x).padStart(2)).join('  ')]
    .concat(grid.map((row, y) => String(y).padStart(3) + '  ' + row.join('  '))).join('\n');
}

/* ---------- command line ---------- */

function loadLevels(arg) {
  const m = arg && !/^\d+$/.test(arg) ? require(path.resolve(arg))
    : Number(arg) === 1 ? require('../js/levels.js') : require('../js/chapters/' + String(arg).padStart(2, '0') + '.js');
  return Array.isArray(m) ? m : m.levels;
}

function main() {
  const [arg, only] = process.argv.slice(2);
  const dir = path.join(__dirname, '..', 'js', 'chapters');
  const all = [1].concat(fs.readdirSync(dir).filter((f) => /^\d+\.js$/.test(f)).map((f) => parseInt(f, 10)))
    .map((n) => { try { return { n, levels: loadLevels(String(n)) }; } catch (e) { return { n, levels: [], broken: e.message }; } });
  const chosen = arg ? [{ n: arg, levels: loadLevels(arg) }] : all;
  if (only && !chosen[0].levels[Number(only) - 1]) {
    console.error('no level ' + only + ' in ' + arg + ': it has ' + chosen[0].levels.length + ' levels');
    process.exitCode = 1;
    return;
  }
  let failed = false;
  console.log('level                       size  mirrors keep decoy 2side shared apart  par answers  states  follow(first last rnd%)  lazy moves');
  for (const c of chosen) {
    if (c.broken) { failed = true; console.log(c.n + ': cannot load: ' + c.broken); continue; }
    c.levels.forEach((lv, k) => {
      if (only && Number(only) !== k + 1) return;
      const a = analyse(lv);
      const label = (c.n + '.' + (k + 1)).padEnd(5) + ' ' + String(lv.name).padEnd(20).slice(0, 20);
      if (a.mirrors !== undefined) {
        console.log(label + (lv.width + 'x' + lv.height).padStart(6) + String(a.mirrors).padStart(9) + String(a.keep).padStart(5) + String(a.decoys).padStart(6) +
          String(a.twoSided).padStart(6) + String(a.shared).padStart(7) + String(a.apart).padStart(6) + String(a.r.par).padStart(5) + String(a.r.paths).padStart(8) + String(a.r.states).padStart(8) +
          '   ' + (a.first ? 'solves' : '-').padStart(6) + (a.last ? 'solves' : '-').padStart(8) + String(a.random).padStart(5) + String(a.lazy === null ? '-' : a.lazy).padStart(12));
      } else console.log(label);
      for (const o of all) o.levels.forEach((other, j) => {
        if (other.name === lv.name && !(String(o.n) === String(c.n) && j === k)) {
          if (/^\d+$/.test(c.n)) a.errors.push('same name as ' + o.n + '.' + (j + 1));
        } else if (other !== lv && other.pieces && lv.pieces.length && other.pieces.length && similarity(lv, other) >= 0.6) {
          a.warnings.push('looks like ' + o.n + '.' + (j + 1) + ' ' + other.name);
        }
      });
      a.errors.forEach((e) => console.log('      ERROR ' + e));
      a.warnings.forEach((w) => console.log('      warn  ' + w));
      if (a.errors.length) failed = true;
      if (only) {
        if (a.sources) console.log('\n' + a.sources.map((s) => {
          const list = (m) => [...m].map((i) => at2(lv.pieces[i])).join(' ') || 'none';
          return sourceName(lv.pieces[s.i]) + ': lights ' + (s.crystals.join(' ') || 'nothing') + '; needs ' + list(s.needed) +
            '; shared ' + list(s.shared) + '; turns ' + s.turns + '; par alone ' + (s.alone === null ? '-' : s.alone) +
            (s.idle ? '' : '; cheapest answer alone ' + (s.alone < s.turns ? 'clashes' : 'does not clash') + ' with the others');
        }).join('\n'));
        console.log('\n' + draw(lv));
        if (a.r && a.r.solution) {
          const g = Engine.createGame(lv);
          a.r.solution.forEach((s) => Engine.turn(g, s.x, s.y));
          console.log('\nturn: ' + a.r.solution.map(at2).join(' ') + '\n\n' + draw(lv, g.orients));
        }
      }
    });
  }
  process.exitCode = failed ? 1 : 0;
}

module.exports = { solve, analyse, dependence, lazy, follow, followRandom, similarity, draw, shapeErrors };
if (require.main === module) main();
