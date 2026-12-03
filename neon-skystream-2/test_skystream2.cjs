#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Shaders = require('./shaders.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) 引き算の憲法チェック（ボタン上限2個・モーダル/カードゼロ・外部URLゼロ・厳格オフラインCSP）
test('Subtraction Constitution invariant (<=2 buttons, zero modals/cards, offline CSP)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const buttons = html.match(/<button\b/g) || [];
  assert(buttons.length <= 2, `Constitution violation: expected <=2 buttons, got ${buttons.length}`);
  assert(!/modal|overlay|card/i.test(html), 'Constitution violation: no modal/overlay/card clutter allowed');
  assert(html.includes("connect-src 'none'"), 'missing strict offline CSP');
  assert(!/https?:\/\//i.test(html), 'external URL found in index.html');
});

// 2) 最高峰 WebGL2 92ステップ＋雲海突破＋Ridged5＋ACES シェーダー構造検証
test('Peak-tier WebGL2 shader structure (92-step raymarch, ridged5, valleyCenter, cloud break, ACES)', () => {
  assert(Shaders.VERT_FULLSCREEN.includes('#version 300 es'));
  assert(Shaders.FRAG_SCENE.includes('for(int i = 0; i < 92; i++)'));
  assert(Shaders.FRAG_SCENE.includes('ridged5('));
  assert(Shaders.FRAG_SCENE.includes('valleyCenter('));
  assert(Shaders.FRAG_SCENE.includes('cloudBand'));
  assert(Shaders.FRAG_SCENE.includes('evalAirflowMotes'));
  assert(Shaders.FRAG_COMPOSITE.includes('aces('));
});

// 3) ライフサイクル安全停止＆ハイブリッド顔エンジン連動確認
test('Lifecycle camera/audio stop and Hybrid Face engine integration', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert(appJs.includes('visibilitychange') && appJs.includes('pagehide'), 'missing lifecycle stop');
  assert(appJs.includes('NeonHybridFace'), 'missing shared Hybrid Face integration');
  const HybridMod = require('./face_hybrid.js');
  const hf = HybridMod.createHybrid({});
  assert.strictEqual(hf.getProvider(), 'micro_math');
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
