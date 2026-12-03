(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMachEngine = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 超音速・空間パズルアトラクション 物理＆パズルコア（純粋モジュール）
  // ルール：
  //  1) 3レーン（左=-4.6 / 中=0 / 右=+4.6）に配置された3色クリスタル（シアン/マゼンタ/ゴールド）＋虹ワイルドを回収
  //  2) 同色3つ揃うと「MACH CHAIN BLAST!!」→ 音速衝撃波・マッハ急加速・コンボ倍率上昇・共鳴ゲージ回復
  //  3) 巨大カラーロックゲートを同色ドック（またはOVERDRIVE中）で突破すると「GATE SHATTER!!」大粉砕ボーナス
  //  4) 瞬き／ちょい頷き／笑顔／画面タップで「共鳴ウェーブ（RESONANCE SHIFT）」発射 → 前方の異色クリスタルを自分のドック色（空なら虹ワイルド）へ強制変換！

  var LANE_X = [-4.6, 0.0, 4.6];
  var COLOR_NAMES = ['シアン', 'マゼンタ', 'ゴールド', '虹ワイルド'];
  var COLOR_HEX = ['#00f5ff', '#ff2e97', '#ffd038', '#ffffff'];
  var WORLDS = [
    { id: 0, name: 'シアン渓谷・マッハ回廊', sub: 'SONIC CANYON', badge: '⚡' },
    { id: 1, name: 'オーロラ雲海・ハイパードライブ', sub: 'AURORA CLOUDSEA', badge: '🌌' },
    { id: 2, name: '紅鏡の夕焼け海峡', sub: 'CRIMSON STRAIT', badge: '🌇' },
    { id: 3, name: '氷晶オービタル・トンネル', sub: 'CRYSTAL ORBITAL', badge: '❄️' }
  ];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createEngine(opts) {
    opts = opts || {};
    var duration = opts.duration || 60.0;

    var state = {
      mode: 'ride60',       // 'ride60' | 'endless' | 'attract'
      running: false,
      finished: false,
      time: 0,
      elapsed: 0,
      duration: duration,
      worldIdx: 0,
      manualWorld: 0,

      // 空間フライト座標
      camX: 0,
      camY: 1.45,
      camZ: 0,
      camYaw: 0,
      camPitch: -0.02,
      camRoll: 0,
      targetLane: 1,        // 0=Left, 1=Center, 2=Right
      steerX: 0,            // -1..+1
      steerY: 0,

      // 超音速＆パズル状態
      mach: 1.05,
      maxMach: 1.05,
      speedNorm: 0.15,
      overdrive: 0,
      score: 0,
      dock: [],             // 最大3スロット、内部要素は 0/1/2
      chainCount: 0,
      maxChain: 0,
      totalChains: 0,
      gatesShattered: 0,
      prismsCollected: 0,

      // 共鳴シフト（瞬き・頷き・タップ）
      resonanceCharge: 1.0, // 0..1 (1.0で発射可能)
      wavePulse: 0,         // 1→0 空間衝撃波アニメ

      // 演出タイマー
      shockwave: 0,
      flash: 0,
      fov: 1.15,

      // 空間パズルエンティティ
      prisms: [],
      nextSpawnZ: 34,
      waveIndex: 0
    };

    var uidCounter = 1;

    function spawnPrism(laneIdx, z, color, kind, scale) {
      var lane = clamp(laneIdx | 0, 0, 2);
      state.prisms.push({
        id: uidCounter++,
        lane: lane,
        x: LANE_X[lane],
        y: kind === 'gate' ? 1.55 : 1.45,
        z: z,
        color: color,       // 0=cyan, 1=magenta, 2=gold, 3=wild
        kind: kind || 'crystal',
        scale: scale || (kind === 'gate' ? 1.25 : 1.15),
        collected: false,
        highlight: 0
      });
    }

    // 手作りパズルフォーメーション8種（単なるランダムではなく、3連鎖＆ゲート粉砕が気持ちよく決まる構成）
    function spawnNextWave() {
      var w = state.waveIndex++;
      var baseZ = state.nextSpawnZ;
      var gap = clamp(15.5 + (state.mach - 1.0) * 3.4, 15.0, 26.0);
      var mainCol = w % 3;
      var altCol = (w + 1) % 3;
      var thirdCol = (w + 2) % 3;
      var isFinale = state.mode === 'ride60' && (state.duration - state.elapsed) <= 10.5;

      if (isFinale) {
        // ラスト10秒：超音速レインボー・ハイパーフィナーレ！
        var fLane = w % 3;
        spawnPrism(fLane, baseZ, 3, 'crystal', 1.3);
        spawnPrism((fLane + 1) % 3, baseZ + gap * 0.72, 3, 'crystal', 1.3);
        spawnPrism((fLane + 2) % 3, baseZ + gap * 1.44, mainCol, 'gate', 1.35);
        state.nextSpawnZ = baseZ + gap * 2.25;
        return;
      }

      var pattern = w % 7;
      if (pattern === 0) {
        // 1) SLALOM TRIPLE（左→中→右へ滑らかに傾けて3連鎖！）
        spawnPrism(0, baseZ, mainCol, 'crystal', 1.18);
        spawnPrism(2, baseZ, altCol, 'crystal', 1.0);
        spawnPrism(1, baseZ + gap, mainCol, 'crystal', 1.18);
        spawnPrism(2, baseZ + gap * 2.0, mainCol, 'crystal', 1.22);
        spawnPrism(0, baseZ + gap * 2.0, altCol, 'crystal', 1.0);
        state.nextSpawnZ = baseZ + gap * 3.1;
      } else if (pattern === 1) {
        // 2) GATE FINISHER（同色2個を取って、3個目の巨大シャッターゲートを大粉砕！）
        var startL = (w % 2 === 0) ? 0 : 2;
        spawnPrism(startL, baseZ, mainCol, 'crystal', 1.18);
        spawnPrism(1, baseZ + gap, mainCol, 'crystal', 1.2);
        spawnPrism(1, baseZ + gap * 2.05, mainCol, 'gate', 1.32);
        spawnPrism(2 - startL, baseZ + gap * 2.05, altCol, 'gate', 1.25);
        state.nextSpawnZ = baseZ + gap * 3.2;
      } else if (pattern === 2) {
        // 3) RESONANCE TRAP（2個同色の次に異色壁 → 瞬き/タップの共鳴ウェーブで全変換→爆砕！）
        spawnPrism(1, baseZ, mainCol, 'crystal', 1.18);
        spawnPrism(0, baseZ + gap, mainCol, 'crystal', 1.18);
        spawnPrism(0, baseZ + gap * 2.0, altCol, 'crystal', 1.15);
        spawnPrism(1, baseZ + gap * 2.0, thirdCol, 'crystal', 1.15);
        spawnPrism(2, baseZ + gap * 2.0, mainCol, 'crystal', 1.22); // 避けて右へ飛んでもOK、瞬き変換でもOK！
        state.nextSpawnZ = baseZ + gap * 3.1;
      } else if (pattern === 3) {
        // 4) TRI-GATE MATRIX（全3レーンに3色の巨大ゲート！自分のドック色レーンへ飛び込め）
        spawnPrism(0, baseZ, mainCol, 'crystal', 1.18);
        spawnPrism(2, baseZ, altCol, 'crystal', 1.18);
        spawnPrism(0, baseZ + gap * 1.15, altCol, 'gate', 1.3);
        spawnPrism(1, baseZ + gap * 1.15, mainCol, 'gate', 1.32);
        spawnPrism(2, baseZ + gap * 1.15, thirdCol, 'gate', 1.3);
        state.nextSpawnZ = baseZ + gap * 2.4;
      } else if (pattern === 4) {
        // 5) RAINBOW CORRIDOR（虹ワイルドを絡めた高速チェイン加速）
        spawnPrism(2, baseZ, mainCol, 'crystal', 1.18);
        spawnPrism(1, baseZ + gap * 0.9, 3, 'crystal', 1.28);
        spawnPrism(0, baseZ + gap * 1.8, mainCol, 'crystal', 1.22);
        state.nextSpawnZ = baseZ + gap * 2.85;
      } else if (pattern === 5) {
        // 6) DECOY WEAVE（中央のデコイ色をかわしながら左右で同色3連鎖）
        spawnPrism(0, baseZ, mainCol, 'crystal', 1.18);
        spawnPrism(1, baseZ + gap * 0.85, altCol, 'crystal', 1.05);
        spawnPrism(2, baseZ + gap * 1.15, mainCol, 'crystal', 1.2);
        spawnPrism(1, baseZ + gap * 2.05, mainCol, 'gate', 1.32);
        state.nextSpawnZ = baseZ + gap * 3.15;
      } else {
        // 7) SPLIT HARMONY（2ルート選択：左シアン or 右マゼンタ＋中央ワイルドゲート）
        spawnPrism(0, baseZ, mainCol, 'crystal', 1.18);
        spawnPrism(2, baseZ, altCol, 'crystal', 1.18);
        spawnPrism(0, baseZ + gap, mainCol, 'crystal', 1.18);
        spawnPrism(2, baseZ + gap, altCol, 'crystal', 1.18);
        spawnPrism(1, baseZ + gap * 2.0, 3, 'gate', 1.35);
        state.nextSpawnZ = baseZ + gap * 3.15;
      }
    }

    function reset(mode, worldIdx) {
      state.mode = mode || 'ride60';
      state.running = state.mode !== 'attract';
      state.finished = false;
      state.elapsed = 0;
      state.manualWorld = typeof worldIdx === 'number' ? clamp(worldIdx | 0, 0, WORLDS.length - 1) : state.manualWorld;
      state.worldIdx = state.mode === 'ride60' ? 0 : state.manualWorld;
      state.camX = 0;
      state.camY = 1.45;
      state.camZ = 0;
      state.camYaw = 0;
      state.camPitch = -0.02;
      state.camRoll = 0;
      state.targetLane = 1;
      state.steerX = 0;
      state.steerY = 0;
      state.mach = 1.05;
      state.maxMach = 1.05;
      state.speedNorm = 0.15;
      state.overdrive = 0;
      state.score = 0;
      state.dock = [];
      state.chainCount = 0;
      state.maxChain = 0;
      state.totalChains = 0;
      state.gatesShattered = 0;
      state.prismsCollected = 0;
      state.resonanceCharge = 1.0;
      state.wavePulse = 0;
      state.shockwave = 0;
      state.flash = 0;
      state.fov = 1.15;
      state.prisms = [];
      state.nextSpawnZ = 34;
      state.waveIndex = 0;
      for (var i = 0; i < 3; i++) spawnNextWave();
    }

    // 瞬き・頷き・笑顔・画面タップで「共鳴シフト（RESONANCE WAVE）」発動！
    function triggerResonance(events) {
      if (!state.running || state.finished) return false;
      if (state.resonanceCharge < 0.99) return false;
      state.resonanceCharge = 0;
      state.wavePulse = 1.0;
      state.flash = Math.max(state.flash, 0.35);
      var targetColor = state.dock.length > 0 ? state.dock[0] : 3;
      var converted = 0;
      for (var i = 0; i < state.prisms.length; i++) {
        var p = state.prisms[i];
        if (!p.collected && p.z > state.camZ + 3.0 && p.z < state.camZ + 82.0) {
          p.color = targetColor;
          p.highlight = 1.0;
          converted++;
        }
      }
      if (events) events.push({ type: 'resonance', color: targetColor, converted: converted });
      return true;
    }

    function applyCollect(p, events) {
      p.collected = true;
      state.prismsCollected++;
      var dockCol = state.dock.length > 0 ? state.dock[0] : -1;
      var effectiveColor = p.color === 3 ? (dockCol >= 0 ? dockCol : 0) : p.color;

      if (p.kind === 'gate') {
        var matched = (p.color === 3) || (dockCol < 0) || (p.color === dockCol) || (state.overdrive > 0.35);
        if (matched) {
          // 巨大ゲート大粉砕！！
          state.gatesShattered++;
          state.chainCount++;
          state.totalChains++;
          if (state.chainCount > state.maxChain) state.maxChain = state.chainCount;
          state.mach = clamp(state.mach + 0.52, 1.0, 4.8);
          if (state.mach > state.maxMach) state.maxMach = state.mach;
          state.shockwave = 1.0;
          state.flash = 0.85;
          state.resonanceCharge = clamp(state.resonanceCharge + 0.65, 0, 1);
          var gPts = 900 * Math.max(1, state.chainCount);
          state.score += gPts;
          state.dock = [];
          events.push({ type: 'gate_shatter', lane: p.lane, color: effectiveColor, points: gPts, chain: state.chainCount, mach: state.mach });
        } else {
          // 不一致ゲートでもクラッシュ停止はさせず、爽快感を保ったまま減速＆色切替
          state.mach = clamp(state.mach - 0.32, 1.0, 4.8);
          state.chainCount = 0;
          state.dock = [p.color];
          events.push({ type: 'gate_damp', lane: p.lane, color: p.color });
        }
        return;
      }

      // 通常クリスタル・虹ワイルド
      if (p.color === 3 && state.dock.length === 0) {
        // ドック空で虹ワイルドを取ると即2スタック開始！
        state.dock = [0, 0];
        state.resonanceCharge = clamp(state.resonanceCharge + 0.45, 0, 1);
        state.score += 240;
        events.push({ type: 'prism', lane: p.lane, color: 3, slot: 2, points: 240 });
        return;
      }

      if (dockCol < 0 || effectiveColor === dockCol) {
        state.dock.push(effectiveColor);
        state.resonanceCharge = clamp(state.resonanceCharge + 0.42, 0, 1);
        if (state.dock.length >= 3) {
          // 💥 3チェーン音速爆発！！
          state.chainCount++;
          state.totalChains++;
          if (state.chainCount > state.maxChain) state.maxChain = state.chainCount;
          state.mach = clamp(state.mach + 0.40, 1.0, 4.8);
          if (state.mach > state.maxMach) state.maxMach = state.mach;
          state.shockwave = 1.0;
          state.flash = 0.65;
          state.resonanceCharge = clamp(state.resonanceCharge + 0.55, 0, 1);
          var cPts = 550 * state.chainCount;
          state.score += cPts;
          state.dock = [];
          events.push({ type: 'chain', lane: p.lane, color: effectiveColor, points: cPts, chain: state.chainCount, mach: state.mach });
        } else {
          state.mach = clamp(state.mach + 0.08, 1.0, 4.8);
          if (state.mach > state.maxMach) state.maxMach = state.mach;
          var pPts = 120 * Math.max(1, state.chainCount);
          state.score += pPts;
          events.push({ type: 'prism', lane: p.lane, color: effectiveColor, slot: state.dock.length, points: pPts });
        }
      } else {
        // 別の色へスムーズに切替（ペナルティ極小でテンポを維持）
        state.dock = [effectiveColor];
        state.chainCount = Math.max(0, state.chainCount - 1);
        state.resonanceCharge = clamp(state.resonanceCharge + 0.28, 0, 1);
        state.score += 80;
        events.push({ type: 'prism', lane: p.lane, color: effectiveColor, slot: 1, points: 80, switched: true });
      }
    }

    function step(dt, input) {
      dt = clamp(dt || 0.016, 0.001, 0.06);
      input = input || {};
      var events = [];
      state.time += dt;

      // タイトル背景デモ（Attract Mode）：起動0.5秒で超音速渓谷を滑空！
      if (state.mode === 'attract' || !state.running) {
        var demoSpd = 28.0;
        state.camZ += demoSpd * dt;
        state.camX = Math.sin(state.time * 0.55) * 3.6;
        state.camY = 1.65 + Math.cos(state.time * 0.42) * 0.45;
        state.camRoll = -Math.cos(state.time * 0.55) * 0.16;
        state.camYaw = Math.cos(state.time * 0.55) * 0.08;
        state.speedNorm = 0.42;
        state.overdrive = 0.2 + 0.15 * Math.sin(state.time * 0.8);
        state.shockwave = Math.max(0, state.shockwave - dt * 1.8);
        state.flash = Math.max(0, state.flash - dt * 2.6);
        while (state.nextSpawnZ < state.camZ + 115) spawnNextWave();
        state.prisms = state.prisms.filter(function (p) { return p.z > state.camZ - 8; });
        return events;
      }

      if (state.finished) return events;

      state.elapsed += dt;
      if (state.mode === 'ride60') {
        var newSector = clamp(Math.floor(state.elapsed / (state.duration / WORLDS.length)), 0, WORLDS.length - 1);
        if (newSector !== state.worldIdx) {
          state.worldIdx = newSector;
          state.flash = 0.55;
          events.push({ type: 'sector_shift', worldIdx: newSector, world: WORLDS[newSector] });
        }
        if (state.elapsed >= state.duration) {
          state.elapsed = state.duration;
          state.finished = true;
          state.running = false;
          events.push({ type: 'finish', summary: getSummary() });
          return events;
        }
      } else {
        state.worldIdx = state.manualWorld;
      }

      // 共鳴トリガー（瞬き / 頷き / タップ / スペース）
      if (input.resonance) triggerResonance(events);

      // 空中スワイプ／指フリック → 360°音速バレルロール＆瞬間レーンダッシュ！
      if (input.swipeX && (state.barrelRollTimer || 0) <= 0.05) {
        var dir = input.swipeX > 0 ? 1 : -1;
        state.targetLane = clamp((state.targetLane || 1) + dir, 0, 2);
        state.swipeLockTimer = 0.42;
        state.barrelRollTimer = 0.36;
        state.barrelRollDir = dir;
        state.mach = clamp(state.mach + 0.16, 1.0, 4.8);
        if (state.mach > state.maxMach) state.maxMach = state.mach;
        state.flash = Math.max(state.flash, 0.22);
        events.push({ type: 'barrel_roll', dir: dir, lane: state.targetLane });
      }
      if ((state.swipeLockTimer || 0) > 0) state.swipeLockTimer = Math.max(0, state.swipeLockTimer - dt);
      if ((state.barrelRollTimer || 0) > 0) state.barrelRollTimer = Math.max(0, state.barrelRollTimer - dt);

      // 操舵（顔 / 空中ハンド / リッチタッチ / ジャイロを統一入力で3レーン滑空）
      var rawX = clamp(input.steerX || 0, -1, 1);
      var rawY = clamp(input.steerY || 0, -1, 1);
      var warp = clamp(Math.max(input.pinch || 0, input.holdCharge || 0), 0, 1);
      state.steerX += (rawX - state.steerX) * Math.min(1, dt * 14);
      state.steerY += (rawY - state.steerY) * Math.min(1, dt * 10);

      // 磁気レーン判定（バレルロール直後はスワイプ先レーンへ即ロック）
      var laneIdx = (state.swipeLockTimer || 0) > 0
        ? state.targetLane
        : (state.steerX < -0.26 ? 0 : (state.steerX > 0.26 ? 2 : 1));
      state.targetLane = laneIdx;
      var targetX = (state.swipeLockTimer || 0) > 0
        ? LANE_X[laneIdx]
        : (LANE_X[laneIdx] * 0.78 + state.steerX * 1.15);
      var prevX = state.camX;
      var snapSpeed = (state.swipeLockTimer || 0) > 0 ? 19.0 : 11.5;
      state.camX += (targetX - state.camX) * Math.min(1, dt * snapSpeed);
      var vx = (state.camX - prevX) / dt;
      state.camY = 1.45 + clamp(state.steerY, -0.8, 0.8) * 0.55;
      var rollSpin = (state.barrelRollTimer || 0) > 0
        ? (state.barrelRollDir || 1) * (1.0 - state.barrelRollTimer / 0.36) * Math.PI * 2.0
        : 0;
      state.camRoll = clamp(-vx * 0.024, -0.34, 0.34) + rollSpin;
      state.camYaw = clamp(vx * 0.008, -0.14, 0.14);
      state.camPitch = -0.02 + state.steerY * 0.06;

      // マッハ速度＆ピンチ／長押しハイパーワープ加速
      state.mach = clamp(state.mach - dt * 0.032 + warp * dt * 0.18, 1.05, 4.8);
      if (state.mach > state.maxMach) state.maxMach = state.mach;
      state.speedNorm = clamp((state.mach - 1.0) / 3.2, 0.08, 1.0);
      var targetOD = state.mach >= 2.2 ? clamp((state.mach - 2.0) / 1.4, 0, 1) : 0;
      state.overdrive += (targetOD - state.overdrive) * Math.min(1, dt * 4.5);
      state.fov = 1.15 - state.speedNorm * 0.24 - state.overdrive * 0.08 - warp * 0.13;

      var forwardSpeed = 24.0 + (state.mach - 1.0) * 14.5 + warp * 5.0;
      var prevZ = state.camZ;
      state.camZ += forwardSpeed * dt;
      state.score += forwardSpeed * dt * (0.45 + state.overdrive * 0.85 + warp * 0.25);

      // 演出タイマー減衰
      state.shockwave = Math.max(0, state.shockwave - dt * 1.55);
      state.wavePulse = Math.max(0, state.wavePulse - dt * 1.75);
      state.flash = Math.max(0, state.flash - dt * 2.5);
      state.resonanceCharge = clamp(state.resonanceCharge + dt * 0.045, 0, 1);

      // プリズム＆ゲート当たり判定（通過スイープ判定＋バレルロール中はマグネット拡大！）
      var dockColor = state.dock.length > 0 ? state.dock[0] : -1;
      var rollBonus = (state.barrelRollTimer || 0) > 0 ? 0.72 : 0;
      for (var i = 0; i < state.prisms.length; i++) {
        var p = state.prisms[i];
        if (p.collected) continue;
        // 次に揃う色をハイライト発光させる（視覚だけでパズルが瞬時に読める！）
        p.highlight = (dockColor >= 0 && (p.color === dockColor || p.color === 3)) ? 1.0 : Math.max(0, (p.highlight || 0) - dt * 2.0);
        if (p.z <= state.camZ + 1.6 && p.z >= prevZ - 2.2) {
          var hitRadius = (p.kind === 'gate' ? 2.45 : 2.15) + rollBonus;
          if (Math.abs(state.camX - p.x) <= hitRadius) {
            applyCollect(p, events);
          }
        }
      }

      // 前方パズル波の補充＆通過済み除去
      while (state.nextSpawnZ < state.camZ + 122) spawnNextWave();
      state.prisms = state.prisms.filter(function (p) { return !p.collected && p.z > state.camZ - 6; });

      return events;
    }

    function getGrade() {
      if (state.score >= 18000 || state.maxMach >= 3.8) return 'S+';
      if (state.score >= 11000 || state.maxMach >= 3.0) return 'S';
      if (state.score >= 6000 || state.maxMach >= 2.2) return 'A';
      return 'B';
    }

    function getSummary() {
      return {
        score: Math.round(state.score),
        maxMach: Number(state.maxMach.toFixed(2)),
        maxChain: state.maxChain,
        chains: state.totalChains,
        gates: state.gatesShattered,
        prisms: state.prismsCollected,
        grade: getGrade(),
        mode: state.mode
      };
    }

    function getRenderState() {
      // 近い順に最大12個をシェーダーへ渡す
      var visible = [];
      for (var i = 0; i < state.prisms.length; i++) {
        var p = state.prisms[i];
        if (!p.collected && p.z > state.camZ + 0.4 && p.z < state.camZ + 122) visible.push(p);
      }
      visible.sort(function (a, b) { return a.z - b.z; });
      return {
        worldIdx: state.worldIdx,
        time: state.time,
        camX: state.camX,
        camY: state.camY,
        camZ: state.camZ,
        camYaw: state.camYaw,
        camPitch: state.camPitch,
        camRoll: state.camRoll,
        fov: state.fov,
        speedNorm: state.speedNorm,
        mach: state.mach,
        overdrive: state.overdrive,
        wavePulse: state.wavePulse,
        shockwave: state.shockwave,
        flash: state.flash,
        dockColor: state.dock.length > 0 ? state.dock[0] : -1,
        prisms: visible.slice(0, 12)
      };
    }

    function setManualWorld(idx) {
      state.manualWorld = clamp(idx | 0, 0, WORLDS.length - 1);
      if (state.mode !== 'ride60') state.worldIdx = state.manualWorld;
    }

    reset('attract', 0);

    return {
      LANE_X: LANE_X,
      WORLDS: WORLDS,
      COLOR_NAMES: COLOR_NAMES,
      COLOR_HEX: COLOR_HEX,
      state: state,
      reset: reset,
      step: step,
      triggerResonance: triggerResonance,
      setManualWorld: setManualWorld,
      getRenderState: getRenderState,
      getSummary: getSummary
    };
  }

  return {
    LANE_X: LANE_X,
    WORLDS: WORLDS,
    COLOR_NAMES: COLOR_NAMES,
    COLOR_HEX: COLOR_HEX,
    createEngine: createEngine
  };
}));
