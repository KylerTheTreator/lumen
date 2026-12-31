// Developer tools, while only its owner plays the game: a "Developer" button in the
// level list, with a way to the trial page and a switch that unlocks every level.
// The switch only changes what may be opened. It is kept under its own key and
// never writes into the saved progress.
//
// To remove this together with the trial page, in one go:
//   delete js/dev.js, js/trial.js, js/trialpack.js, js/trialmode.js, trial.css,
//     test/dev.test.js and test/trial.test.js;
//   in index.html the dev.js script tag and the trial block;
//   in js/ui.js every line with DEV or TRIAL;
//   in style.css the "developer" block at the end;
//   'js/dev.js' in test/chapters.test.js, and the lines about both in PLAN.md.
// The keys lumen.dev and lumen.trial are then simply never read again.
// Works in the browser and Node; show() needs the page.
(function (root) {
  'use strict';

  var KEY = 'lumen.dev';

  // The address of the game, or of the trial page, from any address of either:
  // same place, same other parameters (light=60), so that it works from file://,
  // from a folder on a web site and inside the home-screen app.
  function address(href, trial) {
    var hashless = href.split('#')[0], mark = hashless.indexOf('?');
    var page = mark < 0 ? hashless : hashless.slice(0, mark);
    var parts = (mark < 0 ? '' : hashless.slice(mark + 1)).split('&').filter(function (p) {
      return p && !/^trial(=|$)/.test(p);
    });
    if (trial) parts.push('trial');
    return parts.length ? page + '?' + parts.join('&') : page;
  }

  // store: like localStorage, or null; then the switch lasts as long as the page.
  function create(store) {
    var unlockAll = false;
    try { unlockAll = JSON.parse(store.getItem(KEY)).unlockAll === true; }
    catch (e) { /* never set, or no storage */ }

    // What the developer screen is made of. ui: what js/ui.js lends.
    function show(ui) {
      ui.openOverlay('levels', 'Developer', true);
      var dialog = ui.$('dialog');
      dialog.classList.add('dev'); // Esc goes back to the level list, see js/ui.js
      var play = ui.button('Play the trial levels', function () {
        window.location.assign(address(window.location.href, true));
      }, true);
      var toggle = ui.button('', function () {
        dev.unlockAll = !dev.unlockAll;
        paint();
        ui.changed();
      });
      toggle.setAttribute('role', 'switch');
      function paint() {
        toggle.textContent = '';
        toggle.append(ui.el('span', '', 'Unlock all levels'), ui.el('span', 'knob', dev.unlockAll ? 'On' : 'Off'));
        toggle.setAttribute('aria-checked', String(dev.unlockAll));
      }
      paint();
      ui.$('dialog-body').append(play, toggle);
      ui.$('dialog-buttons').append(ui.button('Back (Esc)', ui.showLevels));
      ui.focusIn(play);
    }

    var dev = {
      get unlockAll() { return unlockAll; },
      set unlockAll(on) {
        unlockAll = !!on;
        try { store.setItem(KEY, JSON.stringify({ unlockAll: unlockAll })); }
        catch (e) { /* storage unavailable */ }
      },
      show: show
    };
    return dev;
  }

  var api = { KEY: KEY, address: address, create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LumenDev = api;
})(typeof window !== 'undefined' ? window : this);
