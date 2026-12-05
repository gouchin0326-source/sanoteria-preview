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

// 1) フル版UI・8種盤面美術シェーダー・Play1行開示・camSessionId競合防止検証
test('Full Edition Title/Modes, 16-pattern board art shader, Play 1-line disclosure & camSessionId guard', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
  assert(html.includes("connect-src 'none'"));
  assert(!/https?:\/\//i.test(html));
  assert(html.includes('保存・送信されません'), 'Play 1-line camera privacy disclosure must be present');
  assert(html.includes('つづきから') && html.includes('ストーリー') && html.includes('たいせん') && html.includes('とらいある') && html.includes('せってい'), 'Full Edition 5 menu items must be present');
  assert(html.includes('core/save_story.js'), 'save_story.js must be loaded');
  assert(html.includes('min-height: 48px'), 'All menu and settings buttons must be >= 48dp');
  assert(app.includes('camSessionId'), 'camera session race guard must be present');
  assert(Shaders.FRAG_SCENE.includes('evalBoardArt('), '16-pattern procedural board etching must be present');
  assert(Shaders.FRAG_SCENE.includes('uCoreMeta'), 'Lunar Core petal shield ring must be present');
  assert(Shaders.FRAG_SCENE.includes('uModeMeta'), 'WebGL2 glass floor mode reflection uniform must be present');
  assert(Shaders.FRAG_BLOOM.includes('smoothstep(1.22, 2.25, l)'), 'bloom threshold must prevent white blowout');
});

// 2) 24種類の月世界盤面テーブル＆6大ギミックモード＆16種プロシージャル美術検証
test('24 distinct Moon Table Worlds across 6 genuine mechanic modes & 16 procedural board patterns', () => {
  assert.strictEqual(Worlds.COUNT, 24);
  const names = new Set();
  const patterns = new Set();
  const modes = new Set();
  for (let i = 0; i < Worlds.COUNT; i++) {
    const w = Worlds.getWorld(i);
    names.add(w.name);
    patterns.add(w.pattern);
    modes.add(w.mode);
    assert(w.bumpers.length >= 4 && w.bumpers.length <= 8, `world ${i} bumpers out of range`);
  }
  assert.strictEqual(names.size, 24);
  assert.strictEqual(patterns.size, 16, 'must include all 16 procedural board patterns');
  assert.strictEqual(modes.size, 6, 'must include all 6 mechanic modes');
});

// 3) コミカル月うさぎの3種アビリティ（giant -> magnet -> starlight）＆巨大もちバウンド検証
test('Comical Moon Rabbit cycles 3 abilities (giant/magnet/starlight) on Moon-Mochi pickup', () => {
  const pb = PhysicsMod.createPinball();
  const expected = ['giant', 'magnet', 'starlight'];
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
  assert.strictEqual(pb.state.bumpers.length, Worlds.getWorld(1).bumpers.length + 1);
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

// 6) 3大新ギミックモード実動テスト（vs_duel AI対戦／orbit_well 公転衛星／tower_break 12クリスタル崩し）
test('Mechanic modes: vs_duel AI paddle & 5-goal victory, orbit_well revolving satellites, tower_break 12-brick collapse', () => {
  const pb = PhysicsMod.createPinball();

  // A) vs_duel (World 1)
  pb.setWorld(1);
  assert.strictEqual(pb.getRenderState().mode, 'vs_duel');
  const b1 = pb.state.balls[0];
  b1.inLane = false; b1.x = 3.0; b1.z = -15.0; b1.vx = 0; b1.vz = -10.0;
  const startPaddleX = pb.state.vs.paddleX;
  for (let i = 0; i < 15; i++) pb.step(0.016, {});
  assert(Math.abs(pb.state.vs.paddleX - startPaddleX) > 0.2, 'VS AI paddle must actively track ball');
  pb.state.vs.playerGoals = 4;
  b1.x = -0.9; b1.z = -28.2; b1.vx = 0; b1.vz = -25.0;
  const vsEvs = pb.step(0.016, {});
  assert(vsEvs.some((e) => e.type === 'vs_victory'), '5th goal in vs_duel must trigger vs_victory');

  // B) orbit_well (World 4)
  pb.setWorld(4);
  assert.strictEqual(pb.getRenderState().mode, 'orbit_well');
  const sat0x = pb.state.bumpers[2].x;
  for (let i = 0; i < 20; i++) pb.step(0.016, {});
  assert(Math.abs(pb.state.bumpers[2].x - sat0x) > 0.2, 'orbit_well satellite bumpers must revolve in real time');

  // C) tower_break (World 3)
  pb.resetGame();
  pb.setWorld(3);
  assert.strictEqual(pb.getRenderState().mode, 'tower_break');
  assert.strictEqual(pb.state.bricks.length, 12, 'tower_break must spawn 12 crystal bricks');
  for (let k = 0; k < 11; k++) pb.state.bricks[k].alive = false;
  const lastBk = pb.state.bricks[11];
  const b3 = pb.state.balls[0];
  b3.inLane = false; b3.x = lastBk.x; b3.z = lastBk.z + 1.0; b3.vx = 0; b3.vz = -24.0;
  let sawCollapse = false;
  for (let i = 0; i < 8; i++) {
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'tower_collapse')) sawCollapse = true;
  }
  assert(sawCollapse, 'clearing all 12 bricks must trigger tower_collapse');

  // D) wind_storm (World 8)
  pb.resetGame();
  pb.setWorld(8);
  assert.strictEqual(pb.getRenderState().mode, 'wind_storm');
  pb.state.time = 1.5;
  const bw = pb.state.balls[0];
  bw.inLane = false; bw.x = -0.9; bw.z = -10.0; bw.vx = 0; bw.vz = 0;
  pb.step(0.03, {});
  assert(Math.abs(bw.vx) > 0.05, 'wind_storm must deflect ball horizontally');

  // E) laser_gate (World 12)
  pb.resetGame();
  pb.setWorld(12);
  assert.strictEqual(pb.getRenderState().mode, 'laser_gate');
  const startAng = pb.state.gate.ang;
  const bg = pb.state.balls[0];
  bg.inLane = false; bg.x = -0.9; bg.z = -12.0; bg.vx = 0; bg.vz = -10.0;
  const gEvs = pb.step(0.03, {});
  assert(pb.state.gate.ang > startAng, 'laser_gate must rotate in real time');
  assert(gEvs.some((e) => e.type === 'gate_boost'), 'passing through laser_gate center must trigger gate_boost');
});

