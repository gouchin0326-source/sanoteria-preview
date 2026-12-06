#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const CoreMod = require('./game/pinball_core.js');
const Table1 = require('./game/tables/clockwork_workshop.js');
const SaveMod = require('./core/save_collection.js');
const { calcCamera } = require('./gl/pinball_renderer.js');
const TableArt = require('./gl/table_art_clockwork.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

// 1) 新・聖域7 3D-CRAFT基準（総上限撤廃・専用WebP盤面＆バックボックス・2D塗り絵禁止・単一WebGL2・CSP検証）
test('Sanctuary 7 3D-CRAFT standard (bespoke WebP museum art, slim 2D HUD, FACE-WING instant launch & connect-src none)', () => {
  const budget = JSON.parse(fs.readFileSync(path.join(__dirname, 'budget.json'), 'utf8'));
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'catalog.json'), 'utf8'));
  assert.strictEqual(budget.band, '3D-CRAFT');
  assert(catalog.files.some((f) => f.path === 'assets/playfield_art.webp'), 'playfield_art.webp must be tracked in catalog.json');
  assert(catalog.files.some((f) => f.path === 'assets/backbox_art.webp'), 'backbox_art.webp must be tracked in catalog.json');
  const artFile = catalog.files.find((f) => f.path === 'gl/table_art_clockwork.js');
  assert(artFile && artFile.bytes <= 26000, `2D overlay table_art_clockwork.js must stay HUD/wheel-only (<=26KB), got ${artFile && artFile.bytes}`);
  const artSrc = fs.readFileSync(path.join(__dirname, 'gl/table_art_clockwork.js'), 'utf8');
  assert(!artSrc.includes('drawGear('), '2D board painting (drawGear) must not exist in 3D-CRAFT mode');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert(html.includes("connect-src 'none'"), 'index.html must enforce connect-src none');
  assert(html.includes('min-height:48px'), 'touch controls must be >= 48dp');
  assert(!html.includes('id="titleOverlay"'), 'opening titleOverlay must be removed for instant launch');
  assert(html.includes('class="fw-btn"'), 'FACE-WING simple buttons must be present');
});

// 2) 固定フルテーブルカメラ（縦スマホ360x640/390x844 & PC1280x720で下フリッパー・中央バンパー常時表示）
test('Fixed full-table camera frames flippers & center bumper on portrait and desktop', () => {
  const projY = (w, h, z) => {
    const cam = calcCamera(w, h, { time: 0, chanceZoom: 0 }, 0);
    const dx = -0.9 - cam.cx, dy = 0 - cam.cy, dz = z - cam.cz;
    const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
    const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    return 0.5 - (cam.fov / cz) * cy;
  };
  for (const [w, h] of [[360, 640], [390, 844], [1280, 720]]) {
    const yTop = projY(w, h, -32.0);
    const yFlip = projY(w, h, 15.2);
    const yBot = projY(w, h, 20.2);
    assert(yTop > 0.02 && yFlip < 0.92 && yBot < 0.98, `${w}x${h} framing out of bounds: top=${yTop}, flip=${yFlip}, bot=${yBot}`);
  }
});

// 3) 放置ドレインで全3玉終了（gameOver保証）
test('Hands-off play drains all 3 balls cleanly to gameOver', () => {
  const pb = CoreMod.createPinball(Table1);
  pb.setSeed(11);
  pb.resetGame();
  pb.launchPlunger(0.9, []);
  for (let i = 0; i < 3500 && !pb.state.gameOver; i++) {
    pb.step(0.03, {});
    if (pb.state.balls.some((b) => b.inLane)) pb.launchPlunger(0.9, []);
  }
  assert.strictEqual(pb.state.gameOver, true, 'hands-off play must end cleanly');
});

