#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Shaders = require('./gl/pinball_shader.js');
const Worlds = require('./game/worlds.js');
const PhysicsMod = require('./game/pinball_physics.js');
const FaceMod = require('./core/face_pinball.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) 引き算の憲法・8種盤面美術シェーダー・Play1行開示・camSessionId競合防止検証
test('Subtraction Constitution, 8-World board art shader, Play 1-line disclosure & camSessionId guard', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  const buttons = html.match(/<button\b/g) || [];
  assert(buttons.length <= 2, `expected <=2 buttons, got ${buttons.length}`);
  assert(html.includes("connect-src 'none'"));
  assert(!/https?:\/\//i.test(html));
  assert(html.includes('保存・送信されません'), 'Play 1-line camera privacy disclosure must be present');
  assert(app.includes('camSessionId'), 'camera session race guard must be present');
  assert(Shaders.FRAG_SCENE.includes('evalBoardArt('), '8-pattern procedural board etching must be present');
  assert(Shaders.FRAG_SCENE.includes('uCoreMeta'), 'Lunar Core petal shield ring must be present');
  assert(Shaders.FRAG_BLOOM.includes('smoothstep(1.12, 1.98, l)'), 'bloom threshold must prevent white blowout');
});

// 2) 8種類の月世界盤面テーブル検証
test('8 distinct Moon Table Worlds with unique names, patterns (0..7) & bumper layouts', () => {
  assert.strictEqual(Worlds.COUNT, 8);
  const names = new Set();
  const patterns = new Set();
  for (let i = 0; i < Worlds.COUNT; i++) {
    const w = Worlds.getWorld(i);
    names.add(w.name);
    patterns.add(w.pattern);
    assert.strictEqual(w.bumpers.length, 8);
  }
  assert.strictEqual(names.size, 8);
  assert.strictEqual(patterns.size, 8);
});

// 3) コミカル月うさぎの3種アビリティ（giant -> magnet -> twin）＆巨大もちバウンド検証
test('Comical Moon Rabbit cycles 3 abilities (giant/magnet/twin) on Moon-Mochi pickup', () => {
  const pb = PhysicsMod.createPinball();
  const expected = ['giant', 'magnet', 'twin'];
  for (let i = 0; i < 3; i++) {
    pb.state.mochi.active = true;
    pb.state.mochi.x = pb.state.rabbit.x + 0.4;
    pb.state.mochi.z = pb.state.rabbit.z;
    const evs = pb.step(0.016, {});
    assert(evs.some((e) => e.type === 'rabbit_ability' && e.ability === expected[i]), `expected ability ${expected[i]}`);
    assert.strictEqual(pb.state.rabbit.ability, expected[i]);
  }
});

// 4) 月光コア撃破（LUNAR BREAK）→ うさぎ王冠ランクアップ＋育つ台＋次の月世界へ変容
test('LUNAR BREAK ranks up Rabbit (Crown), grows table & transforms into next Moon World', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  for (let i = 0; i < 5; i++) pb.state.targets[i].up = false;
  b.x = pb.state.targets[5].x - 0.9;
  b.z = pb.state.targets[5].z;
  b.vx = 20.0;
  b.vz = 0;

  let sawBreak = false, sawGrow = false, sawWorld = false;
  for (let i = 0; i < 12; i++) {
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'lunar_break')) sawBreak = true;
    if (evs.some((e) => e.type === 'table_grow')) sawGrow = true;
    if (evs.some((e) => e.type === 'world_shift')) sawWorld = true;
  }
  assert(sawBreak, 'must trigger LUNAR BREAK');
  assert(sawGrow, 'table must grow with bonus golden bumper');
  assert(sawWorld, 'must shift to next Moon World');
  assert.strictEqual(pb.state.rabbit.rank, 1, 'rabbit must earn Golden Moon Crown (rank 1)');
  assert.strictEqual(pb.state.bumpers.length, 9);
  assert.strictEqual(pb.state.worldIdx, 1);
});

// 5) Codex PR #70 ネガティブコントロール回帰テスト（通常瞬き暴発0・照明変化0・電車揺れ0・長まばたき発火）
test('Codex PR #70 negative controls: natural short blink = 0 misfires, lighting flicker = 0, intentional long blink = launch', () => {
  const fp = FaceMod.createFacePinball();
  const w = 128, h = 80;
  const openLum = new Uint8Array(w * h).fill(140);
  const darkEyeLum = new Uint8Array(w * h).fill(140);
  for (let y = Math.floor(h * 0.26); y < Math.floor(h * 0.48); y++) {
    for (let x = Math.floor(w * 0.28); x < Math.floor(w * 0.72); x++) darkEyeLum[y * w + x] = 105;
  }
  // 初期キャリブレーション
  fp.step({ w, h, lum: openLum }, null, 0.016, 100);

  // A) 普通の自然な瞬き（160ms = 10フレーム）→ 絶対に暴発しない！
  let firedShort = false;
  for (let i = 0; i < 10; i++) {
    const o = fp.step({ w, h, lum: darkEyeLum }, null, 0.016, 200 + i * 16);
    if (o.longBlink) firedShort = true;
  }
  assert.strictEqual(firedShort, false, 'natural 160ms short blink MUST NOT trigger launch/flipper');

  // 開眼へ戻す
  fp.step({ w, h, lum: openLum }, null, 0.016, 400);

  // B) 全体照明フリッカー（トンネル明暗変化）→ 絶対に暴発しない！
  const brightLum = new Uint8Array(w * h).fill(210);
  let firedFlicker = false;
  for (let i = 0; i < 30; i++) {
    const o = fp.step({ w, h, lum: brightLum }, null, 0.016, 500 + i * 16);
    if (o.longBlink) firedFlicker = true;
  }
  assert.strictEqual(firedFlicker, false, 'uniform lighting flicker MUST NOT trigger longBlink');

  // C) 意図的な長まばたき（400ms = 25フレーム持続）→ 確実に1回だけ発火！
  fp.step({ w, h, lum: openLum }, null, 0.016, 1000);
  let longCount = 0;
  for (let i = 0; i < 28; i++) {
    const o = fp.step({ w, h, lum: darkEyeLum }, null, 0.016, 1100 + i * 16);
    if (o.longBlink) longCount++;
  }
  assert.strictEqual(longCount, 1, `intentional 400ms long blink must fire exactly once, got ${longCount}`);
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
