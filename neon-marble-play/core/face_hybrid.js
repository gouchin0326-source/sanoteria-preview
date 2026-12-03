(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./face_muscle.js'));
  else root.NeonHybridFace = factory(root.MiraiaFaceMuscle);
}(typeof globalThis === 'object' ? globalThis : this, function (MicroFaceMod) {
  'use strict';

  // 共通ハイブリッド顔エンジン（Google Play 全ジャンル共通コア）
  // 優先順：
  //   1) APK同梱ローカル MediaPipe 52ブレンドシェイプ（window.NeonLocalMediaPipeAdapter が存在すれば自動接続・通信0）
  //   2) AIモデル0 照明不変 10軸マイクロ顔筋数式エンジン（face_muscle.js・常時即起動）
  //   3) カメラなし端末・許可拒否時のタッチ/ドラッグ代替（provider: 'touch'）

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function emptyState(provider) {
    return {
      provider: provider || 'touch',
      locked: false, lost: false,
      dx: 0, dy: 0, dz: 0, roll: 0,
      smile: 0, browUp: 0, frown: 0, jawOpen: 0,
      blinkL: 0, blinkR: 0, eyesClosed: false,
      blinkPulse: false, winkL: false, winkR: false,
      warmth: 0.25, calm: 0.5, wonder: 0.2
    };
  }

  function createHybrid(opts) {
    opts = opts || {};
    var micro = MicroFaceMod.createEngine(opts);
    var mpAdapter = opts.mediaPipeAdapter || (typeof window !== 'undefined' && window.NeonLocalMediaPipeAdapter) || null;
    var activeProvider = mpAdapter ? 'mediapipe' : 'micro_math';
    var prevMpBlink = false;
    var lastBlinkTs = -Infinity;
    var lastOut = emptyState(activeProvider);

    function configure(patch) {
      if (micro && micro.configure) micro.configure(patch);
      if (mpAdapter && mpAdapter.configure) mpAdapter.configure(patch);
    }

    function reset() {
      if (micro && micro.reset) micro.reset();
      if (mpAdapter && mpAdapter.reset) mpAdapter.reset();
      prevMpBlink = false;
      lastOut = emptyState(activeProvider);
    }

    function lock(frameObj) {
      if (mpAdapter && mpAdapter.lock) {
        try {
          mpAdapter.lock(frameObj);
          activeProvider = 'mediapipe';
        } catch (_) {
          activeProvider = 'micro_math';
        }
      }
      if (micro && micro.lock && frameObj && frameObj.lum) {
        var out = micro.lock(frameObj);
        lastOut = Object.assign({ provider: activeProvider }, out);
        return lastOut;
      }
      return lastOut;
    }

    // MediaPipe 52ブレンドシェイプ正規化（Claude/Codex がローカルWASMを差し込んだ際に自動動作）
    function normalizeMediaPipe(raw, tMs) {
      var bs = (raw && raw.blendshapes) || {};
      var pose = (raw && raw.pose) || {};
      var bL = clamp(bs.eyeBlinkLeft || 0, 0, 1);
      var bR = clamp(bs.eyeBlinkRight || 0, 0, 1);
      var both = bL > 0.55 && bR > 0.55;
      var blinkPulse = both && !prevMpBlink && (tMs - lastBlinkTs >= 500);
      if (blinkPulse) lastBlinkTs = tMs;
      prevMpBlink = both;

      var smile = clamp(((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) * 0.5, 0, 1);
      var browUp = clamp(((bs.browInnerUp || 0) + (bs.browOuterUpLeft || 0) + (bs.browOuterUpRight || 0)) * 0.45, 0, 1);
      var frown = clamp(((bs.browDownLeft || 0) + (bs.browDownRight || 0)) * 0.5, 0, 1);
      var jawOpen = clamp(bs.jawOpen || 0, 0, 1);
      var dx = clamp(pose.yaw || 0, -1, 1);
      var dy = clamp(pose.pitch || 0, -1, 1);
      var dz = clamp(pose.dz || 0, -1, 1);
      var roll = clamp(pose.roll || 0, -1, 1);

      return {
        provider: 'mediapipe',
        locked: true,
        lost: !!raw.lost,
        dx: dx, dy: dy, dz: dz, roll: roll,
        smile: smile, browUp: browUp, frown: frown, jawOpen: jawOpen,
        blinkL: bL, blinkR: bR, eyesClosed: both,
        blinkPulse: blinkPulse,
        winkL: bL > 0.6 && bR < 0.25,
        winkR: bR > 0.6 && bL < 0.25,
        warmth: clamp(0.2 + smile * 0.8 - frown * 0.25, 0, 1),
        calm: clamp(0.55 + (both ? 0.3 : 0) - frown * 0.4, 0, 1),
        wonder: clamp(0.15 + browUp * 0.65 + Math.max(0, dz) * 0.5, 0, 1)
      };
    }

    function step(frameObj, videoEl, tMs) {
      if (mpAdapter && mpAdapter.detect && videoEl) {
        try {
          var mpRaw = mpAdapter.detect(videoEl, tMs);
          if (mpRaw && !mpRaw.fallback) {
            activeProvider = 'mediapipe';
            lastOut = normalizeMediaPipe(mpRaw, tMs);
            return lastOut;
          }
        } catch (_) {
          // 無停止で 0モデル数式エンジンへ自動フォールバック
          activeProvider = 'micro_math';
        }
      }
      activeProvider = 'micro_math';
      var out = micro.step(frameObj, tMs);
      lastOut = Object.assign({ provider: 'micro_math' }, out);
      return lastOut;
    }

    return {
      configure: configure,
      reset: reset,
      lock: lock,
      step: step,
      getProvider: function () { return activeProvider; },
      last: function () { return lastOut; }
    };
  }

  return { createHybrid: createHybrid, emptyState: emptyState };
}));
