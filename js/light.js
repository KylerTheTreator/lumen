// Lumen light: where the light is while it travels. No DOM; works in the browser and Node.
//
// The engine says where light ends up. This file says when it gets there and
// when the old light is gone. Every time on this page is in ms on the caller's
// clock.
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

  // options: cellMs (ms for light to cross a cell, 0 = instant), mirrorDelay (ms),
  // afterglow (ms the old path fades for once the tail has passed; none if instant).
  function create(level, options) {
    var cellMs = Math.max(0, options.cellMs);
    var step = cellMs / 2;
    var mirrorDelay = cellMs ? options.mirrorDelay || 0 : 0;
    var after = cellMs ? options.afterglow || 0 : 0;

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

      // Forget light that is over, its afterglow too.
      Object.keys(live).forEach(function (key) {
        var e = live[key];
        e.iv = e.iv.filter(function (v) { return v[1] + step + after > T; });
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
        else e.iv.push([on, Infinity]);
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

    // Which colours must be drawn side by side, and until when: two that are on
    // one stretch at the same time, or on one face of a mirror. Returns
    // { colors: {name: time}, faces: {'piece,side': {name: time}} }.
    function sharing() {
      var stretches = {}, faces = {};
      function add(groups, group, color, v) {
        var g = groups[group] = groups[group] || {};
        (g[color] = g[color] || []).push([v[0], v[1] + step]);
      }
      Object.keys(live).forEach(function (key) {
        var info = live[key].info, d = DIRS[info.dir];
        var mirror = info.piece !== undefined && pieces[info.piece].type === 'mirror';
        live[key].iv.forEach(function (v) {
          add(stretches, (2 * info.hx + d[0]) + ',' + (2 * info.hy + d[1]), info.color, v);
          if (mirror) add(faces, info.piece + ',' + faceSide(info), info.color, v);
        });
      });

      // The time up to which each colour of a group is there with another one.
      function together(group, until) {
        var names = Object.keys(group);
        names.forEach(function (a, i) {
          names.slice(i + 1).forEach(function (b) {
            group[a].forEach(function (v) {
              group[b].forEach(function (w) {
                var end = Math.min(v[1], w[1]);
                if (end <= Math.max(v[0], w[0])) return;
                // Stay apart while the one that leaves first still glows.
                until[a] = Math.max(until[a] || -Infinity, end + after);
                until[b] = Math.max(until[b] || -Infinity, end + after);
              });
            });
          });
        });
        return until;
      }

      var out = { colors: {}, faces: {} };
      Object.keys(stretches).forEach(function (k) { together(stretches[k], out.colors); });
      Object.keys(faces).forEach(function (k) {
        var until = together(faces[k], {});
        if (Object.keys(until).length) out.faces[k] = until;
      });
      return out;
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
          last = Math.max(last, v[1] === Infinity ? v[0] + step : v[1] + step + after);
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

    return {
      step: step,
      change: change,
      spans: spans,
      lightAt: lightAt,
      afterglow: afterglow,
      corner: corner,
      faceSide: faceSide,
      sharing: sharing,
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

  var api = { create: create };
  if (node) module.exports = api;
  else root.LumenLight = api;
})(typeof window !== 'undefined' ? window : this);