// 4) 新規物理ギミック検証（物理スピナー回転・二層クロスランプ→流れ星レール直結・月光の磁石ロック＆解放）
test('New Table 1 physical gimmicks: Spinner ticks, Cross-Ramp to Star Rail, Moon Magnet Hold & Release', () => {
  const pb = CoreMod.createPinball(Table1);
  pb.setSeed(55);
  pb.resetGame();
  const tb = pb.state.table;

  // A) 物理スピナー（星車輪）
  const b = pb.state.balls[0];
  b.inLane = false; b.x = tb.spinner.x; b.z = tb.spinner.z; b.vx = 0; b.vz = -26.0;
  let spinTicks = 0;
  for (let i = 0; i < 30; i++) {
    const evs = pb.step(0.03, { left: true });
    spinTicks += evs.filter((e) => e.type === 'spinner_tick').length;
  }
  assert(spinTicks >= 2, `Spinner must emit multiple ticks from ball speed, got ${spinTicks}`);

  // B) 二層真鍮クロスランプ → 上空飛行 → 流れ星レール直結！
  pb.resetGame();
  const b2 = pb.state.balls[0];
  b2.inLane = false; b2.x = tb.crossRamp.entryX; b2.z = tb.crossRamp.entryZ; b2.vx = 0; b2.vz = -20.0;
  let sawRamp = false, sawStarRail = false;
  for (let i = 0; i < 50; i++) {
    const evs = pb.step(0.03, { left: true });
    if (evs.some((e) => e.type === 'cross_ramp')) sawRamp = true;
    if (evs.some((e) => e.type === 'star_rail_in')) sawStarRail = true;
  }
  assert.strictEqual(sawRamp, true, 'Fast upward shot at cross-ramp entry must launch onto elevated cross-ramp');
  assert.strictEqual(sawStarRail, true, 'Cross-ramp must feed directly into Star Rail');

  // C) 月光の磁石ロック → 0.62s吸着 → 月の扉開放＆狙い撃ち解放
  pb.resetGame();
  const b3 = pb.state.balls[0];
  b3.inLane = false; b3.x = pb.state.table.magnet.x; b3.z = pb.state.table.magnet.z; b3.vx = 0; b3.vz = -4;
  let sawHold = false, sawRel = false;
  for (let i = 0; i < 45; i++) {
    const evs = pb.step(0.03, { left: true });
    if (evs.some((e) => e.type === 'magnet_hold')) sawHold = true;
    if (evs.some((e) => e.type === 'magnet_release')) sawRel = true;
  }
  assert.strictEqual(sawHold, true, 'Armed Moon Magnet must hold entering ball');
  assert.strictEqual(sawRel, true, 'Moon Magnet must release ball after hold and open Moon Doors');
  assert(pb.state.table.doors.angle > 0.3, 'Magnet release must open Moon Doors');
});

// 5) 決定論物理テスト（閉扉反発・シーソー重み傾き・回転歯車祭壇IN＆外れ＋扉延長・金の棚縁揺れ）
test('Deterministic physics: Closed Door bounce, Seesaw weight tilt, Gear Altar IN vs Near-Miss, Gold Shelf Rim Wobble', () => {
  // 閉扉反発
  const pb1 = CoreMod.createPinball(Table1);
  pb1.setSeed(42); pb1.resetGame();
  const b1 = pb1.state.balls[0];
  b1.inLane = false; b1.x = -3.8; b1.z = -14.8; b1.vx = 0; b1.vz = 14.0;
  let bounced = false;
  for (let i = 0; i < 12; i++) if (pb1.step(0.016, { left: true }).some((e) => e.type === 'door_bounce')) bounced = true;
  assert.strictEqual(bounced, true, 'Closed Moon Door must physically bounce ball');

  // シーソー重み傾き
  const pb2 = CoreMod.createPinball(Table1);
  pb2.setSeed(77); pb2.resetGame();
  const b2 = pb2.state.balls[0];
  b2.inLane = false; b2.x = 0.8; b2.z = -13.4; b2.vx = 2.0; b2.vz = 4.0;
  pb2.tableApi.enterWorkshop(b2, false, []);
  let maxTilt = 0;
  for (let i = 0; i < 35; i++) {
    pb2.step(0.016, { left: true });
    if (pb2.state.table.workshop.seesawAngle > maxTilt) maxTilt = pb2.state.table.workshop.seesawAngle;
  }
  assert(maxTilt > 0.04, `Seesaw must tilt under ball weight, got ${maxTilt}`);

  // 回転歯車：祭壇IN
  const pbIn = CoreMod.createPinball(Table1);
  pbIn.setSeed(7); pbIn.resetGame();
  const bIn = pbIn.state.balls[0]; bIn.inLane = false;
  pbIn.tableApi.enterWorkshop(bIn, true, []);
  const wsIn = pbIn.state.table.workshop;
  wsIn.phase = 'gear'; wsIn.t = 0.5; wsIn.gearAngle = 0;
  wsIn.wx = -0.9 + 2.02; wsIn.wz = -6.8; wsIn.wvx = 0; wsIn.wvz = 1.0;
  let sawAltar = false;
  for (let i = 0; i < 80; i++) if (pbIn.step(0.016, { left: true }).some((e) => e.type === 'altar_lit')) { sawAltar = true; break; }
  assert.strictEqual(sawAltar, true, 'Altar pocket must trigger altar_lit');

  // 回転歯車：外れ→ナイストライ＋扉延長
  const pbMiss = CoreMod.createPinball(Table1);
  pbMiss.setSeed(7); pbMiss.resetGame();
  const bMiss = pbMiss.state.balls[0]; bMiss.inLane = false;
  pbMiss.tableApi.enterWorkshop(bMiss, true, []);
  const wsMiss = pbMiss.state.table.workshop;
  wsMiss.phase = 'gear'; wsMiss.t = 0.5; wsMiss.gearAngle = 0;
  const oppAng = (2 * Math.PI * 2) / 5;
  wsMiss.wx = -0.9 + Math.cos(oppAng) * 2.02; wsMiss.wz = -6.8 + Math.sin(oppAng) * 2.02; wsMiss.wvx = 0; wsMiss.wvz = 0;
  let sawMiss = false;
  for (let i = 0; i < 120; i++) if (pbMiss.step(0.016, { left: true }).some((e) => e.type === 'near_miss')) { sawMiss = true; break; }
  assert.strictEqual(sawMiss, true, 'Non-altar pocket must trigger near_miss');
  assert(pbMiss.state.table.nearMissBoost > 0, 'Near-miss must boost next Moon Door open duration');
});

