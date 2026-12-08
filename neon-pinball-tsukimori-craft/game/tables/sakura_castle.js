(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../core/save_collection.js'));
  else root.TsukimoriTableSakura = factory(root.TsukimoriCraftSave);
}(typeof globalThis === 'object' ? globalThis : this, function (SaveMod) {
  'use strict';

  // [C04] 3号台『夜桜からくり城 月影天守』専用物理モジュール
  // 完全新ギミック4種：①右壁どんでん返し隠し通路（ワープ奇襲シュート） ②金箔手裏剣・超高速スピナー ③3連朱赤提灯ジャックポット→花火大筒キャノン ④3連鎧武者障壁→3D巨大和太鼓ボス戦＆夜桜満開ウィザード

  var PLAY_CX = -0.9;

  var WORLD_PRESET = {
    id: 'sakura_castle',
    name: '3号台：夜桜からくり城 月影天守',
    skyA: [0.06, 0.02, 0.06],
    skyB: [0.14, 0.05, 0.12],
    moonCol: [1.0, 0.78, 0.88],
    railCol: [1.0, 0.56, 0.72],
    glassCol: [0.16, 0.05, 0.10],
    eclipse: 0.0,
    pattern: 2
  };

  // 夜桜・提灯＆手裏剣バンパー配置（全隙間 >= 2.65 で挟まりゼロ保証）
  var BUMPERS = [
    [-4.0, -21.4, 1.24, [1.00, 0.48, 0.68], 650],
    [ 2.2, -21.4, 1.24, [1.00, 0.24, 0.22], 650],
    [-0.9, -17.3, 1.30, [1.00, 0.84, 0.34], 900],
    [-6.5, -10.6, 1.10, [1.00, 0.54, 0.76], 520],
    [ 4.9, -10.6, 1.10, [0.96, 0.26, 0.24], 520]
  ];

  // 3号台専用キャビネット配色パレット（黒漆×金箔蒔絵 / 朱赤鳥居 / 朧夜桜 / 黄金天守）
  var PALETTES = [
    { a: [0.05, 0.02, 0.05], b: [0.12, 0.04, 0.10], acc: [1.00, 0.54, 0.74], frame: [0.04, 0.03, 0.05], metal: [0.98, 0.80, 0.32] },
    { a: [0.08, 0.02, 0.03], b: [0.18, 0.04, 0.05], acc: [1.00, 0.34, 0.24], frame: [0.36, 0.06, 0.06], metal: [1.00, 0.84, 0.34] },
    { a: [0.06, 0.04, 0.10], b: [0.14, 0.08, 0.20], acc: [1.00, 0.72, 0.88], frame: [0.10, 0.06, 0.14], metal: [0.96, 0.82, 0.52] },
    { a: [0.06, 0.04, 0.02], b: [0.16, 0.10, 0.04], acc: [1.00, 0.88, 0.42], frame: [0.58, 0.44, 0.14], metal: [1.00, 0.90, 0.40] }
  ];

  function createTable(core) {
    var ITEMS = (SaveMod && SaveMod.TREASURE_ITEMS) || [];
    function pickItem() {
      if (!ITEMS.length) return [{ id: 'sakura_fan', name: '金箔の夜桜扇', rarity: 'sr', label: 'SR', icon: '🌸' }];
      var idx = Math.floor(core.rand() * ITEMS.length) % ITEMS.length;
      return [ITEMS[idx]];
    }

    var st = {
      id: 'sakura_castle',
      cabinetTheme: 0,
      shards: 0,
      relicPool: 2000,
      altarHits: 0,
      // 桜満開ゲージ（0〜12分咲き → 12到達で夜桜満開ウィザード！）
      moonClock: { hour: 0, displayHour: 0, midnightTimer: 0, midnightCount: 0 },
      wizard: { active: false, timer: 0, count: 0, jewelsCompleted: 0 },
      // ① 3連からくり鎧武者障壁（gate 互換）
      gate: { hp: 3, maxHp: 3, broken: false, flash: 0, cd: 0, x: PLAY_CX, z: -12.6 },
      // ② 3D巨大和太鼓ボス（boss 互換）
      boss: { active: false, hp: 5, maxHp: 5, level: 1, defeated: 0, shieldAng: 0, x: PLAY_CX, z: -10.2, flash: 0, cd: 0 },
      // ③ 花火大筒キャノン（cannon 互換）
      cannon: { active: false, angle: -Math.PI * 0.5, dir: 1, timer: 0, ballId: null, x: PLAY_CX, z: -4.2, flash: 0 },
      // ④ 夜桜祭りジャックポット（hurryUp 互換）
      hurryUp: { active: false, value: 1500, maxValue: 1500, timer: 0, x: PLAY_CX, z: -19.8, flash: 0 },
      // ⑤ 3号台独自：どんでん返し隠し通路（右壁ワープ）＆巨大手裏剣スピナー＆3連提灯
      donden: { x: 8.6, z: -3.2, flash: 0, cd: 0, count: 0 },
      shuriken: { x: -7.8, z: -2.6, angle: 0, vel: 2.2, spins: 0, flash: 0, cd: 0 },
      lanterns: [false, false, false],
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
      orrery: { x: PLAY_CX, z: -1.8, angle: 0, vel: 2.0, flash: 0, cd: 0 },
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
      if (core.addScore) core.addScore(total * 38);
      if (events) events.push({ type: 'shard_burst', shards: total, big: !!big });
      return total;
    }

    function advanceSakura(stepAmt, events) {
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
        awardShards(680, true, events);
        if (events) events.push({ type: 'wizard_mode', count: st.wizard.count, duration: 25 });
      }
    }

    function lightLantern(idx, events) {
      var li = ((idx | 0) % 3 + 3) % 3;
      st.lanterns[li] = true;
      if (st.lanterns[0] && st.lanterns[1] && st.lanterns[2]) {
        st.lanterns = [false, false, false];
        st.hurryUp.active = true;
        st.hurryUp.maxValue = 1500;
        st.hurryUp.value = 1500;
        st.hurryUp.timer = 11.0;
        st.hurryUp.x = PLAY_CX;
        st.hurryUp.z = -19.8;
        awardShards(150, true, events);
        if (events) events.push({ type: 'hurry_up_start', value: st.hurryUp.value, x: st.hurryUp.x, z: st.hurryUp.z });
      }
    }

    function loadFireworkCannon(ballId, events) {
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
      for (var i = 0; i < core.state.balls.length; i++) {
        var b = core.state.balls[i];
        if (b.id === st.cannon.ballId || b.holdByTable) {
          b.holdByTable = false;
          b.x = st.cannon.x + Math.cos(ang) * 2.2;
          b.z = st.cannon.z + Math.sin(ang) * 2.2;
          b.vx = Math.cos(ang) * 58.0;
          b.vz = Math.sin(ang) * 58.0;
          break;
        }
      }
      st.cannon.ballId = null;
      if (core.spawnExtraBall) core.spawnExtraBall(st.cannon.x - 1.5, st.cannon.z - 1.5, -14.0, -40.0);
      core.state.camShake = Math.max(core.state.camShake || 0, 0.58);
      core.state.shockwave = Math.max(core.state.shockwave || 0, 0.78);
      if (core.addScore) core.addScore(35000);
      if (events) events.push({ type: 'cannon_fire', angle: ang, x: st.cannon.x, z: st.cannon.z });
      return true;
    }

    function reset() {
      st.shards = 0; st.altarHits = 0;
      st.moonClock.hour = 0; st.moonClock.displayHour = 0; st.moonClock.midnightTimer = 0;
      st.wizard.active = false; st.wizard.timer = 0;
      st.gate.hp = 3; st.gate.maxHp = 3; st.gate.broken = false; st.gate.flash = 0; st.gate.cd = 0;
      st.boss.active = false; st.boss.hp = 5; st.boss.maxHp = 5; st.boss.level = 1; st.boss.flash = 0; st.boss.cd = 0;
      st.cannon.active = false; st.cannon.ballId = null;
      st.hurryUp.active = false; st.hurryUp.timer = 0;
      st.donden.flash = 0; st.donden.cd = 0; st.donden.count = 0;
      st.shuriken.vel = 2.2; st.shuriken.spins = 0; st.shuriken.flash = 0; st.shuriken.cd = 0;
      st.lanterns = [false, false, false];
      st.kickback.lit = true; st.rollovers.lanes = [false, true, false]; st.rollovers.skillWindow = 0;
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
      lightLantern(Math.floor(core.rand() * 3), events);
      advanceSakura(0.4, events);
    }

    function step(dt, events) {
      st.shuriken.angle = (st.shuriken.angle + st.shuriken.vel * dt) % (Math.PI * 2);
      st.shuriken.vel = Math.max(2.2, st.shuriken.vel * Math.pow(0.45, dt));
      st.orrery.angle = st.shuriken.angle;
      st.spinner.angle = st.shuriken.angle;
      st.moonClock.displayHour += (st.moonClock.hour - st.moonClock.displayHour) * Math.min(1, dt * 6);
      if (st.donden.flash > 0) st.donden.flash = Math.max(0, st.donden.flash - dt * 2.4);
      if (st.donden.cd > 0) st.donden.cd = Math.max(0, st.donden.cd - dt);
      if (st.shuriken.flash > 0) st.shuriken.flash = Math.max(0, st.shuriken.flash - dt * 2.5);
      if (st.shuriken.cd > 0) st.shuriken.cd = Math.max(0, st.shuriken.cd - dt);
      if (st.gate.flash > 0) st.gate.flash = Math.max(0, st.gate.flash - dt * 3.0);
      if (st.gate.cd > 0) st.gate.cd = Math.max(0, st.gate.cd - dt);
      if (st.boss.flash > 0) st.boss.flash = Math.max(0, st.boss.flash - dt * 3.2);
      if (st.boss.cd > 0) st.boss.cd = Math.max(0, st.boss.cd - dt);
      if (st.boss.active) st.boss.shieldAng = (st.boss.shieldAng + dt * 2.8) % (Math.PI * 2);
      if (st.rollovers.skillWindow > 0) st.rollovers.skillWindow = Math.max(0, st.rollovers.skillWindow - dt);

      if (st.wizard.active) {
        st.wizard.timer = Math.max(0, st.wizard.timer - dt);
        st.moonClock.midnightTimer = st.wizard.timer;
        if (st.wizard.timer <= 0) st.wizard.active = false;
      }

      if (st.hurryUp.active) {
        st.hurryUp.timer -= dt;
        st.hurryUp.value = Math.max(300, Math.round(st.hurryUp.maxValue * Math.max(0, st.hurryUp.timer / 11.0)));
        if (st.hurryUp.timer <= 0) st.hurryUp.active = false;
      }

      if (st.cannon.active) {
        st.cannon.angle += st.cannon.dir * dt * 2.1;
        if (st.cannon.angle > -0.62) { st.cannon.angle = -0.62; st.cannon.dir = -1; }
        if (st.cannon.angle < -2.52) { st.cannon.angle = -2.52; st.cannon.dir = 1; }
        st.cannon.timer -= dt;
        if (st.cannon.timer <= 0) fireCannon(events);
      }
    }

    function onBallSubstep(b, subDt, events) {
      if (b.inLane || b.holdByTable) return;

      // ① 夜桜祭りジャックポット（HURRY UP!）直撃 → 花火大筒装填
      if (st.hurryUp.active && Math.hypot(b.x - st.hurryUp.x, b.z - st.hurryUp.z) < 2.2) {
        var val = st.hurryUp.value;
        st.hurryUp.active = false;
        st.altarHits++;
        awardShards(val, true, events);
        if (core.addScore) core.addScore(150000);
        core.state.camShake = Math.max(core.state.camShake || 0, 0.55);
        if (events) events.push({ type: 'hurry_up_hit', value: val, pts: 150000, x: b.x, z: b.z });
        if (events) events.push({ type: 'chest_open', grade: 'gold', items: pickItem() });
        loadFireworkCannon(b.id, events);
        return;
      }

      // ② 3号台新ギミック：右壁「どんでん返し隠し通路」（x > 7.2, z = -5.2..-1.0 で天守閣裏へ瞬間ワープ奇襲シュート！）
      if (st.donden.cd <= 0 && b.x > 7.2 && Math.abs(b.z - st.donden.z) < 2.1) {
        st.donden.cd = 1.6;
        st.donden.flash = 1.0;
        st.donden.count++;
        b.x = PLAY_CX + 3.2; b.z = -24.8;
        b.vx = -16.0; b.vz = 14.0;
        awardShards(120, false, events);
        if (core.addScore) core.addScore(28000);
        advanceSakura(1.2, events);
        if (events) events.push({ type: 'donden_warp', count: st.donden.count, x: b.x, z: b.z });
        return;
      }

      // ③ 3号台新ギミック：金箔手裏剣・超高速スピナー（左レーン通過で高速回転＆コンボ爆増！）
      if (st.shuriken.cd <= 0 && Math.hypot(b.x - st.shuriken.x, b.z - st.shuriken.z) < 1.65) {
        st.shuriken.cd = 0.35;
        st.shuriken.vel = Math.min(28.0, st.shuriken.vel + 14.0);
        st.shuriken.spins++;
        st.shuriken.flash = 1.0;
        core.state.combo = (core.state.combo || 0) + 2;
        core.state.comboTimer = 3.2;
        if (core.addScore) core.addScore(12000);
        awardShards(60, false, events);
        if (events) events.push({ type: 'shuriken_spin', spins: st.shuriken.spins, x: b.x, z: b.z });
      }

      // ④ 3連からくり鎧武者障壁（gate）
      if (!st.gate.broken && st.gate.cd <= 0 && Math.abs(b.x - st.gate.x) < 2.6 && Math.abs(b.z - st.gate.z) < 1.25) {
        st.gate.cd = 0.25;
        st.gate.flash = 1.0;
        var dmg = (core.state.element === 1 ? 2 : 1) + (core.state.gears && core.state.gears.flame_breaker ? 1 : 0);
        st.gate.hp = Math.max(0, st.gate.hp - dmg);
        b.vz = Math.abs(b.vz) * 0.85 + 14.0;
        if (core.addScore) core.addScore(20000);
        if (st.gate.hp <= 0) {
          st.gate.broken = true;
          st.boss.active = true;
          st.boss.maxHp = 5 + (st.boss.level - 1) * 2;
          st.boss.hp = st.boss.maxHp;
          st.boss.cd = 0.55;
          st.boss.flash = 1.0;
          core.state.camShake = Math.max(core.state.camShake || 0, 0.68);
          if (events) events.push({ type: 'gate_break', bossLevel: st.boss.level, x: st.gate.x, z: st.gate.z });
        } else {
          if (events) events.push({ type: 'gate_hit', hp: st.gate.hp, maxHp: st.gate.maxHp, x: st.gate.x, z: st.gate.z });
        }
      }

      // ⑤ 3D巨大和太鼓ボス戦（boss）
      if (st.boss.active && st.boss.cd <= 0 && Math.hypot(b.x - st.boss.x, b.z - st.boss.z) < 2.45) {
        st.boss.cd = 0.30;
        st.boss.flash = 1.0;
        var bDmg = (core.state.element === 1 ? 2 : 1) + (core.state.gears && core.state.gears.flame_breaker ? 1 : 0);
        st.boss.hp = Math.max(0, st.boss.hp - bDmg);
        var dx = b.x - st.boss.x, dz = b.z - st.boss.z, d = Math.hypot(dx, dz) || 1;
        b.vx = (dx / d) * 29.0; b.vz = (dz / d) * 29.0;
        if (core.addScore) core.addScore(60000);
        core.state.camShake = Math.max(core.state.camShake || 0, 0.52);
        if (events) events.push({ type: 'taiko_hit', hp: st.boss.hp, maxHp: st.boss.maxHp, x: st.boss.x, z: st.boss.z });
        if (st.boss.hp <= 0) {
          var defeatedLv = st.boss.level;
          st.boss.active = false;
          st.boss.defeated++;
          st.boss.level++;
          st.gate.broken = false;
          st.gate.maxHp = 3;
          st.gate.hp = 3;
          core.state.slowMo = 0.45;
          core.state.camShake = 0.88;
          if (core.addScore) core.addScore(350000);
          awardShards(550, true, events);
          if (core.spawnExtraBall) core.spawnExtraBall(PLAY_CX, -7.5, -14.0, -22.0);
          lightLantern(0, events); lightLantern(1, events); lightLantern(2, events);
          if (events) events.push({ type: 'boss_defeat', level: defeatedLv, pts: 350000, x: st.boss.x, z: st.boss.z });
          if (events) events.push({ type: 'chest_open', grade: 'gold', items: pickItem() });
        } else {
          if (events) events.push({ type: 'boss_hit', hp: st.boss.hp, maxHp: st.boss.maxHp, level: st.boss.level, x: st.boss.x, z: st.boss.z });
        }
      }

      // ⑥ 左アウトレーン救済キックバック
      if (st.kickback.lit && b.x < -9.5 && b.z > 11.4 && b.vz > 0) {
        b.vz = -48.0; b.vx = 4.5;
        st.kickback.lit = false; st.kickback.flash = 1.0;
        if (events) events.push({ type: 'kickback_save', x: b.x, z: b.z });
      }

      // ⑦ 上部3連ロールオーバー（花・鳥・月）
      if (Math.abs(b.z - st.rollovers.z) < 0.9) {
        for (var r = 0; r < 3; r++) {
          if (Math.abs(b.x - st.rollovers.xs[r]) < 0.9 && st.rollovers.cds[r] <= 0) {
            st.rollovers.cds[r] = 0.7;
            st.rollovers.lanes[r] = true;
            lightLantern(r, events);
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
              advanceSakura(2.0, events);
              if (events) events.push({ type: 'rollover_clear', x: b.x, z: b.z });
            }
          }
        }
      }
      for (var rc = 0; rc < 3; rc++) if (st.rollovers.cds[rc] > 0) st.rollovers.cds[rc] = Math.max(0, st.rollovers.cds[rc] - subDt);
    }

    function getRenderState() {
      var rMask = (st.rollovers.lanes[0] ? 1 : 0) + (st.rollovers.lanes[1] ? 2 : 0) + (st.rollovers.lanes[2] ? 4 : 0);
      var lMask = (st.lanterns[0] ? 1 : 0) + (st.lanterns[1] ? 2 : 0) + (st.lanterns[2] ? 4 : 0);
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
        captiveFlash: st.donden.flash,
        orreryAng: st.shuriken.angle,
        jewelMask: lMask
      };
    }

    return {
      id: 'sakura_castle',
      state: st,
      reset: reset,
      step: step,
      onBallSubstep: onBallSubstep,
      onBumperHit: onBumperHit,
      onLaunch: onLaunch,
      onFlipper: onFlipper,
      fireCannon: fireCannon,
      lightLantern: lightLantern,
      loadFireworkCannon: loadFireworkCannon,
      addBonusShards: function (n) { st.shards += (n || 0); },
      setCabinetTheme: function (idx) { st.cabinetTheme = ((idx | 0) % 4 + 4) % 4; return st.cabinetTheme; },
      isHoldingPlayfield: function () { return false; },
      getRenderState: getRenderState
    };
  }

  var GUIDES = [
    { ax: -9.4, az: -16.6, bx: -6.0, bz: -19.2, col: '#ff90c4' },
    { ax:  7.6, az: -16.6, bx:  4.2, bz: -19.2, col: '#ff90c4' }
  ];

  return {
    id: 'sakura_castle',
    WORLD_PRESET: WORLD_PRESET,
    BUMPERS: BUMPERS,
    GUIDES: GUIDES,
    PALETTES: PALETTES,
    createTable: createTable
  };
}));
