(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballFace = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON PINBALL: COSMOS — 超軽量3.8KB「瞬き＋左右傾き＋上下うなずき」顔ギミックトラッカー
  // ・左右の顔の向き(tilt) → 左右フリッパー＋コズミック重力偏向ギミック！
  // ・上下の顔の向き(pitch) → 上向き＝中央セーブポスト起動＆重力引き上げ／下うなずき＝テーブル揺らし(NUDGE)！
  // ・瞬き(anyBlink) → 220ms両フリッパー跳ね上げ＆ボール発射！

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createFacePinball(opts) {
    opts = opts || {};
    var mpAdapter = opts.faceAdapter || (typeof window !== 'undefined' && window.NeonLocalFaceAdapter) || null;
    var baseX = 0.5, baseY = 0.5;
    var baseEyeL = 0, baseEyeR = 0;
    var prevEyeL = 0, prevEyeR = 0;
    var calibrated = false;
    var smoothTilt = 0, smoothPitch = 0;
    var blinkCooldown = 0;
    var lastBlinkMs = -Infinity;

    function reset() {
      baseX = 0.5; baseY = 0.5;
      baseEyeL = 0; baseEyeR = 0;
      prevEyeL = 0; prevEyeR = 0;
      calibrated = false;
      smoothTilt = 0; smoothPitch = 0;
      blinkCooldown = 0;
      lastBlinkMs = -Infinity;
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
      if (blinkCooldown > 0) blinkCooldown = Math.max(0, blinkCooldown - dt);

      if (mpAdapter && mpAdapter.detect && videoEl) {
        try {
          var mp = mpAdapter.detect(videoEl, nowMs);
          if (mp && !mp.fallback) {
            var mpTilt = clamp((mp.dx || 0) * 1.8 + (mp.roll || 0) * 1.6, -1, 1);
            var mpPitch = clamp((mp.dy || 0) * 2.0, -1, 1);
            var bL = (mp.blinkL || 0) > 0.45;
            var bR = (mp.blinkR || 0) > 0.45;
            var pulse = (bL || bR) && blinkCooldown <= 0;
            if (pulse) blinkCooldown = 0.24;
            return {
              provider: 'mp_face52',
              tilt: mpTilt, pitch: mpPitch,
              blink: pulse && bL && bR, winkL: pulse && bL && !bR, winkR: pulse && bR && !bL,
              anyBlink: pulse, eyeActivity: Math.max(mp.blinkL || 0, mp.blinkR || 0)
            };
          }
        } catch (_) {}
      }

      if (!frameObj || !frameObj.lum) {
        return { provider: 'face_pinball0', tilt: 0, pitch: 0, blink: false, winkL: false, winkR: false, anyBlink: false, eyeActivity: 0 };
      }

      var w = frameObj.w || 128, h = frameObj.h || 80, lum = frameObj.lum;

      // 1) 中央顔エリアの輝度重心 (X, Y) — 自撮りミラー反転
      var sumW = 0, sumX = 0, sumY = 0;
      for (var y = Math.floor(h * 0.16); y < Math.floor(h * 0.84); y += 2) {
        var row = y * w;
        var ny = y / (h - 1);
        for (var x = Math.floor(w * 0.14); x < Math.floor(w * 0.86); x += 2) {
          var v = lum[row + x];
          if (v > 45) {
            var mx = (w - 1 - x) / (w - 1);
            sumW += v;
            sumX += mx * v;
            sumY += ny * v;
          }
        }
      }
      var cx = sumW > 0 ? (sumX / sumW) : 0.5;
      var cy = sumW > 0 ? (sumY / sumW) : 0.5;

      // 2) 左右目元ゾーンの平均輝度
      var eyeL = regionMean(lum, w, h, 0.52, 0.26, 0.72, 0.48);
      var eyeR = regionMean(lum, w, h, 0.28, 0.26, 0.48, 0.48);

      if (!calibrated) {
        baseX = cx; baseY = cy;
        baseEyeL = eyeL; baseEyeR = eyeR;
        prevEyeL = eyeL; prevEyeR = eyeR;
        calibrated = true;
      }

      baseX += (cx - baseX) * Math.min(1, dt * 0.16);
      baseY += (cy - baseY) * Math.min(1, dt * 0.16);
      baseEyeL += (eyeL - baseEyeL) * Math.min(1, dt * 1.4);
      baseEyeR += (eyeR - baseEyeR) * Math.min(1, dt * 1.4);

      var dL = Math.abs(eyeL - prevEyeL) * 0.75 + Math.abs(eyeL - baseEyeL) * 0.55;
      var dR = Math.abs(eyeR - prevEyeR) * 0.75 + Math.abs(eyeR - baseEyeR) * 0.55;
      prevEyeL = eyeL; prevEyeR = eyeR;

      var rawTilt = clamp((cx - baseX) * 6.8, -1, 1);
      var rawPitch = clamp(-(cy - baseY) * 6.8, -1, 1); // 顔を上げると +1、下げると -1
      var moveDelta = Math.abs(rawTilt - smoothTilt) + Math.abs(rawPitch - smoothPitch);
      smoothTilt += (rawTilt - smoothTilt) * Math.min(1, dt * 16.0);
      smoothPitch += (rawPitch - smoothPitch) * Math.min(1, dt * 14.0);

      var thresh = 4.2 + moveDelta * 11.0;
      var trigL = dL > thresh, trigR = dR > thresh;
      var eyeActivity = clamp(Math.max(dL, dR) / 9.0, 0, 1);

      var blink = false, winkL = false, winkR = false;
      if ((trigL || trigR) && blinkCooldown <= 0 && (nowMs - lastBlinkMs > 180)) {
        blinkCooldown = 0.22;
        lastBlinkMs = nowMs;
        if (trigL && trigR) blink = true;
        else if (trigL && dL > dR * 1.35) winkL = true;
        else if (trigR && dR > dL * 1.35) winkR = true;
        else blink = true;
      }

      return {
        provider: 'face_pinball0',
        tilt: smoothTilt,
        pitch: smoothPitch,
        blink: blink, winkL: winkL, winkR: winkR,
        anyBlink: blink || winkL || winkR,
        eyeActivity: eyeActivity
      };
    }

    return { reset: reset, step: step };
  }

  return { createFacePinball: createFacePinball };
}));