// 6) 通しテスト：縁揺れ → スロー＋一時ズーム → 結果の溜め → 宝箱開封 → お宝棚登録 → 固定カメラ完全復帰
test('End-to-end Chance Time: Rim Wobble -> SlowMo + Temporary Zoom -> Result Hold -> Chest Open -> Treasure Shelf Save -> Fixed Camera Restore', () => {
  const pb = CoreMod.createPinball(Table1);
  pb.setSeed(2026); pb.resetGame();
  const baseCam = calcCamera(390, 844, pb.getRenderState(), 0);
  pb.tableApi.startTreasureShelf([], 10.2);
  pb.state.table.treasureShelf.bx = 1.2;
  pb.state.table.treasureShelf.bvx = 1.8;

  let sawSlow = false, sawZoom = false, sawHold = false, chestEv = null;
  for (let i = 0; i < 320; i++) {
    const evs = pb.step(0.025, { left: true });
    const rs = pb.getRenderState();
    if (rs.slowMo > 0.2) sawSlow = true;
    if (rs.chanceZoom > 0.3) sawZoom = true;
    if (pb.state.table.treasureShelf.phase === 'hold') sawHold = true;
    const found = evs.find((e) => e.type === 'chest_open');
    if (found) chestEv = found;
  }
  assert.strictEqual(sawSlow, true);
  assert.strictEqual(sawZoom, true);
  assert.strictEqual(sawHold, true);
  assert(chestEv && chestEv.items && chestEv.items.length >= 1);

  const store = SaveMod.createSaveStore({ _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = v; }, removeItem(k) { delete this._m[k]; } });
  const sd = store.load();
  SaveMod.registerItems(sd, chestEv.items);
  store.save(sd);
  assert(SaveMod.getCollectionStats(store.load()).owned >= 1, 'Treasures must persist to Collection Shelf');

  for (let i = 0; i < 80; i++) pb.step(0.03, { left: true });
  const afterRs = pb.getRenderState();
  assert.strictEqual(afterRs.chanceZoom, 0, 'chanceZoom must return to 0');
  const afterCam = calcCamera(390, 844, afterRs, 0);
  assert(Math.abs(afterCam.cy - baseCam.cy) < 1e-4 && Math.abs(afterCam.fov - baseCam.fov) < 1e-4);
});

// 7) 4種筐体デザイン（コンプ特典純金月蝕含む）＆脱ギャンブル禁止語0件チェック
test('4 ornate cabinet themes & zero gambling terms in all user-visible files', () => {
  assert.strictEqual(TableArt.THEMES.length, 4);
  assert.strictEqual(TableArt.THEMES[1].label, '星祭りの金時計');
  const files = ['index.html', 'app.js', 'core/save_collection.js', 'core/audio_fx.js', 'game/pinball_core.js', 'game/tables/clockwork_workshop.js', 'gl/table_art_clockwork.js', 'gl/fx_overlay.js'];
  const forbidden = /(羽根モノ|大当たり|V入賞|メダル|激アツ|ルーレット|ラウンド|GRAND JACKPOT|16R|7R|3R|BIG BONUS|V-CHANCE|V IN|チャッカー|役物|大羽根|SPルート|🪙)/;
  for (const rel of files) {
    const src = fs.readFileSync(path.join(__dirname, rel), 'utf8').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const m = src.match(forbidden);
    assert(!m, `Forbidden term "${m && m[0]}" found in ${rel}`);
  }
});

