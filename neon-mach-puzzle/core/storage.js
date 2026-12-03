(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMachStorage = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'neon_mach_puzzle_v1';

  var AURAS = [
    { id: 'cyan', name: 'シアン・ジェット', desc: '初期解放・電光ソニック', unlockChains: 0, color: '#00f5ff' },
    { id: 'solar', name: 'ソーラー・フレア', desc: '累計3チェーン達成で解放', unlockChains: 3, color: '#ffd038' },
    { id: 'aurora', name: 'オーロラ・ノヴァ', desc: '累計10チェーン達成で解放', unlockChains: 10, color: '#2cffb4' },
    { id: 'prism', name: 'ハイパー・プリズム', desc: '累計25チェーン達成で解放', unlockChains: 25, color: '#ff2e97' }
  ];

  function defaultData() {
    return {
      bestScore: 0,
      bestMach: 1.0,
      bestChain: 0,
      totalChains: 0,
      totalGates: 0,
      rides: 0,
      selectedAura: 'cyan',
      selectedWorld: 0,
      sensitivity: 1.0,
      soundOn: true
    };
  }

  function load(store) {
    var s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!s) return defaultData();
    try {
      var raw = s.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      var parsed = JSON.parse(raw);
      return Object.assign(defaultData(), parsed || {});
    } catch (_) {
      return defaultData();
    }
  }

  function save(data, store) {
    var s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!s) return;
    try {
      s.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function recordRun(summary, store) {
    var d = load(store);
    d.rides += 1;
    if (summary.score > d.bestScore) d.bestScore = Math.round(summary.score);
    if (summary.maxMach > d.bestMach) d.bestMach = Number(summary.maxMach.toFixed(2));
    if (summary.maxChain > d.bestChain) d.bestChain = summary.maxChain;
    d.totalChains += (summary.chains || 0);
    d.totalGates += (summary.gates || 0);
    save(d, store);
    return d;
  }

  function wipe(store) {
    var s = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (s) {
      try { s.removeItem(STORAGE_KEY); } catch (_) {}
    }
    return defaultData();
  }

  function getUnlockedAuras(data) {
    var tc = (data && data.totalChains) || 0;
    return AURAS.map(function (a) {
      return Object.assign({}, a, { unlocked: tc >= a.unlockChains });
    });
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    AURAS: AURAS,
    defaultData: defaultData,
    load: load,
    save: save,
    recordRun: recordRun,
    wipe: wipe,
    getUnlockedAuras: getUnlockedAuras
  };
}));
