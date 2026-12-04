(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballFace = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり（仮）— 電車でも人前で使える「わずかな顔の左右向き＋自然な瞬き」専用3KBトラッカー
  // ・口を開ける・変な顔・大きくうなずく・端末を傾ける操作は一切不要！
  // ・わずかな左右向き(tilt)でフリッパー＆潮の引力＆月うさぎ移動、正面静止で「月返し」溜め、瞬きで即ショット＆発射！

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createFacePinball(opts) {
    opts = opts || {};
    var mpAdapter = opts.faceAdapter || (typeof window !== 'undefined' && window.NeonLocalFaceAdapter) || null;
    var baseX = 0.5;
    var baseEyeL = 0, baseEyeR = 0;
    var prevEyeL = 0, prevEyeR = 0;
    var calibrated = false;
    var smoothTilt = 0;
    var stillSec = 0;
    var blinkCooldown = 0;
    var lastBlinkMs = -Infinity;

    function reset() {
      baseX = 0.5;
      baseEyeL = 0; baseEyeR = 0;
      prevEyeL = 0; prevEyeR = 0;
      calibrated = false;
      smoothTilt = 0;
      stillSec = 0;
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
            var mpTilt = clamp((mp.dx || 0) * 2.2 + (mp.roll || 0) * 1.8, -1, 1);
            if (Math.abs(mpTilt) < 0.10) stillSec = Math.min(1.2, stillSec + dt);
            else stillSec = Math.max(0, stillSec - dt * 2.5);
            var bL = (mp.blinkL || 0) > 0.45, bR = (mp.blinkR || 0) > 0.45;
            var pulse = (bL || bR) && blinkCooldown <= 0;
            if (pulse) blinkCooldown = 0.24;
            return {
              provider: 'mp_face52',
              tilt: mpTilt,
              moonCharge: clamp((stillSec - 0.35) / 0.75, 0, 1),
              blink: pulse && bL && bR, winkL: pulse && bL && !bR, winkR: pulse && bR && !bL,
              anyBlink: pulse
            };
          }
        } catch (_) {}
      }

      if (!frameObj || !frameObj.lum) {
        return { provider: 'face_tsukimori0', tilt: 0, moonCharge: 0, blink: false, winkL: false, winkR: false, anyBlink: false };
      }

      var w = frameObj.w || 128, h = frameObj.h || 80, lum = frameObj.lum;

      // 1) 中央顔エリアの微細X重心（電車でも人目につかない数度の向きで反応！）
      var sumW = 0, sumX = 0;
      for (var y = Math.floor(h * 0.18); y < Math.floor(h * 0.82); y += 2) {
        var row = y * w;
        for (var x = Math.floor(w * 0.16); x < Math.floor(w * 0.84); x += 2) {
          var v = lum[row + x];
          if (v > 45) {
            sumW += v;
            sumX += ((w - 1 - x) / (w - 1)) * v;
          }
        }
      }
      var cx = sumW > 0 ? (sumX / sumW) : 0.5;
      var eyeL = regionMean(lum, w, h, 0.52, 0.26, 0.72, 0.48);
      var eyeR = regionMean(lum, w, h, 0.28, 0.26, 0.48, 0.48);

      if (!calibrated) {
        baseX = cx; baseEyeL = eyeL; baseEyeR = eyeR; prevEyeL = eyeL; prevEyeR = eyeR;
        calibrated = true;
      }

      baseX += (cx - baseX) * Math.min(1, dt * 0.15);
      baseEyeL += (eyeL - baseEyeL) * Math.min(1, dt * 1.4);
      baseEyeR += (eyeR - baseEyeR) * Math.min(1, dt * 1.4);

      var dL = Math.abs(eyeL - prevEyeL) * 0.75 + Math.abs(eyeL - baseEyeL) * 0.55;
      var dR = Math.abs(eyeR - prevEyeR) * 0.75 + Math.abs(eyeR - baseEyeR) * 0.55;
      prevEyeL = eyeL; prevEyeR = eyeR;

      // わずかな顔の向きでもしっかり届く高感度ゲイン(8.2x)
      var rawTilt = clamp((cx - baseX) * 8.2, -1, 1);
      var tiltDelta = Math.abs(rawTilt - smoothTilt);
      smoothTilt += (rawTilt - smoothTilt) * Math.min(1, dt * 16.0);

      // 正面で落ち着いて静止すると「月返し（強力チャージ一打）」が静かに溜まる！
      if (Math.abs(smoothTilt) < 0.10) stillSec = Math.min(1.2, stillSec + dt);
      else stillSec = Math.max(0, stillSec - dt * 2.5);

      var thresh = 4.0 + tiltDelta * 12.0;
      var trigL = dL > thresh, trigR = dR > thresh;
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
        provider: 'face_tsukimori0',
        tilt: smoothTilt,
        moonCharge: clamp((stillSec - 0.35) / 0.75, 0, 1),
        blink: blink, winkL: winkL, winkR: winkR,
        anyBlink: blink || winkL || winkR
      };
    }

    return { reset: reset, step: step };
  }

  return { createFacePinball: createFacePinball };
}));
