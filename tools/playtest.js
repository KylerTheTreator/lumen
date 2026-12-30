// Playtest: drives the game in headless Edge over the DevTools protocol.
// node tools/playtest.js            browser run + difficulty analysis
// node tools/playtest.js --analyse  difficulty analysis only
// node tools/playtest.js --shots 3  start and solved screenshots of every level in
//                                   chapter 3 in .scratch/shots/ (3.01-start.png,
//                                   3.01-solved.png), solved with real clicks
// node tools/playtest.js --shots all  the same for every chapter
//   add --phone                       on a phone screen of 390x664, with taps;
//                                     the pictures go to .scratch/shots-phone/
// The first two are about chapter 1. --shots exits non-zero if a level does not
// win at par or the console shows an error. Several runs at once are fine: each
// starts its own Edge with its own temporary profile and port.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..');
const Engine = require(path.join(root, 'js', 'engine.js'));
const LEVELS = require(path.join(root, 'js', 'levels.js'));
const PACK = require(path.join(root, 'js', 'pack.js'));
const { solve } = require(path.join(root, 'tools', 'solve.js'));
const fastSolve = require(path.join(root, 'tools', 'check.js')).solve;
const shots = path.join(root, 'screenshots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- difficulty analysis ---------- */

const turnable = (lv) => lv.pieces.map((p, i) => i).filter((i) => lv.pieces[i].type === 'mirror' && !lv.pieces[i].locked);

// Turnable mirrors the beam touches, in trace order.
function onBeam(lv, game) {
  const out = [];
  for (const s of Engine.trace(game).segments) {
    const i = turnable(lv).find((j) => lv.pieces[j].x === s.x2 && lv.pieces[j].y === s.y2);
    if (i !== undefined && !out.includes(i)) out.push(i);
  }
  return out;
}

// Naive player: turn a not-yet-turned mirror that the beam hits, never turn back.
// pick: which of the candidates to take.
function follow(lv, pick) {
  const game = Engine.createGame(lv);
  const done = new Set();
  for (;;) {
    if (Engine.trace(game).won) return { won: true, turns: done.size };
    const c = onBeam(lv, game).filter((i) => !done.has(i));
    if (!c.length) return { won: false, turns: done.size };
    const i = pick(c);
    done.add(i);
    Engine.turn(game, lv.pieces[i].x, lv.pieces[i].y);
  }
}

function analyse() {
  console.log('lv par follow(first) follow(last) follow(random%) deadMirrors | without feature: solvable/par');
  LEVELS.forEach((lv, n) => {
    const a = follow(lv, (c) => c[0]);
    const b = follow(lv, (c) => c[c.length - 1]);
    let wins = 0, seed = 1;
    const rnd = (c) => { seed = (seed * 48271) % 2147483647; return c[seed % c.length]; };
    for (let k = 0; k < 200; k++) if (follow(lv, rnd).won) wins++;
    // Mirrors no winning setting ever uses.
    const t = turnable(lv), used = new Set();
    const g = Engine.createGame(lv), start = g.orients.slice();
    for (let m = 0; m < 1 << t.length; m++) {
      t.forEach((i, bit) => { g.orients[i] = (m >> bit) & 1 ? (start[i] === '/' ? '\\' : '/') : start[i]; });
      const r = Engine.trace(g);
      if (!r.won) continue;
      const hit = new Set(r.segments.map((s) => s.x2 + ',' + s.y2));
      t.forEach((i) => { if (hit.has(lv.pieces[i].x + ',' + lv.pieces[i].y)) used.add(i); });
    }
    const dead = t.filter((i) => !used.has(i)).map((i) => '(' + lv.pieces[i].x + ',' + lv.pieces[i].y + ')');
    const without = [];
    const variant = (name, fn) => {
      const copy = JSON.parse(JSON.stringify(lv));
      copy.pieces = fn(copy.pieces);
      const r = solve(copy);
      without.push(name + ':' + (r.solvable ? r.par + 'x' + r.solutionCount : 'no'));
    };
    for (const type of ['filter', 'splitter', 'gate', 'wall']) {
      if (lv.pieces.some((p) => p.type === type)) variant('no-' + type, (ps) => ps.filter((p) => p.type !== type));
    }
    if (lv.pieces.some((p) => p.locked)) variant('unlocked', (ps) => ps.map((p) => Object.assign(p, { locked: false })));
    const f = (r) => (r.won ? 'WIN ' + r.turns : 'fail');
    console.log([n + 1, lv.par, f(a), f(b), Math.round(wins / 2) + '%', dead.join('') || '-', without.join(' ')].join(' | '));
  });
}

/* ---------- browser ---------- */

// Starts Edge with a new temporary profile, opens the game at 1366x650 and hands
// the controls to run(page). Closes only the Edge it started.
async function withGame(run, dir = root) {
  const exe = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-play-'));
  const edge = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--window-size=1366,650', 'about:blank'], { stdio: 'ignore' });
  let ws;
  const errors = [];
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 300 && !fs.existsSync(portFile); i++) await sleep(100);
    await sleep(200);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0;
    const waiting = {};
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) { waiting[m.id](m); delete waiting[m.id]; return; }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
      if (m.method === 'Log.entryAdded' && /error|warning/.test(m.params.entry.level)) errors.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
    };
    const send = (method, params) => new Promise((res, rej) => {
      waiting[++id] = (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result));
      ws.send(JSON.stringify({ id, method, params }));
    });
    // Throws what the page throws, so a broken expression cannot pass for a value.
    const js = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
      if (r.exceptionDetails) throw new Error(expr.slice(0, 80) + ': ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    };
    // Waits for the game, however long a busy machine takes to load it.
    const ready = async () => {
      for (let i = 0; i < 300; i++) {
        // While one page replaces another, asking fails: ask again.
        if (await js('!window.lumenOld && !!window.lumen && document.readyState === "complete"').catch(() => false)) return;
        await sleep(100);
      }
      throw new Error('the game did not load within 30 s');
    };
    // Reloads and waits for the new page; the old one is marked so it cannot answer for it.
    const reload = async () => {
      await js('window.lumenOld = true');
      await send('Page.reload');
      await ready();
      await sleep(500);
    };
    const shot = async (file) => {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    };
    const mouse = async (x, y) => {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
      }
      await sleep(60);
    };
    let fingers = false;
    const tap = async (x, y) => {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(60);
    };
    // Clicks (or taps) cell c of the level now on the board.
    const clickBoard = async (width, c) => {
      const [x, y] = await js('lumen.cellCenter(' + c.x + ',' + c.y + ')');
      await (fingers ? tap : mouse)(x, y);
    };
    // Turns the page into a phone of w x h points with a touch screen.
    const phone = async (w, h) => {
      fingers = true;
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' }] });
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await reload();
    };
    const size = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(400); };

    // Light takes time to travel. settle() waits until nothing on the board is
    // moving; pastWin(ms) until ms after the last crystal lit up (on a board
    // that is not solved it just settles and waits ms).
    const settle = async () => {
      for (let i = 0; i < 200; i++) {
        if (await js('lumen.settled')) return;
        await sleep(50);
      }
      errors.push('the light did not settle within 10 s');
    };
    const pastWin = async (ms) => {
      await settle();
      const left = await js('lumen.winTime ? lumen.winTime + ' + ms + ' - lumen.clock.now() : ' + ms);
      if (left > 0) await sleep(left);
    };

    await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
    await size(1366, 650);
    await send('Page.navigate', { url: pathToFileURL(path.join(dir, 'index.html')).href });
    await ready();
    await sleep(500);
    await run({ send, js, shot, mouse, tap, clickBoard, size, phone, reload, settle, pastWin, errors });
    await send('Browser.close').catch(() => {});
  } finally {
    if (ws) ws.close();
    await sleep(500);
    if (edge.exitCode === null) edge.kill();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* still locked */ }
  }
}

