// The ten Lumen levels. x goes right, y goes down, (0,0) is the top left.
// Check with: node tools/solve.js
(function (root) {
  'use strict';
  var levels = [
    { name: 'First Light', hint: 'Click a mirror to turn it. Guide the beam to the crystal.', width: 6, height: 5, par: 1, pieces: [
      { type: 'source', x: 0, y: 0, dir: 'E', color: 'white' },
      { type: 'crystal', x: 0, y: 4, color: 'white', id: 'a' },
      { type: 'mirror', x: 5, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 0, orient: '\\', locked: false },
      { type: 'wall', x: 1, y: 3 },
      { type: 'wall', x: 3, y: 3 }
    ] },
    { name: 'Two Birds', hint: 'One beam can light several crystals: it passes right through them.', width: 7, height: 6, par: 2, pieces: [
      { type: 'source', x: 6, y: 2, dir: 'W', color: 'white' },
      { type: 'crystal', x: 3, y: 2, color: 'white', id: 'a' },
      { type: 'crystal', x: 5, y: 0, color: 'white', id: 'b' },
      { type: 'mirror', x: 0, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 2, orient: '/', locked: false },
      { type: 'wall', x: 3, y: 4 }
    ] },
    { name: 'Red and Blue', hint: 'A crystal only lights for a beam of its own colour.', width: 7, height: 6, par: 2, pieces: [
      { type: 'source', x: 0, y: 2, dir: 'E', color: 'red' },
      { type: 'source', x: 6, y: 5, dir: 'W', color: 'blue' },
      { type: 'crystal', x: 5, y: 5, color: 'red', id: 'a' },
      { type: 'crystal', x: 3, y: 5, color: 'blue', id: 'b' },
      { type: 'mirror', x: 1, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 0, orient: '\\', locked: false },
      { type: 'wall', x: 4, y: 4 },
      { type: 'wall', x: 5, y: 3 }
    ] },
    { name: 'Stained Glass', hint: 'A filter turns white light into its own colour and stops other colours.', width: 8, height: 6, par: 3, pieces: [
      { type: 'source', x: 0, y: 4, dir: 'E', color: 'white' },
      { type: 'crystal', x: 3, y: 5, color: 'red', id: 'a' },
      { type: 'crystal', x: 5, y: 4, color: 'red', id: 'b' },
      { type: 'filter', x: 2, y: 4, color: 'red' },
      { type: 'mirror', x: 1, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 7, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 7, y: 2, orient: '\\', locked: false }
    ] },
    { name: 'Fork', hint: 'A splitter sends the beam straight on and also reflects it. It cannot be turned.', width: 8, height: 6, par: 3, pieces: [
      { type: 'source', x: 0, y: 0, dir: 'S', color: 'white' },
      { type: 'crystal', x: 3, y: 4, color: 'white', id: 'a' },
      { type: 'crystal', x: 1, y: 1, color: 'white', id: 'b' },
      { type: 'crystal', x: 0, y: 2, color: 'white', id: 'c' },
      { type: 'splitter', x: 0, y: 4, orient: '\\' },
      { type: 'mirror', x: 7, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 7, y: 1, orient: '\\', locked: false },
      { type: 'wall', x: 3, y: 1 }
    ] },
    { name: 'Prism Garden', hint: 'Plan which half of the split beam gets which colour.', width: 8, height: 7, par: 4, pieces: [
      { type: 'source', x: 3, y: 0, dir: 'S', color: 'white' },
      { type: 'crystal', x: 5, y: 0, color: 'red', id: 'a' },
      { type: 'crystal', x: 5, y: 1, color: 'blue', id: 'b' },
      { type: 'filter', x: 5, y: 2, color: 'red' },
      { type: 'filter', x: 5, y: 5, color: 'blue' },
      { type: 'splitter', x: 3, y: 4, orient: '\\' },
      { type: 'mirror', x: 4, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 7, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 7, y: 0, orient: '/', locked: false }
    ] },
    { name: 'Rusted Hinges', hint: 'Bolted mirrors cannot be turned. Work with them.', width: 7, height: 6, par: 3, pieces: [
      { type: 'source', x: 6, y: 4, dir: 'W', color: 'white' },
      { type: 'crystal', x: 2, y: 4, color: 'white', id: 'a' },
      { type: 'crystal', x: 3, y: 5, color: 'white', id: 'b' },
      { type: 'mirror', x: 1, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 0, y: 2, orient: '/', locked: true },
      { type: 'mirror', x: 3, y: 2, orient: '/', locked: true }
    ] },
    { name: 'Crossed Purposes', hint: 'Work backwards from the crystals.', width: 9, height: 7, par: 5, pieces: [
      { type: 'source', x: 4, y: 0, dir: 'S', color: 'white' },
      { type: 'source', x: 0, y: 3, dir: 'E', color: 'blue' },
      { type: 'crystal', x: 2, y: 5, color: 'red', id: 'a' },
      { type: 'crystal', x: 2, y: 3, color: 'blue', id: 'b' },
      { type: 'crystal', x: 4, y: 3, color: 'blue', id: 'c' },
      { type: 'filter', x: 6, y: 4, color: 'red' },
      { type: 'splitter', x: 8, y: 6, orient: '/' },
      { type: 'mirror', x: 1, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 6, orient: '\\', locked: false },
      { type: 'mirror', x: 8, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 8, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 4, orient: '/', locked: true },
      { type: 'mirror', x: 8, y: 5, orient: '\\', locked: true }
    ] },
    { name: 'Gatekeeper', hint: 'A gate is open only while its matching crystal is lit.', width: 7, height: 6, par: 3, pieces: [
      { type: 'source', x: 6, y: 5, dir: 'N', color: 'white' },
      { type: 'source', x: 2, y: 0, dir: 'S', color: 'white' },
      { type: 'crystal', x: 4, y: 1, color: 'white', id: 'a' },
      { type: 'crystal', x: 0, y: 5, color: 'white', id: 'b' },
      { type: 'gate', x: 6, y: 3, crystal: 'a' },
      { type: 'mirror', x: 6, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 1, orient: '\\', locked: false }
    ] },
    { name: 'Lumen', hint: 'Everything at once.', width: 10, height: 8, par: 7, pieces: [
      { type: 'source', x: 0, y: 7, dir: 'E', color: 'white' },
      { type: 'source', x: 0, y: 1, dir: 'E', color: 'white' },
      { type: 'crystal', x: 6, y: 4, color: 'white', id: 'a' },
      { type: 'crystal', x: 2, y: 1, color: 'white', id: 'b' },
      { type: 'gate', x: 7, y: 2, crystal: 'a' },
      { type: 'mirror', x: 7, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 9, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 8, y: 2, orient: '/', locked: false },
      { type: 'crystal', x: 7, y: 4, color: 'red', id: 'c' },
      { type: 'crystal', x: 9, y: 7, color: 'green', id: 'd' },
      { type: 'filter', x: 6, y: 1, color: 'red' },
      { type: 'filter', x: 7, y: 7, color: 'green' },
      { type: 'splitter', x: 4, y: 1, orient: '\\' },
      { type: 'mirror', x: 4, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 8, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 9, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 7, orient: '\\', locked: false },
      { type: 'mirror', x: 6, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 7, y: 5, orient: '/', locked: true },
      { type: 'mirror', x: 6, y: 7, orient: '\\', locked: true }
    ] }
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = levels;
  else root.LumenLevels = levels;
})(typeof window !== 'undefined' ? window : this);