// 7) Issue #82 回帰テスト：放置（無操作）で必ず玉が減って1試合が終わる
test('Issue #82: hands-off play drains all 3 balls and ends match cleanly (gameOver)', () => {
  const pb = PhysicsMod.createPinball();
  for (let ballNum = 0; ballNum < 8 && !pb.state.gameOver; ballNum++) {
    // 発射して以降は一切触らずに放置
    pb.step(0.016, { launchPulse: true });
    let leftLane = false;
    for (let f = 0; f < 2400 && !pb.state.gameOver; f++) {
      pb.step(0.03, {});
      const inLaneNow = pb.state.balls.some((b) => b.inLane);
      if (!inLaneNow) leftLane = true;
      else if (leftLane) break;
    }
  }
  assert.strictEqual(pb.state.ballsLeft, 0, `expected 0 ballsLeft after AFK, got ${pb.state.ballsLeft}`);
  assert.strictEqual(pb.state.gameOver, true, 'match MUST reach gameOver when left untouched');
});

// 8) Issue #82 回帰テスト：48dpタッチ領域＆360x640dpでフリッパー下端が切れない
test('Issue #82: FACE/SOUND buttons >= 48dp & 360x640 portrait fits table bottom inside safe area', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(html.includes('min-width: 48px') && html.includes('min-height: 48px'), '.pill must be >= 48x48dp');
  const RendererMod = require('./gl/pinball_renderer.js');
  for (const fz of [-20, -5, 2, 12]) {
    const cam = RendererMod.calcCamera(360, 640, { time: 0, camShake: 0, gravTilt: 0 }, fz);
    // テーブル下端 (0, 0, 20.2) をスクリーンYへ投影
    const dx = 0 - cam.cx, dy = 0 - cam.cy, dz = 20.2 - cam.cz;
    const zc = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
    const yc = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    const screenY = 640 * 0.5 - (yc / zc) * cam.fov * 640;
    assert(screenY <= 640 * 0.92, `360x640 bottom cut off at focusZ=${fz}: screenY=${screenY.toFixed(1)}`);
  }
});

// 9) One-Euro適応フィルタ＆「ちょっと下を向く(nodFlip)」フリッパー発動テスト
test('Face DSP: One-Euro filter & discreet downward look (nodFlip) triggers flipper cleanly', () => {
  const fp = FaceMod.createFacePinball();
  const w = 128, h = 80;
  const makeFace = (cyFrac) => {
    const lum = new Uint8Array(w * h).fill(30);
    const cy = Math.floor(h * cyFrac);
    for (let y = Math.max(12, cy - 12); y < Math.min(h - 10, cy + 12); y++) {
      for (let x = Math.floor(w * 0.32); x < Math.floor(w * 0.68); x++) lum[y * w + x] = 190;
    }
    return lum;
  };
  fp.step({ w, h, lum: makeFace(0.42) }, null, 0.016, 100);
  let sawNod = false;
  for (let i = 0; i < 12; i++) {
    const o = fp.step({ w, h, lum: makeFace(0.56) }, null, 0.016, 150 + i * 16);
    if (o.nodFlip) sawNod = true;
  }
  assert.strictEqual(sawNod, true, 'discreet downward look must trigger nodFlip');
});