/* ---------- screenshots of whole chapters ---------- */

async function shootChapters(arg, onPhone) {
  const dir = path.join(root, '.scratch', onPhone ? 'shots-phone' : 'shots');
  fs.mkdirSync(dir, { recursive: true });
  const problems = [];
  let count = 0;
  const problem = (text) => { problems.push(text); console.log('PROBLEM ' + text); };

  await withGame(async ({ send, js, shot, clickBoard, phone, settle, pastWin, errors }) => {
    if (onPhone) await phone(390, 664);
    // The page's own levels, so that a file being edited meanwhile does no harm.
    const pack = JSON.parse(await js('JSON.stringify(LumenPack)'));
    const chapters = pack.chapters.filter((c) => arg === 'all' || c.number === arg);
    if (!chapters.length) problem('chapter ' + arg + ' has no levels yet, is not in pack.js, or its file has an error');
    if (errors.length) problem('console on loading: ' + errors.splice(0).join(' | '));
    for (const [c, k] of chapters.flatMap((c) => Array.from({ length: c.count }, (_, k) => [c, k]))) {
      const i = c.start + k, lv = pack.levels[i];
      const label = c.number + '.' + (k + 1) + ' ' + lv.name;
      const file = path.join(dir, c.number + '.' + String(k + 1).padStart(2, '0'));
      const notes = [];
      count++;
      await js('window.lumen.loadLevel(' + i + ')');
      await sleep(100);
      await settle();
      await shot(file + '-start.png');
      const side = await js('(()=>{const a=document.querySelector("aside");return a.scrollHeight-a.clientHeight})()');
      if (side > 0) notes.push('side panel ' + side + 'px too tall');
      const r = fastSolve(lv);
      if (!r.solution) problem(label + ': no solution');
      else {
        for (const cell of r.solution) await clickBoard(lv.width, cell);
        if (!onPhone) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
        const end = await js('({ won: LumenEngine.trace(lumen.game).won, moves: +document.getElementById("moves").textContent })');
        if (!end.won) problem(label + ': not won after ' + r.solution.length + ' clicks');
        else if (end.moves !== lv.par) problem(label + ': won in ' + end.moves + ', par says ' + lv.par);
        // After the sparks, before the dialog covers part of the board.
        await pastWin(1600);
        await shot(file + '-solved.png');
        if (end.won) {
          let dialog = '';
          for (let t = 0; t < 30 && !dialog; t++) { await sleep(100); dialog = await js('document.getElementById("overlay").hidden ? "" : document.getElementById("dialog-title").textContent'); }
          if (!dialog) problem(label + ': no win dialog');
        }
      }
      if (errors.length) problem(label + ': console: ' + errors.splice(0).join(' | '));
      console.log(label.padEnd(28) + 'par ' + String(lv.par).padStart(2) + '  ' + notes.join(', '));
    }
  });
  console.log(count + ' levels, ' + problems.length + ' problems, screenshots in ' + dir);
  if (problems.length) process.exitCode = 1;
}

