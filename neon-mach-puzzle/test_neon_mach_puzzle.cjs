#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Shaders = require('./gl/mach_shader.js');
const EngineMod = require('./game/puzzle_engine.js');
const HybridMod = require('./core/face_hybrid.js');
const StorageMod = require('./core/storage.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) WebGL2 シェーダー全4空間＆衝撃波コンポジット検証
test('WebGL2 shaders (4 spatial worlds + bloom + shockwave composite)', () => {
  assert.strictEqual(Shaders.WORLD_COUNT, 4);
  assert(Shaders.VERT_FULLSCREEN.includes('#version 300 es'));
  assert(Shaders.FRAG_BLOOM_EXTRACT.includes('uThreshold'));
  assert(Shaders.FRAG_BLUR.includes('uDir'));
  assert(Shaders.FRAG_COMPOSITE.includes('uShockwave'));
  assert(Shaders.FRAG_COMPOSITE.includes('aces('));
  for (let w = 0; w < Shaders.WORLD_COUNT; w++) {
    const src = Shaders.buildSceneFrag(w);
    assert(src.includes('#version 300 es'), `world ${w} missing GLSL 300 es`);
    assert(src.includes('uPrisms[12]'), `world ${w} missing uPrisms`);
    assert(src.includes('uPrismMeta[12]'), `world ${w} missing uPrismMeta`);
    assert(src.includes('uWavePulse'), `world ${w} missing uWavePulse`);
    assert(src.includes('sdOctahedron'), `world ${w} missing crystal SDF`);
  }
});

// 2) 超音速3チェーン爆発・巨大ゲート粉砕・共鳴シフト・60秒4空間ライド完走テスト
test('Supersonic puzzle mechanics (3-chain blast, gate shatter, resonance shift, 60s 4-world ride)', () => {
  const eng = EngineMod.createEngine({ duration: 60.0 });
  eng.reset('ride60', 0);

  let chains = 0;
  let gates = 0;
  let resonanceEvents = 0;
  let sectorsSeen = new Set([0]);
  let finishedSummary = null;

  // 合成オートパイロット：ドック色と一致する最も近い前方クリスタル／ゲートへ滑空し、異色なら共鳴シフト発射！
  for (let i = 0; i < 4200 && !finishedSummary; i++) {
    const st = eng.state;
    const dockCol = st.dock.length > 0 ? st.dock[0] : -1;
    let best = null;
    for (const p of st.prisms) {
      if (p.collected || p.z <= st.camZ + 0.5) continue;
      if (!best || p.z < best.z) best = p;
    }
    let steerX = 0;
    let useRes = false;
    if (best) {
      // 同レーン付近に一致色があれば優先
      const upcoming = st.prisms.filter((p) => !p.collected && p.z > st.camZ + 0.5 && p.z < best.z + 4.0);
      const match = upcoming.find((p) => dockCol < 0 || p.color === dockCol || p.color === 3);
      const target = match || best;
      steerX = target.lane === 0 ? -0.9 : (target.lane === 2 ? 0.9 : 0);
      if (!match && st.resonanceCharge >= 0.99 && st.dock.length >= 1) {
        useRes = true;
      }
    }
    const evs = eng.step(0.016, { steerX, steerY: 0, resonance: useRes });
    sectorsSeen.add(eng.state.worldIdx);
    for (const ev of evs) {
      if (ev.type === 'chain') chains++;
      if (ev.type === 'gate_shatter') gates++;
      if (ev.type === 'resonance') resonanceEvents++;
      if (ev.type === 'finish') finishedSummary = ev.summary;
    }
  }

  assert(finishedSummary, '60s ride must finish');
  assert(chains >= 3, `expected >=3 chains, got ${chains}`);
  assert(gates >= 2, `expected >=2 shattered gates, got ${gates}`);
  assert(resonanceEvents >= 1, `expected >=1 resonance shift, got ${resonanceEvents}`);
  assert.strictEqual(sectorsSeen.size, 4, `expected all 4 spatial worlds visited, got ${sectorsSeen.size}`);
  assert(finishedSummary.maxMach >= 2.2, `expected supersonic Mach >= 2.2, got ${finishedSummary.maxMach}`);
  assert(['S+', 'S', 'A'].includes(finishedSummary.grade), `unexpected low grade: ${finishedSummary.grade}`);
});

// 3) 共通ハイブリッド顔エンジン（MediaPipe→0モデル自動フォールバック＋静止ネガティブコントロール）
test('Shared Hybrid Face engine (MediaPipe adapter -> 0-model fallback + static negative control)', () => {
  const mkFrame = (shiftX) => {
    const w = 128, h = 80;
    const lum = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - (64 + shiftX);
        const dy = y - 40;
        const r2 = dx * dx + dy * dy;
        lum[y * w + x] = Math.max(0, Math.min(255, Math.round(60 + 140 * Math.exp(-r2 / 360))));
      }
    }
    return { w, h, lum };
  };

  let failMp = false;
  const mockMp = {
    lock() {},
    detect() {
      if (failMp) throw new Error('offline wasm unavailable');
      return {
        pose: { yaw: 0.42, pitch: 0.1, dz: 0, roll: 0.15 },
        blendshapes: { eyeBlinkLeft: 0.8, eyeBlinkRight: 0.85, mouthSmileLeft: 0.2, mouthSmileRight: 0.2 }
      };
    }
  };

  const hf = HybridMod.createHybrid({ mediaPipeAdapter: mockMp });
  const base = mkFrame(0);
  hf.lock(base);
  const outMp = hf.step(base, {}, 1000);
  assert.strictEqual(outMp.provider, 'mediapipe');
  assert.strictEqual(outMp.blinkPulse, true);

  // フォールバック検証（無停止で micro_math へ移行）
  failMp = true;
  const outFallback = hf.step(base, {}, 1200);
  assert.strictEqual(outFallback.provider, 'micro_math');
  assert(Math.abs(outFallback.dx) < 0.08, `static negative control failed: dx=${outFallback.dx}`);
});

