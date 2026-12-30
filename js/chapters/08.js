// Lumen chapter 8: Small Rooms. Check with: node tools/check.js 8
(function (root) {
  'use strict';
  var chapter = { name: 'Small Rooms', blurb: 'Everything in plain sight, nothing in plain reach.', levels: [
    { name: 'Second Pass', hint: 'The light may meet a crystal more than once.', idea: 'The filter dyes the light at once, so the white crystal must be met first, and the red ones on a second pass over the same crossing.', width: 6, height: 5, par: 4, pieces: [
      { type: 'source', x: 5, y: 3, dir: 'W', color: 'white' },
      { type: 'crystal', x: 3, y: 2, color: 'white', id: 'a' },
      { type: 'crystal', x: 3, y: 3, color: 'red', id: 'b' },
      { type: 'crystal', x: 2, y: 4, color: 'red', id: 'c' },
      { type: 'filter', x: 4, y: 2, color: 'red' },
      { type: 'mirror', x: 3, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 4, orient: '\\', locked: false }
    ] },
    { name: 'Back Door', hint: 'A quick win can leave someone else in the dark.', idea: 'One turn sends red through the bolt to both its crystals, but blocks green; red must leave its first mirror alone, circle and return to its other side.', width: 6, height: 5, par: 4, pieces: [
      { type: 'source', x: 3, y: 0, dir: 'S', color: 'red' },
      { type: 'source', x: 5, y: 2, dir: 'W', color: 'green' },
      { type: 'crystal', x: 4, y: 2, color: 'red', id: 'a' },
      { type: 'crystal', x: 1, y: 1, color: 'red', id: 'b' },
      { type: 'crystal', x: 1, y: 3, color: 'green', id: 'c' },
      { type: 'mirror', x: 0, y: 1, orient: '/', locked: true },
      { type: 'mirror', x: 3, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 0, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '\\', locked: false }
    ] },
    { name: 'Heart Mirror', hint: 'The middle mirror has two sides. So does this argument.', idea: 'Going straight in never works for both beams: each must circle first and end on its own face of the centre mirror.', width: 5, height: 5, par: 5, pieces: [
      { type: 'source', x: 0, y: 2, dir: 'E', color: 'red' },
      { type: 'source', x: 4, y: 2, dir: 'W', color: 'blue' },
      { type: 'crystal', x: 2, y: 1, color: 'blue', id: 'a' },
      { type: 'crystal', x: 2, y: 3, color: 'blue', id: 'b' },
      { type: 'crystal', x: 2, y: 4, color: 'red', id: 'c' },
      { type: 'mirror', x: 1, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 3, orient: '\\', locked: false }
    ] },
    { name: 'Two Dyes', hint: 'Two panes, two colours. Something lit may have to go dark for a while.', idea: 'Red sets the mirror at the top of the little knot, so blue has to go all the way round the knot and strike two of its mirrors on both sides to get out.', width: 6, height: 6, par: 4, pieces: [
      { type: 'source', x: 4, y: 0, dir: 'S', color: 'white' },
      { type: 'crystal', x: 2, y: 0, color: 'red', id: 'a' },
      { type: 'crystal', x: 5, y: 3, color: 'blue', id: 'b' },
      { type: 'crystal', x: 2, y: 2, color: 'blue', id: 'c' },
      { type: 'filter', x: 3, y: 1, color: 'red' },
      { type: 'filter', x: 4, y: 2, color: 'blue' },
      { type: 'splitter', x: 4, y: 1, orient: '/' },
      { type: 'mirror', x: 1, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 2, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 4, orient: '/', locked: false }
    ] },
    { name: 'Borrowed Key', hint: 'The key is not where the door leads.', idea: 'The tidy blue loop runs through the door that only blue can open, so blue must light the lock directly and leave the door to red.', width: 6, height: 6, par: 6, pieces: [
      { type: 'source', x: 2, y: 5, dir: 'N', color: 'red' },
      { type: 'source', x: 5, y: 2, dir: 'W', color: 'blue' },
      { type: 'crystal', x: 4, y: 3, color: 'blue', id: 'a' },
      { type: 'crystal', x: 3, y: 4, color: 'red', id: 'b' },
      { type: 'crystal', x: 1, y: 3, color: 'blue', id: 'c' },
      { type: 'gate', x: 1, y: 2, crystal: 'a' },
      { type: 'mirror', x: 1, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 2, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 4, orient: '\\', locked: false }
    ] },
    { name: 'The Narrow Hall', hint: 'Two lamps side by side, and only one short hall.', idea: 'The straight hall looks made for red, but green needs that way in, so red has to give it up and take the great loop.', width: 6, height: 6, par: 6, pieces: [
      { type: 'source', x: 5, y: 2, dir: 'W', color: 'red' },
      { type: 'source', x: 5, y: 3, dir: 'W', color: 'green' },
      { type: 'crystal', x: 2, y: 3, color: 'red', id: 'a' },
      { type: 'crystal', x: 0, y: 3, color: 'green', id: 'b' },
      { type: 'crystal', x: 2, y: 2, color: 'red', id: 'c' },
      { type: 'crystal', x: 3, y: 3, color: 'red', id: 'd' },
      { type: 'mirror', x: 2, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 1, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 2, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 5, orient: '\\', locked: false }
    ] },
    { name: 'Same Stairs', hint: 'Two lights, one staircase. Somebody has to come down.', idea: 'White has to come down the same mirrors that blue climbs, so every turn made for one light must also suit the other.', width: 6, height: 6, par: 6, pieces: [
      { type: 'source', x: 5, y: 0, dir: 'S', color: 'white' },
      { type: 'source', x: 0, y: 2, dir: 'E', color: 'blue' },
      { type: 'crystal', x: 5, y: 1, color: 'blue', id: 'a' },
      { type: 'crystal', x: 2, y: 0, color: 'blue', id: 'b' },
      { type: 'crystal', x: 2, y: 2, color: 'white', id: 'c' },
      { type: 'crystal', x: 3, y: 5, color: 'red', id: 'd' },
      { type: 'gate', x: 3, y: 3, crystal: 'a' },
      { type: 'filter', x: 3, y: 4, color: 'red' },
      { type: 'splitter', x: 3, y: 2, orient: '/' },
      { type: 'mirror', x: 3, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 2, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 3, orient: '\\', locked: false }
    ] }
  ] };
  if (typeof module !== 'undefined' && module.exports) module.exports = chapter;
  else (root.LumenChapters = root.LumenChapters || {})['08'] = chapter;
})(typeof window !== 'undefined' ? window : this);
