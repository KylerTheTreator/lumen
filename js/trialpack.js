// The running order of the blind trial page (index.html?trial). Works in the
// browser and Node.
// order: a number is an index into LumenTrial (js/trial.js), a name is a level
//        of LumenPack. The player sees "Trial 1", "Trial 2" and so on.
(function (root) {
  'use strict';
  var running = {
    order: [1, 4, 'Two Locksmiths', 'The Long Way In', 2, 'Processional', 3, 0]
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = running;
  else root.LumenTrialPack = running;
})(typeof window !== 'undefined' ? window : this);
