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

// 1) 引き算の憲法＆6世界月光HDRシェーダー検証
test('Subtraction Constitution, strict CSP & 6-World Moon Glass HDR shader', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const buttons = html.match(/<button\b/g) || [];
  assert(buttons.length <= 2, `expected <=2 buttons, got ${buttons.length}`);
  assert(html.includes("connect-src 'none'"));
  assert(!/https?:\/\//i.test(html));
  assert(Shaders.FRAG_SCENE.includes('uBumpers[10]'), 'must support 8 base + 2 growing bonus bumpers');
  assert(Shaders.FRAG_SCENE.includes('uMoonCol'), 'must render themed lunar disk in sky');
  assert(Shaders.FRAG_BLOOM.includes('smoothstep(1.12, 1.98, l)'), 'bloom threshold must prevent white blowout');
});

// 2) 6種類の月世界盤面テーブル検証
test('6 distinct Moon Table Worlds with unique themes & bumper layouts', () => {
  assert.strictEqual(Worlds.COUNT, 6);
  const names = new Set();
  for (let i = 0; i < Worlds.COUNT; i++) {
    const w = Worlds.getWorld(i);
    names.add(w.name);
    assert.strictEqual(w.bumpers.length, 8);
  }
  assert.strictEqual(names.size, 6, 'all 6 worlds must have unique names');
});

// 3) コミカル月うさぎ（フリッパー蹴り・月見団子キャッチ・うさぎバウンド）検証
test('Comical Moon Rabbit mascot reacts to flippers, grabs Moon-Mochi & bounces ball', () => {
  const pb = PhysicsMod.createPinball();
  pb.step(0.016, { left: true });
  assert.strictEqual(pb.state.rabbit.mood, 'kick');

  // 月見団子キャッチ
  pb.state.mochi.active = true;
  pb.state.mochi.x = pb.state.rabbit.x + 0.5;
  pb.state.mochi.z = pb.state.rabbit.z;
  const evMochi = pb.step(0.016, {});
  assert(evMochi.some((e) => e.type === 'mochi_grab'), 'rabbit must catch Moon-Mochi item');
  assert.strictEqual(pb.state.rabbit.mood, 'proud');

  // ボール直撃で RABBIT BOUNCE!
  const b = pb.state.balls[0];
  b.inLane = false;
  b.x = pb.state.rabbit.x;
  b.z = pb.state.rabbit.z - 0.4;
  b.vz = 10.0;
  const evBounce = pb.step(0.016, {});
  assert(evBounce.some((e) => e.type === 'rabbit_bounce'), 'rabbit must bounce ball upward');
  assert.strictEqual(pb.state.rabbit.mood, 'dizzy');
});

// 4) 6ターゲット全消し → SUPER MULTIBALL ＋ 育つ台（黄金バンパー追加）＋ 次の月世界へ進化
test('6-target bank clear triggers SUPER MULTIBALL, Growing Table bonus bumper & Next Moon World', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  for (let i = 0; i < 5; i++) pb.state.targets[i].up = false;
  b.x = pb.state.targets[5].x - 0.9;
  b.z = pb.state.targets[5].z;
  b.vx = 20.0;
  b.vz = 0;

  let sawGrow = false, sawWorld = false, sawMulti = false;
  for (let i = 0; i < 12; i++) {
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'table_grow')) sawGrow = true;
    if (evs.some((e) => e.type === 'world_shift')) sawWorld = true;
    if (evs.some((e) => e.type === 'multiball')) sawMulti = true;
  }
  assert(sawMulti, 'must spawn multiball');
  assert(sawGrow, 'table must grow with bonus golden bumper');
  assert(sawWorld, 'must advance to next Moon World');
  assert.strictEqual(pb.state.bumpers.length, 9, 'bumpers must grow from 8 to 9');
  assert.strictEqual(pb.state.worldIdx, 1, 'world must advance from 0 to 1');
});

// 5) ギリギリ一瞬スロー＆電車対応の微細顔トラッカー（瞬き＋正面静止「月返し」）
test('Last-Second Slow-Mo & train-friendly discreet face blink/moonCharge tracker', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  b.x = -0.9;
  b.z = 14.5;
  b.vz = 12.0;
  const evSlow = pb.step(0.016, {});
  assert(evSlow.some((e) => e.type === 'clutch_slow'), 'near-drain plunge must trigger clutch slow-mo');
  assert(pb.state.slowMo > 0.5);

  const fp = FaceMod.createFacePinball();
  const w = 128, h = 80;
  const openLum = new Uint8Array(w * h).fill(140);
  const blinkLum = new Uint8Array(w * h).fill(140);
  for (let y = Math.floor(h * 0.26); y < Math.floor(h * 0.48); y++) {
    for (let x = Math.floor(w * 0.28); x < Math.floor(w * 0.72); x++) blinkLum[y * w + x] = 112;
  }
  // 正面静止で月返しが溜まる＋瞬き即検出
  let lastOut = null;
  for (let i = 0; i < 65; i++) lastOut = fp.step({ w, h, lum: openLum }, null, 0.016, 100 + i * 16);
  assert(lastOut.moonCharge > 0.5, 'calm center hold must build Moon Counter charge');
  const bOut = fp.step({ w, h, lum: blinkLum }, null, 0.016, 1500);
  assert.strictEqual(bOut.anyBlink, true, 'must detect natural blink immediately');
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