// 10) 2階建て透明スカイランプ＆2.5秒スタック自動救出テスト
test('2nd-floor Sky Ramp flight & 2.5s anti-stuck auto-rescue guarantee zero freeze', () => {
  const pb = PhysicsMod.createPinball();
  const b = pb.state.balls[0];
  b.inLane = false; b.x = -9.4; b.z = -17.5; b.vx = 0; b.vz = -26.0;
  let maxElev = 0, sawRamp = false;
  for (let i = 0; i < 80; i++) {
    const evs = pb.step(0.016, {});
    const rs = pb.getRenderState();
    if (rs.balls[0] && rs.balls[0].elev > maxElev) maxElev = rs.balls[0].elev;
    if (evs.some((e) => e.type === 'sky_ramp')) sawRamp = true;
  }
  assert(maxElev > 2.5 && sawRamp, `Sky Ramp must elevate ball (>2.5) and emit sky_ramp, got maxElev=${maxElev}`);

  // スタック自動救出：2.5秒動けない玉を自動突風で救出
  pb.resetGame();
  const bs = pb.state.balls[0];
  bs.inLane = false; bs.x = -0.9; bs.z = -5.0; bs.vx = 0; bs.vz = 0; bs.lastX = -0.9; bs.lastZ = -5.0;
  let sawRescue = false;
  for (let i = 0; i < 190; i++) {
    bs.x = -0.9; bs.z = -5.0; bs.vx = 0; bs.vz = 0;
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'rescue_gust')) { sawRescue = true; break; }
  }
  assert.strictEqual(sawRescue, true, 'ball stuck >= 2.5s must trigger automatic rescue_gust');
});

// 11) CODEX tsukimori.cast.v1 5体キャスト（ピン・ルノ・トバリ・コマリ・ヤクモ）実動テスト
test('CODEX tsukimori.cast.v1: 4-state cycle, Luno Crescent Ring & Yakumo open weakpoint', () => {
  const pb = PhysicsMod.createPinball();
  assert.strictEqual(pb.state.cast.schema, 'tsukimori.cast.v1');
  const seenPhases = new Set();
  for (let i = 0; i < 260; i++) {
    pb.step(0.03, {});
    seenPhases.add(pb.state.cast.luno.phase);
  }
  assert(seenPhases.has('idle') && seenPhases.has('tell') && seenPhases.has('action') && seenPhases.has('recover'), 'must cycle all 4 tsukimori.cast.v1 states');

  // ルノ三日月リング通過 → luno_ring 発火
  pb.resetGame();
  pb.state.time = 4.0; // luno action 窓
  pb.step(0.016, {});
  const b1 = pb.state.balls[0];
  b1.inLane = false; b1.x = pb.state.cast.luno.x; b1.z = pb.state.cast.luno.z; b1.vx = 0; b1.vz = -5;
  const evL = pb.step(0.016, {});
  assert(evL.some((e) => e.type === 'luno_ring'), 'passing through active Luno ring must emit luno_ring');

  // ヤクモ弱点開放命中 → yakumo_weak 発火
  pb.resetGame();
  pb.setWorld(2); // 皆既月食デュエル (Boss)
  pb.state.time = 4.2; // yakumo action 窓
  const b2 = pb.state.balls[0];
  b2.inLane = false; b2.x = pb.state.vs.paddleX; b2.z = pb.state.vs.paddleZ; b2.vx = 0; b2.vz = -8;
  const evY = pb.step(0.016, {});
  assert(evY.some((e) => e.type === 'yakumo_weak'), 'hitting open Yakumo weakpoint must emit yakumo_weak');
});

// 12) フル版オートセーブ＆OP〜幕間〜グランドエンディング演出テスト
test('Full Edition: on-device auto-save round-trip & Opening/Chapter/Ending cutscene player', () => {
  const StoryMod = require('./core/save_story.js');
  const map = new Map();
  const mockStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
  const store = StoryMod.createSaveStore(mockStorage);
  assert.strictEqual(store.hasContinue(), false, 'fresh save must not show Continue');

  store.save({ storyStage: 8, clearedCount: 8, highScore: 24500, vsWins: 3, trialBest: 18900, settings: { sound: false, nodFlip: true, haptics: false, sensitivity: 1.35 } });
  const loaded = store.load();
  assert.strictEqual(store.hasContinue(loaded), true, 'saved progress must enable Continue');
  assert.strictEqual(loaded.storyStage, 8);
  assert.strictEqual(loaded.vsWins, 3);
  assert.strictEqual(loaded.trialBest, 18900);
  assert.strictEqual(loaded.settings.sound, false);
  assert.strictEqual(loaded.settings.sensitivity, 1.35);

  store.clear();
  assert.strictEqual(store.hasContinue(), false, 'cleared save must hide Continue');

  // カットシーン遷移（OP5ビート -> プレイ直後(stage 1)は割り込まない -> Ch1(4) -> Ch2(10) -> Final(18) -> エンディング）
  assert.strictEqual(StoryMod.getSceneForStage(0), 'prologue');
  assert.strictEqual(StoryMod.getSceneForStage(1), null, 'stage 1 must NOT interrupt player with an immediate cutscene');
  assert.strictEqual(StoryMod.getSceneForStage(4), 'ch0_vs');
  assert.strictEqual(StoryMod.getSceneForStage(10), 'ch1');
  assert.strictEqual(StoryMod.getSceneForStage(18), 'ch2');
  assert(Object.keys(StoryMod.SPEAKERS).length >= 6, 'all 6 characters must be cast as speakers');
  const cs = StoryMod.createCutscenePlayer();
  let finished = false;
  cs.start('prologue', () => { finished = true; });
  assert.strictEqual(cs.isPlaying(), true);
  assert.strictEqual(cs.getState().total, 5);
  for (let i = 0; i < 5; i++) cs.advance();
  assert.strictEqual(finished, true, 'advancing past all 5 prologue beats must invoke onDone callback');
  assert.strictEqual(cs.isPlaying(), false);

  let endDone = false;
  cs.start('ending', () => { endDone = true; });
  assert.strictEqual(cs.getState().total, 4);
  cs.skip();
  assert.strictEqual(endDone, true, 'skip() must complete ending cleanly');
});

