(function (root) {
  'use strict';
  function hex(rgb) {
    return '#' + rgb.map(value => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('');
  }
  function shade(rgb, amount) {
    return rgb.map(value => Math.round(amount > 0 ? value + (255 - value) * amount : value * (1 + amount)));
  }
  const api = {hex, shade};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PotionColors = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
