(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonBeatStorage = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 向け最小ローカル保存（楽曲ベスト・精度・星・解放テーマ・設定のみ）。
  // カメラ映像・顔特徴・生体情報・個人情報は一切保存しない。
  var KEY = 'neon_beat_play_save_v1';

  var THEMES = [
    { id: 'prism', name: 'プリズムシアン', accent: '#38bdf8', glow: '#2de1a0', unlockStars: 0 },
    { id: 'cyber', name: 'サイバーバイオレット', accent: '#a78bfa', glow: '#f472b6', unlockStars: 3 },
    { id: 'sakura', name: 'サクラビート', accent: '#fb7185', glow: '#fbbf24', unlockStars: 6 },
    { id: 'nova', name: 'ハイパーノヴァ', accent: '#f59e0b', glow: '#34d399', unlockStars: 10 }
  ];

  function defaultState() {
    return {
      version: 1,
      settings: {
        sensitivity: 'stealth', // 'stealth' | 'normal' | 'wide'
        invertX: false,
        invertY: false,
        volume: 0.78,
        showFps: false,
        theme: 'prism',
        studioScale: 'penta'
      },
      songs: {}, // songId -> { bestScore, bestStars, bestCombo, bestAcc, fullCombo, plays }
      studioSessions: 0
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
        if (parsed.songs && typeof parsed.songs === 'object') base.songs = parsed.songs;
        if (typeof parsed.studioSessions === 'number') base.studioSessions = parsed.studioSessions;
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
      Object.keys(state.songs).forEach(function (id) {
        sum += (state.songs[id] && state.songs[id].bestStars) || 0;
      });
      return sum;
    }

    function unlockedThemes() {
      var stars = totalStars();
      return THEMES.map(function (t) {
        return Object.assign({}, t, { unlocked: stars >= t.unlockStars });
      });
    }

    function recordSongResult(songId, score, stars, maxCombo, accuracyPct, fullCombo) {
      var cur = state.songs[songId] || { bestScore: 0, bestStars: 0, bestCombo: 0, bestAcc: 0, fullCombo: false, plays: 0 };
      var isNewRecord = score > cur.bestScore;
      cur.bestScore = Math.max(cur.bestScore, score);
      cur.bestStars = Math.max(cur.bestStars, stars);
      cur.bestCombo = Math.max(cur.bestCombo, maxCombo);
      cur.bestAcc = Math.max(cur.bestAcc, accuracyPct || 0);
      cur.fullCombo = cur.fullCombo || !!fullCombo;
      cur.plays++;
      state.songs[songId] = cur;
      save();
      return { isNewRecord: isNewRecord, totalStars: totalStars(), record: Object.assign({}, cur) };
    }

    function recordStudio() {
      state.studioSessions++;
      save();
      return state.studioSessions;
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
      recordSongResult: recordSongResult,
      recordStudio: recordStudio,
      updateSettings: updateSettings,
      wipeAll: wipeAll
    };
  }

  return { THEMES: THEMES, createStorage: createStorage };
}));