// 4) ローカル保存・オーラ解放・初期化＆Google Playオフライン準拠チェック
test('Storage unlock/wipe and Google Play offline privacy compliance', () => {
  const mem = {};
  const fakeStore = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: (k) => { delete mem[k]; }
  };

  let d = StorageMod.recordRun({ score: 15200, maxMach: 3.42, maxChain: 6, chains: 12, gates: 5 }, fakeStore);
  assert.strictEqual(d.bestScore, 15200);
  const auras = StorageMod.getUnlockedAuras(d);
  assert.strictEqual(auras.filter((a) => a.unlocked).length, 3, '12 chains should unlock 3 auras');
  d = StorageMod.wipe(fakeStore);
  assert.strictEqual(d.bestScore, 0);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8');
  assert(html.includes("connect-src 'none'"), 'missing strict offline CSP');
  assert(html.includes('sr-only-video'), 'camera video must be hidden');
  assert(html.includes('医療・診断・視力矯正を目的としたものではありません'), 'missing non-medical disclosure');
  assert(!/https?:\/\//i.test(html), 'external URL found in index.html');
  assert(appJs.includes('visibilitychange') && appJs.includes('pagehide'), 'missing lifecycle camera cleanup');
});

// 5) 共通ハイブリッド空中ハンドエンジン（MP21 18fps間引き→60fps補間＆0モデルフォールバック＋静止ネガティブ）
test('Hybrid Air-Hand engine (MP21 18fps throttle -> 60fps interp, fallback, air-swipe, static negative)', () => {
  const HandMod = require('./core/hand_hybrid.js');
  let calls = 0;
  let shouldFail = false;
  const mockHandMp = {
    detect(_v, tMs) {
      if (shouldFail) throw new Error('no local hand wasm');
      calls++;
      return { x: tMs > 120 ? 0.8 : -0.4, y: 0.1, z: 0.2, roll: 0.1, pinch: tMs > 120 ? 0.85 : 0.1, openness: 0.8, confidence: 0.95 };
    }
  };

  const hh = HandMod.createHybridHand({ handAdapter: mockHandMp, throttleFps: 18 });
  // 16ms間隔で5フレーム回しても18fps(約55ms)間引きにより detect 呼び出しは2回以内に抑えられる
  let out = null;
  for (let t = 0; t <= 64; t += 16) out = hh.step(null, {}, 1000 + t);
  assert.strictEqual(out.provider, 'mp_hand21');
  assert(calls <= 2, `expected throttled MP detect calls <= 2, got ${calls}`);

  // フォールバック＆0モデル静止ネガティブコントロール
  shouldFail = true;
  const makeBlob = (cx, cy, r) => {
    const w = 128, h = 80;
    const lum = new Uint8Array(w * h);
    lum.fill(40);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) lum[y * w + x] = 220;
      }
    }
    return { w, h, lum };
  };
  const fStatic = makeBlob(64, 40, 14);
  hh.step(fStatic, {}, 2000);
  const outStatic = hh.step(fStatic, {}, 2016);
  assert.strictEqual(outStatic.provider, 'hand_micro0');
  assert.strictEqual(outStatic.active, false, 'static frame must not trigger hand motion');

  // 開始位置(x=92)で一度静止してから素早く右へ振る（自撮りミラーなので画像上は左移動 → +X スワイプ発火）
  const fStart = makeBlob(92, 40, 16);
  hh.step(fStart, {}, 2600);
  hh.step(fStart, {}, 3100);
  const outMove1 = hh.step(makeBlob(60, 40, 16), {}, 3132);
  const outMove2 = hh.step(makeBlob(26, 40, 16), {}, 3164);
  assert(outMove1.active || outMove2.active, 'moving hand must be detected');
  assert(outMove1.swipeX === 1 || outMove2.swipeX === 1, `expected right air-swipe (+1), got ${outMove1.swipeX}/${outMove2.swipeX}`);
});

