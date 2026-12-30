// Every level's answer: node tools/solve.js [chapter]
// The table uses the fast solver of tools/check.js. solve() here is the simple
// exhaustive one: it tries every orientation of every turnable mirror. Too slow
// for big boards; it is an independent check on chapter 1.
'use strict';
const path = require('path');
const Engine = require(path.join(__dirname, '..', 'js', 'engine.js'));

const MAX_MIRRORS = 20;

// par: fewest turns that win. solution: one set of cells to turn once each.
// solutionCount: how many distinct mirror settings win.
// pathCount: how many of those differ in a mirror the beam actually touches
// (a mirror no beam reaches can sit either way without making a new answer).
// minimalCount: how many of those need exactly par turns.
function solve(level) {
  const game = Engine.createGame(level);
  const start = game.orients.slice();
  const turnable = [];
  level.pieces.forEach((p, i) => {
    if (p.type === 'mirror' && !p.locked) turnable.push(i);
  });
  if (turnable.length > MAX_MIRRORS) throw new Error('too many mirrors to search: ' + turnable.length);

  let par = null, solution = null, solutionCount = 0, minimalCount = 0;
  const paths = new Set();
  for (let mask = 0; mask < (1 << turnable.length); mask++) {
    let turns = 0;
    turnable.forEach((i, bit) => {
      const on = (mask >> bit) & 1;
      turns += on;
      game.orients[i] = on ? (start[i] === '/' ? '\\' : '/') : start[i];
    });
    const result = Engine.trace(game);
    if (!result.won) continue;
    const reached = new Set(result.segments.map((s) => s.x2 + ',' + s.y2));
    paths.add(turnable
      .filter((i) => reached.has(level.pieces[i].x + ',' + level.pieces[i].y))
      .map((i) => i + game.orients[i]).join(' '));
    solutionCount++;
    if (par === null || turns < par) {
      par = turns;
      minimalCount = 1;
      solution = turnable.filter((_, bit) => (mask >> bit) & 1)
        .map((i) => ({ x: level.pieces[i].x, y: level.pieces[i].y }));
    } else if (turns === par) {
      minimalCount++;
    }
  }
  return { solvable: solutionCount > 0, par, solution, solutionCount, minimalCount, pathCount: paths.size };
}

function main() {
  const fast = require(path.join(__dirname, 'check.js')).solve;
  const pack = require(path.join(__dirname, '..', 'js', 'pack.js'));
  const only = process.argv[2];
  let failed = false, shown = 0;
  for (const b of pack.broken) { failed = true; console.log(b.file + ' cannot be read: ' + b.message); }
  console.log('level  name                    mirrors  par  listed  answers  turn these');
  for (const ch of pack.chapters) {
    if (only && ch.number !== Number(only)) continue;
    pack.levels.slice(ch.start, ch.start + ch.count).forEach((level, k) => {
      const r = fast(level);
      const mirrors = level.pieces.filter((p) => p.type === 'mirror' && !p.locked).length;
      const ok = r.par !== null && !r.capped && r.par === level.par;
      if (!ok) failed = true;
      shown++;
      console.log((ch.number + '.' + (k + 1)).padEnd(7) + level.name.padEnd(24) + String(mirrors).padStart(7) +
        String(r.par === null ? '-' : r.par).padStart(5) + String(level.par).padStart(8) + String(r.paths).padStart(9) + '  ' +
        (r.solution ? r.solution.map((c) => '(' + c.x + ',' + c.y + ')').join(' ') : 'UNSOLVABLE') +
        (ok ? '' : r.capped ? '  <-- FAIL: too many states to search' : '  <-- FAIL'));
    });
  }
  process.exitCode = failed || !shown ? 1 : 0;
}

module.exports = { solve };
if (require.main === module) main();
