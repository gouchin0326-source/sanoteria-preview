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

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