// 6) 統一空間インプット・ハブ（リッチタッチ：フリック→バレルロール・タップ→共鳴・2本指ピンチ・ジャイロ）
test('Unified Spatial Input Hub (Rich Touch flick/tap/pinch, Gyro tilt, Barrel Roll engine snap)', () => {
  const SpatialMod = require('./core/spatial_input.js');
  const sp = SpatialMod.createSpatialInput({ modality: 'touch', sensitivity: 1.0 });

  // クイックタップ → actionPulse
  sp.onPointerDown(1, 200, 300, 400, 800, 100);
  sp.onPointerUp(1, 204, 302, 190);
  const tapOut = sp.step(0.016, { nowMs: 200 });
  assert.strictEqual(tapOut.actionPulse, true, 'quick tap should trigger actionPulse');

  // 右フリック → swipeX=+1 → パズルエンジンで SONIC BARREL ROLL 発火！
  sp.onPointerDown(2, 120, 400, 400, 800, 300);
  sp.onPointerMove(2, 230, 405, 400, 800);
  sp.onPointerUp(2, 240, 405, 420);
  const flickOut = sp.step(0.016, { nowMs: 430 });
  assert.strictEqual(flickOut.swipeX, 1, 'right flick should emit swipeX=+1');

  const eng = EngineMod.createEngine({ duration: 60.0 });
  eng.reset('ride60', 0);
  const evs = eng.step(0.016, { steerX: 0, steerY: 0, swipeX: flickOut.swipeX, pinch: 0.8 });
  assert(evs.some((e) => e.type === 'barrel_roll'), 'swipeX must trigger barrel_roll event');
  assert.strictEqual(eng.state.targetLane, 2, 'right barrel roll from center lane must snap to lane 2');

  // 2本指ピンチ → pinch > 0
  sp.onPointerDown(3, 150, 400, 400, 800, 500);
  sp.onPointerDown(4, 250, 400, 400, 800, 505);
  sp.onPointerMove(4, 360, 400, 400, 800);
  const pinchOut = sp.step(0.016, { nowMs: 540 });
  assert(pinchOut.pinch > 0.5, `expected 2-finger pinch > 0.5, got ${pinchOut.pinch}`);

  // ジャイロ切替＆キャリブレーション
  sp.setModality('gyro');
  sp.onGyroEvent(0, 45);
  sp.recalibrateGyro();
  sp.onGyroEvent(18, 45);
  const gyroOut = sp.step(0.016, { nowMs: 600 });
  assert.strictEqual(gyroOut.provider, 'gyro_tilt');
  assert(gyroOut.steerX > 0.05, `expected positive gyro steerX, got ${gyroOut.steerX}`);
});

