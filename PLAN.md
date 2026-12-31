# Lumen: team plan and contract

README.md is the brief. This file fixes the shared decisions. Change it only via the lead.

## Who owns which files (only edit your own)
- core: `js/engine.js`, `js/levels.js`, `js/chapters/*.js`, `tools/check.js`, `tools/solve.js`, `test/*.test.js`
- ui: `index.html`, `style.css`, `js/ui.js`, `js/pack.js`, `js/progress.js`, README.md "How to play"
- playtester: `tools/playtest.js`, `screenshots/`, `PLAYTEST.md`

Everyone works in the same folder. Commit only your own files, by path
(`git add <paths>` then `git commit -m "..." -- <paths>`). Never `git add -A`,
never reset, stash, checkout or rebase. Stay on the current branch.

## Technical rules
- Classic `<script>` tags only (no ES modules: the game runs from file://).
- Every file in `js/` except `ui.js` works in both browser and Node: a browser
  global, and `module.exports` in Node.
- Script order: levels.js, chapters/*.js, pack.js, progress.js, engine.js, light.js,
  dev.js, ui.js. No libraries, no build.

## Layout of files
| File | Global | What |
|---|---|---|
| `js/levels.js` | `LumenLevels` | chapter 1, a plain array of levels |
| `js/chapters/NN.js` | `LumenChapters['NN']` | `{name, blurb, levels}` of chapter NN |
| `js/pack.js` | `LumenPack` | joins them: `{levels, chapters: [{number, name, blurb, start, count}]}`; empty chapters are left out |
| `js/progress.js` | `LumenProgress` | saved progress, unlock rules, level numbers (no DOM) |
| `js/engine.js` | `LumenEngine` | beam rules and moves |
| `js/light.js` | `LumenLight` | when light arrives and when it is gone, and where beams and their symbols are drawn (no DOM) |
| `js/ui.js` | `lumen` (test hooks) | everything on screen |
| `tools/check.js` | | fast solver and quality checks |
| `tools/solve.js` | | table of answers; exports the exhaustive solver |
| `tools/playtest.js` | | headless Edge: chapter 1 in full, or `--shots` |

`.scratch/` holds screenshots, drafts and playtest notes. It is not part of the game
and can be deleted.

## Level format
```js
{ name: "First Light", hint: "short teaching text or ''",
  idea: "what the player has to realise", width: 7, height: 6, par: 1,
  pieces: [
   {type:"source",  x:0, y:2, dir:"E", color:"white"},   // dir N E S W
   {type:"mirror",  x:3, y:2, orient:"/", locked:false},
   {type:"splitter",x:4, y:2, orient:"\\"},              // never turnable
   {type:"wall",    x:1, y:1},
   {type:"crystal", x:3, y:0, color:"white", id:"a"},
   {type:"filter",  x:2, y:2, color:"red"},
   {type:"gate",    x:5, y:2, crystal:"a"} ] }
```
x to the right, y down, (0,0) top left. Colours: white, red, green, blue.
- `idea`: one sentence for designers and reviewers. The game never shows it.
- `name`: unique in the whole game. `hint`: at most 110 characters.
- Boards are 4 to 12 wide and 4 to 9 high, with up to about 30 pieces.
- Exactly one answer at par, and no mirror that no beam can reach
  (`tools/check.js` reports both).
- Crystals that open gates are numbered in the order of the gates in `pieces`.

## Beam rules
- Turning a mirror toggles `/` and `\`. Locked mirrors cannot be turned.
- `/` sends E->N, N->E, W->S, S->W. `\` sends E->S, S->E, W->N, N->W.
- Walls, sources and closed gates stop a beam. So does the board edge.
- Splitter: the beam goes straight on AND reflects as a mirror of that orient.
- Filter: white comes out in the filter's colour; the same colour passes; others stop.
- Crystal: the beam passes through. Lit only by a beam of exactly its colour
  (white crystal needs white).
- Gate: open while its crystal is lit. Evaluate from all gates closed, trace,
  open, repeat until stable (so a gate can never hold itself open).
- Beam loops must terminate. Win = every crystal lit.

## Engine API (`LumenEngine`)
- `createGame(level)` -> game `{level, orients, history, moves}` (orients: one per piece index; does not mutate level)
- `turn(game,x,y)` -> true if a mirror turned
- `undo(game)` -> true if something was undone (moves goes down by 1)
- `restart(game)`
- `trace(game)` -> `{segments:[{x1,y1,x2,y2,color}], lit:[crystal ids], openGates:[piece indexes], won:bool}`
  Segments are one cell step each, between cell centres in grid coordinates
  (the last one may end at the edge or at the blocker: end it half a cell in).
  No duplicate segments.

## Solver (`tools/solve.js`)
`require` gives `solve(level)` -> `{solvable, par, solution:[{x,y}], solutionCount}`.
Run as a script it prints a table for all chapters, using the fast solver of
`tools/check.js`, and exits non-zero if any level is unsolvable or its `par` differs.

## Checker (`tools/check.js`)
`node tools/check.js [chapter] [level]` prints one line per level, and exits non-zero
if any level has an ERROR. Columns:
- `mirrors`: turnable mirrors. `keep`: those the answer uses unturned. `decoy`: those
  no answer uses. `2side`: mirrors the answer hits on both faces.
- `shared`: needed mirrors that two or more sources need. `apart`: apart sources.
- `par`; `answers`: different winning pictures (want 1); `states`: different light
  pictures the board can show.
- `follow`: does a player win who turns each mirror a beam touches once, always the
  first, always the last, or (percent of 200 runs) a random one?
- `lazy moves`: moves needed by a lazy player who looks at one beam at a time and
  turns the last mirror on it, or first grabs any turn that lights one more crystal.
  `-`: does not get there within twice par plus 6. At or below par is a warning: the
  level needs no idea.

**Parts that have nothing to do with each other.** A source's *needed* mirrors are
the turnable mirrors on its light's way (in the answer) to the crystals it lights,
up to the last of them; what the beam does after that does not count. A gate's
crystal is lit first, by its own way. These are ERRORs:
- An *apart* source: no needed mirror is needed by another source, no gate links its
  way with another's (either direction), and its par alone (fewest turns that light
  just its crystals) equals the turns it takes in the answer. So two colours that only
  compete for a mirror are not apart. A level with only one working source has none.
- An *idle* source: it lights nothing the answer needs.
- A *free* crystal: lit in every light picture the board can show.

WARNING "colours do not get in each other's way": two or more working sources, each
with par alone equal to its turns, no gate between sources, and at most one shared
needed mirror.

With a level number it also lists, per source, the crystals it lights, its needed and
shared mirrors, turns, par alone and whether that cheapest way alone clashes with the
others (par alone below turns), and draws the board and its answer. Levels should resist
these naive players; chapter 1 is the exception.

## Chapter order
1 First Light, 2 Both Sides, 3 Long Roads, 4 Stained Light, 5 Branches, 6 Rust,
7 Clockwork, 8 Small Rooms, 9 Variations, 10 Interference, 11 Cathedral. Each opens
with its easiest level. The two boards of a pair in Variations stay next to each
other, and Last Light stays the last level: the game ends after it.

## Level curve of chapter 1
1-2 mirrors and walls; 3 colour (intro); 4 filters (intro); 5 splitters (intro);
6 mix; 7 locked mirrors (intro); 8 mix; 9 gates (intro); 10 everything.
Intros are easy. Par rises roughly from 1 to 10. No level starts won.

## Browser hooks (for ui and playtester)
- `window.lumen.loadLevel(i)` (index in `LumenPack.levels`, ignores locks), `window.lumen.game`
  (current game object), for testing only.
- The game moves at once; the light on screen follows (`js/light.js`).
  `lumen.settled` is true when nothing on the board is moving any more (light, its afterglow, mirrors;
  the symbols on the beams flow for ever). `lumen.winTime` is the clock time at which the last
  crystal of a solved board lights up (0 while unsolved); the win dialog comes
  `WIN_DELAY` later.
- One clock drives everything on screen. `lumen.clock.freeze()` stops it and returns
  its time, `lumen.clock.set(ms)` stops it at `ms` and redraws, `lumen.clock.now()`
  reads it, `lumen.clock.resume()` lets it run on from where it is. A click on a
  stopped board happens at that time, so `set` can then walk through the frames of one
  turn. Setting a time before the last change of the board shows nothing useful.
- `index.html?light=60`: light takes 60 ms per cell (default `LIGHT_MS_PER_CELL` in
  `js/ui.js`); `?light=0` is instant, as is the reduced-motion setting of the system.
- localStorage key `lumen.progress.2`: `{version: 2, best: {level name: moves},
  opened: [level names]}`. Before a win is saved, what is stored is merged in, so two
  open tabs do not erase each other's progress.
- The first version of the game used the key `lumen.progress`, with `{unlocked, best:
  {index: moves}}` for the ten levels of chapter 1. It is read only while the new key
  does not exist, and never written or deleted: it stays as a backup.
- Rules: `js/progress.js`.
- `index.html?trial`: the blind trial page (`js/trialmode.js`, order in `js/trialpack.js`,
  levels in `js/trial.js`); its records are in localStorage `lumen.trial`, the normal game
  loads none of it.
- Developer tools (`js/dev.js`): "Developer" in the level list leads to the trial page and
  has "Unlock all levels" (localStorage `lumen.dev`), which changes what may be opened and
  nothing that is saved. The top of `js/dev.js` says how to remove it and the trial page.
