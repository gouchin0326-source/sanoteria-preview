(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballFace = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON PINBALL: COSMOS — 超軽量3KB ピンボール専用「瞬き＆顔傾き」高速トラッカー
  // ・目元領域（上半分・左右）の輝度急変をリアルタイム適応ベースラインで検出 → 瞬き／ウインクに即反応！
  // ・顔重心の左右移動で左右フリッパーを直感操作（MediaPipe Face 52注入時は自動で21/52高精度へ昇格）

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createFacePinball(opts) {
    opts = opts || {};
    var mpAdapter = opts.faceAdapter || (typeof window !== 'undefined' && window.NeonLocalFaceAdapter) || null;
    var baseX = 0.5;
    var baseEyeL = 0, baseEyeR = 0;
    var prevEyeL = 0, prevEyeR = 0;
    var calibrated = false;
    var smoothTilt = 0;
    var blinkCooldown = 0;
    var lastBlinkMs = -Infinity;

    function reset() {
      baseX = 0.5;
      baseEyeL = 0; baseEyeR = 0;
      prevEyeL = 0; prevEyeR = 0;
      calibrated = false;
      smoothTilt = 0;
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

      // APK同梱 MediaPipe Face 52 があればそちらを優先使用
      if (mpAdapter && mpAdapter.detect && videoEl) {
        try {
          var mp = mpAdapter.detect(videoEl, nowMs);
          if (mp && !mp.fallback) {
            var mpTilt = clamp((mp.dx || 0) * 1.8 + (mp.roll || 0) * 1.6, -1, 1);
            var bL = (mp.blinkL || 0) > 0.45;
            var bR = (mp.blinkR || 0) > 0.45;
            var pulse = (bL || bR) && blinkCooldown <= 0;
            if (pulse) blinkCooldown = 0.24;
            return {
              provider: 'mp_face52',
              tilt: mpTilt,
              blink: pulse && bL && bR,
              winkL: pulse && bL && !bR,
              winkR: pulse && bR && !bL,
              anyBlink: pulse,
              eyeActivity: Math.max(mp.blinkL || 0, mp.blinkR || 0)
            };
          }
        } catch (_) {}
      }

      if (!frameObj || !frameObj.lum) {
        return { provider: 'face_pinball0', tilt: 0, blink: false, winkL: false, winkR: false, anyBlink: false, eyeActivity: 0 };
      }

      var w = frameObj.w || 128, h = frameObj.h || 80, lum = frameObj.lum;

      // 1) 中央顔エリアの輝度重心X（自撮りミラー反転：左に傾けるとマイナス、右に傾けるとプラス）
      var sumW = 0, sumX = 0;
      for (var y = Math.floor(h * 0.2); y < Math.floor(h * 0.8); y += 2) {
        var row = y * w;
        for (var x = Math.floor(w * 0.15); x < Math.floor(w * 0.85); x += 2) {
          var v = lum[row + x];
          if (v > 45) {
            var mx = (w - 1 - x) / (w - 1);
            sumW += v;
            sumX += mx * v;
          }
        }
      }
      var cx = sumW > 0 ? (sumX / sumW) : 0.5;

      // 2) 左右目元ゾーンの平均輝度（自撮りミラー基準：画面左＝x 0.52..0.72、画面右＝x 0.28..0.48）
      var eyeL = regionMean(lum, w, h, 0.52, 0.26, 0.72, 0.48);
      var eyeR = regionMean(lum, w, h, 0.28, 0.26, 0.48, 0.48);

      if (!calibrated) {
        baseX = cx;
        baseEyeL = eyeL; baseEyeR = eyeR;
        prevEyeL = eyeL; prevEyeR = eyeR;
        calibrated = true;
      }

      // ゆっくりベースラインを追従（照明変化を吸収しつつ、素早い瞬き変化だけ鋭く抽出！）
      baseX += (cx - baseX) * Math.min(1, dt * 0.18);
      baseEyeL += (eyeL - baseEyeL) * Math.min(1, dt * 1.4);
      baseEyeR += (eyeR - baseEyeR) * Math.min(1, dt * 1.4);

      // 瞬き検出：目元の瞬間変化（フレーム差分＋ベースライン差分）で高感度に反応！
      var dL = Math.abs(eyeL - prevEyeL) * 0.75 + Math.abs(eyeL - baseEyeL) * 0.55;
      var dR = Math.abs(eyeR - prevEyeR) * 0.75 + Math.abs(eyeR - baseEyeR) * 0.55;
      prevEyeL = eyeL;
      prevEyeR = eyeR;

      // 顔が大きく横移動している時は瞬き誤爆を抑え、静止〜微傾き時の瞬きを最優先で拾う
      var rawTilt = clamp((cx - baseX) * 6.8, -1, 1);
      var tiltDelta = Math.abs(rawTilt - smoothTilt);
      smoothTilt += (rawTilt - smoothTilt) * Math.min(1, dt * 16.0);

      var thresh = 4.2 + tiltDelta * 12.0;
      var trigL = dL > thresh;
      var trigR = dR > thresh;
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
        blink: blink,
        winkL: winkL,
        winkR: winkR,
        anyBlink: blink || winkL || winkR,
        eyeActivity: eyeActivity
      };
    }

    return { reset: reset, step: step };
  }

  return { createFacePinball: createFacePinball };
}));