// 13) 品質ポリッシュ：ジャスト返し(perfect_flip)・喋り声・1タップ全文表示・月図鑑＆実績テスト
test('Quality Polish: critical flipper shot, voice blips, 1-tap instant reveal & Zukan achievements', () => {
  const StoryMod = require('./core/save_story.js');
  const voices = [];
  const cs = StoryMod.createCutscenePlayer((sp) => voices.push(sp));
  cs.start('prologue', () => {});
  for (let i = 0; i < 6; i++) cs.step(0.05);
  assert(voices.length > 0, 'typewriter must emit character voice blips');
  assert.strictEqual(cs.tapAdvance(), 'revealed', 'first tap mid-typing must reveal full line');
  assert.strictEqual(cs.tapAdvance(), 'advanced', 'second tap must advance to next beat');
  assert.strictEqual(cs.getState().idx, 1);

  assert.strictEqual(StoryMod.ZUKAN_CAST.length, 6, 'Zukan must contain all 6 characters');
  const badges = StoryMod.getBadges({ clearedCount: 12, vsWins: 2, perfectFlips: 6, trialBest: 7200, endingSeen: true });
  assert.strictEqual(badges.filter((b) => b.ok).length, 6, 'all 6 achievement badges must unlock');

  // フリッパー先端のジャスト返し（perfect_flip）検証
  const pb = PhysicsMod.createPinball();
  pb.resetGame();
  const b = pb.state.balls[0];
  b.inLane = false;
  // 左フリッパー先端付近に玉を置き、上昇スイングで命中させる
  const fl = pb.state.flippers.left;
  b.x = fl.px + Math.cos(fl.rest) * (fl.len * 0.85);
  b.z = fl.pz + Math.sin(fl.rest) * (fl.len * 0.85) - 0.9;
  b.vx = 0; b.vz = 14.0;
  let sawCrit = false, sawZoom = false;
  for (let i = 0; i < 8; i++) {
    const evs = pb.step(0.016, { left: true });
    if (evs.some((e) => e.type === 'perfect_flip')) sawCrit = true;
    if (pb.getRenderState().zoomPulse > 0.1) sawZoom = true;
  }
  assert.strictEqual(sawCrit, true, 'flipper tip hit must trigger perfect_flip critical shot');
  assert.strictEqual(sawZoom, true, 'critical hit must trigger dynamic camera zoomPulse');
});

// 14) 必殺技（盤面ゲージ満タン→自動ダンス→複数弾発射→5秒自動反射ガード）＆ドッジボール式キャッチ→ズサーッ→お返しシュート検証
test('Ultimate Dance, 5s auto-reflect Moon Guard & Dodgeball catch-skid-throw', () => {
  const pb = PhysicsMod.createPinball();
  pb.resetGame();

  // A) ドッジボール式キャッチ→ズサーッ後退→お返しシュート！
  const b = pb.state.balls[0];
  b.inLane = false;
  b.x = pb.state.rabbit.x;
  b.z = pb.state.rabbit.z;
  b.vx = 0; b.vz = 16.0;
  const startZ = pb.state.rabbit.z;
  let sawCatch = false, sawThrow = false, maxZ = startZ;
  for (let i = 0; i < 40; i++) {
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'rabbit_catch')) sawCatch = true;
    if (evs.some((e) => e.type === 'rabbit_throw')) sawThrow = true;
    if (pb.state.rabbit.z > maxZ) maxZ = pb.state.rabbit.z;
  }
  assert.strictEqual(sawCatch, true, 'downward ball hitting Koro must trigger dodgeball catch');
  assert(maxZ > startZ + 0.5, 'Koro must skid backward from ball momentum during catch');
  assert.strictEqual(sawThrow, true, 'Koro must counter-throw ball upward after skid');

  // B) 必殺ゲージ満タン → 自動ダンス → 複数弾発射 → 5秒間自動反射ムーンガード！
  pb.resetGame();
  pb.state.ultGauge = 0.96;
  pb.state.mochi.active = true;
  pb.state.mochi.x = pb.state.rabbit.x;
  pb.state.mochi.z = pb.state.rabbit.z;
  let sawStart = false, sawFire = false;
  for (let i = 0; i < 95; i++) {
    const evs = pb.step(0.016, {});
    if (evs.some((e) => e.type === 'ult_start')) sawStart = true;
    if (evs.some((e) => e.type === 'ult_fire')) sawFire = true;
  }
  assert.strictEqual(sawStart, true, 'full diegetic ultGauge must auto-start Ultimate Dance');
  assert.strictEqual(sawFire, true, 'finishing Ultimate Dance must fire multi-ball volley');
  assert(pb.state.balls.length >= 2, 'Ultimate volley must launch multiple balls toward enemy side');
  assert(pb.state.ultGuardTimer > 4.0, '5s Moon Guard must activate after Ultimate Dance');

  // ガード中に下へ落ちてきた玉を自動反射！
  const gb = pb.state.balls[0];
  gb.inLane = false; gb.vortexHold = 0; gb.rampT = 0;
  gb.x = -0.9; gb.z = 16.1; gb.vx = 0; gb.vz = 20.0;
  const gEvs = pb.step(0.016, {});
  assert(gEvs.some((e) => e.type === 'ult_guard_reflect'), 'Moon Guard must auto-reflect falling ball upward');
  assert(gb.vz < -20, 'reflected ball must launch strongly toward enemy side');
});