// 8) 実機ピンボール高密度ギミック検証（左キックバック救済・左右オービット倍率・物理ロック穴→2球マルチボール）
test('Arcade pinball density gimmicks: Left Kickback save, Orbit loops & multiplier, Physical Lock Hole -> 2-ball Multiball Rush', () => {
  const pb = CoreMod.createPinball(Table1);
  pb.setSeed(99); pb.resetGame();
  const tb = pb.state.table;

  // A) 左アウトレーン・キックバック救済
  const b = pb.state.balls[0];
  b.inLane = false; b.x = -10.5; b.z = 11.6; b.vx = 0; b.vz = 12.0;
  let sawKickback = false;
  for (let i = 0; i < 12; i++) if (pb.step(0.02, { left: true }).some((e) => e.type === 'kickback_save')) sawKickback = true;
  assert.strictEqual(sawKickback, true, 'Lit left outlane kickback must rescue falling ball upward');
  assert(b.vz < -20, 'Kickback must launch ball strongly upward');

  // B) 左右オービット高速ループ → 倍率アップ＆キックバック再点灯
  b.x = -10.0; b.z = -10.0; b.vx = 0; b.vz = -18.0;
  let sawOrbit = false;
  for (let i = 0; i < 6; i++) if (pb.step(0.02, { left: true }).some((e) => e.type === 'orbit_loop')) sawOrbit = true;
  assert.strictEqual(sawOrbit, true, 'Fast left orbit shot must trigger orbit_loop');
  assert.strictEqual(tb.kickback.lit, true, 'Left orbit must re-light kickback');

  // C) 物理ロック穴（2球ロック→2球クロックワーク・マルチボール発動！）
  tb.lockHole.lit = true;
  b.x = tb.lockHole.x; b.z = tb.lockHole.z; b.vx = 0; b.vz = -2;
  let sawLock1 = false, sawMultiball = false;
  for (let i = 0; i < 45; i++) if (pb.step(0.02, { left: true }).some((e) => e.type === 'ball_locked')) sawLock1 = true;
  assert.strictEqual(sawLock1, true, '1st lock hole entry must lock ball 1/2');
  b.x = tb.lockHole.x; b.z = tb.lockHole.z; b.vx = 0; b.vz = -2;
  for (let i = 0; i < 45; i++) if (pb.step(0.02, { left: true }).some((e) => e.type === 'multiball_rush')) sawMultiball = true;
  assert.strictEqual(sawMultiball, true, '2nd lock hole entry must trigger 2-ball Clockwork Multiball Rush');
  assert(pb.state.balls.length >= 2, `Multiball rush must spawn extra ball, got ${pb.state.balls.length}`);
});

// 9) ナッジ連続時のチルト警告＆一時ロック検証
test('Nudge tilt warning and temporary tilt lock prevent infinite shaking', () => {
  const g = CoreMod.createPinball(Table1);
  g.setSeed(77);
  g.resetGame();
  g.state.balls[0].inLane = false;
  g.state.balls[0].x = -0.9; g.state.balls[0].z = 5.0;
  let sawWarn = false, sawLock = false;
  for (let n = 0; n < 5; n++) {
    g.state.nudgeCooldown = 0;
    const evs = [];
    g.nudge(1, evs);
    for (const e of evs) {
      if (e.type === 'tilt_warn') { sawWarn = true; if (e.locked) sawLock = true; }
    }
  }
  assert(sawWarn, 'repeated nudges should trigger tilt_warn');
  assert(sawLock, 'excessive nudges should trigger temporary tilt lock');
});

