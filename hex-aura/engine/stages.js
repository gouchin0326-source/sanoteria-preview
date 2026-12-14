// HEX AURA — Data-Driven Jewel Palette & Planet Stage Definitions (M2 Separation)
// Pure data + validation + dynamic stage registration hook (zero DOM/network/storage).
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HexStages = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 3 vivid high-contrast jewel colors (makes rolling merges & chains extraordinarily satisfying!)
  const COLORS = [
    { id: 0, ja: 'ルビー',     en: 'Ruby',     hex: '#f43f7e', light: '#ff9ec2', rgb: [0.957, 0.247, 0.494], rgb255: [244, 63, 126] },
    { id: 1, ja: 'サファイア', en: 'Sapphire', hex: '#06b6d4', light: '#7ef3ff', rgb: [0.024, 0.714, 0.831], rgb255: [6, 182, 212] },
    { id: 2, ja: 'トパーズ',   en: 'Topaz',    hex: '#f59e0b', light: '#fde68a', rgb: [0.961, 0.620, 0.043], rgb255: [245, 158, 11] }
  ];

  // 8 Planet Liberation Stages — unique themes (nebulaHue, ringColor, coreTint, auroraBoost, rimGlow, scaleIdx)
  const QUEST_STAGES = [
    {
      id: 1, jaTitle: '蒼光の目覚め', enTitle: 'Azure Awakening',
      jaGoal: '封印コア 3個（表2・裏1）を解放', enGoal: 'Break 3 Cores (2 Out / 1 In)',
      cores: 3, innerCores: 1, coreHp: 1, abyssInterval: 0, timeLimit: 75,
      starScore: [8000, 22000, 45000], initialGems: 54,
      nebulaHue: 212, ringColor: '#38bdf8', coreTint: '#7dd3fc', auroraBoost: 1.0, rimGlow: 0.78, scaleIdx: 0
    },
    {
      id: 2, jaTitle: '磁力星雲', enTitle: 'Magnet Nebula',
      jaGoal: '封印コア 4個（表3・裏1）を解放', enGoal: 'Break 4 Cores (3 Out / 1 In)',
      cores: 4, innerCores: 1, coreHp: 1, abyssInterval: 0, timeLimit: 80,
      starScore: [14000, 35000, 68000], initialGems: 56,
      nebulaHue: 278, ringColor: '#c084fc', coreTint: '#e879f9', auroraBoost: 1.12, rimGlow: 0.85, scaleIdx: 1
    },
    {
      id: 3, jaTitle: '氷結の月', enTitle: 'Frozen Moon',
      jaGoal: '氷結コア 5個（裏2・HP2）を解放', enGoal: 'Break 5 Frost Cores (2 In)',
      cores: 5, innerCores: 2, coreHp: 2, abyssInterval: 0, timeLimit: 90,
      starScore: [30000, 85000, 180000], initialGems: 58,
      nebulaHue: 186, ringColor: '#67e8f9', coreTint: '#a5f3fc', auroraBoost: 1.08, rimGlow: 0.92, scaleIdx: 2
    },
    {
      id: 4, jaTitle: '虚無の侵食', enTitle: 'Abyss Invasion',
      jaGoal: 'アビス核 4個（裏2）を浄化撃破', enGoal: 'Purge 4 Abyss Cores (2 In)',
      cores: 4, innerCores: 2, coreHp: 2, abyssInterval: 4.5, timeLimit: 90,
      starScore: [28000, 75000, 160000], initialGems: 56,
      nebulaHue: 325, ringColor: '#fb7185', coreTint: '#fda4af', auroraBoost: 1.18, rimGlow: 0.88, scaleIdx: 3
    },
    {
      id: 5, jaTitle: '超新星の鍛冶場', enTitle: 'Supernova Forge',
      jaGoal: '封印コア 6個（裏3）を一掃解放', enGoal: 'Break 6 Cores (3 In)',
      cores: 6, innerCores: 3, coreHp: 2, abyssInterval: 5.5, timeLimit: 95,
      starScore: [50000, 150000, 320000], initialGems: 62,
      nebulaHue: 28, ringColor: '#fbbf24', coreTint: '#fde68a', auroraBoost: 1.24, rimGlow: 0.95, scaleIdx: 1
    },
    {
      id: 6, jaTitle: '双極の嵐', enTitle: 'Bipolar Storm',
      jaGoal: 'アビス核 6個（裏3）を浄化撃破', enGoal: 'Purge 6 Abyss Cores (3 In)',
      cores: 6, innerCores: 3, coreHp: 2, abyssInterval: 3.8, timeLimit: 95,
      starScore: [45000, 140000, 280000], initialGems: 60,
      nebulaHue: 152, ringColor: '#34d399', coreTint: '#6ee7b7', auroraBoost: 1.16, rimGlow: 0.90, scaleIdx: 2
    },
    {
      id: 7, jaTitle: '紅蓮の要塞', enTitle: 'Crimson Citadel',
      jaGoal: '要塞コア 7個（裏3・HP3）を破壊', enGoal: 'Break 7 Fortress Cores (3 In)',
      cores: 7, innerCores: 3, coreHp: 3, abyssInterval: 4.0, timeLimit: 105,
      starScore: [80000, 240000, 520000], initialGems: 62,
      nebulaHue: 350, ringColor: '#f43f5e', coreTint: '#fca5a5', auroraBoost: 1.26, rimGlow: 0.94, scaleIdx: 3
    },
    {
      id: 8, jaTitle: '星核の王冠', enTitle: 'Crown of Cores',
      jaGoal: '全8コア（表4・裏4）解放決戦', enGoal: 'Liberate All 8 Cores (4 In)',
      cores: 8, innerCores: 4, coreHp: 3, abyssInterval: 3.2, timeLimit: 115,
      starScore: [120000, 360000, 800000], initialGems: 64,
      nebulaHue: 48, ringColor: '#fde047', coreTint: '#fef08a', auroraBoost: 1.32, rimGlow: 1.0, scaleIdx: 0
    }
  ];

  function validateStage(st) {
    if (!st || typeof st !== 'object') return false;
    if (typeof st.id !== 'number' || st.id < 1) return false;
    if (typeof st.jaTitle !== 'string' || typeof st.enTitle !== 'string') return false;
    if (typeof st.cores !== 'number' || st.cores < 1 || st.cores > 12) return false;
    if (typeof st.innerCores !== 'number' || st.innerCores < 0 || st.innerCores > st.cores) return false;
    if (typeof st.coreHp !== 'number' || st.coreHp < 1 || st.coreHp > 5) return false;
    if (typeof st.timeLimit !== 'number' || st.timeLimit < 15) return false;
    if (!Array.isArray(st.starScore) || st.starScore.length !== 3) return false;
    if (!(st.starScore[0] > 0 && st.starScore[1] > st.starScore[0] && st.starScore[2] > st.starScore[1])) return false;
    return true;
  }

  function registerStage(stageDef) {
    const normalized = Object.assign({
      abyssInterval: 0,
      initialGems: 56,
      nebulaHue: 212,
      ringColor: '#38bdf8',
      coreTint: '#7dd3fc',
      auroraBoost: 1.0,
      rimGlow: 0.85,
      scaleIdx: 0
    }, stageDef || {});
    if (!validateStage(normalized)) return false;
    const idx = QUEST_STAGES.findIndex(function (s) { return s.id === normalized.id; });
    if (idx >= 0) QUEST_STAGES[idx] = normalized;
    else QUEST_STAGES.push(normalized);
    return true;
  }

  function getStage(index) {
    if (QUEST_STAGES.length === 0) return null;
    const clamped = Math.max(0, Math.min(QUEST_STAGES.length - 1, index | 0));
    return QUEST_STAGES[clamped];
  }

  return {
    COLORS: COLORS,
    QUEST_STAGES: QUEST_STAGES,
    validateStage: validateStage,
    registerStage: registerStage,
    getStage: getStage
  };
}));