// 15) 商業品質 Lv.2.5 ポートレート（全6体×全表情＋2倍解像度パーツ自動キャッシュ）検証
test('Lv.2.5 Commercial Portraits: all 6 characters, mood expressions & 2x offscreen part auto-caching', () => {
  const Portraits = require('./gl/char_portraits.js');
  const noop = () => {};
  const grad = { addColorStop: noop };
  const makeMockCtx = () => ({
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop, clip: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, bezierCurveTo: noop,
    quadraticCurveTo: noop, arc: noop, arcTo: noop, ellipse: noop, rect: noop,
    fill: noop, stroke: noop, fillRect: noop, strokeRect: noop, setLineDash: noop, drawImage: noop,
    createLinearGradient: () => grad, createRadialGradient: () => grad
  });
  // Mock offscreen canvas cache creation
  const prevDoc = global.document;
  global.document = {
    createElement: () => ({ width: 0, height: 0, getContext: makeMockCtx })
  };
  try {
    const ctx = makeMockCtx();
    const chars = ['koro', 'pin', 'luno', 'tobari', 'komari', 'yakumo'];
    const moods = ['happy', 'excited', 'determined', 'surprised', 'smug', 'serious', 'tease', 'menace', 'calm'];
    for (const c of chars) {
      for (const m of moods) {
        Portraits.drawPortrait(ctx, c, 200, 200, 1.0, 1.2, true, true, m, 'cheer');
      }
    }
    const stats = Portraits.getCacheStats();
    assert.strictEqual(stats.scale, 2, 'part cache must use 2x oversampling');
    assert(stats.cachedParts >= 10, `expected >=10 cached high-res character parts, got ${stats.cachedParts}`);
  } finally {
    global.document = prevDoc;
  }
});

// 16) 帯B PC制作時ベイク3Dコロ（12コマ透過WebPアトラス・3種スタイル切替・予算表）検証
test('Band B PC-baked 3D Koro atlas: 3-way style switch, asset presence & budget.json compliance', () => {
  const Portraits = require('./gl/char_portraits.js');
  const atlasPath = path.join(__dirname, 'assets/koro_3d_atlas.webp');
  assert(fs.existsSync(atlasPath), 'assets/koro_3d_atlas.webp must exist');
  const atlasBytes = fs.statSync(atlasPath).size;
  assert(atlasBytes > 10000 && atlasBytes < 240000, `koro_3d_atlas.webp size out of range: ${atlasBytes}`);

  assert.strictEqual(Portraits.getKoroStyle(), '3d', 'default koroStyle must be Band B 3d');
  Portraits.setKoroStyle('a'); assert.strictEqual(Portraits.getKoroStyle(), 'a');
  Portraits.setKoroStyle('b'); assert.strictEqual(Portraits.getKoroStyle(), 'b');
  Portraits.setKoroStyle('3d'); assert.strictEqual(Portraits.getKoroStyle(), '3d');

  const budget = JSON.parse(fs.readFileSync(path.join(__dirname, 'budget.json'), 'utf8'));
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog.json'), 'utf8'));
  assert.strictEqual(budget.band, 'B', 'budget.json must declare Band B');
  assert.strictEqual(budget.limits.maxWebGLContexts, 1, 'Band B must enforce single WebGL2 context');
  assert(catalog.totalBytes <= budget.limits.maxTotalBytes, `totalBytes ${catalog.totalBytes} exceeds Band B budget ${budget.limits.maxTotalBytes}`);
});

// 17) WebGL2 コンテキスト喪失・復元＆ヒステリシスDRS 回帰検証（Issue #92 指摘対応）
test('WebGL2 Renderer resilience: single context, webglcontextlost/restored handlers & hysteresis DRS', () => {
  const rendererSrc = fs.readFileSync(path.join(__dirname, 'gl/pinball_renderer.js'), 'utf8');
  assert(rendererSrc.includes("webglcontextlost"), 'pinball_renderer.js must handle webglcontextlost');
  assert(rendererSrc.includes("webglcontextrestored"), 'pinball_renderer.js must handle webglcontextrestored');
  assert(rendererSrc.includes("drsCooldown"), 'pinball_renderer.js must apply DRS step-up cooldown');
  const appSrc = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  assert(!appSrc.includes("getContext('webgl2')"), 'app.js must not open extra WebGL2 contexts beyond pinball_renderer');
});

