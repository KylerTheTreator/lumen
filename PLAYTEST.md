# Lumen playtest

## Round 1

How: `node tools/playtest.js` drives headless Edge from `file://` at 1366x650 with
real mouse clicks (levels 4 and 9 by keyboard only) and takes the screenshots in
`screenshots/`. It also prints a difficulty analysis (`--analyse` for that alone).

**Works:** all 10 levels win; moves match par; undo, restart, locked mirrors,
level locking, progress after reload, stars over par (level 2 solved in 6),
Esc from the win dialog, end screen. No console errors or warnings. No overflow
at 1366x650 or 1024x600. Not judged: flicker over time (stills only).

**"Follow" test:** turn any not-yet-turned mirror the beam touches, never turn
back (best of taking the first or the last such mirror). "At par" means a player needs no thought beyond chasing the beam.

| # | Level | Follow test | Fun / fair | Weak |
|---|-------|-------------|------------|------|
| 1 | First Light | 1 turn (at par) | Fair, fine intro | Cursor starts on the answer (harmless). |
| 2 | Two Birds | 2 (at par) | Fair, teaches pass-through | Top-left mirror is never used. |
| 3 | Red and Blue | fails | Good: the best early level | |
| 4 | Stained Glass | 5 | Fair, filter is needed | Blue filter and two top mirrors are pure decoys; the board looks scattered. |
| 5 | Fork | 3 (at par) | Fair, splitter needed and taught | Easy to fall through by chasing the beam. |
| 6 | Prism Garden | 4 (at par) | Weak: a "mix" level that solves itself | Two dead mirrors. No new idea. |
| 7 | Rusted Hinges | 4 (at par) | Weak intro to locks | 10 mirrors (7 turnable) on the board for a teaching level; the locked ones barely matter (par 3 if unlocked). One plain mirror is never used. |
| 8 | Crossed Purposes | fails | Good, real colour routing | Busy; two dead mirrors; the splitter in the corner looks like decoration. |
| 9 | Gatekeeper | 6 | Fair but a hard intro | Gate is taught at par 5 with 8 mirrors and 5 walls; the player cannot see the gate rule act before needing it. |
| 10 | Lumen | fails | Good length, satisfying picture when solved | **The gate does nothing**: crystal 1 is lit from the start and must be lit to win, so the gate is open in every winning state (removing it: same par 7, same solutions). |

Each level has only one solution along the beam, which is good.

### Problems, most important first

Levels (core)
1. Level 10's gate is decoration. It should start closed and need its crystal lit by a route the player has to work out.
2. Level 9 is not an easy gate intro. Make it small (about 3 turns, few mirrors), start with the gate closed and visibly blocking a beam, so lighting the crystal visibly opens it. Level 10 (or a later part of 9) can carry the hard use.
3. Levels 5, 6 and 7 solve at par by chasing the beam (6 matters most: it is a mix level). Add wrong turns that lead somewhere plausible. 5 is an intro, so it may stay gentle.
4. Level 7: simpler intro, where a locked mirror visibly forces the route.
5. Decoys and scatter: 4, 6, 7, 8, 10 have pieces no answer uses. Cut the ones that are not a tempting wrong route.
6. Levels 6 and 8 have no hint and show only "Light every crystal." Fine, or give each a short line.
7. Level 4 hint reads badly: "A filter turns white light its colour". Suggest "A filter turns white light into its own colour and stops other colours."

Interface (ui)
1. The win dialog arrives about 1.1 s after the win and dims the board to near black, so the solved light path, the reward, is barely seen. Delay longer (about 2 s) and/or dim much less and place the dialog so the board stays visible.
2. "Solved!" is drawn over the middle of the board, covering a crystal (level 9), and repeats the dialog's "Level solved!". Move it off the pieces or drop it.
3. Gate link: the faint dotted curve runs across other cells (level 10) and is hard to follow; the gate's colour tag (a crystal's "W"/"B" on the gate) suggests the gate only passes that colour. Drop the tag and rely on the number.
4. Minor: at 800x600 the board becomes tiny with the side panel scrolling below (`screenshots/size-800.png`). Not the target size.

Glow, beam shapes, colour letters, locked plates and brass turnable mirrors are
all clear at laptop size.

## Round 2

How: `node tools/playtest.js` again (headless Edge, fresh temp profile), now also
covering actions during the 2 s win delay, rapid clicks, keyboard-only level list
and dialogs, corrupted `localStorage`, per-frame brightness sampling for flicker,
hover and keyboard cursor, and 1366x650, 700x700, 420x800 and 360x640.

**Held up:** all 10 win at par; no console errors. Undo, restart, N, level change
and Esc during the win delay leave no stale dialog; turning is blocked while the
win is pending. 40 rapid clicks count correctly. Nine kinds of bad stored data
load without errors. No flicker (idle, turn and resize steps under 0.25 of 255;
the only jump is the win burst). The dialog now sits beside the solved board.

