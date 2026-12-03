#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Shaders = require('./gl/pinball_shader.js');
const PhysicsMod = require('./game/pinball_physics.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) 引き算の憲法＆白飛びゼロHDRブルーム検証
test('Subtraction Constitution, strict CSP & 3D Cosmic Pinball HDR shader', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const buttons = html.match(/<button\b/g) || [];
  assert(buttons.length <= 2, `expected <=2 buttons, got ${buttons.length}`);
  assert(html.includes("connect-src 'none'"));
  assert(!/https?:\/\//i.test(html));
  assert(Shaders.FRAG_SCENE.includes('uBalls[6]'), 'must render up to 6 multiballs');
  assert(Shaders.FRAG_SCENE.includes('uBumpers[5]'), 'must render 5 raised crystal bumpers');
  assert(Shaders.FRAG_BLOOM.includes('smoothstep(1.12, 1.98, l)'), 'bloom threshold must prevent white blowout');
});

// 2) プランジャー発射 → 上部アーチ通過 → プレイフィールド進入＆バンパー得点
test('Plunger launch exits shooter lane around upper cosmic arch into active play', () => {
  const pb = PhysicsMod.createPinball();
  assert.strictEqual(pb.state.balls.length, 1);
  assert.strictEqual(pb.state.balls[0].inLane, true);

  pb.step(0.016, { launchPulse: true });
  let exitedLane = false;
  let scored = false;
  for (let i = 0; i < 360; i++) {
    pb.step(0.016, { left: (i % 40) < 12, right: (i % 40) >= 20 && (i % 40) < 32 });
    if (pb.state.balls.some((b) => !b.inLane)) exitedLane = true;
    if (pb.state.score > 0) scored = true;
  }
  assert(exitedLane, 'ball must exit shooter lane around upper arch');
  assert(scored, 'ball must score points on bumpers/targets/slingshots');
});

// 3) フリッパー角速度伝達テスト（落下するボールを確実に上方向へ打ち返す）
test('Flipper angular velocity transfers strong upward shot impulse', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  b.x = -2.4;
  b.z = 13.3;
  b.vx = 0;
  b.vz = 10.0;

  let kickedUp = false;
  for (let i = 0; i < 15; i++) {
    pb.step(0.016, { left: true });
    if (b.vz < -8.0) { kickedUp = true; break; }
  }
  assert(kickedUp, `expected flipper to kick ball strongly upward, final vz=${b.vz.toFixed(2)}`);
});

// 4) 4ドロップターゲット全消し → MULTIBALL ＆ FEVER 自動発動
test('Clearing all 4 drop-targets triggers MULTIBALL (>=3 balls) and FEVER mode', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  // 3つを先に倒し、最後の1つにボールを当てて全消しトリガーを検証
  pb.state.targets[0].up = false;
  pb.state.targets[1].up = false;
  pb.state.targets[2].up = false;
  b.x = pb.state.targets[3].x - 0.9;
  b.z = pb.state.targets[3].z;
  b.vx = 18.0;
  b.vz = 0;

  let sawMultiball = false;
  for (let i = 0; i < 12; i++) {
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'multiball')) sawMultiball = true;
  }
  assert(sawMultiball, 'bank clear must emit multiball event');
  assert(pb.state.balls.length >= 3, `expected >=3 balls in multiball, got ${pb.state.balls.length}`);
  assert(pb.state.feverTimer > 0, 'FEVER mode must activate on multiball');
});

// 5) 超軽量3KB顔トラッカー（face_pinball.js）の瞬き即反応テスト
test('Ultra-light face_pinball.js detects blink dip immediately', () => {
  const FaceMod = require('./core/face_pinball.js');
  const fp = FaceMod.createFacePinball();
  const w = 128, h = 80;
  const openLum = new Uint8Array(w * h).fill(140);
  const blinkLum = new Uint8Array(w * h).fill(140);
  // 両目ゾーン（y: 26%..48%, x: 28%..72%）の輝度が瞬きで低下
  for (let y = Math.floor(h * 0.26); y < Math.floor(h * 0.48); y++) {
    for (let x = Math.floor(w * 0.28); x < Math.floor(w * 0.72); x++) blinkLum[y * w + x] = 112;
  }
  fp.step({ w, h, lum: openLum }, null, 0.016, 100);
  const out = fp.step({ w, h, lum: blinkLum }, null, 0.016, 116);
  assert.strictEqual(out.anyBlink, true, 'must detect blink dip immediately');
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
