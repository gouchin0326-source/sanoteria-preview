(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMarblePhysics = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 3D 鏡面玉ころがし物理エンジン（ロール・ピッチ傾き重力、Z軸ホップ跳躍、壁衝突、穴落下、バンパー、星収集、ゴール判定）
  var BOARD_W = 4.4;
  var BOARD_D = 6.2;
  var BALL_R = 0.42;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function createWorld(level) {
    var lv = level;
    var bx = lv.start[0], by = BALL_R, bz = lv.start[1];
    var vx = 0, vy = 0, vz = 0;
    var tiltX = 0, tiltZ = 0;
    var elapsed = 0, state = 'playing'; // 'playing' | 'falling' | 'cleared'
    var fallT = 0, hopCd = 0, flash = 0.25, smileSmooth = 0;
    var starCollected = lv.stars.map(function () { return false; });
    var starsGot = 0, falls = 0;

    // Pre-allocated uniform arrays for WebGL2 shader
    var wallVecs = new Float32Array(14 * 4);
    var pitVecs = new Float32Array(8 * 4);
    var starVecs = new Float32Array(3 * 4);
    var bumperVecs = new Float32Array(4 * 4);

    function packStaticUniforms() {
      wallVecs.fill(0); pitVecs.fill(0); bumperVecs.fill(0);
      lv.walls.slice(0, 14).forEach(function (w, i) {
        wallVecs[i * 4 + 0] = w[0]; wallVecs[i * 4 + 1] = w[1];
        wallVecs[i * 4 + 2] = w[2]; wallVecs[i * 4 + 3] = w[3];
      });
      lv.pits.slice(0, 8).forEach(function (p, i) {
        pitVecs[i * 4 + 0] = p[0]; pitVecs[i * 4 + 1] = p[1];
        pitVecs[i * 4 + 2] = p[2]; pitVecs[i * 4 + 3] = 1.0;
      });
      lv.bumpers.slice(0, 4).forEach(function (bm, i) {
        bumperVecs[i * 4 + 0] = bm[0]; bumperVecs[i * 4 + 1] = bm[1];
        bumperVecs[i * 4 + 2] = bm[2]; bumperVecs[i * 4 + 3] = 1.0;
      });
    }
    packStaticUniforms();

    function respawn() {
      bx = lv.start[0]; by = BALL_R + 0.5; bz = lv.start[1];
      vx = 0; vy = 0; vz = 0;
      state = 'playing'; fallT = 0;
    }

    function triggerHop(audio) {
      if (state !== 'playing' || by > BALL_R + 0.08 || hopCd > 0) return false;
      vy = 6.2;
      hopCd = 0.45;
      flash = Math.max(flash, 0.35);
      if (audio && audio.playHop) audio.playHop();
      return true;
    }

    function resolveWall(w, audio) {
      // Only collide if ball is not jumping high over the crystal wall (height 0.75)
      if (by - BALL_R > 0.72) return;
      var cx = w[0], cz = w[1], hw = w[2], hd = w[3];
      var nearX = clamp(bx, cx - hw, cx + hw);
      var nearZ = clamp(bz, cz - hd, cz + hd);
      var dx = bx - nearX, dz = bz - nearZ;
      var dist = Math.hypot(dx, dz);
      if (dist < BALL_R) {
        if (dist < 1e-4) {
          // Inside box fallback: push along shallowest axis
          var ox = (hw + BALL_R) - Math.abs(bx - cx);
          var oz = (hd + BALL_R) - Math.abs(bz - cz);
          if (ox < oz) { bx = cx + (bx >= cx ? 1 : -1) * (hw + BALL_R); vx *= -0.45; }
          else { bz = cz + (bz >= cz ? 1 : -1) * (hd + BALL_R); vz *= -0.45; }
        } else {
          var nx = dx / dist, nz = dz / dist;
          var pen = BALL_R - dist;
          bx += nx * pen; bz += nz * pen;
          var vn = vx * nx + vz * nz;
          if (vn < 0) {
            vx -= 1.48 * vn * nx;
            vz -= 1.48 * vn * nz;
            if (Math.abs(vn) > 1.2 && audio && audio.playWallTap) audio.playWallTap(Math.abs(vn) / 7);
          }
        }
      }
    }

    function step(dt, input, audio) {
      var f = input || {};
      flash = Math.max(0, flash - dt * 1.8);
      hopCd = Math.max(0, hopCd - dt);
      smileSmooth = lerp(smileSmooth, clamp(f.smile || 0, 0, 1), clamp(dt * 5, 0, 1));

      if (state === 'cleared') return { event: 'cleared' };

      elapsed += dt;
      // Smoothly tilt board with micro head motion (X/Y + roll)
      var targetTX = clamp((f.dx || 0) * 0.85 + (f.roll || 0) * 0.45, -1, 1);
      var targetTZ = clamp((f.dy || 0) * 0.95, -1, 1);
      tiltX = lerp(tiltX, targetTX, clamp(dt * 9, 0, 1));
      tiltZ = lerp(tiltZ, targetTZ, clamp(dt * 9, 0, 1));

      if (state === 'falling') {
        fallT += dt;
        vy -= 18 * dt;
        by += vy * dt;
        if (fallT >= 0.65) respawn();
        return { event: 'falling' };
      }

      // Blink or forward Z-nod hops cleanly over pits!
      if (f.blinkPulse || (f.dz || 0) > 0.46) triggerHop(audio);

      // Sub-stepped physics for zero wall tunneling
      var sub = 3, sdt = dt / sub;
      var grav = 14.5;
      for (var s = 0; s < sub; s++) {
        vx += tiltX * grav * sdt;
        vz += tiltZ * grav * sdt;
        // Gentle rolling friction
        var damp = Math.pow(0.46, sdt);
        vx *= damp; vz *= damp;
        bx += vx * sdt; bz += vz * sdt;

        // Vertical hop gravity
        vy -= 17.5 * sdt;
        by += vy * sdt;
        if (by < BALL_R) {
          by = BALL_R;
          if (vy < -2.2 && audio && audio.playWallTap) audio.playWallTap(0.35);
          vy = 0;
        }

        // Outer crystal rim boundaries
        if (bx < -BOARD_W + BALL_R) { bx = -BOARD_W + BALL_R; if (vx < -1.1 && audio && audio.playWallTap) audio.playWallTap(-vx / 7); vx = Math.abs(vx) * 0.45; }
        if (bx >  BOARD_W - BALL_R) { bx =  BOARD_W - BALL_R; if (vx >  1.1 && audio && audio.playWallTap) audio.playWallTap( vx / 7); vx = -Math.abs(vx) * 0.45; }
        if (bz < -BOARD_D + BALL_R) { bz = -BOARD_D + BALL_R; if (vz < -1.1 && audio && audio.playWallTap) audio.playWallTap(-vz / 7); vz = Math.abs(vz) * 0.45; }
        if (bz >  BOARD_D - BALL_R) { bz =  BOARD_D - BALL_R; if (vz >  1.1 && audio && audio.playWallTap) audio.playWallTap( vz / 7); vz = -Math.abs(vz) * 0.45; }

        for (var wi = 0; wi < lv.walls.length; wi++) resolveWall(lv.walls[wi], audio);

        // Crystal bumpers
        for (var bi = 0; bi < lv.bumpers.length; bi++) {
          var bm = lv.bumpers[bi];
          var bdx = bx - bm[0], bdz = bz - bm[1];
          var bd = Math.hypot(bdx, bdz);
          if (bd < BALL_R + bm[2] && by < 1.1) {
            var bnx = bdx / Math.max(1e-4, bd), bnz = bdz / Math.max(1e-4, bd);
            bx = bm[0] + bnx * (BALL_R + bm[2] + 0.02);
            bz = bm[1] + bnz * (BALL_R + bm[2] + 0.02);
            vx = bnx * 8.2; vz = bnz * 8.2;
            flash = Math.max(flash, 0.45);
            if (audio && audio.playBumper) audio.playBumper();
          }
        }
      }

      // Star gem collection
      for (var si = 0; si < lv.stars.length; si++) {
        if (!starCollected[si]) {
          var st = lv.stars[si];
          if (Math.hypot(bx - st[0], bz - st[1]) < BALL_R + 0.56) {
            starCollected[si] = true;
            starsGot++;
            flash = Math.max(flash, 0.5);
            if (audio && audio.playStar) audio.playStar(starsGot - 1);
          }
        }
      }

      // Pit fall check (safe if hopping above board!)
      if (by <= BALL_R + 0.14) {
        for (var pi = 0; pi < lv.pits.length; pi++) {
          var pt = lv.pits[pi];
          if (Math.hypot(bx - pt[0], bz - pt[1]) < pt[2] * 0.86) {
            state = 'falling'; fallT = 0; falls++;
            vx *= 0.25; vz *= 0.25; vy = -2.2;
            if (audio && audio.playFall) audio.playFall();
            return { event: 'fell' };
          }
        }
      }

      // Goal portal check (vortex captures marble smoothly even mid-hop!)
      if (Math.hypot(bx - lv.goal[0], bz - lv.goal[1]) < 0.78 && by < 2.2) {
        state = 'cleared';
        flash = 0.9;
        if (audio && audio.silence) audio.silence();
        if (audio && audio.playGoal) audio.playGoal();
        return { event: 'cleared' };
      }

      if (audio && audio.setRollHum) {
        audio.setRollHum(by <= BALL_R + 0.05, clamp(Math.hypot(vx, vz) / 9.0, 0, 1));
      }
      return { event: 'ok' };
    }

    function getGlState(marbleColor) {
      for (var i = 0; i < 3; i++) {
        var st = lv.stars[i];
        if (st && !starCollected[i]) {
          starVecs[i * 4 + 0] = st[0];
          starVecs[i * 4 + 1] = 0.55 + Math.sin(elapsed * 3.2 + i * 2.0) * 0.14;
          starVecs[i * 4 + 2] = st[1];
          starVecs[i * 4 + 3] = 1.0;
        } else {
          starVecs[i * 4 + 3] = 0.0;
        }
      }
      return {
        worldIdx: lv.worldIdx,
        time: elapsed,
        ball: [bx, by, bz, BALL_R],
        ballCol: marbleColor || [0.35, 0.92, 1.0],
        goal: [lv.goal[0], lv.goal[1]],
        tilt: [tiltX, tiltZ],
        wallCount: Math.min(14, lv.walls.length),
        pitCount: Math.min(8, lv.pits.length),
        bumperCount: Math.min(4, lv.bumpers.length),
        wallVecs: wallVecs,
        pitVecs: pitVecs,
        starVecs: starVecs,
        bumperVecs: bumperVecs,
        smile: smileSmooth,
        flash: flash
      };
    }

    function getResult() {
      var timeSec = Math.round(elapsed * 10) / 10;
      var earnedStars = Math.max(1, Math.min(3, starsGot + (timeSec <= lv.parSec ? 1 : 0) - (falls > 2 ? 1 : 0)));
      if (starsGot === 3 && timeSec <= lv.parSec) earnedStars = 3;
      return {
        level: lv,
        timeSec: timeSec,
        starsGot: starsGot,
        earnedStars: earnedStars,
        falls: falls,
        parMet: timeSec <= lv.parSec
      };
    }

    return {
      step: step,
      triggerHop: triggerHop,
      getGlState: getGlState,
      getResult: getResult,
      getHud: function () { return { level: lv, timeSec: elapsed, starsGot: starsGot, state: state, ballY: by }; }
    };
  }

  return { BOARD_W: BOARD_W, BOARD_D: BOARD_D, BALL_R: BALL_R, createWorld: createWorld };
}));
