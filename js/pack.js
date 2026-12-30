// Joins the chapters into one list. Works in the browser and Node.
// LumenPack.levels: every level in play order (chapter 1 is js/levels.js).
// LumenPack.chapters: [{ number, name, blurb, start, count }], start = index in
// levels, number = the file's number. A chapter with no levels is left out.
// LumenPack.files: the chapter files; index.html must load the same ones.
// LumenPack.broken: files that could not be read (Node only; the browser just
// goes on without a script that fails).
(function (root) {
  'use strict';
  var IDS = ['02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
  var node = typeof module !== 'undefined' && module.exports;
  var pack = { levels: [], chapters: [], broken: [], files: IDS.map(function (id) { return 'js/chapters/' + id + '.js'; }) };

  function chapterFile(id) {
    if (!node) return (root.LumenChapters || {})[id];
    try { return require('./chapters/' + id + '.js'); }
    catch (e) { pack.broken.push({ file: 'js/chapters/' + id + '.js', message: e.message }); }
  }

  function add(number, c) {
    if (!c || !c.levels || !c.levels.length) return;
    pack.chapters.push({ number: number, name: c.name, blurb: c.blurb || '', start: pack.levels.length, count: c.levels.length });
    pack.levels = pack.levels.concat(c.levels);
  }

  add(1, { name: 'First Light', blurb: 'Learn every piece.', levels: node ? require('./levels.js') : root.LumenLevels });
  IDS.forEach(function (id) { add(parseInt(id, 10), chapterFile(id)); });

  if (node) module.exports = pack;
  else root.LumenPack = pack;
})(typeof window !== 'undefined' ? window : this);