// 18) 固定カメラ（縦スマホ＆PC両方で下フリッパー・中央バンパー常時表示）＋3段センターバンパー＋M-O-Nロールオーバー検証
test('Fixed full-table camera & deep pinball loop: flippers/center bumper visible on portrait & desktop, 3-shield center save, M-O-N rollovers', () => {
  const { calcCamera } = require('./gl/pinball_renderer.js');
  const projY = (w, h, z) => {
    const cam = calcCamera(w, h, { time: 0 }, -15);
    const dx = -0.9 - cam.cx, dy = 0 - cam.cy, dz = z - cam.cz;
    const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
    const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    return 0.5 - (cam.fov / cz) * cy;
  };
  for (const [w, h] of [[360, 640], [390, 844], [1280, 720]]) {
    const yTop = projY(w, h, -32.0);
    const yFlip = projY(w, h, 15.2);
    const yPost = projY(w, h, 16.5);
    assert(yTop > 0.04 && yTop < 0.30, `${w}x${h} top arch out of frame: ${yTop}`);
    assert(yFlip > 0.65 && yFlip < 0.88, `${w}x${h} bottom flippers out of frame: ${yFlip}`);
    assert(yPost > 0.68 && yPost < 0.92, `${w}x${h} center bumper out of frame: ${yPost}`);
  }
  const pb = PhysicsMod.createPinball();
  pb.resetGame();
  assert.strictEqual(pb.state.savePost.active, true, 'Center Bumper must be active on ball start');
  assert.strictEqual(pb.state.savePost.shield, 3, 'Center Bumper must start with 3 shield rings');
  assert.strictEqual(pb.state.rollovers.length, 3, 'Top M-O-N rollover gates must exist');
  // Test M-O-N completion increases multiplier & recharges shield
  pb.state.savePost.shield = 1;
  const b = pb.state.balls[0];
  b.inLane = false; b.vx = 0; b.vz = -10;
  let cleared = false;
  for (const ro of pb.state.rollovers) {
    b.x = ro.x; b.z = ro.z;
    const evs = pb.step(0.016, { left: true });
    if (evs.some((e) => e.type === 'rollover_clear')) cleared = true;
  }
  assert.strictEqual(cleared, true, 'Lighting all 3 M-O-N rollovers must trigger rollover_clear');
  assert.strictEqual(pb.state.multiplier, 2, 'M-O-N clear must boost score multiplier');
  assert.strictEqual(pb.state.savePost.shield, 3, 'M-O-N clear must recharge Center Bumper shield to 3/3');
});

// 19) 月の扉ギミック完全ループ検証（星の鍵穴→バネ減衰の月の扉→流れ星レール→宝箱3段棚→ムーンクエスト＆3種筐体）
test('Moon Gate loop: Keyholes -> Spring-damped Moon Doors -> Workshop -> Treasure Shelf -> Moon Quest & 3 Cabinet Themes', () => {
  const Cab = require('./gl/cabinet_art.js');
  assert.strictEqual(Cab.THEMES.length, 3, 'all 3 ornate cabinet themes must be available');
  assert.strictEqual(Cab.THEMES[1].label, '星祭りの金時計', 'theme 1 must be renamed away from gambling gold');
  const pb = PhysicsMod.createPinball();
  pb.setSeed(101);
  pb.resetGame();
  const mg = pb.state.moonGate;
  assert.strictEqual(mg.enabled, true, 'Moon Gate flagship mode must be enabled by default');
  assert.strictEqual(mg.keyholes.length, 3, 'must have L1, R1, and T2 star keyholes');
  assert.strictEqual(mg.dropTargets.length, 3, 'must have 3-bank gold drop targets');
  assert.strictEqual(pb.cycleCabinetTheme(), 1);
  assert.strictEqual(pb.cycleCabinetTheme(), 2);
  assert.strictEqual(pb.cycleCabinetTheme(), 0);

  // 1) ★2星の鍵穴 → 月の扉バネ開放＋星のかけら獲得！
  const b = pb.state.balls[0];
  b.inLane = false; b.x = mg.keyholes[2].x; b.z = mg.keyholes[2].z; b.vx = 0; b.vz = -5;
  let sawKeyhole = false, sawDoor = false;
  for (let i = 0; i < 15; i++) {
    const evs = pb.step(0.03, { left: true });
    if (evs.some((e) => e.type === 'keyhole' && e.opens === 2)) sawKeyhole = true;
    if (evs.some((e) => e.type === 'door_open')) sawDoor = true;
  }
  assert.strictEqual(sawKeyhole, true, 'T2 star keyhole must fire 2-open keyhole event');
  assert.strictEqual(sawDoor, true, 'keyhole must open spring-damped Moon Doors');
  assert(mg.doors.angle > 0.5, `Moon Doors must open wide, got ${mg.doors.angle}`);
  assert(mg.shards >= 60, `T2 keyhole must award shards, got ${mg.shards}`);

  // 2) クエスト発動後のSTEPクリア＆1玉規律
  pb.startTreasureShelf([], 16.5);
  for (let i = 0; i < 240 && mg.treasureShelf.active; i++) pb.step(0.03, { left: true });
  assert.strictEqual(mg.quest.active, true, 'Treasure shelf completion must start Moon Quest');
  const beforeShards = mg.shards;
  pb.enterWorkshop(b, true, []);
  let sawStepClear = false;
  for (let i = 0; i < 40; i++) {
    const evs = pb.step(0.03, { left: true });
    if (evs.some((e) => e.type === 'quest_step_clear')) sawStepClear = true;
  }
  assert.strictEqual(sawStepClear, true, 'Quest workshop shot must trigger quest_step_clear');
  assert(mg.shards >= beforeShards + 160, 'Quest step clear must pay out shards');
  assert.strictEqual(pb.state.balls.length, 1, '1-ball discipline must be maintained');
});

