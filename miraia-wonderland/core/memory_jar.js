(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaMemoryJar = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // MIRAIA ローカル記憶＆標本瓶（訪問履歴・発見ワールド図鑑・光のしずく・ルピの小物・設定のみ）。
  // カメラ映像・顔画像・生体情報・個人情報は一切保存しない。
  var KEY = 'miraia_wonderland_save_v1';

  var ACCESSORIES = [
    { id: 'none',    name: 'いつものルピ', icon: '🐇', unlockDrops: 0 },
    { id: 'watch',   name: '金の懐中時計', icon: '⏱', unlockDrops: 1 },
    { id: 'glasses', name: 'ふしぎ丸メガネ', icon: '👓', unlockDrops: 2 },
    { id: 'scarf',   name: '星くずマフラー', icon: '🧣', unlockDrops: 4 },
    { id: 'crown',   name: '鏡の小さな王冠', icon: '👑', unlockDrops: 6 }
  ];

  function defaultState() {
    return {
      version: 1,
      visits: 0,
      discovered: {}, // worldId -> { visits, bestWarmth, lastDate }
      drops: [],      // up to 36: { worldId, title, color, warmthShift, date }
      equippedAccessory: 'none',
      settings: {
        sensitivity: 'video', // 'video' (極小) | 'gentle' (標準) | 'wide'
        volume: 0.72,
        showFps: false
      }
    };
  }

  function timeBand(dateObj) {
    var h = (dateObj || new Date()).getHours();
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 17) return 'day';
    if (h >= 17 && h < 22) return 'evening';
    return 'night';
  }

  function dateKey(dateObj) {
    var d = dateObj || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function createMemory(backing) {
    var mem = backing || (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);

    function load() {
      var base = defaultState();
      if (!mem) return base;
      try {
        var raw = mem.getItem(KEY);
        if (!raw) return base;
        var p = JSON.parse(raw);
        if (!p || typeof p !== 'object') return base;
        if (typeof p.visits === 'number') base.visits = p.visits;
        if (p.discovered && typeof p.discovered === 'object') base.discovered = p.discovered;
        if (Array.isArray(p.drops)) base.drops = p.drops.slice(-36);
        if (typeof p.equippedAccessory === 'string') base.equippedAccessory = p.equippedAccessory;
        base.settings = Object.assign(base.settings, p.settings || {});
        return base;
      } catch (_) { return base; }
    }

    var state = load();

    function save() {
      if (!mem) return;
      try { mem.setItem(KEY, JSON.stringify(state)); } catch (_) {}
    }

    function unlockedAccessories() {
      var count = state.drops.length;
      return ACCESSORIES.map(function (a) {
        return Object.assign({}, a, { unlocked: count >= a.unlockDrops });
      });
    }

    function greetingLine(dateObj) {
      var band = timeBand(dateObj);
      if (state.visits === 0) {
        return 'やあ、やっと鏡をのぞいてくれたね。そのままの顔で、1分だけお散歩しよう？';
      }
      if (state.visits <= 2) {
        return 'また会えたね。今日はどんな空気が流れているかな、少しだけ見せて？';
      }
      if (band === 'morning') return 'おはよう。朝の光と一緒に、やわらかい扉をひらこうか。';
      if (band === 'evening') return '今日もおつかれさま。夕暮れの鏡で、ひと息ゆるめていこうね。';
      if (band === 'night') return '夜ふかしの時間だね。静かな星と音の向こうへ、そっと連れていくよ。';
      return 'おかえり。今日も1分だけ、鏡の向こうでのんびりしていこう？';
    }

    function reflectionLine(worldTitle, warmthGainPct, blooms, ripples) {
      if (warmthGainPct >= 18) {
        return 'ほら、さっきより目元がやわらかくなったよ。『' + worldTitle + '』の光のしずく、瓶に入れておくね。';
      }
      if (blooms >= 5) {
        return 'ふんわり笑った瞬間、お花がたくさん咲いてたよ。またいつでも会いにおいでね。';
      }
      if (ripples >= 5) {
        return 'まばたきの波紋がとても穏やかだったよ。肩の力がすこし抜けていたらうれしいな。';
      }
      return '1分間の旅、おつかれさま。静かな『' + worldTitle + '』のしずくを、おみやげにどうぞ。';
    }

    function recordJourney(world, beforeWarmth, afterWarmth, blooms, ripples, dateObj) {
      var prevUnlocked = unlockedAccessories().filter(function (a) { return a.unlocked; }).map(function (a) { return a.id; });
      state.visits++;
      var cur = state.discovered[world.id] || { visits: 0, bestWarmth: 0, lastDate: '' };
      var isFirstDiscovery = cur.visits === 0;
      cur.visits++;
      cur.bestWarmth = Math.max(cur.bestWarmth, Math.round(afterWarmth * 100));
      cur.lastDate = dateKey(dateObj);
      state.discovered[world.id] = cur;

      var gainPct = Math.max(6, Math.min(85, Math.round((afterWarmth - beforeWarmth) * 100 + Math.min(26, blooms * 3 + ripples * 2))));
      var drop = {
        worldId: world.id,
        title: world.title,
        color: world.dropColor || world.accent,
        warmthShift: gainPct,
        date: cur.lastDate
      };
      state.drops.push(drop);
      if (state.drops.length > 36) state.drops = state.drops.slice(-36);

      var newlyUnlocked = unlockedAccessories().filter(function (a) {
        return a.unlocked && prevUnlocked.indexOf(a.id) === -1;
      });
      if (newlyUnlocked.length > 0 && state.equippedAccessory === 'none') {
        state.equippedAccessory = newlyUnlocked[0].id;
      }
      save();

      return {
        isFirstDiscovery: isFirstDiscovery,
        warmthGainPct: gainPct,
        drop: drop,
        totalDrops: state.drops.length,
        newlyUnlocked: newlyUnlocked,
        lupiLine: reflectionLine(world.title, gainPct, blooms, ripples)
      };
    }

    function equipAccessory(accId) {
      var found = unlockedAccessories().find(function (a) { return a.id === accId && a.unlocked; });
      if (!found) return state.equippedAccessory;
      state.equippedAccessory = found.id;
      save();
      return state.equippedAccessory;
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
      ACCESSORIES: ACCESSORIES,
      getState: function () { return JSON.parse(JSON.stringify(state)); },
      getSettings: function () { return Object.assign({}, state.settings); },
      unlockedAccessories: unlockedAccessories,
      greetingLine: greetingLine,
      recordJourney: recordJourney,
      equipAccessory: equipAccessory,
      updateSettings: updateSettings,
      wipeAll: wipeAll
    };
  }

  return { ACCESSORIES: ACCESSORIES, createMemory: createMemory };
}));
