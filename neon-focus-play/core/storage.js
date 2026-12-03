(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonFocusStorage = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 向け最小ローカル保存（4種目のベスト・フォーカス指数・直近7日履歴・テーマ・設定のみ）。
  // 映像・顔特徴・生体情報・個人情報は一切保存しない。
  var KEY = 'neon_focus_play_save_v1';

  var THEMES = [
    { id: 'azure', name: 'フォーカスアズール', accent: '#38bdf8', glow: '#2de1a0', unlockStars: 0 },
    { id: 'emerald', name: 'マインドエメラルド', accent: '#10b981', glow: '#a3e635', unlockStars: 3 },
    { id: 'violet', name: 'シナプスバイオレット', accent: '#a78bfa', glow: '#f472b6', unlockStars: 6 },
    { id: 'gold', name: 'マスターゴールド', accent: '#fbbf24', glow: '#fb7185', unlockStars: 10 }
  ];

  function todayKey(nowDate) {
    var d = nowDate || new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function defaultState() {
    return {
      version: 1,
      settings: {
        sensitivity: 'stealth',
        invertX: false,
        invertY: false,
        volume: 0.75,
        showFps: false,
        theme: 'azure'
      },
      modes: {
        memory:  { bestScore: 0, bestStars: 0, bestMetric: 0, plays: 0 }, // bestMetric = maxSpan
        stroop:  { bestScore: 0, bestStars: 0, bestMetric: 0, plays: 0 }, // bestMetric = bestAcc%
        reflex:  { bestScore: 0, bestStars: 0, bestMetric: 0, plays: 0 }, // bestMetric = fastestMs (lower is better)
        spatial: { bestScore: 0, bestStars: 0, bestMetric: 0, plays: 0 }  // bestMetric = maxLevel
      },
      dailyCompleted: 0,
      history: [] // up to 7 entries: { date, index, plays }
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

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
        if (parsed.modes && typeof parsed.modes === 'object') {
          Object.keys(base.modes).forEach(function (k) {
            if (parsed.modes[k]) base.modes[k] = Object.assign(base.modes[k], parsed.modes[k]);
          });
        }
        if (typeof parsed.dailyCompleted === 'number') base.dailyCompleted = parsed.dailyCompleted;
        if (Array.isArray(parsed.history)) base.history = parsed.history.slice(-7);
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

    function domainScores() {
      // Normalize each mode best score into 0..250 (sum = 0..1000 Focus Index)
      var caps = { memory: 3600, stroop: 4200, reflex: 3600, spatial: 3600 };
      var out = {};
      Object.keys(caps).forEach(function (k) {
        var s = (state.modes[k] && state.modes[k].bestScore) || 0;
        out[k] = Math.round(clamp(s / caps[k], 0, 1) * 250);
      });
      return out;
    }

    function focusIndex() {
      var d = domainScores();
      return d.memory + d.stroop + d.reflex + d.spatial;
    }

    function totalStars() {
      var sum = 0;
      Object.keys(state.modes).forEach(function (id) {
        sum += (state.modes[id] && state.modes[id].bestStars) || 0;
      });
      return sum;
    }

    function unlockedThemes() {
      var stars = totalStars();
      return THEMES.map(function (t) {
        return Object.assign({}, t, { unlocked: stars >= t.unlockStars });
      });
    }

    function pushHistory(dateStr) {
      var day = dateStr || todayKey();
      var idx = focusIndex();
      var found = state.history.find(function (h) { return h.date === day; });
      if (found) {
        found.index = Math.max(found.index, idx);
        found.plays++;
      } else {
        state.history.push({ date: day, index: idx, plays: 1 });
        if (state.history.length > 7) state.history = state.history.slice(-7);
      }
    }

    function recordModeResult(modeId, score, stars, metric, dateStr) {
      if (!state.modes[modeId]) return { isNewRecord: false, focusIndex: focusIndex(), totalStars: totalStars() };
      var cur = state.modes[modeId];
      var isNewRecord = score > cur.bestScore;
      cur.bestScore = Math.max(cur.bestScore, score);
      cur.bestStars = Math.max(cur.bestStars, stars);
      if (modeId === 'reflex') {
        if (metric > 0 && (cur.bestMetric === 0 || metric < cur.bestMetric)) cur.bestMetric = metric;
      } else {
        cur.bestMetric = Math.max(cur.bestMetric, metric || 0);
      }
      cur.plays++;
      pushHistory(dateStr);
      save();
      return {
        isNewRecord: isNewRecord,
        focusIndex: focusIndex(),
        totalStars: totalStars(),
        record: Object.assign({}, cur)
      };
    }

    function recordDailyComplete(dateStr) {
      state.dailyCompleted++;
      pushHistory(dateStr);
      save();
      return state.dailyCompleted;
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
      domainScores: domainScores,
      focusIndex: focusIndex,
      totalStars: totalStars,
      unlockedThemes: unlockedThemes,
      recordModeResult: recordModeResult,
      recordDailyComplete: recordDailyComplete,
      updateSettings: updateSettings,
      wipeAll: wipeAll
    };
  }

  return { THEMES: THEMES, createStorage: createStorage };
}));
