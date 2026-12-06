(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriTableRegistry = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ★v9.0 全テーブル共通・GPUシェーダー駆動ボールスキン5種（テクスチャ0KB・FPS負荷0）
  var BALL_SKINS = [
    { id: 'chrome',   idx: 0, name: 'クローム銀球',     icon: '⚪', unlockText: '初期解放' },
    { id: 'ceramic',  idx: 1, name: '白磁パワーボール', icon: '🌕', unlockText: '初期解放' },
    { id: 'gold',     idx: 2, name: '純金ロイヤル球',   icon: '🟡', unlockText: 'マスタリー★1 または 累計500✦' },
    { id: 'ruby',     idx: 3, name: '月蝕ルビー球',     icon: '🔴', unlockText: '皆既月食 または ウィザード発動' },
    { id: 'sapphire', idx: 4, name: '星屑サファイア球', icon: '🔵', unlockText: 'お宝6種 または マスタリー★2' }
  ];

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

  // ★標準イベントバス購読トラッカー（ミッション・マスタリー★・エクストラボール・スキン解放を一元管理）
  function createSessionTracker(tableId, saveData) {
    var def = getTable(tableId);
    var counts = {};
    var sessionCleared = {};
    var nextExtraIdx = 0;
    var tSave = ensureTableSave(saveData, def.id);

    function resetSession() {
      counts = {};
      sessionCleared = {};
      nextExtraIdx = 0;
    }

    function onEvent(ev, currentShards, ownedTreasuresCount) {
      var out = { missionClears: [], skinUnlocks: [], extraBall: false, masteryStars: tSave ? (tSave.masteryStars || 0) : 0 };
      if (!ev || !def) return out;
      tSave = ensureTableSave(saveData, def.id);

      if (ev.type === 'midnight_rush') tSave.eclipseCount = (tSave.eclipseCount || 0) + 1;
      if (ev.type === 'wizard_mode') {
        tSave.wizardCount = (tSave.wizardCount || 0) + 1;
        out.extraBall = true;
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
      return {
        tableId: def.id,
        tableName: def.name,
        done: done,
        total: total,
        stars: calcMasteryStars(def, tSave),
        missions: list
      };
    }

    return {
      resetSession: resetSession,
      onEvent: onEvent,
      getSummary: getSummary
    };
  }

  return {
    BALL_SKINS: BALL_SKINS,
    registerTable: registerTable,
    getTable: getTable,
    listTables: listTables,
    ensureTableSave: ensureTableSave,
    calcMasteryStars: calcMasteryStars,
    evaluateSkinUnlocks: evaluateSkinUnlocks,
    isSkinUnlocked: isSkinUnlocked,
    createSessionTracker: createSessionTracker
  };
}));
