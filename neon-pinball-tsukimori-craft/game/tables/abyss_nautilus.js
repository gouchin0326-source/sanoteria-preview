(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../core/save_collection.js'));
  else root.TsukimoriTableAbyss = factory(root.TsukimoriCraftSave);
}(typeof globalThis === 'object' ? globalThis : this, function (SaveMod) {
  'use strict';

  // [C03] 2号台『深海カラクリ潜水艦 アビス・ノーチラス』専用物理モジュール
  // 新ギミック4種：①深海水圧リフト（左外周気泡ジェット急上昇） ②ソナー波紋探知＆沈没船トレジャー ③3連クラーケン触手障壁→深海クラーケンボス戦 ④3連魚雷キャノン＆マリアナ海溝ウィザード（0m→12,000m）

  var PLAY_CX = -0.9;

  var WORLD_PRESET = {
    id: 'abyss_nautilus',
    name: '2号台：深海潜水艦 アビス・ノーチラス',
    skyA: [0.02, 0.09, 0.16],
    skyB: [0.05, 0.20, 0.30],
    moonCol: [0.42, 0.96, 1.0],
    railCol: [0.35, 0.95, 0.88],
    glassCol: [0.04, 0.22, 0.34],
    eclipse: 0.0,
    pattern: 1
  };

  // 深海クラーケン触手バンパー＆潜水鐘バンパー配置（全隙間 >= 2.65 で挟まりゼロ保証）
  var BUMPERS = [
    [-4.1, -21.2, 1.24, [0.28, 0.96, 0.92], 650],
    [ 2.3, -21.2, 1.24, [0.95, 0.34, 0.48], 650],
    [-0.9, -17.2, 1.30, [0.40, 0.92, 1.00], 900],
    [-6.4, -10.5, 1.10, [0.92, 0.62, 0.26], 500],
    [ 4.8, -10.5, 1.10, [0.28, 0.88, 0.98], 500]
  ];

  // 2号台専用キャビネット配色パレット（ブロンズ潜水艦 / 深海エメラルド / 真紅クラーケン / 黄金アトランティス）
  var PALETTES = [
    { a: [0.02, 0.08, 0.14], b: [0.05, 0.18, 0.28], acc: [0.28, 0.96, 0.92], frame: [0.16, 0.10, 0.06], metal: [0.88, 0.58, 0.32] },
    { a: [0.02, 0.11, 0.12], b: [0.05, 0.24, 0.24], acc: [0.36, 1.00, 0.72], frame: [0.05, 0.12, 0.12], metal: [0.76, 0.88, 0.68] },
    { a: [0.10, 0.03, 0.06], b: [0.20, 0.06, 0.12], acc: [1.00, 0.34, 0.48], frame: [0.14, 0.05, 0.06], metal: [0.95, 0.72, 0.36] },
    { a: [0.03, 0.08, 0.16], b: [0.08, 0.18, 0.34], acc: [1.00, 0.84, 0.34], frame: [0.56, 0.42, 0.16], metal: [1.00, 0.86, 0.38] }
  ];

  function createTable(core) {
    var ITEMS = (SaveMod && SaveMod.TREASURE_ITEMS) || [];
    function pickItem(grade) {
      if (!ITEMS.length) return [{ id: 'abyss_pearl', name: '深海の真珠', rarity: 'rare', label: 'レア', icon: '🦪' }];
      var idx = Math.floor(core.rand() * ITEMS.length) % ITEMS.length;
      return [ITEMS[idx]];
    }

    var st = {
      id: 'abyss_nautilus',
      cabinetTheme: 0,
      shards: 0,
      relicPool: 1800,
      altarHits: 0,
      // 互換フィールド（共通レンダラー・HUD向け）
      moonClock: { hour: 0, displayHour: 0, midnightTimer: 0, midnightCount: 0 }, // 1h = 1,000m潜水深度（12h = 12,000mマリアナ海溝！）
      wizard: { active: false, timer: 0, count: 0, jewelsCompleted: 0 },
      // ① 3連クラーケン触手障壁（gate 互換）
      gate: { hp: 3, maxHp: 3, broken: false, flash: 0, cd: 0, x: PLAY_CX, z: -12.6 },
      // ② 3D深海クラーケン・ボス（boss 互換）
      boss: { active: false, hp: 5, maxHp: 5, level: 1, defeated: 0, shieldAng: 0, x: PLAY_CX, z: -10.2, flash: 0, cd: 0 },
      // ③ 3連魚雷発射キャノン（cannon 互換）
      cannon: { active: false, angle: -Math.PI * 0.5, dir: 1, timer: 0, ballId: null, x: PLAY_CX, z: -4.2, flash: 0 },
      // ④ ソナー探知・沈没船トレジャー（hurryUp 互換）
      hurryUp: { active: false, value: 1200, maxValue: 1200, timer: 0, x: PLAY_CX, z: -19.8, flash: 0 },
      // ⑤ 2号台独自：深海水圧リフト（左外周気泡ジェット）＆ソナー波紋
      hydroLift: { active: false, flash: 0, cd: 0, count: 0 },
      sonar: { angle: 0, pingTimer: 0, charge: 0, count: 0 },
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
      spinner: { x: -8.9, z: -2.2, r: 1.35, angle: 0, vel: 0, acc: 0, flash: 0, cd: 0 },
      crossRamp: { entryX: -9.0, entryZ: -17.6, entryR: 1.65, flash: 0, activeBallId: null },
      magnet: { x: PLAY_CX, z: -26.4, r: 1.95, armed: true, holdTimer: 0, holdBallId: null, cd: 0, flash: 0 },
      captiveBall: { x: -7.6, z: 0.6, vz: 0, minZ: -1.5, maxZ: 0.7, flash: 0, hits: 0, cd: 0 },
      orrery: { x: PLAY_CX, z: -1.8, angle: 0, vel: 1.6, flash: 0, cd: 0 },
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
      chanceTime: { active: false, timer: 0, maxTimer: 6.5, zoom: 0, targetZoom: 0, focusX: PLAY_CX, focusZ: -6.8, spotlight: 0, bannerText: '', bannerTimer: 0 }
    };

    function awardShards(amount, big, events) {
      var mul = st.wizard.active ? 3 : 1;
      var total = Math.max(1, Math.round(amount * mul));
      st.shards += total;
      if (core.addScore) core.addScore(total * 35);
      if (events) events.push({ type: 'shard_burst', shards: total, big: !!big });
      return total;
    }

    function advanceDepth(stepAmt, events) {
      if (st.wizard.active) return;
      st.moonClock.hour = Math.min(12, st.moonClock.hour + stepAmt);
      if (events) events.push({ type: 'clock_advance', hour: st.moonClock.hour });
      if (st.moonClock.hour >= 12) {
        st.moonClock.hour = 0;
        st.moonClock.midnightCount++;
        st.moonClock.midnightTimer = 25.0;
        st.wizard.active = true;
        st.wizard.timer = 25.0;
        st.wizard.count++;
        core.state.ballSaveTimer = Math.max(core.state.ballSaveTimer || 0, 25.0);
        core.state.camShake = Math.max(core.state.camShake || 0, 0.72);
        if (core.spawnExtraBall) {
          core.spawnExtraBall(-3.2, -16.0, 12.0, -14.0);
          core.spawnExtraBall( 1.8, -16.0, -12.0, -14.0);
        }
        awardShards(600, true, events);
        if (events) events.push({ type: 'wizard_mode', count: st.wizard.count, duration: 25 });
      }
    }

    function triggerSonar(events) {
      st.sonar.pingTimer = 2.4;
      st.sonar.count++;
      st.hurryUp.active = true;
      st.hurryUp.maxValue = 1200;
      st.hurryUp.value = 1200;
      st.hurryUp.timer = 11.0;
      st.hurryUp.flash = 1.0;
      st.hurryUp.x = PLAY_CX + (core.rand() - 0.5) * 6.0;
      st.hurryUp.z = -19.5;
      awardShards(90, false, events);
      if (events) events.push({ type: 'sonar_ping', count: st.sonar.count, x: st.hurryUp.x, z: st.hurryUp.z });
      if (events) events.push({ type: 'hurry_up_start', value: st.hurryUp.value, x: st.hurryUp.x, z: st.hurryUp.z });
    }

    function loadTorpedoCannon(ballId, events) {
      if (st.cannon.active) return false;
      st.cannon.active = true;
      st.cannon.angle = -Math.PI * 0.5;
      st.cannon.dir = 1;
      st.cannon.timer = 5.5;
      st.cannon.ballId = ballId || null;
      st.cannon.flash = 1.0;
      for (var i = 0; i < core.state.balls.length; i++) {
        var b = core.state.balls[i];
        if (!ballId || b.id === ballId) {
          b.holdByTable = true; b.x = st.cannon.x; b.z = st.cannon.z; b.vx = 0; b.vz = 0;
          st.cannon.ballId = b.id; break;
        }
      }
      if (events) events.push({ type: 'cannon_load', x: st.cannon.x, z: st.cannon.z });
      return true;
    }

    function fireCannon(events) {
      if (!st.cannon.active) return false;
      var ang = st.cannon.angle;
      st.cannon.active = false;
      st.cannon.flash = 1.0;
      var fired = false;
      for (var i = 0; i < core.state.balls.length; i++) {
        var b = core.state.balls[i];
        if (b.id === st.cannon.ballId || b.holdByTable) {
          b.holdByTable = false;
          b.x = st.cannon.x + Math.cos(ang) * 2.2;
          b.z = st.cannon.z + Math.sin(ang) * 2.2;
          b.vx = Math.cos(ang) * 56.0;
          b.vz = Math.sin(ang) * 56.0;
          fired = true; break;
        }
      }
      st.cannon.ballId = null;
      // 3連魚雷キャノン特典：発射時にサブ魚雷球を1球追加展開！
      if (core.spawnExtraBall) core.spawnExtraBall(st.cannon.x + Math.cos(ang + 0.18) * 2.0, st.cannon.z + Math.sin(ang + 0.18) * 2.0, Math.cos(ang + 0.18) * 44.0, Math.sin(ang + 0.18) * 44.0);
      core.state.camShake = Math.max(core.state.camShake || 0, 0.55);
      core.state.shockwave = Math.max(core.state.shockwave || 0, 0.72);
      if (core.addScore) core.addScore(30000);
      if (events) events.push({ type: 'cannon_fire', angle: ang, x: st.cannon.x, z: st.cannon.z });
      return fired || true;
    }

    function reset() {
      st.shards = 0; st.altarHits = 0;
      st.moonClock.hour = 0; st.moonClock.displayHour = 0; st.moonClock.midnightTimer = 0;
      st.wizard.active = false; st.wizard.timer = 0;
      st.gate.hp = 3; st.gate.maxHp = 3; st.gate.broken = false; st.gate.flash = 0; st.gate.cd = 0;
      st.boss.active = false; st.boss.hp = 5; st.boss.maxHp = 5; st.boss.level = 1; st.boss.flash = 0; st.boss.cd = 0;
      st.cannon.active = false; st.cannon.ballId = null;
      st.hurryUp.active = false; st.hurryUp.timer = 0;
      st.hydroLift.active = false; st.hydroLift.flash = 0; st.hydroLift.cd = 0;
      st.sonar.pingTimer = 0; st.sonar.charge = 0;
      st.kickback.lit = true; st.lockHole.lit = true; st.lockHole.locked = 0;
      st.rollovers.lanes = [false, true, false]; st.rollovers.skillWindow = 0;
      for (var i = 0; i < st.dropTargets.length; i++) st.dropTargets[i].down = false;
      for (var j = 0; j < st.jewels.length; j++) st.jewels[j].lit = false;
    }

    function onLaunch() {
      st.rollovers.skillWindow = 4.2;
      st.rollovers.skillTarget = Math.floor(core.rand() * 3) % 3;
    }

    function onFlipper(side) {
      var l = st.rollovers.lanes;
      if (side === 'right') st.rollovers.lanes = [l[2], l[0], l[1]];
      else st.rollovers.lanes = [l[1], l[2], l[0]];
    }

    function onBumperHit(bp, events) {
      st.sonar.charge++;
      if (st.sonar.charge >= 4) {
        st.sonar.charge = 0;
        triggerSonar(events);
      }
      advanceDepth(0.35, events);
    }

    function step(dt, events) {
      st.sonar.angle = (st.sonar.angle + dt * 2.2) % (Math.PI * 2);
      st.orrery.angle = (st.orrery.angle + dt * 1.8) % (Math.PI * 2);
      st.workshop.gearAngle = st.sonar.angle;
      st.moonClock.displayHour += (st.moonClock.hour - st.moonClock.displayHour) * Math.min(1, dt * 6);
      if (st.sonar.pingTimer > 0) st.sonar.pingTimer = Math.max(0, st.sonar.pingTimer - dt);
      if (st.hydroLift.flash > 0) st.hydroLift.flash = Math.max(0, st.hydroLift.flash - dt * 2.2);
      if (st.hydroLift.cd > 0) st.hydroLift.cd = Math.max(0, st.hydroLift.cd - dt);
      if (st.gate.flash > 0) st.gate.flash = Math.max(0, st.gate.flash - dt * 3.0);
      if (st.gate.cd > 0) st.gate.cd = Math.max(0, st.gate.cd - dt);
      if (st.boss.flash > 0) st.boss.flash = Math.max(0, st.boss.flash - dt * 3.2);
      if (st.boss.cd > 0) st.boss.cd = Math.max(0, st.boss.cd - dt);
      if (st.boss.active) st.boss.shieldAng = (st.boss.shieldAng + dt * 2.6) % (Math.PI * 2);
      if (st.rollovers.skillWindow > 0) st.rollovers.skillWindow = Math.max(0, st.rollovers.skillWindow - dt);

      if (st.wizard.active) {
        st.wizard.timer = Math.max(0, st.wizard.timer - dt);
        st.moonClock.midnightTimer = st.wizard.timer;
        if (st.wizard.timer <= 0) st.wizard.active = false;
      }

      if (st.hurryUp.active) {
        st.hurryUp.timer -= dt;
        st.hurryUp.value = Math.max(250, Math.round(st.hurryUp.maxValue * Math.max(0, st.hurryUp.timer / 11.0)));
        if (st.hurryUp.timer <= 0) st.hurryUp.active = false;
      }

      if (st.cannon.active) {
        st.cannon.angle += st.cannon.dir * dt * 2.05;
        if (st.cannon.angle > -0.62) { st.cannon.angle = -0.62; st.cannon.dir = -1; }
        if (st.cannon.angle < -2.52) { st.cannon.angle = -2.52; st.cannon.dir = 1; }
        st.cannon.timer -= dt;
        if (st.cannon.timer <= 0) fireCannon(events);
      }
    }

    function onBallSubstep(b, subDt, events) {
      if (b.inLane || b.holdByTable) return;

      // ① 沈没船トレジャー（HURRY UP!）直撃判定
      if (st.hurryUp.active && Math.hypot(b.x - st.hurryUp.x, b.z - st.hurryUp.z) < 2.15) {
        var val = st.hurryUp.value;
        st.hurryUp.active = false;
        st.altarHits++;
        awardShards(val, true, events);
        if (core.addScore) core.addScore(120000);
        core.state.camShake = Math.max(core.state.camShake || 0, 0.52);
        if (events) events.push({ type: 'hurry_up_hit', value: val, pts: 120000, x: b.x, z: b.z });
        if (events) events.push({ type: 'chest_open', grade: 'gold', items: pickItem('gold') });
        loadTorpedoCannon(b.id, events);
        return;
      }

      // ② 2号台主役ギミック：深海水圧リフト（左外周 x < -8.2, z = -15..6 で気泡ジェット垂直急上昇！）
      if (b.x < -8.2 && b.z > -15.5 && b.z < 6.5) {
        b.vz -= 78.0 * subDt;
        if (b.vz < -52.0) b.vz = -52.0;
        st.hydroLift.flash = 1.0;
        if (st.hydroLift.cd <= 0) {
          st.hydroLift.cd = 1.1;
          st.hydroLift.count++;
          awardShards(85, false, events);
          advanceDepth(1.0, events);
          if (events) events.push({ type: 'hydro_lift', count: st.hydroLift.count, x: b.x, z: b.z });
        }
      }

      // ③ 3連クラーケン触手障壁（gate）
      if (!st.gate.broken && st.gate.cd <= 0 && Math.abs(b.x - st.gate.x) < 2.6 && Math.abs(b.z - st.gate.z) < 1.25) {
        st.gate.cd = 0.25;
        st.gate.flash = 1.0;
        var dmg = (core.state.element === 1 ? 2 : 1) + (core.state.gears && core.state.gears.flame_breaker ? 1 : 0);
        st.gate.hp = Math.max(0, st.gate.hp - dmg);
        b.vz = Math.abs(b.vz) * 0.85 + 14.0;
        if (core.addScore) core.addScore(18000);
        if (st.gate.hp <= 0) {
          st.gate.broken = true;
          st.boss.active = true;
          st.boss.maxHp = 5 + (st.boss.level - 1) * 2;
          st.boss.hp = st.boss.maxHp;
          st.boss.cd = 0.55;
          st.boss.flash = 1.0;
          core.state.camShake = Math.max(core.state.camShake || 0, 0.65);
          if (events) events.push({ type: 'gate_break', bossLevel: st.boss.level, x: st.gate.x, z: st.gate.z });
        } else {
          if (events) events.push({ type: 'gate_hit', hp: st.gate.hp, maxHp: st.gate.maxHp, x: st.gate.x, z: st.gate.z });
        }
      }

      // ④ 3D深海クラーケン・ボス戦（boss）
      if (st.boss.active && st.boss.cd <= 0 && Math.hypot(b.x - st.boss.x, b.z - st.boss.z) < 2.45) {
        st.boss.cd = 0.30;
        st.boss.flash = 1.0;
        var bDmg = (core.state.element === 1 ? 2 : 1) + (core.state.gears && core.state.gears.flame_breaker ? 1 : 0);
        st.boss.hp = Math.max(0, st.boss.hp - bDmg);
        var dx = b.x - st.boss.x, dz = b.z - st.boss.z, d = Math.hypot(dx, dz) || 1;
        b.vx = (dx / d) * 28.0; b.vz = (dz / d) * 28.0;
        if (core.addScore) core.addScore(55000);
        core.state.camShake = Math.max(core.state.camShake || 0, 0.48);
        if (st.boss.hp <= 0) {
          var defeatedLv = st.boss.level;
          st.boss.active = false;
          st.boss.defeated++;
          st.boss.level++;
          st.gate.broken = false;
          st.gate.maxHp = 3;
          st.gate.hp = 3;
          core.state.slowMo = 0.45;
          core.state.camShake = 0.85;
          if (core.addScore) core.addScore(300000);
          awardShards(500, true, events);
          if (core.spawnExtraBall) core.spawnExtraBall(PLAY_CX, -7.5, -14.0, -22.0);
          triggerSonar(events);
          if (events) events.push({ type: 'boss_defeat', level: defeatedLv, pts: 300000, x: st.boss.x, z: st.boss.z });
          if (events) events.push({ type: 'chest_open', grade: 'gold', items: pickItem('gold') });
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

      // ⑥ 上部3連ロールオーバー（深・海・艦）
      if (Math.abs(b.z - st.rollovers.z) < 0.9) {
        for (var r = 0; r < 3; r++) {
          if (Math.abs(b.x - st.rollovers.xs[r]) < 0.9 && st.rollovers.cds[r] <= 0) {
            st.rollovers.cds[r] = 0.7;
            st.rollovers.lanes[r] = true;
            if (st.rollovers.skillWindow > 0 && r === st.rollovers.skillTarget) {
              st.rollovers.skillWindow = 0;
              awardShards(250, true, events);
              if (events) events.push({ type: 'skill_shot', x: b.x, z: b.z });
            } else {
              if (events) events.push({ type: 'rollover_hit', lane: r, x: b.x, z: b.z });
            }
            if (st.rollovers.lanes[0] && st.rollovers.lanes[1] && st.rollovers.lanes[2]) {
              st.rollovers.lanes = [false, false, false];
              st.kickback.lit = true;
              advanceDepth(2.0, events);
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
        captiveFlash: st.hydroLift.flash,
        orreryAng: st.sonar.angle,
        jewelMask: 0
      };
    }

    return {
      id: 'abyss_nautilus',
      state: st,
      reset: reset,
      step: step,
      onBallSubstep: onBallSubstep,
      onBumperHit: onBumperHit,
      onLaunch: onLaunch,
      onFlipper: onFlipper,
      fireCannon: fireCannon,
      triggerSonar: triggerSonar,
      loadTorpedoCannon: loadTorpedoCannon,
      addBonusShards: function (n) { st.shards += (n || 0); },
      setCabinetTheme: function (idx) { st.cabinetTheme = ((idx | 0) % 4 + 4) % 4; return st.cabinetTheme; },
      isHoldingPlayfield: function () { return false; },
      getRenderState: getRenderState
    };
  }

  var GUIDES = [
    { ax: -10.3, az: -13.5, bx: -7.5, bz: -8.8, col: '#48f2e8' },
    { ax:   8.5, az: -13.5, bx:  5.7, bz: -8.8, col: '#48f2e8' }
  ];

  return {
    id: 'abyss_nautilus',
    WORLD_PRESET: WORLD_PRESET,
    BUMPERS: BUMPERS,
    GUIDES: GUIDES,
    PALETTES: PALETTES,
    createTable: createTable
  };
}));
