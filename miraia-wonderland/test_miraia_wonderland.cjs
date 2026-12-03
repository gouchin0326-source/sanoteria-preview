'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');

var FaceMuscle = require('./core/face_muscle.js');
var FpsScaler = require('./core/fps_scaler.js');
var MemoryJar = require('./core/memory_jar.js');
var LupiGuide = require('./core/lupi_guide.js');
var WonderShaders = require('./worlds/wonder_shaders.js');
var WonderWorlds = require('./worlds/wonder_worlds.js');

var passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('PASS:', name);
  } catch (err) {
    console.error('FAIL:', name, err && err.stack ? err.stack : err);
    process.exitCode = 1;
  }
}

function makeMockAudio() {
  var calls = { pad: 0, gate: 0, ripple: 0, bloom: 0, bubble: 0, silence: 0 };
  return {
    calls: calls,
    setDreamPad: function () { calls.pad++; },
    playGate: function () { calls.gate++; },
    playRipple: function () { calls.ripple++; },
    playSmileBloom: function () { calls.bloom++; },
    playBubble: function () { calls.bubble++; },
    tone: function () {},
    silence: function () { calls.silence++; }
  };
}

function makeMockCtx() {
  var noop = function () {};
  var grad = { addColorStop: noop };
  return {
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    fillRect: noop, beginPath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, arc: noop, ellipse: noop, closePath: noop,
    stroke: noop, fill: noop, fillText: noop,
    createLinearGradient: function () { return grad; },
    createRadialGradient: function () { return grad; }
  };
}

// 1. 10-axis micro facial muscle engine + lighting invariance + negative control
test('10-axis Face Muscle Engine detects micro X/Y/Z, smile, browUp, frown, jawOpen, L-wink, blink & negative control', function () {
  var eng = FaceMuscle.createEngine();
  eng.lock(FaceMuscle.synthFaceFrame({ seed: 1 }));
  var t = 1000;

  var outSide = null;
  for (var i = 0; i < 10; i++) {
    t += 33;
    outSide = eng.step(FaceMuscle.synthFaceFrame({ seed: 2 + i, dxPx: 3.5, lightShift: 15 }), t);
  }
  assert.strictEqual(outSide.lost, false);
  assert.ok(outSide.dx > 0.40 && Math.abs(outSide.dz) < 0.08);

  var outZ = null;
  for (var z = 0; z < 14; z++) {
    t += 33;
    outZ = eng.step(FaceMuscle.synthFaceFrame({ seed: 20 + z, scale: 1.14, lightShift: 20 }), t);
  }
  assert.ok(outZ.dz > 0.55);

  var outSmile = null;
  for (var s = 0; s < 14; s++) {
    t += 33;
    outSmile = eng.step(FaceMuscle.synthFaceFrame({ seed: 40 + s, smile: 0.95, lightShift: 10 }), t);
  }
  assert.ok(outSmile.smile > 0.35);

  var outBrow = null;
  for (var b = 0; b < 14; b++) {
    t += 33;
    outBrow = eng.step(FaceMuscle.synthFaceFrame({ seed: 60 + b, browUp: 0.95 }), t);
  }
  assert.ok(outBrow.browUp > 0.35);

  var outFrown = null;
  for (var fr = 0; fr < 14; fr++) {
    t += 33;
    outFrown = eng.step(FaceMuscle.synthFaceFrame({ seed: 80 + fr, frown: 0.95 }), t);
  }
  assert.ok(outFrown.frown > 0.35);

  var outJaw = null;
  for (var j = 0; j < 14; j++) {
    t += 33;
    outJaw = eng.step(FaceMuscle.synthFaceFrame({ seed: 100 + j, jawOpen: 0.95, lightShift: 12 }), t);
  }
  assert.ok(outJaw.jawOpen > 0.35);

  var sawWinkL = false;
  for (var w = 0; w < 10; w++) {
    t += 33;
    if (eng.step(FaceMuscle.synthFaceFrame({ seed: 120 + w, blinkL: true, blinkR: false }), t).winkL) sawWinkL = true;
  }
  assert.strictEqual(sawWinkL, true);

  var sawBlink = false;
  for (var bl = 0; bl < 10; bl++) {
    t += 33;
    if (eng.step(FaceMuscle.synthFaceFrame({ seed: 140 + bl, blink: true }), t).blinkPulse) sawBlink = true;
  }
  assert.strictEqual(sawBlink, true);

  var broken = new Uint8Array(128 * 80);
  for (var k = 0; k < broken.length; k++) broken[k] = (k % 2 === 0) ? 255 : 0;
  t += 33;
  var outLost = eng.step({ w: 128, h: 80, lum: broken }, t);
  assert.strictEqual(outLost.lost, true);
  assert.strictEqual(outLost.dx, 0);
  assert.strictEqual(outLost.smile, 0);
});

