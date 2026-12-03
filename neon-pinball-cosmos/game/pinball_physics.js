(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballPhysics = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON PINBALL: COSMOS MEGA — 巨大3ゾーン宇宙ピンボール物理エンジン（8サブステップ）
  // ・全長52m級(z: -32..+20)の巨大盤面：上段ギャラクシー5連バンパー＋中段ネビュラ3連バンパー＝計8バンパー
  // ・第3フリッパー(中段右)、6ドロップターゲット、高速スピナー、左ハイパー加速レール、
  //   双子ブラックホール・ワープポータル、そして「顔の向き」で動くコズミック重力偏向＆中央セーブポスト搭載！

  var BALL_R = 0.64;
  var GRAV_Z = 27.5;
  var MAX_SPEED = 62.0;
  var SUBSTEPS = 8;
  var MAX_BALLS = 6;

  var WALL_L = -11.5;
  var WALL_R = 11.5;
  var LANE_X = 9.75;
  var PLAY_CX = -0.9;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createPinball() {
    var bumpers = [
      // 上段ギャラクシー・シタデル（5基）
      { id: 0, x: -4.8, z: -22.2, r: 1.55, col: [0.12, 0.95, 1.0], flash: 0, pts: 600 },
      { id: 1, x:  3.0, z: -22.2, r: 1.55, col: [1.0, 0.24, 0.78], flash: 0, pts: 600 },
      { id: 2, x: -0.9, z: -18.0, r: 1.70, col: [1.0, 0.85, 0.20], flash: 0, pts: 1000 },
      { id: 3, x: -6.8, z: -16.2, r: 1.32, col: [0.68, 0.30, 1.0], flash: 0, pts: 500 },
      { id: 4, x:  5.0, z: -16.2, r: 1.32, col: [0.18, 1.0, 0.62], flash: 0, pts: 500 },
      // 中段ネビュラ・トライアングル（3基）
      { id: 5, x: -4.4, z: -7.8,  r: 1.35, col: [0.22, 0.88, 1.0], flash: 0, pts: 450 },
      { id: 6, x:  2.6, z: -7.8,  r: 1.35, col: [1.0, 0.32, 0.68], flash: 0, pts: 450 },
      { id: 7, x: -0.9, z: -2.4,  r: 1.42, col: [1.0, 0.56, 0.16], flash: 0, pts: 550 }
    ];

    var targets = [
      { id: 0, x: -9.8, z: -13.0, r: 0.78, up: true, flash: 0 },
      { id: 1, x: -9.8, z: -10.2, r: 0.78, up: true, flash: 0 },
      { id: 2, x: -9.8, z: -7.4,  r: 0.78, up: true, flash: 0 },
      { id: 3, x:  8.0, z: -13.0, r: 0.78, up: true, flash: 0 },
      { id: 4, x:  8.0, z: -10.2, r: 0.78, up: true, flash: 0 },
      { id: 5, x:  8.0, z: -7.4,  r: 0.78, up: true, flash: 0 }
    ];

    var slingshots = [
      { ax: -9.2, az: 6.2, bx: -5.8, bz: 11.8, flash: 0 },
      { ax:  7.4, az: 6.2, bx:  4.0, bz: 11.8, flash: 0 }
    ];

    var guides = [
      { ax: WALL_L, az: 11.8, bx: -5.3, bz: 15.2 },
      { ax: LANE_X, az: 11.8, bx:  3.5, bz: 15.2 }
    ];

    // 双子ブラックホール・ワープポータル（A: 中段右 → B: 最上段シタデル中央）
    var vortex = { x: PLAY_CX, z: -26.8, r: 1.48, flash: 0, spin: 0 };
    var portalA = { x: 6.4, z: -19.2, r: 1.32, flash: 0 };
    var spinner = { x: -8.6, z: -1.8, r: 1.4, vel: 0, acc: 0, flash: 0 };
    var savePost = { x: PLAY_CX, z: 17.0, r: 0.98, active: false, flash: 0 };

    // 3連フリッパー（下段左右＋中段右の第3ミニフリッパー！）
    var flippers = {
      left:  { px: -5.3, pz: 15.2, len: 4.05, r: 0.40, rest: 0.46, active: -0.58, ang: 0.46, angVel: 0, pressed: false },
      right: { px:  3.5, pz: 15.2, len: 4.05, r: 0.40, rest: Math.PI - 0.46, active: Math.PI + 0.58, ang: Math.PI - 0.46, angVel: 0, pressed: false },
      upper: { px:  8.6, pz: -3.2, len: 3.20, r: 0.36, rest: Math.PI - 0.42, active: Math.PI + 0.62, ang: Math.PI - 0.42, angVel: 0, pressed: false }
    };

    var state = {
      time: 0,
      score: 0,
      highScore: 0,
      ballsLeft: 3,
      combo: 0,
      comboTimer: 0,
      feverGauge: 0,
      feverTimer: 0,
      vortexLocks: 0,
      ballSaveTimer: 0,
      plungerCharge: 0,
      nudgeCooldown: 0,
      gravTilt: 0,          // 顔の左右向きで盤面のコズミック重力が偏向 (-1..+1)
      railFlash: 0,         // 左ハイパー加速レール発光
      shockwave: 0,
      camShake: 0,
      gameOver: false,
      balls: [],
      bumpers: bumpers,
      targets: targets,
      slingshots: slingshots,
      vortex: vortex,
      portalA: portalA,
      spinner: spinner,
      savePost: savePost,
      flippers: flippers
    };

    var ballUid = 1;

    function spawnBallInLane() {
      state.balls.push({
        id: ballUid++,
        x: 10.62,
        z: 17.4,
        vx: 0,
        vz: 0,
        inLane: true,
        vortexHold: 0,
        railCd: 0,
        hue: (ballUid * 0.27) % 1.0
      });
      state.ballSaveTimer = 7.0;
    }

    function spawnMultiballs(count, events) {
      var spawned = 0;
      for (var i = 0; i < count && state.balls.length < MAX_BALLS; i++) {
        var ang = -Math.PI * 0.5 + (i - (count - 1) * 0.5) * 0.55;
        state.balls.push({
          id: ballUid++,
          x: vortex.x + Math.cos(ang) * 1.5,
          z: vortex.z + 2.0,
          vx: Math.cos(ang) * 20.0 + (Math.random() - 0.5) * 6.0,
          vz: 15.0 + Math.random() * 6.0,
          inLane: false,
          vortexHold: 0,
          railCd: 0,
          hue: (ballUid * 0.31) % 1.0
        });
        spawned++;
      }
      if (spawned > 0) {
        state.feverTimer = Math.max(state.feverTimer, 15.0);
        state.shockwave = 1.0;
        state.camShake = 0.9;
        vortex.flash = 1.0;
        if (events) events.push({ type: 'multiball', count: state.balls.length, x: vortex.x, z: vortex.z });
      }
    }

    function resetGame() {
      state.score = 0;
      state.ballsLeft = 3;
      state.combo = 0;
      state.comboTimer = 0;
      state.feverGauge = 0;
      state.feverTimer = 0;
      state.vortexLocks = 0;
      state.plungerCharge = 0;
      state.gravTilt = 0;
      state.railFlash = 0;
      state.shockwave = 0;
      state.camShake = 0;
      state.gameOver = false;
      state.balls = [];
      for (var i = 0; i < bumpers.length; i++) bumpers[i].flash = 0;
      for (var t = 0; t < targets.length; t++) { targets[t].up = true; targets[t].flash = 0; }
      for (var s = 0; s < slingshots.length; s++) slingshots[s].flash = 0;
      vortex.flash = 0; portalA.flash = 0; spinner.vel = 0; spinner.flash = 0; savePost.flash = 0;
      spawnBallInLane();
    }

    function addScore(pts) {
      var mult = (state.feverTimer > 0 ? 2 : 1) * Math.min(10, 1 + Math.floor(state.combo / 3));
      var gained = pts * mult;
      state.score += gained;
      if (state.score > state.highScore) state.highScore = state.score;
      return gained;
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
          var rest = Math.abs(f.angVel) > 2.0 ? 0.65 : 0.35;
          ball.vx -= (1 + rest) * vn * nx;
          ball.vz -= (1 + rest) * vn * nz;
          if (Math.abs(f.angVel) > 4.0) {
            ball.vx += surfVx * 0.48;
            ball.vz += surfVz * 0.48;
            if (events) events.push({ type: 'flipper_hit', x: cx, z: cz });
          }
        }
        return true;
      }
      return false;
    }

    function launchPlunger(power, events) {
      var launched = false;
      var spd = 46.0 + clamp(power, 0.25, 1.0) * 16.0;
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (b.inLane && b.z > 12.0) {
          b.vz = -spd;
          b.vx = -0.5;
          launched = true;
        }
      }
      if (launched && events) events.push({ type: 'launch', power: power, x: 10.62, z: 16.5 });
      return launched;
    }

    function nudge(dirX, events) {
      if (state.nudgeCooldown > 0) return false;
      state.nudgeCooldown = 0.65;
      state.camShake = Math.max(state.camShake, 0.5);
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (!b.inLane) {
          b.vx += (dirX || 0) * 8.5;
          b.vz -= 6.5;
        }
      }
      if (events) events.push({ type: 'nudge', dir: dirX || 0 });
      return true;
    }

    function step(dt, input) {
      dt = clamp(dt || 0.016, 0.001, 0.05);
      input = input || {};
      var events = [];
      state.time += dt;

      if (state.comboTimer > 0) {
        state.comboTimer -= dt;
        if (state.comboTimer <= 0) state.combo = 0;
      }
      if (state.feverTimer > 0) state.feverTimer = Math.max(0, state.feverTimer - dt);
      if (state.ballSaveTimer > 0) state.ballSaveTimer = Math.max(0, state.ballSaveTimer - dt);
      if (state.nudgeCooldown > 0) state.nudgeCooldown = Math.max(0, state.nudgeCooldown - dt);
      state.shockwave = Math.max(0, state.shockwave - dt * 1.6);
      state.camShake = Math.max(0, state.camShake - dt * 3.8);
      state.railFlash = Math.max(0, state.railFlash - dt * 2.5);

      for (var bi = 0; bi < bumpers.length; bi++) bumpers[bi].flash = Math.max(0, bumpers[bi].flash - dt * 4.5);
      for (var ti = 0; ti < targets.length; ti++) targets[ti].flash = Math.max(0, targets[ti].flash - dt * 4.0);
      for (var si = 0; si < slingshots.length; si++) slingshots[si].flash = Math.max(0, slingshots[si].flash - dt * 5.0);
      vortex.flash = Math.max(0, vortex.flash - dt * 2.5);
      portalA.flash = Math.max(0, portalA.flash - dt * 3.0);
      spinner.flash = Math.max(0, spinner.flash - dt * 3.5);
      savePost.flash = Math.max(0, savePost.flash - dt * 4.0);
      vortex.spin += dt * (state.feverTimer > 0 ? 5.8 : 2.4);

      // 高速スピナー連続得点ティック！
      if (spinner.vel > 1.0) {
        spinner.vel *= Math.exp(-1.8 * dt);
        spinner.acc += spinner.vel * dt;
        if (spinner.acc >= 1.0) {
          spinner.acc -= 1.0;
          spinner.flash = 0.85;
          state.feverGauge = Math.min(1, state.feverGauge + 0.025);
          var spPts = addScore(200);
          events.push({ type: 'spin_tick', x: spinner.x, z: spinner.z, pts: spPts });
        }
      }

      if (state.gameOver) return events;

      // 顔の向きギミック：コズミック重力偏向＆中央セーブポスト起動！
      state.gravTilt = clamp(input.gravTilt || 0, -1, 1);
      savePost.active = !!input.savePost || state.feverTimer > 0 || state.ballSaveTimer > 0;

      // 3連フリッパー入力（右入力で中段第3ミニフリッパーも連動！）
      var prevL = flippers.left.pressed;
      var prevR = flippers.right.pressed;
      flippers.left.pressed = !!input.left;
      flippers.right.pressed = !!input.right;
      flippers.upper.pressed = !!input.right;
      if (flippers.left.pressed && !prevL) events.push({ type: 'flipper_up', side: 'left' });
      if (flippers.right.pressed && !prevR) events.push({ type: 'flipper_up', side: 'right' });

      if (input.plungerHold) {
        state.plungerCharge = clamp(state.plungerCharge + dt * 1.45, 0, 1);
      } else if (state.plungerCharge > 0.05) {
        launchPlunger(state.plungerCharge, events);
        state.plungerCharge = 0;
      }
      if (input.launchPulse) launchPlunger(0.92, events);
      if (input.nudgeX) nudge(input.nudgeX, events);

      var subDt = dt / SUBSTEPS;
      var flipSpeed = 25.0;
      var fList = [flippers.left, flippers.right, flippers.upper];

      for (var stepIdx = 0; stepIdx < SUBSTEPS; stepIdx++) {
        for (var fi = 0; fi < fList.length; fi++) {
          var fl = fList[fi];
          var targetA = fl.pressed ? fl.active : fl.rest;
          var stepA = clamp(targetA - fl.ang, -flipSpeed * subDt, flipSpeed * subDt);
          fl.angVel = stepA / subDt;
          fl.ang += stepA;
        }

        for (var i = 0; i < state.balls.length; i++) {
          var b = state.balls[i];
          if (b.railCd > 0) b.railCd = Math.max(0, b.railCd - subDt);
          if (b.vortexHold > 0) {
            b.vortexHold -= subDt;
            b.x += (vortex.x - b.x) * Math.min(1, subDt * 18.0);
            b.z += (vortex.z - b.z) * Math.min(1, subDt * 18.0);
            if (b.vortexHold <= 0) {
              var outAng = (Math.random() - 0.5) * 1.1;
              b.vx = Math.sin(outAng) * 26.0;
              b.vz = Math.cos(outAng) * 26.0;
              var jPts = addScore(3500);
              state.shockwave = 0.9;
              state.camShake = 0.7;
              vortex.flash = 1.0;
              events.push({ type: 'jackpot', pts: jPts, x: vortex.x, z: vortex.z });
              state.vortexLocks++;
              if (state.vortexLocks % 2 === 0 || state.feverGauge >= 0.85) {
                state.feverGauge = 0;
                spawnMultiballs(2, events);
              }
            }
            continue;
          }

          // コズミック重力（顔の左右向きで横重力が偏向！）
          b.vx += (b.inLane ? 0 : state.gravTilt * 11.5) * subDt;
          b.vz += GRAV_Z * subDt;
          b.vx *= (1 - 0.035 * subDt);
          b.vz *= (1 - 0.035 * subDt);

          var sp = Math.hypot(b.vx, b.vz);
          if (sp > MAX_SPEED) {
            var sc = MAX_SPEED / sp;
            b.vx *= sc; b.vz *= sc;
          }

          b.x += b.vx * subDt;
          b.z += b.vz * subDt;

          // プランジャーレーン上端通過 → 上段ギャラクシー・シタデルへ突入！
          if (b.inLane && b.z < -20.8) {
            b.inLane = false;
            b.vx -= 12.0;
          }

          // 上部コズミックアーチ（z < -20.5）
          if (b.z < -20.5) {
            var ax = b.x / 11.5;
            var az = (b.z + 20.5) / 11.5;
            var rad = Math.hypot(ax, az);
            var maxRad = 1.0 - BALL_R / 11.5;
            if (rad > maxRad) {
              var nx = ax / rad, nz = az / rad;
              b.x = nx * maxRad * 11.5;
              b.z = -20.5 + nz * maxRad * 11.5;
              var vnA = b.vx * nx + b.vz * nz;
              if (vnA > 0) {
                b.vx -= 1.65 * vnA * nx;
                b.vz -= 1.65 * vnA * nz;
              }
            }
          } else {
            if (b.x < WALL_L + BALL_R) { b.x = WALL_L + BALL_R; b.vx = Math.abs(b.vx) * 0.74; }
            if (b.x > WALL_R - BALL_R) { b.x = WALL_R - BALL_R; b.vx = -Math.abs(b.vx) * 0.74; }
          }

          // プランジャーレーン仕切り壁（z: -20.5..18.5）
          if (b.z > -20.5 && b.z < 18.5) {
            if (b.inLane) {
              if (b.x < LANE_X + BALL_R) { b.x = LANE_X + BALL_R; b.vx = Math.abs(b.vx) * 0.6; }
              if (b.z > 17.5) { b.z = 17.5; b.vz = -Math.abs(b.vz) * 0.25; }
            } else {
              if (b.x > LANE_X - BALL_R) { b.x = LANE_X - BALL_R; b.vx = -Math.abs(b.vx) * 0.74; }
            }
          }

          if (b.inLane) continue;

          // 左ハイパー加速レール（左端を上向きに駆け上がると超音速で上段へ射出！）
          if (b.x < -9.3 && b.z > -18.0 && b.z < 1.0 && b.vz < -5.0 && b.railCd <= 0) {
            b.vz = -52.0;
            b.vx = 1.5;
            b.railCd = 0.8;
            state.railFlash = 1.0;
            state.combo++;
            state.comboTimer = 3.0;
            var rPts = addScore(1200);
            events.push({ type: 'hyper_rail', x: -10.2, z: b.z, pts: rPts });
          }

          // 高速コズミック・スピナー通過
          if (Math.hypot(b.x - spinner.x, b.z - spinner.z) < spinner.r && Math.abs(b.vz) > 4.0) {
            spinner.vel = Math.min(24.0, spinner.vel + Math.abs(b.vz) * 0.55);
            spinner.flash = 1.0;
          }

          // 8連ポップバンパー
          for (var k = 0; k < bumpers.length; k++) {
            var bmp = bumpers[k];
            var dxB = b.x - bmp.x, dzB = b.z - bmp.z;
            var distB = Math.hypot(dxB, dzB);
            var sumR = BALL_R + bmp.r;
            if (distB < sumR && distB > 1e-5) {
              var nxB = dxB / distB, nzB = dzB / distB;
              b.x = bmp.x + nxB * sumR;
              b.z = bmp.z + nzB * sumR;
              var kick = 25.0 + (state.feverTimer > 0 ? 4.5 : 0);
              b.vx = nxB * kick;
              b.vz = nzB * kick;
              bmp.flash = 1.0;
              state.combo++;
              state.comboTimer = 2.8;
              state.feverGauge = Math.min(1, state.feverGauge + 0.075);
              var ptsB = addScore(bmp.pts);
              state.shockwave = Math.max(state.shockwave, 0.35);
              state.camShake = Math.max(state.camShake, 0.25);
              events.push({ type: 'bumper', id: bmp.id, x: bmp.x, z: bmp.z, col: bmp.col, pts: ptsB, combo: state.combo });
              if (state.feverGauge >= 1.0) {
                state.feverGauge = 0;
                spawnMultiballs(2, events);
              }
            }
          }

          // 6ドロップターゲット（全消しでSUPER MULTIBALL！）
          var allDown = true;
          for (var t = 0; t < targets.length; t++) {
            var tg = targets[t];
            if (tg.up) {
              var dxT = b.x - tg.x, dzT = b.z - tg.z;
              var distT = Math.hypot(dxT, dzT);
              if (distT < BALL_R + tg.r && distT > 1e-5) {
                var nxT = dxT / distT, nzT = dzT / distT;
                b.x = tg.x + nxT * (BALL_R + tg.r);
                b.z = tg.z + nzT * (BALL_R + tg.r);
                b.vx = nxT * 19.0;
                b.vz = nzT * 19.0;
                tg.up = false;
                tg.flash = 1.0;
                state.combo++;
                state.comboTimer = 3.0;
                state.feverGauge = Math.min(1, state.feverGauge + 0.14);
                var ptsT = addScore(1000);
                state.camShake = Math.max(state.camShake, 0.32);
                var downCnt = 0;
                for (var dc = 0; dc < targets.length; dc++) if (!targets[dc].up) downCnt++;
                events.push({ type: 'target', id: tg.id, x: tg.x, z: tg.z, pts: ptsT, downCount: downCnt, total: targets.length });
              }
            }
            if (tg.up) allDown = false;
          }
          if (allDown) {
            for (var tr = 0; tr < targets.length; tr++) { targets[tr].up = true; targets[tr].flash = 1.0; }
            var clrPts = addScore(6000);
            events.push({ type: 'bank_clear', pts: clrPts, x: PLAY_CX, z: -10.0 });
            spawnMultiballs(3, events);
          }

          // 双子ワープポータルA（中段右 → 上段シタデルのヴォルテックスへ瞬間ワープ！）
          if (Math.hypot(b.x - portalA.x, b.z - portalA.z) < portalA.r) {
            portalA.flash = 1.0;
            vortex.flash = 1.0;
            b.x = vortex.x;
            b.z = vortex.z;
            b.vortexHold = 0.22;
            b.vx = 0; b.vz = 0;
            events.push({ type: 'warp_portal', x: portalA.x, z: portalA.z, tx: vortex.x, tz: vortex.z });
            continue;
          }

          // 最上段ブラックホール・ヴォルテックス
          if (Math.hypot(b.x - vortex.x, b.z - vortex.z) < vortex.r && b.vz < 12.0) {
            b.vortexHold = 0.24;
            b.vx = 0; b.vz = 0;
            vortex.flash = 1.0;
            events.push({ type: 'vortex_in', x: vortex.x, z: vortex.z, nextLock: (state.vortexLocks % 2) + 1 });
          }

          // 中央セーブポスト（顔を上に向ける／FEVER中に起動してドレインを完全ブロック！）
          if (savePost.active) {
            var dxP = b.x - savePost.x, dzP = b.z - savePost.z;
            var distP = Math.hypot(dxP, dzP);
            var minP = BALL_R + savePost.r;
            if (distP < minP && distP > 1e-5) {
              var nxP = dxP / distP, nzP = dzP / distP;
              b.x = savePost.x + nxP * minP;
              b.z = savePost.z + nzP * minP;
              b.vx = nxP * 14.0;
              b.vz = -Math.max(22.0, Math.abs(b.vz) * 1.15);
              savePost.flash = 1.0;
              events.push({ type: 'post_save', x: savePost.x, z: savePost.z });
            }
          }

          // スリングショット＆インレーンガイド＆3連フリッパー
          for (var sl = 0; sl < slingshots.length; sl++) {
            var sg = slingshots[sl];
            if (collideSegment(b, sg.ax, sg.az, sg.bx, sg.bz, 0.82, 18.5)) {
              sg.flash = 1.0;
              state.combo++;
              state.comboTimer = 2.6;
              var ptsS = addScore(400);
              state.camShake = Math.max(state.camShake, 0.22);
              events.push({ type: 'slingshot', x: (sg.ax + sg.bx) * 0.5, z: (sg.az + sg.bz) * 0.5, pts: ptsS });
            }
          }
          for (var g = 0; g < guides.length; g++) {
            collideSegment(b, guides[g].ax, guides[g].az, guides[g].bx, guides[g].bz, 0.45, 0);
          }
          collideFlipper(b, flippers.left, events);
          collideFlipper(b, flippers.right, events);
          collideFlipper(b, flippers.upper, events);
        }

        // ボール同士の弾性衝突
        for (var a = 0; a < state.balls.length; a++) {
          for (var c = a + 1; c < state.balls.length; c++) {
            var b1 = state.balls[a], b2 = state.balls[c];
            if (b1.inLane || b2.inLane || b1.vortexHold > 0 || b2.vortexHold > 0) continue;
            var ddx = b2.x - b1.x, ddz = b2.z - b1.z;
            var dd = Math.hypot(ddx, ddz);
            var minB = BALL_R * 2.0;
            if (dd < minB && dd > 1e-5) {
              var nx2 = ddx / dd, nz2 = ddz / dd;
              var pen = (minB - dd) * 0.5;
              b1.x -= nx2 * pen; b1.z -= nz2 * pen;
              b2.x += nx2 * pen; b2.z += nz2 * pen;
              var rvx = b2.vx - b1.vx, rvz = b2.vz - b1.vz;
              var rvn = rvx * nx2 + rvz * nz2;
              if (rvn < 0) {
                var j = -0.92 * rvn;
                b1.vx -= j * nx2; b1.vz -= j * nz2;
                b2.vx += j * nx2; b2.vz += j * nz2;
              }
            }
          }
        }
      }

      // ドレイン判定
      for (var d = state.balls.length - 1; d >= 0; d--) {
        if (state.balls[d].z > 20.6) {
          state.balls.splice(d, 1);
          if (state.balls.length === 0) {
            if (state.ballSaveTimer > 0) {
              spawnBallInLane();
              launchPlunger(0.95, events);
              events.push({ type: 'ball_saved', x: PLAY_CX, z: 13.0 });
            } else {
              state.ballsLeft--;
              state.combo = 0;
              if (state.ballsLeft <= 0) {
                state.gameOver = true;
                events.push({ type: 'game_over', score: state.score });
              } else {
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
      var focusZ = 2.0;
      if (state.balls.length > 0) {
        var maxZ = -32.0;
        for (var i = 0; i < state.balls.length; i++) {
          var b = state.balls[i];
          ballsOut.push({ x: b.x, z: b.z, hue: b.hue, speed: Math.hypot(b.vx, b.vz) });
          if (!b.inLane && b.z > maxZ) maxZ = b.z;
        }
        focusZ = maxZ > -31.0 ? clamp(maxZ, -22.0, 12.0) : 6.0;
      }
      return {
        time: state.time,
        balls: ballsOut,
        bumpers: bumpers,
        targets: targets,
        slingshots: slingshots,
        vortex: vortex,
        portalA: portalA,
        spinner: spinner,
        savePost: savePost,
        flippers: flippers,
        fever: state.feverTimer > 0 ? 1.0 : 0.0,
        feverGauge: state.feverGauge,
        plungerCharge: state.plungerCharge,
        gravTilt: state.gravTilt,
        railFlash: state.railFlash,
        shockwave: state.shockwave,
        camShake: state.camShake,
        focusZ: focusZ,
        ballInLane: state.balls.some(function (b) { return b.inLane; })
      };
    }

    resetGame();

    return {
      state: state,
      resetGame: resetGame,
      step: step,
      launchPlunger: launchPlunger,
      nudge: nudge,
      getRenderState: getRenderState
    };
  }

  return { createPinball: createPinball, BALL_R: BALL_R };
}));