// 20) 物理ギミック決定論テスト（扉の衝突反発・シーソー重み傾き・回転歯車の祭壇IN＆外れ・金の棚の縁揺れ）
test('Deterministic physics gimmicks: Door bounce, Seesaw weight tilt, Gear Altar IN vs Near-Miss, Gold Shelf Rim Wobble', () => {
  // A) 閉じた月の扉は本物の衝突で玉を反発させる
  const pb1 = PhysicsMod.createPinball();
  pb1.setSeed(42);
  pb1.resetGame();
  const b1 = pb1.state.balls[0];
  b1.inLane = false; b1.x = -3.8; b1.z = -14.8; b1.vx = 0; b1.vz = 14.0;
  let sawBounce = false;
  for (let i = 0; i < 12; i++) {
    const evs = pb1.step(0.016, { left: true });
    if (evs.some((e) => e.type === 'door_bounce')) sawBounce = true;
  }
  assert.strictEqual(sawBounce, true, 'Closed Moon Door must physically bounce the ball');
  assert.strictEqual(pb1.state.moonGate.workshop.phase, 'idle', 'Closed door must block workshop entry');

  // B) シーソーは玉の重み（右寄りに落ちた位置）で実際に右へ傾く
  const pb2 = PhysicsMod.createPinball();
  pb2.setSeed(77);
  pb2.resetGame();
  const b2 = pb2.state.balls[0];
  b2.inLane = false; b2.x = 0.8; b2.z = -13.4; b2.vx = 2.0; b2.vz = 4.0;
  pb2.enterWorkshop(b2, false, []);
  assert.strictEqual(pb2.state.moonGate.workshop.phase, 'seesaw');
  let maxTilt = 0;
  for (let i = 0; i < 35; i++) {
    pb2.step(0.016, { left: true });
    if (pb2.state.moonGate.workshop.seesawAngle > maxTilt) maxTilt = pb2.state.moonGate.workshop.seesawAngle;
  }
  assert(maxTilt > 0.04, `Seesaw must physically tilt under ball weight, got maxTilt=${maxTilt}`);

  // C) 回転する星の歯車：祭壇ポケット位置へ投入→物理で祭壇点灯(altar_lit)
  const pbIn = PhysicsMod.createPinball();
  pbIn.setSeed(7);
  pbIn.resetGame();
  const bIn = pbIn.state.balls[0];
  bIn.inLane = false;
  pbIn.enterWorkshop(bIn, true, []);
  const wsIn = pbIn.state.moonGate.workshop;
  wsIn.phase = 'gear'; wsIn.t = 0.5; wsIn.gearAngle = 0;
  wsIn.wx = -0.9 + 2.02; wsIn.wz = -6.8; wsIn.wvx = 0; wsIn.wvz = 1.0;
  let sawAltar = false;
  for (let i = 0; i < 80; i++) {
    const evs = pbIn.step(0.016, { left: true });
    if (evs.some((e) => e.type === 'altar_lit')) { sawAltar = true; break; }
  }
  assert.strictEqual(sawAltar, true, 'Ball guided into altar pocket must physically trigger altar_lit');

  // D) 回転する星の歯車：反対ポケットへ投入→物理で外れ(near_miss)＋次回扉延長
  const pbMiss = PhysicsMod.createPinball();
  pbMiss.setSeed(7);
  pbMiss.resetGame();
  const bMiss = pbMiss.state.balls[0];
  bMiss.inLane = false;
  pbMiss.enterWorkshop(bMiss, true, []);
  const wsMiss = pbMiss.state.moonGate.workshop;
  wsMiss.phase = 'gear'; wsMiss.t = 0.5; wsMiss.gearAngle = 0;
  const oppAng = (2 * Math.PI * 2) / 5;
  wsMiss.wx = -0.9 + Math.cos(oppAng) * 2.02;
  wsMiss.wz = -6.8 + Math.sin(oppAng) * 2.02;
  wsMiss.wvx = 0; wsMiss.wvz = 0;
  let sawMiss = false;
  for (let i = 0; i < 120; i++) {
    const evs = pbMiss.step(0.016, { left: true });
    if (evs.some((e) => e.type === 'near_miss')) { sawMiss = true; break; }
  }
  assert.strictEqual(sawMiss, true, 'Ball in non-altar pocket must trigger near_miss follow-up');
  assert(pbMiss.state.moonGate.nearMissBoost > 0, 'Near-miss must grant next door-open time boost');

  // E) 宝箱3段棚：金の棚の縁（x≈1.7）で減速しリム・ウォブル(shelf_rim_wobble)を再現
  const pbRim = PhysicsMod.createPinball();
  pbRim.setSeed(123);
  pbRim.resetGame();
  pbRim.startTreasureShelf([], 9.5);
  pbRim.state.moonGate.treasureShelf.bx = 1.25;
  pbRim.state.moonGate.treasureShelf.bvx = 1.65;
  let sawWobble = false;
  for (let i = 0; i < 90; i++) {
    const evs = pbRim.step(0.016, { left: true });
    if (evs.some((e) => e.type === 'shelf_rim_wobble')) sawWobble = true;
  }
  assert.strictEqual(sawWobble, true, 'Ball slowing near gold shelf rim must trigger shelf_rim_wobble');
});

