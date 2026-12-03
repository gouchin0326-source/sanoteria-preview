(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./control_profiles.js'),
      require('./face_hybrid.js'),
      require('./hand_hybrid.js')
    );
  } else {
    root.NeonSpatialInput = factory(
      root.NeonControlProfiles,
      root.NeonHybridFace,
      root.NeonHybridHand
    );
  }
}(typeof globalThis === 'object' ? globalThis : this, function (ProfilesMod, FaceMod, HandMod) {
  'use strict';

  // NEON 統一空間インプット・ハブ（顔 / 空中ハンド / リッチタッチ / ジャイロを1つの正規化出力に統合）
  // ・WebGL2 映像・ゲームロジックと入力方式を完全分離
  // ・Claude Code の Android ネイティブ MediaPipe / Haptics 接続口を標準装備
  // ・Codex の CONTROL_PROFILES 数値チューニングにそのまま対応

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function emptyOutput(modality, provider) {
    return {
      modality: modality || 'touch',
      provider: provider || 'touch_rich',
      steerX: 0, steerY: 0, steerZ: 0, depthZ: 0, roll: 0,
      swipeX: 0, swipeY: 0,
      pinch: 0,
      actionPulse: false,
      holdCharge: 0,
      burstPulse: false,
      pushPulse: false,
      spinDelta: 0,
      spinDir: 0,
      palmStop: false,
      twoHandSpan: 0,
      expression: { smile: 0, browUp: 0, frown: 0, blinkL: 0, blinkR: 0, eyesClosed: false },
      confidence: 1.0
    };
  }

  function createSpatialInput(opts) {
    opts = opts || {};
    var face = FaceMod.createHybrid(opts.faceOpts || {});
    var hand = HandMod.createHybridHand(opts.handOpts || {});

    var modality = opts.modality || 'touch'; // 'face' | 'hand' | 'touch' | 'gyro'
    var sensitivity = opts.sensitivity || 1.0;

    // リッチタッチ＆マルチタッチ状態（1本指ドラッグ / フリック / タップ / 長押し / 2本指ピンチ＆回転）
    var pointers = new Map();
    var touch = {
      x: 0, y: 0,
      pinch: 0, twistRoll: 0,
      basePinchDist: 0, baseTwistAngle: 0,
      downTime: 0, downX: 0, downY: 0,
      active: false,
      hadMultiTouch: false,
      queuedSwipeX: 0, queuedSwipeY: 0,
      queuedAction: false,
      holdCharge: 0
    };

    // キーボード補助
    var keys = { left: false, right: false, up: false, down: false };

    // ジャイロ（端末傾き）
    var gyro = {
      supported: false,
      enabled: false,
      baseGamma: 0, baseBeta: 45,
      rawGamma: 0, rawBeta: 45,
      calibrated: false
    };

    var faceSmileCooldown = 0;
    var smoothX = 0, smoothY = 0, smoothZ = 0, smoothRoll = 0;
    var lastOut = emptyOutput(modality, 'touch_rich');

    function setModality(m) {
      if (m === 'face' || m === 'hand' || m === 'touch' || m === 'gyro') {
        modality = m;
        touch.queuedSwipeX = 0;
        touch.queuedSwipeY = 0;
        touch.queuedAction = false;
      }
    }

    function setSensitivity(s) {
      sensitivity = clamp(Number(s) || 1.0, 0.4, 2.5);
    }

    function lockFace(frameObj) {
      return face.lock(frameObj);
    }

    function resetAll() {
      face.reset();
      hand.reset();
      pointers.clear();
      touch.active = false;
      touch.hadMultiTouch = false;
      touch.x = 0; touch.y = 0; touch.pinch = 0; touch.twistRoll = 0; touch.holdCharge = 0;
      touch.queuedSwipeX = 0; touch.queuedSwipeY = 0; touch.queuedAction = false;
      gyro.calibrated = false;
      smoothX = 0; smoothY = 0; smoothZ = 0; smoothRoll = 0;
      lastOut = emptyOutput(modality, lastOut.provider);
    }

    function recalibrateGyro() {
      gyro.baseGamma = gyro.rawGamma;
      gyro.baseBeta = gyro.rawBeta;
      gyro.calibrated = true;
    }

    function queueAction() { touch.queuedAction = true; }
    function queueSwipe(sx, sy) {
      if (sx) touch.queuedSwipeX = sx > 0 ? 1 : -1;
      if (sy) touch.queuedSwipeY = sy > 0 ? 1 : -1;
    }

    // ブラウザ・ポインタ入力処理（テストからも直接呼び出せる純粋メソッド）
    function onPointerDown(id, x, y, vw, vh, nowMs) {
      pointers.set(id, { x: x, y: y });
      if (pointers.size === 1) {
        touch.active = true;
        touch.hadMultiTouch = false;
        touch.downTime = nowMs;
        touch.downX = x;
        touch.downY = y;
        touch.x = clamp(((x / Math.max(1, vw)) - 0.5) * 2.2, -1, 1);
        touch.y = clamp(-((y / Math.max(1, vh)) - 0.5) * 1.5, -1, 1);
      } else if (pointers.size >= 2) {
        touch.hadMultiTouch = true;
        var pts = Array.from(pointers.values());
        touch.basePinchDist = Math.max(20, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        touch.baseTwistAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      }
    }

    function onPointerMove(id, x, y, vw, vh) {
      if (!pointers.has(id)) return;
      pointers.set(id, { x: x, y: y });
      if (pointers.size === 1 && !touch.hadMultiTouch) {
        touch.x = clamp(((x / Math.max(1, vw)) - 0.5) * 2.2, -1, 1);
        touch.y = clamp(-((y / Math.max(1, vh)) - 0.5) * 1.5, -1, 1);
      } else if (pointers.size >= 2) {
        var pts = Array.from(pointers.values());
        var dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        var ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
        touch.pinch = clamp((dist - touch.basePinchDist) / 140, 0, 1);
        touch.twistRoll = clamp(ang - touch.baseTwistAngle, -1, 1);
      }
    }

    function onPointerUp(id, x, y, nowMs) {
      var wasSingle = pointers.size === 1;
      pointers.delete(id);
      if (pointers.size < 2) {
        touch.pinch = 0;
        touch.twistRoll = 0;
      }
      if (pointers.size === 0) {
        if (wasSingle && !touch.hadMultiTouch) {
          var cfg = ProfilesMod.getProfile('touch');
          var dtMs = nowMs - touch.downTime;
          var dx = x - touch.downX;
          var dy = y - touch.downY;
          var dist = Math.hypot(dx, dy);

          if (dtMs <= cfg.tapMaxMs && dist <= cfg.tapMaxPx) {
            touch.queuedAction = true;
          } else if (dtMs <= cfg.flickMaxMs && dist >= cfg.flickMinPx) {
            if (Math.abs(dx) >= Math.abs(dy)) touch.queuedSwipeX = dx > 0 ? 1 : -1;
            else touch.queuedSwipeY = dy < 0 ? 1 : -1;
          }
        }
        touch.active = false;
        touch.hadMultiTouch = false;
        touch.holdCharge = 0;
      }
    }

    function onGyroEvent(gamma, beta) {
      if (typeof gamma !== 'number' || typeof beta !== 'number') return;
      gyro.supported = true;
      gyro.rawGamma = gamma;
      gyro.rawBeta = beta;
      if (!gyro.calibrated) recalibrateGyro();
    }

    function bindDOM(targetEl) {
      if (!targetEl || typeof window === 'undefined') return function () {};
      var pDown = function (e) { onPointerDown(e.pointerId, e.clientX, e.clientY, window.innerWidth, window.innerHeight, performance.now()); };
      var pMove = function (e) { onPointerMove(e.pointerId, e.clientX, e.clientY, window.innerWidth, window.innerHeight); };
      var pUp = function (e) { onPointerUp(e.pointerId, e.clientX, e.clientY, performance.now()); };
      var kDown = function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
        if (e.key === 'q' || e.key === 'Q') touch.queuedSwipeX = -1;
        if (e.key === 'e' || e.key === 'E') touch.queuedSwipeX = 1;
        if (e.key === ' ') { e.preventDefault(); touch.queuedAction = true; }
      };
      var kUp = function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
        if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
      };
      var onOrient = function (e) {
        if (gyro.enabled && typeof e.gamma === 'number' && typeof e.beta === 'number') {
          onGyroEvent(e.gamma, e.beta);
        }
      };

      targetEl.addEventListener('pointerdown', pDown);
      window.addEventListener('pointermove', pMove);
      window.addEventListener('pointerup', pUp);
      window.addEventListener('pointercancel', pUp);
      window.addEventListener('keydown', kDown);
      window.addEventListener('keyup', kUp);
      window.addEventListener('deviceorientation', onOrient);

      return function unbind() {
        targetEl.removeEventListener('pointerdown', pDown);
        window.removeEventListener('pointermove', pMove);
        window.removeEventListener('pointerup', pUp);
        window.removeEventListener('pointercancel', pUp);
        window.removeEventListener('keydown', kDown);
        window.removeEventListener('keyup', kUp);
        window.removeEventListener('deviceorientation', onOrient);
      };
    }

    async function enableGyro() {
      if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return false;
      try {
        if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
          var res = await window.DeviceOrientationEvent.requestPermission();
          if (res !== 'granted') return false;
        }
        gyro.enabled = true;
        gyro.calibrated = false;
        return true;
      } catch (_) {
        return false;
      }
    }

    // Android ネイティブ振動フック（Claude Code が window.NeonNativeHaptics を注入すればネイティブ振動を使用）
    function haptic(kind) {
      if (typeof window === 'undefined') return;
      if (window.NeonNativeHaptics && typeof window.NeonNativeHaptics.trigger === 'function') {
        try { window.NeonNativeHaptics.trigger(kind); return; } catch (_) {}
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        var pat = kind === 'shatter' ? [22, 18, 45] : (kind === 'chain' ? [18, 12, 28] : (kind === 'roll' ? 14 : 10));
        try { navigator.vibrate(pat); } catch (_) {}
      }
    }

    function step(dt, ctx) {
      dt = clamp(dt || 0.016, 0.001, 0.06);
      ctx = ctx || {};
      var nowMs = typeof ctx.nowMs === 'number' ? ctx.nowMs : 0;
      if (faceSmileCooldown > 0) faceSmileCooldown -= dt;

      var cfg = ProfilesMod.getProfile(modality);
      var rawX = 0, rawY = 0, rawZ = 0, rawRoll = 0;
      var swipeX = touch.queuedSwipeX;
      var swipeY = touch.queuedSwipeY;
      var actionPulse = touch.queuedAction;
      var pinch = touch.pinch;
      var holdCharge = 0;
      var depthZ = 0;
      var burstPulse = false;
      var pushPulse = false;
      var spinDelta = 0;
      var spinDir = 0;
      var palmStop = false;
      var twoHandSpan = 0;
      var confidence = 1.0;
      var provider = 'touch_rich';
      var expr = { smile: 0, browUp: 0, frown: 0, blinkL: 0, blinkR: 0, eyesClosed: false };

      touch.queuedSwipeX = 0;
      touch.queuedSwipeY = 0;
      touch.queuedAction = false;

      if (touch.active && nowMs > 0) {
        var tCfg = ProfilesMod.getProfile('touch');
        var held = nowMs - touch.downTime;
        if (held > tCfg.holdStartMs) {
          holdCharge = clamp((held - tCfg.holdStartMs) / Math.max(100, tCfg.holdFullMs - tCfg.holdStartMs), 0, 1);
        }
      }

      if (modality === 'face' && ctx.frame) {
        var fo = face.step(ctx.frame, ctx.videoEl || null, nowMs);
        provider = fo.provider === 'mediapipe' ? 'mp_face52' : 'face_micro10';
        rawX = (fo.dx * cfg.gainX + fo.roll * cfg.rollMix) * sensitivity;
        rawY = fo.dy * cfg.gainY * sensitivity;
        rawZ = fo.dz;
        depthZ = fo.dz;
        rawRoll = fo.roll;
        expr = { smile: fo.smile, browUp: fo.browUp, frown: fo.frown, blinkL: fo.blinkL, blinkR: fo.blinkR, eyesClosed: fo.eyesClosed };
        if (fo.blinkPulse || (fo.smile >= cfg.smileActionThresh && faceSmileCooldown <= 0)) {
          actionPulse = true;
          faceSmileCooldown = cfg.actionCooldownSec;
        }
        holdCharge = Math.max(holdCharge, fo.smile > 0.5 ? (fo.smile - 0.5) * 2.0 : 0);
        palmStop = !!fo.eyesClosed;
        confidence = fo.lost ? 0.2 : 1.0;
      } else if (modality === 'hand' && (ctx.frame || ctx.videoEl)) {
        var ho = hand.step(ctx.frame, ctx.videoEl || null, nowMs);
        provider = ho.provider;
        rawX = ho.x * cfg.gainX * sensitivity;
        rawY = ho.y * cfg.gainY * sensitivity;
        rawZ = ho.z;
        depthZ = ho.depthZ;
        rawRoll = ho.roll * cfg.rollMix;
        if (ho.swipeX) swipeX = ho.swipeX;
        if (ho.swipeY) swipeY = ho.swipeY;
        if (ho.actionPulse) actionPulse = true;
        burstPulse = !!ho.burstPulse;
        pushPulse = !!ho.pushPulse;
        spinDelta = ho.spinDelta || 0;
        spinDir = ho.spinDir || 0;
        palmStop = !!ho.palmStop;
        twoHandSpan = ho.twoHandSpan || 0;
        pinch = Math.max(pinch, ho.pinch);
        holdCharge = Math.max(holdCharge, ho.charge || 0, ho.pinch);
        confidence = ho.confidence;
      } else if (modality === 'gyro') {
        provider = 'gyro_tilt';
        var dg = gyro.rawGamma - gyro.baseGamma;
        var db = gyro.rawBeta - gyro.baseBeta;
        rawX = clamp(dg / cfg.maxTiltDegX, -1, 1) * sensitivity;
        rawY = clamp(-db / cfg.maxTiltDegY, -1, 1) * sensitivity;
        rawRoll = rawX * 0.5;
        confidence = gyro.supported ? 1.0 : 0.4;
      } else {
        provider = 'touch_rich';
        rawX = touch.x * cfg.gainX * sensitivity;
        rawY = touch.y * cfg.gainY * sensitivity;
        rawRoll = touch.twistRoll;
      }

      // キーボード上書き（PC検証・アクセシビリティ対応）
      if (keys.left) rawX = -0.9;
      else if (keys.right) rawX = 0.9;
      if (keys.up) rawY = 0.7;
      else if (keys.down) rawY = -0.7;

      // 統一デッドゾーン＋指数カーブ＋60fpsスプリング補間
      var curvedX = ProfilesMod.applyCurve(clamp(rawX, -1, 1), cfg.deadzone, cfg.expo);
      var curvedY = ProfilesMod.applyCurve(clamp(rawY, -1, 1), cfg.deadzone, cfg.expo);
      var alpha = Math.min(1, dt * (cfg.smoothHz || 14));
      smoothX += (curvedX - smoothX) * alpha;
      smoothY += (curvedY - smoothY) * alpha;
      smoothZ += (clamp(rawZ, -1, 1) - smoothZ) * alpha;
      smoothRoll += (clamp(rawRoll, -1, 1) - smoothRoll) * alpha;

      lastOut = {
        modality: modality,
        provider: provider,
        steerX: smoothX,
        steerY: smoothY,
        steerZ: smoothZ,
        depthZ: depthZ,
        roll: smoothRoll,
        swipeX: swipeX,
        swipeY: swipeY,
        pinch: pinch,
        actionPulse: actionPulse,
        holdCharge: holdCharge,
        burstPulse: burstPulse,
        pushPulse: pushPulse,
        spinDelta: spinDelta,
        spinDir: spinDir,
        palmStop: palmStop,
        twoHandSpan: twoHandSpan,
        expression: expr,
        confidence: confidence
      };
      return lastOut;
    }

    return {
      setModality: setModality,
      getModality: function () { return modality; },
      setSensitivity: setSensitivity,
      lockFace: lockFace,
      resetAll: resetAll,
      enableGyro: enableGyro,
      recalibrateGyro: recalibrateGyro,
      queueAction: queueAction,
      queueSwipe: queueSwipe,
      onPointerDown: onPointerDown,
      onPointerMove: onPointerMove,
      onPointerUp: onPointerUp,
      onGyroEvent: onGyroEvent,
      bindDOM: bindDOM,
      haptic: haptic,
      step: step,
      last: function () { return lastOut; }
    };
  }

  return { createSpatialInput: createSpatialInput, emptyOutput: emptyOutput };
}));
