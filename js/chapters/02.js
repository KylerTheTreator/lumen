// Lumen chapter 2: Both Sides. Check with: node tools/check.js 2
(function (root) {
  'use strict';
  var chapter = { name: 'Both Sides', blurb: 'Every mirror has two faces, and light uses both.', levels: [
    { name: 'Two Faces', hint: 'A mirror shines on both sides. One turn can move two beams.', idea: 'Both beams strike the middle mirror, on opposite faces, so a single turn puts both of them right at once.', width: 7, height: 5, par: 3, pieces: [
      { type: 'source', x: 0, y: 2, dir: 'E', color: 'red' },
      { type: 'source', x: 6, y: 2, dir: 'W', color: 'blue' },
      { type: 'crystal', x: 6, y: 1, color: 'red', id: 'a' },
      { type: 'crystal', x: 0, y: 3, color: 'blue', id: 'b' },
      { type: 'mirror', x: 3, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 4, orient: '/', locked: false }
    ] },
    { name: 'Boomerang', hint: 'Let go of what is already lit. It may come back.', idea: 'Turn the mirror away from the crystal it lights: the beam goes round a loop and comes back to its other face.', width: 7, height: 5, par: 3, pieces: [
      { type: 'source', x: 3, y: 4, dir: 'N', color: 'white' },
      { type: 'crystal', x: 4, y: 2, color: 'white', id: 'a' },
      { type: 'crystal', x: 0, y: 4, color: 'white', id: 'b' },
      { type: 'mirror', x: 0, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 6, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 0, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 6, y: 2, orient: '/', locked: false }
    ] },
    { name: 'The Bolt', hint: 'The bolted mirror will not budge, so choose which side you come from.', idea: 'Each crystal sits behind the bolt, so each beam has to go round and come at the fixed mirror from the side.', width: 7, height: 7, par: 4, pieces: [
      { type: 'source', x: 3, y: 0, dir: 'S', color: 'blue' },
      { type: 'source', x: 3, y: 6, dir: 'N', color: 'red' },
      { type: 'crystal', x: 3, y: 2, color: 'blue', id: 'b' },
      { type: 'crystal', x: 3, y: 4, color: 'red', id: 'a' },
      { type: 'mirror', x: 0, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 3, orient: '\\', locked: true },
      { type: 'mirror', x: 6, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 0, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 6, y: 5, orient: '/', locked: false }
    ] },
    { name: 'Trading Places', hint: 'Red sits where blue belongs. Neither can get home by its own road.', idea: 'Each colour has to travel through the other colour\'s loop, and the two change over on the three shared mirrors in the middle.', width: 7, height: 5, par: 4, pieces: [
      { type: 'source', x: 0, y: 1, dir: 'E', color: 'blue' },
      { type: 'source', x: 6, y: 3, dir: 'W', color: 'red' },
      { type: 'crystal', x: 3, y: 0, color: 'red', id: 'a' },
      { type: 'crystal', x: 3, y: 4, color: 'blue', id: 'b' },
      { type: 'mirror', x: 3, y: 1, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 1, orient: '\\', locked: false },
      { type: 'mirror', x: 2, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 2, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 3, orient: '/', locked: false }
    ] },
    { name: 'Pretzel', hint: 'One beam, one long piece of string.', idea: 'A single beam ties three loops, using three mirrors on both faces, and leaves by the mirror it came in by.', width: 9, height: 6, par: 5, pieces: [
      { type: 'source', x: 1, y: 5, dir: 'N', color: 'green' },
      { type: 'crystal', x: 0, y: 2, color: 'green', id: 'b' },
      { type: 'crystal', x: 6, y: 2, color: 'green', id: 'a' },
      { type: 'mirror', x: 1, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 7, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 7, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 4, orient: '/', locked: false }
    ] },
    { name: 'Three-Part Song', hint: 'Three voices, eleven mirrors. Hardly anyone sings alone.', idea: 'Six mirrors are used on both faces, so a turn made for one colour nearly always moves another beam as well.', width: 9, height: 7, par: 7, pieces: [
      { type: 'source', x: 0, y: 0, dir: 'S', color: 'red' },
      { type: 'source', x: 8, y: 0, dir: 'S', color: 'blue' },
      { type: 'source', x: 0, y: 5, dir: 'E', color: 'green' },
      { type: 'crystal', x: 6, y: 0, color: 'red', id: 'a' },
      { type: 'crystal', x: 1, y: 4, color: 'green', id: 'c' },
      { type: 'crystal', x: 4, y: 6, color: 'blue', id: 'b' },
      { type: 'mirror', x: 1, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 7, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 0, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 4, y: 2, orient: '/', locked: false },
      { type: 'mirror', x: 7, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 8, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 1, y: 5, orient: '\\', locked: false },
      { type: 'mirror', x: 4, y: 5, orient: '/', locked: false },
      { type: 'mirror', x: 7, y: 5, orient: '\\', locked: false }
    ] },
    { name: 'Two-Way Street', hint: 'Each lamp stands guard over a crystal it cannot light.', idea: 'A crystal right in front of the other lamp can only be lit head-on, so both beams must share one road in opposite directions.', width: 9, height: 7, par: 6, pieces: [
      { type: 'source', x: 0, y: 2, dir: 'E', color: 'blue' },
      { type: 'source', x: 8, y: 4, dir: 'W', color: 'red' },
      { type: 'crystal', x: 3, y: 1, color: 'blue', id: 'c' },
      { type: 'crystal', x: 2, y: 2, color: 'red', id: 'b' },
      { type: 'crystal', x: 6, y: 4, color: 'blue', id: 'd' },
      { type: 'crystal', x: 5, y: 5, color: 'red', id: 'a' },
      { type: 'mirror', x: 3, y: 0, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 0, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 2, orient: '\\', locked: false },
      { type: 'mirror', x: 3, y: 3, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 3, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 4, orient: '\\', locked: false },
      { type: 'mirror', x: 5, y: 4, orient: '/', locked: false },
      { type: 'mirror', x: 3, y: 6, orient: '/', locked: false },
      { type: 'mirror', x: 5, y: 6, orient: '\\', locked: false }
    ] }
  ] };
  if (typeof module !== 'undefined' && module.exports) module.exports = chapter;
  else (root.LumenChapters = root.LumenChapters || {})['02'] = chapter;
})(typeof window !== 'undefined' ? window : this);