// 2. All 5 WebGL2 GLSL Shaders & 60s Flight Worlds + Lupi Guide
test('All 5 WebGL2 raymarching shaders build cleanly & all 5 flight worlds finish 60s with valid GL uniforms', function () {
  var runner = WonderWorlds.createRunner();
  var lupi = LupiGuide.createLupi();
  var audio = makeMockAudio();
  var ctx = makeMockCtx();
  var bounds = { w: 375, h: 667 };

  assert.strictEqual(WonderWorlds.WORLDS.length, 5);
  assert.ok(WonderShaders.VERT_FULLSCREEN.indexOf('#version 300 es') >= 0);
  assert.ok(WonderShaders.FRAG_COMPOSITE.indexOf('aces(') >= 0, 'Composite shader must include ACES filmic tone map');

  WonderWorlds.WORLDS.forEach(function (wObj) {
    var frag = WonderShaders.buildSceneFrag(wObj.idx);
    assert.ok(frag.indexOf('#define WORLD_ID ' + wObj.idx) >= 0);
    assert.ok(frag.indexOf('for (int i = 0; i < 92; i++)') >= 0, '92-step raymarch loop present');
    assert.ok(frag.indexOf('uniform float uSmile;') >= 0, 'Facial smile uniform present');

    runner.initWorld(wObj, 60);
    var done = false;
    for (var f = 0; f < 65 * 20; f++) {
      var face = {
        dx: Math.sin(f * 0.05) * 0.35, dy: Math.cos(f * 0.04) * 0.25, dz: 0.22, roll: Math.sin(f * 0.03) * 0.28,
        smile: (f % 60 === 10) ? 0.8 : 0.1,
        jawOpen: (f % 80 === 20) ? 0.7 : 0.0,
        browUp: 0.3, frown: 0.1, warmth: 0.65,
        blinkPulse: (f % 50 === 5), winkL: false, winkR: false
      };
      if (runner.update(0.05, face, bounds, audio, false)) { done = true; break; }
    }
    assert.strictEqual(done, true, 'World ' + wObj.id + ' should finish at 60s');
    var glSt = runner.getGlState();
    assert.strictEqual(glSt.worldIdx, wObj.idx);
    assert.strictEqual(glSt.gateVecs.length, 24);
    assert.strictEqual(glSt.gateStates.length, 6);
    assert.ok(Number.isFinite(glSt.pos.z) && glSt.pos.z > 500, 'Camera should fly forward down raymarched valley');
    runner.renderHudTimeline(ctx, bounds);
  });

  MemoryJar.ACCESSORIES.forEach(function (a) {
    lupi.update(0.033, { dx: 0.2, roll: 0.2, smile: 0.6, winkL: true }, 1.2);
    lupi.render(ctx, 187, 280, 1.0, 1.2, { smile: 0.6, blinkL: 0.8 }, a.id);
  });
  assert.ok(audio.calls.silence >= 5);
});

// 3. Memory Jar drops, accessory unlocks & wipe
test('Memory Jar collects Light Drops, unlocks Lupi accessories progressively, and wipes cleanly', function () {
  var map = {};
  var mock = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null; },
    setItem: function (k, v) { map[k] = String(v); },
    removeItem: function (k) { delete map[k]; }
  };
  var mem = MemoryJar.createMemory(mock);
  for (var i = 0; i < 6; i++) {
    mem.recordJourney(WonderWorlds.WORLDS[i % WonderWorlds.WORLDS.length], 0.25, 0.72, 6, 5);
  }
  assert.strictEqual(mem.getState().drops.length, 6);
  assert.strictEqual(mem.unlockedAccessories().filter(function (a) { return a.unlocked; }).length, 5);
  mem.wipeAll();
  assert.strictEqual(Object.keys(map).length, 0);
});

// 4. FPS scaler
test('FPS scaler adapts DPR cleanly', function () {
  var sc = FpsScaler.createScaler({ minDpr: 0.65, maxDpr: 1.5, initialDpr: 1.25 });
  var d0 = sc.getDpr();
  for (var i = 0; i < 30; i++) sc.tick(0.035);
  assert.ok(sc.getDpr() < d0);
  var low = sc.getDpr();
  for (var j = 0; j < 110; j++) sc.tick(0.016);
  assert.ok(sc.getDpr() > low);
});

// 5. Google Play HCD & Privacy Compliance Audit
test('Google Play compliance: strict CSP, zero external URLs, hidden raw video, lifecycle stop, non-medical notice', function () {
  var dir = __dirname;
  var html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  var css = fs.readFileSync(path.join(dir, 'style.css'), 'utf8');
  var appJs = fs.readFileSync(path.join(dir, 'ui', 'app.js'), 'utf8');

  assert.ok(html.indexOf("connect-src 'none'") >= 0);
  assert.ok(html.indexOf("media-src 'self' mediastream: blob:") >= 0);
  assert.ok(html.indexOf('sr-only-video') >= 0);
  assert.ok(html.indexOf('プライバシー') >= 0 && html.indexOf('医療機器') >= 0);
  assert.strictEqual(/https?:\/\//i.test(html + '\n' + css + '\n' + appJs), false);
  assert.ok(appJs.indexOf('visibilitychange') >= 0 && appJs.indexOf('pagehide') >= 0);
});

if (!process.exitCode) {
  console.log('\nALL TESTS PASSED: ' + passed + '/' + passed);
}
