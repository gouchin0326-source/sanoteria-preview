(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonControlProfiles = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Codex チューニング領域：感度・デッドゾーン・指数カーブ・間引きFPS・フリック閾値を純粋データ化
  // 映像コード（WebGL2）に一切触れず、このプロファイルと自動回帰テストだけで手触りを最適化可能

  var PROFILES = {
    face: {
      deadzone: 0.06,
      expo: 1.35,
      gainX: 1.48,
      gainY: 1.15,
      rollMix: 0.85,
      smoothHz: 14.0,
      smileActionThresh: 0.72,
      actionCooldownSec: 1.4
    },
    hand: {
      deadzone: 0.03,
      expo: 1.02,
      gainX: 1.95,
      gainY: 1.65,
      rollMix: 0.75,
      smoothHz: 18.0,
      throttleFps: 18,          // MediaPipe Hands 解析間引き（18fps解析→60fps補間でWebGL2 60fps死守）
      motionDiffThresh: 14,     // 0モデル空中ハンドの差分閾値（実機スマホで確実に拾う高感度）
      activeMinRatio: 0.005,    // 静止時ネガティブコントロール下限
      swipeVelThresh: 1.05,     // 空中スワイプ発火速度（正規化座標/秒）
      burstAreaThresh: 0.11,    // 0モデル：パーッと広げた／押し出した時のアクション発火閾値
      fistOpenMax: 0.28,        // グー溜め判定（openness <= 0.28）
      burstOpenMin: 0.72,       // パー解放判定（openness >= 0.72）
      chargeBuildSec: 0.55,     // グーを握って満タンになるまでの秒数
      pushVelThresh: 1.15,      // カメラ手前への押し出し発火速度（depthZ/秒）
      spinAccumThresh: 1.8,     // 指くるくる1周判定の累積角（ラジアン）
      palmStopHoldSec: 0.40,    // パー静止で時間スロー（パームストップ）発動秒数
      palmStopMoveMax: 0.08,    // パームストップ中の許容ブレ幅
      swipeCooldownSec: 0.34,
      actionCooldownSec: 0.55
    },
    touch: {
      deadzone: 0.02,
      expo: 1.12,
      gainX: 1.10,
      gainY: 1.00,
      smoothHz: 18.0,
      flickMinPx: 42,
      flickMaxMs: 240,
      tapMaxPx: 18,
      tapMaxMs: 210,
      holdStartMs: 260,
      holdFullMs: 900
    },
    gyro: {
      deadzone: 0.06,
      expo: 1.28,
      maxTiltDegX: 26.0,
      maxTiltDegY: 20.0,
      smoothHz: 12.0
    }
  };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // 滑らかなデッドゾーン＋指数カーブ（微細な動きは繊細に、大きな傾きはキレ良く反応）
  function applyCurve(val, deadzone, expo) {
    var dz = clamp(deadzone || 0, 0, 0.5);
    var ex = expo || 1.0;
    var av = Math.abs(val);
    if (av <= dz) return 0;
    var norm = clamp((av - dz) / (1.0 - dz), 0, 1);
    var curved = Math.pow(norm, ex);
    return val < 0 ? -curved : curved;
  }

  function getProfile(modality) {
    var base = PROFILES[modality] || PROFILES.touch;
    return Object.assign({}, base);
  }

  return {
    PROFILES: PROFILES,
    applyCurve: applyCurve,
    getProfile: getProfile
  };
}));
