(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballFace = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり（仮）— 電車揺れ除去＋通常瞬き完全無視＋意図的長まばたき専用トラッカー（Codex PR #70 対策済み）
  // ・普通の瞬き(0.30秒未満)は100%無視 → 暴発ゼロ！
  // ・画面外周(背景)と中央(顔)の差分比較で「端末の揺れ／電車の揺れ」を自動キャンセル！
  // ・わずかな左右の顔向き(tilt)だけで左右フリッパー独立作動＋正面静止で「月返し」＋長まばたき(0.36秒)でハンズフリー発射！

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createFacePinball(opts) {
    opts = opts || {};
    var mpAdapter = opts.faceAdapter || (typeof window !== 'undefined' && window.NeonLocalFaceAdapter) || null;
    var baseX = 0.5, baseBgX = 0.5;
    var baseEyeRatio = 1.0;
    var calibrated = false;
    var smoothTilt = 0;
    var stillSec = 0;
    var eyeClosedSec = 0;
    var longBlinkFired = false;

    function reset() {
      baseX = 0.5; baseBgX = 0.5;
      baseEyeRatio = 1.0;
      calibrated = false;
      smoothTilt = 0;
      stillSec = 0;
      eyeClosedSec = 0;
      longBlinkFired = false;
    }

    function regionMean(lum, w, h, x0, y0, x1, y1) {
      var sum = 0, cnt = 0;
      var ix0 = Math.max(0, Math.floor(x0 * w)), ix1 = Math.min(w, Math.floor(x1 * w));
      var iy0 = Math.max(0, Math.floor(y0 * h)), iy1 = Math.min(h, Math.floor(y1 * h));
      for (var y = iy0; y < iy1; y += 2) {
        var row = y * w;
        for (var x = ix0; x < ix1; x += 2) { sum += lum[row + x]; cnt++; }
      }
      return cnt > 0 ? sum / cnt : 128;
    }

    function step(frameObj, videoEl, dt, nowMs) {
      dt = clamp(dt || 0.016, 0.004, 0.06);
      nowMs = typeof nowMs === 'number' ? nowMs : 0;

      if (mpAdapter && mpAdapter.detect && videoEl) {
        try {
          var mp = mpAdapter.detect(videoEl, nowMs);
          if (mp && !mp.fallback) {
            var mpTilt = clamp((mp.dx || 0) * 2.2 + (mp.roll || 0) * 1.8, -1, 1);
            if (Math.abs(mpTilt) < 0.10) stillSec = Math.min(1.2, stillSec + dt);
            else stillSec = Math.max(0, stillSec - dt * 2.5);
            var closed = ((mp.blinkL || 0) > 0.55) && ((mp.blinkR || 0) > 0.55);
            var lb = false;
            if (closed) {
              eyeClosedSec += dt;
              if (eyeClosedSec >= 0.36 && !longBlinkFired) { lb = true; longBlinkFired = true; }
            } else {
              eyeClosedSec = 0; longBlinkFired = false;
            }
            return {
              provider: 'mp_face52',
              tilt: mpTilt,
              moonCharge: clamp((stillSec - 0.35) / 0.75, 0, 1),
              longBlink: lb,
              eyeHold: clamp(eyeClosedSec / 0.36, 0, 1),
              shaken: false
            };
          }
        } catch (_) {}
      }

      if (!frameObj || !frameObj.lum) {
        return { provider: 'face_tsukimori0', tilt: 0, moonCharge: 0, longBlink: false, eyeHold: 0, shaken: false };
      }

      var w = frameObj.w || 128, h = frameObj.h || 80, lum = frameObj.lum;

      // 1) 中央顔エリア重心X と 外周背景エリア重心X を同時計測（電車・端末の揺れを分離！）
      var fW = 0, fX = 0, bW = 0, bX = 0;
      for (var y = Math.floor(h * 0.18); y < Math.floor(h * 0.82); y += 2) {
        var row = y * w;
        for (var x = 2; x < w - 2; x += 2) {
          var v = lum[row + x];
          if (v <= 40) continue;
          var mx = (w - 1 - x) / (w - 1);
          if (x >= w * 0.20 && x <= w * 0.80) { fW += v; fX += mx * v; }
          else { bW += v; bX += mx * v; }
        }
      }
      var cx = fW > 0 ? (fX / fW) : 0.5;
      var bgx = bW > 0 ? (bX / bW) : 0.5;

      // 2) 目元輝度 ÷ 額・頬基準輝度（全体照明フリッカー・トンネル明暗変化を自動正規化！）
      var eyeMean = regionMean(lum, w, h, 0.28, 0.26, 0.72, 0.48);
      var refMean = Math.max(20, (regionMean(lum, w, h, 0.28, 0.10, 0.72, 0.24) + regionMean(lum, w, h, 0.28, 0.52, 0.72, 0.68)) * 0.5);
      var eyeRatio = eyeMean / refMean;

      if (!calibrated) {
        baseX = cx; baseBgX = bgx; baseEyeRatio = eyeRatio;
        calibrated = true;
      }

      // 電車揺れキャンセル：顔と背景が同じ向きに動いた分を差し引く！
      var faceShift = cx - baseX;
      var bgShift = bgx - baseBgX;
      var shaken = Math.abs(bgShift) > 0.025 && (faceShift * bgShift > 0);
      var netShift = faceShift - bgShift * 0.85;

      baseX += (cx - baseX) * Math.min(1, dt * 0.14);
      baseBgX += (bgx - baseBgX) * Math.min(1, dt * 0.14);

      var rawTilt = shaken ? 0 : clamp(netShift * 8.4, -1, 1);
      smoothTilt += (rawTilt - smoothTilt) * Math.min(1, dt * 15.0);

      if (Math.abs(smoothTilt) < 0.10) stillSec = Math.min(1.2, stillSec + dt);
      else stillSec = Math.max(0, stillSec - dt * 2.5);

      // 意図的長まばたき判定（0.36秒以上の持続的な目元低下のみ発火！普通の0.1〜0.25秒の瞬きは100%無視！）
      var eyeDip = (baseEyeRatio - eyeRatio) / Math.max(0.25, baseEyeRatio);
      var isEyeClosed = !shaken && eyeDip > 0.095;
      var longBlink = false;
      if (isEyeClosed) {
        eyeClosedSec += dt;
        if (eyeClosedSec >= 0.36 && !longBlinkFired) {
          longBlink = true;
          longBlinkFired = true;
        }
      } else {
        baseEyeRatio += (eyeRatio - baseEyeRatio) * Math.min(1, dt * 1.2);
        eyeClosedSec = 0;
        longBlinkFired = false;
      }

      return {
        provider: 'face_tsukimori0',
        tilt: smoothTilt,
        moonCharge: clamp((stillSec - 0.35) / 0.75, 0, 1),
        longBlink: longBlink,
        eyeHold: clamp(eyeClosedSec / 0.36, 0, 1),
        shaken: shaken
      };
    }

    return { reset: reset, step: step };
  }

  return { createFacePinball: createFacePinball };
}));
