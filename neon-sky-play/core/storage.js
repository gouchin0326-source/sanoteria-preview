(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPlayStorage = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 向け最小ローカル保存（ハイスコア・星・解放テーマ・設定のみ）。
  // 映像・顔特徴・個人情報・位置情報は一切保存しない。
  var KEY = 'neon_sky_play_save_v1';

  var THEMES = [
    { id: 'cyan', name: 'サイバーシアン', accent: '#38bdf8', glow: '#2de1a0', unlockStars: 0 },
    { id: 'sakura', name: 'サクラゴールド', accent: '#fb7185', glow: '#fbbf24', unlockStars: 3 },
    { id: 'aurora', name: 'オーロラプリズム', accent: '#a78bfa', glow: '#34d399', unlockStars: 6 },
    { id: 'solar', name: 'ソーラーフレア', accent: '#f97316', glow: '#fde047', unlockStars: 10 }
  ];

  function defaultState() {
    return {
      version: 1,
      settings: {
        sensitivity: 'stealth', // 'stealth' | 'normal' | 'wide'
        invertY: false,
        invertX: false,
        volume: 0.75,
        showFps: false,
        theme: 'cyan'
      },
      stages: {}, // stageId -> { bestScore, bestStars, bestCombo, plays }
      sniperBest: 0,
      zenSessions: 0
    };
  }

  function createStorage(backing) {
    var mem = backing || (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);

    function load() {
      var base = defaultState();
      if (!mem) return base;
      try {
        var raw = mem.getItem(KEY);
        if (!raw) return base;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;
        base.settings = Object.assign(base.settings, parsed.settings || {});
        if (parsed.stages && typeof parsed.stages === 'object') base.stages = parsed.stages;
        if (typeof parsed.sniperBest === 'number') base.sniperBest = parsed.sniperBest;
        if (typeof parsed.zenSessions === 'number') base.zenSessions = parsed.zenSessions;
        return base;
      } catch (_) {
        return base;
      }
    }

    var state = load();

    function save() {
      if (!mem) return;
      try { mem.setItem(KEY, JSON.stringify(state)); } catch (_) {}
    }

    function totalStars() {
      var sum = 0;
      Object.keys(state.stages).forEach(function (id) {
        sum += (state.stages[id] && state.stages[id].bestStars) || 0;
      });
      return sum;
    }

    function unlockedThemes() {
      var stars = totalStars();
      return THEMES.map(function (t) {
        return Object.assign({}, t, { unlocked: stars >= t.unlockStars });
      });
    }

    function recordStageResult(stageId, score, stars, maxCombo) {
      var cur = state.stages[stageId] || { bestScore: 0, bestStars: 0, bestCombo: 0, plays: 0 };
      var isNewRecord = score > cur.bestScore;
      cur.bestScore = Math.max(cur.bestScore, score);
      cur.bestStars = Math.max(cur.bestStars, stars);
      cur.bestCombo = Math.max(cur.bestCombo, maxCombo);
      cur.plays++;
      state.stages[stageId] = cur;
      save();
      return { isNewRecord: isNewRecord, totalStars: totalStars(), record: Object.assign({}, cur) };
    }

    function recordSniper(score) {
      var isNewRecord = score > state.sniperBest;
      state.sniperBest = Math.max(state.sniperBest, score);
      save();
      return { isNewRecord: isNewRecord, best: state.sniperBest };
    }

    function recordZen() {
      state.zenSessions++;
      save();
      return state.zenSessions;
    }

    function updateSettings(patch) {
      state.settings = Object.assign(state.settings, patch || {});
      save();
      return Object.assign({}, state.settings);
    }

    function wipeAll() {
      state = defaultState();
      if (mem) { try { mem.removeItem(KEY); } catch (_) {} }
      return state;
    }

    return {
      THEMES: THEMES,
      getState: function () { return JSON.parse(JSON.stringify(state)); },
      getSettings: function () { return Object.assign({}, state.settings); },
      totalStars: totalStars,
      unlockedThemes: unlockedThemes,
      recordStageResult: recordStageResult,
      recordSniper: recordSniper,
      recordZen: recordZen,
      updateSettings: updateSettings,
      wipeAll: wipeAll
    };
  }

  return { THEMES: THEMES, createStorage: createStorage };
}));
