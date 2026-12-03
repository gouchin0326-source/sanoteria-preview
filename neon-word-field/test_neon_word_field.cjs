#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Shaders = require('./gl/field_shader.js');
const UniverseMod = require('./field/word_universe.js');
const AudioMod = require('./core/soft_audio.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) WebGL2 やわらか鏡面星海シェーダー検証
test('WebGL2 HDR starlight mirror sea shaders compile structure', () => {
  assert(Shaders.VERT_FULLSCREEN.includes('#version 300 es'));
  assert(Shaders.FRAG_SCENE.includes('uLook') && Shaders.FRAG_SCENE.includes('uDive') && Shaders.FRAG_SCENE.includes('uModeMix'));
  assert(Shaders.FRAG_COMPOSITE.includes('aces('));
});

// 2) 2モード（星海／つたえる）× 6方向星座 × 連想オートブルーム × 読み上げ誤爆ゼロ構造
test('Poetic & Daily modes, associative next-word bloom, and zero auto-speech invariant', () => {
  const u = UniverseMod.createUniverse();
  assert.strictEqual(u.state.mode, 'poetic');
  assert.strictEqual(u.getOrbs().length, 6);

  // 星海モードで「🌙 ひかり・空」へダイブ → 「やわらかな光」選択 → 自動連想6語が開花＆自動読み上げは絶対に false
  let res = u.selectOrb(u.getOrbs()[0]);
  assert.strictEqual(res.action, 'dive');
  assert.strictEqual(res.autoSpeak, false);
  res = u.selectOrb(u.getOrbs()[0]); // やわらかな光
  assert.strictEqual(res.action, 'weave');
  assert.strictEqual(res.autoSpeak, false);
  assert.strictEqual(u.state.view, 'assoc', 'selecting associated word must bloom next-word constellation');
  assert.strictEqual(u.getOrbs().length, 6);
  res = u.selectOrb(u.getOrbs()[0]); // が包んでくれる
  assert.strictEqual(res.autoSpeak, false);
  assert.strictEqual(u.getDraftText(), 'やわらかな光が包んでくれる');

  // 日常モードへ切替 → 「💧 からだ」→「いたい」→「あたま」
  u.clearDraft();
  u.setMode('daily');
  u.selectOrb(u.getOrbs()[0]); // body
  u.selectOrb(u.getOrbs()[0]); // いたい
  assert.strictEqual(u.state.view, 'assoc');
  u.selectOrb(u.getOrbs()[0]); // あたま
  assert.strictEqual(u.getDraftText(), 'いたいあたま');
  assert.strictEqual(u.undoLast(), true);
  assert.strictEqual(u.getDraftText(), 'いたい');
});

// 3) 2段階文字リング（濁点変換・予測候補・パンくず戻る）＆6方向角度ヒット判定
test('2-stage kana ring, dakuten cycle, predictions, and wide 60-deg radial hit test', () => {
  const u = UniverseMod.createUniverse();
  // 「🔤 文字から紡ぐ」
  u.selectOrb(u.getOrbs()[4]);
  assert.strictEqual(u.state.view, 'kana_rows');
  // か行 → か → にごり(が) → 予測候補
  u.selectOrb(u.getOrbs()[1]); // か行
  u.selectOrb(u.getOrbs()[0]); // か
  assert.strictEqual(u.getDraftText(), 'か');
  assert(u.getPredictions().length >= 2, 'kana prefix should yield predictions');
  u.selectOrb(u.getOrbs()[5]); // にごり・小 -> が
  assert.strictEqual(u.getDraftText(), 'が');
  assert.strictEqual(u.goBack(), true);
  assert.strictEqual(u.state.view, 'kana_rows');

  // 6方向ヒット判定：中央デッドゾーンは -1、右/左/上左/下右が的確に分かれる
  assert.strictEqual(u.hitRadialOrb(0.05, 0.05, 0.24), -1, 'center deadzone must return -1');
  assert.strictEqual(u.hitRadialOrb(0.8, 0.0, 0.24), 2, 'right -> orb 2');
  assert.strictEqual(u.hitRadialOrb(-0.8, 0.0, 0.24), 5, 'left -> orb 5');
  assert.strictEqual(u.hitRadialOrb(-0.5, 0.7, 0.24), 0, 'top-left -> orb 0');
  assert.strictEqual(u.hitRadialOrb(0.5, -0.7, 0.24), 3, 'bottom-right -> orb 3');
});

// 4) 明示読み上げゲート・マイことば保存初期化・アクセシビリティ＆Google Playオフライン準拠
test('Explicit-only speech gate, My Phrases storage/wipe, accessibility & Play compliance', () => {
  const aud = AudioMod.createAudio();
  assert.strictEqual(aud.speakExplicit('テスト', false), false, 'unconfirmed speech must be blocked');

  const mem = {};
  const store = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: (k) => { delete mem[k]; }
  };
  const u = UniverseMod.createUniverse({ store });
  u.selectOrb(u.getOrbs()[0]);
  u.selectOrb(u.getOrbs()[0]);
  assert.strictEqual(u.saveCurrentToMine(store), true);
  assert(UniverseMod.loadPrefs(store).myPhrases.includes('やわらかな光'));
  const wiped = UniverseMod.wipePrefs(store);
  assert.strictEqual(wiped.highContrast, false);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8');
  assert(html.includes("connect-src 'none'"), 'missing strict offline CSP');
  assert(html.includes('sr-only-video'), 'camera video must remain hidden');
  assert(html.includes('btnFlip180'), 'missing 180-deg facing flip button');
  assert(html.includes('chkContrast'), 'missing high-contrast accessibility toggle');
  assert(html.includes('segDwell'), 'missing dwell-time accessibility selector');
  assert(!/https?:\/\//i.test(html), 'external URL found in index.html');
  assert(appJs.includes('visibilitychange') && appJs.includes('pagehide'), 'missing lifecycle camera/speech stop');
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