// 10) 全部盛り検証：12時月時計ウィザードモード(3球ラッシュ＋GI暗転ライトショー)＆3連ロールオーバー(レーンチェンジ＆スキルショット)
test('Full upgrade: 12-hour Moon Clock Midnight Rush, GI blackout light show, and 3-lane rollover lane-change + skill-shot', () => {
  const g = CoreMod.createPinball(Table1);
  g.setSeed(2026);
  g.resetGame();
  const tb = g.state.table;
  // 発射→スキルショット窓オープン＆フリッパー連動レーンチェンジ
  g.launchPlunger(0.9, []);
  assert(tb.rollovers.skillWindow > 2.0, 'launch must open skill-shot window');
  const before = tb.rollovers.lanes.slice();
  g.tableApi.onFlipperPress('right');
  assert.strictEqual(tb.rollovers.lanes[0], before[2], 'right flipper must shift rollover lanes right');
  // スキルショット通過検証
  const litIdx = tb.rollovers.lanes.indexOf(true);
  g.state.balls[0].inLane = false;
  g.state.balls[0].x = tb.rollovers.xs[litIdx]; g.state.balls[0].z = tb.rollovers.z;
  const evSkill = g.step(0.016, {});
  assert(evSkill.some((e) => e.type === 'skill_shot'), 'passing lit rollover during skill window must trigger skill_shot');
  // 月時計を12時まで進める → 真夜中のからくり大解放(3球マルチボール＋GI暗転)
  const evMid = [];
  g.tableApi.advanceClock(12, evMid, -0.9, 6.2);
  assert(evMid.some((e) => e.type === 'midnight_rush'), 'reaching 12 o clock must trigger midnight_rush');
  assert(tb.moonClock.midnightTimer > 10.0, 'midnightTimer must be active');
  assert(g.state.balls.length >= 2, 'midnight_rush must spawn extra multiball(s)');
  g.step(0.1, {});
  assert(tb.gi.level < 0.5, `GI light show should dim board during blackout phase, got ${tb.gi.level}`);
});

// 11) v4.0 超立体・豪華ギミック検証（キャプティブ黄金玉ストライク・天球儀スピン・ジュエル6連コンプリート・真鍮ポスト跳ね返り）
test('v4.0 Grand Clockwork: captive gold ball strike, orrery arch spin, 6 jewel targets & brass bounce posts', () => {
  const g = CoreMod.createPinball(Table1);
  g.setSeed(4040);
  g.resetGame();
  const tb = g.state.table;
  const b = g.state.balls[0];
  b.inLane = false;
  // キャプティブ黄金玉へ下から玉突き衝突 → 奥のルビー的へストライク！
  b.x = -7.6; b.z = 1.45; b.vx = 0; b.vz = -26.0;
  let sawHit = false, sawStrike = false;
  for (let i = 0; i < 40; i++) {
    for (const e of g.step(0.016, {})) {
      if (e.type === 'captive_hit') sawHit = true;
      if (e.type === 'captive_strike') sawStrike = true;
    }
  }
  assert(sawHit, 'player ball must billiard-hit captive gold ball');
  assert(sawStrike, 'captive gold ball must strike rear ruby target');
  // 天球儀アーチ通過 → 高速スピン
  b.x = -0.9; b.z = -1.8; b.vx = 0; b.vz = -12.0;
  const evOr = g.step(0.016, {});
  assert(evOr.some((e) => e.type === 'orrery_spin') && tb.orrery.vel > 8.0, 'passing orrery arch must spin orrery');
  // ジュエル6基すべて点灯 → コンプリート爆発
  let sawComplete = false;
  for (let j = 0; j < 6; j++) {
    b.x = tb.jewels[j].x; b.z = tb.jewels[j].z; b.vx = j < 3 ? -8 : 8; b.vz = 0;
    for (const e of g.step(0.016, {})) if (e.type === 'jewel_complete') sawComplete = true;
  }
  assert(sawComplete, 'lighting all 6 jewel targets must trigger jewel_complete');
});

// 12) v7.3 物理バグ根絶検証（3連バンパー挟まりゼロ間隔・スタック自動脱出・ジャスト返し多重発火防止）
test('v7.3 physics bugfixes: 3-bumper gap >= 2.0, anti-stuck escape & single perfect_flip per sweep', () => {
  const bs = Table1.BUMPERS;
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const gap = Math.hypot(bs[i][0] - bs[j][0], bs[i][1] - bs[j][1]) - (bs[i][2] + bs[j][2]);
      assert(gap >= 2.0, `Upper bumper gap (${i}-${j}) too narrow: ${gap.toFixed(2)}`);
    }
  }
  const g = CoreMod.createPinball(Table1);
  g.setSeed(7373); g.resetGame();
  const b = g.state.balls[0];
  b.inLane = false; b.x = -0.9; b.z = -19.8; b.vx = 0.2; b.vz = 0.2;
  let maxDist = 0;
  for (let i = 0; i < 120; i++) {
    g.step(0.016, {});
    maxDist = Math.max(maxDist, Math.hypot(b.x - (-0.9), b.z - (-19.8)));
  }
  assert(maxDist > 3.5, `Ball dropped into 3-bumper center must escape cleanly, maxDist=${maxDist.toFixed(2)}`);

  // 単一フリッパー返しで perfect_flip が多重発火しないこと
  g.resetGame();
  const b2 = g.state.balls[0];
  b2.inLane = false; b2.x = -3.0; b2.z = 15.1; b2.vx = 0; b2.vz = 4.0;
  let perfCount = 0;
  for (let i = 0; i < 10; i++) {
    for (const e of g.step(0.016, { left: true })) if (e.type === 'perfect_flip') perfCount++;
  }
  assert(perfCount <= 1, `Single flip must emit at most 1 perfect_flip, got ${perfCount}`);
});

