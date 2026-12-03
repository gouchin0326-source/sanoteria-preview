(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyTitanStages = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 宣言的ステージ定義（1ステージ約160B → 12ステージで2KB未満、50ステージ増設も聖域コード変更ゼロ！）
  // skyPhase: 0=蒼穹渓谷, 1=黄金夕焼け, 2=星海オーロラ, 3=桜黎明
  // symmetry: 対称折り畳み数 (2/3/4/6/8) — GPU負荷を増やさず見た目の荘厳さだけ10倍化
  // pattern : 'single' | 'spread3' | 'sweeper' | 'ring'

  var STAGES = [
    { id: 1,  name: 'SERAPHIM-01', sub: '蒼穹の番人',   skyPhase: 0.0, waves: 3, droneHp: 2, bossHp: 24, symmetry: 2, color: [0.12, 0.92, 1.00], fireRate: 2.3, pattern: 'single',  speed: 24 },
    { id: 2,  name: 'SOLARIS-02',  sub: '黄金翼の巨神', skyPhase: 1.0, waves: 3, droneHp: 2, bossHp: 28, symmetry: 4, color: [1.00, 0.72, 0.18], fireRate: 2.1, pattern: 'spread3', speed: 26 },
    { id: 3,  name: 'ASTRAL-03',   sub: '星海の監視者', skyPhase: 2.0, waves: 3, droneHp: 3, bossHp: 32, symmetry: 3, color: [0.68, 0.34, 1.00], fireRate: 1.9, pattern: 'ring',    speed: 27 },
    { id: 4,  name: 'SAKURA-04',   sub: '黎明の双環',   skyPhase: 3.0, waves: 4, droneHp: 3, bossHp: 36, symmetry: 6, color: [1.00, 0.38, 0.76], fireRate: 1.8, pattern: 'sweeper', speed: 28 },
    { id: 5,  name: 'ZEPHYR-05',   sub: '音速の結晶翼', skyPhase: 0.3, waves: 4, droneHp: 3, bossHp: 40, symmetry: 4, color: [0.15, 1.00, 0.80], fireRate: 1.65, pattern: 'spread3', speed: 30 },
    { id: 6,  name: 'CRIMSON-06',  sub: '紅蓮の要塞核', skyPhase: 1.2, waves: 4, droneHp: 4, bossHp: 45, symmetry: 6, color: [1.00, 0.24, 0.36], fireRate: 1.55, pattern: 'ring',    speed: 31 },
    { id: 7,  name: 'AURORA-07',   sub: '極光の六翼',   skyPhase: 2.1, waves: 4, droneHp: 4, bossHp: 50, symmetry: 6, color: [0.10, 1.00, 0.72], fireRate: 1.45, pattern: 'sweeper', speed: 32 },
    { id: 8,  name: 'VALKYRIE-08', sub: '蒼銀の戦乙女', skyPhase: 3.2, waves: 4, droneHp: 4, bossHp: 55, symmetry: 8, color: [0.76, 0.92, 1.00], fireRate: 1.4, pattern: 'spread3', speed: 33 },
    { id: 9,  name: 'TEMPEST-09',  sub: '嵐を呼ぶ王冠', skyPhase: 0.7, waves: 5, droneHp: 5, bossHp: 60, symmetry: 8, color: [0.22, 0.74, 1.00], fireRate: 1.32, pattern: 'ring',    speed: 34 },
    { id: 10, name: 'ECLIPSE-10',  sub: '日蝕の黒太陽', skyPhase: 1.6, waves: 5, droneHp: 5, bossHp: 66, symmetry: 6, color: [1.00, 0.45, 0.14], fireRate: 1.25, pattern: 'sweeper', speed: 35 },
    { id: 11, name: 'NEBULA-11',   sub: '星雲の支配者', skyPhase: 2.5, waves: 5, droneHp: 5, bossHp: 72, symmetry: 8, color: [0.95, 0.26, 0.96], fireRate: 1.18, pattern: 'spread3', speed: 36 },
    { id: 12, name: 'HYPERION-12', sub: '天空の絶対神', skyPhase: 3.8, waves: 5, droneHp: 6, bossHp: 82, symmetry: 8, color: [1.00, 0.88, 0.36], fireRate: 1.1, pattern: 'ring',    speed: 38 }
  ];

  function getStage(idx) {
    var i = Math.max(0, Math.min(STAGES.length - 1, idx | 0));
    return STAGES[i];
  }

  return { STAGES: STAGES, getStage: getStage, COUNT: STAGES.length };
}));