// 7) 空間自由飛行向けリッチハンド・ジェスチャー契約（距離depthZ・グー溜めパー解放・カメラ押し出し・指くるくる・パームストップ）
test('Spatial Free-Flight Hand Gesture Contract (depthZ, fist-charge->palm-burst, Z-push, finger spin, palm-stop)', () => {
  const SpatialMod = require('./core/spatial_input.js');
  let sample = { x: 0, y: 0, palmSpan: 0.20, openness: 0.5, pinch: 0, confidence: 0.95 };
  const mockHand = { detect() { return sample; } };
  const sp = SpatialMod.createSpatialInput({ modality: 'hand', handOpts: { handAdapter: mockHand, throttleFps: 18 } });

  // 1) グーで溜める(0.42s) → パー解放で burstPulse + actionPulse 発火！
  sample = { x: 0, y: 0, palmSpan: 0.20, openness: 0.12, pinch: 0, confidence: 0.95 };
  let out = null;
  for (let i = 0; i < 8; i++) out = sp.step(0.016, { videoEl: {}, nowMs: 100 + i * 60 });
  assert(out.holdCharge >= 0.45, `fist should build charge >= 0.45, got ${out.holdCharge}`);
  sample = { x: 0, y: 0, palmSpan: 0.20, openness: 0.92, pinch: 0, confidence: 0.95 };
  out = sp.step(0.016, { videoEl: {}, nowMs: 620 });
  assert.strictEqual(out.burstPulse, true, 'opening palm after fist charge must trigger burstPulse');
  assert.strictEqual(out.actionPulse, true, 'burstPulse must also trigger actionPulse');

  // 2) 手前からカメラ方向へ押し出し(palmSpan 0.20 -> 0.30, 60ms間隔) → depthZ上昇＋pushPulse発火！
  sample = { x: 0, y: 0, palmSpan: 0.20, openness: 0.85, pinch: 0, confidence: 0.95 };
  sp.step(0.016, { videoEl: {}, nowMs: 1640 });
  sample = { x: 0, y: 0, palmSpan: 0.30, openness: 0.85, pinch: 0, confidence: 0.95 };
  out = sp.step(0.016, { videoEl: {}, nowMs: 1700 });
  assert(out.depthZ > 0.5, `closer palmSpan must raise depthZ > 0.5, got ${out.depthZ}`);
  assert.strictEqual(out.pushPulse, true, 'rapid forward hand push must trigger pushPulse');

  // 3) 人差し指でくるくる回す（12点で円軌道）→ spinDir 発火！
  let spinTriggered = 0;
  for (let k = 0; k < 14; k++) {
    const ang = k * 0.55;
    sample = {
      x: 0, y: 0, palmSpan: 0.20, openness: 0.5, pinch: 0, confidence: 0.95,
      tipX: Math.cos(ang) * 0.25, tipY: Math.sin(ang) * 0.25
    };
    out = sp.step(0.016, { videoEl: {}, nowMs: 2500 + k * 60 });
    if (out.spinDir !== 0) spinTriggered = out.spinDir;
  }
  assert.strictEqual(spinTriggered, 1, `circular finger motion should emit spinDir=+1, got ${spinTriggered}`);

  // 4) パーをカメラに向けて0.5秒静止 → palmStop（時間スロー）成立！
  sample = { x: 0, y: 0, palmSpan: 0.20, openness: 0.9, pinch: 0, confidence: 0.95 };
  for (let m = 0; m < 10; m++) out = sp.step(0.016, { videoEl: {}, nowMs: 4000 + m * 60 });
  assert.strictEqual(out.palmStop, true, 'holding open palm steady should activate palmStop');
});

