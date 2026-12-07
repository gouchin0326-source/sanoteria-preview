(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriTableRegistry = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ★[C07/F-11] 全テーブル共通・GPUシェーダー駆動ボールスキン8種（テクスチャ0KB・FPS負荷0）
  var BALL_SKINS = [
    { id: 'chrome',         idx: 0, name: 'クローム銀球',       enName: 'Chrome Silver',    icon: '⚪', unlockText: '初期解放' },
    { id: 'ceramic',        idx: 1, name: '白磁パワーボール',   enName: 'Porcelain Pearl',  icon: '🌕', unlockText: '初期解放' },
    { id: 'gold',           idx: 2, name: '純金ロイヤル球',     enName: 'Royal Gold',       icon: '🟡', unlockText: 'マスタリー★1 または 累計500✦' },
    { id: 'ruby',           idx: 3, name: '月蝕ルビー球',       enName: 'Eclipse Ruby',     icon: '🔴', unlockText: '皆既月食 または ウィザード発動' },
    { id: 'sapphire',       idx: 4, name: '星屑サファイア球',   enName: 'Starlight Sapphire', icon: '🔵', unlockText: 'お宝6種 または マスタリー★2' },
    { id: 'aqua_orb',       idx: 5, name: '深海アクアオーブ',   enName: 'Abyss Aqua Orb',   icon: '🌊', unlockText: '2号台プレイ または 累計1,200✦' },
    { id: 'sakura_crystal', idx: 6, name: '夜桜クリスタル球',   enName: 'Sakura Crystal',   icon: '🌸', unlockText: '3号台プレイ または 累計2,000✦' },
    { id: 'star_astrolabe', idx: 7, name: '星雲アストロラーベ', enName: 'Nebula Astrolabe', icon: '✨', unlockText: '4号台プレイ または 累計3,000✦' }
  ];

  // ★v12.0 ローグライク3択「工房ギア強化モジュール」（1プレイごとに最強台をビルド！）
  var GEAR_MODS = [
    { id: 'flame_breaker',   icon: '🔥', name: '灼熱ブレイカー',     desc: '城門・3Dボスへのダメージ 2倍!!' },
    { id: 'lightning_chain', icon: '⚡', name: '雷鳴チェーン',       desc: 'バンパーヒット時に稲妻連鎖＆+15,000!' },
    { id: 'jewel_overdrive', icon: '💎', name: '宝石オーバードライブ', desc: '星のかけら＆スコア獲得 1.5倍!' },
    { id: 'chrono_sniper',   icon: '❄', name: 'クロノス精密照準',   desc: '落下速度-12%で狙い撃ち超快適!' },
    { id: 'magnet_guard',    icon: '🧲', name: '月光マグネット守護', desc: '中央セーブポスト耐久＆回復速度UP!' },
    { id: 'extra_multiball', icon: '⚙', name: 'カオス増球ギア',     desc: 'マルチボール・ウィザード最大5球化!' }
  ];

  // ★v12.0 任意発動・必殺スキル「ムーンアーツ」（3種から選択可能）
  var MOON_ARTS = [
    { id: 'split',  idx: 0, icon: '✦', name: '分身スプリット', desc: 'その場で鋼球が2球に分裂＋守護!' },
    { id: 'slow',   idx: 1, icon: '⏳', name: 'クロノス・スロー', desc: '5秒間スローモーションで精密狙撃!' },
    { id: 'magnet', idx: 2, icon: '🧲', name: '月光マグネット', desc: '5秒間、落下球を磁力で救い上げる!' }
  ];

  function rollGearChoices(ownedMap, randFn) {
    var r = randFn || Math.random;
    var avail = GEAR_MODS.filter(function (g) { return !(ownedMap && ownedMap[g.id]); });
    if (avail.length < 3) avail = GEAR_MODS.slice();
    var out = [];
    var pool = avail.slice();
    while (out.length < 3 && pool.length > 0) {
      var idx = Math.floor(r() * pool.length) % pool.length;
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }

  var TABLES = {};
  var TABLE_ORDER = [];

  function registerTable(def) {
    if (!def || !def.id) return null;
    if (!TABLES[def.id]) TABLE_ORDER.push(def.id);
    TABLES[def.id] = def;
    return def;
  }

  function getTable(id) {
    return TABLES[id] || (TABLE_ORDER.length ? TABLES[TABLE_ORDER[0]] : null);
  }

  function listTables() {
    return TABLE_ORDER.map(function (id) { return TABLES[id]; });
  }

  // ★1号台「月時計の工房」公式 TableDef マニフェスト（2号台以降も同じ規格で登録）
  registerTable({
    id: 'clockwork_workshop',
    name: '月時計の工房',
    subtitle: 'CLOCKWORK WORKSHOP',
    assets: {
      playfield: './assets/playfield_art.webp',
      backbox: './assets/backbox_art.webp'
    },
    extraBallThresholds: [400, 1200],
    missions: [
      { id: 'm_skill',    title: '初陣のスキルショット',     event: 'skill_shot',     goal: 1, reward: 80,  icon: '🎯' },
      { id: 'm_just',     title: '工房のジャスト職人',       event: 'perfect_flip',   goal: 3, reward: 100, icon: '⚡' },
      { id: 'm_jewel',    title: '6宝石の目覚め',            event: 'jewel_complete', goal: 1, reward: 150, icon: '💎' },
      { id: 'm_midnight', title: '皆既月食の到達',           event: 'midnight_rush',  goal: 1, reward: 200, icon: '🌑' },
      { id: 'm_treasure', title: '秘宝の発見',               event: 'chest_open',     goal: 1, reward: 120, icon: '🗝' },
      { id: 'm_wizard',   title: '刻限のグランドフィナーレ', event: 'wizard_mode',    goal: 1, reward: 400, icon: '👑' }
    ]
  });

  // ★v10.0 オフライン日付シード・デイリーお題プール（毎日0時に3つ自動選定）
  var DAILY_POOL = [
    { id: 'd_just5',    title: 'ジャスト返し 3回',    event: 'perfect_flip',   goal: 3, reward: 100, icon: '⚡' },
    { id: 'd_bump15',   title: 'バンパー連打 15回',   event: 'bumper',         goal: 15, reward: 90, icon: '🔔' },
    { id: 'd_jewel1',   title: '6宝石コンプ 1回',     event: 'jewel_complete', goal: 1, reward: 150, icon: '💎' },
    { id: 'd_skill1',   title: 'スキルショット 1回',  event: 'skill_shot',     goal: 1, reward: 100, icon: '🎯' },
    { id: 'd_altar1',   title: '月の祭壇を灯す 1回',  event: 'altar_lit',      goal: 1, reward: 120, icon: '✦' },
    { id: 'd_eclipse1', title: '皆既月食に到達 1回',  event: 'midnight_rush',  goal: 1, reward: 180, icon: '🌑' },
    { id: 'd_live1',    title: 'ライブキャッチ 1回',  event: 'live_catch',     goal: 1, reward: 120, icon: '🧤' },
    { id: 'd_chest1',   title: '秘宝を獲得 1回',      event: 'chest_open',     goal: 1, reward: 110, icon: '🗝' }
  ];

  function getTodayKey(dateObj) {
    var d = dateObj || new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function getDailyChallenges(dateObj) {
    var key = getTodayKey(dateObj);
    var h = 2166136261;
    for (var i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    var picked = [];
    var used = {};
    var seed = (h >>> 0) || 1;
    while (picked.length < 3) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      var idx = seed % DAILY_POOL.length;
      if (!used[idx]) { used[idx] = true; picked.push(DAILY_POOL[idx]); }
    }
    return { dateKey: key, items: picked };
  }

  // ★v10.0 プレイスタイル称号判定
  function computePlayTitle(stats) {
    var s = stats || {};
    if ((s.wizards || 0) >= 1) return '👑 皆既月食の覇者';
    if ((s.liveCatches || 0) >= 2 || (s.justFlips || 0) >= 5) return '⚡ 月光の精密狙撃手';
    if ((s.eclipses || 0) >= 1) return '🌑 真夜中の時計職人';
    if ((s.maxCombo || 0) >= 8) return '✦ 星屑の連撃マスター';
    if ((s.altars || 0) >= 2) return '🗝 秘宝の守護者';
    if ((s.shards || 0) >= 600) return '🌙 銀月の名匠';
    return '⚙ 工房の見習い職人';
  }

  function ensureTableSave(saveData, tableId) {
    if (!saveData) return null;
    if (!saveData.tables || typeof saveData.tables !== 'object') saveData.tables = {};
    if (!saveData.tables[tableId]) {
      saveData.tables[tableId] = {
        highScore: saveData.highScore || 0,
        bestShards: saveData.bestShards || 0,
        altarHits: saveData.altarHits || 0,
        missionsDone: {},
        masteryStars: 0,
        wizardCount: 0,
        eclipseCount: 0
      };
    }
    if (!saveData.unlockedSkins || typeof saveData.unlockedSkins !== 'object') {
      saveData.unlockedSkins = { chrome: true, ceramic: true };
    }
    if (!saveData.daily || typeof saveData.daily !== 'object') saveData.daily = { dateKey: '', done: {}, stamps: 0 };
    if (!saveData.hallOfFame || typeof saveData.hallOfFame !== 'object') {
      saveData.hallOfFame = { plays: 0, maxCombo: 0, wizards: 0, liveCatches: 0, bestTitle: '' };
    }
    saveData.unlockedSkins.chrome = true;
    saveData.unlockedSkins.ceramic = true;
    return saveData.tables[tableId];
  }

  function calcMasteryStars(tableDef, tSave) {
    if (!tableDef || !tableDef.missions || !tSave || !tSave.missionsDone) return 0;
    var done = 0;
    for (var i = 0; i < tableDef.missions.length; i++) {
      if (tSave.missionsDone[tableDef.missions[i].id]) done++;
    }
    if (done >= tableDef.missions.length) return 3;
    if (done >= 4) return 2;
    if (done >= 2) return 1;
    return 0;
  }

  function evaluateSkinUnlocks(saveData, tableId, ownedTreasuresCount) {
    var tSave = ensureTableSave(saveData, tableId);
    if (!tSave) return [];
    var newly = [];
    function grant(skinId) {
      if (!saveData.unlockedSkins[skinId]) {
        saveData.unlockedSkins[skinId] = true;
        for (var i = 0; i < BALL_SKINS.length; i++) {
          if (BALL_SKINS[i].id === skinId) { newly.push(BALL_SKINS[i]); break; }
        }
      }
    }
    if ((tSave.masteryStars || 0) >= 1 || (saveData.totalShards || 0) >= 500) grant('gold');
    if ((tSave.eclipseCount || 0) >= 1 || (tSave.wizardCount || 0) >= 1) grant('ruby');
    if ((ownedTreasuresCount || 0) >= 6 || (tSave.masteryStars || 0) >= 2) grant('sapphire');
    return newly;
  }

  function isSkinUnlocked(saveData, idx) {
    var sk = BALL_SKINS[idx];
    if (!sk) return false;
    if (idx <= 1) return true;
    return !!(saveData && saveData.unlockedSkins && saveData.unlockedSkins[sk.id]);
  }

  // ★標準イベントバス購読トラッカー（ミッション・デイリー・マスタリー★・エクストラボール・スキン解放・殿堂を一元管理）
  function createSessionTracker(tableId, saveData, dateObj) {
    var def = getTable(tableId);
    var counts = {};
    var sessionCleared = {};
    var nextExtraIdx = 0;
    var tSave = ensureTableSave(saveData, def.id);
    var dailySet = getDailyChallenges(dateObj);
    if (saveData && saveData.daily && saveData.daily.dateKey !== dailySet.dateKey) {
      saveData.daily.dateKey = dailySet.dateKey;
      saveData.daily.done = {};
    }

    function resetSession() {
      counts = {};
      sessionCleared = {};
      nextExtraIdx = 0;
    }

    function onEvent(ev, currentShards, ownedTreasuresCount) {
      var out = { missionClears: [], dailyClears: [], skinUnlocks: [], extraBall: false, masteryStars: tSave ? (tSave.masteryStars || 0) : 0 };
      if (!ev || !def) return out;
      tSave = ensureTableSave(saveData, def.id);

      if (ev.type === 'midnight_rush') tSave.eclipseCount = (tSave.eclipseCount || 0) + 1;
      if (ev.type === 'wizard_mode') {
        tSave.wizardCount = (tSave.wizardCount || 0) + 1;
        saveData.hallOfFame.wizards = (saveData.hallOfFame.wizards || 0) + 1;
        out.extraBall = true;
      }
      if (ev.type === 'live_catch') {
        saveData.hallOfFame.liveCatches = (saveData.hallOfFame.liveCatches || 0) + 1;
      }

      counts[ev.type] = (counts[ev.type] || 0) + 1;
      for (var i = 0; i < def.missions.length; i++) {
        var m = def.missions[i];
        if (m.event === ev.type && !sessionCleared[m.id] && counts[ev.type] >= m.goal) {
          sessionCleared[m.id] = true;
          var firstEver = !tSave.missionsDone[m.id];
          tSave.missionsDone[m.id] = true;
          out.missionClears.push({ mission: m, firstEver: firstEver });
        }
      }

      // デイリーお題チェック
      var dMap = saveData.daily.done || {};
      for (var di = 0; di < dailySet.items.length; di++) {
        var dm = dailySet.items[di];
        if (dm.event === ev.type && !dMap[dm.id] && counts[ev.type] >= dm.goal) {
          dMap[dm.id] = true;
          saveData.daily.done = dMap;
          saveData.daily.stamps = (saveData.daily.stamps || 0) + 1;
          out.dailyClears.push(dm);
        }
      }

      var thresholds = def.extraBallThresholds || [];
      if (typeof currentShards === 'number' && nextExtraIdx < thresholds.length && currentShards >= thresholds[nextExtraIdx]) {
        nextExtraIdx++;
        out.extraBall = true;
      }

      tSave.masteryStars = calcMasteryStars(def, tSave);
      out.masteryStars = tSave.masteryStars;
      out.skinUnlocks = evaluateSkinUnlocks(saveData, def.id, ownedTreasuresCount);
      return out;
    }

    function recordFinish(shards, maxCombo, altars) {
      tSave = ensureTableSave(saveData, def.id);
      var title = computePlayTitle({
        shards: shards,
        maxCombo: maxCombo,
        altars: altars,
        wizards: counts.wizard_mode || 0,
        eclipses: counts.midnight_rush || 0,
        justFlips: counts.perfect_flip || 0,
        liveCatches: counts.live_catch || 0
      });
      if (saveData && saveData.hallOfFame) {
        saveData.hallOfFame.plays = (saveData.hallOfFame.plays || 0) + 1;
        if ((maxCombo || 0) > (saveData.hallOfFame.maxCombo || 0)) saveData.hallOfFame.maxCombo = maxCombo;
        saveData.hallOfFame.bestTitle = title;
      }
      return title;
    }

    function getSummary() {
      tSave = ensureTableSave(saveData, def.id);
      var total = def.missions.length;
      var done = 0;
      var list = [];
      for (var i = 0; i < total; i++) {
        var m = def.missions[i];
        var ok = !!(tSave && tSave.missionsDone && tSave.missionsDone[m.id]);
        if (ok) done++;
        list.push({ id: m.id, title: m.title, icon: m.icon, done: ok, reward: m.reward, count: counts[m.event] || 0, goal: m.goal });
      }
      var dDone = 0;
      var dList = [];
      var dMap = (saveData && saveData.daily && saveData.daily.done) || {};
      for (var j = 0; j < dailySet.items.length; j++) {
        var dm = dailySet.items[j];
        var dok = !!dMap[dm.id];
        if (dok) dDone++;
        dList.push({ id: dm.id, title: dm.title, icon: dm.icon, done: dok, reward: dm.reward });
      }
      return {
        tableId: def.id,
        tableName: def.name,
        done: done,
        total: total,
        stars: calcMasteryStars(def, tSave),
        missions: list,
        daily: { dateKey: dailySet.dateKey, done: dDone, total: dailySet.items.length, stamps: (saveData && saveData.daily && saveData.daily.stamps) || 0, items: dList },
        hallOfFame: (saveData && saveData.hallOfFame) || { plays: 0, maxCombo: 0, wizards: 0, liveCatches: 0 }
      };
    }

    return {
      resetSession: resetSession,
      onEvent: onEvent,
      recordFinish: recordFinish,
      getSummary: getSummary
    };
  }

  return {
    BALL_SKINS: BALL_SKINS,
    GEAR_MODS: GEAR_MODS,
    MOON_ARTS: MOON_ARTS,
    rollGearChoices: rollGearChoices,
    DAILY_POOL: DAILY_POOL,
    registerTable: registerTable,
    getTable: getTable,
    listTables: listTables,
    getTodayKey: getTodayKey,
    getDailyChallenges: getDailyChallenges,
    computePlayTitle: computePlayTitle,
    ensureTableSave: ensureTableSave,
    calcMasteryStars: calcMasteryStars,
    evaluateSkinUnlocks: evaluateSkinUnlocks,
    isSkinUnlocked: isSkinUnlocked,
    createSessionTracker: createSessionTracker
  };
}));
