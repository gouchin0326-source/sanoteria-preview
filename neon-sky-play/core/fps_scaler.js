(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonFpsScaler = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 実機60fps維持のための自動DPRスケーラー（0.65〜2.0）
  // 0.8秒ごとに移動平均FPSを評価し、45fps未満なら段階的に軽量化、56fps以上で徐々に高品質へ復元
  function createScaler(opts) {
    opts = opts || {};
    var maxDpr = Math.min(2, opts.maxDpr || 2);
    var minDpr = opts.minDpr || 0.65;
    var dpr = Math.min(maxDpr, Math.max(minDpr, opts.initialDpr || 1.25));
    var frames = 0;
    var elapsed = 0;
    var currentFps = 60;

    function tick(dtSec) {
      var dt = Math.max(0.001, Math.min(0.25, dtSec || 0.016));
      frames++;
      elapsed += dt;
      if (elapsed < 0.8) return { changed: false, dpr: dpr, fps: currentFps };
      currentFps = Math.round(frames / elapsed);
      frames = 0;
      elapsed = 0;

      var prev = dpr;
      if (currentFps < 45 && dpr > minDpr) {
        dpr = Math.max(minDpr, Math.round((dpr - 0.18) * 100) / 100);
      } else if (currentFps >= 56 && dpr < maxDpr) {
        dpr = Math.min(maxDpr, Math.round((dpr + 0.10) * 100) / 100);
      }
      return { changed: dpr !== prev, dpr: dpr, fps: currentFps };
    }

    return {
      tick: tick,
      getDpr: function () { return dpr; },
      getFps: function () { return currentFps; }
    };
  }

  return { createScaler: createScaler };
}));
