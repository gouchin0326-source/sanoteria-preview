(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./control_profiles.js'));
  else root.NeonHybridHand = factory(root.NeonControlProfiles);
}(typeof globalThis === 'object' ? globalThis : this, function (ProfilesMod) {
  'use strict';

  // 共通ハイブリッド空中ハンドエンジン（Google Play 全ジャンル共通コア）
  // 優先順：
  //  1) APK同梱ローカル MediaPipe Hands 21関節（window.NeonLocalHandAdapter があれば自動接続・18fps間引き→60fps補間）
  //  2) AIモデル0 超軽量・空中ハンド動体重心＆スワイプ＆バースト解析（通信0・0.2ms/フレーム）

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function emptyHand(provider) {
    return {
      provider: provider || 'hand_micro0',
      active: false,
      x: 0, y: 0, z: 0, roll: 0,
      pinch: 0,
      openness: 0.5,
      swipeX: 0,
      swipeY: 0,
      actionPulse: false,
      confidence: 0
    };
  }

  function createHybridHand(opts) {
    opts = opts || {};
    var cfg = Object.assign(ProfilesMod.getProfile('hand'), opts);
    var mpAdapter = opts.handAdapter || (typeof window !== 'undefined' && window.NeonLocalHandAdapter) || null;
    var activeProvider = mpAdapter ? 'mp_hand21' : 'hand_micro0';

    // MediaPipe 間引き＆60fps補間キャッシュ
    var lastMpMs = -Infinity;
    var mpHealthy = false;
    var mpTarget = { x: 0, y: 0, z: 0, roll: 0, pinch: 0, openness: 0.5, confidence: 0 };
    var mpSmooth = { x: 0, y: 0, z: 0, roll: 0, pinch: 0, openness: 0.5 };
    var prevMpPinch = false;

    // 0モデル動体トラッカー状態
    var prevLum = null;
    var smoothX = 0, smoothY = 0, smoothZ = 0;
    var lastX = 0, lastY = 0;
    var lastStepMs = 0;
    var lastSwipeMs = -Infinity;
    var lastActionMs = -Infinity;
    var lastOut = emptyHand(activeProvider);

    function reset() {
      prevLum = null;
      smoothX = 0; smoothY = 0; smoothZ = 0;
      lastX = 0; lastY = 0;
      lastStepMs = 0;
      lastMpMs = -Infinity;
      mpHealthy = false;
      lastSwipeMs = -Infinity;
      lastActionMs = -Infinity;
      prevMpPinch = false;
      mpTarget = { x: 0, y: 0, z: 0, roll: 0, pinch: 0, openness: 0.5, confidence: 0 };
      mpSmooth = { x: 0, y: 0, z: 0, roll: 0, pinch: 0, openness: 0.5 };
      lastOut = emptyHand(activeProvider);
    }

    function stepMediaPipe(videoEl, tMs, dt) {
      var minInterval = 1000 / Math.max(8, cfg.throttleFps || 18);
      var swipeX = 0, swipeY = 0, actionPulse = false;

      if (!mpHealthy || (tMs - lastMpMs >= minInterval)) {
        var raw = mpAdapter.detect(videoEl, tMs);
        if (!raw || raw.fallback) {
          mpHealthy = false;
          return null;
        }
        lastMpMs = tMs;
        mpHealthy = true;

        var nx = clamp(raw.x || 0, -1, 1);
        var ny = clamp(raw.y || 0, -1, 1);
        var dtSec = Math.max(0.03, minInterval / 1000);
        var vx = (nx - mpTarget.x) / dtSec;
        var vy = (ny - mpTarget.y) / dtSec;

        if (tMs - lastSwipeMs >= cfg.swipeCooldownSec * 1000) {
          if (Math.abs(vx) >= cfg.swipeVelThresh && Math.abs(vx) >= Math.abs(vy)) {
            swipeX = vx > 0 ? 1 : -1;
            lastSwipeMs = tMs;
          } else if (Math.abs(vy) >= cfg.swipeVelThresh) {
            swipeY = vy > 0 ? 1 : -1;
            lastSwipeMs = tMs;
          }
        }

        var pinch = clamp(raw.pinch || 0, 0, 1);
        var isPinched = pinch > 0.72;
        if (isPinched && !prevMpPinch && (tMs - lastActionMs >= cfg.actionCooldownSec * 1000)) {
          actionPulse = true;
          lastActionMs = tMs;
        }
        prevMpPinch = isPinched;

        mpTarget.x = nx;
        mpTarget.y = ny;
        mpTarget.z = clamp(raw.z || 0, -1, 1);
        mpTarget.roll = clamp(raw.roll || 0, -1, 1);
        mpTarget.pinch = pinch;
        mpTarget.openness = clamp(typeof raw.openness === 'number' ? raw.openness : 0.5, 0, 1);
        mpTarget.confidence = clamp(typeof raw.confidence === 'number' ? raw.confidence : 0.9, 0, 1);
      }

      // 60fps スプリング補間（WebGL2の60fps滑らかさと完全同期）
      var a = Math.min(1, dt * (cfg.smoothHz || 14));
      mpSmooth.x += (mpTarget.x - mpSmooth.x) * a;
      mpSmooth.y += (mpTarget.y - mpSmooth.y) * a;
      mpSmooth.z += (mpTarget.z - mpSmooth.z) * a;
      mpSmooth.roll += (mpTarget.roll - mpSmooth.roll) * a;
      mpSmooth.pinch += (mpTarget.pinch - mpSmooth.pinch) * a;
      mpSmooth.openness += (mpTarget.openness - mpSmooth.openness) * a;

      return {
        provider: 'mp_hand21',
        active: mpTarget.confidence > 0.25,
        x: mpSmooth.x,
        y: mpSmooth.y,
        z: mpSmooth.z,
        roll: mpSmooth.roll,
        pinch: mpSmooth.pinch,
        openness: mpSmooth.openness,
        swipeX: swipeX,
        swipeY: swipeY,
        actionPulse: actionPulse,
        confidence: mpTarget.confidence
      };
    }

    function stepMicroZero(frameObj, tMs, dt) {
      if (!frameObj || !frameObj.lum) return emptyHand('hand_micro0');
      var w = frameObj.w || 128;
      var h = frameObj.h || 80;
      var lum = frameObj.lum;

      if (!prevLum || prevLum.length !== lum.length) {
        prevLum = new Uint8Array(lum);
        lastStepMs = tMs;
        return emptyHand('hand_micro0');
      }

      // 2pxステップの間引き走査で超高速（約2,560点＝0.2ms未満）
      var sumW = 0, sumX = 0, sumY = 0, activeCount = 0, samples = 0;
      var thresh = cfg.motionDiffThresh || 22;
      for (var y = 4; y < h - 4; y += 2) {
        var row = y * w;
        for (var x = 4; x < w - 4; x += 2) {
          var idx = row + x;
          var delta = lum[idx] - prevLum[idx];
          var diff = Math.abs(delta);
          samples++;
          if (diff > thresh) {
            var wt = (diff - thresh) * (delta > 0 ? 1.5 : 0.7);
            sumW += wt;
            sumX += (w - 1 - x) * wt; // 自撮りミラー反転（右に手を動かすと +X）
            sumY += y * wt;
            activeCount++;
          }
        }
      }
      prevLum.set(lum);

      var activeRatio = samples > 0 ? activeCount / samples : 0;
      var swipeX = 0, swipeY = 0, actionPulse = false;

      if (activeRatio >= (cfg.activeMinRatio || 0.012) && sumW > 0) {
        var cx = ((sumX / sumW) / (w - 1)) * 2.0 - 1.0;
        var cy = -(((sumY / sumW) / (h - 1)) * 2.0 - 1.0);
        var cz = clamp((activeRatio - 0.04) * 4.5, -0.5, 1.0);

        var dtSec = Math.max(0.016, dt);
        var vx = (cx - lastX) / dtSec;
        var vy = (cy - lastY) / dtSec;
        lastX = cx;
        lastY = cy;

        if (tMs - lastSwipeMs >= cfg.swipeCooldownSec * 1000) {
          if (Math.abs(vx) >= cfg.swipeVelThresh && Math.abs(vx) >= Math.abs(vy)) {
            swipeX = vx > 0 ? 1 : -1;
            lastSwipeMs = tMs;
          } else if (Math.abs(vy) >= cfg.swipeVelThresh) {
            swipeY = vy > 0 ? 1 : -1;
            lastSwipeMs = tMs;
          }
        }

        if (activeRatio >= (cfg.burstAreaThresh || 0.16) && (tMs - lastActionMs >= cfg.actionCooldownSec * 1000)) {
          actionPulse = true;
          lastActionMs = tMs;
        }

        var alpha = Math.min(1, dt * (cfg.smoothHz || 13));
        smoothX += (cx - smoothX) * alpha;
        smoothY += (cy - smoothY) * alpha;
        smoothZ += (cz - smoothZ) * alpha;

        return {
          provider: 'hand_micro0',
          active: true,
          x: clamp(smoothX, -1, 1),
          y: clamp(smoothY, -1, 1),
          z: clamp(smoothZ, -1, 1),
          roll: clamp(smoothX * 0.45, -1, 1),
          pinch: 0,
          openness: clamp(activeRatio * 5.0, 0, 1),
          swipeX: swipeX,
          swipeY: swipeY,
          actionPulse: actionPulse,
          confidence: clamp(activeRatio * 12.0, 0.25, 1.0)
        };
      }

      // 静止時：ゆっくり中央へ減衰（誤作動ゼロ）
      var decay = Math.max(0, 1 - dt * 3.8);
      smoothX *= decay;
      smoothY *= decay;
      smoothZ *= decay;
      return {
        provider: 'hand_micro0',
        active: false,
        x: Math.abs(smoothX) < 0.01 ? 0 : smoothX,
        y: Math.abs(smoothY) < 0.01 ? 0 : smoothY,
        z: Math.abs(smoothZ) < 0.01 ? 0 : smoothZ,
        roll: 0,
        pinch: 0,
        openness: 0,
        swipeX: 0,
        swipeY: 0,
        actionPulse: false,
        confidence: 0
      };
    }

    function step(frameObj, videoEl, tMs) {
      var now = typeof tMs === 'number' ? tMs : (lastStepMs + 16);
      var dt = lastStepMs > 0 ? clamp((now - lastStepMs) / 1000, 0.008, 0.08) : 0.016;
      lastStepMs = now;

      if (mpAdapter && mpAdapter.detect && videoEl) {
        try {
          var mpOut = stepMediaPipe(videoEl, now, dt);
          if (mpOut) {
            activeProvider = 'mp_hand21';
            lastOut = mpOut;
            return lastOut;
          }
        } catch (_) {
          // 無停止で 0モデル空中ハンドへ自動フォールバック
          mpHealthy = false;
          activeProvider = 'hand_micro0';
        }
      }
      activeProvider = 'hand_micro0';
      lastOut = stepMicroZero(frameObj, now, dt);
      return lastOut;
    }

    return {
      reset: reset,
      step: step,
      getProvider: function () { return activeProvider; },
      last: function () { return lastOut; }
    };
  }

  return { createHybridHand: createHybridHand, emptyHand: emptyHand };
}));
