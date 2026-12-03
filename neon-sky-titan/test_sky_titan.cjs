#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Shaders = require('./gl/titan_shader.js');
const Stages = require('./game/stages.js');
const CombatMod = require('./game/combat_engine.js');
const HandMod = require('./core/hand_hybrid.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) 引き算の憲法（<=2ボタン・モーダルゼロ・白いモヤ撤廃・対称折り畳みSDF・外接球スキップ）
test('Subtraction Constitution, white-mist removal & symmetry-folded Titan shader', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const buttons = html.match(/<button\b/g) || [];
  assert(buttons.length <= 2, `expected <=2 buttons, got ${buttons.length}`);
  assert(html.includes("connect-src 'none'"));
  assert(!/https?:\/\//i.test(html));
  assert(Shaders.FRAG_SCENE.includes('sdTitan('));
  assert(!Shaders.FRAG_SCENE.includes('cloudBand'), 'white cloud mist must be removed');
  assert(Shaders.FRAG_SCENE.includes('d2 < 41.0'), 'bounding sphere skip must be present');
});

// 2) 12ステージ宣言的テーブル＋雑魚ウェーブ→パワーアップ結晶→1対1巨神ボス撃破完走テスト
test('12 declarative stages, minion waves -> Power-Up Overclock -> 1v1 Titan Boss defeat', () => {
  assert.strictEqual(Stages.COUNT, 12);
  const c = CombatMod.createCombat();
  c.startStage(0);

  let gotPowerup = false, bossAppeared = false, bossDefeated = false;
  for (let i = 0; i < 3600 && !bossDefeated; i++) {
    const st = c.state;
    // パワーアップがあれば取りに行く、なければ敵を狙って連射＆チャージ解放！
    let sx = 0, sy = 0;
    if (st.powerup.active) {
      sx = Math.max(-1, Math.min(1, st.powerup.rx / 9.5));
      sy = Math.max(-1, Math.min(1, st.powerup.ry / 4.6));
    } else if (st.boss.active) {
      sx = Math.max(-1, Math.min(1, st.boss.rx / 9.5));
      sy = Math.max(-1, Math.min(1, st.boss.ry / 4.6));
    } else if (st.drones.length > 0) {
      const alive = st.drones.find((d) => d.alive);
      if (alive) {
        sx = Math.max(-1, Math.min(1, alive.rx / 9.5));
        sy = Math.max(-1, Math.min(1, alive.ry / 4.6));
      }
    }
    const evs = c.step(0.016, { steerX: sx, steerY: sy, fire: i % 8 === 0, burstFire: i % 90 === 0, swipeX: i % 150 === 0 ? 1 : 0 });
    for (const ev of evs) {
      if (ev.type === 'powerup') gotPowerup = true;
      if (ev.type === 'boss_appear') bossAppeared = true;
      if (ev.type === 'boss_down') bossDefeated = true;
    }
  }

  assert(gotPowerup, 'player must be able to absorb Power-Up Overclock prism');
  assert(bossAppeared, '1v1 Titan boss must appear after minion waves');
  assert(bossDefeated, 'Titan boss must be defeatable');
});

// 3) 指ポーズ契約（人差し指の銃 fingerGun / rock / paper）検証
test('MediaPipe 21-landmark fingerGun & pose contract', () => {
  let sample = { x: 0, y: 0, palmSpan: 0.2, openness: 0.45, fingerGun: true, pose: 'gun', confidence: 0.96 };
  const hh = HandMod.createHybridHand({ handAdapter: { detect: () => sample }, throttleFps: 18 });
  const out = hh.step(null, {}, 100);
  assert.strictEqual(out.provider, 'mp_hand21');
  assert.strictEqual(out.fingerGun, true);
  assert.strictEqual(out.pose, 'gun');
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
