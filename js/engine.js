// Lumen engine: game state, beam tracing, win check. Works in the browser and Node.
(function (root) {
  'use strict';

  var DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  var REFLECT = {
    '/': { E: 'N', N: 'E', W: 'S', S: 'W' },
    '\\': { E: 'S', S: 'E', W: 'N', N: 'W' }
  };

  function createGame(level) {
    var orients = level.pieces.map(function (p) { return p.orient || null; });
    return { level: level, orients: orients, history: [], moves: 0 };
  }

  function flip(orient) { return orient === '/' ? '\\' : '/'; }

  // Turn the mirror at (x, y). Splitters and locked mirrors never turn.
  function turn(game, x, y) {
    var pieces = game.level.pieces;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (p.x === x && p.y === y && p.type === 'mirror' && !p.locked) {
        game.orients[i] = flip(game.orients[i]);
        game.history.push(i);
        game.moves++;
        return true;
      }
    }
    return false;
  }

  function undo(game) {
    if (!game.history.length) return false;
    var i = game.history.pop();
    game.orients[i] = flip(game.orients[i]);
    game.moves--;
    return true;
  }

  function restart(game) {
    game.orients = game.level.pieces.map(function (p) { return p.orient || null; });
    game.history = [];
    game.moves = 0;
  }

  // One pass over all beams with a fixed set of open gates.
  function cast(game, at, open) {
    var level = game.level;
    var segments = [], segSeen = {}, visited = {}, lit = {}, queue = [];

    level.pieces.forEach(function (p) {
      if (p.type === 'source') queue.push({ x: p.x, y: p.y, dir: p.dir, color: p.color || 'white' });
    });

    function addSegment(x1, y1, x2, y2, color) {
      var a = x1 + ',' + y1, b = x2 + ',' + y2;
      var key = (a < b ? a + ';' + b : b + ';' + a) + ';' + color;
      if (segSeen[key]) return;
      segSeen[key] = true;
      segments.push({ x1: x1, y1: y1, x2: x2, y2: y2, color: color });
    }

    // Each entry is a beam leaving cell (x, y). The visited set ends loops.
    while (queue.length) {
      var beam = queue.pop();
      var state = beam.x + ',' + beam.y + ',' + beam.dir + ',' + beam.color;
      if (visited[state]) continue;
      visited[state] = true;

      var d = DIRS[beam.dir];
      var nx = beam.x + d[0], ny = beam.y + d[1];
      var inside = nx >= 0 && ny >= 0 && nx < level.width && ny < level.height;
      var i = inside ? at[nx + ',' + ny] : undefined;
      var p = i === undefined ? null : level.pieces[i];

      if (!inside || (p && (p.type === 'wall' || p.type === 'source' || (p.type === 'gate' && !open[i])))) {
        addSegment(beam.x, beam.y, beam.x + d[0] / 2, beam.y + d[1] / 2, beam.color);
        continue;
      }
      addSegment(beam.x, beam.y, nx, ny, beam.color);

      var dirs = [beam.dir];
      var color = beam.color;
      if (p) {
        if (p.type === 'mirror') {
          dirs = [REFLECT[game.orients[i]][beam.dir]];
        } else if (p.type === 'splitter') {
          dirs.push(REFLECT[game.orients[i]][beam.dir]);
        } else if (p.type === 'filter') {
          if (color !== 'white' && color !== p.color) continue;
          color = p.color;
        } else if (p.type === 'crystal') {
          if (color === (p.color || 'white')) lit[p.id] = true;
        }
      }
      for (var k = 0; k < dirs.length; k++) queue.push({ x: nx, y: ny, dir: dirs[k], color: color });
    }
    return { segments: segments, lit: lit };
  }

  // Gates start closed and only ever open during the loop, so a gate can never
  // hold itself open, and the loop ends after at most one round per gate.
  function trace(game) {
    var level = game.level;
    var at = {}, gates = [], crystals = [], open = {};
    level.pieces.forEach(function (p, i) {
      at[p.x + ',' + p.y] = i;
      if (p.type === 'gate') gates.push(i);
      if (p.type === 'crystal') crystals.push(p.id);
    });

    var result, changed;
    do {
      result = cast(game, at, open);
      changed = false;
      gates.forEach(function (i) {
        if (!open[i] && result.lit[level.pieces[i].crystal]) {
          open[i] = true;
          changed = true;
        }
      });
    } while (changed);

    var lit = crystals.filter(function (id) { return result.lit[id]; });
    return {
      segments: result.segments,
      lit: lit,
      openGates: gates.filter(function (i) { return open[i]; }),
      won: crystals.length > 0 && lit.length === crystals.length
    };
  }

  var api = { createGame: createGame, turn: turn, undo: undo, restart: restart, trace: trace,
    DIRS: DIRS, REFLECT: REFLECT }; // the last two for js/light.js
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LumenEngine = api;
})(typeof window !== 'undefined' ? window : this);
