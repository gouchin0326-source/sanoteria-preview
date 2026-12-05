(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./worlds.js'));
  else root.NeonPinballPhysics = factory(root.NeonTsukimoriWorlds);
}(typeof globalThis === 'object' ? globalThis : this, function (WorldsMod) {
  'use strict';

  // つきもり（仮）— 6つの月世界 × 巨大3ゾーン × コミカル月うさぎ × 育つ台 × ギリギリ一瞬スロー物理エンジン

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
    var worldIdx = 0;
    var world = WorldsMod.getWorld(0);
    var bumpers = [];

    function buildBumpers(w, extraCount) {
      bumpers = [];
      for (var i = 0; i < w.bumpers.length; i++) {
        var b = w.bumpers[i];
        bumpers.push({ id: i, x: b[0], z: b[1], r: b[2], col: b[3], flash: 0, pts: b[4], bonus: false });
      }
      // 勝つたび育つ台（最大2基の黄金ボーナスバンパーが出現！）
      if (extraCount >= 1) bumpers.push({ id: 8, x: -5.6, z: 3.4, r: 1.25, col: [1.0, 0.88, 0.24], flash: 1.0, pts: 1500, bonus: true });
      if (extraCount >= 2) bumpers.push({ id: 9, x:  3.8, z: 3.4, r: 1.25, col: [1.0, 0.88, 0.24], flash: 1.0, pts: 1500, bonus: true });
    }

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

    var vortex = { x: PLAY_CX, z: -26.8, r: 1.78, flash: 0, spin: 0 };
    var portalA = { x: 6.4, z: -19.2, r: 1.56, flash: 0 };
    var spinner = { x: -8.6, z: -1.8, r: 1.4, vel: 0, acc: 0, flash: 0 };
    var savePost = { x: PLAY_CX, z: 16.5, r: 1.16, active: true, shield: 3, maxShield: 3, regenCd: 0, flash: 0 };
    var rollovers = [
      { id: 0, label: 'M', x: -4.2, z: -23.6, r: 1.15, lit: false, cd: 0, flash: 0 },
      { id: 1, label: 'O', x: PLAY_CX, z: -23.9, r: 1.15, lit: false, cd: 0, flash: 0 },
      { id: 2, label: 'N', x:  2.4, z: -23.6, r: 1.15, lit: false, cd: 0, flash: 0 }
    ];

    var flippers = {
      left:  { px: -5.3, pz: 15.2, len: 3.45, r: 0.40, rest: 0.46, active: -0.58, ang: 0.46, angVel: 0, pressed: false },
      right: { px:  3.5, pz: 15.2, len: 3.45, r: 0.40, rest: Math.PI - 0.46, active: Math.PI + 0.58, ang: Math.PI - 0.46, angVel: 0, pressed: false },
      upper: { px:  8.6, pz: -3.2, len: 3.20, r: 0.36, rest: Math.PI - 0.42, active: Math.PI + 0.62, ang: Math.PI - 0.42, angVel: 0, pressed: false }
    };

    // コミカル月うさぎマスコット（盤面をトコトコ走り、3種アビリティ＆王冠・マント進化！）
    var rabbit = {
      x: PLAY_CX, z: 11.8,
      vx: 0, dir: 1,
      runPhase: 0,
      hop: 0,
      mood: 'happy',        // 'happy' | 'kick' | 'shock' | 'fever' | 'dizzy' | 'proud'
      moodTimer: 0,
      bounceCd: 0,
      rank: 0,              // 0:通常 / 1:黄金の月王冠 / 2:王冠＋星空マント！
      ability: 'none',      // 'none' | 'giant' | 'magnet' | 'starlight'
      abilityTimer: 0,
      abilityCycle: 0
    };

    var mochi = { active: false, x: -0.9, z: 9.8, spawnTimer: 4.5, pulse: 0 };
    var core = { hp: world.corePetals || 3, maxHp: world.corePetals || 3, flash: 0 };
    var vs = { active: false, isBoss: false, playerGoals: 0, moonGoals: 0, paddleX: PLAY_CX, paddleZ: -25.4, paddleHalfW: 2.35, paddleFlash: 0, goalFlash: 0 };
    var wind = { active: false, force: 0 };
    var gate = { active: false, x: PLAY_CX, z: -12.0, ang: 0, flash: 0, cd: 0 };
    // CODEX tsukimori.cast.v1 共通4状態（idle -> tell -> action -> recover）
    var cast = {
      schema: 'tsukimori.cast.v1',
      pin:    { id: 'pin',    phase: 'idle', t: 0, x: -7.8, z: -15.0, tx: -9.4, tz: -17.5 },
      luno:   { id: 'luno',   phase: 'idle', t: 0, x: -0.9, z: -10.2, r: 2.35, cd: 0, flash: 0 },
      tobari: { id: 'tobari', phase: 'idle', t: 0 },
      komari: { id: 'komari', phase: 'idle', t: 0, x: -0.9, z: -11.0, dir: 1 },
      yakumo: { id: 'yakumo', phase: 'idle', t: 0, open: false, cd: 0, flash: 0 }
    };
    var bricks = [];

    function buildBricks(w) {
      bricks = [];
      if (w.mode !== 'tower_break') return;
      var xs = [-6.0, -2.6, 0.8, 4.2];
      var zs = [-23.6, -19.6, -15.6];
      var id = 0;
      for (var r = 0; r < zs.length; r++) {
        for (var c = 0; c < xs.length; c++) {
          bricks.push({ id: id++, x: xs[c], z: zs[r], hw: 1.45, hh: 0.82, alive: true, row: r, flash: 0 });
        }
      }
    }

    var state = {
      time: 0,
      worldIdx: 0,
      world: world,
      tableGrowth: 0,
      score: 0,
      highScore: 0,
      ballsLeft: 3,
      combo: 0,
      maxCombo: 0,
      jackpotCount: 0,
      multiplier: 1,
      comboTimer: 0,
      feverGauge: 0,
      feverTimer: 0,
      vortexLocks: 0,
      ballSaveTimer: 0,
      plungerCharge: 0,
      nudgeCooldown: 0,
      gravTilt: 0,
      moonCharge: 0,
      slowMo: 0,
      slowMoCd: 0,
      railFlash: 0,
      shockwave: 0,
      camShake: 0,
      idleSec: 0,
      gameOver: false,
      balls: [],
      bumpers: bumpers,
      targets: targets,
      rollovers: rollovers,
      slingshots: slingshots,
      vortex: vortex,
      portalA: portalA,
      spinner: spinner,
      savePost: savePost,
      flippers: flippers,
      rabbit: rabbit,
      mochi: mochi,
      core: core,
      vs: vs,
      wind: wind,
      gate: gate,
      cast: cast,
      bricks: bricks
    };

    var ballUid = 1;
    var ABILITY_LIST = ['giant', 'magnet', 'starlight'];

    function chargeUlt(amt, events) {
      if ((state.ultDanceTimer || 0) > 0 || (state.ultGuardTimer || 0) > 0 || state.idleSec >= 4.0) return;
      state.ultGauge = Math.min(1.0, (state.ultGauge || 0) + amt);
      if (state.ultGauge >= 1.0) {
        state.ultGauge = 0;
        state.ultDanceTimer = 1.15;
        state.camShake = Math.max(state.camShake, 0.85);
        state.zoomPulse = 0.92;
        rabbit.mood = 'fever'; rabbit.moodTimer = 2.2; rabbit.hop = 1.0;
        if (events) events.push({ type: 'ult_start', x: PLAY_CX, z: 5.5 });
      }
    }

    function fireUltimateVolley(events) {
      // 敵陣営（上段）へ向けて複数弾を一斉発射＋5秒間の自動反射ムーンガード展開！
      var angles = [-0.22, 0, 0.22];
      var launched = 0;
      for (var i = 0; i < angles.length && state.balls.length < MAX_BALLS; i++) {
        var a = angles[i];
        state.balls.push({
          id: ballUid++,
          x: PLAY_CX + Math.sin(a) * 3.0,
          z: 5.5,
          vx: Math.sin(a) * 44.0,
          vz: -Math.cos(a) * 44.0,
          inLane: false, vortexHold: 0, railCd: 0,
          rampT: 0, elev: 0, stuckSec: 0, lastX: PLAY_CX, lastZ: 5.5,
          hue: (ballUid * 0.29) % 1.0
        });
        launched++;
      }
      // 既存の玉も敵陣営へ加速ブースト！
      for (var j = 0; j < state.balls.length; j++) {
        var eb = state.balls[j];
        if (!eb.inLane && eb.vz > -18) eb.vz = -38.0;
      }
      state.ultGuardTimer = 5.0;
      state.feverTimer = Math.max(state.feverTimer, 8.0);
      state.shockwave = 1.0;
      state.camShake = 0.95;
      state.zoomPulse = 1.0;
      var uPts = addScore(5000);
      if (events) events.push({ type: 'ult_fire', count: launched, x: PLAY_CX, z: 5.5, pts: uPts });
    }

    function setWorld(idx, events) {
      worldIdx = ((idx | 0) % WorldsMod.COUNT + WorldsMod.COUNT) % WorldsMod.COUNT;
      world = WorldsMod.getWorld(worldIdx);
      state.worldIdx = worldIdx;
      state.world = world;
      core.maxHp = world.corePetals || 3;
      core.hp = core.maxHp;
      core.flash = 1.0;
      vs.active = world.mode === 'vs_duel';
      vs.isBoss = !!world.isBoss;
      vs.paddleHalfW = vs.isBoss ? 2.65 : 2.35;
      vs.playerGoals = 0; vs.moonGoals = 0; vs.paddleX = PLAY_CX; vs.paddleFlash = 0; vs.goalFlash = 0;
      wind.active = world.mode === 'wind_storm';
      wind.force = 0;
      gate.active = world.mode === 'laser_gate';
      gate.ang = 0; gate.flash = 0; gate.cd = 0;
      buildBricks(world);
      state.bricks = bricks;
      buildBumpers(world, state.tableGrowth);
      state.bumpers = bumpers;
      state.shockwave = Math.max(state.shockwave, 0.55);
      if (events) events.push({ type: 'world_shift', world: world });
    }

    function nextWorld(events) { setWorld(worldIdx + 1, events); }

    function triggerRabbitAbility(events) {
      var ab = ABILITY_LIST[rabbit.abilityCycle % ABILITY_LIST.length];
      rabbit.abilityCycle++;
      rabbit.ability = ab;
      rabbit.abilityTimer = 8.5;
      rabbit.mood = 'proud';
      rabbit.moodTimer = 1.2;
      rabbit.hop = 1.0;
      if (ab === 'starlight') chargeUlt(0.45, events);
      else chargeUlt(0.22, events);
      if (events) events.push({ type: 'rabbit_ability', ability: ab, x: rabbit.x, z: rabbit.z });
    }

    function damageCore(dmg, events) {
      core.hp = Math.max(0, core.hp - (dmg || 1));
      core.flash = 1.0;
      if (core.hp <= 0) {
        var bPts = addScore(10000);
        rabbit.rank = Math.min(2, rabbit.rank + 1);
        rabbit.mood = 'fever'; rabbit.moodTimer = 2.0; rabbit.hop = 1.0;
        state.shockwave = 1.0;
        state.camShake = 0.95;
        if (events) events.push({ type: 'lunar_break', pts: bPts, rank: rabbit.rank, x: vortex.x, z: vortex.z });
        spawnMultiballs(3, events);
        nextWorld(events);
      } else if (events) {
        events.push({ type: 'core_hit', hp: core.hp, maxHp: core.maxHp, x: vortex.x, z: vortex.z });
      }
    }

    function spawnBallInLane() {
      state.balls.push({
        id: ballUid++,
        x: 10.62, z: 17.4, vx: 0, vz: 0,
        inLane: true, vortexHold: 0, railCd: 0,
        rampT: 0, elev: 0, stuckSec: 0, lastX: 10.62, lastZ: 17.4,
        hue: (ballUid * 0.27) % 1.0
      });
      state.ballSaveTimer = 7.0;
    }

    function spawnMultiballs(count, events) {
      if (state.idleSec >= 4.0) return;
      var spawned = 0;
      for (var i = 0; i < count && state.balls.length < MAX_BALLS; i++) {
        var ang = -Math.PI * 0.5 + (i - (count - 1) * 0.5) * 0.55;
        state.balls.push({
          id: ballUid++,
          x: vortex.x + Math.cos(ang) * 1.5,
          z: vortex.z + 2.0,
          vx: Math.cos(ang) * 20.0 + (Math.random() - 0.5) * 6.0,
          vz: 15.0 + Math.random() * 6.0,
          inLane: false, vortexHold: 0, railCd: 0,
          rampT: 0, elev: 0, stuckSec: 0, lastX: vortex.x, lastZ: vortex.z + 2.0,
          hue: (ballUid * 0.31) % 1.0
        });
        spawned++;
      }
      if (spawned > 0) {
        state.feverTimer = Math.max(state.feverTimer, 15.0);
        state.shockwave = 1.0;
        state.camShake = 0.9;
        vortex.flash = 1.0;
        if (state.tableGrowth < 2) {
          state.tableGrowth++;
          buildBumpers(world, state.tableGrowth);
          state.bumpers = bumpers;
          if (events) events.push({ type: 'table_grow', level: state.tableGrowth, x: PLAY_CX, z: 3.4 });
        }
        if (events) events.push({ type: 'multiball', count: state.balls.length, x: vortex.x, z: vortex.z });
      }
    }

    function resetGame() {
      state.score = 0;
      state.ballsLeft = 3;
      state.tableGrowth = 0;
      state.combo = 0;
      state.maxCombo = 0;
      state.jackpotCount = 0;
      state.multiplier = 1;
      state.comboTimer = 0;
      state.feverGauge = 0;
      state.feverTimer = 0;
      state.ultGauge = 0;
      state.ultDanceTimer = 0;
      state.ultGuardTimer = 0;
      state.vortexLocks = 0;
      state.plungerCharge = 0;
      state.gravTilt = 0;
      state.moonCharge = 0;
      state.slowMo = 0;
      state.slowMoCd = 0;
      state.railFlash = 0;
      state.shockwave = 0;
      state.camShake = 0;
      state.idleSec = 0;
      state.gameOver = false;
      state.balls = [];
      core.maxHp = world.corePetals || 3;
      core.hp = core.maxHp;
      core.flash = 0;
      vs.active = world.mode === 'vs_duel';
      vs.playerGoals = 0; vs.moonGoals = 0; vs.paddleX = PLAY_CX; vs.paddleFlash = 0; vs.goalFlash = 0;
      buildBricks(world);
      state.bricks = bricks;
      buildBumpers(world, 0);
      state.bumpers = bumpers;
      for (var t = 0; t < targets.length; t++) { targets[t].up = true; targets[t].flash = 0; }
      for (var ro = 0; ro < rollovers.length; ro++) { rollovers[ro].lit = false; rollovers[ro].cd = 0; rollovers[ro].flash = 0; }
      for (var s = 0; s < slingshots.length; s++) slingshots[s].flash = 0;
      vortex.flash = 0; portalA.flash = 0; spinner.vel = 0; spinner.flash = 0;
      savePost.shield = savePost.maxShield; savePost.regenCd = 0; savePost.flash = 0; savePost.active = true;
      rabbit.x = PLAY_CX; rabbit.z = 11.8; rabbit.mood = 'happy'; rabbit.moodTimer = 0; rabbit.hop = 0;
      rabbit.rank = 0; rabbit.ability = 'none'; rabbit.abilityTimer = 0; rabbit.abilityCycle = 0;
      mochi.active = false; mochi.spawnTimer = 4.0;
      spawnBallInLane();
    }

    function addScore(pts) {
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      var mult = (state.feverTimer > 0 ? 2 : 1) * (state.multiplier || 1) * Math.min(10, 1 + Math.floor(state.combo / 3));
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
          var isCounter = state.moonCharge >= 0.72 && Math.abs(f.angVel) > 4.0;
          var rest = Math.abs(f.angVel) > 2.0 ? (isCounter ? 0.95 : 0.65) : 0.35;
          ball.vx -= (1 + rest) * vn * nx;
          ball.vz -= (1 + rest) * vn * nz;
          if (Math.abs(f.angVel) > 4.0) {
            var isPerfect = !isCounter && t > 0.60 && Math.abs(f.angVel) > 10.0;
            var boost = isCounter ? 0.82 : (isPerfect ? 0.66 : 0.48);
            ball.vx += surfVx * boost;
            ball.vz += surfVz * boost;
            if (isCounter) {
              state.moonCharge = 0;
              state.shockwave = 0.75;
              state.camShake = 0.5;
              state.zoomPulse = 0.75;
              var cPts = addScore(1500);
              if (events) events.push({ type: 'moon_counter', x: cx, z: cz, pts: cPts });
            } else if (isPerfect) {
              ball.vx *= 1.18;
              ball.vz *= 1.18;
              state.shockwave = Math.max(state.shockwave, 0.52);
              state.camShake = Math.max(state.camShake, 0.34);
              state.zoomPulse = Math.max(state.zoomPulse || 0, 0.45);
              var pPts = addScore(650);
              if (events) events.push({ type: 'perfect_flip', x: cx, z: cz, pts: pPts });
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
      var spd = 46.0 + clamp(power, 0.25, 1.0) * 16.0;
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (b.inLane && b.z > 12.0) {
          b.vz = -spd; b.vx = -0.5; launched = true;
        }
      }
      if (launched && events) events.push({ type: 'launch', power: power, x: 10.62, z: 16.5 });
      return launched;
    }

    function nudge(dirX, events) {
      if (state.nudgeCooldown > 0) return false;
      state.nudgeCooldown = 0.65;
      state.camShake = Math.max(state.camShake, 0.48);
      for (var i = 0; i < state.balls.length; i++) {
        var b = state.balls[i];
        if (!b.inLane) { b.vx += (dirX || 0) * 8.5; b.vz -= 6.5; }
      }
      if (events) events.push({ type: 'nudge', dir: dirX || 0 });
      return true;
    }

    function step(dt, input) {
      var rawDt = clamp(dt || 0.016, 0.001, 0.05);
      input = input || {};
      var events = [];

      // ギリギリの一瞬スロー＆22msヒットストップ（打撃の気持ちよさ！）
      if ((state.hitStop || 0) > 0) {
        state.hitStop = Math.max(0, state.hitStop - rawDt);
        return events;
      }
      if (state.slowMoCd > 0) state.slowMoCd = Math.max(0, state.slowMoCd - rawDt);
      if (state.slowMo > 0) state.slowMo = Math.max(0, state.slowMo - rawDt * 2.8);
      var timeScale = state.slowMo > 0.05 ? (1.0 - state.slowMo * 0.56) : 1.0;
      var simDt = rawDt * timeScale;
      state.time += rawDt;

      if (state.comboTimer > 0) {
        state.comboTimer -= rawDt;
        if (state.comboTimer <= 0) state.combo = 0;
      }
      if (state.feverTimer > 0) state.feverTimer = Math.max(0, state.feverTimer - rawDt);
      if (state.ballSaveTimer > 0) state.ballSaveTimer = Math.max(0, state.ballSaveTimer - rawDt);
      if (state.nudgeCooldown > 0) state.nudgeCooldown = Math.max(0, state.nudgeCooldown - rawDt);
      state.shockwave = Math.max(0, state.shockwave - rawDt * 1.6);
      state.camShake = Math.max(0, state.camShake - rawDt * 3.8);
      state.zoomPulse = Math.max(0, (state.zoomPulse || 0) - rawDt * 2.4);
      state.railFlash = Math.max(0, state.railFlash - rawDt * 2.5);

      for (var bi = 0; bi < bumpers.length; bi++) bumpers[bi].flash = Math.max(0, bumpers[bi].flash - rawDt * 4.5);
      for (var ti = 0; ti < targets.length; ti++) targets[ti].flash = Math.max(0, targets[ti].flash - rawDt * 4.0);
      for (var si = 0; si < slingshots.length; si++) slingshots[si].flash = Math.max(0, slingshots[si].flash - rawDt * 5.0);
      vortex.flash = Math.max(0, vortex.flash - rawDt * 2.5);
      portalA.flash = Math.max(0, portalA.flash - rawDt * 3.0);
      spinner.flash = Math.max(0, spinner.flash - rawDt * 3.5);
      savePost.flash = Math.max(0, savePost.flash - rawDt * 4.0);
      core.flash = Math.max(0, core.flash - rawDt * 3.0);
      vs.paddleFlash = Math.max(0, vs.paddleFlash - rawDt * 4.0);
      vs.goalFlash = Math.max(0, vs.goalFlash - rawDt * 2.5);
      vortex.spin += rawDt * (state.feverTimer > 0 ? 5.8 : 2.4);

      // 重力公転盤面：中央の3衛星バンパーがリアルタイムに公転！
      if (world.mode === 'orbit_well' && bumpers.length >= 5) {
        var oAng = state.time * 1.35;
        for (var oi = 0; oi < 3; oi++) {
          var a = oAng + oi * 2.0944;
          bumpers[2 + oi].x = PLAY_CX + Math.cos(a) * 4.5;
          bumpers[2 + oi].z = -11.5 + Math.sin(a) * 4.5;
        }
      }

      // 1対1対戦盤面（月の門番）：AI月ガードパドルがボールを追尾して守備！
      if (vs.active) {
        var leadX = PLAY_CX;
        var topZ = 99;
        for (var vi = 0; vi < state.balls.length; vi++) {
          var vb = state.balls[vi];
          if (!vb.inLane && vb.z < topZ) { topZ = vb.z; leadX = vb.x; }
        }
        var aiSpd = vs.isBoss ? 9.4 : 6.2; // 皆既月食ボスはより機敏！
        var diffP = clamp(leadX, -5.6, 3.8) - vs.paddleX;
        vs.paddleX = clamp(vs.paddleX + clamp(diffP * 4.0, -aiSpd, aiSpd) * rawDt, -5.6, 3.8);
      }
      if (wind.active) {
        wind.force = Math.sin(state.time * 0.85) * 14.0;
      }
      if (gate.active) {
        gate.ang += rawDt * 1.15;
        gate.flash = Math.max(0, gate.flash - rawDt * 3.0);
        gate.cd = Math.max(0, gate.cd - rawDt);
      }

      // CODEX tsukimori.cast.v1 共通4状態サイクル（idle -> tell -> action -> recover）
      var cyclePhase = function (c, tIdle, tTell, tAct, tRec) {
        var period = tIdle + tTell + tAct + tRec;
        var m = ((state.time + (c.offset || 0)) % period + period) % period;
        c.phase = m < tIdle ? 'idle' : (m < tIdle + tTell ? 'tell' : (m < tIdle + tTell + tAct ? 'action' : 'recover'));
      };
      cyclePhase(cast.pin,    2.2, 1.4, 2.8, 0.8);
      cyclePhase(cast.luno,   2.0, 1.2, 3.6, 0.8);
      cyclePhase(cast.tobari, 1.8, 1.0, 2.4, 0.8);
      cyclePhase(cast.komari, 1.2, 1.2, 2.8, 0.6);
      cyclePhase(cast.yakumo, 2.0, 1.3, 3.0, 0.9);
      cast.luno.x = PLAY_CX + Math.sin(state.time * 0.72) * 5.2;
      cast.luno.cd = Math.max(0, cast.luno.cd - rawDt);
      cast.luno.flash = Math.max(0, cast.luno.flash - rawDt * 3.2);
      cast.komari.dir = wind.force >= 0 ? 1 : -1;
      cast.yakumo.open = vs.active && vs.isBoss && cast.yakumo.phase === 'action';
      cast.yakumo.cd = Math.max(0, cast.yakumo.cd - rawDt);
      cast.yakumo.flash = Math.max(0, cast.yakumo.flash - rawDt * 3.0);

      if (spinner.vel > 1.0) {
        spinner.vel *= Math.exp(-1.8 * rawDt);
        spinner.acc += spinner.vel * rawDt;
        if (spinner.acc >= 1.0) {
          spinner.acc -= 1.0;
          spinner.flash = 0.85;
          state.feverGauge = Math.min(1, state.feverGauge + 0.025);
          events.push({ type: 'spin_tick', x: spinner.x, z: spinner.z, pts: addScore(200) });
        }
      }

      if (state.gameOver) return events;

      // 顔の微細左右向き（潮の引力）＆正面静止（月返し）＋無操作(AFK)判定
      state.gravTilt = clamp(input.gravTilt || 0, -1, 1);
      var hasActiveInput = !!(input.left || input.right || input.plungerHold || input.launchPulse || input.nudgeX || Math.abs(state.gravTilt) > 0.08);
      if (hasActiveInput) state.idleSec = 0;
      else state.idleSec += rawDt;
      if (typeof input.moonCharge === 'number') state.moonCharge = Math.max(state.moonCharge * 0.98, clamp(input.moonCharge, 0, 1));
      for (var roT = 0; roT < rollovers.length; roT++) {
        rollovers[roT].flash = Math.max(0, rollovers[roT].flash - rawDt * 3.5);
        rollovers[roT].cd = Math.max(0, rollovers[roT].cd - rawDt);
      }
      if (savePost.shield <= 0 && savePost.regenCd > 0) {
        savePost.regenCd = Math.max(0, savePost.regenCd - rawDt);
        if (savePost.regenCd <= 0) { savePost.shield = savePost.maxShield; savePost.flash = 1.0; }
      }
      // フリッパー間の「安心センターバンパー」：シールドが残っている限り常に発動！（放置時はテスト7保証のためOFF）
      savePost.active = (savePost.shield > 0 || state.feverTimer > 0 || state.ballSaveTimer > 0) && (state.ultGuardTimer || 0) <= 0 && state.idleSec < 4.5;

      // 3連フリッパー入力
      var prevL = flippers.left.pressed;
      var prevR = flippers.right.pressed;
      flippers.left.pressed = !!input.left;
      flippers.right.pressed = !!input.right;
      flippers.upper.pressed = !!input.right;
      if (flippers.left.pressed && !prevL) {
        events.push({ type: 'flipper_up', side: 'left', charged: state.moonCharge >= 0.72 });
        rabbit.hop = 1.0; rabbit.mood = 'kick'; rabbit.moodTimer = 0.35; rabbit.dir = -1;
      }
      if (flippers.right.pressed && !prevR) {
        events.push({ type: 'flipper_up', side: 'right', charged: state.moonCharge >= 0.72 });
        rabbit.hop = 1.0; rabbit.mood = 'kick'; rabbit.moodTimer = 0.35; rabbit.dir = 1;
      }

      // 月見団子アイテム＆うさぎ3種アビリティ（巨大もち化／月光マグネット／分身うさぎ）
      mochi.pulse += rawDt * 5.0;
      if (!mochi.active) {
        mochi.spawnTimer -= rawDt;
        if (mochi.spawnTimer <= 0) {
          mochi.active = true;
          mochi.x = PLAY_CX + (Math.random() - 0.5) * 9.5;
          mochi.z = 9.0 + Math.random() * 3.5;
        }
      }

      if (rabbit.abilityTimer > 0) {
        rabbit.abilityTimer -= rawDt;
        if (rabbit.abilityTimer <= 0) rabbit.ability = 'none';
      }
      if (rabbit.hop > 0) rabbit.hop = Math.max(0, rabbit.hop - rawDt * 3.2);
      if (rabbit.bounceCd > 0) rabbit.bounceCd = Math.max(0, rabbit.bounceCd - rawDt);
      rabbit.flickFlash = Math.max(0, (rabbit.flickFlash || 0) - rawDt * 3.4);
      if (rabbit.moodTimer > 0) {
        rabbit.moodTimer -= rawDt;
        if (rabbit.moodTimer <= 0) rabbit.mood = state.feverTimer > 0 ? 'fever' : 'happy';
      } else {
        rabbit.mood = state.feverTimer > 0 ? 'fever' : 'happy';
      }

      // 盤面の上を滑らかに滑空！必殺ダンス中は盤面中央の月光紋章へ跳び上がって踊る！
      if ((state.ultGuardTimer || 0) > 0) state.ultGuardTimer = Math.max(0, state.ultGuardTimer - rawDt);
      if ((state.ultDanceTimer || 0) > 0) {
        state.ultDanceTimer = Math.max(0, state.ultDanceTimer - rawDt);
        if (state.ultDanceTimer <= 0) fireUltimateVolley(events);
      }
      var steerX = state.gravTilt;
      var rabTargetX = PLAY_CX + steerX * 8.2;
      var rabTargetZ = 10.8 - Math.abs(steerX) * 4.4;
      var rabTargetAlt = 0.85 + Math.abs(steerX) * 1.15;
      if ((state.ultDanceTimer || 0) > 0) {
        rabTargetX = PLAY_CX + Math.sin(state.time * 16.0) * 1.6;
        rabTargetZ = 5.5;
        rabTargetAlt = 2.4 + Math.abs(Math.sin(state.time * 12.0)) * 0.9;
        rabbit.mood = 'fever';
      } else if (state.idleSec >= 2.2) {
        rabTargetX = -6.2; rabTargetZ = 8.4; rabTargetAlt = 0.85;
      } else if (rabbit.ability === 'giant') {
        rabTargetX = PLAY_CX + steerX * 3.5; rabTargetZ = 13.4; rabTargetAlt = 0.7;
      } else if (Math.abs(steerX) > 0.10) {
        if (rabbit.moodTimer <= 0) rabbit.mood = 'glide';
      } else if (flippers.left.pressed && !flippers.right.pressed) {
        rabTargetX = -5.4; rabTargetZ = 9.2; rabTargetAlt = 1.45;
      } else if (flippers.right.pressed && !flippers.left.pressed) {
        rabTargetX = 3.6; rabTargetZ = 9.2; rabTargetAlt = 1.45;
      } else if (mochi.active) {
        rabTargetX = mochi.x; rabTargetZ = clamp(mochi.z, 5.5, 13.0); rabTargetAlt = 1.25;
      } else if (state.balls.length > 0 && !state.balls[0].inLane && state.balls[0].z > 1.5 && state.balls[0].z < 15.0) {
        rabTargetX = clamp(state.balls[0].x, -7.2, 5.4);
        rabTargetZ = clamp(state.balls[0].z + 1.4, 5.8, 12.8);
        rabTargetAlt = 1.3;
      }
      var rdx = rabTargetX - rabbit.x;
      var rdz = rabTargetZ - rabbit.z;
      var tgtVx = clamp(rdx * 4.6, -12.5, 12.5);
      var tgtVz = clamp(rdz * 4.2, -9.5, 9.5);
      rabbit.vx += (tgtVx - rabbit.vx) * Math.min(1, rawDt * 8.5);
      rabbit.vz = (rabbit.vz || 0) + (tgtVz - (rabbit.vz || 0)) * Math.min(1, rawDt * 8.5);
      rabbit.x = clamp(rabbit.x + rabbit.vx * rawDt, -7.6, 5.8);
      rabbit.z = clamp(rabbit.z + rabbit.vz * rawDt, 4.2, 14.2);
      rabbit.alt = (rabbit.alt || 0.85) + (rabTargetAlt + rabbit.hop * 1.4 - (rabbit.alt || 0.85)) * Math.min(1, rawDt * 7.5);
      var tgtBank = clamp(rabbit.vx * 0.048, -0.46, 0.46);
      rabbit.bank = (rabbit.bank || 0) + (tgtBank - (rabbit.bank || 0)) * Math.min(1, rawDt * 9.0);
      var rSpd = Math.hypot(rabbit.vx, rabbit.vz);
      if (Math.abs(steerX) > 0.12 || rabbit.alt > 1.25 || rabbit.hop > 0.15) rabbit.gait = 'glide';
      else if (rSpd > 3.2) rabbit.gait = 'dash';
      else rabbit.gait = 'walk';
      if (rSpd > 0.25) {
        rabbit.dir = rabbit.vx >= 0 ? 1 : -1;
        rabbit.runPhase += rawDt * (rabbit.gait === 'dash' ? 20.0 : 11.0 + rSpd * 0.7);
      }

      if (mochi.active && Math.hypot(rabbit.x - mochi.x, rabbit.z - mochi.z) < 2.2) {
        mochi.active = false;
        mochi.spawnTimer = 7.5;
        state.feverGauge = Math.min(1, state.feverGauge + 0.22);
        events.push({ type: 'mochi_grab', x: mochi.x, z: mochi.z, pts: addScore(1500) });
        triggerRabbitAbility(events);
      }

      if (input.plungerHold) {
        state.plungerCharge = clamp(state.plungerCharge + rawDt * 1.45, 0, 1);
      } else if (state.plungerCharge > 0.05) {
        launchPlunger(state.plungerCharge, events);
        state.plungerCharge = 0;
      }
      if (input.launchPulse) launchPlunger(0.92, events);
      if (input.nudgeX) nudge(input.nudgeX, events);

      var subDt = simDt / SUBSTEPS;
      var flipSpeed = 25.0;
      var fList = [flippers.left, flippers.right, flippers.upper];

      for (var stepIdx = 0; stepIdx < SUBSTEPS; stepIdx++) {
        for (var fi = 0; fi < fList.length; fi++) {
          var fl = fList[fi];
          var targetA = fl.pressed ? fl.active : fl.rest;
          var stepA = clamp(targetA - fl.ang, -flipSpeed * subDt, flipSpeed * subDt);
          fl.angVel = stepA / Math.max(1e-4, subDt);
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
              var outAng = (Math.random() - 0.5) * 0.95;
              b.vx = Math.sin(outAng) * 28.0; b.vz = Math.cos(outAng) * 28.0;
              state.shockwave = 0.95; state.camShake = 0.78; vortex.flash = 1.0;
              state.hitStop = 0.042;
              savePost.shield = savePost.maxShield; savePost.regenCd = 0; savePost.flash = 1.0;
              state.jackpotCount = (state.jackpotCount || 0) + 1;
              var isSuperJp = state.feverTimer > 0;
              var jpPts = addScore(isSuperJp ? 12000 : 4500);
              events.push({ type: 'jackpot', superJp: isSuperJp, pts: jpPts, x: vortex.x, z: vortex.z });
              state.vortexLocks++;
              if (state.vortexLocks % 2 === 0 || state.feverGauge >= 0.80) {
                state.feverGauge = 0;
                spawnMultiballs(2, events);
              }
            }
            continue;
          }

          // 2階建て透明スカイランプ（上空を弧を描いて横断！）
          if (b.rampT > 0) {
            b.rampT += subDt * 1.45;
            var rt = Math.min(1, b.rampT);
            var u1 = 1 - rt;
            b.x = u1 * u1 * (-9.6) + 2 * u1 * rt * (-0.5) + rt * rt * 7.8;
            b.z = u1 * u1 * (-17.5) + 2 * u1 * rt * (-27.8) + rt * rt * (-7.2);
            b.elev = Math.sin(rt * Math.PI) * 3.4;
            b.stuckSec = 0;
            if (b.rampT >= 1.0) {
              b.rampT = 0; b.elev = 0; b.vx = -6.0; b.vz = 14.0; b.railCd = 1.1;
              events.push({ type: 'sky_ramp', x: b.x, z: b.z, pts: addScore(2000) });
            }
            continue;
          }

          // 潮の引力（わずかな顔向きでやさしくボールが曲がる）
          b.vx += (b.inLane ? 0 : state.gravTilt * 10.5) * subDt;
          b.vz += GRAV_Z * subDt;
          b.vx *= (1 - 0.035 * subDt);
          b.vz *= (1 - 0.035 * subDt);

          var sp = Math.hypot(b.vx, b.vz);
          if (sp > MAX_SPEED) { var sc = MAX_SPEED / sp; b.vx *= sc; b.vz *= sc; }
          b.x += b.vx * subDt;
          b.z += b.vz * subDt;

          // バグゼロ防衛：スタック自動救出（どの盤面でも2.5秒以上動けなくなったら突風で自動救出！）
          if (!b.inLane) {
            if (Math.hypot(b.x - (b.lastX || 0), b.z - (b.lastZ || 0)) < 0.05) {
              b.stuckSec = (b.stuckSec || 0) + subDt;
              if (b.stuckSec >= 2.5) {
                b.stuckSec = 0;
                b.vx = (PLAY_CX - b.x) * 2.5 + (Math.random() - 0.5) * 6.0;
                b.vz = -19.0;
                events.push({ type: 'rescue_gust', x: b.x, z: b.z });
              }
            } else {
              b.stuckSec = 0; b.lastX = b.x; b.lastZ = b.z;
            }
          }

          if (b.inLane && b.z < -20.8) { b.inLane = false; b.vx -= 12.0; }
          // 左上スカイランプ入口へ高速突入 → 2階建て上空レールへ！
          if (!b.inLane && b.railCd <= 0 && b.x < -8.8 && b.z < -16.0 && b.z > -19.5 && b.vz < -16.0) {
            b.rampT = 0.01; b.elev = 0.3; state.railFlash = 1.0;
            continue;
          }

          if (b.z < -20.5) {
            var ax = b.x / 11.5, az = (b.z + 20.5) / 11.5;
            var rad = Math.hypot(ax, az), maxRad = 1.0 - BALL_R / 11.5;
            if (rad > maxRad) {
              var nx = ax / rad, nz = az / rad;
              b.x = nx * maxRad * 11.5; b.z = -20.5 + nz * maxRad * 11.5;
              var vnA = b.vx * nx + b.vz * nz;
              if (vnA > 0) { b.vx -= 1.65 * vnA * nx; b.vz -= 1.65 * vnA * nz; }
            }
          } else {
            if (b.x < WALL_L + BALL_R) { b.x = WALL_L + BALL_R; b.vx = Math.abs(b.vx) * 0.74; }
            if (b.x > WALL_R - BALL_R) { b.x = WALL_R - BALL_R; b.vx = -Math.abs(b.vx) * 0.74; }
          }

          if (b.z > -20.5 && b.z < 18.5) {
            if (b.inLane) {
              if (b.x < LANE_X + BALL_R) { b.x = LANE_X + BALL_R; b.vx = Math.abs(b.vx) * 0.6; }
              if (b.z > 17.5) { b.z = 17.5; b.vz = -Math.abs(b.vz) * 0.25; }
            } else {
              if (b.x > LANE_X - BALL_R) { b.x = LANE_X - BALL_R; b.vx = -Math.abs(b.vx) * 0.74; }
            }
          }
          if (b.inLane) continue;

          // ギリギリの一瞬スロー発動！（真ん中ドレイン直前でびっくり顔＆スロー！）
          if (state.slowMoCd <= 0 && b.z > 13.8 && b.z < 16.4 && b.vz > 7.0 && Math.abs(b.x - PLAY_CX) < 3.4) {
            state.slowMo = 1.0;
            state.slowMoCd = 4.0;
            rabbit.mood = 'shock'; rabbit.moodTimer = 0.75; rabbit.hop = 0.7;
            events.push({ type: 'clutch_slow', x: b.x, z: b.z });
          }

          // コロの滑空ウィング・フリック＆ドッジボール式「キャッチ→ズサーッ→お返しシュート！」（操作中のみ発動）
          if (rabbit.ability === 'magnet' && state.idleSec < 2.5) {
            b.vz -= 16.0 * subDt;
            b.vx += (PLAY_CX - b.x) * 1.4 * subDt;
          }
          if ((rabbit.catchTimer || 0) > 0 && rabbit.catchBallId === b.id) {
            rabbit.catchTimer = Math.max(0, rabbit.catchTimer - subDt);
            rabbit.z = clamp(rabbit.z + 9.5 * subDt, 4.2, 14.4);
            rabbit.x = clamp(rabbit.x + (rabbit.skidVx || 0) * subDt, -7.4, 5.6);
            b.x = rabbit.x;
            b.z = rabbit.z - 0.65;
            b.vx = 0; b.vz = 0;
            if (rabbit.catchTimer <= 0) {
              rabbit.catchBallId = 0;
              rabbit.bounceCd = 0.55;
              b.vz = -40.0;
              b.vx = clamp((PLAY_CX - rabbit.x) * 1.15 + (Math.random() - 0.5) * 5.0, -13.0, 13.0);
              rabbit.flickFlash = 1.0;
              rabbit.mood = 'kick';
              rabbit.moodTimer = 0.65;
              rabbit.hop = 1.0;
              state.camShake = Math.max(state.camShake, 0.35);
              events.push({ type: 'rabbit_throw', x: rabbit.x, z: rabbit.z, pts: addScore(900) });
              chargeUlt(0.16, events);
            }
            continue;
          }
          var rabHitR = (rabbit.ability === 'giant') ? 2.65 : 1.75;
          if (state.idleSec < 2.5 && rabbit.bounceCd <= 0 && (rabbit.catchTimer || 0) <= 0 && Math.hypot(b.x - rabbit.x, b.z - rabbit.z) < rabHitR) {
            if (b.vz > 5.0 && rabbit.ability !== 'giant' && (state.ultDanceTimer || 0) <= 0) {
              rabbit.catchTimer = 0.28;
              rabbit.catchBallId = b.id;
              rabbit.skidVx = clamp(b.vx * 0.25, -4.0, 4.0);
              rabbit.mood = 'shock';
              rabbit.moodTimer = 0.45;
              b.x = rabbit.x; b.z = rabbit.z - 0.65; b.vx = 0; b.vz = 0;
              events.push({ type: 'rabbit_catch', x: rabbit.x, z: rabbit.z });
              continue;
            } else {
              rabbit.bounceCd = (rabbit.ability === 'giant') ? 0.35 : 0.52;
              b.vz = -Math.max(rabbit.ability === 'giant' ? 32.0 : 24.0, Math.abs(b.vz) * 1.18);
              b.vx += (b.x - rabbit.x) * 7.5 + rabbit.vx * 0.75;
              rabbit.flickFlash = 1.0;
              rabbit.mood = (rabbit.ability === 'giant') ? 'proud' : (Math.abs(rabbit.vx) > 2.2 ? 'flick' : 'wink');
              rabbit.moodTimer = 0.75; rabbit.hop = 1.0;
              events.push({ type: 'rabbit_bounce', giant: rabbit.ability === 'giant', x: rabbit.x, z: rabbit.z, pts: addScore(800) });
            }
          }

          // ボールで直接月見団子を取ってもうさぎアビリティ発動！
          if (mochi.active && Math.hypot(b.x - mochi.x, b.z - mochi.z) < 1.6) {
            mochi.active = false; mochi.spawnTimer = 7.5;
            state.feverGauge = Math.min(1, state.feverGauge + 0.22);
            events.push({ type: 'mochi_grab', x: mochi.x, z: mochi.z, pts: addScore(1500) });
            triggerRabbitAbility(events);
          }

          // 左ハイパー加速レール
          if (b.x < -9.3 && b.z > -18.0 && b.z < 1.0 && b.vz < -5.0 && b.railCd <= 0) {
            b.vz = -52.0; b.vx = 1.5; b.railCd = 0.8;
            state.railFlash = 1.0; state.combo++; state.comboTimer = 3.0;
            events.push({ type: 'hyper_rail', x: -10.2, z: b.z, pts: addScore(1200) });
          }

          // スピナー
          if (Math.hypot(b.x - spinner.x, b.z - spinner.z) < spinner.r && Math.abs(b.vz) > 4.0) {
            spinner.vel = Math.min(24.0, spinner.vel + Math.abs(b.vz) * 0.55);
            spinner.flash = 1.0;
          }

          // モード別専用ギミック①：重力公転（中央重力井戸による軌道カーブ！）
          if (world.mode === 'orbit_well') {
            var gx = PLAY_CX - b.x, gz = -11.5 - b.z;
            var gd = Math.hypot(gx, gz);
            if (gd > 1.8 && gd < 10.5) {
              var gPull = (36.0 / (gd + 1.5)) * subDt;
              b.vx += (gx / gd) * gPull;
              b.vz += (gz / gd) * gPull;
            }
          }

          // モード別専用ギミック②：1対1対戦（月の門番AIパドル＆最上段ゴール門！）
          if (vs.active) {
            if (collideSegment(b, vs.paddleX - vs.paddleHalfW, vs.paddleZ, vs.paddleX + vs.paddleHalfW, vs.paddleZ, 0.85, 22.0)) {
              b.vz = Math.max(24.0, Math.abs(b.vz));
              b.vx += (b.x - vs.paddleX) * 5.0;
              vs.paddleFlash = 1.0;
              state.camShake = Math.max(state.camShake, 0.28);
              events.push({ type: 'vs_block', x: b.x, z: vs.paddleZ });
            }
            // 相手の月ゴール門を突破（z < -28.0 & 中央幅9.0）→ 1点獲得！先取5点で勝利！
            if (b.z < -28.0 && Math.abs(b.x - PLAY_CX) < 4.5 && b.vz < 0) {
              b.z = -27.2;
              b.vz = 22.0;
              vs.playerGoals++;
              vs.goalFlash = 1.0;
              state.shockwave = 0.85;
              state.camShake = 0.7;
              var gPts = addScore(3000);
              if (vs.playerGoals >= 5) {
                var vPts = addScore(15000);
                rabbit.rank = Math.min(2, rabbit.rank + 1);
                rabbit.mood = 'fever'; rabbit.moodTimer = 2.2; rabbit.hop = 1.0;
                events.push({ type: 'vs_victory', pts: vPts, x: PLAY_CX, z: -26.0 });
                spawnMultiballs(3, events);
                nextWorld(events);
              } else {
                events.push({ type: 'vs_goal', p: vs.playerGoals, m: vs.moonGoals, pts: gPts, x: b.x, z: -28.0 });
              }
            }
          }

          // モード別専用ギミック③：月塔ブレイク（12連クリスタルブロック崩し！）
          if (world.mode === 'tower_break' && bricks.length > 0) {
            var remBricks = 0;
            for (var bk = 0; bk < bricks.length; bk++) {
              var brk = bricks[bk];
              if (!brk.alive) continue;
              var dxK = b.x - brk.x, dzK = b.z - brk.z;
              if (Math.abs(dxK) < brk.hw + BALL_R && Math.abs(dzK) < brk.hh + BALL_R) {
                brk.alive = false;
                if (Math.abs(dxK / brk.hw) > Math.abs(dzK / brk.hh)) b.vx = (dxK > 0 ? 1 : -1) * Math.max(16.0, Math.abs(b.vx));
                else b.vz = (dzK > 0 ? 1 : -1) * Math.max(18.0, Math.abs(b.vz));
                state.combo++; state.comboTimer = 3.0;
                state.feverGauge = Math.min(1, state.feverGauge + 0.09);
                state.camShake = Math.max(state.camShake, 0.28);
                events.push({ type: 'brick_break', x: brk.x, z: brk.z, pts: addScore(1200), row: brk.row });
                continue;
              }
              remBricks++;
            }
            if (remBricks === 0) {
              var tcPts = addScore(12000);
              events.push({ type: 'tower_collapse', pts: tcPts, x: PLAY_CX, z: -19.5 });
              damageCore(core.hp, events);
            }
          }

          // モード別専用ギミック④：旋風テーブル（周期的な横風がボール軌道を湾曲！）
          if (wind.active && b.z > -26.0 && b.z < 12.0) {
            b.vx += wind.force * subDt;
          }

          // モード別専用ギミック⑤：回転バリア門（外翼は反発、中央ゲート突破でブースト＋コアダメージ！）
          if (gate.active) {
            var gc = Math.cos(gate.ang), gs = Math.sin(gate.ang);
            collideSegment(b, gate.x + gc * 2.4, gate.z + gs * 2.4, gate.x + gc * 6.0, gate.z + gs * 6.0, 0.85, 19.0);
            collideSegment(b, gate.x - gc * 2.4, gate.z - gs * 2.4, gate.x - gc * 6.0, gate.z - gs * 6.0, 0.85, 19.0);
            if (gate.cd <= 0 && Math.hypot(b.x - gate.x, b.z - gate.z) < 2.15) {
              gate.cd = 0.65;
              gate.flash = 1.0;
              b.vz = -Math.max(30.0, Math.abs(b.vz) * 1.25);
              state.combo++; state.comboTimer = 3.0;
              state.shockwave = Math.max(state.shockwave, 0.55);
              events.push({ type: 'gate_boost', x: gate.x, z: gate.z, pts: addScore(2500) });
              damageCore(1, events);
            }
          }

          // CODEX tsukimori.cast.v1：ルノの三日月リング通過（球は奪わず得点チャンス！）＆ヤクモ弱点ひし形命中！
          if (cast.luno.phase === 'action' && cast.luno.cd <= 0 && Math.hypot(b.x - cast.luno.x, b.z - cast.luno.z) < cast.luno.r) {
            cast.luno.cd = 0.85;
            cast.luno.flash = 1.0;
            state.combo++; state.comboTimer = 3.2;
            state.feverGauge = Math.min(1, state.feverGauge + 0.14);
            events.push({ type: 'luno_ring', x: cast.luno.x, z: cast.luno.z, pts: addScore(2500) });
          }
          if (cast.yakumo.open && cast.yakumo.cd <= 0 && Math.hypot(b.x - vs.paddleX, b.z - vs.paddleZ) < 2.2) {
            cast.yakumo.cd = 1.1;
            cast.yakumo.flash = 1.0;
            vs.goalFlash = 1.0;
            state.hitStop = 0.022;
            state.shockwave = 0.8;
            events.push({ type: 'yakumo_weak', x: vs.paddleX, z: vs.paddleZ, pts: addScore(4000) });
          }

          // 8〜10連ポップバンパー
          for (var k = 0; k < bumpers.length; k++) {
            var bmp = bumpers[k];
            var dxB = b.x - bmp.x, dzB = b.z - bmp.z;
            var distB = Math.hypot(dxB, dzB), sumR = BALL_R + bmp.r;
            if (distB < sumR && distB > 1e-5) {
              var nxB = dxB / distB, nzB = dzB / distB;
              b.x = bmp.x + nxB * sumR; b.z = bmp.z + nzB * sumR;
              var kick = 25.0 + (state.feverTimer > 0 ? 4.5 : 0);
              b.vx = nxB * kick; b.vz = nzB * kick;
              bmp.flash = 1.0; state.combo++; state.comboTimer = 2.8;
              state.feverGauge = Math.min(1, state.feverGauge + 0.075);
              state.shockwave = Math.max(state.shockwave, 0.35);
              state.camShake = Math.max(state.camShake, 0.25);
              events.push({ type: 'bumper', id: bmp.id, x: bmp.x, z: bmp.z, col: bmp.col, pts: addScore(bmp.pts), combo: state.combo });
              if (state.feverGauge >= 1.0) { state.feverGauge = 0; spawnMultiballs(2, events); }
            }
          }

          // 6ドロップターゲット全消し → 月光コアへ大ダメージ＋SUPER MULTIBALL！
          var allDown = true;
          for (var t = 0; t < targets.length; t++) {
            var tg = targets[t];
            if (tg.up) {
              var dxT = b.x - tg.x, dzT = b.z - tg.z;
              var distT = Math.hypot(dxT, dzT);
              if (distT < BALL_R + tg.r && distT > 1e-5) {
                var nxT = dxT / distT, nzT = dzT / distT;
                b.x = tg.x + nxT * (BALL_R + tg.r); b.z = tg.z + nzT * (BALL_R + tg.r);
                b.vx = nxT * 19.0; b.vz = nzT * 19.0;
                tg.up = false; tg.flash = 1.0; state.combo++; state.comboTimer = 3.0;
                state.feverGauge = Math.min(1, state.feverGauge + 0.14);
                state.camShake = Math.max(state.camShake, 0.32);
                var downCnt = 0;
                for (var dc = 0; dc < targets.length; dc++) if (!targets[dc].up) downCnt++;
                events.push({ type: 'target', id: tg.id, x: tg.x, z: tg.z, pts: addScore(1000), downCount: downCnt, total: targets.length });
              }
            }
            if (tg.up) allDown = false;
          }
          if (allDown) {
            for (var tr = 0; tr < targets.length; tr++) { targets[tr].up = true; targets[tr].flash = 1.0; }
            events.push({ type: 'bank_clear', pts: addScore(6000), x: PLAY_CX, z: -10.0 });
            damageCore(core.hp, events); // 全消しで一撃 LUNAR BREAK → 次の月世界へ！
          }

          // 上段 M・O・N ロールオーバー3ゲート（全部点灯で倍率アップ＋センターバンパー全回復＋フィーバー加速！）
          var roAllLit = true;
          for (var ri = 0; ri < rollovers.length; ri++) {
            var ro = rollovers[ri];
            if (ro.cd <= 0 && Math.hypot(b.x - ro.x, b.z - ro.z) < ro.r) {
              ro.cd = 0.75;
              ro.lit = true;
              ro.flash = 1.0;
              state.combo++; state.comboTimer = 3.0;
              state.feverGauge = Math.min(1, state.feverGauge + 0.12);
              events.push({ type: 'rollover', label: ro.label, x: ro.x, z: ro.z, pts: addScore(800) });
            }
            if (!ro.lit) roAllLit = false;
          }
          if (roAllLit) {
            for (var rj = 0; rj < rollovers.length; rj++) { rollovers[rj].lit = false; rollovers[rj].flash = 1.0; }
            state.multiplier = Math.min(4, (state.multiplier || 1) + 1);
            savePost.shield = savePost.maxShield; savePost.regenCd = 0; savePost.flash = 1.0;
            state.feverGauge = Math.min(1, state.feverGauge + 0.35);
            state.shockwave = Math.max(state.shockwave, 0.7);
            events.push({ type: 'rollover_clear', mult: state.multiplier, pts: addScore(4000), x: PLAY_CX, z: -23.8 });
          }

          // 右上・星のミステリー穴（ワープ＆ミステリーボーナス＋センターバンパー回復！）
          if (Math.hypot(b.x - portalA.x, b.z - portalA.z) < portalA.r) {
            portalA.flash = 1.0; vortex.flash = 1.0;
            b.x = vortex.x; b.z = vortex.z; b.vortexHold = 0.44; b.vx = 0; b.vz = 0;
            savePost.shield = savePost.maxShield; savePost.regenCd = 0; savePost.flash = 1.0;
            state.hitStop = 0.032;
            state.feverGauge = Math.min(1, state.feverGauge + 0.25);
            events.push({ type: 'warp_portal', pts: addScore(3000), x: portalA.x, z: portalA.z, tx: vortex.x, tz: vortex.z });
            damageCore(1, events);
            continue;
          }
          // 最上部・月のシンクホール（吸い込みロック → キャノン射出 → 2回目でマルチボールフィーバー！）
          if (Math.hypot(b.x - vortex.x, b.z - vortex.z) < vortex.r && b.vz < 14.0) {
            b.vortexHold = 0.54; b.vx = 0; b.vz = 0; vortex.flash = 1.0;
            state.hitStop = 0.028;
            events.push({ type: 'vortex_in', x: vortex.x, z: vortex.z, nextLock: (state.vortexLocks % 2) + 1 });
            damageCore(1, events);
          }

          // フリッパー間の「安心センターバンパー」（3段シールド付き・落ちない安心感＆痛快バウンス！）
          if (savePost.active) {
            var dxP = b.x - savePost.x, dzP = b.z - savePost.z;
            var distP = Math.hypot(dxP, dzP), minP = BALL_R + savePost.r;
            if (distP < minP && distP > 1e-5) {
              var nxP = dxP / distP, nzP = dzP / distP;
              b.x = savePost.x + nxP * minP; b.z = savePost.z + nzP * minP;
              b.vx = nxP * 15.0 + (Math.random() - 0.5) * 4.0;
              b.vz = -Math.max(27.5, Math.abs(b.vz) * 1.18);
              savePost.flash = 1.0;
              if (state.feverTimer <= 0 && state.ballSaveTimer <= 0 && savePost.shield > 0) {
                savePost.shield--;
                if (savePost.shield <= 0) savePost.regenCd = 4.5;
              }
              state.camShake = Math.max(state.camShake, 0.24);
              events.push({ type: 'post_save', shield: savePost.shield, pts: addScore(500), x: savePost.x, z: savePost.z });
            }
          }

          for (var sl = 0; sl < slingshots.length; sl++) {
            var sg = slingshots[sl];
            if (collideSegment(b, sg.ax, sg.az, sg.bx, sg.bz, 0.82, 18.5)) {
              sg.flash = 1.0; state.combo++; state.comboTimer = 2.6; state.camShake = Math.max(state.camShake, 0.22);
              events.push({ type: 'slingshot', x: (sg.ax + sg.bx) * 0.5, z: (sg.az + sg.bz) * 0.5, pts: addScore(400) });
            }
          }
          for (var g = 0; g < guides.length; g++) collideSegment(b, guides[g].ax, guides[g].az, guides[g].bx, guides[g].bz, 0.45, 0);
          collideFlipper(b, flippers.left, events);
          collideFlipper(b, flippers.right, events);
          collideFlipper(b, flippers.upper, events);

          // 必殺技5秒間「自動反射ムーンガード」：こちら側へ落ちてきた玉を敵陣営（上段）へ自動で超高速反射！
          if ((state.ultGuardTimer || 0) > 0 && state.idleSec < 4.0 && !b.inLane && b.z > 15.8 && b.vz > 0) {
            b.z = 15.6;
            b.vz = -Math.max(40.0, Math.abs(b.vz) * 1.35);
            b.vx = clamp((PLAY_CX - b.x) * 1.4 + (Math.random() - 0.5) * 6.0, -14.0, 14.0);
            state.shockwave = Math.max(state.shockwave, 0.45);
            events.push({ type: 'ult_guard_reflect', x: b.x, z: 15.8, pts: addScore(400) });
          }
        }

        for (var a = 0; a < state.balls.length; a++) {
          for (var c = a + 1; c < state.balls.length; c++) {
            var b1 = state.balls[a], b2 = state.balls[c];
            if (b1.inLane || b2.inLane || b1.vortexHold > 0 || b2.vortexHold > 0) continue;
            var ddx = b2.x - b1.x, ddz = b2.z - b1.z, dd = Math.hypot(ddx, ddz), minB = BALL_R * 2.0;
            if (dd < minB && dd > 1e-5) {
              var nx2 = ddx / dd, nz2 = ddz / dd, pen = (minB - dd) * 0.5;
              b1.x -= nx2 * pen; b1.z -= nz2 * pen; b2.x += nx2 * pen; b2.z += nz2 * pen;
              var rvn = (b2.vx - b1.vx) * nx2 + (b2.vz - b1.vz) * nz2;
              if (rvn < 0) { var j = -0.92 * rvn; b1.vx -= j * nx2; b1.vz -= j * nz2; b2.vx += j * nx2; b2.vz += j * nz2; }
            }
          }
        }
      }

      // ヒット＆コンボで盤面の月光必殺ゲージが自動的に溜まる！満タンで自動発動！
      for (var ei = 0; ei < events.length; ei++) {
        var evType = events[ei].type;
        if (evType === 'bumper' || evType === 'slingshot' || evType === 'brick_break') chargeUlt(0.08, events);
        else if (evType === 'target' || evType === 'perfect_flip' || evType === 'luno_ring' || evType === 'sky_ramp') chargeUlt(0.14, events);
        else if (evType === 'core_hit' || evType === 'vs_goal' || evType === 'yakumo_weak') chargeUlt(0.22, events);
      }

      for (var d = state.balls.length - 1; d >= 0; d--) {
        if (state.balls[d].z > 20.6) {
          state.balls.splice(d, 1);
          if (state.balls.length === 0) {
            if (state.ballSaveTimer > 0 && state.idleSec < 4.0) {
              spawnBallInLane(); launchPlunger(0.95, events);
              events.push({ type: 'ball_saved', x: PLAY_CX, z: 13.0 });
            } else if (vs.active && state.idleSec < 4.0) {
              vs.moonGoals++;
              state.combo = 0;
              events.push({ type: 'vs_concede', p: vs.playerGoals, m: vs.moonGoals, x: PLAY_CX, z: 15.0 });
              if (vs.moonGoals >= 5) {
                vs.playerGoals = 0; vs.moonGoals = 0;
                state.ballsLeft--;
                if (state.ballsLeft <= 0) {
                  state.gameOver = true;
                  events.push({ type: 'game_over', score: state.score });
                } else {
                  spawnBallInLane();
                  events.push({ type: 'ball_lost', ballsLeft: state.ballsLeft });
                }
              } else {
                spawnBallInLane();
              }
            } else {
              state.ballsLeft--; state.combo = 0;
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
          ballsOut.push({ x: b.x, z: b.z, elev: b.elev || 0, hue: b.hue, speed: Math.hypot(b.vx, b.vz) });
          if (!b.inLane && b.z > maxZ) maxZ = b.z;
        }
        focusZ = maxZ > -31.0 ? clamp(maxZ, -22.0, 12.0) : 6.0;
      }
      return {
        time: state.time,
        world: world,
        mode: world.mode,
        balls: ballsOut,
        bumpers: bumpers,
        targets: targets,
        slingshots: slingshots,
        vortex: vortex,
        portalA: portalA,
        spinner: spinner,
        savePost: savePost,
        rollovers: rollovers,
        multiplier: state.multiplier,
        flippers: flippers,
        rabbit: rabbit,
        mochi: mochi,
        core: core,
        vs: vs,
        wind: wind,
        gate: gate,
        cast: cast,
        bricks: bricks,
        fever: state.feverTimer > 0 ? 1.0 : 0.0,
        feverGauge: state.feverGauge,
        ultGauge: state.ultGauge || 0,
        ultDance: state.ultDanceTimer || 0,
        ultGuard: state.ultGuardTimer || 0,
        moonCharge: state.moonCharge,
        slowMo: state.slowMo,
        plungerCharge: state.plungerCharge,
        gravTilt: state.gravTilt,
        railFlash: state.railFlash,
        shockwave: state.shockwave,
        camShake: state.camShake,
        zoomPulse: state.zoomPulse || 0,
        combo: state.combo || 0,
        focusZ: focusZ,
        ballInLane: state.balls.some(function (b) { return b.inLane; })
      };
    }

    resetGame();

    return {
      state: state,
      setWorld: setWorld,
      nextWorld: nextWorld,
      resetGame: resetGame,
      step: step,
      launchPlunger: launchPlunger,
      nudge: nudge,
      getRenderState: getRenderState
    };
  }

  return { createPinball: createPinball, BALL_R: BALL_R };
}));