| # | Level | Par | Verdict (before round 2 fixes) |
|---|-------|-----|---------|
| 1 | First Light | 1 | Good intro. Walls are scenery, harmless. |
| 2 | Two Birds | 2 | Good; teaches pass-through. |
| 3 | Red and Blue | 2 | Good, needs thought. Solved picture is muddy: both colours share the loop. |
| 4 | Stained Glass | 3 | Fair; filter is essential. Mirror (1,0) is used by no solution. |
| 5 | Fork | 3 | Fair, gentle splitter intro. Following the beam can work (54% of random followers). |
| 6 | Prism Garden | 4 | Good now: only 2% of random followers solve it; filters and splitter both essential. |
| 7 | Rusted Hinges | 3 | Fair lock intro; locks matter (par 1 if unlocked). 15% of random followers solve it. |
| 8 | Crossed Purposes | 5 | Best puzzle: following fails in order; every feature matters. |
| 9 | Gatekeeper | 3 | Readable gate intro, but no decision: every follower solves it, and removing the gate changes nothing. |
| 10 | Lumen | 7 | Good long finale, but the gate is still decoration (same par, same single answer without it). |

Par curve 1,2,2,3,3,4,3,5,3,7: the dips at 7 and 9 are feature intros and read well.

Fix requests: **core**: make the gate matter in 10, give 9 one wrong turn, drop or
justify the dead mirror in 4. **ui**: separate overlapping beam colours; N on
level 10 during the delay lets the pending timer rebuild the end dialog and move
focus; dark scrollbar and unclipped level name on narrow windows.

### Changed after round 2 (verified in the browser)

- `204c595`, `8043037` (levels): gates in 9 and 10 now change the answer. Without
  its gate, 9 has par 2 and six solutions (was 3 and one); 10 has par 5 and four.
  9 is no longer solved by every beam follower (15% of random ones). 10 uses
  green instead of blue, so every colour still appears.
- `51e1f62` (UI): beams of different colours run side by side (level 3 solved is
  now readable); N on level 10 no longer lets the pending timer steal focus;
  portrait and narrow windows stack the panel, with a dark scrollbar and the
  full level name.
- After the fixes: 28 tests pass, solver pars match, all 10 levels win in the
  browser, no console errors.

### Verdicts after the fixes

