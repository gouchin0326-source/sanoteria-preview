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

// 2) TASUKE 2モード（つたえる既定／星海）× 連想オートブルーム × 読み上げ誤爆ゼロ構造
test('TASUKE Daily & Poetic modes, associative bloom, and zero auto-speech invariant', () => {
  const u = UniverseMod.createUniverse();
  assert.strictEqual(u.state.mode, 'daily', 'default mode should be daily (つたえる)');
  assert.strictEqual(u.getOrbs().length, 6);
  assert(UniverseMod.CALL_PRESETS.length >= 6, 'Call Bell presets must be populated');

  // つたえるモード：からだ → いたい → あたま（自動読み上げは絶対に false）
  let res = u.selectOrb(u.getOrbs()[0]);
  assert.strictEqual(res.action, 'dive');
  assert.strictEqual(res.autoSpeak, false);
  res = u.selectOrb(u.getOrbs()[0]); // いたい
  assert.strictEqual(res.action, 'weave');
  assert.strictEqual(res.autoSpeak, false);
  assert.strictEqual(u.state.view, 'assoc');
  res = u.selectOrb(u.getOrbs()[0]); // あたま
  assert.strictEqual(res.autoSpeak, false);
  assert.strictEqual(u.getDraftText(), 'いたいあたま');
  assert.strictEqual(u.undoLast(), true);
  assert.strictEqual(u.getDraftText(), 'いたい');

  // 星海モードへ切替：ひかり・空 → やわらかな光 → が包んでくれる
  u.clearDraft();
  u.setMode('poetic');
  u.selectOrb(u.getOrbs()[0]);
  u.selectOrb(u.getOrbs()[0]);
  assert.strictEqual(u.state.view, 'assoc');
  u.selectOrb(u.getOrbs()[0]);
  assert.strictEqual(u.getDraftText(), 'やわらかな光が包んでくれる');
});

// 3) 2段階文字リング（濁点変換・予測候補・パンくず戻る）＆6方向角度ヒット判定
test('2-stage kana ring, dakuten cycle, predictions, and wide 60-deg radial hit test', () => {
  const u = UniverseMod.createUniverse();
  u.selectOrb(u.getOrbs()[4]); // もじから作る
  assert.strictEqual(u.state.view, 'kana_rows');
  u.selectOrb(u.getOrbs()[1]); // か行
  u.selectOrb(u.getOrbs()[0]); // か
  assert.strictEqual(u.getDraftText(), 'か');
  assert(u.getPredictions().length >= 2);
  u.selectOrb(u.getOrbs()[5]); // にごり・小 -> が
  assert.strictEqual(u.getDraftText(), 'が');
  assert.strictEqual(u.goBack(), true);
  assert.strictEqual(u.state.view, 'kana_rows');

  assert.strictEqual(u.hitRadialOrb(0.05, 0.05, 0.24), -1);
  assert.strictEqual(u.hitRadialOrb(0.8, 0.0, 0.24), 2);
  assert.strictEqual(u.hitRadialOrb(-0.8, 0.0, 0.24), 5);
  assert.strictEqual(u.hitRadialOrb(-0.5, 0.7, 0.24), 0);
  assert.strictEqual(u.hitRadialOrb(0.5, -0.7, 0.24), 3);
});

// 4) アイコンゼロ検証・長めの瞬きクリック既定・呼び出しベル・明示読み上げゲート・Google Play準拠
test('Icon-free UI invariant, Long-Blink Click default, Call Bell, explicit speech gate & Play compliance', () => {
  const def = UniverseMod.defaultPrefs();
  assert.strictEqual(def.blinkClickMs, 650, 'default long-blink click should be 650ms');
  assert.strictEqual(def.dwellMs, 0, 'default dwell should be 0 (off) to prevent accidental gaze clicks');
  assert.strictEqual(def.fontSize, 'large', 'default font should be large for accessibility');

  const aud = AudioMod.createAudio();
  assert.strictEqual(aud.speakExplicit('テスト', false), false, 'unconfirmed speech must be blocked');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8');
  // 絵文字・アイコン記号ゼロの自動検証
  assert(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(html), 'index.html must be 100% icon/emoji-free');
  assert(html.includes('TASUKE'), 'brand TASUKE missing');
  assert(html.includes("connect-src 'none'"), 'missing strict offline CSP');
  assert(html.includes('sr-only-video'), 'camera video must remain hidden');
  assert(html.includes('btnFlip180'), 'missing 180-deg facing flip button');
  assert(html.includes('callOverlay'), 'missing Call Bell overlay');
  assert(html.includes('sleepOverlay'), 'missing Sleep Dim overlay');
  assert(html.includes('segBlink'), 'missing Long-Blink Click setting');
  assert(!/https?:\/\//i.test(html), 'external URL found in index.html');
  assert(appJs.includes('visibilitychange') && appJs.includes('pagehide'), 'missing lifecycle camera/audio stop');
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