// 8) 自己レビュー回帰＆ノイズ付き手ジェスチャー精度ベンチマーク（フレーム入場誤爆・AEフリッカー・2本指離脱・往復振り誤爆・ジッター20試行）
test('Self-review edge cases & noisy hand gesture accuracy benchmark', () => {
  const SpatialMod = require('./core/spatial_input.js');
  const HandMod = require('./core/hand_hybrid.js');

  // 決定論的疑似乱数（再現性100%）
  let seed = 1337;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const jitter = (amp) => (rand() * 2 - 1) * amp;

  // A) フレーム初入場＆ロスト再入場で誤スワイプ・誤押し出しゼロ
  let sample = { x: 0.85, y: 0.4, palmSpan: 0.32, openness: 0.8, pinch: 0, confidence: 0.95 };
  const spEntry = SpatialMod.createSpatialInput({ modality: 'hand', handOpts: { handAdapter: { detect: () => sample }, throttleFps: 18 } });
  const firstOut = spEntry.step(0.016, { videoEl: {}, nowMs: 100 });
  assert.strictEqual(firstOut.swipeX, 0, 'first hand entry must NOT false-trigger swipe');
  assert.strictEqual(firstOut.pushPulse, false, 'first hand entry must NOT false-trigger push');

  // 一度ロスト → 逆サイドから再入場しても誤爆ゼロ
  sample = { x: 0.85, y: 0.4, palmSpan: 0.32, openness: 0.8, pinch: 0, confidence: 0.05 };
  spEntry.step(0.016, { videoEl: {}, nowMs: 200 });
  sample = { x: -0.85, y: -0.3, palmSpan: 0.38, openness: 0.8, pinch: 0, confidence: 0.95 };
  const reOut = spEntry.step(0.016, { videoEl: {}, nowMs: 300 });
  assert.strictEqual(reOut.swipeX, 0, 're-entry after lost hand must NOT false-trigger swipe');
  assert.strictEqual(reOut.pushPulse, false, 're-entry after lost hand must NOT false-trigger push');

  // B) 0モデル空中ハンド：カメラ自動露出(AE)による全画面+45明暗フリッカーを棄却
  const hh0 = HandMod.createHybridHand({});
  const lumA = new Uint8Array(128 * 80).fill(70);
  const lumB = new Uint8Array(128 * 80).fill(120);
  hh0.step({ w: 128, h: 80, lum: lumA }, null, 1000);
  const aeOut = hh0.step({ w: 128, h: 80, lum: lumB }, null, 1032);
  assert.strictEqual(aeOut.active, false, 'global auto-exposure shift must be rejected');
  assert.strictEqual(aeOut.actionPulse, false, 'global auto-exposure shift must NOT trigger burst');

  // C) 2本指ピンチ解除時にタップ/フリック誤爆ゼロ
  const spTouch = SpatialMod.createSpatialInput({ modality: 'touch' });
  spTouch.onPointerDown(10, 150, 300, 400, 800, 100);
  spTouch.onPointerDown(11, 250, 300, 400, 800, 110);
  spTouch.onPointerMove(11, 340, 300, 400, 800);
  spTouch.onPointerUp(11, 340, 300, 180);
  spTouch.onPointerUp(10, 152, 301, 200);
  const afterPinch = spTouch.step(0.016, { nowMs: 210 });
  assert.strictEqual(afterPinch.actionPulse, false, 'releasing 2-finger pinch must NOT false-trigger tap');
  assert.strictEqual(afterPinch.swipeX, 0, 'releasing 2-finger pinch must NOT false-trigger flick');

  // D) ノイズ付きジェスチャー精度ベンチ（各20試行・ランドマーク誤差 ±0.018）
  const N = 20;
  let burstHit = 0, pushHit = 0, spinHit = 0, palmStopHit = 0, waveFalseSpin = 0;

  for (let tr = 0; tr < N; tr++) {
    let cur = null;
    const h = HandMod.createHybridHand({ handAdapter: { detect: () => cur }, throttleFps: 18 });
    let t = 100;

    // ベース入場
    cur = { x: jitter(0.015), y: jitter(0.015), palmSpan: 0.20 + jitter(0.005), openness: 0.55, pinch: 0, confidence: 0.95 };
    h.step(null, {}, t); t += 60;

    // 1) グー溜め→パー解放
    let gotBurst = false;
    for (let i = 0; i < 8; i++) {
      cur = { x: jitter(0.018), y: jitter(0.018), palmSpan: 0.20 + jitter(0.006), openness: 0.14 + Math.abs(jitter(0.08)), pinch: 0, confidence: 0.95 };
      h.step(null, {}, t); t += 60;
    }
    cur = { x: jitter(0.018), y: jitter(0.018), palmSpan: 0.20 + jitter(0.006), openness: 0.88 + jitter(0.06), pinch: 0, confidence: 0.95 };
    if (h.step(null, {}, t).burstPulse) gotBurst = true;
    t += 1100;
    if (gotBurst) burstHit++;

    // 2) カメラ押し出し (palmSpan 0.20 -> 0.30)
    cur = { x: jitter(0.015), y: jitter(0.015), palmSpan: 0.20 + jitter(0.005), openness: 0.8, pinch: 0, confidence: 0.95 };
    h.step(null, {}, t); t += 60;
    cur = { x: jitter(0.015), y: jitter(0.015), palmSpan: 0.30 + jitter(0.008), openness: 0.8, pinch: 0, confidence: 0.95 };
    if (h.step(null, {}, t).pushPulse) pushHit++;
    t += 1100;

    // 3) 指くるくる（時計回り＆反時計回り交互）
    const sign = tr % 2 === 0 ? 1 : -1;
    let gotSpin = false;
    for (let k = 0; k < 14; k++) {
      const a = sign * k * 0.52;
      cur = {
        x: jitter(0.015), y: jitter(0.015), palmSpan: 0.20, openness: 0.55, pinch: 0, confidence: 0.95,
        tipX: Math.cos(a) * 0.22 + jitter(0.018), tipY: Math.sin(a) * 0.22 + jitter(0.018)
      };
      if (h.step(null, {}, t).spinDir === sign) gotSpin = true;
      t += 60;
    }
    if (gotSpin) spinHit++;
    t += 600;

    // 4) ネガティブコントロール：左右に往復振り（円運動ではないので spinDir==0 であるべき）
    let fpSpin = false;
    for (let k = 0; k < 14; k++) {
      const waveX = Math.sin(k * 0.8) * 0.3;
      cur = {
        x: 0, y: 0, palmSpan: 0.20, openness: 0.6, pinch: 0, confidence: 0.95,
        tipX: waveX + jitter(0.012), tipY: jitter(0.012)
      };
      if (h.step(null, {}, t).spinDir !== 0) fpSpin = true;
      t += 60;
    }
    if (fpSpin) waveFalseSpin++;
    t += 600;

    // 5) パー静止（パームストップ）
    let gotStop = false;
    for (let k = 0; k < 10; k++) {
      cur = { x: jitter(0.018), y: jitter(0.018), palmSpan: 0.20, openness: 0.88 + jitter(0.05), pinch: 0, confidence: 0.95 };
      if (h.step(null, {}, t).palmStop) gotStop = true;
      t += 60;
    }
    if (gotStop) palmStopHit++;
  }

  console.log(`  [ACCURACY BENCH N=${N}] burst=${burstHit}/${N} push=${pushHit}/${N} spin=${spinHit}/${N} palmStop=${palmStopHit}/${N} waveFalseSpin=${waveFalseSpin}/${N}`);
  assert(burstHit >= 19, `burst accuracy too low: ${burstHit}/${N}`);
  assert(pushHit >= 19, `push accuracy too low: ${pushHit}/${N}`);
  assert(spinHit >= 18, `spin accuracy too low: ${spinHit}/${N}`);
  assert(palmStopHit >= 19, `palmStop accuracy too low: ${palmStopHit}/${N}`);
  assert.strictEqual(waveFalseSpin, 0, `waving false-positive spin must be 0, got ${waveFalseSpin}/${N}`);
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
