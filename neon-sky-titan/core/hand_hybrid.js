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
      depthZ: 0,        // カメラからの相対距離（-1:遠い / 0:基準 / +1:近い）
      pinch: 0,
      openness: 0.5,
      charge: 0,        // グーで溜め中のエネルギー（0..1）
      burstPulse: false,// グー溜め → パー解放の爆発パルス
      pushPulse: false, // 手前からカメラ方向への押し出しパルス
      spinDelta: 0,     // 指くるくる回転角の変化量（ラジアン、+時計/-反時計）
      spinDir: 0,       // くるくる成立方向（+1 / -1 / 0）
      palmStop: false,  // パーをカメラに向けて静止（時間スロー / 一時停止）
      twoHandSpan: 0,   // 両手広げ幅（0..1・オプション）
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
    var hadPrevMp = false;
    var mpTarget = { x: 0, y: 0, z: 0, depthZ: 0, roll: 0, pinch: 0, openness: 0.5, twoHandSpan: 0, confidence: 0 };
    var mpSmooth = { x: 0, y: 0, z: 0, depthZ: 0, roll: 0, pinch: 0, openness: 0.5, twoHandSpan: 0 };
    var prevMpPinch = false;
    var basePalmSpan = 0;
    var chargeVal = 0;
    var palmHoldSec = 0;
    var tipTrail = []; // 人差し指先軌跡（くるくる回転角検出用・最大12点）
    var spinAccum = 0;
    var lastPushMs = -Infinity;

    // 0モデル動体トラッカー状態
    var prevLum = null;
    var prevMicroActive = false;
    var smoothX = 0, smoothY = 0, smoothZ = 0;
    var lastX = 0, lastY = 0;
    var holdTimer = 0;
    var prevActiveRatio = 0;
    var lastStepMs = 0;
    var lastSwipeMs = -Infinity;
    var lastActionMs = -Infinity;
    var lastOut = emptyHand(activeProvider);

    function reset() {
      prevLum = null;
      prevMicroActive = false;
      smoothX = 0; smoothY = 0; smoothZ = 0;
      lastX = 0; lastY = 0;
      holdTimer = 0;
      prevActiveRatio = 0;
      lastStepMs = 0;
      lastMpMs = -Infinity;
      mpHealthy = false;
      hadPrevMp = false;
      lastSwipeMs = -Infinity;
      lastActionMs = -Infinity;
      lastPushMs = -Infinity;
      prevMpPinch = false;
      basePalmSpan = 0;
      chargeVal = 0;
      palmHoldSec = 0;
      tipTrail = [];
      spinAccum = 0;
      mpTarget = { x: 0, y: 0, z: 0, depthZ: 0, roll: 0, pinch: 0, openness: 0.5, twoHandSpan: 0, confidence: 0 };
      mpSmooth = { x: 0, y: 0, z: 0, depthZ: 0, roll: 0, pinch: 0, openness: 0.5, twoHandSpan: 0 };
      lastOut = emptyHand(activeProvider);
    }

    function computeTipSpin(tipX, tipY) {
      tipTrail.push({ x: tipX, y: tipY });
      if (tipTrail.length > 12) tipTrail.shift();
      if (tipTrail.length < 5) return 0;
      var cx = 0, cy = 0;
      for (var i = 0; i < tipTrail.length; i++) { cx += tipTrail[i].x; cy += tipTrail[i].y; }
      cx /= tipTrail.length;
      cy /= tipTrail.length;
      var p1 = tipTrail[tipTrail.length - 2];
      var p2 = tipTrail[tipTrail.length - 1];
      var r1 = Math.hypot(p1.x - cx, p1.y - cy);
      var r2 = Math.hypot(p2.x - cx, p2.y - cy);
      // 微細ジッター誤爆防止：半径0.055以上の明確な円運動のみカウント
      if (r1 < 0.055 || r2 < 0.055) return 0;
      var a1 = Math.atan2(p1.y - cy, p1.x - cx);
      var a2 = Math.atan2(p2.y - cy, p2.x - cx);
      var d = a2 - a1;
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return Math.abs(d) < 1.3 ? d : 0;
    }

    function stepMediaPipe(videoEl, tMs, dt) {
      var minInterval = 1000 / Math.max(8, cfg.throttleFps || 18);
      var swipeX = 0, swipeY = 0, actionPulse = false;
      var burstPulse = false, pushPulse = false, spinDelta = 0, spinDir = 0;

      if (!mpHealthy || (tMs - lastMpMs >= minInterval)) {
        var raw = mpAdapter.detect(videoEl, tMs);
        if (!raw || raw.fallback) {
          mpHealthy = false;
          hadPrevMp = false;
          return null;
        }
        var gapMs = lastMpMs > 0 ? (tMs - lastMpMs) : minInterval;
        var dtSec = lastMpMs > 0 ? clamp(gapMs / 1000, 0.025, 0.25) : (minInterval / 1000);
        lastMpMs = tMs;
        mpHealthy = true;

        var conf = clamp(typeof raw.confidence === 'number' ? raw.confidence : 0.9, 0, 1);
        // 手がフレーム外・低信頼度ならロスト扱いにして再入場時の誤スワイプを完全防止
        if (conf <= 0.25) {
          hadPrevMp = false;
          chargeVal = Math.max(0, chargeVal - dtSec * 1.5);
          palmHoldSec = 0;
          tipTrail.length = 0;
          spinAccum = 0;
          mpTarget.confidence = conf;
        } else {
          var nx = clamp(raw.x || 0, -1, 1);
          var ny = clamp(raw.y || 0, -1, 1);
          var openness = clamp(typeof raw.openness === 'number' ? raw.openness : 0.5, 0, 1);

          // カメラ距離（palmSpan 基準キャリブレーション → -1..+1 の相対距離）
          var depthZ = clamp(raw.z || 0, -1, 1);
          if (typeof raw.palmSpan === 'number' && raw.palmSpan > 0.02) {
            if (basePalmSpan <= 0) basePalmSpan = raw.palmSpan;
            depthZ = clamp(((raw.palmSpan / basePalmSpan) - 1.0) * 1.8, -1, 1);
          }

          var isEntry = !hadPrevMp || gapMs > 450;
          var vx = isEntry ? 0 : (nx - mpTarget.x) / dtSec;
          var vy = isEntry ? 0 : (ny - mpTarget.y) / dtSec;
          var vz = isEntry ? 0 : (depthZ - mpTarget.depthZ) / dtSec;
          hadPrevMp = true;

          // 1) 上下左右スワイプ
          if (!isEntry && (tMs - lastSwipeMs >= cfg.swipeCooldownSec * 1000)) {
            if (Math.abs(vx) >= cfg.swipeVelThresh && Math.abs(vx) >= Math.abs(vy)) {
              swipeX = vx > 0 ? 1 : -1;
              lastSwipeMs = tMs;
            } else if (Math.abs(vy) >= cfg.swipeVelThresh) {
              swipeY = vy > 0 ? 1 : -1;
              lastSwipeMs = tMs;
            }
          }

          // 2) 手前からカメラに向けて押し出す（Z-push）
          if (!isEntry && vz >= (cfg.pushVelThresh || 1.35) && (tMs - lastPushMs >= cfg.actionCooldownSec * 1000)) {
            pushPulse = true;
            actionPulse = true;
            lastPushMs = tMs;
          }

          // 3) グーで溜めて → パーで解放（Charge & Burst）
          if (openness <= (cfg.fistOpenMax || 0.28)) {
            chargeVal = clamp(chargeVal + dtSec / Math.max(0.2, cfg.chargeBuildSec || 0.55), 0, 1);
          } else if (openness >= (cfg.burstOpenMin || 0.72) && chargeVal >= 0.35) {
            burstPulse = true;
            actionPulse = true;
            chargeVal = 0;
            lastActionMs = tMs;
          } else {
            chargeVal = Math.max(0, chargeVal - dtSec * 0.9);
          }

          // 4) 指くるくる（人差し指先 tipX/tipY の軌跡から回転角を算出・グー中は無効）
          if (typeof raw.tipX === 'number' && typeof raw.tipY === 'number' && openness > (cfg.fistOpenMax || 0.28)) {
            spinDelta = computeTipSpin(raw.tipX, raw.tipY);
            // 往復振り（符号反転）は蓄積をリセットして誤爆防止
            if (spinDelta !== 0 && spinAccum !== 0 && (spinDelta * spinAccum < 0)) {
              spinAccum *= 0.25;
            }
            spinAccum = spinAccum * 0.88 + spinDelta;
            var spThresh = cfg.spinAccumThresh || 1.8;
            if (Math.abs(spinAccum) >= spThresh) {
              spinDir = spinAccum > 0 ? 1 : -1;
              spinAccum = 0;
            }
          } else {
            tipTrail.length = 0;
            spinAccum *= 0.5;
          }

          // 5) パー静止でパームストップ（時間スロー / 空間静止）
          var moveDist = isEntry ? 0 : Math.hypot(nx - mpTarget.x, ny - mpTarget.y);
          if (openness >= (cfg.burstOpenMin || 0.72) && moveDist <= (cfg.palmStopMoveMax || 0.08) && chargeVal < 0.1) {
            palmHoldSec += dtSec;
          } else {
            palmHoldSec = 0;
          }

          // 6) つまみ（ピンチ）＆ 指ポーズ（銃 / グー / チョキ / パー）
          var pinch = clamp(raw.pinch || 0, 0, 1);
          var isPinched = pinch > 0.72;
          var fingerGun = !!raw.fingerGun || raw.pose === 'gun';
          var handPose = raw.pose || (fingerGun ? 'gun' : (openness <= (cfg.fistOpenMax || 0.28) ? 'rock' : (openness >= (cfg.burstOpenMin || 0.72) ? 'paper' : 'none')));
          if (!isEntry && (isPinched && !prevMpPinch) && (tMs - lastActionMs >= cfg.actionCooldownSec * 1000)) {
            actionPulse = true;
            lastActionMs = tMs;
          }
          prevMpPinch = isPinched;

          mpTarget.x = nx;
          mpTarget.y = ny;
          mpTarget.z = depthZ;
          mpTarget.depthZ = depthZ;
          mpTarget.roll = clamp(raw.roll || 0, -1, 1);
          mpTarget.pinch = pinch;
          mpTarget.openness = openness;
          mpTarget.twoHandSpan = clamp(raw.twoHandSpan || 0, 0, 1);
          mpTarget.fingerGun = fingerGun;
          mpTarget.pose = handPose;
          mpTarget.confidence = conf;
        }
      }

      // 60fps スプリング補間（WebGL2の60fps滑らかさと完全同期）
      var a = Math.min(1, dt * (cfg.smoothHz || 14));
      mpSmooth.x += (mpTarget.x - mpSmooth.x) * a;
      mpSmooth.y += (mpTarget.y - mpSmooth.y) * a;
      mpSmooth.z += (mpTarget.z - mpSmooth.z) * a;
      mpSmooth.depthZ += (mpTarget.depthZ - mpSmooth.depthZ) * a;
      mpSmooth.roll += (mpTarget.roll - mpSmooth.roll) * a;
      mpSmooth.pinch += (mpTarget.pinch - mpSmooth.pinch) * a;
      mpSmooth.openness += (mpTarget.openness - mpSmooth.openness) * a;
      mpSmooth.twoHandSpan += (mpTarget.twoHandSpan - mpSmooth.twoHandSpan) * a;

      return {
        provider: 'mp_hand21',
        active: mpTarget.confidence > 0.25,
        x: mpSmooth.x,
        y: mpSmooth.y,
        z: mpSmooth.z,
        depthZ: mpSmooth.depthZ,
        roll: mpSmooth.roll,
        pinch: mpSmooth.pinch,
        openness: mpSmooth.openness,
        charge: chargeVal,
        burstPulse: burstPulse,
        pushPulse: pushPulse,
        spinDelta: spinDelta,
        spinDir: spinDir,
        palmStop: palmHoldSec >= (cfg.palmStopHoldSec || 0.4),
        twoHandSpan: mpSmooth.twoHandSpan,
        fingerGun: !!mpTarget.fingerGun,
        pose: mpTarget.pose || 'none',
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

      // 画面全体の58%以上が一斉変化した場合は自動露出(AE)や照明フリッカーとして棄却（誤作動防止）
      if (activeRatio > 0.58) {
        prevMicroActive = false;
        return emptyHand('hand_micro0');
      }

      if (activeRatio >= (cfg.activeMinRatio || 0.005) && sumW > 0) {
        // 快適な手の可動域で画面端(-1..+1)までしっかり届くよう 1.45倍に増幅
        var cx = clamp((((sumX / sumW) / (w - 1)) * 2.0 - 1.0) * 1.45, -1, 1);
        var cy = clamp((-(((sumY / sumW) / (h - 1)) * 2.0 - 1.0)) * 1.45, -1, 1);
        var cz = clamp((activeRatio - 0.03) * 5.2, -0.4, 1.0);

        var dtSec = Math.max(0.016, dt);
        var vx = prevMicroActive ? (cx - lastX) / dtSec : 0;
        var vy = prevMicroActive ? (cy - lastY) / dtSec : 0;
        var ratioSurge = activeRatio - prevActiveRatio;
        prevActiveRatio = activeRatio;
        lastX = cx;
        lastY = cy;
        prevMicroActive = true;
        holdTimer = 0.75;

        if (tMs - lastSwipeMs >= cfg.swipeCooldownSec * 1000) {
          if (Math.abs(vx) >= cfg.swipeVelThresh && Math.abs(vx) >= Math.abs(vy)) {
            swipeX = vx > 0 ? 1 : -1;
            lastSwipeMs = tMs;
          } else if (Math.abs(vy) >= cfg.swipeVelThresh) {
            swipeY = vy > 0 ? 1 : -1;
            lastSwipeMs = tMs;
          }
        }

        var pushPulse = false;
        if (ratioSurge >= 0.045 && activeRatio >= 0.07 && (tMs - lastPushMs >= cfg.actionCooldownSec * 1000)) {
          pushPulse = true;
          actionPulse = true;
          lastPushMs = tMs;
        }
        if (activeRatio >= (cfg.burstAreaThresh || 0.11) && (tMs - lastActionMs >= cfg.actionCooldownSec * 1000)) {
          actionPulse = true;
          lastActionMs = tMs;
        }

        var alpha = Math.min(1, dt * (cfg.smoothHz || 18));
        smoothX += (cx - smoothX) * alpha;
        smoothY += (cy - smoothY) * alpha;
        smoothZ += (cz - smoothZ) * alpha;

        return {
          provider: 'hand_micro0',
          active: true,
          x: clamp(smoothX, -1, 1),
          y: clamp(smoothY, -1, 1),
          z: clamp(smoothZ, -1, 1),
          depthZ: clamp(smoothZ, -1, 1),
          roll: clamp(smoothX * 0.55, -1, 1),
          pinch: 0,
          openness: clamp(activeRatio * 6.0, 0, 1),
          charge: 0,
          burstPulse: actionPulse && activeRatio >= (cfg.burstAreaThresh || 0.11),
          pushPulse: pushPulse,
          spinDelta: 0,
          spinDir: 0,
          palmStop: false,
          twoHandSpan: 0,
          swipeX: swipeX,
          swipeY: swipeY,
          actionPulse: actionPulse,
          confidence: clamp(activeRatio * 18.0, 0.35, 1.0)
        };
      }

      // 静止時：0.75秒間は狙った位置をしっかり保持し、その後ゆっくり中央へ戻す
      prevMicroActive = false;
      prevActiveRatio *= Math.max(0, 1 - dt * 6.0);
      if (holdTimer > 0) {
        holdTimer = Math.max(0, holdTimer - dt);
      } else {
        var decay = Math.max(0, 1 - dt * 1.15);
        smoothX *= decay;
        smoothY *= decay;
      }
      smoothZ *= Math.max(0, 1 - dt * 3.0);
      return {
        provider: 'hand_micro0',
        active: holdTimer > 0,
        x: Math.abs(smoothX) < 0.01 ? 0 : smoothX,
        y: Math.abs(smoothY) < 0.01 ? 0 : smoothY,
        z: Math.abs(smoothZ) < 0.01 ? 0 : smoothZ,
        depthZ: Math.abs(smoothZ) < 0.01 ? 0 : smoothZ,
        roll: clamp(smoothX * 0.4, -1, 1),
        pinch: 0,
        openness: 0,
        charge: 0,
        burstPulse: false,
        pushPulse: false,
        spinDelta: 0,
        spinDir: 0,
        palmStop: false,
        twoHandSpan: 0,
        swipeX: 0,
        swipeY: 0,
        actionPulse: false,
        confidence: holdTimer > 0 ? 0.45 : 0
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
