# Lumen

An original puzzle game for the browser: guide beams of light to crystals by
turning mirrors. Plain HTML, CSS and JavaScript (canvas), no libraries, no build
step: opening `index.html` from disk plays the game.

**Play it at https://kylerthetreator.github.io/lumen/**, on a phone or a computer.
On a phone, "Add to Home Screen" in the browser's menu opens it without the browser
around it. Progress stays on the device it was made on.

## The game

- A grid board. Light sources send a beam in a straight line. **Mirrors** (`/`
  and `\`) reflect it 90 degrees; the player clicks a mirror to turn it.
  **Walls** stop the beam. A level is won when every **crystal** is lit.
- Later levels add, one at a time, each introduced by an easy level first:
  **coloured light** (a crystal needs its own colour), **filters** (pass one
  colour only), **splitters** (send the beam two ways), **locked mirrors** (cannot
  be turned), **gates** (open while a given crystal is lit).
- **74 levels in 11 chapters.** Chapter 1 has 10 levels, easy to hard, and teaches
  every piece; the chapters after it each explore one idea. A move counter, an undo, a
  restart, and a "par" (the fewest turns that solve the level). Progress is kept
  in the browser (localStorage). Mouse and keyboard both work.
- It should look and feel good: glowing beams, a clear win moment, readable on a
  laptop screen, no flicker, no errors in the browser console.

## Done means

- A **solver** (`node tools/solve.js`) proves every level can be solved and
  finds its par; par goes up (roughly) through chapter 1. The levels in the game
  use the solver's par.
- `node --test` covers the beam rules (every piece), win detection, undo, every
  level of every chapter, saved progress and the solver; all passing.
- The game has been **played in a real browser** (headless Edge is on this
  machine) level by level, with screenshots. A `PLAYTEST.md` notes, per level,
  whether it was fun and fair, what was changed, and what is still weak.
- At least **two rounds** of playtest, then fixes, after the first complete
  version. A short "How to play" section is added to this README.

## How to play

Open `index.html` in a browser. Light every crystal to win the level.

- **Turn a mirror:** tap or click it, or move the cursor with the arrow keys and press
  Enter or Space. Round brass mirrors turn; square riveted plates with a padlock
  are locked.
- **U** undo, **R** restart, **N** next level (once solved), **Esc** level list.
- **Par** is the fewest turns that solve the level. Match it for three stars.
- **Colours** also have a letter and a shape: white W (diamond), red R
  (triangle), green G (square), blue B (circle). A crystal lights only for
  exactly its own colour, and shows rays when lit.
- **Filters** turn white light into their colour, pass that colour, and stop
  others. **Splitters** (dashed glass) send the beam straight on and reflect it.
- Light is fast, but not instant: after a turn you can watch it run. A beam breaks at a
  mirror and runs unbroken through a splitter or a crossing. `index.html?light=60` makes it
  slower (ms per cell, normally 40), `?light=0` instant.
- **Gates** open while the crystal with the same number is lit; a dashed wire
  joins the two. **Walls** stop light.

### Chapters

| # | Chapter | Levels | About |
|---|---------|--------|-------|
| 1 | First Light | 10 | Every piece, one at a time |
| 2 | Both Sides | 7 | Mirrors that work on both faces |
| 3 | Long Roads | 6 | Walls that force the long way round |
| 4 | Stained Light | 7 | Filters, and when to dye the light |
| 5 | Branches | 7 | Splitters: one beam becomes several |
| 6 | Rust | 6 | Locked mirrors as fixed rails |
| 7 | Clockwork | 7 | Gates that open in the right order |
| 8 | Small Rooms | 7 | Small boards, tight spots |
| 9 | Variations | 6 | Three pairs of boards that differ in one thing |
| 10 | Interference | 6 | Several beams that need each other |
| 11 | Cathedral | 5 | Large boards with everything, and the ending |

Levels are numbered inside their chapter: 2.3 is the third level of chapter 2.
Inside a chapter they unlock in order. A chapter opens when at least half the
levels of the chapter before it are solved, so one hard level never stops you.
**Esc** opens the level list at the current chapter; pick a chapter with the mouse,
the arrow keys or Page Up and Page Down, and press Enter to go to its levels. Progress is saved in the browser when
storage is available.

## Adding levels

1. Add the level to its file: `js/levels.js` is chapter 1, `js/chapters/02.js`
   and so on are the others. PLAN.md describes the format.
2. `node tools/check.js 2` checks chapter 2 (also that no lamp or crystal is left out of the
   puzzle); `node tools/check.js 2 3` draws level
   2.3 and its answer.
3. `node tools/playtest.js --shots 2` solves the chapter in headless Edge with real
   clicks and puts screenshots in `.scratch/shots/` (`--shots all`: every chapter).
   With `--phone` it does the same on a phone screen, with taps.
4. `node --test` checks everything. `node tools/solve.js` lists all answers.

For a new chapter, copy a chapter file to the next number, change its name, blurb
and the number near its end, and add it to `IDS` in `js/pack.js` and to
`index.html`.

Saved progress goes by level name: levels can be added, removed or moved freely,
but a renamed level loses its score.

## Publishing

`sh tools/publish.sh "What changed"` puts the last commit online: GitHub Pages serves
the `main` branch of github.com/KylerTheTreator/lumen. Each run adds one commit there
with the files as they are; the history of this folder stays on the computer.
