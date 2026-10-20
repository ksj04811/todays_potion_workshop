(function (root) {
  'use strict';
  function averageColor(pixels) {
    let r = 0, g = 0, b = 0, weight = 0;
    for (let i = 0; i + 3 < pixels.length; i += 4) {
      const alpha = pixels[i + 3] / 255;
      r += pixels[i] * alpha; g += pixels[i + 1] * alpha; b += pixels[i + 2] * alpha;
      weight += alpha;
    }
    if (!weight) return null;
    return [r, g, b].map(value => Math.round(value / weight));
  }
  function hex(rgb) {
    return '#' + rgb.map(value => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('');
  }
  function shade(rgb, amount) {
    return rgb.map(value => Math.round(amount > 0 ? value + (255 - value) * amount : value * (1 + amount)));
  }
  function centralCrop(width, height) {
    return {x: width * .2, y: height * .2, width: width * .6, height: height * .6};
  }
  const api = {averageColor, hex, shade, centralCrop};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PotionColors = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
