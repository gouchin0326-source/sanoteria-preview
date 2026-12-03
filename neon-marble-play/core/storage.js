(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMarbleStorage = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 向け最小ローカル保存（ステージクリア時間・★・解放マーブル・設定のみ／生体情報0）
  var KEY = 'neon_marble_play_save_v1';

  var MARBLES = [
    { id: 'crystal', name: 'クリスタル珠', col: [0.35, 0.92, 1.0], unlockStars: 0 },
    { id: 'sakura',  name: 'サクラ真珠',   col: [1.0, 0.58, 0.78], unlockStars: 4 },
    { id: 'solar',   name: '黄金サン珠',   col: [1.0, 0.84, 0.28], unlockStars: 9 },
    { id: 'aurora',  name: 'オーロラ玉',   col: [0.48, 1.0, 0.72], unlockStars: 15 }
  ];

  function defaultState() {
    return {
      version: 1,
      settings: {
        sensitivity: 'video', // 'video' | 'gentle' | 'wide'
        invertX: false,
        invertY: false,
        volume: 0.75,
        showFps: false,
        marble: 'crystal'
      },
      levels: {} // levelId -> { bestTimeSec, bestStars, plays }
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
        var p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return base;
        base.settings = Object.assign(base.settings, p.settings || {});
        if (p.levels && typeof p.levels === 'object') base.levels = p.levels;
        return base;
      } catch (_) { return base; }
    }

    var state = load();

    function save() {
      if (!mem) return;
      try { mem.setItem(KEY, JSON.stringify(state)); } catch (_) {}
    }

    function totalStars() {
      var sum = 0;
      Object.keys(state.levels).forEach(function (id) {
        sum += (state.levels[id] && state.levels[id].bestStars) || 0;
      });
      return sum;
    }

    function unlockedMarbles() {
      var st = totalStars();
      return MARBLES.map(function (m) { return Object.assign({}, m, { unlocked: st >= m.unlockStars }); });
    }

    function recordClear(levelId, timeSec, stars) {
      var prevUnlocked = unlockedMarbles().filter(function (m) { return m.unlocked; }).map(function (m) { return m.id; });
      var cur = state.levels[levelId] || { bestTimeSec: 0, bestStars: 0, plays: 0 };
      var isNewBest = cur.bestTimeSec === 0 || timeSec < cur.bestTimeSec;
      cur.bestTimeSec = cur.bestTimeSec === 0 ? timeSec : Math.min(cur.bestTimeSec, timeSec);
      cur.bestStars = Math.max(cur.bestStars, stars);
      cur.plays++;
      state.levels[levelId] = cur;
      save();
      var newlyUnlocked = unlockedMarbles().filter(function (m) {
        return m.unlocked && prevUnlocked.indexOf(m.id) === -1;
      });
      return { isNewBest: isNewBest, totalStars: totalStars(), newlyUnlocked: newlyUnlocked, record: Object.assign({}, cur) };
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
      MARBLES: MARBLES,
      getState: function () { return JSON.parse(JSON.stringify(state)); },
      getSettings: function () { return Object.assign({}, state.settings); },
      totalStars: totalStars,
      unlockedMarbles: unlockedMarbles,
      recordClear: recordClear,
      updateSettings: updateSettings,
      wipeAll: wipeAll
    };
  }

  return { MARBLES: MARBLES, createStorage: createStorage };
}));