1, 2, 3, 5, 6, 7, 8: as in the table above (level 3's muddy picture is fixed).
4: unchanged, fair. 9: **fair and now a real gate lesson**, with a wrong turn
available. 10: **good finale; the gate matters**.

### Still weak

- 1, 2, 4, 5, 7 and 9 can still be solved at par by always turning the
  furthest mirror on the beam. 3, 6, 8 and 10 defeat both fixed following rules.
- 4: mirror (1,0) is used by no solution (left in).
- Small windows: the board is small on level 10 and the side panel scrolls.
- Pressing Enter repeatedly on the win dialog goes to the next level and then
  turns a mirror there (undo fixes it).
- Flicker was judged by brightness sampling and a few stills, not by watching;
  no human has played it yet.

### New layouts for 6 and 10 (`704aebe`, verified in the browser)

Only those two levels changed. 30 tests pass, solver pars match, all 10 levels
win at par or as scripted, no console errors.

- 6 Prism Garden (par 4): fair and better. Both fixed following rules now fail
  (17% of random followers solve it), and every mirror is used.
- 10 Lumen (par 7): good finale, busier when solved but readable. Both following
  rules fail (0% of 200 random followers). The gate matters (par 5 without it);
  the locks matter a little (unlocked: same par, a second answer).

## Round 3: chapters 2 to 11

**Who played:** AI agents, not people. They worked from text drawings of the boards,
tracing beams by hand, and never saw the glowing board while playing. **No person has
played these 64 levels yet.** "Strong" below means that the level asked for a real
idea and careful reasoning found it; it does not say how hard or how much fun a
person will find it.

**How:**
- Each level was played blind: plan a route from the start board, then enter it in a
  simulator. The designer's idea and the checker's figures were read only afterwards.
- Naive players were simulated: always turning the last mirror on a beam, or grabbing
  whatever lights a crystal next. Pieces were removed one at a time to see whether
  they mattered.
- Weak levels got a new start position, a changed board or a new place in the order.
  19 of the changed levels were then played blind a second time.
- In the browser (`node tools/playtest.js --shots all`), all 74 levels win at par
  with real mouse clicks, without console errors.

**Verdicts on the final versions** (the latest test of each level counts):

| Chapter | Strong | Fine |
|---|---|---|
| Both Sides | Trading Places, Pretzel, Three-Part Song, Two-Way Street | Two Faces, Boomerang, The Bolt |
| Long Roads | Next Door, Side Entrance, Road Closed, Switchback, Over the Roof | Round Trip |
| Stained Light | Before the Dye, Give Way, One Green Pane, Nose to Nose, White Thread | The Blue Room, Rose Window (fine to strong) |
| Branches | Inkwell, Fool's Half, Totem, Revolving Door, Afterglow, Candelabra | Wishbone |
| Rust | Fire Escape, Cold Shoulder, Hairpins, Dye Works, Iron Heart | Birdcage |
| Clockwork | Turnstile, Fair Trade, Wheels Within, Split Shift, Tick Tock | Latchkey, Dominoes |
| Small Rooms | Heart Mirror, Two Dyes, Borrowed Key, The Narrow Hall, Same Stairs, Back Door | Second Pass |
| Variations | False Friend, Outward Bound, Homeward Bound, No, After You | Old Friend, After You (fine to strong) |
| Interference | The Blue Key, Carpool, Two Locksmiths, Full Spectrum | Change of Coat, The Long Way In (fine to strong) |
| Cathedral | The Crossing, Processional, Antiphon, Flying Buttress, Last Light | |

**What playtesting changed**, for example:
- Give Way was two mirrored halves, each a plain chase; it is a new board now.
- The Bolt could be solved without the bolt; its ring was rebuilt.
- Latchkey, Wheels Within, Road Closed, The Blue Key and Old Friend / False Friend
  got new start positions, so that chasing the beam no longer gives the answer away.
- Processional was a walk with one idea at its start. Moving a gate made the tempting
  way home stop at the last door.
- Iron Heart (three separate jobs) and Paint Drip (now Back Door) were replaced by new
  boards, each played blind once.
- Change of Coat was solved at par by the lazy player; three mirrors now start turned.

**Still weak or untested:**
- The Bolt has four answers. All use the same idea.
- Birdcage and The Long Way In are partly separate jobs: each colour needs its own
  turns, and none of them serves both.
- After You: the gate opens by itself on the natural route, so a player may not
  notice it. That sets up No, After You.
- Last Light keeps its par of 11 without its gates (two answers instead of one): the
  gates tell the story more than they make the puzzle.
- The step in difficulty from chapter 1 to chapter 2 has not been judged by a person,
  nor has the order of the chapters.

## Round 4: every part has to matter

**Why:** the game's owner played up to level 2.6 and found that its green lamp and crystal had
nothing to do with the rest of the puzzle. The checker had seen nothing wrong.

**How:**
- A new measure in tools/check.js finds lamps with nothing at stake and crystals that no
  turn can put out. Both are errors now (see PLAN.md, "Checker").
- An AI critic read all 74 boards with their answers; two AI designers fixed what failed and
  then played each other's new boards blind, from text drawings. They had read the
  critic's notes on the old boards, so this was not fully blind. **No person has played the new
  boards yet.**

**Changed boards** (names kept; where the rounds above describe these levels, they mean the
old boards):

| Level | Par | What was wrong | Idea now | Blind play |
|---|---|---|---|---|
| 1.1 First Light | 1 | two idle walls | same board without them | - |
| 1.2 Two Birds | 2 | a crystal lit for free | one turn reaches one crystal, only the long road both | fine |
| 1.3 Red and Blue | 2 | blue did nothing | blue's quick way home needs a mirror red needs the other way | fine |
| 1.4 Stained Glass | 3 | a crystal lit for free | run the ring backwards, so that the filter comes first | strong |
| 1.5 Fork | 3 | the split did not matter | only the half next to the near crystal can reach the far one | strong |
| 1.7 Rusted Hinges | 3 | no use for the lock | the one mirror you want to turn is the bolted one | strong |
| 1.8 Crossed Purposes | 5 | blue did nothing | blue needs three mirrors of white's loop turned the other way | strong |
| 1.10 Lumen | 7 | a crystal lit for free | same board without it | - |
| 2.3 The Bolt | 4 | four answers | one answer; red's quick road uses blue's corners | strong |
| 2.6 Three-Part Song | 7 to 6 | green did nothing | each pair of colours shares one mirror, back to back | strong |
| 6.2 Cold Shoulder | 4 | blue was a chore | blue's one-turn way runs through red's loop | fine |
| 6.3 Birdcage | 5 | two separate puzzles | each light falls past the wrong bird and circles under the cage | strong |
| 9.1 / 9.2 | 5 to 4 | one lamp asleep on each board | both want the short way; the middle crystal decides who gets it | fine / strong |
| 9.3 / 9.4 | 5 to 4 | blue did nothing | moving the pane turns the traffic of both colours round | strong / strong |
| 10.1 Change of Coat | 5 | red was a chore | red's quick road needs one of white's mirrors the other way | fine |
| 10.2 The Blue Key | 5 | two mirrors nobody would try | same board without them | - |
| 10.4 The Long Way In | 8 to 7 | 15 mirrors, joined only by a gate | 10 mirrors, 9 of them needed by both colours | strong |
| 11.4 Flying Buttress | 8 | crystals lit for free, an errand along the roof | the right tower gets its light only from the left one | strong |

Hints or idea lines corrected: 3.2, 3.5, 4.5, 5.4, 6.5, 8.4, 9.1, 9.3, 11.2.

**Still weak or open:**
- The same trick several times: "white crystal first, then the filter" is the key to 4.1, 4.5,
  4.7, 8.1 and 10.1; 11.1 and 11.5 have the same plan as 7.7 (each colour opens the other's gate).
- 1.6: its two halves are separate errands. 3.2 is close to 3.3. 4.5: the two lamps want their one shared
  mirror the same way.
- 8.7: the red pane and its crystal only use up a spare half beam. 10.5: crystal d looks added to
  remove a second answer.
- Most locks in chapter 6 change nothing when unlocked.
