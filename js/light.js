// Lumen light: where the light is while it travels. No DOM; works in the browser and Node.
//
// The engine says where light ends up. This file says when it gets there and
// when the old light is gone. Every time on this page is in ms on the caller's
// clock.
//
// It also says where on the board that light is drawn: beams(t) and
// symbols(t), in cells, with (0, 0) the board's top left corner.
//
// Beams of different colours lie side by side. Each colour's lane is settled
// when the level loads, from every way the mirrors can be set, so that no beam
// ever moves sideways.
//
// The paths are cut into directed half cells ("edges"): from a cell centre to
// the border, or from the border to the next centre. Each edge holds intervals
// [on, off): when light starts and stops entering its start point. Light takes
// `step` ms to cross an edge, so at time t the edge is lit from
// (t - off) / step to (t - on) / step of its length (tail to front).
//
// On a change of the board at time T:
// - an edge is "anchored" if a chain from a source to it is intact before and
//   after (past a gate, the crystal holding it open must be anchored too).
//   Anchored edges are left alone, a front on its way included;
// - other old light gets a tail that leaves the turned mirror at T and runs away
//   from it (shortest way, so a loop of beams ends);
// - other new light gets a front that leaves the turned mirror at T + mirrorDelay
//   and does not pass a gate before the gate's crystal is lit.
(function (root) {
  'use strict';

  var node = typeof module !== 'undefined' && module.exports;
  var Engine = node ? require('./engine.js') : root.LumenEngine;
  var DIRS = Engine.DIRS, REFLECT = Engine.REFLECT;
  var BACK = { N: 'S', S: 'N', E: 'W', W: 'E' };
  var SLANT = { '/': [Math.SQRT1_2, Math.SQRT1_2], '\\': [Math.SQRT1_2, -Math.SQRT1_2] }; // across a mirror

  var ORDER = ['red', 'white', 'green', 'blue']; // of the lanes

  // Which colours can ever come together: on a stretch or on a mirror, with the
  // mirrors set any way and every gate open (so this may say yes too often,
  // never too seldom). Returns { colors: the colours that need a lane, in lane
  // order, faces: {'piece,orient,side': {colour: true}} }.
  function meetings(level) {
    var at = {}, seen = {}, together = {}, faces = {}, queue = [];
    level.pieces.forEach(function (p, i) {
      at[p.x + ',' + p.y] = i;
      if (p.type === 'source') queue.push([p.x, p.y, p.dir, p.color || 'white']);
    });
    function add(place, color) { (together[place] = together[place] || {})[color] = true; }

    while (queue.length) {
      var beam = queue.pop(), x = beam[0], y = beam[1], dir = beam[2], color = beam[3];
      if (seen[beam]) continue;
      seen[beam] = true;
      var d = DIRS[dir], nx = x + d[0], ny = y + d[1];
      add((4 * x + d[0]) + ',' + (4 * y + d[1]), color); // the half stretch leaving
      var i = at[nx + ',' + ny], p = i === undefined ? null : level.pieces[i];
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
      if (p && (p.type === 'wall' || p.type === 'source')) continue;
      add((4 * x + 3 * d[0]) + ',' + (4 * y + 3 * d[1]), color); // and the one arriving
      var dirs = [dir];
      if (p && p.type === 'mirror') {
        add('mirror ' + i, color);
        dirs = (p.locked ? [p.orient] : ['/', '\\']).map(function (o) {
          var n = SLANT[o], side = d[0] * n[0] + d[1] * n[1] > 0 ? -1 : 1;
          var face = i + ',' + o + ',' + side;
          (faces[face] = faces[face] || {})[color] = true;
          return REFLECT[o][dir];
        });
      } else if (p && p.type === 'splitter') dirs.push(REFLECT[p.orient][dir]);
      else if (p && p.type === 'filter') {
        if (color !== 'white' && color !== p.color) continue;
        color = p.color;
      }
      for (var k = 0; k < dirs.length; k++) queue.push([nx, ny, dirs[k], color]);
    }

    var meets = {};
    Object.keys(together).forEach(function (place) {
      var names = Object.keys(together[place]);
      if (names.length > 1) names.forEach(function (n) { meets[n] = true; });
    });
    return { colors: ORDER.filter(function (n) { return meets[n]; }), faces: faces };
  }

  // The lanes of a level. gap: cells from one lane to the next.
  // shift[colour] is how far (cells, right and down alike, which keeps corners
  // joined) the colour is drawn from the middle; rank(face, colour) is its place
  // in the order in which colours end in front of a mirror face.
  function lanes(level, gap) {
    var met = meetings(level), names = met.colors, shift = {};
    names.forEach(function (n, k) { shift[n] = (k - (names.length - 1) / 2) * (gap || 0); });

    var ranks = {};
    Object.keys(met.faces).forEach(function (face) {
      var part = face.split(','), across = part[1] === '/' ? 1 : 0, side = +part[2];
      // The colour whose path turns nearest the mirror stays nearest to it.
      ORDER.filter(function (c) { return met.faces[face][c]; }).sort(function (a, b) {
        return side * across * ((shift[a] || 0) - (shift[b] || 0)) || ORDER.indexOf(a) - ORDER.indexOf(b);
      }).forEach(function (color, rank) { ranks[face + ',' + color] = rank; });
    });
    return {
      colors: names,
      shift: shift,
      rank: function (face, color) { return ranks[face + ',' + color] || 0; }
    };
  }

  function ramp(x) { return x <= 0 ? 0 : x >= 1 ? 1 : x; }
  function frac(x) { return x - Math.floor(x); }

  // options: cellMs (ms for light to cross a cell, 0 = instant), mirrorDelay (ms),
  // afterglow (ms the old path fades for once the tail has passed; none if instant).
  // For the drawing, all of it optional:
  //   gap: from one colour's lane to the next (cells)
  //   face: from a mirror's middle line to where the first colour ends, and
  //   stack: how much further out each next colour ends (cells)
  //   symbols: { period (ms a symbol takes per cell), fadeMs (to appear or go
  //     behind a front or tail), near (cells over which it fades before something
  //     solid), solid: {crystal, filter, source: cells from its middle it covers},
  //     stagger (0 = all symbols in step, 1 = each line its own) }
  function create(level, options) {
    var cellMs = Math.max(0, options.cellMs);
    var step = cellMs / 2;
    var mirrorDelay = cellMs ? options.mirrorDelay || 0 : 0;
    var after = cellMs ? options.afterglow || 0 : 0;
    var sym = options.symbols || {};
    var fade = cellMs ? sym.fadeMs || 0 : 0;
    var keep = Math.max(after, fade); // how long past its tail a pulse is remembered
    var plan = lanes(level, options.gap);
    var faceDepth = options.face || 0, stack = options.stack || 0;

    var pieces = level.pieces;
    var at = {}, gates = [], crystals = [];
    pieces.forEach(function (p, i) {
      at[p.x + ',' + p.y] = i;
      if (p.type === 'gate') gates.push(i);
      if (p.type === 'crystal') crystals.push(p.id);
    });

    var infos = {};   // key -> the fixed facts of an edge
    var live = {};    // key -> { info, iv: [[on, off]], next: [keys] }, edges holding light now or later
    var target = {};  // key -> { next: [keys] }, the graph the light is settling into
    var orients = null;
    var turnedAt = {}; // mirror piece index -> time of its last turn

    // (hx, hy) is the start point in half cells: both even at a cell centre.
    function edge(hx, hy, dir, color) {
      var key = hx + ',' + hy + ',' + dir + ',' + color;
      if (infos[key]) return infos[key];
      var d = DIRS[dir];
      var out = hx % 2 === 0 && hy % 2 === 0; // leaves a centre; otherwise runs into one
      var x = out ? hx / 2 : (hx + d[0]) / 2, y = out ? hy / 2 : (hy + d[1]) / 2;
      var i = at[x + ',' + y];
      var p = i === undefined ? null : pieces[i];
      return (infos[key] = {
        key: key, hx: hx, hy: hy, dir: dir, color: color, out: out,
        x: x, y: y, piece: i,  // the cell whose centre the edge touches
        gate: !out && p && p.type === 'gate' ? p.crystal : undefined,
        crystal: !out && p && p.type === 'crystal' && color === (p.color || 'white') ? p.id : undefined
      });
    }

    // Every edge that is lit when the board has settled, and what follows each.
    function graph(turns, openList) {
      var open = {}, nodes = {}, roots = [], queue = [];
      openList.forEach(function (i) { open[i] = true; });

      function add(hx, hy, dir, color) {
        var info = edge(hx, hy, dir, color);
        if (!nodes[info.key]) {
          nodes[info.key] = { next: [] };
          queue.push(info);
        }
        return info.key;
      }

      pieces.forEach(function (p) {
        if (p.type === 'source') roots.push(add(2 * p.x, 2 * p.y, p.dir, p.color || 'white'));
      });

      while (queue.length) {
        var e = queue.pop(), next = nodes[e.key].next;
        var d = DIRS[e.dir];
        var p = e.piece === undefined ? null : pieces[e.piece];
        if (e.out) {
          var nx = e.x + d[0], ny = e.y + d[1];
          if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
          var j = at[nx + ',' + ny], q = j === undefined ? null : pieces[j];
          if (q && (q.type === 'wall' || q.type === 'source' || (q.type === 'gate' && !open[j]))) continue;
          next.push(add(e.hx + d[0], e.hy + d[1], e.dir, e.color));
          continue;
        }
        var dirs = [e.dir], color = e.color;
        if (p) {
          if (p.type === 'mirror') dirs = [REFLECT[turns[e.piece]][e.dir]];
          else if (p.type === 'splitter') dirs.push(REFLECT[turns[e.piece]][e.dir]);
          else if (p.type === 'filter') {
            if (color !== 'white' && color !== p.color) continue;
            color = p.color;
          }
        }
        for (var k = 0; k < dirs.length; k++) next.push(add(2 * e.x, 2 * e.y, dirs[k], color));
      }
      return { nodes: nodes, roots: roots };
    }

    function lastInterval(key) {
      var e = live[key];
      return e && e.iv[e.iv.length - 1];
    }

    // Edges fed by a chain of light that is the same before and after.
    function anchoredEdges(now) {
      var anchored = {}, crystalHeld = {}, waiting = {}, queue = [];

      function mark(key) {
        if (anchored[key]) return;
        var info = infos[key];
        if (info.gate !== undefined && !crystalHeld[info.gate]) {
          (waiting[info.gate] = waiting[info.gate] || []).push(key);
          return;
        }
        anchored[key] = true;
        queue.push(key);
        if (info.crystal !== undefined && !crystalHeld[info.crystal]) {
          crystalHeld[info.crystal] = true;
          (waiting[info.crystal] || []).forEach(mark);
        }
      }

      now.roots.forEach(function (key) { if (target[key]) mark(key); });
      while (queue.length) {
        var key = queue.pop();
        var before = target[key].next;
        now.nodes[key].next.forEach(function (k) {
          if (before.indexOf(k) >= 0 && target[k]) mark(k);
        });
      }
      return anchored;
    }

    // When the front reaches the start of each edge of the new graph.
    function frontTimes(g, anchored, turned, T) {
      var done = {}, pending = {}, crystalOn = {}, waiting = {};

      // Not before this, however early light gets there.
      function floor(key) {
        if (anchored[key]) return lastInterval(key)[0];
        var info = infos[key];
        return T + (info.out && turned[info.piece] ? mirrorDelay : 0);
      }
      function offer(key, t) {
        if (done[key] === undefined && (pending[key] === undefined || t < pending[key])) pending[key] = t;
      }
      function arrive(key, t) {
        var gate = infos[key].gate;
        if (gate !== undefined) {
          if (crystalOn[gate] === undefined) {
            (waiting[gate] = waiting[gate] || []).push({ key: key, t: t });
            return;
          }
          t = Math.max(t, crystalOn[gate]);
        }
        offer(key, Math.max(floor(key), t));
      }

      g.roots.forEach(function (key) { offer(key, floor(key)); });
      // Anchored light that has arrived already needs no one to deliver it.
      Object.keys(anchored).forEach(function (key) {
        if (lastInterval(key)[0] <= T) offer(key, lastInterval(key)[0]);
      });

      for (;;) {
        var best = null;
        for (var key in pending) if (best === null || pending[key] < pending[best]) best = key;
        if (best === null) break;
        var t = done[best] = pending[best];
        delete pending[best];
        var id = infos[best].crystal;
        if (id !== undefined && crystalOn[id] === undefined) {
          crystalOn[id] = t + step;
          (waiting[id] || []).forEach(function (w) { offer(w.key, Math.max(floor(w.key), w.t, crystalOn[id])); });
        }
        var next = g.nodes[best].next;
        for (var k = 0; k < next.length; k++) arrive(next[k], t + step);
      }
      return { edges: done, crystals: crystalOn };
    }

    // Holds light now or later, not only an afterglow.
    function burning(e, T) {
      return e.iv.some(function (v) { return v[1] + step > T; });
    }

    // Ends the old light: a tail leaves every turned mirror at T and runs on,
    // and one leaves a gate when its crystal goes dark. Changes live[].iv.
    function drain(anchored, front, turned, roots, T) {
      var reached = {};

      function cut(key, t) {
        var queue = [[key, t]];
        for (var n = 0; n < queue.length; n++) {
          key = queue[n][0];
          t = queue[n][1];
          var e = live[key];
          if (!e || !burning(e, T) || anchored[key] || (reached[key] !== undefined && reached[key] <= t)) continue;
          reached[key] = t;
          e.iv.forEach(function (v) { if (v[1] > t) v[1] = t; });
          // A pulse left over from an earlier change must not cut into light
          // that is on a current path.
          for (var k = 0; k < e.next.length; k++) {
            if (target[key] || !target[e.next[k]]) queue.push([e.next[k], t + step]);
          }
        }
      }

      var keys = Object.keys(live);
      keys.forEach(function (key) {
        var info = infos[key];
        if (info.out && turned[info.piece]) cut(key, T);
      });

      // Gates close when their crystals go dark, which may cut light to more
      // crystals, so this goes round until nothing changes.
      var held = {};
      gates.forEach(function (i) { held[pieces[i].crystal] = true; });
      var changed = true;
      while (changed) {
        changed = false;
        var fed = supported(roots);
        Object.keys(held).forEach(function (id) {
          if (fed.crystals[id]) return;
          var dark = T;
          keys.forEach(function (key) {
            if (String(infos[key].crystal) !== id) return;
            live[key].iv.forEach(function (v) {
              if (v[1] !== Infinity && v[1] > v[0]) dark = Math.max(dark, v[1] + step);
            });
          });
          var relit = front.crystals[id] === undefined ? Infinity : front.crystals[id];
          if (dark >= relit) return;
          keys.forEach(function (key) {
            if (String(infos[key].gate) !== id || anchored[key]) return;
            if (!live[key].iv.some(function (v) { return v[1] > dark; })) return;
            cut(key, dark);
            changed = true;
          });
        });
      }
    }

    // The crystals that still have endless light from a source, not counting
    // light that only holds its own gate open. Like the engine: every gate
    // starts closed.
    function supported(roots) {
      var crystalsFed = {}, seen = {}, waiting = {}, queue = [];
      function visit(key) {
        var e = live[key];
        if (seen[key] || !e || !e.iv.some(function (v) { return v[1] === Infinity; })) return;
        var info = e.info;
        if (info.gate !== undefined && !crystalsFed[info.gate]) {
          (waiting[info.gate] = waiting[info.gate] || []).push(key);
          return;
        }
        seen[key] = true;
        queue.push(key);
        if (info.crystal !== undefined && !crystalsFed[info.crystal]) {
          crystalsFed[info.crystal] = true;
          (waiting[info.crystal] || []).forEach(visit);
        }
      }
      roots.forEach(visit);
      while (queue.length) live[queue.pop()].next.forEach(visit);
      return { crystals: crystalsFed };
    }

    // Takes the board of `game` as it is at time T. The first call lights the
    // board from dark. trace: Engine.trace(game), if the caller has it already.
    function change(game, T, trace) {
      trace = trace || Engine.trace(game);
      var turned = {};
      if (orients) {
        game.orients.forEach(function (o, i) { if (o !== orients[i]) turned[i] = true; });
      }
      orients = game.orients.slice();
      Object.keys(turned).forEach(function (i) { turnedAt[i] = T; });

      // Forget light that is over, what fades behind it too.
      Object.keys(live).forEach(function (key) {
        var e = live[key];
        e.iv = e.iv.filter(function (v) { return v[1] + step + keep > T; });
        if (!e.iv.length) delete live[key];
      });

      var g = graph(orients, trace.openGates);
      var anchored = anchoredEdges(g);
      var front = frontTimes(g, anchored, turned, T);
      drain(anchored, front, turned, g.roots, T);
      target = g.nodes;

      Object.keys(target).forEach(function (key) {
        var e = live[key] || (live[key] = { info: infos[key], iv: [], next: [] });
        e.next = target[key].next;
        var on = front.edges[key];
        if (anchored[key]) lastInterval(key)[0] = on; // later only if its front came by a way that is gone
        else e.iv.push([on, Infinity, T]); // the third: the change it dates from
      });
      Object.keys(live).forEach(function (key) {
        var merged = [];
        live[key].iv.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (v) {
          var last = merged[merged.length - 1];
          if (v[1] <= v[0] && v[1] !== Infinity) return; // the tail got there first
          if (last && v[0] <= last[1]) last[1] = Math.max(last[1], v[1]);
          else merged.push(v);
        });
        if (merged.length) live[key].iv = merged;
        else delete live[key];
      });
    }

    /* ---------- what is to be seen at time t ---------- */

    // The lit parts of an edge as [from, to], 0..1 along it.
    function spans(e, t) {
      var out = [];
      for (var i = 0; i < e.iv.length; i++) {
        var on = e.iv[i][0], off = e.iv[i][1];
        var to = step ? Math.min(1, (t - on) / step) : (t >= on ? 1 : 0);
        var from = step ? Math.max(0, (t - off) / step) : (t >= off ? 1 : 0);
        if (to > from) out.push([from, to]);
      }
      return out;
    }

    // Is light entering the edge (lag 0), or arriving at its far end (lag step)?
    function lightAt(e, t, lag) {
      for (var i = 0; i < e.iv.length; i++) {
        if (e.iv[i][0] + lag <= t && t < e.iv[i][1] + lag) return true;
      }
      return false;
    }

    // Where the light of an edge was a moment ago: [{from, to, k}], k falling
    // from 1 to 0 as the afterglow dies. Lit parts are left out.
    function afterglow(e, t) {
      var out = [];
      if (!after) return out;
      var lit = spans(e, t);
      e.iv.forEach(function (v) {
        if (v[1] === Infinity || v[1] <= v[0] || t <= v[1]) return;
        var k = 1 - (t - v[1] - step / 2) / after;
        if (k <= 0) return;
        var from = 0, to = Math.min(1, (t - v[1]) / step);
        lit.forEach(function (s) { // the oldest pulse is furthest along, so it comes first
          if (s[0] <= from) from = Math.max(from, s[1]);
          else if (s[0] < to) to = s[0];
        });
        if (to > from) out.push({ from: from, to: to, k: Math.min(1, k) });
      });
      return out;
    }

    // The strip on a mirror's face, from the edge `a` running in to the edge `b`
    // running out: whether it is lit, and how much of an afterglow it has.
    function corner(a, b, t) {
      var lit = lightAt(a, t, step) && lightAt(b, t, 0), glow = 0;
      if (!lit && after) {
        var since = turnedAt[a.info.piece];
        a.iv.forEach(function (v) {
          b.iv.forEach(function (w) {
            var start = Math.max(v[0] + step, w[0]), end = Math.min(v[1] + step, w[1]);
            // Before the mirror last turned, these two did not make a corner.
            if (end <= start || end > t || (since !== undefined && end <= since)) return;
            glow = Math.max(glow, Math.min(1, 1 - (t - end) / after));
          });
        });
      }
      return { lit: lit, glow: glow };
    }

    // Which face of its mirror an edge's light is on: 1 or -1.
    function faceSide(info) {
      var d = DIRS[info.dir], n = SLANT[orients[info.piece]];
      return (info.out ? 1 : -1) * (d[0] * n[0] + d[1] * n[1] > 0 ? 1 : -1);
    }

    // Crystal ids lit at time t, in level order.
    function lit(t) {
      var on = {};
      for (var key in live) {
        var id = live[key].info.crystal;
        if (id !== undefined && lightAt(live[key], t, step)) on[id] = true;
      }
      return crystals.filter(function (id) { return on[id]; });
    }

    // Piece indexes of the gates open at time t.
    function openGates(t) {
      var on = lit(t);
      return gates.filter(function (i) { return on.indexOf(pieces[i].crystal) >= 0; });
    }

    // From this time on nothing moves.
    function settledAt() {
      var last = -Infinity;
      for (var key in live) {
        live[key].iv.forEach(function (v) {
          last = Math.max(last, v[1] === Infinity ? v[0] + step + fade : v[1] + step + keep);
        });
      }
      return last;
    }

    // When the last crystal lights up for good; Infinity unless every one will.
    function winAt() {
      var won = -Infinity;
      crystals.forEach(function (id) {
        var iv = [];
        for (var key in live) if (live[key].info.crystal === id) iv = iv.concat(live[key].iv);
        iv.sort(function (a, b) { return a[0] - b[0]; });
        var since = Infinity, end = -Infinity;
        iv.forEach(function (v) {
          if (v[0] > end) since = v[0];
          end = Math.max(end, v[1]);
        });
        won = Math.max(won, end === Infinity ? since + step : Infinity);
      });
      return crystals.length ? won : Infinity;
    }

    /* ---------- where it is drawn ---------- */

    function onMirror(info) { return info.piece !== undefined && pieces[info.piece].type === 'mirror'; }

    // How far from the middle of its mirror, along the edge's direction, the
    // light of an edge meets the face it is on.
    function reach(info, off) {
      var o = orients[info.piece], n = SLANT[o], d = DIRS[info.dir], side = faceSide(info);
      var depth = faceDepth + plan.rank(info.piece + ',' + o + ',' + side, info.color) * stack;
      return (side * depth - off * (n[0] + n[1])) / (d[0] * n[0] + d[1] * n[1]);
    }

    // An edge on the board. u (0..1) along it is at (x, y) + d * u / 2; on a
    // mirror the light starts or ends at u = face, not at the middle.
    function shape(info) {
      var off = plan.shift[info.color] || 0;
      return {
        d: DIRS[info.dir], off: off,
        x: info.hx / 2 + 0.5 + off, y: info.hy / 2 + 0.5 + off,
        face: onMirror(info) ? (info.out ? 0 : 1) + reach(info, off) / 0.5 : null
      };
    }
    function point(g, u) { return [g.x + g.d[0] * u / 2, g.y + g.d[1] * u / 2]; }

    // The part of from..to that is clear of the mirror, or null.
    function clear(info, g, from, to) {
      if (g.face !== null) {
        if (info.out) from = from <= 0 ? g.face : Math.max(from, g.face);
        else to = to >= 1 ? g.face : Math.min(to, g.face);
      }
      return to > from ? [from, to] : null;
    }

    // The light to draw at time t: straight pieces (a to b, with the edge they
    // are part of), the strips on mirror faces, the heads of moving fronts, and
    // the afterglow of light that has gone (by place, so that it is not doubled).
    function beams(t) {
      var out = { lines: [], strips: [], heads: [], glows: {} };
      function glow(id, color, k, a, b) {
        var had = out.glows[id];
        if (!had || had.k < k) out.glows[id] = { color: color, k: k, a: a, b: b };
      }

      Object.keys(live).forEach(function (key) {
        var e = live[key], info = e.info, g = shape(info), d = g.d;

        spans(e, t).forEach(function (span) {
          var part = clear(info, g, span[0], span[1]);
          if (part) out.lines.push({ key: key, info: info, from: part[0], to: part[1], a: point(g, part[0]), b: point(g, part[1]) });
        });
        afterglow(e, t).forEach(function (old) {
          var part = clear(info, g, old.from, old.to);
          if (!part) return;
          var id = (2 * info.hx + d[0]) + ',' + (2 * info.hy + d[1]) + ',' + info.color + ',' + part[0];
          glow(id, info.color, old.k, point(g, part[0]), point(g, part[1]));
        });

        if (step) {
          e.iv.forEach(function (v) {
            var u = (t - v[0]) / step;
            if (u < 0 || u >= 1 || v[1] <= v[0]) return;
            if (g.face !== null && (info.out ? u < g.face : u > g.face)) return;
            var p = point(g, u);
            out.heads.push({ color: info.color, x: p[0], y: p[1] });
          });
        }

        // The strip along the face, from where the light comes in to where it leaves.
        if (g.face !== null && !info.out) {
          var turn = REFLECT[orients[info.piece]][info.dir];
          var next = live[(info.hx + d[0]) + ',' + (info.hy + d[1]) + ',' + turn + ',' + info.color];
          if (!next) return;
          var strip = corner(e, next, t);
          if (!strip.lit && !strip.glow) return;
          var far = reach(next.info, g.off), o = DIRS[turn];
          var end = [info.x + 0.5 + g.off + o[0] * far, info.y + 0.5 + g.off + o[1] * far];
          if (strip.lit) out.strips.push({ color: info.color, a: point(g, g.face), b: end });
          else glow(info.piece + ',' + faceSide(info) + ',' + info.color, info.color, strip.glow, point(g, g.face), end);
        }
      });
      return out;
    }

    /* ---------- the symbols that travel along the beams ---------- */

    // How much of a symbol one pulse carries at place u of its edge: it comes up
    // behind the front and goes after the tail.
    function pulse(v, u, t) {
      var lag = u * step;
      if (!fade) return v[0] + lag <= t && t < v[1] + lag ? 1 : 0;
      return ramp((t - v[0] - lag) / fade) * ramp(1 - (t - v[1] - lag) / fade);
    }

    function carried(e, u, t) {
      var most = 0;
      if (e) e.iv.forEach(function (v) { most = Math.max(most, pulse(v, u, t)); });
      return most;
    }

    // [{ id, color, x, y, alpha }]. A symbol fades out before it goes under
    // something solid or off the end of a beam, and in again as it comes out.
    function symbols(t) {
      var out = [];
      var period = sym.period || 1100, near = sym.near || 0, solid = sym.solid || {};
      function room(x) { return near ? ramp(x / near) : x >= 0 ? 1 : 0; }

      // The light on the same half cell, running the other way.
      function backOf(info) {
        var d = DIRS[info.dir];
        return live[(info.hx + d[0]) + ',' + (info.hy + d[1]) + ',' + BACK[info.dir] + ',' + info.color];
      }

      // What the thing at one end of a half cell leaves to be seen of a symbol
      // `along` cells from the start of the edge. centre: where that end is, in
      // the same measure; at: the half cell of this line that touches it.
      function cover(at, g, along, centre) {
        var p = at.piece === undefined ? null : pieces[at.piece];
        if (!p) return 1;
        if (p.type === 'mirror') return room((along - centre - reach(at, g.off)) * (at.out ? 1 : -1));
        if (solid[p.type] !== undefined) return room(Math.abs(along - centre + g.off * (g.d[0] + g.d[1])) - solid[p.type]);
        if (p.type !== 'splitter') return 1;
        // Straight on it passes over. Where light does not go straight on (the
        // branch that comes out of the splitter) it fades. at.out: what is
        // behind the splitter counts, else what is beyond it.
        var sign = at.out ? -1 : 1;
        var beyond = live[(at.hx + sign * g.d[0]) + ',' + (at.hy + sign * g.d[1]) + ',' + at.dir + ',' + at.color];
        var here = carried(live[at.key], at.out ? 0 : 1, t);
        var share = here ? Math.min(1, carried(beyond, at.out ? 1 : 0, t) / here) : 0;
        return Math.max(room(Math.abs(along - centre)), share);
      }

      // What the things around leave of a symbol on edge e.
      function clearOf(e, g, along) {
        var info = e.info, d = g.d;
        // The half cell before this one or after it, on the same line: it
        // touches the centre at the other end of this half.
        var sign = info.out ? 1 : -1;
        var other = edge(info.hx + sign * d[0], info.hy + sign * d[1], info.dir, info.color);
        var left = cover(info, g, along, info.out ? 0 : 0.5) * cover(other, g, along, info.out ? 1 : -0.5);
        if (info.out) {
          // The end of a beam, unless light goes on from here.
          var on = 0, here = carried(e, 1, t);
          e.next.forEach(function (n) { on = Math.max(on, carried(live[n], 0, t)); });
          left *= Math.max(room(0.5 - along), here ? Math.min(1, on / here) : 0);
        }
        return left;
      }

      Object.keys(live).forEach(function (key) {
        var e = live[key], info = e.info, g = shape(info), d = g.d;
        var part = clear(info, g, 0, 1);
        if (!part) return;
        var back = backOf(info), against = back && shape(back.info);
        var first = info.dir === 'E' || info.dir === 'S';

        var base = (info.hx * d[0] + info.hy * d[1]) / 2; // cells along the direction
        // All lines in step would make the whole board blink at the mirrors.
        var line = (d[0] ? info.hy : info.hx) / 2;
        var q = t / period + (sym.stagger || 0) * frac(line * 0.618034 + 'NESW'.indexOf(info.dir) * 0.25);
        var phase = frac(q);

        for (var k = Math.ceil(base + part[0] / 2 - phase); k + phase < base + part[1] / 2; k++) {
          var along = k + phase - base, u = 2 * along;
          // Light both ways on one stretch: the older one carries the symbols,
          // and the newer takes over as that one goes. Of the same age: east
          // and south.
          var other = back ? clearOf(back, against, 0.5 - along) : 0;
          var alpha = 0;
          e.iv.forEach(function (v) {
            var mine = pulse(v, u, t);
            if (mine && other) {
              var theirs = 0;
              back.iv.forEach(function (w) {
                if (w[2] < v[2] || (w[2] === v[2] && !first)) theirs = Math.max(theirs, pulse(w, 1 - u, t));
              });
              mine *= 1 - theirs * other;
            }
            alpha = Math.max(alpha, mine);
          });
          if (alpha) alpha *= clearOf(e, g, along);
          if (alpha < 0.01) continue;
          var at = point(g, u);
          out.push({
            id: info.color + ' ' + info.dir + ' ' + line + ' ' + (k - Math.floor(q)),
            color: info.color, x: at[0], y: at[1], alpha: alpha
          });
        }
      });
      return out;
    }

    return {
      step: step,
      lanes: plan,
      beams: beams,
      symbols: symbols,
      change: change,
      spans: spans,
      lightAt: lightAt,
      afterglow: afterglow,
      corner: corner,
      faceSide: faceSide,
      lit: lit,
      openGates: openGates,
      settledAt: settledAt,
      winAt: winAt,
      // Edges with light now, to come, or still glowing, by key: { info, iv, next }.
      edges: function () { return live; },
      // Keys of the edges that stay lit.
      target: function () { return Object.keys(target); },
      info: function (key) { return infos[key]; },
      // The same stretch run the other way.
      reverse: function (info) {
        var d = DIRS[info.dir];
        return info.hx + d[0] + ',' + (info.hy + d[1]) + ',' + BACK[info.dir] + ',' + info.color;
      }
    };
  }

  var api = { create: create, lanes: lanes };
  if (node) module.exports = api;
  else root.LumenLight = api;
})(typeof window !== 'undefined' ? window : this);