// 13) v9.0 究極1号台＆共通量産土台（TableRegistry・ミッション＆マスタリー★・ボールスキン5種・エクストラボール・ウィザードモード）
test('v9.0 ultimate Table 1 & lean multi-table foundation: TableRegistry, Missions, Ball Skins, Extra Ball & Wizard Mode', () => {
  const Reg = require(path.join(__dirname, 'core/table_registry.js'));
  assert(Reg.BALL_SKINS.length === 5, 'Must define 5 GPU ball skins');
  const tDef = Reg.getTable('clockwork_workshop');
  assert(tDef && tDef.missions.length === 6, 'Table 1 TableDef must register 6 declarative missions');

  const store = SaveMod.createSaveStore();
  const sv = store.clear();
  const tr = Reg.createSessionTracker('clockwork_workshop', sv);
  // スキルショット + ジャスト3回 → ミッション2件達成 → マスタリー★1 & 純金ボール解放！
  let r1 = tr.onEvent({ type: 'skill_shot' }, 100, 0);
  assert(r1.missionClears.length === 1, 'skill_shot must clear mission 1');
  tr.onEvent({ type: 'perfect_flip' }, 150, 0);
  tr.onEvent({ type: 'perfect_flip' }, 200, 0);
  let r2 = tr.onEvent({ type: 'perfect_flip' }, 250, 0);
  assert(r2.missionClears.length === 1 && r2.masteryStars === 1, '2 missions cleared must grant Mastery ★1');
  assert(Reg.isSkinUnlocked(sv, 2), 'Mastery ★1 must unlock Pure Gold ball skin');

  // 400✦到達 → エクストラボール獲得＆残球増加！
  let rEb = tr.onEvent({ type: 'bumper' }, 420, 0);
  assert(rEb.extraBall === true, 'Reaching 400 shards must trigger Extra Ball');

  const g = CoreMod.createPinball(Table1);
  g.resetGame();
  assert(g.state.ballsLeft === 3, 'Initial ballsLeft must be 3');
  const ebEvs = [];
  assert(g.grantExtraBall(ebEvs) && g.state.ballsLeft === 4, 'grantExtraBall must increment ballsLeft to 4');
  assert(ebEvs.some((e) => e.type === 'extra_ball'), 'grantExtraBall must emit extra_ball event');
  assert(g.setBallSkin(3) === 3 && g.getRenderState().ballSkin === 3, 'setBallSkin must propagate to renderState');

  // ウィザードモード発動 → 25秒3球マルチボール・無敵・3倍かけら・wizardActive===1
  const wEvs = [];
  assert(g.tableApi.triggerWizardMode(wEvs), 'triggerWizardMode must activate Grand Eclipse Wizard Mode');
  assert(wEvs.some((e) => e.type === 'wizard_mode'), 'Must emit wizard_mode event');
  assert(g.getRenderState().wizardActive === 1, 'renderState.wizardActive must be 1');
  assert(g.state.balls.length >= 3, 'Wizard Mode must launch 3-ball multiball');
  let rWiz = tr.onEvent({ type: 'wizard_mode' }, 1000, 6);
  assert(Reg.isSkinUnlocked(sv, 3) && Reg.isSkinUnlocked(sv, 4), 'Wizard + 6 treasures must unlock Ruby & Sapphire skins');
});