/* ---------- chapter 1, played in full ---------- */

async function browser() {
  const problems = [];
  await withGame(async (page) => {
    const { send, js, mouse, size, reload, settle, pastWin, errors } = page;
    const shot = (name) => page.shot(path.join(shots, name + '.png'));
    const check = (ok, text) => { if (!ok) { problems.push(text); console.log('PROBLEM: ' + text); } };
    const clickCell = (n, c) => page.clickBoard(LEVELS[n].width, c);
    const clickEl = async (selector) => {
      const p = await js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
      if (!p) return check(false, 'no element ' + selector);
      await mouse(p[0], p[1]);
    };
    const KEYS = { Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ' ': 32, u: 85, r: 82, n: 78 };
    const key = async (k) => {
      const text = k === 'Enter' ? '\r' : k.length === 1 ? k : undefined;
      const base = { key: k, windowsVirtualKeyCode: KEYS[k] };
      await send('Input.dispatchKeyEvent', Object.assign({ type: text ? 'keyDown' : 'rawKeyDown', text }, base));
      await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, base));
      await sleep(30);
    };
    const hud = () => js('({moves:+moves.textContent,lv:+document.getElementById("level-number").textContent.replace(/^1\\./,""),crystals:crystals.textContent,overlay:overlay.hidden?"":document.getElementById("dialog-title").textContent,body:overlay.hidden?"":document.getElementById("dialog").innerText})');
    const cursor = { x: 0, y: 0 };
    const moveTo = async (c) => {
      while (cursor.x !== c.x) { const d = c.x > cursor.x ? 1 : -1; await key(d > 0 ? 'ArrowRight' : 'ArrowLeft'); cursor.x += d; }
      while (cursor.y !== c.y) { const d = c.y > cursor.y ? 1 : -1; await key(d > 0 ? 'ArrowDown' : 'ArrowUp'); cursor.y += d; }
    };

    fs.mkdirSync(shots, { recursive: true });

    for (let n = 0; n < LEVELS.length; n++) {
      const lv = LEVELS[n], name = 'level' + String(n + 1).padStart(2, '0');
      const keyboard = n === 3 || n === 8;
      const sol = solve(lv).solution;
      let h = await hud();
      check(h.lv === n + 1 && h.moves === 0 && !h.overlay, name + ' not freshly loaded: ' + JSON.stringify(h));
      await settle();
      await shot(name + '-start');
      const overflow = await js('[document.documentElement.scrollWidth,document.documentElement.scrollHeight, ...[...document.querySelectorAll("aside")].map(a=>a.scrollHeight-a.clientHeight)]');
      check(overflow[0] <= 1366 && overflow[1] <= 651 && // 1px is the hidden screen-reader node
         overflow[2] <= 0, name + ' overflow ' + overflow);
      if (n < 9) {
        await key('Escape');
        check(await js(`document.querySelectorAll(".levels button")[${n + 1}].disabled`), name + ' next level not locked');
        if (n === 4) { await sleep(400); await shot('levels-list'); }
        await key('Escape');
      }
      // the cursor starts on the first turnable mirror
      const first = lv.pieces[turnable(lv)[0]];
      Object.assign(cursor, { x: first.x, y: first.y });
      const act = async (c) => { if (keyboard) { await moveTo(c); await key(n === 3 ? 'Enter' : ' '); } else await clickCell(n, c); };
      const undo = () => (keyboard ? key('u') : clickEl('#btn-undo'));
      const restart = () => (keyboard ? key('r') : clickEl('#btn-restart'));

      const spare = sol[0];
      await act(spare);
      h = await hud();
      check(h.moves === 1, name + ' turn did not count: ' + h.moves);
      if (!h.overlay && lv.par > 1) { await undo(); check((await hud()).moves === 0, name + ' undo failed'); await act(spare); await act(spare); await restart(); }
      else if (lv.par === 1) { console.log(name + ' solved by its first click'); await restart(); }
      h = await hud();
      check(h.moves === 0 && !h.overlay, name + ' restart failed ' + JSON.stringify(h));
      const locked = lv.pieces.find((p) => p.locked);
      if (locked && !keyboard) { await clickCell(n, locked); check((await hud()).moves === 0, name + ' locked mirror turned'); }
      // level 2 is deliberately solved over par
      if (n === 1) { await act(spare); await act(spare); await act(spare); await act(spare); }
      for (let k = 0; k < sol.length; k++) await act(sol[k]);
      await pastWin(350);
      await shot(name + '-winfx');
      await pastWin(2300);
      h = await hud();
      const want = lv.par + (n === 1 ? 4 : 0);
      check(h.overlay && h.moves === want, name + ' win/moves wrong ' + JSON.stringify(h));
      console.log(name + (keyboard ? ' [keyboard]' : ' [mouse]') + ' par ' + lv.par + ' moves ' + h.moves + ' | ' + h.body.replace(/\s+/g, ' '));
      await shot(name + '-won');
      if (n === 0) { await key('Escape'); await key('Escape'); check((await hud()).overlay, 'Esc twice from win loses the win dialog'); }
      if (n === 9) check(h.overlay === (PACK.chapters.length > 1 ? 'Chapter 1 complete!' : 'All light restored!'), 'wrong screen after 1.10: ' + h.overlay);
      if (n < 9) {
        if (keyboard) await key('n'); else await clickEl('#dialog-buttons .primary');
        await sleep(200);
      }
      if (n === 4) {
        await reload();
        h = await hud();
        check(h.lv === 6, 'after reload expected level 6, got ' + h.lv);
        console.log('stored: ' + await js('localStorage.getItem("lumen.progress.2")'));
        await key('Escape'); await sleep(400); await shot('levels-after-reload'); await key('Escape');
      }
    }
    await shot('end');
    if (PACK.chapters.length > 1) {
      const next = PACK.chapters[1].number;
      await key('n'); await sleep(200);
      const at = await js('document.getElementById("level-number").textContent');
      check(at === next + '.1', 'N after chapter 1 went to ' + at);
      await key('Escape'); await sleep(400);
      check(await js('document.querySelector(".chapter h3").textContent').then((t) => t.startsWith('Chapter ' + next)), 'level list does not open at the current chapter');
      await key('PageUp');
      check(await js('document.querySelector(".chapter h3").textContent') === 'Chapter 1: First Light', 'Page Up does not show chapter 1');
      await clickEl('.levels button:nth-child(10)'); await sleep(200);
    }
    await key('Escape'); await sleep(400); await shot('levels-complete');

    for (const [w, ht] of [[1024, 600], [800, 600]]) {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: ht, deviceScaleFactor: 1, mobile: false });
      await js('window.lumen.loadLevel(9)'); await sleep(100); await settle(); await sleep(400);
      await shot('size-' + w);
    }

    /* ---------- round 2: interaction, storage, flicker, sizes ---------- */
    const load = async (n) => { await js('window.lumen.loadLevel(' + n + ')'); await sleep(50); await settle(); };
    const solveNow = async (n) => { for (const c of solve(LEVELS[n]).solution) await clickCell(n, c); };
    const dlg = () => js('overlay.hidden?"":document.getElementById("dialog-title").textContent');
    const focused = () => js('(document.activeElement.innerText||document.activeElement.id||document.activeElement.tagName).replace(/\\s+/g," ")');
    await size(1366, 650);

    // Things done between the winning click and the win dialog.
    const during = async (label, fn, want) => {
      await load(2); await solveNow(2); await sleep(300); await fn(); await pastWin(2300);
      const h = await hud();
      console.log('delay/' + label + ': level ' + h.lv + ' moves ' + h.moves + ' dialog "' + h.overlay + '"');
      check(want(h), 'delay/' + label + ' ' + JSON.stringify(h));
    };
    await during('click-mirror', () => clickCell(2, solve(LEVELS[2]).solution[0]), (h) => h.moves === 2 && h.overlay === 'Level solved!');
    await during('undo', () => key('u'), (h) => h.moves === 1 && !h.overlay);
    await during('restart', () => key('r'), (h) => h.moves === 0 && !h.overlay);
    await during('next', () => key('n'), (h) => h.lv === 4 && !h.overlay);
    await during('load-other', () => load(5), (h) => h.lv === 6 && h.moves === 0 && !h.overlay);
    await during('esc', () => key('Escape'), (h) => h.overlay === 'Choose a level');
    await during('esc-esc', async () => { await key('Escape'); await key('Escape'); }, (h) => h.overlay === 'Level solved!');
    await during('levels-pick', async () => { await clickEl('#btn-levels'); await clickEl('.levels button:nth-child(1)'); }, (h) => h.lv === 1 && !h.overlay);
    // The very last level: N during the delay opens the end screen at once.
    const last = PACK.levels.length - 1;
    await load(last);
    for (const c of fastSolve(PACK.levels[last]).solution) await page.clickBoard(PACK.levels[last].width, c);
    await key('n'); await sleep(200);
    check(await dlg() === 'All light restored!', 'no end screen after the last level');
    console.log('delay/last-level N: "' + await dlg() + '" focus ' + await focused());
    await key('ArrowRight'); const f1 = await focused(); await sleep(2200);
    console.log('end dialog focus before timer "' + f1 + '", after "' + await focused() + '"');

    // Rapid input.
    await load(3);
    for (let i = 0; i < 40; i++) await clickCell(3, solve(LEVELS[3]).solution[0]);
    console.log('40 rapid clicks: moves ' + (await hud()).moves);
    for (let i = 0; i < 45; i++) await key('u');
    check((await hud()).moves === 0, 'undo after rapid clicks');
    await load(2); await solveNow(2); await pastWin(2300);
    await key('Enter'); await key('Enter'); await key('Enter'); await sleep(200);
    console.log('Enter x3 on win dialog: level ' + (await hud()).lv + ' moves ' + (await hud()).moves);

    // Keyboard only: level list and dialogs.
    await load(0); await key('Escape'); await sleep(400);
    const walk = [await focused()];
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) { await key(k); walk.push(k + ' > ' + await focused()); }
    console.log('level list walk: ' + walk.join(' | '));
    await shot('kbd-levels');
    await key('Escape');
    await load(2); await solveNow(2); await pastWin(2300);
    const w2 = [await focused()];
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp']) { await key(k); w2.push(k + ' > ' + await focused()); }
    console.log('win dialog walk: ' + w2.join(' | '));
    await shot('kbd-win');

    // Flicker: sample the canvas on every frame and look for jumps in brightness.
    const sample = (ms) => send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression:
      `new Promise(done=>{const c=document.getElementById('board'),o=document.createElement('canvas');o.width=160;o.height=120;const x=o.getContext('2d',{willReadFrequently:true});const v=[];const t0=performance.now();(function f(){x.clearRect(0,0,160,120);x.drawImage(c,0,0,160,120);const d=x.getImageData(0,0,160,120).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];v.push(s/(160*120*3));performance.now()-t0<${ms}?requestAnimationFrame(f):done(v)})()})` }).then((r) => r.result.value);
    const jumps = (label, v) => console.log('flicker/' + label + ': ' + v.length + ' frames, mean ' + Math.min(...v).toFixed(1) + '..' + Math.max(...v).toFixed(1) + ', biggest step ' + Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i]))).toFixed(2));
    await load(9); jumps('idle', await sample(2000));
    const p = sample(800); await clickCell(9, solve(LEVELS[9]).solution[0]); jumps('turn', await p);
    await load(9); const q = sample(3000); await solveNow(9); jumps('win', await q);
    const r = sample(1000); await size(1100, 620); jumps('resize', await r); await size(1366, 650);
    await load(7);
    for (let i = 0; i < 3; i++) { await shot('frame-' + i); await sleep(230); }

    // Win animation and the board just before the dialog.
    for (const n of [8, 9]) { await load(n); await solveNow(n); await pastWin(1800); await shot('predialog-' + (n + 1)); await sleep(600); }

    // Hover and keyboard cursor.
    await load(6);
    const at = async (c) => { const b = await js('(()=>{const r=board.getBoundingClientRect();return [r.left,r.top,r.width]})()'); const cell = (b[2] - 28) / LEVELS[6].width; await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b[0] + 14 + (c.x + 0.5) * cell, y: b[1] + 14 + (c.y + 0.5) * cell }); await sleep(150); };
    for (const [label, piece] of [['turnable', LEVELS[6].pieces.find((x) => x.type === 'mirror' && !x.locked)], ['locked', LEVELS[6].pieces.find((x) => x.locked)]]) {
      await at(piece); console.log('hover ' + label + ': cursor ' + await js('board.style.cursor')); await shot('hover-' + label);
    }
    await key('ArrowRight'); await key('ArrowDown'); await shot('cursor-keys');

    // Sizes.
    for (const [w, h] of [[1366, 650], [700, 700], [420, 800], [360, 640]]) {
      await size(w, h); await load(9); await sleep(300); await shot('narrow-' + w);
      const o = await js('[document.documentElement.scrollWidth, document.getElementById("stage").clientHeight, parseFloat(board.style.width), parseFloat(board.style.height)]');
      console.log('size ' + w + 'x' + h + ': scrollWidth ' + o[0] + ' stageH ' + o[1] + ' board ' + o[2] + 'x' + o[3]);
      await key('Escape'); await sleep(300); await shot('narrow-' + w + '-levels'); await key('Escape');
      await solveNow(9); await pastWin(2300); await shot('narrow-' + w + '-end'); await load(9);
    }
    await size(1366, 650);

    // Corrupted storage.
    for (const bad of ['{oops', 'null', '7', '"x"', '[]', '{"unlocked":"9","best":[1,2]}', '{"unlocked":1e99,"best":{"0":-5,"3":"a","99":1}}', '{"best":null,"unlocked":-4}', '{"unlocked":4.7,"best":{"2":0}}']) {
      await js('localStorage.setItem("lumen.progress.2",' + JSON.stringify(bad) + ')');
      const before = errors.length;
      await reload();
      const h = await hud();
      await key('Escape');
      const open = await js('[...document.querySelectorAll(".levels button")].filter(b=>!b.disabled).length');
      console.log('storage ' + bad + ' -> level ' + h.lv + ', open ' + open + ', errors ' + (errors.length - before));
      await key('Escape');
    }
    // A save of the first version, then a second tab that saves something meanwhile.
    const oldSave = '{"unlocked":4,"best":{"0":1,"1":3,"2":2,"3":4}}';
    const stored = async (k) => js('localStorage.getItem("' + k + '")');
    await js('localStorage.removeItem("lumen.progress.2");localStorage.setItem("lumen.progress",' + JSON.stringify(oldSave) + ')');
    await reload();
    check((await hud()).lv === 5, 'old save should start at 1.5');
    await js('localStorage.setItem("lumen.progress.2",' + JSON.stringify('{"version":2,"best":{"Two Birds":2,"Lumen":8},"opened":[]}') + ')');
    await solveNow(4); await sleep(200);
    const best = JSON.parse(await stored('lumen.progress.2')).best;
    check(JSON.stringify(Object.entries(best).sort()) === JSON.stringify(Object.entries({ 'First Light': 1, 'Two Birds': 2, 'Red and Blue': 2, 'Stained Glass': 4, Fork: 3, Lumen: 8 }).sort()),
      'two tabs: wrong merge ' + JSON.stringify(best));
    // Reset: nothing comes back, also not from the old save, which stays untouched.
    await key('Escape'); await sleep(300);
    for (const i of [2, 2]) await clickEl('#dialog-buttons button:nth-child(' + i + ')');
    await reload();
    check((await hud()).lv === 1 && await stored('lumen.progress.2') === '{"version":2,"best":{},"opened":[]}', 'reset did not stay');
    check(await stored('lumen.progress') === oldSave, 'the old save was changed');
    console.log('old save, two tabs, reset: checked');

    console.log('problems: ' + JSON.stringify(problems));
    console.log('console errors: ' + JSON.stringify(errors));
    if (problems.length || errors.length) process.exitCode = 1;
  });
}

const fail = (e) => { console.error(e); process.exitCode = 1; };
const args = process.argv.slice(2);
if (require.main !== module) module.exports = { withGame };
else if (args.includes('--shots')) {
  const which = args[args.indexOf('--shots') + 1];
  if (which === 'all' || /^\d+$/.test(which)) shootChapters(which === 'all' ? which : Number(which), args.includes('--phone')).catch(fail);
  else fail('usage: node tools/playtest.js --shots <chapter number or all> [--phone]');
} else {
  analyse();
  if (!args.includes('--analyse')) browser().catch(fail);
}
