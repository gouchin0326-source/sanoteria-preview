#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Shaders = require('./gl/pinball_shader.js');
const PhysicsMod = require('./game/pinball_physics.js');
const FaceMod = require('./core/face_pinball.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) 引き算の憲法＆巨大3ゾーン盤面HDRシェーダー検証
test('Subtraction Constitution, strict CSP & Giant 3-Zone Mega-Table HDR shader', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const buttons = html.match(/<button\b/g) || [];
  assert(buttons.length <= 2, `expected <=2 buttons, got ${buttons.length}`);
  assert(html.includes("connect-src 'none'"));
  assert(!/https?:\/\//i.test(html));
  assert(Shaders.FRAG_SCENE.includes('uBalls[6]'), 'must render up to 6 multiballs');
  assert(Shaders.FRAG_SCENE.includes('uBumpers[8]'), 'must render 8 raised crystal bumpers');
  assert(Shaders.FRAG_SCENE.includes('uFlippers[3]'), 'must render 3 flippers (L/R/Upper)');
  assert(Shaders.FRAG_BLOOM.includes('smoothstep(1.12, 1.98, l)'), 'bloom threshold must prevent white blowout');
});

// 2) プランジャー発射 → 上部ギャラクシーアーチ通過 → プレイフィールド進入＆得点
test('Plunger launch exits shooter lane around upper galaxy arch into active play', () => {
  const pb = PhysicsMod.createPinball();
  assert.strictEqual(pb.state.balls.length, 1);
  assert.strictEqual(pb.state.balls[0].inLane, true);

  pb.step(0.016, { launchPulse: true });
  let exitedLane = false;
  let scored = false;
  for (let i = 0; i < 420; i++) {
    pb.step(0.016, { left: (i % 40) < 12, right: (i % 40) >= 20 && (i % 40) < 32 });
    if (pb.state.balls.some((b) => !b.inLane)) exitedLane = true;
    if (pb.state.score > 0) scored = true;
  }
  assert(exitedLane, 'ball must exit shooter lane around upper arch');
  assert(scored, 'ball must score points on bumpers/targets/slingshots');
});

// 3) フリッパー角速度伝達テスト
test('Flipper angular velocity transfers strong upward shot impulse', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  b.x = -2.6;
  b.z = 14.9;
  b.vx = 0;
  b.vz = 10.0;

  let kickedUp = false;
  for (let i = 0; i < 15; i++) {
    pb.step(0.016, { left: true });
    if (b.vz < -8.0) { kickedUp = true; break; }
  }
  assert(kickedUp, `expected flipper to kick ball strongly upward, final vz=${b.vz.toFixed(2)}`);
});

// 4) 6ドロップターゲット全消し → SUPER MULTIBALL ＆ FEVER 自動発動
test('Clearing all 6 drop-targets triggers SUPER MULTIBALL (>=4 balls) and FEVER mode', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  for (let i = 0; i < 5; i++) pb.state.targets[i].up = false;
  b.x = pb.state.targets[5].x - 0.9;
  b.z = pb.state.targets[5].z;
  b.vx = 20.0;
  b.vz = 0;

  let sawMultiball = false;
  for (let i = 0; i < 12; i++) {
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'multiball')) sawMultiball = true;
  }
  assert(sawMultiball, 'bank clear must emit multiball event');
  assert(pb.state.balls.length >= 4, `expected >=4 balls in super multiball, got ${pb.state.balls.length}`);
  assert(pb.state.feverTimer > 0, 'FEVER mode must activate on multiball');
});

// 5) 顔の向きギミック（コズミック重力偏向＋中央セーブポスト＋瞬き検出）
test('Face-direction gimmicks: gravity tilt, center Save Post rescue & instant blink detection', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false;
  b.x = -0.9;
  b.z = 15.2;
  b.vx = 0;
  b.vz = 12.0;

  let savedByPost = false;
  for (let i = 0; i < 20; i++) {
    const evs = pb.step(0.016, { gravTilt: 0.85, savePost: true });
    if (evs.some((e) => e.type === 'post_save')) savedByPost = true;
  }
  assert(savedByPost, 'raising center Save Post via face pitch must bounce draining ball back up');
  assert(b.vx > 0.5, 'face gravTilt must deflect ball horizontally');

  const fp = FaceMod.createFacePinball();
  const w = 128, h = 80;
  const openLum = new Uint8Array(w * h).fill(140);
  const blinkLum = new Uint8Array(w * h).fill(140);
  for (let y = Math.floor(h * 0.26); y < Math.floor(h * 0.48); y++) {
    for (let x = Math.floor(w * 0.28); x < Math.floor(w * 0.72); x++) blinkLum[y * w + x] = 112;
  }
  fp.step({ w, h, lum: openLum }, null, 0.016, 100);
  const out = fp.step({ w, h, lum: blinkLum }, null, 0.016, 116);
  assert.strictEqual(out.anyBlink, true, 'must detect blink dip immediately');
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
