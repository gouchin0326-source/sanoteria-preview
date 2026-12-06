(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../core/save_collection.js'));
  else root.TsukimoriTableClockwork = factory(root.TsukimoriCraftSave);
}(typeof globalThis === 'object' ? globalThis : this, function (SaveMod) {
  'use strict';

  // 1号台「月時計の工房」専用物理モジュール
  // ギミック：星の鍵穴 / 3連ターゲット / 物理スピナー(星車輪) / 二層真鍮クロスランプ / 月光の磁石ロック / バネ減衰の月の扉 / 物理シーソー＆回転歯車 / 3段宝箱棚＆縁揺れ / チャンスタイム

  var PLAY_CX = -0.9;

  var WORLD_PRESET = {
    id: 'clockwork_workshop',
    name: '1号台：月時計の工房',
    skyA: [0.03, 0.06, 0.16],
    skyB: [0.09, 0.16, 0.35],
    moonCol: [1.0, 0.92, 0.68],
    railCol: [0.36, 0.92, 1.0],
    glassCol: [0.10, 0.22, 0.44],
    eclipse: 0.0,
    pattern: 0
  };

  // 上段トライアングル3連ポップバンパーの森＋中段サイドバンパー（全隙間 2.58 以上＝玉径1.28の2倍超で挟まりゼロ保証）
  var BUMPERS = [
    [-3.9, -21.6, 1.26, [0.38, 0.94, 1.0], 600],
    [ 2.1, -21.6, 1.26, [1.0, 0.84, 0.36], 600],
    [-0.9, -17.4, 1.32, [0.55, 0.96, 0.86], 850],
    [-6.6, -10.8, 1.12, [1.0, 0.78, 0.42], 450],
    [ 4.8, -10.8, 1.12, [0.50, 0.88, 1.0], 450]
  ];

  function createTable(core) {
    var ITEMS = (SaveMod && SaveMod.TREASURE_ITEMS) || [];
    var POOLS = { common: [], rare: [], sr: [], relic: [] };
    for (var ii = 0; ii < ITEMS.length; ii++) {
      if (POOLS[ITEMS[ii].rarity]) POOLS[ITEMS[ii].rarity].push(ITEMS[ii]);
    }
    function pickFrom(pool) {
      if (!pool.length) return { id: 'brass_gear', name: '真鍮の歯車', rarity: 'common', label: 'コモン', icon: '⚙' };
      return pool[Math.floor(core.rand() * pool.length) % pool.length];
    }
    function rollTreasureItems(grade) {
      var list = [];
      if (grade === 'gold') {
        list.push(core.rand() < 0.40 ? pickFrom(POOLS.relic) : pickFrom(POOLS.sr));
        list.push(pickFrom(POOLS.sr));
        list.push(pickFrom(POOLS.rare));
      } else if (grade === 'silver') {
        list.push(core.rand() < 0.30 ? pickFrom(POOLS.sr) : pickFrom(POOLS.rare));
        list.push(pickFrom(POOLS.common));
      } else {
        list.push(core.rand() < 0.25 ? pickFrom(POOLS.rare) : pickFrom(POOLS.common));
      }
      return list;
    }

    var st = {
      id: 'clockwork_workshop',
      cabinetTheme: 0, // 0:月時計・真鍮 / 1:星祭りの金時計 / 2:からくり魔法陣
      shards: 0,
      relicPool: 1500,
      altarHits: 0,
      starRailBoost: false,
      nearMissBoost: 0,
      doorGauge: 0,
      keyholes: [
        { id: 'L1', x: -8.2, z: -15.4, r: 1.38, opens: 1, cd: 0, flash: 0 },
        { id: 'R1', x:  6.4, z: -15.4, r: 1.38, opens: 1, cd: 0, flash: 0 },
        { id: 'T2', x: PLAY_CX, z: -23.6, r: 1.48, opens: 2, cd: 0, flash: 0 }
      ],
      dropTargets: [
        { id: 0, x: -11.4, z: -8.8, r: 1.05, down: false, flash: 0 },
        { id: 1, x: -11.4, z: -5.4, r: 1.05, down: false, flash: 0 },
        { id: 2, x: -11.4, z: -2.0, r: 1.05, down: false, flash: 0 }
      ],
      // 左レーン物理スピナー（星車輪）
      spinner: { x: -8.9, z: -2.2, r: 1.35, angle: 0, vel: 0, acc: 0, flash: 0, cd: 0 },
      // 二層真鍮クロスランプ（左奥＆右上サブフリッパー専用クロスショット直結！）
      crossRamp: { entryX: -9.0, entryZ: -17.6, entryR: 1.65, flash: 0, activeBallId: null },
      // 月光の磁石ロック
      magnet: { x: PLAY_CX, z: -26.4, r: 1.95, armed: true, holdTimer: 0, holdBallId: null, cd: 0, flash: 0 },
      // ★左アウトレーン救済「キックバック」（点灯中に落ちそうになるとバネで超高速打ち返し！）
      kickback: { x: -10.55, z: 12.6, lit: true, cd: 0, flash: 0 },
      // ★外周高速オービット（左右ループセンサー：連続通過で倍率アップ＆キックバック再点灯！）
      orbits: { leftCd: 0, rightCd: 0, combo: 0, flashL: 0, flashR: 0 },
      // ★物理ロック穴（3連ターゲット全倒しで開放→2球ロックでクロックワーク・マルチボール発動！）
      lockHole: { x: -6.5, z: -23.8, r: 1.55, lit: false, locked: 0, holdTimer: 0, holdBallId: null, flash: 0 },
      doors: { angle: 0, angleVel: 0, targetAngle: 0, openTimer: 0, openQueue: 0, pauseTimer: 0 },
      workshop: {
        phase: 'idle', // 'idle' | 'seesaw' | 'star_rail' | 'gear' | 'quest_step'
        t: 0, settleT: 0,
        seesawAngle: 0, seesawAngVel: 0,
        gearAngle: 0, gearVel: 1.85,
        ballId: null, wx: PLAY_CX, wz: -13.6, wvx: 0, wvz: 0,
        ballPos: null, altarNear: false, altarDist: 99, hbTick: 0
      },
      treasureShelf: {
        active: false, phase: 'idle', // 'idle' | 'rolling' | 'hold' | 'upgrade' | 'reveal'
        bx: 0, bvx: 0, by: 0, grade: 'bronze', upgradedFrom: null,
        timer: 0, holdTimer: 0, upgradeTimer: 0, revealTimer: 0,
        rimWobble: false, rimWobbleTime: 0, lastZone: -1, items: [], shardBonus: 0
      },
      quest: { active: false, step: 0, maxSteps: 0, shardsEarned: 0, grade: 'bronze' },
      chanceTime: {
        active: false, timer: 0, maxTimer: 6.5,
        zoom: 0, targetZoom: 0, focusX: PLAY_CX, focusZ: -6.8,
        spotlight: 0, bannerText: '', bannerTimer: 0, hbTick: 0
      },
      // ★① 機械式・月時計（1時〜12時→皆既月食＆ウィザードモード！）
      moonClock: { hour: 0, displayHour: 0, midnightTimer: 0, midnightCount: 0 },
      // ★v9.0 ウィザードモード『刻限のグランドフィナーレ』（25秒無敵3球＆全かけら3倍！）
      wizard: { active: false, timer: 0, count: 0, jewelsCompleted: 0 },
      // ★v11.0 ① 3段階破壊・クロックワーク城門
      gate: { hp: 3, maxHp: 3, broken: false, flash: 0, cd: 0, x: PLAY_CX, z: -12.6 },
      // ★v11.0 ② 3Dカラクリ守護者ボス戦（城門破壊後に出現・撃破時0.45sスロー演出！）
      boss: { active: false, hp: 5, maxHp: 5, level: 1, defeated: 0, shieldAng: 0, x: PLAY_CX, z: -10.2, flash: 0, cd: 0 },
      // ★v11.0 ③ 3D月光キャノン（目押し回転大砲：ルーレットに代わる爽快アクション！）
      cannon: { active: false, angle: -Math.PI * 0.5, dir: 1, timer: 0, ballId: null, x: PLAY_CX, z: -4.2, flash: 0 },
      // ★v11.0 ④ HURRY UP! 緊急カウントダウン・ジャックポット
      hurryUp: { active: false, value: 1000, maxValue: 1000, timer: 0, x: PLAY_CX, z: -19.8, flash: 0 },
      // ★② GI（盤面全体照明）暗転ライトショー
      gi: { level: 1.0, showTimer: 0, phase: 0 },
      // ★③ 上部3連ロールオーバーレーン（月・星・時）＆フリッパー連動レーンチェンジ＆発射スキルショット
      rollovers: {
        lanes: [false, true, false],
        xs: [-3.2, PLAY_CX, 1.4],
        z: -27.8,
        cds: [0, 0, 0],
        skillWindow: 0,
        skillTarget: 1
      },
      // ★v4.0 ① キャプティブボール（閉じ込められた黄金玉の玉突きケージ！）
      captiveBall: { x: -7.6, z: 0.6, vz: 0, minZ: -1.5, maxZ: 0.7, flash: 0, hits: 0, cd: 0 },
      // ★v4.0 ③ 3D 黄金の天球儀（オーラリー・アーチ）
      orrery: { x: PLAY_CX, z: -1.8, angle: 0, vel: 1.5, flash: 0, cd: 0 },
      // ★v4.0 ④ 3D ジュエル・スタンドアップターゲット（左右計6基）
      jewels: [
        { x: -10.8, z: 1.0, lit: false, flash: 0, cd: 0 },
        { x: -10.8, z: 2.8, lit: false, flash: 0, cd: 0 },
        { x: -10.8, z: 4.6, lit: false, flash: 0, cd: 0 },
        { x:   9.0, z: 1.0, lit: false, flash: 0, cd: 0 },
        { x:   9.0, z: 2.8, lit: false, flash: 0, cd: 0 },
        { x:   9.0, z: 4.6, lit: false, flash: 0, cd: 0 }
      ],
      // ★v4.0 ④ 真鍮バウンスポスト＆発光ラバー（6本）
      posts: [
        { x: -5.5, z:  1.2, r: 0.42, flash: 0 },
        { x:  3.7, z:  1.2, r: 0.42, flash: 0 },
        { x: -6.8, z: -5.2, r: 0.42, flash: 0 },
        { x:  5.0, z: -5.2, r: 0.42, flash: 0 },
        { x: -5.0, z: -16.8, r: 0.38, flash: 0 },
        { x:  3.2, z: -16.8, r: 0.38, flash: 0 }
      ]
    };

    function triggerLightShow(dur) {
      st.gi.showTimer = Math.max(st.gi.showTimer, dur || 1.65);
      st.gi.phase = 0;
    }

    function triggerHurryUp(startVal, events) {
      var hu = st.hurryUp;
      hu.active = true;
      hu.maxValue = startVal || 1000;
      hu.value = hu.maxValue;
      hu.timer = 10.0;
      hu.flash = 1.0;
      if (events) events.push({ type: 'hurry_up_start', value: hu.value, x: hu.x, z: hu.z });
    }

    function loadCannon(ball, events) {
      var cn = st.cannon;
      if (cn.active) return false;
      var targetBall = ball || (core.state.balls.length ? core.state.balls[0] : null);
      if (!targetBall) return false;
      cn.active = true;
      cn.angle = -Math.PI * 0.5;
      cn.dir = 1;
      cn.timer = 0;
      cn.ballId = targetBall.id;
      cn.flash = 1.0;
      targetBall.holdByTable = true;
      targetBall.inLane = false;
      targetBall.x = cn.x; targetBall.z = cn.z;
      targetBall.vx = 0; targetBall.vz = 0; targetBall.elev = 0.4;
      core.state.camShake = Math.max(core.state.camShake, 0.35);
      if (events) events.push({ type: 'cannon_load', x: cn.x, z: cn.z });
      return true;
    }

    function fireCannon(events) {
      var cn = st.cannon;
      if (!cn.active) return false;
      cn.active = false;
      cn.flash = 1.0;
      var b = null;
      for (var i = 0; i < core.state.balls.length; i++) {
        if (core.state.balls[i].id === cn.ballId) { b = core.state.balls[i]; break; }
      }
      if (!b && core.state.balls.length) b = core.state.balls[0];
      if (b) {
        b.holdByTable = false;
        b.elev = 0;
        b.x = cn.x + Math.cos(cn.angle) * 1.4;
        b.z = cn.z + Math.sin(cn.angle) * 1.4;
        b.vx = Math.cos(cn.angle) * 54.0;
        b.vz = Math.sin(cn.angle) * 54.0;
      }
      cn.ballId = null;
      core.state.camShake = Math.max(core.state.camShake, 0.65);
      core.state.shockwave = Math.max(core.state.shockwave, 0.72);
      core.addScore(25000);
      if (events) events.push({ type: 'cannon_fire', angle: cn.angle, x: cn.x, z: cn.z });
      return true;
    }

    function triggerWizardMode(events) {
      if (st.wizard.active) return false;
      st.wizard.active = true;
      st.wizard.timer = 25.0;
      st.wizard.count++;
      st.moonClock.hour = 12;
      st.moonClock.midnightTimer = Math.max(st.moonClock.midnightTimer, 25.0);
      core.state.feverTimer = Math.max(core.state.feverTimer, 25.0);
      core.state.ballSaveTimer = Math.max(core.state.ballSaveTimer, 25.0);
      core.state.shockwave = 1.0; core.state.camShake = 0.95; core.state.zoomPulse = 0.65;
      st.orrery.vel = Math.max(st.orrery.vel, 9.5);
      st.kickback.lit = true; st.kickback.flash = 1.0;
      st.starRailBoost = true; st.magnet.armed = true;
      triggerDoors(3, events, PLAY_CX, -14.0);
      triggerLightShow(3.2);
      var maxWizBalls = (core.state.gears && core.state.gears.extra_multiball) ? 5 : 4;
      var spawned = 0;
      while (core.state.balls.length < maxWizBalls && spawned < 4) {
        var sx = PLAY_CX + ((spawned % 2 === 0 ? -1 : 1) * (1.8 + Math.floor(spawned / 2) * 1.4));
        core.spawnExtraBall(sx, -13.0, (spawned % 2 === 0 ? -9.0 : 9.0), 15.5 + spawned * 1.2);
        spawned++;
      }
      awardShards(200, PLAY_CX, 6.2, events, true);
      activateChanceTime(PLAY_CX, 6.2, '👑 刻限のグランドフィナーレ!! (25秒 5球×3倍無敵) 👑', events, 10.0);
      if (events) events.push({ type: 'wizard_mode', count: st.wizard.count, x: PLAY_CX, z: 6.2 });
      return true;
    }

    function advanceClock(hours, events, x, z) {
      var mc = st.moonClock;
      if (mc.midnightTimer > 0) return;
      mc.hour += (hours || 1);
      if (events) events.push({ type: 'clock_advance', hour: Math.min(12, mc.hour), x: x || PLAY_CX, z: z || 6.2 });
      if (mc.hour >= 12) {
        mc.hour = 12;
        mc.midnightTimer = 12.0;
        mc.midnightCount++;
        core.state.feverTimer = Math.max(core.state.feverTimer, 12.0);
        core.state.ballSaveTimer = Math.max(core.state.ballSaveTimer, 10.0);
        core.state.shockwave = 1.0; core.state.camShake = 0.85;
        st.kickback.lit = true; st.kickback.flash = 1.0;
        st.starRailBoost = true; st.magnet.armed = true;
        triggerDoors(3, events, PLAY_CX, -14.0);
        triggerLightShow(2.6);
        awardShards(350, PLAY_CX, 6.2, events, true);
        // 最大3球マルチボール同時射出！
        var spawned = 0;
        while (core.state.balls.length < 3 && spawned < 2) {
          var sx = PLAY_CX + (spawned === 0 ? -2.2 : 2.2);
          core.spawnExtraBall(sx, -13.0, spawned === 0 ? -8.5 : 8.5, 16.0);
          spawned++;
        }
        activateChanceTime(PLAY_CX, 6.2, '✦ 12時到達!! 皆既月食・真夜中の大解放!! ✦', events, 8.0);
        if (events) events.push({ type: 'midnight_rush', count: mc.midnightCount, x: PLAY_CX, z: 6.2 });
        if ((st.wizard.jewelsCompleted >= 1 || mc.midnightCount >= 2) && !st.wizard.active) {
          triggerWizardMode(events);
        }
      }
    }

    function onLaunch() {
      st.rollovers.skillWindow = 3.6;
      st.rollovers.lanes = [false, false, false];
      st.rollovers.skillTarget = Math.floor(core.rand() * 3) % 3;
      st.rollovers.lanes[st.rollovers.skillTarget] = true;
    }

    function onFlipperPress(side) {
      var l = st.rollovers.lanes;
      if (side === 'left') {
        var first = l[0]; l[0] = l[1]; l[1] = l[2]; l[2] = first;
        st.rollovers.skillTarget = (st.rollovers.skillTarget + 2) % 3;
      } else {
        var last = l[2]; l[2] = l[1]; l[1] = l[0]; l[0] = last;
        st.rollovers.skillTarget = (st.rollovers.skillTarget + 1) % 3;
      }
    }

    function setChanceBanner(text, dur) {
      st.chanceTime.bannerText = text;
      st.chanceTime.bannerTimer = dur || 1.7;
    }

    function activateChanceTime(fx, fz, text, events, duration) {
      var ct = st.chanceTime;
      var wasActive = ct.active;
      ct.active = true;
      ct.maxTimer = duration || 6.5;
      ct.timer = Math.max(ct.timer, ct.maxTimer);
      ct.targetZoom = 0.88;
      ct.focusX = fx; ct.focusZ = fz;
      ct.spotlight = 1.0;
      core.state.slowMo = Math.max(core.state.slowMo, 0.72);
      setChanceBanner(text || 'あと少し……！', 1.9);
      if (!wasActive && events) events.push({ type: 'chance_start', x: fx, z: fz, text: ct.bannerText });
    }

    function awardShards(amount, x, z, events, big) {
      var mult = (st.wizard.active ? 3 : 1) * (core.state.gears && core.state.gears.jewel_overdrive ? 1.5 : 1);
      var n = Math.max(1, Math.round(amount * mult));
      st.shards += n;
      st.relicPool = Math.min(99999, st.relicPool + Math.max(5, Math.round(n * 0.25)));
      core.addScore(n * 20);
      if (events) events.push({ type: 'shard_burst', shards: n, total: st.shards, x: x, z: z, big: !!big });
      return n;
    }

    function addBonusShards(amount) {
      var n = Math.max(1, Math.round(amount || 0));
      st.shards += n;
      core.addScore(n * 20);
      return n;
    }

    function triggerDoors(opens, events, x, z) {
      var add = Math.max(1, Math.min(3, opens || 1));
      var extraSec = st.nearMissBoost || 0;
      st.nearMissBoost = 0;
      st.doors.openQueue = Math.min(4, st.doors.openQueue + add);
      if (st.doors.openTimer <= 0 && st.doors.pauseTimer <= 0) {
        st.doors.openQueue = Math.max(0, st.doors.openQueue - 1);
        st.doors.openTimer = 2.8 + extraSec;
        st.doors.angleVel += 4.3;
        if (events) events.push({ type: 'door_open', opens: add, boosted: extraSec > 0, x: x || PLAY_CX, z: z || -14.0 });
      }
      core.savePost.shield = core.savePost.maxShield;
      core.savePost.regenCd = 0;
      core.savePost.flash = 0.8;
    }

    function chargeDoorGauge(amt, events, x, z) {
      st.doorGauge = Math.min(1.0, st.doorGauge + amt);
      if (st.doorGauge >= 1.0) {
        st.doorGauge = 0;
        st.magnet.armed = true;
        st.magnet.flash = 1.0;
        triggerDoors(2, events, x, z);
        awardShards(80, x || PLAY_CX, z || -14.0, events, true);
        if (events) events.push({ type: 'gauge_full', x: x || PLAY_CX, z: z || -14.0 });
      }
    }

    function enterWorkshop(ball, forceStarRail, events) {
      if (st.workshop.phase !== 'idle' || st.treasureShelf.active) return false;
      var ws = st.workshop;
      ws.ballId = ball.id;
      var enterVx = core.clamp(ball.vx || 0, -9.0, 9.0);
      ball.vx = 0; ball.vz = 0; ball.elev = 0; ball.rampT = 0;
      ball.holdByTable = true;
      core.savePost.shield = core.savePost.maxShield; core.savePost.regenCd = 0;

      if (st.quest.active) {
        ws.phase = 'quest_step'; ws.t = 0;
        ws.wx = PLAY_CX; ws.wz = -13.2; ws.wvx = 0; ws.wvz = 11.5;
        ws.ballPos = { x: ws.wx, z: ws.wz }; ws.altarNear = false;
        if (events) events.push({ type: 'workshop_in', starRail: true, quest: true, x: PLAY_CX, z: -13.6 });
        return true;
      }

      var isStarRail = !!(forceStarRail || st.starRailBoost);
      st.starRailBoost = false;
      ws.phase = isStarRail ? 'star_rail' : 'seesaw';
      ws.t = 0; ws.settleT = 0; ws.altarNear = false; ws.altarDist = 99; ws.hbTick = 0;
      if (isStarRail) {
        ws.wx = 3.1; ws.wz = -13.6; ws.wvx = 1.4; ws.wvz = 7.2;
      } else {
        ws.wx = core.clamp(ball.x, PLAY_CX - 2.1, PLAY_CX + 2.1);
        ws.wz = -13.4; ws.wvx = enterVx * 0.42; ws.wvz = 4.6;
      }
      ws.ballPos = { x: ws.wx, z: ws.wz };
      core.state.camShake = Math.max(core.state.camShake, isStarRail ? 0.30 : 0.16);
      if (events) events.push({ type: isStarRail ? 'star_rail_in' : 'workshop_in', starRail: isStarRail, x: PLAY_CX, z: -13.6 });
      return true;
    }

    function grantInstantTreasure(grade, events, x, z) {
      var pool = ITEMS.length ? ITEMS : [{ id: 'brass_gear', name: '真鍮の歯車', rarity: 'common', label: 'コモン', icon: '⚙' }];
      var picked = [];
      var cnt = grade === 'gold' ? 3 : 2;
      for (var k = 0; k < cnt; k++) {
        var idx = Math.floor(core.rand() * pool.length) % pool.length;
        picked.push(pool[idx]);
      }
      var bonusSh = grade === 'gold' ? 240 : 140;
      awardShards(bonusSh, x || PLAY_CX, z || -7.2, events, true);
      core.addScore(grade === 'gold' ? 80000 : 40000);
      if (events) events.push({ type: 'chest_open', grade: grade, upgradedFrom: null, items: picked, shards: bonusSh, x: x || PLAY_CX, z: z || -7.2 });
      return picked;
    }

    function startTreasureShelf(events, launchVx) {
      // ★v11.0 テンポ重視：通常プレイではルーレット停止演出を除外し、即秘宝ドロップ＋3D月光キャノン装填へ直結！
      if (typeof launchVx !== 'number') {
        st.altarHits++;
        core.state.shockwave = 1.0; core.state.camShake = 0.82;
        if (events) events.push({ type: 'altar_lit', altarHits: st.altarHits, x: PLAY_CX, z: -7.2 });
        grantInstantTreasure(st.altarHits >= 2 ? 'gold' : 'silver', events, PLAY_CX, -7.2);
        loadCannon(null, events);
        return;
      }
      var ts = st.treasureShelf;
      ts.active = true; ts.phase = 'rolling';
      ts.bx = -4.6;
      ts.bvx = launchVx;
      ts.by = 0; ts.grade = 'bronze'; ts.upgradedFrom = null;
      ts.timer = 0; ts.holdTimer = 0; ts.upgradeTimer = 0; ts.revealTimer = 0;
      ts.rimWobble = false; ts.rimWobbleTime = 0; ts.lastZone = 0;
      ts.items = []; ts.shardBonus = 0;
      st.altarHits++;
      core.state.shockwave = 1.0; core.state.camShake = 0.82;
      awardShards(120, PLAY_CX, -7.2, events, true);
      if (events) events.push({ type: 'altar_lit', altarHits: st.altarHits, x: PLAY_CX, z: -7.2 });
    }

    function reset() {
      st.shards = 0; st.relicPool = 1500; st.altarHits = 0; st.starRailBoost = false; st.nearMissBoost = 0; st.doorGauge = 0;
      st.moonClock.hour = 0; st.moonClock.displayHour = 0; st.moonClock.midnightTimer = 0; st.moonClock.midnightCount = 0;
      st.wizard.active = false; st.wizard.timer = 0; st.wizard.count = 0; st.wizard.jewelsCompleted = 0;
      st.gate.hp = 3; st.gate.maxHp = 3; st.gate.broken = false; st.gate.flash = 0; st.gate.cd = 0;
      st.boss.active = false; st.boss.hp = 5; st.boss.maxHp = 5; st.boss.level = 1; st.boss.defeated = 0; st.boss.shieldAng = 0; st.boss.flash = 0; st.boss.cd = 0;
      st.cannon.active = false; st.cannon.angle = -Math.PI * 0.5; st.cannon.dir = 1; st.cannon.timer = 0; st.cannon.ballId = null; st.cannon.flash = 0;
      st.hurryUp.active = false; st.hurryUp.value = 1000; st.hurryUp.timer = 0; st.hurryUp.flash = 0;
      st.gi.level = 1.0; st.gi.showTimer = 0; st.gi.phase = 0;
      st.rollovers.lanes = [false, true, false]; st.rollovers.cds = [0, 0, 0]; st.rollovers.skillWindow = 0; st.rollovers.skillTarget = 1;
      st.captiveBall.z = 0.6; st.captiveBall.vz = 0; st.captiveBall.flash = 0; st.captiveBall.hits = 0; st.captiveBall.cd = 0;
      st.orrery.angle = 0; st.orrery.vel = 1.5; st.orrery.flash = 0; st.orrery.cd = 0;
      for (var ji = 0; ji < st.jewels.length; ji++) { st.jewels[ji].lit = false; st.jewels[ji].flash = 0; st.jewels[ji].cd = 0; }
      for (var pi = 0; pi < st.posts.length; pi++) st.posts[pi].flash = 0;
      for (var i = 0; i < st.keyholes.length; i++) { st.keyholes[i].cd = 0; st.keyholes[i].flash = 0; }
      for (var d = 0; d < st.dropTargets.length; d++) { st.dropTargets[d].down = false; st.dropTargets[d].flash = 0; }
      st.spinner.vel = 0; st.spinner.acc = 0; st.spinner.flash = 0; st.spinner.cd = 0;
      st.crossRamp.flash = 0; st.crossRamp.activeBallId = null;
      st.magnet.armed = true; st.magnet.holdTimer = 0; st.magnet.holdBallId = null; st.magnet.cd = 0; st.magnet.flash = 0;
      st.kickback.lit = true; st.kickback.cd = 0; st.kickback.flash = 0;
      st.orbits.leftCd = 0; st.orbits.rightCd = 0; st.orbits.combo = 0; st.orbits.flashL = 0; st.orbits.flashR = 0;
      st.lockHole.lit = false; st.lockHole.locked = 0; st.lockHole.holdTimer = 0; st.lockHole.holdBallId = null; st.lockHole.flash = 0;
      st.doors.angle = 0; st.doors.angleVel = 0; st.doors.targetAngle = 0; st.doors.openTimer = 0; st.doors.openQueue = 0; st.doors.pauseTimer = 0;
      st.workshop.phase = 'idle'; st.workshop.t = 0; st.workshop.settleT = 0; st.workshop.seesawAngle = 0; st.workshop.seesawAngVel = 0;
      st.workshop.ballId = null; st.workshop.ballPos = null; st.workshop.altarNear = false; st.workshop.altarDist = 99;
      st.treasureShelf.active = false; st.treasureShelf.phase = 'idle'; st.treasureShelf.timer = 0;
      st.treasureShelf.rimWobble = false; st.treasureShelf.rimWobbleTime = 0; st.treasureShelf.items = [];
      st.quest.active = false; st.quest.step = 0; st.quest.maxSteps = 0; st.quest.shardsEarned = 0;
      st.chanceTime.active = false; st.chanceTime.timer = 0; st.chanceTime.zoom = 0; st.chanceTime.targetZoom = 0;
      st.chanceTime.spotlight = 0; st.chanceTime.bannerText = ''; st.chanceTime.bannerTimer = 0;
    }

    function onStep(rawDt, simDt, events) {
      var ws = st.workshop, dr = st.doors, ts = st.treasureShelf, qs = st.quest, ct = st.chanceTime;

      // ★v11.0 城門・3Dボス・月光キャノン・HURRY UP! ステップ更新
      st.gate.cd = Math.max(0, st.gate.cd - rawDt);
      st.gate.flash = Math.max(0, st.gate.flash - rawDt * 3.5);
      st.boss.cd = Math.max(0, st.boss.cd - rawDt);
      st.boss.flash = Math.max(0, st.boss.flash - rawDt * 3.5);
      if (st.boss.active) st.boss.shieldAng += rawDt * (1.8 + st.boss.level * 0.35);
      st.cannon.flash = Math.max(0, st.cannon.flash - rawDt * 3.2);
      if (st.cannon.active) {
        st.cannon.timer += rawDt;
        st.cannon.angle += st.cannon.dir * rawDt * 1.95;
        if (st.cannon.angle > -0.72) { st.cannon.angle = -0.72; st.cannon.dir = -1; }
        if (st.cannon.angle < -2.42) { st.cannon.angle = -2.42; st.cannon.dir = 1; }
        if (st.cannon.timer >= 4.2) fireCannon(events);
      }
      st.hurryUp.flash = Math.max(0, st.hurryUp.flash - rawDt * 3.0);
      if (st.hurryUp.active) {
        st.hurryUp.timer = Math.max(0, st.hurryUp.timer - rawDt);
        st.hurryUp.value = Math.max(100, Math.round(st.hurryUp.maxValue * (st.hurryUp.timer / 10.0)));
        if (st.hurryUp.timer <= 0) st.hurryUp.active = false;
      }

      for (var ci = 0; ci < st.keyholes.length; ci++) {
        st.keyholes[ci].cd = Math.max(0, st.keyholes[ci].cd - rawDt);
        st.keyholes[ci].flash = Math.max(0, st.keyholes[ci].flash - rawDt * 3.2);
      }
      for (var di = 0; di < st.dropTargets.length; di++) st.dropTargets[di].flash = Math.max(0, st.dropTargets[di].flash - rawDt * 3.5);
      st.crossRamp.flash = Math.max(0, st.crossRamp.flash - rawDt * 2.8);
      st.magnet.flash = Math.max(0, st.magnet.flash - rawDt * 2.8);
      st.magnet.cd = Math.max(0, st.magnet.cd - rawDt);
      st.kickback.cd = Math.max(0, st.kickback.cd - rawDt);
      st.kickback.flash = Math.max(0, st.kickback.flash - rawDt * 3.0);
      st.orbits.leftCd = Math.max(0, st.orbits.leftCd - rawDt);
      st.orbits.rightCd = Math.max(0, st.orbits.rightCd - rawDt);
      st.orbits.flashL = Math.max(0, st.orbits.flashL - rawDt * 3.0);
      st.orbits.flashR = Math.max(0, st.orbits.flashR - rawDt * 3.0);
      st.lockHole.flash = Math.max(0, st.lockHole.flash - rawDt * 3.0);
      st.spinner.cd = Math.max(0, st.spinner.cd - rawDt);
      st.spinner.flash = Math.max(0, st.spinner.flash - rawDt * 3.5);
      // ① 機械式・月時計ステップ
      var mc = st.moonClock;
      mc.displayHour += (mc.hour - mc.displayHour) * Math.min(1, rawDt * 6.0);
      if (mc.midnightTimer > 0) {
        mc.midnightTimer = Math.max(0, mc.midnightTimer - rawDt);
        if (mc.midnightTimer <= 0) { mc.hour = 0; }
      }
      if (st.wizard.active) {
        st.wizard.timer = Math.max(0, st.wizard.timer - rawDt);
        st.orrery.vel = Math.max(st.orrery.vel, 5.5);
        if (st.wizard.timer <= 0) st.wizard.active = false;
      }
      // ② GI 暗転ライトショー（開始0.55秒スッと暗転→波打ち復活）
      if (st.gi.showTimer > 0) {
        st.gi.showTimer = Math.max(0, st.gi.showTimer - rawDt);
        st.gi.phase += rawDt;
        if (st.gi.phase < 0.55) st.gi.level = 0.22 + 0.08 * Math.sin(st.gi.phase * 28.0);
        else st.gi.level = 0.55 + 0.55 * Math.abs(Math.sin(st.gi.phase * 9.0));
      } else {
        st.gi.level += ((mc.midnightTimer > 0 ? 0.52 : 1.0) - st.gi.level) * Math.min(1, rawDt * 5.0);
      }
      // ③ 3連ロールオーバー＆スキルショット窓
      if (st.rollovers.skillWindow > 0) st.rollovers.skillWindow = Math.max(0, st.rollovers.skillWindow - rawDt);
      for (var ri = 0; ri < 3; ri++) st.rollovers.cds[ri] = Math.max(0, st.rollovers.cds[ri] - rawDt);
      // ★v4.0 ① キャプティブボール（檻の中の黄金玉：重力で戻り、奥のターゲット突き抜けで爆光！）
      var cb = st.captiveBall;
      cb.flash = Math.max(0, cb.flash - rawDt * 3.0);
      cb.cd = Math.max(0, cb.cd - rawDt);
      cb.vz += 18.0 * simDt;
      cb.z += cb.vz * simDt;
      if (cb.z < cb.minZ) {
        cb.z = cb.minZ; cb.vz = Math.abs(cb.vz) * 0.65 + 4.0;
        if (cb.cd <= 0) {
          cb.cd = 0.55; cb.flash = 1.0; cb.hits++;
          core.addScore(3000);
          core.state.combo++; core.state.comboTimer = 3.2;
          core.state.camShake = Math.max(core.state.camShake, 0.36);
          awardShards(90, cb.x, cb.minZ, events, true);
          advanceClock(2, events, cb.x, cb.minZ);
          triggerDoors(1, events, cb.x, cb.minZ);
          events.push({ type: 'captive_strike', hits: cb.hits, x: cb.x, z: cb.minZ });
        }
      }
      if (cb.z > cb.maxZ) { cb.z = cb.maxZ; cb.vz = -Math.abs(cb.vz) * 0.28; if (Math.abs(cb.vz) < 0.8) cb.vz = 0; }
      // ★v4.0 ③ 黄金の天球儀（オーラリー）回転減衰
      st.orrery.angle += st.orrery.vel * rawDt;
      st.orrery.vel += (1.5 - st.orrery.vel) * Math.min(1, rawDt * 1.4);
      st.orrery.flash = Math.max(0, st.orrery.flash - rawDt * 2.6);
      st.orrery.cd = Math.max(0, st.orrery.cd - rawDt);
      for (var jStep = 0; jStep < st.jewels.length; jStep++) {
        st.jewels[jStep].flash = Math.max(0, st.jewels[jStep].flash - rawDt * 3.2);
        st.jewels[jStep].cd = Math.max(0, st.jewels[jStep].cd - rawDt);
      }
      for (var pStep = 0; pStep < st.posts.length; pStep++) st.posts[pStep].flash = Math.max(0, st.posts[pStep].flash - rawDt * 4.0);

      // 物理スピナー（星車輪）の減衰回転＆連続星のかけら加算！
      if (st.spinner.vel > 0.8) {
        st.spinner.angle += st.spinner.vel * rawDt * 0.7;
        st.spinner.vel *= Math.exp(-1.9 * rawDt);
        st.spinner.acc += st.spinner.vel * rawDt * 0.35;
        while (st.spinner.acc >= 1.0) {
          st.spinner.acc -= 1.0;
          st.spinner.flash = 0.9;
          awardShards(8, st.spinner.x, st.spinner.z, events, false);
          chargeDoorGauge(0.08, events, st.spinner.x, st.spinner.z);
          events.push({ type: 'spinner_tick', x: st.spinner.x, z: st.spinner.z });
        }
      }

      // チャンスタイム管理（終了時は必ず zoom -> 0 で固定カメラ復帰）
      if (ct.bannerTimer > 0) {
        ct.bannerTimer = Math.max(0, ct.bannerTimer - rawDt);
        if (ct.bannerTimer <= 0) ct.bannerText = '';
      }
      var inDramatic = ws.altarNear || ts.active;
      if (ct.active) {
        if (!inDramatic) ct.timer = Math.max(0, ct.timer - rawDt);
        if (!inDramatic && ct.timer <= 0) {
          ct.active = false; ct.targetZoom = 0; ct.spotlight = 0;
        } else if (!inDramatic) {
          ct.targetZoom = 0; ct.spotlight = Math.max(0, ct.spotlight - rawDt * 2.2);
        }
      } else {
        ct.targetZoom = 0; ct.spotlight = Math.max(0, ct.spotlight - rawDt * 3.0);
      }
      ct.zoom += (ct.targetZoom - ct.zoom) * Math.min(1, rawDt * (ct.targetZoom > ct.zoom ? 7.5 : 5.5));
      if (ct.targetZoom === 0 && ct.zoom < 0.004) ct.zoom = 0;

      // 星の歯車回転
      ws.gearVel = ws.altarNear ? 1.15 : (qs.active ? 2.6 : 1.85);
      ws.gearAngle += simDt * ws.gearVel;

      // バネ減衰の月の扉
      if (qs.active) { dr.openTimer = 1.0; dr.targetAngle = 1.0; }
      else if (dr.openTimer > 0) {
        dr.openTimer = Math.max(0, dr.openTimer - rawDt);
        dr.targetAngle = 1.0;
        if (dr.openTimer <= 0 && dr.openQueue > 0) dr.pauseTimer = 0.44;
      } else if (dr.pauseTimer > 0) {
        dr.pauseTimer = Math.max(0, dr.pauseTimer - rawDt);
        dr.targetAngle = 0.0;
        if (dr.pauseTimer <= 0 && dr.openQueue > 0) {
          dr.openQueue--; dr.openTimer = 2.8; dr.angleVel += 4.3;
          events.push({ type: 'door_open', opens: 1, boosted: false, x: PLAY_CX, z: -14.0 });
        }
      } else { dr.targetAngle = 0.0; }
      dr.angleVel += ((dr.targetAngle - dr.angle) * 76.0 - dr.angleVel * 10.5) * rawDt;
      dr.angle = core.clamp(dr.angle + dr.angleVel * rawDt, 0, 1.12);
      if (dr.angle <= 0 && dr.angleVel < 0) dr.angleVel = -dr.angleVel * 0.22;

      if (ws.phase !== 'seesaw') {
        ws.seesawAngVel += (-ws.seesawAngle * 5.2 - ws.seesawAngVel * 2.4) * rawDt;
        ws.seesawAngle = core.clamp(ws.seesawAngle + ws.seesawAngVel * rawDt, -0.45, 0.45);
      }

      // 月の工房内部：本物の2D物理シミュレーション
      if (ws.phase !== 'idle') {
        var heldBall = null;
        for (var hb = 0; hb < core.state.balls.length; hb++) {
          if (core.state.balls[hb].id === ws.ballId) { heldBall = core.state.balls[hb]; break; }
        }
        if (!heldBall) { ws.phase = 'idle'; ws.ballPos = null; ws.altarNear = false; }
        else {
          ws.t += simDt;
          var wSteps = 4, wDt = simDt / wSteps;
          if (ws.phase === 'star_rail') {
            for (var sr = 0; sr < wSteps; sr++) {
              var targetX = 3.1 - Math.max(0, (ws.wz + 13.6) / 3.8) * 1.45;
              ws.wvx += (targetX - ws.wx) * 18.0 * wDt;
              ws.wvx *= Math.exp(-3.5 * wDt);
              ws.wvz += 15.0 * wDt;
              ws.wx += ws.wvx * wDt; ws.wz += ws.wvz * wDt;
            }
            ws.ballPos = { x: ws.wx, z: ws.wz }; heldBall.x = ws.wx; heldBall.z = ws.wz;
            if (ws.wz >= -9.65) {
              ws.phase = 'gear'; ws.t = 0; ws.settleT = 0;
              ws.wx = PLAY_CX + 1.45; ws.wz = -9.25; ws.wvx = -2.2; ws.wvz = 4.4;
              events.push({ type: 'gear_enter', starRail: true, x: ws.wx, z: ws.wz });
            }
          } else if (ws.phase === 'seesaw') {
            var pivotX = PLAY_CX, pivotZ = -11.3, halfW = 2.85, dropped = false, spilled = 0;
            for (var ss = 0; ss < wSteps; ss++) {
              ws.wvz += 16.5 * wDt; ws.wx += ws.wvx * wDt; ws.wz += ws.wvz * wDt;
              var relX = ws.wx - pivotX;
              var boardZ = pivotZ + Math.tan(ws.seesawAngle) * relX;
              var onBoard = Math.abs(relX) <= halfW;
              var overGap = Math.abs(relX) < 0.68 && Math.abs(ws.seesawAngle) < 0.14 && ws.t > 0.32;
              if (onBoard && !overGap && ws.wz >= boardZ - 0.56 && ws.wz <= boardZ + 0.65) {
                ws.wz = boardZ - 0.56;
                if (ws.wvz > 1.2) ws.seesawAngVel += relX * ws.wvz * 0.12;
                ws.seesawAngVel += (relX * 5.4 - ws.seesawAngle * 4.2 - ws.seesawAngVel * 1.6) * wDt;
                ws.wvx += Math.sin(ws.seesawAngle) * 19.5 * wDt;
                ws.wvx *= Math.exp(-0.55 * wDt);
                if (ws.wvz > 0) ws.wvz = -ws.wvz * 0.14;
              } else {
                ws.seesawAngVel += (-ws.seesawAngle * 5.8 - ws.seesawAngVel * 2.0) * wDt;
              }
              ws.seesawAngle = core.clamp(ws.seesawAngle + ws.seesawAngVel * wDt, -0.44, 0.44);
              if (ws.wx < PLAY_CX - 3.6) { ws.wx = PLAY_CX - 3.6; ws.wvx = Math.abs(ws.wvx) * 0.5; }
              if (ws.wx > PLAY_CX + 3.6) { ws.wx = PLAY_CX + 3.6; ws.wvx = -Math.abs(ws.wvx) * 0.5; }
              if (ws.wz > -10.15) { if (Math.abs(ws.wx - PLAY_CX) < 1.55) { dropped = true; break; } else { spilled = ws.wx >= PLAY_CX ? 1 : -1; break; } }
              if (Math.abs(relX) > halfW + 0.25 && ws.wz > pivotZ - 0.2) { spilled = relX >= 0 ? 1 : -1; break; }
            }
            ws.ballPos = { x: ws.wx, z: ws.wz }; heldBall.x = ws.wx; heldBall.z = ws.wz;
            if (dropped) {
              ws.phase = 'gear'; ws.t = 0; ws.settleT = 0; ws.wz = -9.45; ws.wvz = core.clamp(ws.wvz, 3.2, 6.5);
              events.push({ type: 'gear_enter', starRail: false, x: ws.wx, z: ws.wz });
            } else if (spilled !== 0 || ws.t > 3.2) {
              ws.phase = 'idle'; ws.ballPos = null; ws.altarNear = false;
              heldBall.holdByTable = false;
              heldBall.x = PLAY_CX + (spilled || 1) * 3.3; heldBall.z = -2.2;
              heldBall.vx = (spilled || 1) * 7.2; heldBall.vz = 13.8;
              st.nearMissBoost = Math.min(1.6, st.nearMissBoost + 0.65);
              awardShards(35, heldBall.x, heldBall.z, events, false);
              events.push({ type: 'near_miss', closeness: 0.45, shards: 35, boostSec: 0.65, x: heldBall.x, z: heldBall.z });
            }
          } else if (ws.phase === 'gear') {
            var gCx = PLAY_CX, gCz = -6.8, bowlR = 3.25, pocketRingR = 2.02, pinR = 0.34, ballWr = 0.48, settled = -1;
            for (var gs = 0; gs < wSteps; gs++) {
              var dxC = ws.wx - gCx, dzC = ws.wz - gCz, distC = Math.hypot(dxC, dzC) || 1e-4;
              ws.wvz += 7.2 * wDt;
              var pullR = (distC - pocketRingR) * 6.8;
              ws.wvx -= (dxC / distC) * pullR * wDt; ws.wvz -= (dzC / distC) * pullR * wDt;
              ws.wvx += (-dzC * ws.gearVel * 0.42 - ws.wvx) * 1.15 * wDt;
              ws.wvz += ( dxC * ws.gearVel * 0.42 - ws.wvz) * 1.15 * wDt;
              ws.wx += ws.wvx * wDt; ws.wz += ws.wvz * wDt;

              dxC = ws.wx - gCx; dzC = ws.wz - gCz; distC = Math.hypot(dxC, dzC) || 1e-4;
              if (distC > bowlR - ballWr) {
                var bnx = dxC / distC, bnz = dzC / distC;
                ws.wx = gCx + bnx * (bowlR - ballWr); ws.wz = gCz + bnz * (bowlR - ballWr);
                var bvn = ws.wvx * bnx + ws.wvz * bnz;
                if (bvn > 0) { ws.wvx -= 1.58 * bvn * bnx; ws.wvz -= 1.58 * bvn * bnz; }
              }
              if (distC < 0.72 + ballWr) {
                var hnx = dxC / distC, hnz = dzC / distC;
                ws.wx = gCx + hnx * (0.72 + ballWr); ws.wz = gCz + hnz * (0.72 + ballWr);
                var hvn = ws.wvx * hnx + ws.wvz * hnz;
                if (hvn < 0) { ws.wvx -= 1.62 * hvn * hnx; ws.wvz -= 1.62 * hvn * hnz; }
              }
              for (var pk = 0; pk < 5; pk++) {
                var pinA = ws.gearAngle + (pk + 0.5) * (Math.PI * 2 / 5);
                var px = gCx + Math.cos(pinA) * pocketRingR, pz = gCz + Math.sin(pinA) * pocketRingR;
                var pdx = ws.wx - px, pdz = ws.wz - pz, pd = Math.hypot(pdx, pdz), minPd = pinR + ballWr;
                if (pd < minPd && pd > 1e-5) {
                  var pnx = pdx / pd, pnz = pdz / pd;
                  ws.wx = px + pnx * minPd; ws.wz = pz + pnz * minPd;
                  var pinVx = -Math.sin(pinA) * pocketRingR * ws.gearVel, pinVz = Math.cos(pinA) * pocketRingR * ws.gearVel;
                  var rvn = (ws.wvx - pinVx) * pnx + (ws.wvz - pinVz) * pnz;
                  if (rvn < 0) { ws.wvx -= 1.68 * rvn * pnx; ws.wvz -= 1.68 * rvn * pnz; }
                }
              }
              var bestPk = -1, bestDist = 99;
              for (var kp = 0; kp < 5; kp++) {
                var kAng = ws.gearAngle + kp * (Math.PI * 2 / 5);
                var kx = gCx + Math.cos(kAng) * pocketRingR, kz = gCz + Math.sin(kAng) * pocketRingR;
                var kd = Math.hypot(ws.wx - kx, ws.wz - kz);
                if (kd < bestDist) { bestDist = kd; bestPk = kp; }
                if (kd < 0.92 && kd > 1e-4) {
                  var pull = (0.92 - kd) * 16.5 * wDt;
                  ws.wvx += ((kx - ws.wx) / kd) * pull; ws.wvz += ((kz - ws.wz) / kd) * pull;
                  var pkVx = -Math.sin(kAng) * pocketRingR * ws.gearVel, pkVz = Math.cos(kAng) * pocketRingR * ws.gearVel;
                  ws.wvx += (pkVx - ws.wvx) * 4.5 * wDt; ws.wvz += (pkVz - ws.wvz) * 4.5 * wDt;
                }
              }
              if (bestDist < 0.58 && ws.t > 0.65) { ws.settleT += wDt; if (ws.settleT >= 0.24) { settled = bestPk; break; } }
              else ws.settleT = Math.max(0, ws.settleT - wDt * 2.0);
            }

            var altarX = gCx + Math.cos(ws.gearAngle) * pocketRingR, altarZ = gCz + Math.sin(ws.gearAngle) * pocketRingR;
            ws.altarDist = Math.hypot(ws.wx - altarX, ws.wz - altarZ);
            if (ws.altarDist < 2.15 && ws.t > 0.18) {
              if (!ws.altarNear) {
                ws.altarNear = true;
                activateChanceTime(altarX, altarZ, '月の祭壇まであと少し……！入れっ！', events, 5.5);
              } else {
                ct.focusX = (altarX + ws.wx) * 0.5; ct.focusZ = (altarZ + ws.wz) * 0.5;
                ct.targetZoom = 0.85; core.state.slowMo = Math.max(core.state.slowMo, 0.58);
              }
              var hbInt = core.clamp(0.11 + ws.altarDist * 0.085, 0.12, 0.30);
              ws.hbTick += rawDt;
              if (ws.hbTick >= hbInt) { ws.hbTick = 0; events.push({ type: 'heartbeat', fast: ws.altarDist < 1.15, x: altarX, z: altarZ }); }
            } else ws.altarNear = false;

            ws.ballPos = { x: ws.wx, z: ws.wz }; heldBall.x = ws.wx; heldBall.z = ws.wz;
            if (settled < 0 && ws.t > 4.2) {
              var mD = 99;
              for (var fp = 0; fp < 5; fp++) {
                var fA = ws.gearAngle + fp * (Math.PI * 2 / 5);
                var fd = Math.hypot(ws.wx - (gCx + Math.cos(fA) * pocketRingR), ws.wz - (gCz + Math.sin(fA) * pocketRingR));
                if (fd < mD) { mD = fd; settled = fp; }
              }
            }
            if (settled >= 0) {
              ws.altarNear = false; ws.phase = 'idle'; ws.ballPos = null; heldBall.holdByTable = false;
              if (settled === 0) {
                heldBall.x = PLAY_CX; heldBall.z = -2.0; heldBall.vx = (core.rand() - 0.5) * 8.0; heldBall.vz = 14.5;
                startTreasureShelf(events);
              } else {
                var adj = (settled === 1 || settled === 4);
                var bShards = adj ? 80 : 45, bSec = adj ? 1.15 : 0.60;
                st.nearMissBoost = Math.min(1.8, st.nearMissBoost + bSec);
                heldBall.x = PLAY_CX + (settled <= 2 ? 2.5 : -2.5); heldBall.z = -2.0;
                heldBall.vx = (settled <= 2 ? 7.5 : -7.5); heldBall.vz = 15.0;
                awardShards(bShards, PLAY_CX, -6.8, events, adj);
                setChanceBanner(adj ? '超おしい！次回、月の扉が長く開く！' : 'ナイストライ！星のかけらGET！', 1.45);
                ct.targetZoom = 0; ct.timer = Math.min(ct.timer, 0.25);
                events.push({ type: 'near_miss', closeness: adj ? 0.9 : 0.5, shards: bShards, boostSec: bSec, x: PLAY_CX, z: -6.8 });
              }
            }
          } else if (ws.phase === 'quest_step') {
            ws.wz += 12.5 * rawDt; ws.ballPos = { x: PLAY_CX, z: ws.wz }; heldBall.x = PLAY_CX; heldBall.z = ws.wz;
            if (ws.wz >= -6.8) {
              ws.phase = 'idle'; ws.ballPos = null; heldBall.holdByTable = false;
              heldBall.x = PLAY_CX; heldBall.z = -1.8; heldBall.vx = (core.rand() - 0.5) * 11.0; heldBall.vz = 16.0;
              var pay = qs.grade === 'gold' ? 280 : (qs.grade === 'silver' ? 210 : 160);
              qs.shardsEarned += pay;
              awardShards(pay, PLAY_CX, -6.8, events, true);
              core.state.shockwave = 0.75; core.state.camShake = 0.55;
              events.push({ type: 'quest_step_clear', step: qs.step, maxSteps: qs.maxSteps, pay: pay, x: PLAY_CX, z: -6.8 });
              if (qs.step >= qs.maxSteps) {
                var rShare = qs.grade === 'gold' ? st.relicPool : Math.round(st.relicPool * (qs.grade === 'silver' ? 0.5 : 0.3));
                qs.shardsEarned += rShare; awardShards(rShare, PLAY_CX, -6.8, events, true);
                if (qs.grade === 'gold') st.relicPool = 1500; else st.relicPool = Math.max(1500, st.relicPool - Math.round(rShare * 0.4));
                events.push({ type: 'quest_complete', relicShards: rShare, totalEarned: qs.shardsEarned, grade: qs.grade, x: PLAY_CX, z: -7.0 });
                qs.active = false; qs.step = 0; qs.maxSteps = 0; core.state.feverTimer = 0;
              } else qs.step++;
            }
          }
        }
      }

      // 宝箱の3段棚（銅[-5.2,-1.7] / 銀[-1.7,1.7] / 金[1.7,5.2]）：物理コロコロ＋金の縁揺れ＋溜め＋昇格＋開封
      if (ts.active) {
        ts.timer += rawDt;
        if (ts.phase === 'rolling') {
          var sSteps = 4, sDt = simDt / sSteps, rims = [-1.7, 1.7];
          for (var ss2 = 0; ss2 < sSteps; ss2++) {
            var rf = 0, rh = 0;
            for (var rp = 0; rp < 2; rp++) {
              var dR = ts.bx - rims[rp];
              var gv = Math.exp(-(dR * dR) / (2 * 0.36 * 0.36));
              rh += gv * 0.95; rf += (dR / (0.36 * 0.36)) * gv * 2.15;
            }
            ts.bvx += rf * sDt; ts.bvx *= Math.exp(-1.12 * sDt); ts.bx += ts.bvx * sDt; ts.by = rh;
            if (ts.bx < -4.9) { ts.bx = -4.9; ts.bvx = Math.abs(ts.bvx) * 0.62; events.push({ type: 'shelf_tick', x: PLAY_CX + ts.bx, z: -7.2 }); }
            if (ts.bx >  4.9) { ts.bx =  4.9; ts.bvx = -Math.abs(ts.bvx) * 0.62; events.push({ type: 'shelf_tick', x: PLAY_CX + ts.bx, z: -7.2 }); }
          }
          var cz = ts.bx < -1.7 ? 0 : (ts.bx < 1.7 ? 1 : 2);
          if (cz !== ts.lastZone) { ts.lastZone = cz; events.push({ type: 'shelf_tick', zone: cz, x: PLAY_CX + ts.bx, z: -7.2 }); }

          var dGold = Math.abs(ts.bx - 1.7), dSilver = Math.abs(ts.bx + 1.7);
          if ((dGold < 0.95 || dSilver < 0.78) && Math.abs(ts.bvx) < 5.2) {
            if (!ts.rimWobble) {
              ts.rimWobble = true;
              var isGoldE = dGold <= dSilver;
              activateChanceTime(PLAY_CX + ts.bx * 0.65, -7.2, isGoldE ? '金の棚まであと一歩……越えろっ!!' : '銀の棚の縁で揺れている……!!', events, 6.0);
              events.push({ type: 'shelf_rim_wobble', goldEdge: isGoldE, bx: ts.bx, x: PLAY_CX + ts.bx, z: -7.2 });
            }
            ts.rimWobbleTime += rawDt;
            core.state.slowMo = Math.max(core.state.slowMo, 0.68);
            ct.focusX = PLAY_CX + ts.bx * 0.65; ct.focusZ = -7.2; ct.targetZoom = 0.95;
            ct.hbTick += rawDt;
            if (ct.hbTick >= 0.16) { ct.hbTick = 0; events.push({ type: 'heartbeat', fast: true, x: PLAY_CX + ts.bx, z: -7.2 }); }
          }

          var onPeak = Math.abs(ts.bx - 1.7) < 0.12 || Math.abs(ts.bx + 1.7) < 0.12;
          if (onPeak && Math.abs(ts.bvx) < 0.25) ts.bvx += (ts.bx >= 1.7 || (ts.bx < 0 && ts.bx >= -1.7)) ? 0.85 : -0.85;
          if ((Math.abs(ts.bvx) < 0.22 && !onPeak && ts.timer > 0.6) || ts.timer > 5.2) {
            ts.bvx = 0; ts.grade = ts.bx >= 1.7 ? 'gold' : (ts.bx >= -1.7 ? 'silver' : 'bronze');
            ts.phase = 'hold'; ts.holdTimer = 0.58; core.state.slowMo = 0;
            setChanceBanner('止まった……！宝箱が開く！', 0.75);
            events.push({ type: 'shelf_settled', grade: ts.grade, rimWobble: ts.rimWobble, bx: ts.bx, x: PLAY_CX, z: -7.2 });
          }
        } else if (ts.phase === 'hold') {
          ts.holdTimer -= rawDt;
          if (ts.holdTimer <= 0) {
            var upProb = ts.rimWobble ? 0.45 : 0.22;
            if (ts.grade !== 'gold' && core.rand() < upProb) {
              ts.upgradedFrom = ts.grade; ts.grade = ts.grade === 'bronze' ? 'silver' : 'gold';
              ts.phase = 'upgrade'; ts.upgradeTimer = 0.78;
              core.state.shockwave = 0.9; core.state.camShake = 0.7;
              setChanceBanner('宝箱の光が昇格した!!', 1.2);
              events.push({ type: 'chest_upgrade', from: ts.upgradedFrom, to: ts.grade, x: PLAY_CX, z: -7.2 });
            } else {
              ts.items = rollTreasureItems(ts.grade);
              ts.shardBonus = ts.grade === 'gold' ? 320 : (ts.grade === 'silver' ? 180 : 100);
              awardShards(ts.shardBonus, PLAY_CX, -7.2, events, true);
              ts.phase = 'reveal'; ts.revealTimer = 1.65;
              core.state.shockwave = 1.0; core.state.camShake = 0.85;
              setChanceBanner(ts.items[0].name + ' をGET!!', 1.6);
              events.push({ type: 'chest_open', grade: ts.grade, upgradedFrom: ts.upgradedFrom, items: ts.items, shards: ts.shardBonus, x: PLAY_CX, z: -7.2 });
            }
          }
        } else if (ts.phase === 'upgrade') {
          ts.upgradeTimer -= rawDt;
          if (ts.upgradeTimer <= 0) {
            ts.items = rollTreasureItems(ts.grade);
            ts.shardBonus = ts.grade === 'gold' ? 360 : 200;
            awardShards(ts.shardBonus, PLAY_CX, -7.2, events, true);
            ts.phase = 'reveal'; ts.revealTimer = 1.65;
            core.state.shockwave = 1.0; core.state.camShake = 0.9;
            setChanceBanner('昇格GET!! ' + ts.items[0].name + '!!', 1.65);
            events.push({ type: 'chest_open', grade: ts.grade, upgradedFrom: ts.upgradedFrom, items: ts.items, shards: ts.shardBonus, x: PLAY_CX, z: -7.2 });
          }
        } else if (ts.phase === 'reveal') {
          ts.revealTimer -= rawDt;
          if (ts.revealTimer <= 0) {
            ts.active = false; ts.phase = 'idle';
            qs.active = true; qs.step = 1; qs.grade = ts.grade;
            qs.maxSteps = ts.grade === 'gold' ? 3 : (ts.grade === 'silver' ? 2 : 1);
            qs.shardsEarned = ts.shardBonus;
            core.state.feverTimer = 30.0;
            core.savePost.shield = core.savePost.maxShield; core.savePost.regenCd = 0;
            ct.active = false; ct.timer = 0; ct.targetZoom = 0; ct.spotlight = 0;
          }
        }
      }
    }

    function onBallSubstep(b, subDt, events) {
      // ★v11.0 HURRY UP! 緊急カウントダウン・ジャックポット直撃（最優先判定）
      if (st.hurryUp.active && !b.inLane && !b.holdByTable && Math.hypot(b.x - st.hurryUp.x, b.z - st.hurryUp.z) < 2.6 + core.BALL_R) {
        var wonVal = st.hurryUp.value;
        st.hurryUp.active = false;
        st.hurryUp.flash = 1.0;
        core.state.shockwave = 0.95; core.state.camShake = 0.72; core.state.zoomPulse = 0.5;
        core.addScore(wonVal * 100);
        awardShards(wonVal, st.hurryUp.x, st.hurryUp.z, events, true);
        events.push({ type: 'hurry_up_hit', value: wonVal, pts: wonVal * 100, x: st.hurryUp.x, z: st.hurryUp.z });
      }
      // A) 二層真鍮クロスランプ飛行中（左奥→上空横断→右側の流れ星レールへ直結！）
      if (b.rampT > 0) {
        b.rampT += subDt * 1.48;
        var rt = Math.min(1, b.rampT), u = 1 - rt;
        b.x = u * u * (-9.0) + 2 * u * rt * (-0.5) + rt * rt * 8.2;
        b.z = u * u * (-17.6) + 2 * u * rt * (-27.6) + rt * rt * (-17.8);
        b.elev = Math.sin(rt * Math.PI) * 3.4;
        b.stuckSec = 0;
        if (b.rampT >= 1.0) {
          b.rampT = 0; b.elev = 0; b.railCd = 1.1;
          st.crossRamp.activeBallId = null;
          st.starRailBoost = true;
          awardShards(60, b.x, b.z, events, true);
          if (enterWorkshop(b, true, events)) return true;
          b.vx = -6.0; b.vz = 13.0;
        }
        return true;
      }

      // B) 月光の磁石ロック（ピタッと吸着して0.62秒溜めた後、月の扉へ向かって狙い澄まし射出！）
      if (st.magnet.holdBallId === b.id && st.magnet.holdTimer > 0) {
        st.magnet.holdTimer -= subDt;
        b.x += (st.magnet.x - b.x) * Math.min(1, subDt * 18.0);
        b.z += (st.magnet.z - b.z) * Math.min(1, subDt * 18.0);
        b.vx = 0; b.vz = 0;
        if (st.magnet.holdTimer <= 0) {
          st.magnet.holdBallId = null;
          st.magnet.armed = false;
          st.magnet.cd = 4.0;
          st.magnet.flash = 1.0;
          triggerDoors(2, events, st.magnet.x, st.magnet.z);
          b.vx = (core.rand() - 0.5) * 4.5;
          b.vz = 24.0; // 開いたばかりの月の扉めがけて一直線！
          core.state.shockwave = 0.78; core.state.camShake = 0.6;
          awardShards(75, st.magnet.x, st.magnet.z, events, true);
          events.push({ type: 'magnet_release', x: st.magnet.x, z: st.magnet.z });
        }
        return true;
      }

      // C) 物理ロック穴ホールド → 1球目ロック＆次球射出 / 2球目ロックで「2球クロックワーク・マルチボール」発動！
      if (st.lockHole.holdBallId === b.id && st.lockHole.holdTimer > 0) {
        st.lockHole.holdTimer -= subDt;
        b.x += (st.lockHole.x - b.x) * Math.min(1, subDt * 18.0);
        b.z += (st.lockHole.z - b.z) * Math.min(1, subDt * 18.0);
        b.vx = 0; b.vz = 0;
        if (st.lockHole.holdTimer <= 0) {
          st.lockHole.holdBallId = null;
          st.lockHole.flash = 1.0;
          b.vx = 10.5; b.vz = 22.0;
          if (st.lockHole.locked >= 2) {
            st.lockHole.locked = 0;
            st.lockHole.lit = false;
            core.state.feverTimer = Math.max(core.state.feverTimer, 18.0);
            core.state.shockwave = 1.0; core.state.camShake = 0.85;
            triggerDoors(3, events, st.lockHole.x, st.lockHole.z);
            awardShards(200, st.lockHole.x, st.lockHole.z, events, true);
            if (core.spawnExtraBall) core.spawnExtraBall(st.lockHole.x + 1.2, st.lockHole.z + 1.4, -8.0, 20.0);
            events.push({ type: 'multiball_rush', x: st.lockHole.x, z: st.lockHole.z });
          } else {
            awardShards(90, st.lockHole.x, st.lockHole.z, events, true);
            events.push({ type: 'ball_locked', count: st.lockHole.locked, x: st.lockHole.x, z: st.lockHole.z });
          }
        }
        return true;
      }

      if (core.state.idleSec >= 4.5 || st.workshop.phase !== 'idle') return false;

      // 0a) 左アウトレーン救済「キックバック」（点灯中に落ちそうになるとバネで超高速打ち返し！）
      if (st.kickback.lit && st.kickback.cd <= 0 && b.x < -9.55 && b.z > 10.8 && b.z < 14.5 && b.vz > 1.0) {
        st.kickback.lit = false;
        st.kickback.cd = 1.2;
        st.kickback.flash = 1.0;
        b.vz = -46.0;
        b.vx = 1.2;
        core.state.shockwave = 0.65; core.state.camShake = 0.55;
        awardShards(45, st.kickback.x, st.kickback.z, events, true);
        events.push({ type: 'kickback_save', x: st.kickback.x, z: st.kickback.z });
        return true;
      }

      // 0b) 左右外周高速オービット（連続ループで倍率アップ＆左キックバック再点灯！）
      if (st.orbits.leftCd <= 0 && b.x < -9.2 && b.z < -8.0 && b.z > -14.5 && b.vz < -10.0) {
        st.orbits.leftCd = 1.1; st.orbits.flashL = 1.0; st.orbits.combo++;
        st.kickback.lit = true; st.kickback.flash = 0.8;
        core.state.multiplier = Math.min(4, 1 + Math.floor(st.orbits.combo / 2));
        awardShards(35 * core.state.multiplier, -10.2, -11.5, events, false);
        chargeDoorGauge(0.20, events, -10.2, -11.5);
        events.push({ type: 'orbit_loop', side: 'left', mult: core.state.multiplier, x: -10.2, z: -11.5 });
      }
      if (st.orbits.rightCd <= 0 && b.x > 7.4 && b.z < -8.0 && b.z > -14.5 && b.vz < -10.0) {
        st.orbits.rightCd = 1.1; st.orbits.flashR = 1.0; st.orbits.combo++;
        core.state.multiplier = Math.min(4, 1 + Math.floor(st.orbits.combo / 2));
        awardShards(35 * core.state.multiplier, 8.4, -11.5, events, false);
        chargeDoorGauge(0.20, events, 8.4, -11.5);
        events.push({ type: 'orbit_loop', side: 'right', mult: core.state.multiplier, x: 8.4, z: -11.5 });
      }

      // 0c) 物理ロック穴（3連ターゲット全倒しで開放→2球ロックでマルチボール・ラッシュ！）
      if (st.lockHole.lit && !st.lockHole.holdBallId && Math.hypot(b.x - st.lockHole.x, b.z - st.lockHole.z) < st.lockHole.r) {
        st.lockHole.locked++;
        st.lockHole.holdBallId = b.id;
        st.lockHole.holdTimer = 0.58;
        st.lockHole.flash = 1.0;
        b.vx = 0; b.vz = 0;
        events.push({ type: 'lock_enter', count: st.lockHole.locked, x: st.lockHole.x, z: st.lockHole.z });
        return true;
      }

      // 1) 左レーン物理スピナー（通過速度に応じて高速回転！）
      if (st.spinner.cd <= 0 && Math.hypot(b.x - st.spinner.x, b.z - st.spinner.z) < st.spinner.r + core.BALL_R * 0.4) {
        var spd = Math.hypot(b.vx, b.vz);
        if (spd > 8.0) {
          st.spinner.cd = 0.35;
          st.spinner.vel = Math.min(46.0, st.spinner.vel + spd * 0.85);
          st.spinner.flash = 1.0;
          events.push({ type: 'spinner_hit', vel: st.spinner.vel, x: st.spinner.x, z: st.spinner.z });
        }
      }

      // 2) 左奥・二層真鍮クロスランプ入口（上向き高速ショット or 右上フリッパーからのクロスショットで上空レールへ！）
      if (b.railCd <= 0 && (b.vz < -10.0 || b.vx < -14.0) && Math.hypot(b.x - st.crossRamp.entryX, b.z - st.crossRamp.entryZ) < st.crossRamp.entryR) {
        b.rampT = 0.01;
        st.crossRamp.flash = 1.0;
        st.crossRamp.activeBallId = b.id;
        core.state.shockwave = 0.55;
        events.push({ type: 'cross_ramp', x: st.crossRamp.entryX, z: st.crossRamp.entryZ });
        return true;
      }

      // 3) 月光の磁石ロック吸着判定
      if (st.magnet.armed && st.magnet.cd <= 0 && !st.magnet.holdBallId && Math.hypot(b.x - st.magnet.x, b.z - st.magnet.z) < st.magnet.r) {
        st.magnet.holdBallId = b.id;
        st.magnet.holdTimer = 0.62;
        st.magnet.flash = 1.0;
        b.vx = 0; b.vz = 0;
        events.push({ type: 'magnet_hold', x: st.magnet.x, z: st.magnet.z });
        return true;
      }

      // 4) 星の鍵穴（★1 / ★2）
      for (var ci = 0; ci < st.keyholes.length; ci++) {
        var kh = st.keyholes[ci];
        if (kh.cd <= 0 && Math.hypot(b.x - kh.x, b.z - kh.z) < kh.r + core.BALL_R * 0.45) {
          kh.cd = 0.85; kh.flash = 1.0;
          core.state.combo++; core.state.comboTimer = 3.2;
          awardShards(kh.opens >= 2 ? 60 : 30, kh.x, kh.z, events, kh.opens >= 2);
          advanceClock(kh.opens >= 2 ? 2 : 1, events, kh.x, kh.z);
          events.push({ type: 'keyhole', id: kh.id, opens: kh.opens, x: kh.x, z: kh.z });
          triggerDoors(kh.opens, events, kh.x, kh.z);
        }
      }

      // 4b) ★③ 上部3連ロールオーバーレーン（金属仕切り＋スキルショット＆3連倍率UP！）
      if (b.z < -25.2 && b.z > -30.5 && !b.inLane) {
        var rxs = [-4.35, -2.05, 0.25, 2.55];
        for (var rg = 0; rg < 4; rg++) core.collideSegment(b, rxs[rg], -29.3, rxs[rg], -26.4, 0.55, 0);
        for (var rl = 0; rl < 3; rl++) {
          if (st.rollovers.cds[rl] <= 0 && Math.abs(b.x - st.rollovers.xs[rl]) < 1.05 && Math.abs(b.z - st.rollovers.z) < 1.25) {
            st.rollovers.cds[rl] = 1.1;
            var isSkill = st.rollovers.skillWindow > 0 && st.rollovers.lanes[rl];
            st.rollovers.lanes[rl] = true;
            if (isSkill) {
              st.rollovers.skillWindow = 0;
              core.state.multiplier = Math.min(4, (core.state.multiplier || 1) + 1);
              core.addScore(5000);
              awardShards(120, st.rollovers.xs[rl], st.rollovers.z, events, true);
              advanceClock(2, events, st.rollovers.xs[rl], st.rollovers.z);
              triggerLightShow(1.4);
              events.push({ type: 'skill_shot', lane: rl, mult: core.state.multiplier, x: st.rollovers.xs[rl], z: st.rollovers.z });
            } else {
              awardShards(18, st.rollovers.xs[rl], st.rollovers.z, events, false);
              events.push({ type: 'rollover_hit', lane: rl, x: st.rollovers.xs[rl], z: st.rollovers.z });
            }
            if (st.rollovers.lanes[0] && st.rollovers.lanes[1] && st.rollovers.lanes[2]) {
              st.rollovers.lanes = [false, false, false];
              core.state.multiplier = Math.min(4, (core.state.multiplier || 1) + 1);
              awardShards(90, PLAY_CX, st.rollovers.z, events, true);
              advanceClock(1, events, PLAY_CX, st.rollovers.z);
              triggerLightShow(1.2);
              events.push({ type: 'rollover_clear', mult: core.state.multiplier, x: PLAY_CX, z: st.rollovers.z });
            }
          }
        }
      }

      // 5) 左壁3連ターゲット（全倒しで物理ロック穴開放＋流れ星レール確定＋磁石帯電＋キックバック点灯！）
      var allDown = true;
      for (var di = 0; di < st.dropTargets.length; di++) {
        var dtg = st.dropTargets[di];
        if (!dtg.down && Math.hypot(b.x - dtg.x, b.z - dtg.z) < dtg.r + core.BALL_R) {
          dtg.down = true; dtg.flash = 1.0;
          b.vx = Math.max(12.0, Math.abs(b.vx) * 0.9);
          awardShards(25, dtg.x, dtg.z, events, false);
          chargeDoorGauge(0.22, events, dtg.x, dtg.z);
        }
        if (!dtg.down) allDown = false;
      }
      if (allDown) {
        for (var dr2 = 0; dr2 < st.dropTargets.length; dr2++) { st.dropTargets[dr2].down = false; st.dropTargets[dr2].flash = 1.0; }
        st.starRailBoost = true;
        st.magnet.armed = true;
        st.lockHole.lit = true; st.lockHole.flash = 1.0;
        st.kickback.lit = true; st.kickback.flash = 1.0;
        triggerDoors(2, events, -11.4, -5.4);
        advanceClock(2, events, -11.4, -5.4);
        triggerLightShow(1.5);
        awardShards(150, -11.4, -5.4, events, true);
        events.push({ type: 'drop_bank_clear', x: -11.4, z: -5.4 });
      }

      // 6) 右上流れ星レール入口
      if (Math.hypot(b.x - 8.6, b.z - (-18.2)) < 1.55 && b.vz < -2.0 && (st.doors.angle > 0.15 || st.starRailBoost || st.quest.active)) {
        if (enterWorkshop(b, true, events)) return true;
      }

      // 7) 月の扉ブレードの本物の線分衝突判定
      var dAng = st.doors.angle || 0;
      for (var dSide = -1; dSide <= 1; dSide += 2) {
        var hx = PLAY_CX + dSide * 5.6, hz = -13.6;
        var bRot = dSide === -1 ? (-0.18 - dAng * 0.92) : (Math.PI + 0.18 + dAng * 0.92);
        var ex = hx + Math.cos(bRot) * 4.4, ez = hz + Math.sin(bRot) * 4.4;
        if (core.collideSegment(b, hx, hz, ex, ez, 0.78, dAng > 0.35 ? 2.5 : 5.5)) {
          events.push({ type: 'door_bounce', open: dAng > 0.35, x: b.x, z: b.z });
        }
      }

      // 8) 開放中の月の扉中央から工房へ進入
      if (dAng > 0.28 && Math.abs(b.x - PLAY_CX) < 2.55 && b.z > -15.0 && b.z < -12.0) {
        if (enterWorkshop(b, false, events)) return true;
      }

      // 9) ★v4.0 ① キャプティブボール（檻の左右ガイド壁＋黄金玉とのビリヤード玉突き物理！）
      var cb = st.captiveBall;
      if (b.z > -2.4 && b.z < 2.2 && b.x > -9.2 && b.x < -5.8) {
        core.collideSegment(b, cb.x - 0.85, -1.7, cb.x - 0.85, 1.0, 0.5, 0);
        core.collideSegment(b, cb.x + 0.85, -1.7, cb.x + 0.85, 1.0, 0.5, 0);
        var dxC = b.x - cb.x, dzC = b.z - cb.z;
        var distC = Math.hypot(dxC, dzC), minC = core.BALL_R + 0.62;
        if (distC < minC && distC > 1e-4) {
          var nxC = dxC / distC, nzC = dzC / distC;
          b.x = cb.x + nxC * minC; b.z = cb.z + nzC * minC;
          // 運動量を黄金玉へ伝達（玉突き！）
          if (b.vz < -2.0) {
            cb.vz = Math.min(cb.vz, b.vz * 1.15 - 8.0);
            b.vz = Math.abs(b.vz) * 0.45 + 4.0;
            cb.flash = 0.85;
            events.push({ type: 'captive_hit', x: cb.x, z: cb.z });
          } else {
            b.vx += nxC * 6.0; b.vz += nzC * 6.0;
          }
        }
      }

      // 10) ★v4.0 ③ 3D黄金の天球儀（オーラリー・アーチ通過で高速スピン＆連鎖発光！）
      if (st.orrery.cd <= 0 && Math.abs(b.x - st.orrery.x) < 2.4 && Math.abs(b.z - st.orrery.z) < 0.85) {
        st.orrery.cd = 0.65;
        st.orrery.vel = Math.min(28.0, st.orrery.vel + 14.0);
        st.orrery.flash = 1.0;
        core.state.combo++; core.state.comboTimer = 3.0;
        awardShards(35, st.orrery.x, st.orrery.z, events, false);
        events.push({ type: 'orrery_spin', x: st.orrery.x, z: st.orrery.z });
      }

      // 11) ★v4.0 ④ 3Dジュエル・スタンドアップターゲット（左右計6基：全点灯でコンプリート爆発！）
      var allJewels = true;
      for (var ji = 0; ji < st.jewels.length; ji++) {
        var jw = st.jewels[ji];
        if (jw.cd <= 0 && Math.hypot(b.x - jw.x, b.z - jw.z) < 0.72 + core.BALL_R) {
          jw.cd = 0.45; jw.lit = true; jw.flash = 1.0;
          b.vx = jw.x < 0 ? Math.max(11.0, Math.abs(b.vx) * 0.92) : -Math.max(11.0, Math.abs(b.vx) * 0.92);
          core.state.combo++; core.state.comboTimer = 3.0;
          awardShards(30, jw.x, jw.z, events, false);
          events.push({ type: 'jewel_hit', id: ji, x: jw.x, z: jw.z });
        }
        if (!jw.lit) allJewels = false;
      }
      if (allJewels) {
        for (var jr = 0; jr < st.jewels.length; jr++) { st.jewels[jr].lit = false; st.jewels[jr].flash = 1.0; }
        st.wizard.jewelsCompleted++;
        awardShards(250, PLAY_CX, 2.5, events, true);
        core.addScore(100000);
        advanceClock(2, events, PLAY_CX, 2.5);
        triggerLightShow(1.6);
        triggerHurryUp(1000, events);
        events.push({ type: 'jewel_complete', x: PLAY_CX, z: 2.5 });
        if (st.moonClock.midnightCount >= 1 && !st.wizard.active) {
          triggerWizardMode(events);
        }
      }

      // 12) ★v4.0 ④ 真鍮バウンスポスト＆発光ラバー（6本：カンッ！と小気味よい跳ね返り）
      for (var pi = 0; pi < st.posts.length; pi++) {
        var pt = st.posts[pi];
        var dxP = b.x - pt.x, dzP = b.z - pt.z;
        var distP = Math.hypot(dxP, dzP), minP = core.BALL_R + pt.r;
        if (distP < minP && distP > 1e-4) {
          var nxP = dxP / distP, nzP = dzP / distP;
          b.x = pt.x + nxP * minP; b.z = pt.z + nzP * minP;
          var vnP = b.vx * nxP + b.vz * nzP;
          if (vnP < 0) {
            b.vx -= 1.85 * vnP * nxP; b.vz -= 1.85 * vnP * nzP;
            pt.flash = 1.0;
            awardShards(12, pt.x, pt.z, events, false);
            events.push({ type: 'post_bounce', x: pt.x, z: pt.z });
          }
        }
      }

      // 13) ★v11.0 3段階破壊「クロックワーク城門」→ 破壊で「3Dカラクリ守護者ボス」出現！
      if (!st.gate.broken && st.gate.cd <= 0 && Math.abs(b.x - st.gate.x) < 3.4 && Math.abs(b.z - st.gate.z) < 1.15) {
        st.gate.cd = 0.42;
        var gDmg = (core.state.element === 1 || (core.state.gears && core.state.gears.flame_breaker)) ? 2 : 1;
        st.gate.hp = Math.max(0, st.gate.hp - gDmg);
        st.gate.flash = 1.0;
        b.vz = Math.abs(b.vz) * 0.88 + 9.0;
        b.vx += (core.rand() - 0.5) * 6.0;
        core.state.combo++; core.state.comboTimer = 3.2;
        core.state.artsCharge = Math.min(100, (core.state.artsCharge || 0) + 18);
        core.state.camShake = Math.max(core.state.camShake, 0.38);
        core.addScore(15000 * gDmg);
        awardShards(35, st.gate.x, st.gate.z, events, false);
        if (st.gate.hp <= 0) {
          st.gate.broken = true;
          st.boss.active = true;
          st.boss.maxHp = 5 + (st.boss.level - 1) * 2;
          st.boss.hp = st.boss.maxHp;
          st.boss.cd = 0.55;
          st.boss.flash = 1.0;
          core.state.shockwave = 0.9; core.state.camShake = 0.72;
          triggerDoors(2, events, st.gate.x, st.gate.z);
          triggerLightShow(1.8);
          core.addScore(50000);
          events.push({ type: 'gate_break', bossLevel: st.boss.level, x: st.gate.x, z: st.gate.z });
        } else {
          events.push({ type: 'gate_hit', hp: st.gate.hp, maxHp: st.gate.maxHp, dmg: gDmg, x: st.gate.x, z: st.gate.z });
        }
      }

      // 14) ★v11.0 3Dカラクリ守護者ボス戦（HP削り→トドメ0.45秒スロー＆大爆発＆秘宝ドロップ！）
      if (st.boss.active && st.boss.cd <= 0) {
        var dxB = b.x - st.boss.x, dzB = b.z - st.boss.z;
        var distB = Math.hypot(dxB, dzB);
        if (distB < 2.15 + core.BALL_R) {
          st.boss.cd = 0.42;
          var bDmg = (core.state.element === 1 || (core.state.gears && core.state.gears.flame_breaker)) ? 2 : 1;
          st.boss.hp = Math.max(0, st.boss.hp - bDmg);
          st.boss.flash = 1.0;
          var nxB = distB > 1e-4 ? dxB / distB : 0;
          var nzB = distB > 1e-4 ? dzB / distB : 1;
          b.vx = nxB * 24.0 + (core.rand() - 0.5) * 6.0;
          b.vz = Math.max(12.0, nzB * 24.0);
          core.state.combo++; core.state.comboTimer = 3.5;
          core.state.artsCharge = Math.min(100, (core.state.artsCharge || 0) + 20);
          core.state.hitStop = Math.max(core.state.hitStop, 0.025);
          core.state.camShake = Math.max(core.state.camShake, 0.55);
          core.addScore(50000 * bDmg);
          awardShards(60, st.boss.x, st.boss.z, events, true);
          if (st.boss.hp <= 0) {
            st.boss.active = false;
            st.boss.defeated++;
            var clearedLv = st.boss.level;
            st.boss.level++;
            st.gate.broken = false;
            st.gate.hp = st.gate.maxHp;
            // トドメ0.45秒スロー演出＋250,000 PTS＋秘宝ドロップ＋マルチボール＋HURRY UP!
            core.state.slowMo = 0.88;
            core.state.zoomPulse = 0.72;
            core.state.shockwave = 1.0;
            core.state.camShake = 0.95;
            core.addScore(250000 * clearedLv);
            advanceClock(4, events, st.boss.x, st.boss.z);
            grantInstantTreasure('gold', events, st.boss.x, st.boss.z);
            triggerHurryUp(1500, events);
            if (core.state.balls.length < 3) core.spawnExtraBall(PLAY_CX, -14.0, (core.rand() - 0.5) * 14.0, 15.0);
            events.push({ type: 'boss_defeat', level: clearedLv, pts: 250000 * clearedLv, x: st.boss.x, z: st.boss.z });
          } else {
            events.push({ type: 'boss_hit', hp: st.boss.hp, maxHp: st.boss.maxHp, level: st.boss.level, x: st.boss.x, z: st.boss.z });
          }
        }
      }

      // 15) ★v11.0 HURRY UP! 緊急カウントダウン・ジャックポット直撃
      if (st.hurryUp.active && Math.hypot(b.x - st.hurryUp.x, b.z - st.hurryUp.z) < 2.6 + core.BALL_R) {
        var wonVal = st.hurryUp.value;
        st.hurryUp.active = false;
        st.hurryUp.flash = 1.0;
        core.state.shockwave = 0.95; core.state.camShake = 0.72; core.state.zoomPulse = 0.5;
        core.addScore(wonVal * 100);
        awardShards(wonVal, st.hurryUp.x, st.hurryUp.z, events, true);
        events.push({ type: 'hurry_up_hit', value: wonVal, pts: wonVal * 100, x: st.hurryUp.x, z: st.hurryUp.z });
      }

      return false;
    }

    function setCabinetTheme(idx) { st.cabinetTheme = ((idx || 0) % 4 + 4) % 4; return st.cabinetTheme; }
    function cycleCabinetTheme() { return setCabinetTheme(st.cabinetTheme + 1); }

    return {
      state: st,
      reset: reset,
      onStep: onStep,
      onBallSubstep: onBallSubstep,
      onLaunch: onLaunch,
      onFlipperPress: onFlipperPress,
      isHoldingPlayfield: function () { return !!st.treasureShelf.active; },
      getRenderExtras: function () {
        var rMask = (st.rollovers.lanes[0] ? 1 : 0) + (st.rollovers.lanes[1] ? 2 : 0) + (st.rollovers.lanes[2] ? 4 : 0);
        var jMask = 0;
        for (var jm = 0; jm < st.jewels.length; jm++) if (st.jewels[jm].lit) jMask += (1 << jm);
        return {
          spinner: st.spinner,
          doorGauge: st.doorGauge,
          chanceZoom: st.chanceTime.zoom,
          chanceFocusX: st.chanceTime.focusX,
          chanceFocusZ: st.chanceTime.focusZ,
          clockHour: st.moonClock.displayHour,
          giLevel: st.gi.level,
          rolloverMask: rMask,
          skillActive: st.rollovers.skillWindow > 0 ? 1 : 0,
          midnightActive: st.moonClock.midnightTimer > 0 ? 1 : 0,
          wizardActive: st.wizard.active ? 1 : 0,
          wizardTimer: st.wizard.timer || 0,
          captiveZ: st.captiveBall.z,
          captiveFlash: st.captiveBall.flash,
          orreryAng: st.orrery.angle,
          jewelMask: jMask
        };
      },
      triggerDoors: triggerDoors,
      enterWorkshop: enterWorkshop,
      startTreasureShelf: startTreasureShelf,
      advanceClock: advanceClock,
      triggerWizardMode: triggerWizardMode,
      loadCannon: loadCannon,
      fireCannon: fireCannon,
      triggerHurryUp: triggerHurryUp,
      addBonusShards: addBonusShards,
      triggerLightShow: triggerLightShow,
      setCabinetTheme: setCabinetTheme,
      cycleCabinetTheme: cycleCabinetTheme
    };
  }

  return { WORLD_PRESET: WORLD_PRESET, BUMPERS: BUMPERS, createTable: createTable };
}));
