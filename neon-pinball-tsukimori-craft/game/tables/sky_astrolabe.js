(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriTableSky = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // [C08/F-12] 4号台『天空の星時計・飛行船 スカイ・アストロラーベ』
  // 固有ギミック4種：
  //  1) 右外周・上昇気流ジェットストリーム（黄金の気流ダクトで頂上へ急加速）
  //  2) 中央・回転黄金アストロラーベ星環（接線重力カーブ＋3周で星屑マルチボール）
  //  3) 3連星灯台ターゲット → 3Dソーラー・スターキャノン起動
  //  4) 3連雲海バリア → 巨大天空飛空艇ボス『アルカディア号』戦

  var PLAY_CX = -0.9;
  var THEME_NAMES = ['天球サファイア＆黄金', '夕焼け飛行船・琥珀', 'オーロラ白銀', '極光ロイヤル'];
  var PALETTES = [
    { a: [0.03, 0.08, 0.22], b: [0.08, 0.19, 0.42], acc: [0.46, 0.90, 1.00], frame: [0.22, 0.14, 0.06], metal: [1.00, 0.84, 0.36] },
    { a: [0.14, 0.06, 0.12], b: [0.28, 0.12, 0.18], acc: [1.00, 0.74, 0.32], frame: [0.26, 0.10, 0.06], metal: [0.98, 0.78, 0.34] },
    { a: [0.04, 0.12, 0.16], b: [0.10, 0.24, 0.30], acc: [0.54, 1.00, 0.84], frame: [0.70, 0.76, 0.84], metal: [0.88, 0.92, 1.00] },
    { a: [0.07, 0.04, 0.18], b: [0.18, 0.10, 0.38], acc: [1.00, 0.86, 0.42], frame: [0.52, 0.38, 0.14], metal: [1.00, 0.90, 0.44] }
  ];

  function createTable() {
    var st = {
      tableId: 'sky_astrolabe',
      cabinetTheme: 0,
      themeNames: THEME_NAMES,
      shards: 0,
      altarHits: 0,
      bumperHits: 0,
      orbitCount: 0,
      updraftHits: 0,
      updraftFlash: 0,
      astrolabeAngle: 0,
      astrolabeOrbits: 0,
      astrolabeCooldown: 0,
      spinner: { x: -7.5, z: -14.2, w: 1.5, angle: 0, speed: 0, ticks: 0 },
      crossRamp: { flash: 0, hits: 0 },
      kickback: { lit: true, x: -10.55, z: 12.6, flash: 0 },
      lockHole: { lit: false, locked: 0, x: -6.5, z: -23.8, flash: 0 },
      magnet: { armed: true, holdTimer: 0, x: PLAY_CX, z: -26.4 },
      doors: { open: false, angle: 0, timer: 0 },
      dropTargets: [
        { x: -6.6, z: -1.8, down: false, flash: 0 },
        { x: -6.6, z:  0.4, down: false, flash: 0 },
        { x: -6.6, z:  2.6, down: false, flash: 0 }
      ],
      gate: { hp: 3, maxHp: 3, broken: false, flash: 0 },
      boss: { active: false, level: 1, hp: 5, maxHp: 5, angle: 0, flash: 0, defeats: 0 },
      cannon: { active: false, timer: 0, angle: -Math.PI * 0.5, dir: 1, shots: 0 },
      hurryUp: { active: false, timer: 0, value: 0 },
      captive: { x: -7.6, z: -9.8, vz: 0, hits: 0 },
      workshop: { phase: 'idle', timer: 0, seesawAngle: 0, gearAngle: 0, ballPos: null, altarNear: false },
      chanceTime: { active: false, spotlight: 0, focusX: PLAY_CX, focusZ: -4.8 },
      treasureShelf: { active: false, itemIdx: 0 },
      wizard: { active: false, timer: 0 },
      bumpers: [
        { x: -4.4, z: -20.2, r: 1.38, flash: 0, col: [0.46, 0.90, 1.00] },
        { x:  2.8, z: -20.2, r: 1.38, flash: 0, col: [1.00, 0.82, 0.34] },
        { x: -0.9, z: -15.4, r: 1.46, flash: 0, col: [0.58, 1.00, 0.86] },
        { x: -5.6, z: -13.6, r: 1.08, flash: 0, col: [0.82, 0.64, 1.00] },
        { x:  4.0, z: -13.6, r: 1.08, flash: 0, col: [1.00, 0.62, 0.42] }
      ]
    };

    function reset() {
      st.shards = 0; st.altarHits = 0; st.bumperHits = 0; st.orbitCount = 0;
      st.updraftHits = 0; st.updraftFlash = 0;
      st.astrolabeAngle = 0; st.astrolabeOrbits = 0; st.astrolabeCooldown = 0;
      st.kickback.lit = true; st.lockHole.lit = false; st.lockHole.locked = 0;
      st.gate.hp = 3; st.gate.broken = false; st.gate.flash = 0;
      st.boss.active = false; st.boss.level = 1; st.boss.hp = 5; st.boss.maxHp = 5; st.boss.flash = 0; st.boss.defeats = 0;
      st.cannon.active = false; st.cannon.timer = 0; st.cannon.shots = 0;
      st.hurryUp.active = false; st.hurryUp.timer = 0;
      for (var i = 0; i < st.dropTargets.length; i++) { st.dropTargets[i].down = false; st.dropTargets[i].flash = 0; }
      for (var j = 0; j < st.bumpers.length; j++) st.bumpers[j].flash = 0;
    }

    function setCabinetTheme(idx) {
      st.cabinetTheme = ((idx | 0) % PALETTES.length + PALETTES.length) % PALETTES.length;
    }

    function addBonusShards(n) {
      st.shards += Math.max(0, n | 0);
    }

    function step(dt, balls, ctx, events) {
      st.astrolabeAngle = (st.astrolabeAngle + dt * 1.45) % (Math.PI * 2);
      st.workshop.gearAngle = st.astrolabeAngle;
      if (st.updraftFlash > 0) st.updraftFlash = Math.max(0, st.updraftFlash - dt * 2.4);
      if (st.astrolabeCooldown > 0) st.astrolabeCooldown = Math.max(0, st.astrolabeCooldown - dt);
      if (st.gate.flash > 0) st.gate.flash = Math.max(0, st.gate.flash - dt * 3.0);
      if (st.boss.flash > 0) st.boss.flash = Math.max(0, st.boss.flash - dt * 3.0);
      if (st.crossRamp.flash > 0) st.crossRamp.flash = Math.max(0, st.crossRamp.flash - dt * 2.5);
      st.boss.angle = (st.boss.angle + dt * 1.9) % (Math.PI * 2);

      // 3Dソーラー・スターキャノン自動旋回
      if (st.cannon.active) {
        st.cannon.timer -= dt;
        st.cannon.angle += st.cannon.dir * dt * 2.3;
        if (st.cannon.angle > -0.35) { st.cannon.angle = -0.35; st.cannon.dir = -1; }
        if (st.cannon.angle < -Math.PI + 0.35) { st.cannon.angle = -Math.PI + 0.35; st.cannon.dir = 1; }
        if (st.cannon.timer <= 0) st.cannon.active = false;
      }

      if (st.hurryUp.active) {
        st.hurryUp.timer -= dt;
        if (st.hurryUp.timer <= 0) st.hurryUp.active = false;
      }

      for (var bi = 0; bi < st.bumpers.length; bi++) {
        if (st.bumpers[bi].flash > 0) st.bumpers[bi].flash = Math.max(0, st.bumpers[bi].flash - dt * 3.6);
      }

      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b || b.inLane) continue;

        // 1) 右外周・上昇気流ジェットストリーム（x in [7.2, 9.6], z in [-15, 6]）
        if (b.x > 7.2 && b.x < 9.6 && b.z > -15.0 && b.z < 6.0 && b.vz < 8.0) {
          b.vz -= 64.0 * dt;
          if (b.vz < -36.0) b.vz = -36.0;
          if (st.updraftFlash < 0.25) {
            st.updraftFlash = 1.0;
            st.updraftHits++;
            st.shards += 15;
            if (ctx && ctx.addScore) ctx.addScore(18000);
            if (events) events.push({ type: 'sky_updraft', x: b.x, z: b.z, shards: 15 });
          }
        }

        // 2) 中央・回転黄金アストロラーベ星環（PLAY_CX, -4.8）
        var adx = b.x - PLAY_CX, adz = b.z - (-4.8);
        var ad = Math.hypot(adx, adz);
        if (ad > 1.2 && ad < 3.4) {
          // 優雅な接線スイング加速
          var tx = -adz / ad, tz = adx / ad;
          b.vx += tx * 16.0 * dt;
          b.vz += tz * 16.0 * dt;
          if (st.astrolabeCooldown <= 0) {
            st.astrolabeCooldown = 0.75;
            st.astrolabeOrbits++;
            st.shards += 20;
            if (ctx && ctx.addScore) ctx.addScore(22000);
            if (events) events.push({ type: 'astrolabe_orbit', x: PLAY_CX, z: -4.8, count: st.astrolabeOrbits });
            if (st.astrolabeOrbits >= 3) {
              st.astrolabeOrbits = 0;
              st.altarHits++;
              st.shards += 120;
              if (ctx && ctx.addScore) ctx.addScore(150000);
              if (ctx && ctx.spawnMultiball) ctx.spawnMultiball(2);
              if (events) events.push({ type: 'multiball_start', x: PLAY_CX, z: -4.8, shards: 120 });
            }
          }
        }

        // 3) 3連星灯台ドロップターゲット（x = -6.6）
        var allDown = true;
        for (var d = 0; d < st.dropTargets.length; d++) {
          var dtg = st.dropTargets[d];
          if (!dtg.down) {
            var ddx = b.x - dtg.x, ddz = b.z - dtg.z;
            if (ddx * ddx + ddz * ddz < 1.35 * 1.35) {
              dtg.down = true; dtg.flash = 1.0;
              b.vx = Math.abs(b.vx) * 0.85 + 7.5;
              st.shards += 25;
              if (ctx && ctx.addScore) ctx.addScore(25000);
              if (events) events.push({ type: 'drop_target', x: dtg.x, z: dtg.z, idx: d });
            }
          }
          if (!dtg.down) allDown = false;
        }
        if (allDown) {
          for (var r = 0; r < st.dropTargets.length; r++) st.dropTargets[r].down = false;
          st.cannon.active = true;
          st.cannon.timer = 9.0;
          st.cannon.shots++;
          st.shards += 80;
          if (ctx && ctx.addScore) ctx.addScore(100000);
          if (events) events.push({ type: 'cannon_ready', x: PLAY_CX, z: -4.2, shards: 80 });
        }

        // 4) 3連雲海バリア → 巨大天空飛空艇ボス『アルカディア号』
        if (!st.gate.broken) {
          var gdx = b.x - PLAY_CX, gdz = b.z - (-12.6);
          if (Math.abs(gdx) < 2.6 && Math.abs(gdz) < 1.15) {
            b.vz = Math.abs(b.vz) * 0.8 + 8.5;
            st.gate.hp = Math.max(0, st.gate.hp - 1);
            st.gate.flash = 1.0;
            st.shards += 30;
            if (ctx && ctx.addScore) ctx.addScore(35000);
            if (events) events.push({ type: 'gate_hit', x: PLAY_CX, z: -12.6, hp: st.gate.hp });
            if (st.gate.hp <= 0) {
              st.gate.broken = true;
              st.boss.active = true;
              st.boss.maxHp = 5 + (st.boss.level - 1) * 2;
              st.boss.hp = st.boss.maxHp;
              if (events) events.push({ type: 'boss_spawn', x: PLAY_CX, z: -10.2, level: st.boss.level });
            }
          }
        } else if (st.boss.active) {
          var bdx = b.x - PLAY_CX, bdz = b.z - (-10.2);
          if (bdx * bdx + bdz * bdz < 2.15 * 2.15) {
            var bd = Math.hypot(bdx, bdz) || 1;
            b.vx = (bdx / bd) * 18.0; b.vz = (bdz / bd) * 18.0;
            st.boss.hp = Math.max(0, st.boss.hp - 1);
            st.boss.flash = 1.0;
            st.shards += 40;
            if (ctx && ctx.addScore) ctx.addScore(50000);
            if (events) events.push({ type: 'boss_hit', x: PLAY_CX, z: -10.2, hp: st.boss.hp });
            if (st.boss.hp <= 0) {
              st.boss.active = false;
              st.boss.defeats++;
              st.boss.level++;
              st.gate.broken = false;
              st.gate.hp = 3;
              st.shards += 220;
              if (ctx && ctx.addScore) ctx.addScore(300000);
              if (events) events.push({ type: 'boss_defeat', x: PLAY_CX, z: -10.2, shards: 220, level: st.boss.level - 1 });
            }
          }
        }
      }
    }

    function getRenderPatch() {
      return {
        table: st,
        bumpers: st.bumpers,
        uMechF: [st.captive.z, st.updraftFlash, st.astrolabeAngle, st.astrolabeOrbits],
        uActionA: [st.gate.broken ? 0 : st.gate.hp, st.gate.flash, st.boss.active ? (st.boss.hp / Math.max(1, st.boss.maxHp)) : -1.0, st.boss.angle],
        uActionB: [st.cannon.active ? 1.0 : 0.0, st.cannon.angle, st.hurryUp.active ? 1.0 : 0.0, st.boss.flash]
      };
    }

    return {
      state: st,
      reset: reset,
      step: step,
      setCabinetTheme: setCabinetTheme,
      addBonusShards: addBonusShards,
      getRenderPatch: getRenderPatch,
      PALETTES: PALETTES,
      THEME_NAMES: THEME_NAMES
    };
  }

  return {
    tableId: 'sky_astrolabe',
    createTable: createTable,
    PALETTES: PALETTES,
    THEME_NAMES: THEME_NAMES
  };
}));