// 21) 通しテスト：ギリギリ判定 → スロー＋一時ズーム → 結果の溜め → 宝箱開封 → 図鑑登録 → 固定カメラ復帰
test('End-to-end Chance Time flow: Rim Wobble -> SlowMo + Temporary Zoom -> Result Hold -> Chest Open -> Zukan Save -> Fixed Camera Restore', () => {
  const StoryMod = require('./core/save_story.js');
  const { calcCamera } = require('./gl/pinball_renderer.js');
  const pb = PhysicsMod.createPinball();
  pb.setSeed(2026);
  pb.resetGame();

  const baseCam = calcCamera(390, 844, pb.getRenderState(), 0);
  pb.startTreasureShelf([], 10.2);
  pb.state.moonGate.treasureShelf.bx = 1.2;
  pb.state.moonGate.treasureShelf.bvx = 1.8;

  let sawSlow = false, sawZoom = false, sawHold = false, chestEv = null;
  for (let i = 0; i < 320; i++) {
    const evs = pb.step(0.025, { left: true });
    const rs = pb.getRenderState();
    if (rs.slowMo > 0.2) sawSlow = true;
    if (rs.chanceZoom > 0.3) sawZoom = true;
    if (pb.state.moonGate.treasureShelf.phase === 'hold') sawHold = true;
    const found = evs.find((e) => e.type === 'chest_open');
    if (found) chestEv = found;
  }
  assert.strictEqual(sawSlow, true, 'Chance Time close-call must trigger slowMo');
  assert.strictEqual(sawZoom, true, 'Chance Time close-call must trigger temporary zoom');
  assert.strictEqual(sawHold, true, 'Settled shelf must pause for result hold before opening chest');
  assert(chestEv && chestEv.items && chestEv.items.length >= 1, 'Chest open must award rare items');

  // 図鑑＆セーブデータ登録
  const store = StoryMod.createSaveStore({
    _m: {},
    getItem(k) { return this._m[k] || null; },
    setItem(k, v) { this._m[k] = v; },
    removeItem(k) { delete this._m[k]; }
  });
  let sd = store.load();
  const newly = StoryMod.registerItems(sd, chestEv.items);
  store.save(sd);
  const reloaded = store.load();
  const stats = StoryMod.getCollectionStats(reloaded);
  assert(newly.length >= 1 && stats.owned >= 1, `Items must persist to Zukan collection, got owned=${stats.owned}`);

  // 終了後は必ず一時ズームが0に戻り、元の固定カメラへ完全復帰すること
  for (let i = 0; i < 80; i++) pb.step(0.03, { left: true });
  const afterRs = pb.getRenderState();
  assert.strictEqual(afterRs.chanceZoom, 0, `chanceZoom must return to 0 after Chance Time, got ${afterRs.chanceZoom}`);
  const afterCam = calcCamera(390, 844, afterRs, 0);
  assert(Math.abs(afterCam.cy - baseCam.cy) < 1e-4 && Math.abs(afterCam.fov - baseCam.fov) < 1e-4, 'Fixed camera must restore exactly after Chance Time');
});

// 22) 脱ギャンブル表現チェック（ユーザーに見える文字列に禁止語が0件）
test('No gambling terms in any user-visible strings across app files', () => {
  const filesToCheck = ['index.html', 'app.js', 'gl/cabinet_art.js', 'gl/fx_overlay.js', 'game/pinball_physics.js', 'core/save_story.js', 'core/audio_fx.js'];
  const forbidden = /(羽根モノ|大当たり|V入賞|メダル|激アツ|ルーレット|ラウンド|GRAND JACKPOT|16R|7R|3R|BIG BONUS|V-CHANCE|V IN|チャッカー|役物|大羽根|SPルート|🪙)/;
  for (const rel of filesToCheck) {
    const src = fs.readFileSync(path.join(__dirname, rel), 'utf8');
    // コメント行を除いたコード本体をチェック
    const noComments = src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const m = noComments.match(forbidden);
    assert(!m, `Forbidden gambling term "${m && m[0]}" found in ${rel}`);
  }
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