// 14) v10.0 究極完成版検証（デイリーお題・称号＆殿堂・ラストボール救済・ボールボーナス・コンボ×8・初回フリップフラグ）
test('v10.0 Ultimate Masterpiece: Daily Challenges, Play Titles, Hall of Fame, Last Ball Magic & End-of-Ball Bonus', () => {
  const Reg = require(path.join(__dirname, 'core/table_registry.js'));
  const d1 = Reg.getDailyChallenges(new Date('2026-12-06T00:00:00Z'));
  const d2 = Reg.getDailyChallenges(new Date('2026-12-06T12:00:00Z'));
  assert(d1.items.length === 3 && d1.dateKey === d2.dateKey, 'Daily challenges must deterministically pick 3 items per day');
  assert(d1.items[0].id === d2.items[0].id, 'Same day must yield identical daily challenges');

  const store = SaveMod.createSaveStore();
  const sv = store.clear();
  const tr = Reg.createSessionTracker('clockwork_workshop', sv, new Date('2026-12-06T00:00:00Z'));
  const targetEv = d1.items[0].event;
  const targetGoal = d1.items[0].goal;
  let clearedDaily = false;
  for (let i = 0; i < targetGoal; i++) {
    const r = tr.onEvent({ type: targetEv }, 100, 0);
    if (r.dailyClears && r.dailyClears.length > 0) clearedDaily = true;
  }
  assert(clearedDaily && sv.daily.stamps >= 1, 'Completing daily goal must grant daily stamp');
  const title = tr.recordFinish(1200, 9, 2);
  assert(typeof title === 'string' && title.length > 0 && sv.hallOfFame.plays === 1 && sv.hallOfFame.maxCombo === 9, 'recordFinish must assign Play Style Title and record Hall of Fame');

  // Last Ball Magic 1-time rescue & End-of-Ball Bonus
  const g = CoreMod.createPinball(Table1);
  g.resetGame();
  assert(g.getRenderState().hasFlipped === false, 'hasFlipped starts false');
  g.step(0.016, { left: true });
  assert(g.getRenderState().hasFlipped === true, 'hasFlipped becomes true after flip');
  g.state.ballsLeft = 1;
  g.state.idleSec = 0;
  g.state.balls[0].inLane = false;
  g.state.balls[0].z = 21.0;
  const evSave = g.step(0.016, { left: true });
  assert(evSave.some((e) => e.type === 'last_ball_save'), 'Last Ball Magic must rescue once when actively playing');
  // 2回目のドレインはEnd-of-Ball Bonus→Game Over
  g.state.ballSaveTimer = 0;
  g.state.table.shards = 200;
  g.state.balls[0].inLane = false;
  g.state.balls[0].z = 21.0;
  g.state.balls[0].vz = 10;
  const evEnd = g.step(0.016, { left: true });
  assert(evEnd.some((e) => e.type === 'ball_bonus' && e.total > 0), 'Drain must award End-of-Ball Bonus');
  assert(evEnd.some((e) => e.type === 'game_over'), 'Second drain on last ball must end game cleanly');
});

// 15) v11.0 コア革命（ウェイト0・ルーレット除外ノンストップ・3段階城門破壊・3D守護者ボス戦・3D月光キャノン・HURRY UP!）
test('v11.0 Action Revolution: Instant Drop + 3D Moon Cannon, 3-Stage Gate -> 3D Boss Defeat & HURRY UP! Jackpot', () => {
  const g = CoreMod.createPinball(Table1);
  g.setSeed(1111); g.resetGame();
  const tb = g.state.table;

  // ルーレット停止なし・即秘宝ドロップ＋3D月光キャノン装填
  const aEvs = [];
  g.tableApi.startTreasureShelf(aEvs);
  assert(!tb.treasureShelf.active, 'Normal altar lit must NOT freeze playfield in roulette wheel');
  assert(aEvs.some((e) => e.type === 'chest_open') && tb.cannon.active, 'Altar lit must instantly drop treasure and load 3D Moon Cannon');

  // キャノン首振り→タップ発射
  g.step(0.2, {});
  const fEvs = [];
  assert(g.tableApi.fireCannon(fEvs) && fEvs.some((e) => e.type === 'cannon_fire') && !tb.cannon.active, 'fireCannon must launch ball cleanly');

  // 3段階城門破壊 → 3D守護者ボス出現
  const b = g.state.balls[0];
  b.inLane = false; b.holdByTable = false;
  let brokeGate = false;
  for (let h = 0; h < 3; h++) {
    tb.gate.cd = 0; b.x = tb.gate.x; b.z = tb.gate.z; b.vx = 0; b.vz = -18;
    const evs = g.step(0.016, {});
    if (evs.some((e) => e.type === 'gate_break')) brokeGate = true;
  }
  assert(brokeGate && tb.gate.broken && tb.boss.active && tb.boss.hp === 5, '3 gate hits must shatter gate and spawn Lv.1 Boss (5 HP)');

  // 3Dボス撃破 → 0.45sスロー演出＆250,000 PTS＆HURRY UP!発動
  let beatBoss = false;
  for (let bh = 0; bh < 5; bh++) {
    g.state.hitStop = 0; tb.boss.cd = 0; b.x = tb.boss.x; b.z = tb.boss.z; b.vx = 0; b.vz = -20;
    const evs = g.step(0.016, {});
    if (evs.some((e) => e.type === 'boss_defeat')) beatBoss = true;
  }
  assert(beatBoss && !tb.boss.active && tb.boss.level === 2 && g.state.slowMo > 0.5, '5 boss hits must defeat boss with slow-mo finish and level up');
  assert(tb.hurryUp.active && tb.hurryUp.value > 0, 'Boss defeat must trigger HURRY UP! countdown jackpot');

  // HURRY UP! 直撃獲得
  g.state.hitStop = 0;
  b.x = tb.hurryUp.x; b.z = tb.hurryUp.z; b.vx = 0; b.vz = -12;
  const hEvs = g.step(0.016, {});
  assert(hEvs.some((e) => e.type === 'hurry_up_hit') && !tb.hurryUp.active, 'Hitting HURRY UP! beacon must collect countdown jackpot');
});

