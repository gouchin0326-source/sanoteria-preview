(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballPhysics = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON PINBALL: COSMOS — 聖域7(MATTER) 8サブステップ高精度ピンボール物理エンジン
  // ・トンネリングゼロの8サブステップ積分、フリッパー角速度伝達、5連ポップバンパー、
  //   2スリングショット、4ドロップターゲット全消し→マルチボール、中央ワープヴォルテックス＆フィーバー搭載

  var BALL_R = 0.62;
  var GRAV_Z = 27.5;
  var MAX_SPEED = 56.0;
  var SUBSTEPS = 8;
  var MAX_BALLS = 6;

  // プレイフィールド座標（x: -10..+10, z: -18..+18, 右端 x>8.35 はプランジャーレーン）
  var WALL_L = -10.0;
  var WALL_R = 10.0;
  var LANE_X = 8.35;
  var PLAY_CX = -0.8;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createPinball() {
    var bumpers = [
      { id: 0, x: -4.2, z: -8.6, r: 1.45, col: [0.12, 0.95, 1.0], flash: 0, pts: 500 },
      { id: 1, x:  2.6, z: -8.6, r: 1.45, col: [1.0, 0.25, 0.78], flash: 0, pts: 500 },
      { id: 2, x: -0.8, z: -4.5, r: 1.58, col: [1.0, 0.84, 0.22], flash: 0, pts: 800 },
      { id: 3, x: -6.0, z: -2.8, r: 1.22, col: [0.68, 0.32, 1.0], flash: 0, pts: 400 },
      { id: 4, x:  4.4, z: -2.8, r: 1.22, col: [0.20, 1.0, 0.62], flash: 0, pts: 400 }
    ];

    var targets = [
      { id: 0, x: -8.6, z: -6.4, r: 0.75, up: true, flash: 0 },
      { id: 1, x: -8.6, z: -3.6, r: 0.75, up: true, flash: 0 },
      { id: 2, x:  7.0, z: -6.4, r: 0.75, up: true, flash: 0 },
      { id: 3, x:  7.0, z: -3.6, r: 0.75, up: true, flash: 0 }
    ];

    var slingshots = [
      { ax: -8.1, az: 5.0, bx: -5.2, bz: 10.2, nx: 0.87, nz: -0.49, flash: 0 },
      { ax:  6.5, az: 5.0, bx:  3.6, bz: 10.2, nx: -0.87, nz: -0.49, flash: 0 }
    ];

    var guides = [
      { ax: WALL_L, az: 10.4, bx: -4.9, bz: 13.6 },
      { ax: LANE_X, az: 10.4, bx:  3.3, bz: 13.6 }
    ];

    var vortex = { x: PLAY_CX, z: -12.8, r: 1.35, flash: 0, spin: 0 };

    var flippers = {
      left:  { px: -4.9, pz: 13.6, len: 3.72, r: 0.38, rest: 0.46, active: -0.58, ang: 0.46, angVel: 0, pressed: false },
      right: { px:  3.3, pz: 13.6, len: 3.72, r: 0.38, rest: Math.PI - 0.46, active: Math.PI + 0.58, ang: Math.PI - 0.46, angVel: 0, pressed: false }
    };

    var state = {
      time: 0,
      score: 0,
      highScore: 0,
      ballsLeft: 3,
      combo: 0,
      comboTimer: 0,
      feverGauge: 0,        // 0..1 満タンでFEVER＋マルチボール！
      feverTimer: 0,        // >0 でスコア2倍＆虹色フィーバー
      vortexLocks: 0,
      ballSaveTimer: 0,
      plungerCharge: 0,     // 0..1
      nudgeCooldown: 0,
      shockwave: 0,
      camShake: 0,
      gameOver: false,
      balls: [],
      bumpers: bumpers,
      targets: targets,
      slingshots: slingshots,
      vortex: vortex,
      flippers: flippers
    };

    var ballUid = 1;

    function spawnBallInLane() {
      state.balls.push({
        id: ballUid++,
        x: 9.18,
        z: 15.5,
        vx: 0,
        vz: 0,
        inLane: true,
        vortexHold: 0,
        hue: (ballUid * 0.27) % 1.0
      });
      state.ballSaveTimer = 6.5;
    }

    function spawnMultiballs(count, events) {
      var spawned = 0;
      for (var i = 0; i < count && state.balls.length < MAX_BALLS; i++) {
        var ang = -Math.PI * 0.5 + (i - (count - 1) * 0.5) * 0.55;
        state.balls.push({
          id: ballUid++,
          x: vortex.x + Math.cos(ang) * 1.4,
          z: vortex.z + 1.8,
          vx: Math.cos(ang) * 18.0 + (Math.random() - 0.5) * 6.0,
          vz: 14.0 + Math.random() * 6.0,
          inLane: false,
          vortexHold: 0,
          hue: (ballUid * 0.31) % 1.0
        });
        spawned++;
      }
      if (spawned > 0) {
        state.feverTimer = Math.max(state.feverTimer, 12.0);
        state.shockwave = 1.0;
        state.camShake = 0.85;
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
      state.shockwave = 0;
      state.camShake = 0;
      state.gameOver = false;
      state.balls = [];
      for (var i = 0; i < bumpers.length; i++) bumpers[i].flash = 0;
      for (var t = 0; t < targets.length; t++) { targets[t].up = true; targets[t].flash = 0; }
      for (var s = 0; s < slingshots.length; s++) slingshots[s].flash = 0;
      vortex.flash = 0;
      spawnBallInLane();
    }

    function addScore(pts) {
      var mult = (state.feverTimer > 0 ? 2 : 1) * Math.min(8, 1 + Math.floor(state.combo / 3));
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

        // 接触点でのフリッパー接線速度を物理的にボールへ伝達！
        var rArm = t * f.len;
        var surfVx = -sinA * f.angVel * rArm;
        var surfVz =  cosA * f.angVel * rArm;
        var relVx = ball.vx - surfVx;
        var relVz = ball.vz - surfVz;
        var vn = relVx * nx + relVz * nz;
        if (vn < 0) {
          var rest = Math.abs(f.angVel) > 2.0 ? 0.62 : 0.35;
          ball.vx -= (1 + rest) * vn * nx;
          ball.vz -= (1 + rest) * vn * nz;
          // 上向きフリップ時の力強いショットブースト
          if (Math.abs(f.angVel) > 4.0) {
            ball.vx += surfVx * 0.42;
            ball.vz += surfVz * 0.42;
            if (events) events.push({ type: 'flipper_hit', x: cx, z: cz });
          }
        }
        return true;
      }
      return false;
    }

    function launchPlunger(power, events) {
      var launched = false;
      var spd = 34.0 + clamp(power, 0.25, 1.0) * 18.0;
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (b.inLane && b.z > 10.0) {
          b.vz = -spd;
          b.vx = -0.6;
          launched = true;
        }
      }
      if (launched && events) {
        events.push({ type: 'launch', power: power, x: 9.18, z: 15.0 });
      }
      return launched;
    }

    function nudge(dirX, events) {
      if (state.nudgeCooldown > 0) return false;
      state.nudgeCooldown = 0.65;
      state.camShake = Math.max(state.camShake, 0.45);
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (!b.inLane) {
          b.vx += (dirX || 0) * 7.5;
          b.vz -= 5.5;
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

      for (var bi = 0; bi < bumpers.length; bi++) bumpers[bi].flash = Math.max(0, bumpers[bi].flash - dt * 4.5);
      for (var ti = 0; ti < targets.length; ti++) targets[ti].flash = Math.max(0, targets[ti].flash - dt * 4.0);
      for (var si = 0; si < slingshots.length; si++) slingshots[si].flash = Math.max(0, slingshots[si].flash - dt * 5.0);
      vortex.flash = Math.max(0, vortex.flash - dt * 2.5);
      vortex.spin += dt * (state.feverTimer > 0 ? 5.5 : 2.2);

      if (state.gameOver) return events;

      // フリッパー入力
      var prevL = flippers.left.pressed;
      var prevR = flippers.right.pressed;
      flippers.left.pressed = !!input.left;
      flippers.right.pressed = !!input.right;
      if (flippers.left.pressed && !prevL) events.push({ type: 'flipper_up', side: 'left' });
      if (flippers.right.pressed && !prevR) events.push({ type: 'flipper_up', side: 'right' });

      // プランジャー発射（引き絞り→離し、またはワンタップ発射）
      if (input.plungerHold) {
        state.plungerCharge = clamp(state.plungerCharge + dt * 1.45, 0, 1);
      } else if (state.plungerCharge > 0.05) {
        launchPlunger(state.plungerCharge, events);
        state.plungerCharge = 0;
      }
      if (input.launchPulse) {
        launchPlunger(0.88, events);
      }
      if (input.nudgeX) {
        nudge(input.nudgeX, events);
      }

      // 8サブステップ高精度物理積分
      var subDt = dt / SUBSTEPS;
      var flipSpeed = 24.0;

      for (var stepIdx = 0; stepIdx < SUBSTEPS; stepIdx++) {
        // 1) フリッパー角速度更新
        var fList = [flippers.left, flippers.right];
        for (var fi = 0; fi < 2; fi++) {
          var fl = fList[fi];
          var targetA = fl.pressed ? fl.active : fl.rest;
          var diffA = targetA - fl.ang;
          var maxStep = flipSpeed * subDt;
          var stepA = clamp(diffA, -maxStep, maxStep);
          fl.angVel = stepA / subDt;
          fl.ang += stepA;
        }

        // 2) 各ボール移動＆衝突解決
        for (var i = 0; i < state.balls.length; i++) {
          var b = state.balls[i];
          if (b.vortexHold > 0) {
            b.vortexHold -= subDt;
            b.x += (vortex.x - b.x) * Math.min(1, subDt * 18.0);
            b.z += (vortex.z - b.z) * Math.min(1, subDt * 18.0);
            if (b.vortexHold <= 0) {
              var outAng = (Math.random() - 0.5) * 1.1;
              b.vx = Math.sin(outAng) * 24.0;
              b.vz = Math.cos(outAng) * 24.0;
              var jPts = addScore(2500);
              state.shockwave = 0.85;
              state.camShake = 0.65;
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

          b.vz += GRAV_Z * subDt;
          b.vx *= (1 - 0.04 * subDt);
          b.vz *= (1 - 0.04 * subDt);

          var sp = Math.hypot(b.vx, b.vz);
          if (sp > MAX_SPEED) {
            var sc = MAX_SPEED / sp;
            b.vx *= sc; b.vz *= sc;
          }

          b.x += b.vx * subDt;
          b.z += b.vz * subDt;

          // プランジャーレーン判定（上端を超えたらプレイフィールドへ突入・ワンウェイゲート！）
          if (b.inLane && b.z < -8.4) {
            b.inLane = false;
            b.vx -= 10.0; // 上部アーチへ綺麗に送り込む
          }

          // 上部コズミックアーチ（z < -8.0）
          if (b.z < -8.0) {
            var ax = b.x / 10.0;
            var az = (b.z + 8.0) / 10.0;
            var rad = Math.hypot(ax, az);
            var maxRad = 1.0 - BALL_R / 10.0;
            if (rad > maxRad) {
              var nx = ax / rad, nz = az / rad;
              b.x = nx * maxRad * 10.0;
              b.z = -8.0 + nz * maxRad * 10.0;
              var vnA = b.vx * nx + b.vz * nz;
              if (vnA > 0) {
                b.vx -= 1.65 * vnA * nx;
                b.vz -= 1.65 * vnA * nz;
              }
            }
          } else {
            // 左右外壁
            if (b.x < WALL_L + BALL_R) { b.x = WALL_L + BALL_R; b.vx = Math.abs(b.vx) * 0.72; }
            if (b.x > WALL_R - BALL_R) { b.x = WALL_R - BALL_R; b.vx = -Math.abs(b.vx) * 0.72; }
          }

          // プランジャーレーン内壁（ワンウェイゲート）
          if (b.z > -8.2 && b.z < 16.5) {
            if (b.inLane) {
              if (b.x < LANE_X + BALL_R) { b.x = LANE_X + BALL_R; b.vx = Math.abs(b.vx) * 0.6; }
              if (b.z > 15.6) { b.z = 15.6; b.vz = -Math.abs(b.vz) * 0.25; }
            } else {
              if (b.x > LANE_X - BALL_R) { b.x = LANE_X - BALL_R; b.vx = -Math.abs(b.vx) * 0.72; }
            }
          }

          if (b.inLane) continue;

          // 3) 5連ポップバンパー衝突
          for (var k = 0; k < bumpers.length; k++) {
            var bmp = bumpers[k];
            var dxB = b.x - bmp.x, dzB = b.z - bmp.z;
            var distB = Math.hypot(dxB, dzB);
            var sumR = BALL_R + bmp.r;
            if (distB < sumR && distB > 1e-5) {
              var nxB = dxB / distB, nzB = dzB / distB;
              b.x = bmp.x + nxB * sumR;
              b.z = bmp.z + nzB * sumR;
              var kick = 23.5 + (state.feverTimer > 0 ? 4.0 : 0);
              b.vx = nxB * kick;
              b.vz = nzB * kick;
              bmp.flash = 1.0;
              state.combo++;
              state.comboTimer = 2.6;
              state.feverGauge = Math.min(1, state.feverGauge + 0.085);
              var ptsB = addScore(bmp.pts);
              state.shockwave = Math.max(state.shockwave, 0.35);
              state.camShake = Math.max(state.camShake, 0.24);
              events.push({ type: 'bumper', id: bmp.id, x: bmp.x, z: bmp.z, col: bmp.col, pts: ptsB, combo: state.combo });

              // フィーバーゲージ満タンで自動的にマルチボール＋フィーバー炸裂！
              if (state.feverGauge >= 1.0) {
                state.feverGauge = 0;
                spawnMultiballs(2, events);
              }
            }
          }

          // 4) 4ドロップターゲット衝突（全消しでマルチボール＆リセット！）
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
                b.vx = nxT * 18.0;
                b.vz = nzT * 18.0;
                tg.up = false;
                tg.flash = 1.0;
                state.combo++;
                state.comboTimer = 2.8;
                state.feverGauge = Math.min(1, state.feverGauge + 0.18);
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
            var clrPts = addScore(5000);
            events.push({ type: 'bank_clear', pts: clrPts, x: PLAY_CX, z: -5.0 });
            spawnMultiballs(2, events);
          }

          // 5) 中央ワープヴォルテックス
          var dxV = b.x - vortex.x, dzV = b.z - vortex.z;
          var distV = Math.hypot(dxV, dzV);
          if (distV < vortex.r && b.vz < 12.0) {
            b.vortexHold = 0.24;
            b.vx = 0; b.vz = 0;
            vortex.flash = 1.0;
            events.push({ type: 'vortex_in', x: vortex.x, z: vortex.z, nextLock: (state.vortexLocks % 2) + 1 });
          }

          // 6) スリングショット＆インレーンガイド＆フリッパー
          for (var sl = 0; sl < slingshots.length; sl++) {
            var sg = slingshots[sl];
            if (collideSegment(b, sg.ax, sg.az, sg.bx, sg.bz, 0.8, 17.5)) {
              sg.flash = 1.0;
              state.combo++;
              state.comboTimer = 2.4;
              var ptsS = addScore(350);
              state.camShake = Math.max(state.camShake, 0.2);
              events.push({ type: 'slingshot', x: (sg.ax + sg.bx) * 0.5, z: (sg.az + sg.bz) * 0.5, pts: ptsS });
            }
          }
          for (var g = 0; g < guides.length; g++) {
            collideSegment(b, guides[g].ax, guides[g].az, guides[g].bx, guides[g].bz, 0.45, 0);
          }
          collideFlipper(b, flippers.left, events);
          collideFlipper(b, flippers.right, events);
        }

        // 7) ボール同士の弾性衝突（マルチボール連鎖の醍醐味！）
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

      // 8) ドレイン判定（ボールセーブ中は自動復活！）
      for (var d = state.balls.length - 1; d >= 0; d--) {
        if (state.balls[d].z > 18.6) {
          state.balls.splice(d, 1);
          if (state.balls.length === 0) {
            if (state.ballSaveTimer > 0) {
              spawnBallInLane();
              launchPlunger(0.92, events);
              events.push({ type: 'ball_saved', x: PLAY_CX, z: 12.0 });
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
        var maxZ = -18.0;
        for (var i = 0; i < state.balls.length; i++) {
          var b = state.balls[i];
          ballsOut.push({ x: b.x, z: b.z, hue: b.hue, speed: Math.hypot(b.vx, b.vz) });
          if (!b.inLane && b.z > maxZ) maxZ = b.z;
        }
        focusZ = clamp(maxZ, -10.0, 12.0);
      }
      return {
        time: state.time,
        balls: ballsOut,
        bumpers: bumpers,
        targets: targets,
        slingshots: slingshots,
        vortex: vortex,
        flippers: flippers,
        fever: state.feverTimer > 0 ? 1.0 : 0.0,
        feverGauge: state.feverGauge,
        plungerCharge: state.plungerCharge,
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
