(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriCraftCore = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // TSUKIMORI CRAFT 共通ピンボール物理コア（台非依存・凍結レイヤー）
  var BALL_R = 0.64;
  var GRAV_Z = 27.5;
  var MAX_SPEED = 62.0;
  var SUBSTEPS = 8;

  var WALL_L = -11.5;
  var WALL_R = 11.5;
  var LANE_X = 9.75;
  var PLAY_CX = -0.9;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createPinball(tableModule) {
    var rngState = null;
    function setSeed(seed) {
      if (seed === null || seed === undefined) { rngState = null; return; }
      rngState = (seed >>> 0) || 1;
    }
    function rand() {
      if (rngState === null) return Math.random();
      rngState = (rngState + 0x6D2B79F5) >>> 0;
      var t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    var slingshots = [
      { ax: -8.6, az: 6.2, bx: -5.8, bz: 11.6, flash: 0 },
      { ax:  6.8, az: 6.2, bx:  4.0, bz: 11.6, flash: 0 }
    ];
    // 実機そのままの左右インレーン／アウトレーン仕切り壁＋ガイド
    var guides = [
      { ax: -9.6, az: 5.2, bx: -9.6, bz: 11.4 },
      { ax:  7.8, az: 5.2, bx:  7.8, bz: 11.4 },
      { ax: -9.6, az: 11.4, bx: -5.3, bz: 15.2 },
      { ax:  7.8, az: 11.4, bx:  3.5, bz: 15.2 },
      { ax: WALL_L, az: 11.8, bx: -6.6, bz: 16.4 },
      { ax: LANE_X, az: 11.8, bx:  4.8, bz: 16.4 }
    ];
    var extraGuides = (tableModule && Array.isArray(tableModule.GUIDES)) ? tableModule.GUIDES : [];
    for (var eg = 0; eg < extraGuides.length; eg++) guides.push(extraGuides[eg]);
    var savePost = { x: PLAY_CX, z: 16.5, r: 1.16, active: true, shield: 3, maxShield: 3, regenCd: 0, flash: 0 };
    var flippers = {
      left:  { px: -5.3, pz: 15.2, len: 3.45, r: 0.40, rest: 0.46, active: -0.58, ang: 0.46, angVel: 0, pressed: false },
      right: { px:  3.5, pz: 15.2, len: 3.45, r: 0.40, rest: Math.PI - 0.46, active: Math.PI + 0.58, ang: Math.PI - 0.46, angVel: 0, pressed: false },
      upper: { px:  8.6, pz: -3.2, len: 3.20, r: 0.36, rest: Math.PI - 0.42, active: Math.PI + 0.62, ang: Math.PI - 0.42, angVel: 0, pressed: false }
    };

    var worldPreset = (tableModule && tableModule.WORLD_PRESET) || {
      name: '月時計の工房',
      skyA: [0.03, 0.06, 0.16],
      skyB: [0.09, 0.15, 0.34],
      moonCol: [1.0, 0.92, 0.68],
      railCol: [0.35, 0.90, 1.0],
      glassCol: [0.10, 0.22, 0.44],
      eclipse: 0.0,
      pattern: 0
    };

    var bumpers = [];
    function buildBumpers() {
      bumpers = [];
      var defs = (tableModule && tableModule.BUMPERS) || [
        [-4.8, -20.8, 1.32, [0.38, 0.92, 1.0], 500],
        [ 3.0, -20.8, 1.32, [1.0, 0.84, 0.38], 500],
        [-0.9, -18.2, 1.42, [0.55, 0.95, 0.88], 750],
        [-6.4, -10.8, 1.15, [1.0, 0.78, 0.42], 450],
        [ 4.6, -10.8, 1.15, [0.50, 0.88, 1.0], 450]
      ];
      for (var i = 0; i < defs.length; i++) {
        var b = defs[i];
        bumpers.push({ id: i, x: b[0], z: b[1], r: b[2], col: b[3], flash: 0, pts: b[4] });
      }
    }

    var state = {
      time: 0,
      world: worldPreset,
      score: 0,
      highScore: 0,
      ballsLeft: 3,
      combo: 0,
      maxCombo: 0,
      multiplier: 1,
      comboTimer: 0,
      feverTimer: 0,
      ballSaveTimer: 0,
      plungerCharge: 0,
      nudgeCooldown: 0,
      gravTilt: 0,
      moonCharge: 0,
      slowMo: 0,
      hitStop: 0,
      shockwave: 0,
      camShake: 0,
      zoomPulse: 0,
      idleSec: 0,
      gameOver: false,
      ballSkin: 0,
      ballSpeedMode: 0, // 0:通常 / 1:ハイスピード（早送りではなく玉の物理速度UP）
      chronoEnergy: 100,
      chronoAim: { active: false, x: 0, z: 0, angle: -Math.PI * 0.5, sweepDir: 1, ballId: 0 },
      synergyBuilds: { prism_split: false, gravity_well: false, meteor_core: false },
      prismHits: 0,
      sideKickbacks: { left: { lit: true, flash: 0 }, right: { lit: true, flash: 0 } },
      balls: [],
      bumpers: bumpers,
      slingshots: slingshots,
      savePost: savePost,
      flippers: flippers,
      table: null
    };

    var ballUid = 1;

    function addScore(pts) {
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      var meteorMul = (state.synergyBuilds && state.synergyBuilds.meteor_core) ? 1.5 : 1.0;
      var mult = (state.feverTimer > 0 ? 2 : 1) * (state.multiplier || 1) * Math.min(8, 1 + Math.floor(state.combo / 3)) * meteorMul;
      var gained = Math.round(pts * mult);
      state.score += gained;
      if (state.score > state.highScore) state.highScore = state.score;
      return gained;
    }

    function spawnBallInLane() {
      state.balls.push({
        id: ballUid++,
        x: 10.62, z: 16.5,
        vx: 0, vz: 0,
        inLane: true,
        holdByTable: false,
        rampT: 0, elev: 0, railCd: 0, perfectCd: 0,
        stuckSec: 0, holdSec: 0, lastX: 10.62, lastZ: 16.5,
        hue: 0.56
      });
    }

    function collideSegment(ball, ax, az, bx, bz, restitution, extraKick) {
      var abx = bx - ax, abz = bz - az;
      var len2 = abx * abx + abz * abz;
      if (len2 < 1e-6) return false;
      var t = clamp(((ball.x - ax) * abx + (ball.z - az) * abz) / len2, 0, 1);
      var cx = ax + abx * t, cz = az + abz * t;
      var dx = ball.x - cx, dz = ball.z - cz;
      var dist = Math.hypot(dx, dz);
      if (dist < BALL_R && dist > 1e-5) {
        var nx = dx / dist, nz = dz / dist;
        ball.x = cx + nx * BALL_R;
        ball.z = cz + nz * BALL_R;
        var vn = ball.vx * nx + ball.vz * nz;
        if (vn < 0) {
          var imp = -(1 + restitution) * vn + (extraKick || 0);
          ball.vx += nx * imp;
          ball.vz += nz * imp;
          return true;
        }
      }
      return false;
    }

    function collideFlipper(ball, f, events) {
      var cosA = Math.cos(f.ang), sinA = Math.sin(f.ang);
      var ex = f.px + cosA * f.len;
      var ez = f.pz + sinA * f.len;
      var abx = ex - f.px, abz = ez - f.pz;
      var len2 = abx * abx + abz * abz;
      var t = clamp(((ball.x - f.px) * abx + (ball.z - f.pz) * abz) / len2, 0, 1);
      var cx = f.px + abx * t, cz = f.pz + abz * t;
      var dx = ball.x - cx, dz = ball.z - cz;
      var dist = Math.hypot(dx, dz);
      var minD = BALL_R + f.r;
      if (dist < minD && dist > 1e-5) {
        var nx = dx / dist, nz = dz / dist;
        ball.x = cx + nx * minD;
        ball.z = cz + nz * minD;
        var rArm = t * f.len;
        var surfVx = -sinA * f.angVel * rArm;
        var surfVz =  cosA * f.angVel * rArm;
        var relVx = ball.vx - surfVx;
        var relVz = ball.vz - surfVz;
        var vn = relVx * nx + relVz * nz;
        if (vn < 0) {
          var prevVz = ball.vz;
          var isCounter = state.moonCharge >= 0.72 && Math.abs(f.angVel) > 4.0;
          var isCradle = f.pressed && Math.abs(f.angVel) < 1.2;
          // ★v10.0 実機プロ技「ライブキャッチ」（上がり切った直後に強打球を柔らかく受け止める）
          var isLiveCatch = f.pressed && Math.abs(f.ang - f.up) < 0.09 && Math.abs(f.angVel) < 2.4 && Math.abs(vn) > 8.0 && (ball.liveCatchCd || 0) <= 0;
          var rest = Math.abs(f.angVel) > 2.0 ? (isCounter ? 0.95 : 0.68) : (isLiveCatch ? 0.06 : (isCradle ? 0.16 : 0.34));
          ball.vx -= (1 + rest) * vn * nx;
          ball.vz -= (1 + rest) * vn * nz;
          if (isLiveCatch) {
            ball.liveCatchCd = 1.6;
            ball.vx *= 0.38; ball.vz *= 0.38;
            state.zoomPulse = Math.max(state.zoomPulse, 0.28);
            if (events) events.push({ type: 'live_catch', x: cx, z: cz, pts: addScore(450) });
          } else if (isCradle) {
            ball.vx *= 0.84; ball.vz *= 0.84;
          }
          if (Math.abs(f.angVel) > 4.0) {
            var isPerfect = !isCounter && t > 0.60 && Math.abs(f.angVel) > 10.0 && (ball.perfectCd || 0) <= 0;
            var isCloseSave = f.pz > 10.0 && ball.z > 13.8 && prevVz > 4.5 && t > 0.52 && (ball.closeSaveCd || 0) <= 0;
            var spdKick = state.ballSpeedMode === 1 ? 1.24 : 1.0;
            var boost = (isCounter ? 0.82 : (isPerfect ? 0.68 : 0.50)) * spdKick;
            ball.vx += surfVx * boost;
            ball.vz += surfVz * boost;
            var vt = relVx * (-nz) + relVz * nx;
            ball.spin = clamp((ball.spin || 0) * 0.35 + vt * 0.14 + f.angVel * (t - 0.5) * 0.65, -18.0, 18.0);
            if (isCloseSave && ball.vz < -8.0) {
              ball.closeSaveCd = 1.4;
              state.hitStop = Math.max(state.hitStop, 0.020);
              state.shockwave = Math.max(state.shockwave, 0.52);
              state.camShake = Math.max(state.camShake, 0.34);
              state.zoomPulse = Math.max(state.zoomPulse, 0.42);
              if (events) events.push({ type: 'close_save', x: cx, z: cz, pts: addScore(5000) });
            } else if (isPerfect) {
              ball.perfectCd = 0.38;
              ball.vx *= 1.16; ball.vz *= 1.16;
              state.hitStop = Math.max(state.hitStop, 0.022);
              state.shockwave = Math.max(state.shockwave, 0.48);
              state.camShake = Math.max(state.camShake, 0.30);
              state.zoomPulse = Math.max(state.zoomPulse, 0.40);
              if (events) events.push({ type: 'perfect_flip', x: cx, z: cz, pts: addScore(650) });
            } else if (events) {
              events.push({ type: 'flipper_hit', x: cx, z: cz });
            }
          }
        }
        return true;
      }
      return false;
    }

    function launchPlunger(power, events) {
      var launched = false;
      var spd = (46.0 + clamp(power, 0.25, 1.0) * 16.0) * (state.ballSpeedMode === 1 ? 1.18 : 1.0);
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (b.inLane && b.z > 12.0) {
          b.vz = -spd; b.vx = -0.5; launched = true;
        }
      }
      if (launched) {
        if (tableInst && tableInst.onLaunch) tableInst.onLaunch();
        if (events) events.push({ type: 'launch', power: power, x: 10.62, z: 16.5 });
      }
      return launched;
    }

    var tiltHeat = 0;
    function nudge(dirX, events) {
      if (state.nudgeCooldown > 0) return false;
      tiltHeat += 1.0;
      if (tiltHeat >= 3.2) {
        state.nudgeCooldown = 2.4;
        tiltHeat = 2.0;
        state.camShake = Math.max(state.camShake, 0.65);
        if (events) events.push({ type: 'tilt_warn', locked: true });
        return false;
      }
      state.nudgeCooldown = 0.52;
      state.camShake = Math.max(state.camShake, 0.42);
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (!b.inLane && !b.holdByTable) { b.vx += (dirX || 0) * 8.5; b.vz -= 6.2; }
      }
      if (events) events.push({ type: tiltHeat >= 2.1 ? 'tilt_warn' : 'nudge', dir: dirX || 0, locked: false });
      return true;
    }

    function spawnExtraBall(x, z, vx, vz) {
      if (state.balls.length >= 5) return null;
      var nb = {
        id: ballUid++,
        x: x, z: z, vx: vx || 0, vz: vz || 14.0,
        inLane: false, holdByTable: false,
        rampT: 0, elev: 0, railCd: 0.4,
        stuckSec: 0, lastX: x, lastZ: z, hue: 0.14
      };
      state.balls.push(nb);
      return nb;
    }

    var coreApi = {
      BALL_R: BALL_R,
      PLAY_CX: PLAY_CX,
      WALL_L: WALL_L,
      WALL_R: WALL_R,
      LANE_X: LANE_X,
      state: state,
      savePost: savePost,
      clamp: clamp,
      rand: rand,
      addScore: addScore,
      collideSegment: collideSegment,
      spawnBallInLane: spawnBallInLane,
      spawnExtraBall: spawnExtraBall
    };

    var tableInst = tableModule && tableModule.createTable ? tableModule.createTable(coreApi) : null;
    state.table = tableInst ? tableInst.state : null;

    function resetGame() {
      state.score = 0;
      state.ballsLeft = 3;
      state.combo = 0;
      state.maxCombo = 0;
      state.multiplier = 1;
      state.comboTimer = 0;
      state.feverTimer = 0;
      state.ballSaveTimer = 0;
      state.plungerCharge = 0;
      state.nudgeCooldown = 0;
      state.gravTilt = 0;
      state.moonCharge = 0;
      state.slowMo = 0;
      state.hitStop = 0;
      state.shockwave = 0;
      state.camShake = 0;
      state.zoomPulse = 0;
      state.idleSec = 0;
      state.gameOver = false;
      state.lastBallShield = true;
      state.hasFlipped = false;
      state.element = 0;
      state.elementTimer = 0;
      state.artsCharge = 0;
      state.artsSlowTimer = 0;
      state.magnetArtTimer = 0;
      state.gears = {};
      state.balls = [];
      buildBumpers();
      state.bumpers = bumpers;
      for (var s = 0; s < slingshots.length; s++) slingshots[s].flash = 0;
      savePost.maxShield = 3;
      savePost.shield = savePost.maxShield; savePost.regenCd = 0; savePost.flash = 0; savePost.active = true;
      state.sideKickbacks.left.lit = true; state.sideKickbacks.left.flash = 0;
      state.sideKickbacks.right.lit = true; state.sideKickbacks.right.flash = 0;
      state.chronoEnergy = 100;
      state.chronoAim.active = false; state.chronoAim.angle = -Math.PI * 0.5; state.chronoAim.sweepDir = 1; state.chronoAim.ballId = 0;
      state.synergyBuilds = { prism_split: false, gravity_well: false, meteor_core: false };
      state.prismHits = 0;
      if (tableInst && tableInst.reset) tableInst.reset();
      spawnBallInLane();
    }

    function step(dt, input) {
      var rawDt = clamp(dt || 0.016, 0.001, 0.05);
      input = input || {};
      var events = [];

      if (state.hitStop > 0) {
        state.hitStop = Math.max(0, state.hitStop - rawDt);
        return events;
      }
      if (state.artsSlowTimer > 0) {
        state.artsSlowTimer = Math.max(0, state.artsSlowTimer - rawDt);
        state.slowMo = Math.max(state.slowMo, 0.78);
      }
      if (state.slowMo > 0) state.slowMo = Math.max(0, state.slowMo - rawDt * 2.6);
      if (state.magnetArtTimer > 0) state.magnetArtTimer = Math.max(0, state.magnetArtTimer - rawDt);
      if (state.elementTimer > 0) {
        state.elementTimer = Math.max(0, state.elementTimer - rawDt);
        if (state.elementTimer <= 0) state.element = 0;
      }

      // ★[C15/F-19] 時止め狙撃（CHRONO AIM）：両フリッパー同時長押しor専用ボタンで時間16%スロー＋予測レーザー→離して貫通メテオ弾！
      var wantChrono = !!(input.chronoHold || (input.left && input.right));
      var aimBall = null;
      for (var abi = 0; abi < state.balls.length; abi++) {
        var ab = state.balls[abi];
        if (!ab.inLane && !ab.holdByTable && ab.z > -4.0 && ab.z < 17.0) { aimBall = ab; break; }
      }
      if (!state.gameOver && wantChrono && aimBall && (state.chronoAim.active ? state.chronoEnergy > 1 : state.chronoEnergy >= 18)) {
        state.chronoAim.active = true;
        state.chronoAim.ballId = aimBall.id;
        state.chronoAim.x = aimBall.x;
        state.chronoAim.z = aimBall.z;
        state.chronoAim.angle += state.chronoAim.sweepDir * rawDt * 2.15;
        if (state.chronoAim.angle > -0.78) { state.chronoAim.angle = -0.78; state.chronoAim.sweepDir = -1; }
        if (state.chronoAim.angle < -2.36) { state.chronoAim.angle = -2.36; state.chronoAim.sweepDir = 1; }
        state.chronoEnergy = Math.max(0, state.chronoEnergy - rawDt * 42.0);
        state.slowMo = Math.max(state.slowMo, 0.74);
      } else if (state.chronoAim.active) {
        state.chronoAim.active = false;
        var fireBall = aimBall || state.balls.find(function (b) { return b.id === state.chronoAim.ballId; });
        if (fireBall && !fireBall.inLane && !fireBall.holdByTable) {
          var snipeSpd = 56.0 * (state.ballSpeedMode === 1 ? 1.18 : 1.0);
          fireBall.vx = Math.cos(state.chronoAim.angle) * snipeSpd;
          fireBall.vz = Math.sin(state.chronoAim.angle) * snipeSpd;
          fireBall.meteorTimer = 2.6;
          state.hitStop = Math.max(state.hitStop, 0.026);
          state.shockwave = Math.max(state.shockwave, 0.78);
          state.camShake = Math.max(state.camShake, 0.42);
          state.zoomPulse = Math.max(state.zoomPulse, 0.48);
          events.push({ type: 'chrono_snipe', x: fireBall.x, z: fireBall.z, angle: state.chronoAim.angle, pts: addScore(3500) });
        }
      } else {
        state.chronoEnergy = Math.min(100, state.chronoEnergy + rawDt * 8.5);
      }

      var timeScale = state.chronoAim.active ? 0.16 : (state.slowMo > 0.05 ? (1.0 - state.slowMo * 0.56) : 1.0);
      var simDt = rawDt * timeScale;
      state.time += rawDt;

      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.multiplier = Math.min(8, Math.max(state.multiplier, 1 + Math.floor(state.combo / 2)));
      if (state.comboTimer > 0) {
        state.comboTimer -= rawDt;
        if (state.comboTimer <= 0) { state.combo = 0; state.multiplier = 1; }
      }
      if (state.feverTimer > 0) state.feverTimer = Math.max(0, state.feverTimer - rawDt);
      if (state.ballSaveTimer > 0) state.ballSaveTimer = Math.max(0, state.ballSaveTimer - rawDt);
      if (state.nudgeCooldown > 0) state.nudgeCooldown = Math.max(0, state.nudgeCooldown - rawDt);
      if (tiltHeat > 0) tiltHeat = Math.max(0, tiltHeat - rawDt * 0.42);
      state.shockwave = Math.max(0, state.shockwave - rawDt * 1.6);
      state.camShake = Math.max(0, state.camShake - rawDt * 3.8);
      state.zoomPulse = Math.max(0, state.zoomPulse - rawDt * 2.4);

      for (var bi = 0; bi < bumpers.length; bi++) bumpers[bi].flash = Math.max(0, bumpers[bi].flash - rawDt * 4.5);
      for (var si = 0; si < slingshots.length; si++) slingshots[si].flash = Math.max(0, slingshots[si].flash - rawDt * 5.0);
      savePost.flash = Math.max(0, savePost.flash - rawDt * 4.0);

      if (state.gameOver) return events;

      state.gravTilt = clamp(input.gravTilt || 0, -1, 1);
      if (input.left || input.right) state.hasFlipped = true;
      var hasActiveInput = !!(input.left || input.right || input.plungerHold || input.launchPulse || input.nudgeX || Math.abs(state.gravTilt) > 0.08);
      if (hasActiveInput) state.idleSec = 0;
      else state.idleSec += rawDt;
      if (typeof input.moonCharge === 'number') state.moonCharge = Math.max(state.moonCharge * 0.98, clamp(input.moonCharge, 0, 1));

      if (savePost.shield <= 0 && savePost.regenCd > 0) {
        savePost.regenCd = Math.max(0, savePost.regenCd - rawDt);
        if (savePost.regenCd <= 0) { savePost.shield = savePost.maxShield; savePost.flash = 1.0; }
      }
      savePost.active = (savePost.shield > 0 || state.feverTimer > 0 || state.ballSaveTimer > 0 || (state.ballsLeft === 1 && state.lastBallShield)) && state.idleSec < 4.5;

      // 台固有物理ステップ（1号台 onStep / 2〜4号台 step の両規約を共通吸収）
      if (tableInst) {
        if (tableInst.onStep) tableInst.onStep(rawDt, simDt, events);
        else if (tableInst.step) tableInst.step(simDt, events);
      }

      // フリッパー入力（チャンスタイム中も常に操作可能・3Dキャノン装填中はタップで即発射！）
      var prevL = flippers.left.pressed, prevR = flippers.right.pressed;
      flippers.left.pressed = !!input.left;
      flippers.right.pressed = !!input.right;
      flippers.upper.pressed = !!input.right;
      var fireIfCannon = function () {
        if (tableInst && tableInst.state && tableInst.state.cannon && tableInst.state.cannon.active && tableInst.fireCannon) {
          tableInst.fireCannon(events);
        }
      };
      if (flippers.left.pressed && !prevL) {
        if (tableInst && tableInst.onFlipperPress) tableInst.onFlipperPress('left');
        else if (tableInst && tableInst.onFlipper) tableInst.onFlipper('left', events);
        fireIfCannon();
        events.push({ type: 'flipper_up', side: 'left', charged: state.moonCharge >= 0.72 });
      }
      if (flippers.right.pressed && !prevR) {
        if (tableInst && tableInst.onFlipperPress) tableInst.onFlipperPress('right');
        else if (tableInst && tableInst.onFlipper) tableInst.onFlipper('right', events);
        fireIfCannon();
        events.push({ type: 'flipper_up', side: 'right', charged: state.moonCharge >= 0.72 });
      }

      if (input.plungerHold) {
        state.plungerCharge = clamp(state.plungerCharge + rawDt * 1.45, 0, 1);
      } else if (state.plungerCharge > 0.05) {
        launchPlunger(state.plungerCharge, events);
        state.plungerCharge = 0;
      }
      if (input.launchPulse) launchPlunger(0.92, events);
      if (input.nudgeX) nudge(input.nudgeX, events);

      state.sideKickbacks.left.flash = Math.max(0, state.sideKickbacks.left.flash - rawDt * 3.2);
      state.sideKickbacks.right.flash = Math.max(0, state.sideKickbacks.right.flash - rawDt * 3.2);
      var isHighSpeed = state.ballSpeedMode === 1;
      var nSub = isHighSpeed ? 12 : SUBSTEPS;
      var subDt = simDt / nSub;
      var flipSpeed = isHighSpeed ? 30.0 : 25.0;
      var maxSpd = isHighSpeed ? 82.0 : MAX_SPEED;
      var kickSpeedMul = isHighSpeed ? 1.24 : 1.0;
      var fList = [flippers.left, flippers.right, flippers.upper];
      var tableHoldingPlayfield = !!(tableInst && tableInst.isHoldingPlayfield && tableInst.isHoldingPlayfield());

      for (var stepIdx = 0; stepIdx < nSub; stepIdx++) {
        for (var fi = 0; fi < fList.length; fi++) {
          var fl = fList[fi];
          var targetA = fl.pressed ? fl.active : fl.rest;
          var stepA = clamp(targetA - fl.ang, -flipSpeed * subDt, flipSpeed * subDt);
          fl.angVel = stepA / Math.max(1e-4, subDt);
          fl.ang += stepA;
        }

        for (var i = 0; i < state.balls.length; i++) {
          var b = state.balls[i];
          if (b.holdByTable || tableHoldingPlayfield) continue;
          if (b.railCd > 0) b.railCd = Math.max(0, b.railCd - subDt);

          // 台固有サブステップ（二層クロスランプ飛行・磁石吸着・月の扉衝突・スピナー・鍵穴 等）
          if (tableInst && tableInst.onBallSubstep) {
            var evLenBefore = events.length;
            var handled = tableInst.onBallSubstep(b, subDt, events);
            for (var ek = evLenBefore; ek < events.length; ek++) {
              if (events[ek].type === 'kickback_save') {
                state.sideKickbacks.left.lit = false;
                state.sideKickbacks.left.flash = 1.0;
              }
            }
            if (handled) continue;
          }

          // 重力＋顔微細傾き（ハイスピード時は玉の物理落下・反発速度を高速化、早送りではない）
          b.vx += state.gravTilt * 11.0 * subDt;
          var gravMul = (state.element === 3 ? 0.85 : 1.0) * (state.gears && state.gears.chrono_sniper ? 0.88 : 1.0) * (isHighSpeed ? 1.35 : 1.0);
          b.vz += GRAV_Z * gravMul * subDt;
          if (state.magnetArtTimer > 0 && !b.inLane && b.z > 9.5 && b.vz > 0) {
            b.vz -= 62.0 * subDt;
            b.vx += (PLAY_CX - b.x) * 3.2 * subDt;
          }
          // ★[C15/F-19] 壊れ性能ビルド「重力ブラックホール」：盤面中央の渦が玉を加速旋回させ、通過で+1,500！
          if (state.synergyBuilds && state.synergyBuilds.gravity_well && !b.inLane) {
            var gdx = PLAY_CX - b.x, gdz = -3.5 - b.z;
            var gd = Math.hypot(gdx, gdz);
            if (gd > 0.6 && gd < 6.8) {
              var gPull = (1.0 - gd / 6.8) * 38.0 * subDt;
              b.vx += (gdx / gd) * gPull - (gdz / gd) * gPull * 1.15;
              b.vz += (gdz / gd) * gPull + (gdx / gd) * gPull * 1.15;
              if (gd < 2.2 && (b.gravCd || 0) <= 0) {
                b.gravCd = 1.4;
                events.push({ type: 'gravity_boost', x: PLAY_CX, z: -3.5, pts: addScore(1500) });
              }
            }
          }
          if (b.meteorTimer > 0) b.meteorTimer = Math.max(0, b.meteorTimer - subDt);
          if (b.gravCd > 0) b.gravCd = Math.max(0, b.gravCd - subDt);
          if (b.spin && !b.inLane) {
            var magK = b.spin * 0.0020 * subDt;
            b.vx += -b.vz * magK;
            b.vz +=  b.vx * magK;
            b.spin *= Math.max(0, 1.0 - 1.35 * subDt);
          }
          var spd = Math.hypot(b.vx, b.vz);
          if (spd > maxSpd) { var sc = maxSpd / spd; b.vx *= sc; b.vz *= sc; }
          b.x += b.vx * subDt;
          b.z += b.vz * subDt;

          // プランジャーレーン＆外壁＆上部アーチ衝突
          if (b.inLane) {
            if (b.x < LANE_X + BALL_R) { b.x = LANE_X + BALL_R; b.vx = Math.abs(b.vx) * 0.4; }
            if (b.x > WALL_R - BALL_R) { b.x = WALL_R - BALL_R; b.vx = -Math.abs(b.vx) * 0.4; }
            if (b.z > 17.6) { b.z = 17.6; b.vz = Math.min(0, b.vz); }
            if (b.z < -20.5) b.inLane = false;
          } else {
            if (b.x < WALL_L + BALL_R) { b.x = WALL_L + BALL_R; b.vx = Math.abs(b.vx) * 0.72; }
            if (b.z > -19.5 && b.x > LANE_X - BALL_R) { b.x = LANE_X - BALL_R; b.vx = -Math.abs(b.vx) * 0.72; }
            if (b.x > WALL_R - BALL_R) { b.x = WALL_R - BALL_R; b.vx = -Math.abs(b.vx) * 0.72; }

            // ★[C09/F-13] 全台共通・左右サイドアウトレーン1回限定キックバック救済（実機ピンボール標準仕様：z 11.6〜15.2）
            if (state.idleSec < 4.5 && b.z > 11.6 && b.z < 15.2 && b.vz > 0) {
              if (state.sideKickbacks.left.lit && b.x < -9.55) {
                b.vz = -52.0 * kickSpeedMul; b.vx = 4.2;
                state.sideKickbacks.left.lit = false; state.sideKickbacks.left.flash = 1.0;
                state.camShake = Math.max(state.camShake, 0.34);
                events.push({ type: 'side_kickback', side: 'left', x: b.x, z: b.z, pts: addScore(800) });
              } else if (state.sideKickbacks.right.lit && b.x > 7.75 && b.x < LANE_X) {
                b.vz = -52.0 * kickSpeedMul; b.vx = -4.2;
                state.sideKickbacks.right.lit = false; state.sideKickbacks.right.flash = 1.0;
                state.camShake = Math.max(state.camShake, 0.34);
                events.push({ type: 'side_kickback', side: 'right', x: b.x, z: b.z, pts: addScore(800) });
              }
            }
          }
          // 上部アーチ
          if (b.z < -20.5) {
            var acx = 0.0, acz = -20.5, aR = 11.5 - BALL_R;
            var adx = b.x - acx, adz = b.z - acz;
            var ad = Math.hypot(adx, adz);
            if (ad > aR && ad > 1e-4) {
              var anx = adx / ad, anz = adz / ad;
              b.x = acx + anx * aR; b.z = acz + anz * aR;
              var avn = b.vx * anx + b.vz * anz;
              if (avn > 0) { b.vx -= 1.68 * avn * anx; b.vz -= 1.68 * avn * anz; }
            }
          }

          // バンパー衝突（微細な接線散らし＋★v12.0 雷鳴チェーン稲妻連鎖＆ムーンアーツ充電＋★[C15] 分身プリズム）
          for (var j = 0; j < bumpers.length; j++) {
            var bp = bumpers[j];
            var dx = b.x - bp.x, dz = b.z - bp.z;
            var dist = Math.hypot(dx, dz), minD = BALL_R + bp.r;
            if (dist < minD && dist > 1e-5) {
              var nx = dx / dist, nz = dz / dist;
              b.x = bp.x + nx * minD; b.z = bp.z + nz * minD;
              var kick = Math.max(24.5 * kickSpeedMul, Math.hypot(b.vx, b.vz) * (isHighSpeed ? 1.16 : 1.10));
              var jit = (rand() - 0.5) * 0.28;
              var jx = nx - nz * jit, jz = nz + nx * jit;
              var jl = Math.hypot(jx, jz) || 1;
              b.vx = (jx / jl) * kick; b.vz = (jz / jl) * kick;
              bp.flash = 1.0;
              state.combo++; state.comboTimer = 3.0;
              state.artsCharge = Math.min(100, (state.artsCharge || 0) + 12);
              state.chronoEnergy = Math.min(100, (state.chronoEnergy || 0) + 10);
              state.camShake = Math.max(state.camShake, state.combo >= 3 ? 0.28 : 0.22);
              if (state.combo >= 3) state.hitStop = Math.max(state.hitStop, 0.012);
              var chainOn = state.element === 2 || !!(state.gears && state.gears.lightning_chain);
              if (chainOn) {
                for (var cj = 0; cj < bumpers.length; cj++) bumpers[cj].flash = Math.max(bumpers[cj].flash, 0.85);
                addScore(15000);
              }
              if (state.synergyBuilds && state.synergyBuilds.prism_split) {
                state.prismHits = (state.prismHits || 0) + 1;
                if (state.prismHits >= 4 && state.balls.length < 4) {
                  state.prismHits = 0;
                  spawnExtraBall(b.x, b.z, -b.vx * 0.9, Math.min(-12.0, b.vz));
                  events.push({ type: 'prism_split', x: bp.x, z: bp.z });
                }
              }
              if (state.combo >= 5 && state.element === 0) {
                state.element = ((state.combo % 3) + 1);
                state.elementTimer = 15.0;
                events.push({ type: 'element_awaken', element: state.element, x: bp.x, z: bp.z });
              }
              events.push({ type: 'bumper', id: bp.id, combo: state.combo, chain: chainOn, pts: addScore(bp.pts), x: bp.x, z: bp.z });
              if (tableInst && tableInst.onBumperHit) tableInst.onBumperHit(b, bp, events);
            }
          }

          // フリッパー間「安心センターバンパー」（3段シールド）
          if (savePost.active) {
            var dxP = b.x - savePost.x, dzP = b.z - savePost.z;
            var distP = Math.hypot(dxP, dzP), minP = BALL_R + savePost.r;
            if (distP < minP && distP > 1e-5) {
              var nxP = dxP / distP, nzP = dzP / distP;
              b.x = savePost.x + nxP * minP; b.z = savePost.z + nzP * minP;
              b.vx = nxP * 15.0 * kickSpeedMul + (rand() - 0.5) * 4.0;
              b.vz = -Math.max(27.5 * kickSpeedMul, Math.abs(b.vz) * 1.18);
              savePost.flash = 1.0;
              if (state.feverTimer <= 0 && state.ballSaveTimer <= 0 && savePost.shield > 0) {
                savePost.shield--;
                if (savePost.shield <= 0) savePost.regenCd = (state.gears && state.gears.magnet_guard) ? 2.2 : 4.5;
              }
              state.camShake = Math.max(state.camShake, 0.24);
              events.push({ type: 'post_save', shield: savePost.shield, pts: addScore(500), x: savePost.x, z: savePost.z });
            }
          }

          // スリングショット＆インレーンガイド＆3連フリッパー
          for (var sl = 0; sl < slingshots.length; sl++) {
            var sg = slingshots[sl];
            if (collideSegment(b, sg.ax, sg.az, sg.bx, sg.bz, 0.82, 18.5 * kickSpeedMul)) {
              sg.flash = 1.0; state.combo++; state.comboTimer = 2.6; state.camShake = Math.max(state.camShake, 0.22);
              events.push({ type: 'slingshot', x: (sg.ax + sg.bx) * 0.5, z: (sg.az + sg.bz) * 0.5, pts: addScore(400) });
            }
          }
          for (var g = 0; g < guides.length; g++) collideSegment(b, guides[g].ax, guides[g].az, guides[g].bx, guides[g].bz, 0.45, 0);
          collideFlipper(b, flippers.left, events);
          collideFlipper(b, flippers.right, events);
          collideFlipper(b, flippers.upper, events);
        }
      }

      // ★v7.3 フレーム単位スタック監視＆孤立ホールド強制解放（挟まり・停止バグを根絶！）
      for (var wi = 0; wi < state.balls.length; wi++) {
        var wb = state.balls[wi];
        if (wb.perfectCd > 0) wb.perfectCd = Math.max(0, wb.perfectCd - rawDt);
        if (wb.closeSaveCd > 0) wb.closeSaveCd = Math.max(0, wb.closeSaveCd - rawDt);
        if (wb.holdByTable && !tableHoldingPlayfield) {
          wb.holdSec = (wb.holdSec || 0) + rawDt;
          if (wb.holdSec > 4.5) {
            wb.holdByTable = false; wb.holdSec = 0; wb.elev = 0;
            wb.vx = (rand() - 0.5) * 10.0; wb.vz = 15.0;
          }
          continue;
        } else {
          wb.holdSec = 0;
        }
        if (!wb.inLane && !wb.holdByTable && !tableHoldingPlayfield) {
          if (Math.hypot(wb.x - wb.lastX, wb.z - wb.lastZ) < 1.65) {
            wb.stuckSec += rawDt;
          } else {
            wb.stuckSec = 0; wb.lastX = wb.x; wb.lastZ = wb.z;
          }
          if (wb.stuckSec > 1.8) {
            wb.stuckSec = 0;
            wb.lastX = wb.x; wb.lastZ = wb.z;
            wb.vx = (rand() - 0.5) * 18.0;
            wb.vz = wb.z < -8.0 ? 20.0 : -18.0;
          }
        }
      }

      // ドレイン判定（★v10.0 ラストボール・マジック1回限定救済＆エンド・オブ・ボール・ボーナス集計）
      for (var d = state.balls.length - 1; d >= 0; d--) {
        if (state.balls[d].liveCatchCd > 0) state.balls[d].liveCatchCd = Math.max(0, state.balls[d].liveCatchCd - rawDt);
        if (state.balls[d].z > 20.6) {
          state.balls.splice(d, 1);
          if (state.balls.length === 0) {
            if (state.ballSaveTimer > 0 && state.idleSec < 4.0) {
              spawnBallInLane(); launchPlunger(0.95, events);
              events.push({ type: 'ball_saved', x: PLAY_CX, z: 13.0 });
            } else if (state.ballsLeft === 1 && state.lastBallShield && state.idleSec < 4.0) {
              state.lastBallShield = false;
              state.slowMo = Math.max(state.slowMo, 0.72);
              state.shockwave = Math.max(state.shockwave, 0.85);
              state.ballSaveTimer = Math.max(state.ballSaveTimer, 4.0);
              spawnBallInLane(); launchPlunger(0.92, events);
              events.push({ type: 'last_ball_save', x: PLAY_CX, z: 13.0 });
            } else {
              var tbB = state.table;
              var bonusMult = Math.max(1, state.multiplier || 1);
              var altarCnt = tbB ? (tbB.altarHits || 0) : 0;
              var bonusBase = Math.min(300, Math.round(((tbB && tbB.shards) || 0) * 0.08) + state.maxCombo * 6);
              var bonusTotal = bonusBase * bonusMult + altarCnt * 25;
              if (bonusTotal > 0 && tableInst && tableInst.addBonusShards) {
                tableInst.addBonusShards(bonusTotal);
                events.push({ type: 'ball_bonus', base: bonusBase, mult: bonusMult, altarBonus: altarCnt * 25, total: bonusTotal });
              }
              state.ballsLeft--; state.combo = 0; state.multiplier = 1;
              if (state.ballsLeft <= 0) {
                state.gameOver = true;
                events.push({ type: 'game_over', score: state.score });
              } else {
                state.sideKickbacks.left.lit = true;
                state.sideKickbacks.right.lit = true;
                spawnBallInLane();
                events.push({ type: 'ball_lost', ballsLeft: state.ballsLeft });
              }
            }
          }
        }
      }

      return events;
    }

    function getRenderState() {
      var ballsOut = [];
      var maxSpeed = 0;
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        var sp = Math.hypot(b.vx, b.vz);
        if (!b.holdByTable) {
          ballsOut.push({ x: b.x, z: b.z, vx: b.vx, vz: b.vz, elev: b.elev || 0, hue: b.hue, speed: sp });
          if (!b.inLane && sp > maxSpeed) maxSpeed = sp;
        }
      }
      // ★v8.0 ムーン・フォーカス（フリッパー止め打ち時のスナイパー予測照準）
      var aimGuide = null;
      var pair = [flippers.left, flippers.right];
      for (var pi = 0; pi < 2 && !aimGuide; pi++) {
        var fl = pair[pi];
        if (!fl.pressed) continue;
        var cosA = Math.cos(fl.ang), sinA = Math.sin(fl.ang);
        for (var bi = 0; bi < state.balls.length; bi++) {
          var bl = state.balls[bi];
          if (bl.inLane || bl.holdByTable) continue;
          var t = clamp(((bl.x - fl.px) * cosA + (bl.z - fl.pz) * sinA) / fl.len, 0, 1);
          var cx = fl.px + cosA * fl.len * t, cz = fl.pz + sinA * fl.len * t;
          if (Math.hypot(bl.x - cx, bl.z - cz) < BALL_R + fl.r + 0.65 && Math.hypot(bl.vx, bl.vz) < 9.5) {
            var aimAng = pi === 0 ? (-Math.PI * 0.5 + (t - 0.55) * 0.78) : (-Math.PI * 0.5 - (t - 0.55) * 0.78);
            aimGuide = { active: true, x: bl.x, z: bl.z, dx: Math.cos(aimAng), dz: Math.sin(aimAng) };
            break;
          }
        }
      }
      var tRender = (tableInst && tableInst.getRenderExtras) ? tableInst.getRenderExtras() : ((tableInst && tableInst.getRenderState) ? tableInst.getRenderState() : {});
      return {
        time: state.time,
        world: state.world,
        balls: ballsOut,
        bumpers: bumpers,
        targets: [],
        slingshots: slingshots,
        vortex: { x: PLAY_CX, z: -26.8, r: 1.5, flash: 0, spin: state.time * 2.0 },
        portalA: { x: 6.4, z: -19.2, r: 1.2, flash: 0 },
        spinner: tRender.spinner || { x: -8.6, z: -1.8, vel: 0, flash: 0 },
        savePost: savePost,
        sideKickbacks: state.sideKickbacks,
        ballSpeedMode: state.ballSpeedMode,
        flippers: flippers,
        table: state.table,
        chanceZoom: tRender.chanceZoom || 0,
        chanceFocusX: typeof tRender.chanceFocusX === 'number' ? tRender.chanceFocusX : PLAY_CX,
        chanceFocusZ: typeof tRender.chanceFocusZ === 'number' ? tRender.chanceFocusZ : -6.8,
        clockHour: tRender.clockHour || 0,
        giLevel: typeof tRender.giLevel === 'number' ? tRender.giLevel : 1.0,
        rolloverMask: tRender.rolloverMask || 0,
        skillActive: tRender.skillActive || 0,
        midnightActive: tRender.midnightActive || 0,
        wizardActive: tRender.wizardActive || 0,
        wizardTimer: tRender.wizardTimer || 0,
        ballSkin: state.element === 1 ? 3 : (state.element === 2 ? 2 : (state.element === 3 ? 4 : (state.ballSkin || 0))),
        element: state.element || 0,
        artsCharge: state.artsCharge || 0,
        gears: state.gears || {},
        comboAura: state.combo >= 5 ? 1 : 0,
        lastBallMagic: (state.ballsLeft === 1 && state.lastBallShield) ? 1 : 0,
        hasFlipped: !!state.hasFlipped,
        multiplier: state.multiplier || 1,
        captiveZ: typeof tRender.captiveZ === 'number' ? tRender.captiveZ : 0.6,
        captiveFlash: tRender.captiveFlash || 0,
        orreryAng: tRender.orreryAng || 0,
        jewelMask: tRender.jewelMask || 0,
        fever: state.feverTimer > 0 ? 1.0 : 0.0,
        feverGauge: tRender.doorGauge || 0,
        plungerCharge: state.plungerCharge,
        gravTilt: state.gravTilt,
        slowMo: state.slowMo,
        shockwave: state.shockwave,
        camShake: state.camShake,
        zoomPulse: state.zoomPulse,
        combo: state.combo,
        maxBallSpeed: maxSpeed,
        aimGuide: aimGuide,
        extraGuides: extraGuides,
        chronoEnergy: state.chronoEnergy,
        chronoAim: state.chronoAim,
        synergyBuilds: state.synergyBuilds,
        ballInLane: state.balls.some(function (b) { return b.inLane; })
      };
    }

    function grantExtraBall(events) {
      if (state.ballsLeft >= 5) return false;
      state.ballsLeft = Math.min(5, state.ballsLeft + 1);
      state.camShake = Math.max(state.camShake, 0.55);
      state.zoomPulse = Math.max(state.zoomPulse, 0.45);
      state.shockwave = Math.max(state.shockwave, 0.9);
      if (events) events.push({ type: 'extra_ball', ballsLeft: state.ballsLeft, x: PLAY_CX, z: 4.0 });
      return true;
    }

    function setBallSkin(idx) {
      state.ballSkin = Math.max(0, Math.min(4, idx | 0));
      return state.ballSkin;
    }

    function setElement(el, dur, events) {
      state.element = Math.max(0, Math.min(3, el | 0));
      state.elementTimer = state.element > 0 ? (dur || 15.0) : 0;
      if (events && state.element > 0) events.push({ type: 'element_awaken', element: state.element, x: PLAY_CX, z: 0 });
      return state.element;
    }

    function addGearMod(gearId) {
      if (!gearId) return false;
      if (!state.gears) state.gears = {};
      state.gears[gearId] = true;
      if (gearId === 'magnet_guard') {
        savePost.maxShield = 5;
        savePost.shield = 5;
        savePost.active = true;
      }
      return true;
    }

    function addSynergyBuild(buildId) {
      if (!buildId) return false;
      if (!state.synergyBuilds) state.synergyBuilds = { prism_split: false, gravity_well: false, meteor_core: false };
      state.synergyBuilds[buildId] = true;
      state.shockwave = 0.85; state.camShake = 0.35;
      return true;
    }

    function applyTourCarryOver(carry) {
      if (!carry) return;
      if (typeof carry.score === 'number') state.score = carry.score;
      if (typeof carry.ballsLeft === 'number') state.ballsLeft = Math.max(2, Math.min(5, carry.ballsLeft));
      if (typeof carry.multiplier === 'number') state.multiplier = Math.max(1, Math.min(8, carry.multiplier));
      if (carry.synergyBuilds) state.synergyBuilds = Object.assign({}, state.synergyBuilds, carry.synergyBuilds);
    }

    function addArtsCharge(delta) {
      state.artsCharge = clamp((state.artsCharge || 0) + (delta || 0), 0, 100);
      return state.artsCharge;
    }

    // ★v12.0 任意発動・必殺スキル「ムーンアーツ」（0:分身スプリット / 1:クロノス・スロー / 2:月光マグネット）
    function triggerMoonArt(artIdx, events) {
      if ((state.artsCharge || 0) < 100) return false;
      var kind = Math.max(0, Math.min(2, artIdx | 0));
      state.artsCharge = 0;
      state.shockwave = 1.0; state.camShake = 0.65; state.zoomPulse = 0.55;
      if (kind === 0) {
        // 分身スプリット：現在の球をその場で2球に分裂＋5秒セーブ！
        var src = state.balls.find(function (b) { return !b.inLane && !b.holdByTable; }) || state.balls[0];
        if (src && state.balls.length < 5) {
          spawnExtraBall(src.x + 0.8, src.z - 0.5, -src.vx * 0.8 + 8.0, Math.min(-14.0, src.vz - 8.0));
        }
        state.ballSaveTimer = Math.max(state.ballSaveTimer, 5.0);
      } else if (kind === 1) {
        // クロノス・スロー：5秒間スローモーション精密狙撃！
        state.artsSlowTimer = 5.0;
        state.slowMo = 0.85;
      } else {
        // 月光マグネット：5秒間落下球を磁力で救済＋セーブポスト全回復！
        state.magnetArtTimer = 5.0;
        savePost.shield = savePost.maxShield;
        savePost.active = true;
      }
      if (events) events.push({ type: 'moon_art', kind: kind, x: PLAY_CX, z: 4.0 });
      return true;
    }

    function setBallSpeedMode(mode) {
      state.ballSpeedMode = mode ? 1 : 0;
      return state.ballSpeedMode;
    }

    resetGame();

    return {
      state: state,
      tableApi: tableInst,
      setSeed: setSeed,
      resetGame: resetGame,
      step: step,
      launchPlunger: launchPlunger,
      nudge: nudge,
      grantExtraBall: grantExtraBall,
      setBallSkin: setBallSkin,
      setBallSpeedMode: setBallSpeedMode,
      setElement: setElement,
      addGearMod: addGearMod,
      addSynergyBuild: addSynergyBuild,
      applyTourCarryOver: applyTourCarryOver,
      addArtsCharge: addArtsCharge,
      triggerMoonArt: triggerMoonArt,
      getRenderState: getRenderState
    };
  }

  return { createPinball: createPinball, BALL_R: BALL_R, PLAY_CX: PLAY_CX };
}));