// 16) v12.0 第2弾（ローグライク3択ギア強化・属性エンチャント鋼球・必殺ムーンアーツ3種・5球ウィザードモード）
test('v12.0 Next-Gen Build: Roguelike 3-Choice Gears, Elemental Powerball, Moon Arts & 5-Ball Wizard Mode', () => {
  const Reg = require(path.join(__dirname, 'core/table_registry.js'));
  assert(Reg.GEAR_MODS.length === 6 && Reg.MOON_ARTS.length === 3, 'Must define 6 Gear Mods and 3 Moon Arts');
  const picks = Reg.rollGearChoices({});
  assert(picks.length === 3 && picks[0].id !== picks[1].id && picks[1].id !== picks[2].id, 'rollGearChoices must return 3 distinct gears');

  const g = CoreMod.createPinball(Table1);
  g.resetGame();
  // flame_breaker 装備 → 城門への1撃が2ダメージ！
  assert(g.addGearMod('flame_breaker') && g.state.gears.flame_breaker === true, 'addGearMod must equip flame_breaker');
  const b = g.state.balls[0];
  b.inLane = false; b.x = g.state.table.gate.x; b.z = g.state.table.gate.z; b.vx = 0; b.vz = -18;
  g.step(0.016, {});
  assert(g.state.table.gate.hp === 1, 'flame_breaker must deal 2 damage to 3-HP gate (remaining 1)');

  // 属性覚醒（炎=1 → GPU ballSkin 3 連動）
  g.setElement(1, 15.0);
  assert(g.getRenderState().element === 1 && g.getRenderState().ballSkin === 3, 'Flame element must tint GPU ballSkin to Ruby/Flame');

  // 必殺ムーンアーツ（0:分身スプリット → 2球に分裂！）
  g.addArtsCharge(100);
  const mEvs = [];
  assert(g.triggerMoonArt(0, mEvs) && mEvs.some((e) => e.type === 'moon_art' && e.kind === 0), 'Moon Art Split must fire at 100% charge');
  assert(g.state.balls.length === 2 && g.state.artsCharge === 0, 'Split Moon Art must spawn 2nd ball and reset charge');

  // 必殺ムーンアーツ（1:クロノス・スロー & 2:月光マグネット）
  g.addArtsCharge(100); g.triggerMoonArt(1);
  assert(g.state.artsSlowTimer > 4.0, 'Chrono Slow Moon Art must set 5s slow timer');
  g.addArtsCharge(100); g.triggerMoonArt(2);
  assert(g.state.magnetArtTimer > 4.0, 'Magnet Moon Art must set 5s magnet rescue timer');

  // カオス増球ギア + ウィザードモード → 最大5球マルチボール！
  g.addGearMod('extra_multiball');
  g.tableApi.triggerWizardMode([]);
  assert(g.state.balls.length === 5, 'extra_multiball + Wizard Mode must launch 5 simultaneous balls');
});

console.log(`\nALL ${passed}/${passed} CRAFT TESTS PASSED`);
