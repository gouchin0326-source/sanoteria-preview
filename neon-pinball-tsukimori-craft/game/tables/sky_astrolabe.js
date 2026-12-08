(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../core/save_collection.js'));
  else root.TsukimoriTableSky = factory(root.TsukimoriCraftSave);
}(typeof globalThis === 'object' ? globalThis : this, function (SaveMod) {
  'use strict';

  // [C08/F-12] 4号台『天空の星時計・飛行船 スカイ・アストロラーベ』専用物理モジュール（pinball_core.js 完全準拠）
  // 固有ギミック4種：
  //  1) 右外周・上昇気流ジェットストリーム（黄金の気流ダクトで頂上へ急上昇）
  //  2) 中央・回転黄金アストロラーベ星環（接線スイング加速＋3周で星屑マルチボール）
  //  3) 3連星灯台ドロップターゲット → 3Dソーラー・スターキャノン起動＆狙い撃ち発射
  //  4) 3連雲海バリア → 巨大天空飛空艇ボス『アルカディア号』戦

  var PLAY_CX = -0.9;

  var WORLD_PRESET = {
    id: 'sky_astrolabe',
    name: '4号台：天空の星時計 スカイ・アストロラーベ',
    skyA: [0.03, 0.08, 0.22],
    skyB: [0.08, 0.19, 0.42],
    moonCol: [0.64, 0.92, 1.0],
    railCol: [1.0, 0.84, 0.36],
    glassCol: [0.06, 0.14, 0.28],
    eclipse: 0.0,
    pattern: 3
  };

  // 天空バンパー配置（全隙間 >= 2.65 で挟まりゼロ保証）
  var BUMPERS = [
    [-4.0, -21.4, 1.24, [0.46, 0.90, 1.00], 650],
    [ 2.2, -21.4, 1.24, [1.00, 0.84, 0.34], 650],
    [-0.9, -17.3, 1.30, [0.58, 1.00, 0.86], 900],
    [-6.5, -10.6, 1.10, [0.80, 0.66, 1.00], 520],
    [ 4.9, -10.6, 1.10, [1.00, 0.68, 0.38], 520]
  ];

  // 4号台専用キャビネット配色パレット（天球サファイア＆黄金 / 夕焼け飛行船・琥珀 / オーロラ白銀 / 極光ロイヤル）
  var PALETTES = [
    { a: [0.03, 0.08, 0.22], b: [0.08, 0.19, 0.42], acc: [0.46, 0.90, 1.00], frame: [0.22, 0.14, 0.06], metal: [1.00, 0.84, 0.36] },
    { a: [0.14, 0.06, 0.12], b: [0.28, 0.12, 0.18], acc: [1.00, 0.74, 0.32], frame: [0.26, 0.10, 0.06], metal: [0.98, 0.78, 0.34] },
    { a: [0.04, 0.12, 0.16], b: [0.10, 0.24, 0.30], acc: [0.54, 1.00, 0.84], frame: [0.70, 0.76, 0.84], metal: [0.88, 0.92, 1.00] },
    { a: [0.07, 0.04, 0.18], b: [0.18, 0.10, 0.38], acc: [1.00, 0.86, 0.42], frame: [0.52, 0.38, 0.14], metal: [1.00, 0.90, 0.44] }
  ];

  function createTable(core) {
    var ITEMS = (SaveMod && SaveMod.TREASURE_ITEMS) || [];
    function pickItem() {
      if (!ITEMS.length) return [{ id: 'sky_compass', name: '天空の黄金羅針盤', rarity: 'sr', label: 'SR', icon: '✨' }];
      var idx = Math.floor((core && core.rand ? core.rand() : Math.random()) * ITEMS.length) % ITEMS.length;
      return [ITEMS[idx]];
    }

    var st = {
      id: 'sky_astrolabe',
      cabinetTheme: 0,
      shards: 0,
      relicPool: 2200,
      altarHits: 0,
      moonClock: { hour: 0, displayHour: 0, midnightTimer: 0, midnightCount: 0 },
      wizard: { active: false, timer: 0, count: 0, jewelsCompleted: 0 },
      gate: { hp: 3, maxHp: 3, broken: false, flash: 0, cd: 0, x: PLAY_CX, z: -12.6 },
      boss: { active: false, hp: 5, maxHp: 5, level: 1, defeated: 0, shieldAng: 0, x: PLAY_CX, z: -10.2, flash: 0, cd: 0 },
      cannon: { active: false, angle: -Math.PI * 0.5, dir: 1, timer: 0, ballId: null, x: PLAY_CX, z: -4.2, flash: 0 },
      hurryUp: { active: false, value: 1600, maxValue: 1600, timer: 0, x: PLAY_CX, z: -19.8, flash: 0 },
      updraft: { flash: 0, cd: 0, count: 0 },
      astrolabe: { angle: 0, orbits: 0, cd: 0, flash: 0 },
      gi: { level: 1.0, showTimer: 0, phase: 0 },
      rollovers: { lanes: [false, true, false], xs: [-3.2, PLAY_CX, 1.4], z: -27.8, cds: [0, 0, 0], skillWindow: 0, skillTarget: 1 },
      kickback: { x: -10.55, z: 12.6, lit: true, cd: 0, flash: 0 },
      lockHole: { x: -6.5, z: -23.8, r: 1.55, lit: true, locked: 0, holdTimer: 0, holdBallId: null, flash: 0 },
      doors: { angle: 0, angleVel: 0, targetAngle: 0, openTimer: 0, openQueue: 0, pauseTimer: 0 },
      dropTargets: [
        { id: 0, x: -11.4, z: -8.8, r: 1.05, down: false, flash: 0 },
        { id: 1, x: -11.4, z: -5.4, r: 1.05, down: false, flash: 0 },
        { id: 2, x: -11.4, z: -2.0, r: 1.05, down: false, flash: 0 }
      ],
      spinner: { x: -7.8, z: -2.6, r: 1.45, angle: 0, vel: 0, acc: 0, flash: 0, cd: 0 },
      crossRamp: { entryX: -9.0, entryZ: -17.6, entryR: 1.65, flash: 0, activeBallId: null },
      magnet: { x: PLAY_CX, z: -26.4, r: 1.95, armed: true, holdTimer: 0, holdBallId: null, cd: 0, flash: 0 },
      captiveBall: { x: -7.6, z: 0.6, vz: 0, minZ: -1.5, maxZ: 0.7, flash: 0, hits: 0, cd: 0 },
      orrery: { x: PLAY_CX, z: -4.8, angle: 0, vel: 1.6, flash: 0, cd: 0 },
      jewels: [
        { x: -10.8, z: 1.0, lit: false, flash: 0, cd: 0 },
        { x: -10.8, z: 2.8, lit: false, flash: 0, cd: 0 },
        { x: -10.8, z: 4.6, lit: false, flash: 0, cd: 0 },
        { x:   9.0, z: 1.0, lit: false, flash: 0, cd: 0 },
        { x:   9.0, z: 2.8, lit: false, flash: 0, cd: 0 },
        { x:   9.0, z: 4.6, lit: false, flash: 0, cd: 0 }
      ],
      keyholes: [
        { id: 'L1', x: -8.2, z: -15.4, r: 1.38, opens: 1, cd: 0, flash: 0 },
        { id: 'R1', x:  6.4, z: -15.4, r: 1.38, opens: 1, cd: 0, flash: 0 }
      ],
      workshop: { phase: 'idle', seesawAngle: 0, gearAngle: 0, ballPos: null, altarNear: false },
      treasureShelf: { active: false, phase: 'idle' },
      quest: { active: false, step: 0, maxSteps: 0, shardsEarned: 0, grade: 'bronze' },
      chanceTime: { active: false, spotlight: 0, focusX: PLAY_CX, focusZ: -4.8 }
    };

    function awardShards(n, big, events) {
      var mult = (core && core.state && core.state.gears && core.state.gears.jewel_overdrive) ? 1.5 : 1.0;
      var amt = Math.round(n * mult);
      st.shards += amt;
      if (core && core.addScore) core.addScore(amt * 120);
      if (events) events.push({ type: 'shard_burst', shards: amt, big: !!big, x: PLAY_CX, z: -6.0 });
    }

    function advanceStarClock(hrs, events) {
      st.moonClock.hour += hrs;
      st.moonClock.displayHour = st.moonClock.hour % 12;
      if (st.moonClock.hour >= 12) {
        st.moonClock.hour -= 12;
        st.moonClock.midnightCount++;
        st.wizard.active = true;
        st.wizard.timer = 22.0;
        st.wizard.count++;
        if (core && core.spawnExtraBall) core.spawnExtraBall(PLAY_CX, -6.5, 11.0, -24.0);
        awardShards(450, true, events);
        if (events) events.push({ type: 'wizard_mode', x: PLAY_CX, z: -6.5 });
      }
    }

    function loadStarCannon(b, events) {
      if (st.cannon.active) return;
      st.cannon.active = true;
      st.cannon.timer = 6.5;
      st.cannon.angle = -Math.PI * 0.5;
      st.cannon.dir = 1;
      st.cannon.ballId = b ? b.id : null;
      st.cannon.flash = 1.0;
      if (b) { b.x = st.cannon.x; b.z = st.cannon.z; b.vx = 0; b.vz = 0; b.elev = 0.6; }
      if (events) events.push({ type: 'cannon_load', x: st.cannon.x, z: st.cannon.z });
    }

    function fireCannon(events) {
      if (!st.cannon.active) return false;
      var ang = st.cannon.angle;
      var balls = (core && core.state && core.state.balls) || [];
      for (var i = 0; i < balls.length; i++) {
        if (balls[i].id === st.cannon.ballId || i === 0) {
          balls[i].x = st.cannon.x + Math.cos(ang) * 2.2;
          balls[i].z = st.cannon.z + Math.sin(ang) * 2.2;
          balls[i].vx = Math.cos(ang) * 46.0;
          balls[i].vz = Math.sin(ang) * 46.0;
          balls[i].elev = 0.25;
          break;
        }
      }
      st.cannon.active = false;
      st.cannon.ballId = null;
      st.cannon.flash = 1.0;
      if (core && core.state) core.state.camShake = Math.max(core.state.camShake || 0, 0.55);
      if (events) events.push({ type: 'cannon_fire', angle: ang, x: st.cannon.x, z: st.cannon.z });
      return true;
    }

    function reset() {
      st.shards = 0; st.altarHits = 0;
      st.moonClock.hour = 0; st.moonClock.displayHour = 0; st.moonClock.midnightTimer = 0;
      st.wizard.active = false; st.wizard.timer = 0;
      st.gate.hp = 3; st.gate.maxHp = 3; st.gate.broken = false; st.gate.flash = 0; st.gate.cd = 0;
      st.boss.active = false; st.boss.hp = 5; st.boss.maxHp = 5; st.boss.level = 1; st.boss.defeated = 0; st.boss.flash = 0; st.boss.cd = 0;
      st.cannon.active = false; st.cannon.timer = 0; st.cannon.ballId = null; st.cannon.flash = 0;
      st.hurryUp.active = false; st.hurryUp.timer = 0;
      st.updraft.flash = 0; st.updraft.cd = 0; st.updraft.count = 0;
      st.astrolabe.angle = 0; st.astrolabe.orbits = 0; st.astrolabe.cd = 0; st.astrolabe.flash = 0;
      st.kickback.lit = true; st.kickback.flash = 0;
      st.rollovers.lanes = [false, true, false]; st.rollovers.skillWindow = 0;
      for (var d = 0; d < st.dropTargets.length; d++) { st.dropTargets[d].down = false; st.dropTargets[d].flash = 0; }
    }

    function onLaunch(events) {
      st.rollovers.skillWindow = 4.5;
      st.rollovers.skillTarget = 1;
      if (events) events.push({ type: 'clock_advance', hour: st.moonClock.displayHour });
    }

    function onFlipper(side) {
      var l = st.rollovers.lanes;
      if (side === 'right') st.rollovers.lanes = [l[2], l[0], l[1]];
      else st.rollovers.lanes = [l[1], l[2], l[0]];
    }

    function onBumperHit(b, bp, events) {
      awardShards(12, false, events);
      advanceStarClock(0.35, events);
    }

    function step(dt, events) {
      st.astrolabe.angle = (st.astrolabe.angle + dt * 1.55) % (Math.PI * 2);
      st.orrery.angle = st.astrolabe.angle;
      st.workshop.gearAngle = st.astrolabe.angle;
      st.boss.shieldAng = (st.boss.shieldAng + dt * 2.1) % (Math.PI * 2);
      if (st.updraft.flash > 0) st.updraft.flash = Math.max(0, st.updraft.flash - dt * 2.4);
      if (st.updraft.cd > 0) st.updraft.cd = Math.max(0, st.updraft.cd - dt);
      if (st.astrolabe.cd > 0) st.astrolabe.cd = Math.max(0, st.astrolabe.cd - dt);
      if (st.astrolabe.flash > 0) st.astrolabe.flash = Math.max(0, st.astrolabe.flash - dt * 2.5);
      if (st.gate.flash > 0) st.gate.flash = Math.max(0, st.gate.flash - dt * 2.8);
      if (st.gate.cd > 0) st.gate.cd = Math.max(0, st.gate.cd - dt);
      if (st.boss.flash > 0) st.boss.flash = Math.max(0, st.boss.flash - dt * 2.8);
      if (st.boss.cd > 0) st.boss.cd = Math.max(0, st.boss.cd - dt);
      if (st.kickback.flash > 0) st.kickback.flash = Math.max(0, st.kickback.flash - dt * 2.5);
      if (st.rollovers.skillWindow > 0) st.rollovers.skillWindow = Math.max(0, st.rollovers.skillWindow - dt);
      if (st.wizard.active) {
        st.wizard.timer -= dt;
        if (st.wizard.timer <= 0) st.wizard.active = false;
      }
      if (st.cannon.active) {
        st.cannon.timer -= dt;
        st.cannon.angle += st.cannon.dir * dt * 2.4;
        if (st.cannon.angle > -0.35) { st.cannon.angle = -0.35; st.cannon.dir = -1; }
        if (st.cannon.angle < -Math.PI + 0.35) { st.cannon.angle = -Math.PI + 0.35; st.cannon.dir = 1; }
        var balls = (core && core.state && core.state.balls) || [];
        for (var i = 0; i < balls.length; i++) {
          if (balls[i].id === st.cannon.ballId) {
            balls[i].x = st.cannon.x; balls[i].z = st.cannon.z; balls[i].vx = 0; balls[i].vz = 0;
          }
        }
        if (st.cannon.timer <= 0) fireCannon(events);
      }
    }

    function onBallSubstep(b, subDt, events) {
      if (!b || b.inLane) return;
      if (st.cannon.active && b.id === st.cannon.ballId) return;

      // ① 右外周：上昇気流ジェット・ストリーム（x in [6.8, 9.6], z in [-15.5, 6.0]）
      if (b.x > 6.8 && b.x < 9.6 && b.z > -15.5 && b.z < 6.0 && b.vz < 10.0) {
        b.vz -= 68.0 * subDt;
        if (b.vz < -38.0) b.vz = -38.0;
        if (st.updraft.cd <= 0) {
          st.updraft.cd = 0.65;
          st.updraft.flash = 1.0;
          st.updraft.count++;
          awardShards(25, false, events);
          if (events) events.push({ type: 'sky_updraft', x: b.x, z: b.z });
        }
      }

      // ② 中央：回転黄金アストロラーベ星環（PLAY_CX, -4.8）
      var adx = b.x - PLAY_CX, adz = b.z - (-4.8);
      var ad = Math.hypot(adx, adz);
      if (ad > 1.1 && ad < 3.3) {
        var tx = -adz / ad, tz = adx / ad;
        b.vx += tx * 15.0 * subDt;
        b.vz += tz * 15.0 * subDt;
        if (st.astrolabe.cd <= 0) {
          st.astrolabe.cd = 0.85;
          st.astrolabe.flash = 1.0;
          st.astrolabe.orbits++;
          awardShards(30, false, events);
          if (events) events.push({ type: 'astrolabe_orbit', count: st.astrolabe.orbits, x: PLAY_CX, z: -4.8 });
          if (st.astrolabe.orbits >= 3) {
            st.astrolabe.orbits = 0;
            st.altarHits++;
            awardShards(180, true, events);
            if (core && core.spawnExtraBall) core.spawnExtraBall(PLAY_CX, -6.5, -13.0, -24.0);
            if (events) events.push({ type: 'multiball_start', x: PLAY_CX, z: -4.8 });
          }
        }
      }

      // ③ 左壁：3連星灯台ドロップターゲット → 3Dソーラー・スターキャノン起動！
      var allDown = true;
      for (var d = 0; d < st.dropTargets.length; d++) {
        var dtg = st.dropTargets[d];
        if (!dtg.down && Math.hypot(b.x - dtg.x, b.z - dtg.z) < 1.55) {
          dtg.down = true; dtg.flash = 1.0;
          b.vx = Math.abs(b.vx) * 0.85 + 9.0;
          awardShards(35, false, events);
          if (events) events.push({ type: 'drop_target', idx: d, x: dtg.x, z: dtg.z });
        }
        if (!dtg.down) allDown = false;
      }
      if (allDown) {
        for (var dr = 0; dr < st.dropTargets.length; dr++) st.dropTargets[dr].down = false;
        awardShards(120, true, events);
        loadStarCannon(b, events);
      }

      // ④ 3連雲海バリア（gate）→ 巨大天空飛空艇ボス『アルカディア号』
      if (!st.gate.broken && st.gate.cd <= 0 && Math.abs(b.x - st.gate.x) < 2.8 && Math.abs(b.z - st.gate.z) < 1.25) {
        st.gate.cd = 0.30;
        st.gate.flash = 1.0;
        var dmg = (core && core.state && core.state.element === 1 ? 2 : 1) + (core && core.state && core.state.gears && core.state.gears.flame_breaker ? 1 : 0);
        st.gate.hp = Math.max(0, st.gate.hp - dmg);
        b.vz = Math.abs(b.vz) * 0.85 + 14.0;
        if (core && core.addScore) core.addScore(22000);
        if (st.gate.hp <= 0) {
          st.gate.broken = true;
          st.boss.active = true;
          st.boss.maxHp = 5 + (st.boss.level - 1) * 2;
          st.boss.hp = st.boss.maxHp;
          st.boss.cd = 0.55;
          st.boss.flash = 1.0;
          if (core && core.state) core.state.camShake = Math.max(core.state.camShake || 0, 0.68);
          if (events) events.push({ type: 'gate_break', bossLevel: st.boss.level, x: st.gate.x, z: st.gate.z });
        } else {
          if (events) events.push({ type: 'gate_hit', hp: st.gate.hp, maxHp: st.gate.maxHp, x: st.gate.x, z: st.gate.z });
        }
      }

      if (st.boss.active && st.boss.cd <= 0 && Math.hypot(b.x - st.boss.x, b.z - st.boss.z) < 2.45) {
        st.boss.cd = 0.30;
        st.boss.flash = 1.0;
        var bDmg = (core && core.state && core.state.element === 1 ? 2 : 1) + (core && core.state && core.state.gears && core.state.gears.flame_breaker ? 1 : 0);
        st.boss.hp = Math.max(0, st.boss.hp - bDmg);
        var bdx = b.x - st.boss.x, bdz = b.z - st.boss.z, bd = Math.hypot(bdx, bdz) || 1;
        b.vx = (bdx / bd) * 29.0; b.vz = (bdz / bd) * 29.0;
        if (core && core.addScore) core.addScore(60000);
        if (core && core.state) core.state.camShake = Math.max(core.state.camShake || 0, 0.52);
        if (st.boss.hp <= 0) {
          var defeatedLv = st.boss.level;
          st.boss.active = false;
          st.boss.defeated++;
          st.boss.level++;
          st.gate.broken = false;
          st.gate.hp = 3;
          if (core && core.state) { core.state.slowMo = 0.45; core.state.camShake = 0.88; }
          if (core && core.addScore) core.addScore(350000);
          awardShards(550, true, events);
          if (core && core.spawnExtraBall) core.spawnExtraBall(PLAY_CX, -7.5, -14.0, -22.0);
          if (events) events.push({ type: 'boss_defeat', level: defeatedLv, pts: 350000, x: st.boss.x, z: st.boss.z });
          if (events) events.push({ type: 'chest_open', grade: 'gold', items: pickItem() });
        } else {
          if (events) events.push({ type: 'boss_hit', hp: st.boss.hp, maxHp: st.boss.maxHp, level: st.boss.level, x: st.boss.x, z: st.boss.z });
        }
      }

      // ⑤ 左アウトレーン救済キックバック
      if (st.kickback.lit && b.x < -9.5 && b.z > 11.4 && b.vz > 0) {
        b.vz = -48.0; b.vx = 4.5;
        st.kickback.lit = false; st.kickback.flash = 1.0;
        if (events) events.push({ type: 'kickback_save', x: b.x, z: b.z });
      }

      // ⑥ 上部3連ロールオーバー（天・星・風）
      if (Math.abs(b.z - st.rollovers.z) < 0.9) {
        for (var r = 0; r < 3; r++) {
          if (Math.abs(b.x - st.rollovers.xs[r]) < 0.9 && st.rollovers.cds[r] <= 0) {
            st.rollovers.cds[r] = 0.7;
            st.rollovers.lanes[r] = true;
            if (st.rollovers.skillWindow > 0 && r === st.rollovers.skillTarget) {
              st.rollovers.skillWindow = 0;
              awardShards(280, true, events);
              if (events) events.push({ type: 'skill_shot', x: b.x, z: b.z });
            } else {
              if (events) events.push({ type: 'rollover_hit', lane: r, x: b.x, z: b.z });
            }
            if (st.rollovers.lanes[0] && st.rollovers.lanes[1] && st.rollovers.lanes[2]) {
              st.rollovers.lanes = [false, false, false];
              st.kickback.lit = true;
              advanceStarClock(2.0, events);
              if (events) events.push({ type: 'rollover_clear', x: b.x, z: b.z });
            }
          }
        }
      }
      for (var rc = 0; rc < 3; rc++) if (st.rollovers.cds[rc] > 0) st.rollovers.cds[rc] = Math.max(0, st.rollovers.cds[rc] - subDt);
    }

    function getRenderState() {
      var rMask = (st.rollovers.lanes[0] ? 1 : 0) + (st.rollovers.lanes[1] ? 2 : 0) + (st.rollovers.lanes[2] ? 4 : 0);
      return {
        table: st,
        clockHour: st.moonClock.displayHour,
        giLevel: st.gi.level,
        rolloverMask: rMask,
        skillActive: st.rollovers.skillWindow > 0,
        midnightActive: st.moonClock.midnightTimer > 0,
        wizardActive: st.wizard.active,
        wizardTimer: st.wizard.timer,
        captiveZ: st.captiveBall.z,
        captiveFlash: st.updraft.flash,
        orreryAng: st.astrolabe.angle,
        jewelMask: st.astrolabe.orbits
      };
    }

    return {
      id: 'sky_astrolabe',
      state: st,
      reset: reset,
      step: step,
      onBallSubstep: onBallSubstep,
      onBumperHit: onBumperHit,
      onLaunch: onLaunch,
      onFlipper: onFlipper,
      fireCannon: fireCannon,
      addBonusShards: function (n) { st.shards += (n || 0); },
      setCabinetTheme: function (idx) { st.cabinetTheme = ((idx | 0) % 4 + 4) % 4; return st.cabinetTheme; },
      isHoldingPlayfield: function () { return false; },
      getRenderState: getRenderState
    };
  }

  var GUIDES = [
    { ax: -10.2, az: -6.8, bx: -6.5, bz: -3.2, col: '#ffe575' },
    { ax:   8.4, az: -6.8, bx:  4.7, bz: -3.2, col: '#ffe575' }
  ];

  return {
    id: 'sky_astrolabe',
    WORLD_PRESET: WORLD_PRESET,
    BUMPERS: BUMPERS,
    GUIDES: GUIDES,
    PALETTES: PALETTES,
    createTable: createTable
  };
}));
