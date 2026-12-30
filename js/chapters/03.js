// Lumen chapter 3: Long Roads. Check with: node tools/check.js 3
(function (root) {
  'use strict';
  var chapter = { name: 'Long Roads', blurb: 'Walls close the short way. Light takes the long one.', levels: [
    { name: 'Next Door', hint: 'Neighbours, with a wall between them. There is no short way.', idea: 'A wall stands between two neighbouring crystals, so the beam lights one and has to circle the whole board to reach the other.', width: 6, height: 6, par: 3, pieces: [
      { type: 'source', x: 0, y: 2, dir: 'E', color: 'white' },
      { type: 'crystal', x: 3, y: 3, color: 'white', id: 'a' },
      { type: 'crystal', x: 1, y: 3, color: 'white', id: 'b' },
      { type: 'mirror', x: 1, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 5, orient: '\\', locked: false },
      { type: 'wall', x: 2, y: 3 }
    ] },
    { name: 'Side Entrance', hint: 'Read the wall first. Which way does it leave open?', idea: 'The far crystal is lit at the start and has to be let go: the beam lights the near one first and, with the column walled off, comes back to the top row from below.', width: 7, height: 5, par: 4, pieces: [
      { type: 'source', x: 0, y: 0, dir: 'E', color: 'green' },
      { type: 'crystal', x: 3, y: 3, color: 'green', id: 'a' },
      { type: 'crystal', x: 6, y: 0, color: 'green', id: 'b' },
      { type: 'mirror', x: 2, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 0, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 0, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 2, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 4, orient: '\\', locked: false },
      { type: 'wall', x: 6, y: 1 }
    ] },
    { name: 'Road Closed', hint: 'One small wall, one very long detour.', idea: 'A wall fills the one-step gap between two mirrors, so after lighting the near crystal from behind the beam must go round the whole right side.', width: 8, height: 5, par: 5, pieces: [
      { type: 'source', x: 3, y: 0, dir: 'S', color: 'red' },
      { type: 'crystal', x: 6, y: 3, color: 'red', id: 'a' },
      { type: 'crystal', x: 3, y: 2, color: 'red', id: 'b' },
      { type: 'mirror', x: 4, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 7, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 7, y: 4, orient: '/', locked: false },
      { type: 'wall', x: 4, y: 2 }
    ] },
    { name: 'Round Trip', hint: 'Home is one step from the lamp. Take the scenic way.', idea: 'The crystal beside the lamp comes last: the beam must circle past the wall and return to the back of the first mirror it met.', width: 9, height: 5, par: 6, pieces: [
      { type: 'source', x: 0, y: 1, dir: 'E', color: 'blue' },
      { type: 'crystal', x: 0, y: 0, color: 'blue', id: 'a' },
      { type: 'crystal', x: 6, y: 3, color: 'blue', id: 'b' },
      { type: 'mirror', x: 3, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 8, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 8, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 8, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 8, y: 4, orient: '/', locked: false },
      { type: 'wall', x: 8, y: 2 }
    ] },
    { name: 'Switchback', hint: 'Blue has the longer road. Red needs one of the same corners.', idea: 'A wall cuts blue off from the crystal just above its loop, so blue crosses its own path and goes round the edge, over the back of a mirror red uses too.', width: 7, height: 6, par: 6, pieces: [
      { type: 'source', x: 0, y: 0, dir: 'E', color: 'red' },
      { type: 'source', x: 6, y: 5, dir: 'W', color: 'blue' },
      { type: 'crystal', x: 3, y: 2, color: 'blue', id: 'a' },
      { type: 'crystal', x: 1, y: 5, color: 'red', id: 'b' },
      { type: 'crystal', x: 4, y: 0, color: 'blue', id: 'c' },
      { type: 'mirror', x: 2, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 5, orient: '\\', locked: false },
      { type: 'wall', x: 4, y: 1 }
    ] },
    { name: 'Over the Roof', hint: 'Red starts in sight of its goal, and still has the longest road.', idea: 'The wall splits the bottom road, so red has to climb over the top on two mirrors that blue also needs, and ends beside its own lamp.', width: 7, height: 7, par: 6, pieces: [
      { type: 'source', x: 6, y: 0, dir: 'W', color: 'red' },
      { type: 'source', x: 0, y: 4, dir: 'E', color: 'blue' },
      { type: 'crystal', x: 3, y: 0, color: 'red', id: 'a' },
      { type: 'crystal', x: 6, y: 4, color: 'blue', id: 'b' },
      { type: 'crystal', x: 1, y: 5, color: 'blue', id: 'c' },
      { type: 'mirror', x: 2, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 6, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 6, orient: '\\', locked: false },
      { type: 'wall', x: 3, y: 4 }
    ] }
  ] };
  if (typeof module !== 'undefined' && module.exports) module.exports = chapter;
  else (root.LumenChapters = root.LumenChapters || {})['03'] = chapter;
})(typeof window !== 'undefined' ? window : this);
