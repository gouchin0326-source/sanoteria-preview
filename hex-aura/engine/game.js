// HEX AURA v2 — Addictive Spherical Merge × Chain Break × Planet Liberation Core Engine
// Core Loop:
//  1) SPIN the 360° hex sphere (touch/hand/face/tilt) -> Gems roll across the sphere & MERGE (Lv1->Lv2->Lv3->★4 Supernova)!
//  2) BLAST ("パー / 開眼 / Tap") -> Detonate Lv2/Lv3/★4 gems OR 3+ same-color clusters!
//     - Hold ("グー / 閉眼") charges Super-Magnet pulling nearby matching gems into instant merge/cluster!
//     - Lv2+ blasts paint & trigger bounded 4-wave Domino Chains!
//     - ★4 Supernova unleashes PLANET SLASH shattering half the sphere + antipode beam!
//  3) LIBERATE PLANETS (8 Planets with S/A/B & ★★★ ratings): Destroy Sealed Cores & Abyss Spawners before time/space runs out!
//  4) COMBO TIMER (4.5s ring up to x8.0) + AURORA FEVER (12s x2 score & mega power)!
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./math3d.js'));
  } else {
    root.HexGame = factory(root.HexMath);
  }
}(typeof globalThis === 'object' ? globalThis : this, function (HexMath) {
  'use strict';

  const Quat = HexMath.Quat;

  // 3 vivid high-contrast jewel colors (makes rolling merges & chains extraordinarily satisfying!)
  const COLORS = [
    { id: 0, ja: 'ルビー',     en: 'Ruby',     hex: '#f43f7e', light: '#ff9ec2', rgb: [0.957, 0.247, 0.494], rgb255: [244, 63, 126] },
    { id: 1, ja: 'サファイア', en: 'Sapphire', hex: '#06b6d4', light: '#7ef3ff', rgb: [0.024, 0.714, 0.831], rgb255: [6, 182, 212] },
    { id: 2, ja: 'トパーズ',   en: 'Topaz',    hex: '#f59e0b', light: '#fde68a', rgb: [0.961, 0.620, 0.043], rgb255: [245, 158, 11] }
  ];

  // 8 Planet Liberation Stages — unique themes (nebulaHue, ringColor, scaleIdx), inner-shell cores, rising tension, S/A/B & ★★★ ratings
  const QUEST_STAGES = [
    { id: 1, jaTitle: '蒼光の目覚め',   enTitle: 'Azure Awakening', jaGoal: '封印コア 3個（表2・裏1）を解放', enGoal: 'Break 3 Cores (2 Out / 1 In)', cores: 3, innerCores: 1, coreHp: 1, abyssInterval: 0,   timeLimit: 75,  starScore: [8000, 22000, 45000],    initialGems: 54, nebulaHue: 212, ringColor: '#38bdf8', scaleIdx: 0 },
    { id: 2, jaTitle: '磁力星雲',       enTitle: 'Magnet Nebula',   jaGoal: '封印コア 4個（表3・裏1）を解放', enGoal: 'Break 4 Cores (3 Out / 1 In)', cores: 4, innerCores: 1, coreHp: 1, abyssInterval: 0,   timeLimit: 80,  starScore: [14000, 35000, 68000],   initialGems: 56, nebulaHue: 278, ringColor: '#c084fc', scaleIdx: 1 },
    { id: 3, jaTitle: '氷結の月',       enTitle: 'Frozen Moon',     jaGoal: '氷結コア 5個（裏2・HP2）を解放', enGoal: 'Break 5 Frost Cores (2 In)',   cores: 5, innerCores: 2, coreHp: 2, abyssInterval: 0,   timeLimit: 90,  starScore: [30000, 85000, 180000],  initialGems: 58, nebulaHue: 186, ringColor: '#67e8f9', scaleIdx: 2 },
    { id: 4, jaTitle: '虚無の侵食',     enTitle: 'Abyss Invasion',  jaGoal: 'アビス核 4個（裏2）を浄化撃破',  enGoal: 'Purge 4 Abyss Cores (2 In)',   cores: 4, innerCores: 2, coreHp: 2, abyssInterval: 4.5, timeLimit: 90,  starScore: [28000, 75000, 160000],  initialGems: 56, nebulaHue: 325, ringColor: '#fb7185', scaleIdx: 3 },
    { id: 5, jaTitle: '超新星の鍛冶場', enTitle: 'Supernova Forge', jaGoal: '封印コア 6個（裏3）を一掃解放',  enGoal: 'Break 6 Cores (3 In)',         cores: 6, innerCores: 3, coreHp: 2, abyssInterval: 5.5, timeLimit: 95,  starScore: [50000, 150000, 320000], initialGems: 62, nebulaHue: 28,  ringColor: '#fbbf24', scaleIdx: 1 },
    { id: 6, jaTitle: '双極の嵐',       enTitle: 'Bipolar Storm',   jaGoal: 'アビス核 6個（裏3）を浄化撃破',  enGoal: 'Purge 6 Abyss Cores (3 In)',   cores: 6, innerCores: 3, coreHp: 2, abyssInterval: 3.8, timeLimit: 95,  starScore: [45000, 140000, 280000], initialGems: 60, nebulaHue: 152, ringColor: '#34d399', scaleIdx: 2 },
    { id: 7, jaTitle: '紅蓮の要塞',     enTitle: 'Crimson Citadel', jaGoal: '要塞コア 7個（裏3・HP3）を破壊', enGoal: 'Break 7 Fortress Cores (3 In)',cores: 7, innerCores: 3, coreHp: 3, abyssInterval: 4.0, timeLimit: 105, starScore: [80000, 240000, 520000], initialGems: 62, nebulaHue: 350, ringColor: '#f43f5e', scaleIdx: 3 },
    { id: 8, jaTitle: '星核の王冠',     enTitle: 'Crown of Cores',  jaGoal: '全8コア（表4・裏4）解放決戦',    enGoal: 'Liberate All 8 Cores (4 In)',  cores: 8, innerCores: 4, coreHp: 3, abyssInterval: 3.2, timeLimit: 115, starScore: [120000, 360000, 800000],initialGems: 64, nebulaHue: 48,  ringColor: '#fde047', scaleIdx: 0 }
  ];

  function createRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGame(opts) {
    const options = opts || {};
    const rng = options.seed !== undefined ? createRng(options.seed) : Math.random;
    const baseCells = HexMath.buildGoldbergSphere(4); // 150 Hexagons + 12 Pentagon Star Cores = 162

    const cells = baseCells.map(function (c) {
      return Object.assign({}, c, {
        kind: 'empty',  // 'empty' | 'gem' | 'core' | 'abyss'
        color: -1,      // 0..2 for 'gem'
        lv: 0,          // 1..4 for 'gem' (4 = Supernova!)
        hp: 0,          // 1..3 for 'core'
        maxHp: 1,
        isAbyssCore: false,
        innerOnly: false, // true = Inner-Shell Core (requires Dive Inside, Antipode Resonance, or ★4 Supernova!)
        lift: 0,
        flash: 0,
        popAnim: 1,
        magnetGlow: 0,
        slideFrom: null, // [x,y,z] unit vector for smooth spherical slide animation
        slideT: 1
      });
    });

    const events = [];
    function emit(ev) { events.push(ev); }

    const state = {
      screen: 'title',     // 'title' | 'playing' | 'result'
      mode: 'quest',       // 'quest' | 'arcade' | 'zen'
      questIndex: 0,
      questWon: false,
      resultStars: 0,
      resultRank: 'B',
      unlockedPlanet: 1,   // Session progression (1..8)
      planetBestStars: [0, 0, 0, 0, 0, 0, 0, 0],
      bestArcadeScore: 0,
      inside: false,
      insideBlend: 0,
      diveTarget: 0,       // Continuous 0..1 dive depth (0=outside, 1=inside)
      divePulse: 0,        // Visual portal pulse when crossing outside<->inside
      score: 0,
      displayScore: 0,
      timeLeft: 75.0,
      totalCleared: 0,
      totalMerges: 0,
      supernovasFired: 0,
      antipodeHits: 0,
      coresRemaining: 0,
      innerCoresRemaining: 0,
      outerCoresRemaining: 0,
      coresTotal: 0,
      maxChain: 0,
      // Combo Timer (addictive momentum!)
      combo: 0,
      maxCombo: 0,
      comboTimer: 0,
      comboMaxTime: 4.8,
      // Aurora Fever + Super Pa Gauge
      fever: 0,
      feverTimer: 0,
      superPaCharge: 0,    // 0..100 (at 100%, player can trigger SUPER PA pulling same-color gems across the sphere!)
      // Roll & Spawn pacing
      rollAccum: 0,
      spawnTimer: 0,
      abyssTimer: 0,
      occupancy: 0,
      abyssCount: 0,
      // 3D Orientation & Visual feedback
      q: Quat.identity(),
      velX: 0.0024,
      velY: 0.0008,
      camShake: 0,
      blastZoom: 0,        // Subtle FOV punch on Supernova / Antipode / Core Break
      screenFlash: 0,
      flashRgb: [255, 255, 255],
      nebulaHue: 212,
      planetRingColor: '#38bdf8',
      planetScaleIdx: 0,
      slowMoTimer: 0,
      hitStopTimer: 0,     // M1: 48ms tactile impact freeze on Core Break / Antipode / Supernova
      colorAssist: false,  // Accessibility: crisp geometric facet symbols on Ruby/Sapphire/Topaz
      nextStarGap: 0,      // Points needed for next star rank on Result screen ("One-More-Try" hook)
      // Targeting & Charge
      aimCellId: -1,
      chargeTargetId: -1,  // Fingertip / locked cell for Magnet Pull!
      aimGroup: [],
      aimCanBlast: false,
      aimPowerLv: 0,
      mergePreviewPairs: [], // M1: [[idA, idB, lv, color], ...] adjacent mergeable pairs for puzzle readability
      guideDir: null,
      guideKind: 'core',   // 'core' | 'innerCore' | 'abyss' | 'gem'
      guideNeedDive: false,
      charging: false,
      chargeTime: 0,
      chargeReady: false,
      magnetPulled: false,
      // Bounded domino wave queue
      pendingWaves: [],
      currentChain: 0,
      blastLightPos: [0, 0, 1],
      blastLightPower: 0
    };

    function floodSameColor(seedId) {
      const st = cells[seedId];
      if (!st || st.kind !== 'gem') return [];
      const col = st.color;
      const vis = new Set([seedId]);
      const stack = [seedId];
      while (stack.length) {
        const cur = stack.pop();
        const adj = cells[cur].adj;
        for (let i = 0; i < adj.length; i++) {
          const nb = adj[i];
          const nc = cells[nb];
          if (!vis.has(nb) && nc.kind === 'gem' && nc.color === col) {
            vis.add(nb);
            stack.push(nb);
          }
        }
      }
      return Array.from(vis);
    }

    function bfsHops(seedIds, maxHops) {
      const dist = new Map();
      const q = [];
      for (let i = 0; i < seedIds.length; i++) { dist.set(seedIds[i], 0); q.push(seedIds[i]); }
      let head = 0;
      while (head < q.length) {
        const cur = q[head++], d = dist.get(cur);
        if (d >= maxHops) continue;
        const adj = cells[cur].adj;
        for (let i = 0; i < adj.length; i++) {
          const nb = adj[i];
          if (!dist.has(nb)) { dist.set(nb, d + 1); q.push(nb); }
        }
      }
      return Array.from(dist.keys());
    }

    function computeCentroid(ids) {
      if (!ids || ids.length === 0) return [0, 0, 1];
      let sx = 0, sy = 0, sz = 0;
      for (let i = 0; i < ids.length; i++) {
        const n = cells[ids[i]].n;
        sx += n[0]; sy += n[1]; sz += n[2];
      }
      const l = Math.hypot(sx, sy, sz) || 1;
      return [sx / l, sy / l, sz / l];
    }

    function refreshBoardMetrics() {
      let occupied = 0, cores = 0, innerCores = 0, outerCores = 0, abyss = 0;
      const coreIds = [];
      const sameLayerCoreIds = [];
      const superIds = [];
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (c.kind !== 'empty') occupied++;
        if (c.kind === 'core') {
          cores++;
          coreIds.push(i);
          if (c.innerOnly) innerCores++; else outerCores++;
          if (!!c.innerOnly === !!state.inside) sameLayerCoreIds.push(i);
        }
        if (c.kind === 'abyss') abyss++;
        if (c.kind === 'gem' && c.lv >= 3) superIds.push(i);
      }
      state.occupancy = occupied / cells.length;
      state.coresRemaining = cores;
      state.innerCoresRemaining = innerCores;
      state.outerCoresRemaining = outerCores;
      state.abyssCount = abyss;

      // Update directional compass: prioritize cores on current layer, else signal dive switch
      const targetCorePool = sameLayerCoreIds.length > 0 ? sameLayerCoreIds : coreIds;
      state.guideNeedDive = (coreIds.length > 0 && sameLayerCoreIds.length === 0);
      if (targetCorePool.length > 0) {
        const m = Quat.toMat3(state.q);
        let bestId = targetCorePool[0], bestDot = -2;
        for (let i = 0; i < targetCorePool.length; i++) {
          const v = Quat.applyMat3(m, cells[targetCorePool[i]].n);
          const f = state.insideBlend < 0.5 ? v[2] : -v[2];
          if (f > bestDot) { bestDot = f; bestId = targetCorePool[i]; }
        }
        state.guideDir = cells[bestId].n;
        state.guideKind = cells[bestId].innerOnly ? 'innerCore' : (cells[bestId].isAbyssCore ? 'abyss' : 'core');
      } else if (superIds.length > 0) {
        state.guideDir = cells[superIds[0]].n;
        state.guideKind = 'gem';
      } else {
        state.guideDir = null;
      }

      // Anti-deadlock guarantee: if board is crowded (>=72%) and zero blastable gems exist,
      // infuse the front-most gem to Lv2 so the player is never trapped in an unwinnable state!
      if (state.screen === 'playing' && state.occupancy >= 0.72 && state.occupancy < 0.96 && (state.mode !== 'quest' || cores > 0)) {
        let hasBlastable = false;
        for (let i = 0; i < cells.length; i++) {
          if (cells[i].kind === 'gem' && getBlastPreview(i).canBlast) { hasBlastable = true; break; }
        }
        if (!hasBlastable) {
          const m2 = Quat.toMat3(state.q);
          let bestGem = null, bestZ = -2;
          for (let i = 0; i < cells.length; i++) {
            const c = cells[i];
            if (c.kind !== 'gem') continue;
            const vz = Quat.applyMat3(m2, c.n)[2];
            const f = state.insideBlend < 0.5 ? vz : -vz;
            if (f > bestZ) { bestZ = f; bestGem = c; }
          }
          if (bestGem) {
            bestGem.lv = 2;
            bestGem.flash = 1.0;
            bestGem.popAnim = 0.5;
            emit({ type: 'auraRescue', n: bestGem.n });
          }
        }
      }

      // Quest Victory Check: All Sealed/Abyss Cores Liberated!
      if (state.screen === 'playing' && state.mode === 'quest' && state.coresTotal > 0 && cores === 0) {
        finalizeResult(true);
      } else if (state.screen === 'playing' && state.occupancy >= 0.96 && state.mode !== 'zen') {
        finalizeResult(false, 'full');
      }
    }

    function finalizeResult(won, reason) {
      state.screen = 'result';
      state.questWon = !!won;
      state.pendingWaves.length = 0;
      state.charging = false;

      if (state.mode === 'quest') {
        const st = QUEST_STAGES[state.questIndex];
        if (won) {
          // Time bonus on victory!
          const timeBonus = Math.round(state.timeLeft * 120);
          state.score += timeBonus;
          let stars = 1;
          if (state.score >= st.starScore[2]) stars = 3;
          else if (state.score >= st.starScore[1]) stars = 2;
          state.resultStars = stars;
          state.resultRank = stars === 3 ? 'S' : (stars === 2 ? 'A' : 'B');
          state.nextStarGap = stars < 3 ? Math.max(1, st.starScore[stars] - state.score) : 0;
          if (stars > state.planetBestStars[state.questIndex]) {
            state.planetBestStars[state.questIndex] = stars;
          }
          if (state.questIndex + 2 > state.unlockedPlanet) {
            state.unlockedPlanet = Math.min(QUEST_STAGES.length, state.questIndex + 2);
          }
        } else {
          state.resultStars = 0;
          state.resultRank = 'C';
          state.nextStarGap = 0;
        }
      } else if (state.mode === 'arcade') {
        if (state.score > state.bestArcadeScore) state.bestArcadeScore = state.score;
        state.resultStars = state.score >= 35000 ? 3 : (state.score >= 16000 ? 2 : 1);
        state.resultRank = state.resultStars === 3 ? 'S' : (state.resultStars === 2 ? 'A' : 'B');
        const arcTargets = [16000, 35000];
        state.nextStarGap = state.resultStars < 3 ? Math.max(1, arcTargets[state.resultStars - 1] - state.score) : 0;
      }
      emit({ type: 'result', won: won, reason: reason || (won ? 'clear' : 'time') });
    }

    function spawnGems(count, lv2Chance) {
      const empties = [];
      for (let i = 0; i < cells.length; i++) {
        if (cells[i].kind === 'empty') empties.push(i);
      }
      const p2 = lv2Chance || 0.14;
      for (let i = 0; i < count && empties.length > 0; i++) {
        const pickIdx = (rng() * empties.length) | 0;
        const id = empties.splice(pickIdx, 1)[0];
        const c = cells[id];
        c.kind = 'gem';
        c.color = (rng() * COLORS.length) | 0;
        c.lv = rng() < p2 ? 2 : 1;
        c.flash = 0.65;
        c.popAnim = 0.15;
      }
      refreshBoardMetrics();
    }

    function spreadAbyss() {
      const candidates = [];
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (c.kind === 'core' && c.isAbyssCore) {
          for (let j = 0; j < c.adj.length; j++) {
            const nb = cells[c.adj[j]];
            if (nb.kind === 'empty' || (nb.kind === 'gem' && nb.lv === 1)) candidates.push(nb.id);
          }
        } else if (c.kind === 'abyss') {
          for (let j = 0; j < c.adj.length; j++) {
            const nb = cells[c.adj[j]];
            if (nb.kind === 'empty' || (nb.kind === 'gem' && nb.lv === 1)) candidates.push(nb.id);
          }
        }
      }
      if (candidates.length === 0) return;
      const pick = cells[candidates[(rng() * candidates.length) | 0]];
      pick.kind = 'abyss';
      pick.color = -1;
      pick.lv = 0;
      pick.flash = 0.85;
      emit({ type: 'abyssSpread', n: pick.n });
      refreshBoardMetrics();
    }

    function setDiveTarget(depth01) {
      if (!Number.isFinite(depth01)) return;
      const clamped = Math.max(0, Math.min(1, depth01));
      state.diveTarget = clamped;
      const prevInside = state.inside;
      if (!prevInside && clamped >= 0.56) {
        state.inside = true;
      } else if (prevInside && clamped <= 0.44) {
        state.inside = false;
      }
      if (state.inside !== prevInside) {
        state.divePulse = 1.0;
        refreshBoardMetrics();
        emit({ type: 'diveSwitch', inside: state.inside });
      }
    }

    function toggleDive() {
      setDiveTarget(state.inside ? 0 : 1);
    }

    function startSession(mode, questIdx) {
      state.mode = mode || state.mode;
      if (typeof questIdx === 'number' && Number.isFinite(questIdx)) {
        state.questIndex = Math.max(0, Math.min(QUEST_STAGES.length - 1, questIdx | 0));
      }
      const st = QUEST_STAGES[state.questIndex];

      state.screen = 'playing';
      state.questWon = false;
      state.resultStars = 0;
      state.resultRank = 'B';
      state.score = 0;
      state.displayScore = 0;
      state.timeLeft = state.mode === 'quest' ? st.timeLimit : 60.0;
      state.totalCleared = 0;
      state.totalMerges = 0;
      state.supernovasFired = 0;
      state.antipodeHits = 0;
      state.maxChain = 0;
      state.combo = 0;
      state.maxCombo = 0;
      state.comboTimer = 0;
      state.fever = 0;
      state.feverTimer = 0;
      state.superPaCharge = 0;
      state.rollAccum = 0;
      state.spawnTimer = 0;
      state.abyssTimer = 0;
      state.pendingWaves.length = 0;
      state.currentChain = 0;
      state.charging = false;
      state.chargeTime = 0;
      state.chargeReady = false;
      state.magnetPulled = false;
      state.chargeTargetId = -1;
      state.camShake = 0;
      state.screenFlash = 0;
      state.slowMoTimer = 0;
      state.blastLightPower = 0;
      state.inside = false;
      state.diveTarget = 0;
      state.divePulse = 0;

      // Apply per-planet visual & audio theme (Arcade/Zen default to cosmic cyan)
      if (state.mode === 'quest') {
        state.nebulaHue = st.nebulaHue;
        state.planetRingColor = st.ringColor;
        state.planetScaleIdx = st.scaleIdx;
      } else if (state.mode === 'arcade') {
        state.nebulaHue = 222;
        state.planetRingColor = '#38bdf8';
        state.planetScaleIdx = 0;
      } else {
        state.nebulaHue = 192;
        state.planetRingColor = '#67e8f9';
        state.planetScaleIdx = 2;
      }

      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        c.kind = 'empty';
        c.color = -1;
        c.lv = 0;
        c.hp = 0;
        c.maxHp = 1;
        c.isAbyssCore = false;
        c.innerOnly = false;
        c.lift = 0;
        c.flash = 0;
        c.popAnim = 1;
        c.magnetGlow = 0;
        c.slideFrom = null;
        c.slideT = 1;
      }

      // Place Sealed / Abyss Cores on symmetric Pentagon vertices in Quest (last innerCores are Inner-Shell Cores!)
      const pents = cells.filter(function (c) { return c.isPent; });
      const m = Quat.toMat3(state.q);
      pents.sort(function (a, b) {
        const za = Quat.applyMat3(m, a.n)[2];
        const zb = Quat.applyMat3(m, b.n)[2];
        return Math.abs(zb) - Math.abs(za);
      });

      if (state.mode === 'quest') {
        state.coresTotal = st.cores;
        const innerCount = Math.min(st.cores, st.innerCores || 0);
        const outerCount = st.cores - innerCount;
        for (let i = 0; i < st.cores && i < pents.length; i++) {
          const p = pents[i];
          p.kind = 'core';
          p.hp = st.coreHp;
          p.maxHp = st.coreHp;
          p.isAbyssCore = st.abyssInterval > 0;
          p.innerOnly = i >= outerCount;
          if (p.isAbyssCore) {
            const nb = cells[p.adj[0]];
            nb.kind = 'abyss';
          }
        }
      } else {
        state.coresTotal = 0;
      }

      // Spawn initial gems (enough space to roll & merge smoothly!)
      const initCount = state.mode === 'quest' ? st.initialGems : 56;
      spawnGems(initCount, 0.22);

      // Guarantee an immediate welcoming Lv2 + matching neighbor cluster facing the player!
      let frontId = -1, bestDot = -2;
      for (let i = 0; i < cells.length; i++) {
        if (cells[i].kind === 'core') continue;
        const v = Quat.applyMat3(m, cells[i].n);
        const f = state.inside ? -v[2] : v[2];
        if (f > bestDot) { bestDot = f; frontId = i; }
      }
      if (frontId >= 0) {
        const fc = cells[frontId];
        fc.kind = 'gem'; fc.color = 1; fc.lv = 2;
        let placed = 0;
        for (let i = 0; i < fc.adj.length && placed < 2; i++) {
          const nb = cells[fc.adj[i]];
          if (nb.kind !== 'core') {
            nb.kind = 'gem'; nb.color = 1; nb.lv = 1;
            placed++;
          }
        }
      }

      refreshBoardMetrics();
      emit({ type: 'reset', mode: state.mode, scaleIdx: state.planetScaleIdx });
    }

    // CORE MECHANIC 1: Spin Sphere -> Gems Smoothly Slide & Merge (Lv1->Lv2->Lv3->★4 Supernova!)
    function stepOrbitRoll(worldDir) {
      if (state.screen !== 'playing') return { moved: 0, merges: 0, bestLv: 0 };
      const m = Quat.toMat3(state.q);
      const localDir = Quat.applyMat3T(m, worldDir);
      const len = Math.hypot(localDir[0], localDir[1], localDir[2]) || 1;
      localDir[0] /= len; localDir[1] /= len; localDir[2] /= len;

      const gems = [];
      for (let i = 0; i < cells.length; i++) {
        if (cells[i].kind === 'gem') gems.push(cells[i]);
      }
      gems.sort(function (a, b) {
        const da = a.n[0] * localDir[0] + a.n[1] * localDir[1] + a.n[2] * localDir[2];
        const db = b.n[0] * localDir[0] + b.n[1] * localDir[1] + b.n[2] * localDir[2];
        return db - da;
      });

      let moved = 0, merges = 0, bestLv = 0;
      const mergedSet = new Set();

      // Pass A: Momentum Merge — adjacent matching gems aligned with spin fuse crisply (vital on a wall-less sphere!)
      for (let i = 0; i < gems.length; i++) {
        const c = gems[i];
        if (c.kind !== 'gem' || c.lv >= 4 || mergedSet.has(c.id)) continue;
        let targetNb = null, bestAlign = 0.12;
        for (let j = 0; j < c.adj.length; j++) {
          const nb = cells[c.adj[j]];
          if (nb.kind !== 'gem' || mergedSet.has(nb.id) || nb.color !== c.color || nb.lv !== c.lv) continue;
          const dx = nb.n[0] - c.n[0], dy = nb.n[1] - c.n[1], dz = nb.n[2] - c.n[2];
          const dl = Math.hypot(dx, dy, dz) || 1;
          const align = (dx * localDir[0] + dy * localDir[1] + dz * localDir[2]) / dl;
          if (align > bestAlign) { bestAlign = align; targetNb = nb; }
        }
        if (targetNb) {
          targetNb.lv = Math.min(4, targetNb.lv + 1);
          targetNb.flash = 1.0;
          targetNb.popAnim = 0.55;
          targetNb.slideFrom = [c.n[0], c.n[1], c.n[2]];
          targetNb.slideT = 0;
          c.kind = 'empty'; c.color = -1; c.lv = 0; c.slideFrom = null; c.slideT = 1;
          mergedSet.add(targetNb.id);
          merges++;
          state.totalMerges++;
          if (targetNb.lv > bestLv) bestLv = targetNb.lv;
          const pts = targetNb.lv * targetNb.lv * 75 * (state.feverTimer > 0 ? 2 : 1);
          state.score += pts;
          state.superPaCharge = Math.min(100, state.superPaCharge + targetNb.lv * 2.2);
          emit({ type: 'merge', from: c.n, to: targetNb.n, lv: targetNb.lv, color: targetNb.color, pts: pts });
        }
      }

      // Pass B: Spherical Slide — unmerged gems smoothly glide forward along spin into empty hexes
      for (let i = 0; i < gems.length; i++) {
        const c = gems[i];
        if (c.kind !== 'gem' || mergedSet.has(c.id)) continue;
        let bestNb = null, bestScore = 0.12;
        for (let j = 0; j < c.adj.length; j++) {
          const nb = cells[c.adj[j]];
          if (nb.kind !== 'empty') continue;
          const dx = nb.n[0] - c.n[0], dy = nb.n[1] - c.n[1], dz = nb.n[2] - c.n[2];
          const dl = Math.hypot(dx, dy, dz) || 1;
          const align = (dx * localDir[0] + dy * localDir[1] + dz * localDir[2]) / dl;
          if (align > bestScore) { bestScore = align; bestNb = nb; }
        }
        if (bestNb) {
          bestNb.kind = 'gem'; bestNb.color = c.color; bestNb.lv = c.lv; bestNb.flash = 0.18; bestNb.popAnim = 1;
          bestNb.slideFrom = [c.n[0], c.n[1], c.n[2]];
          bestNb.slideT = 0;
          c.kind = 'empty'; c.color = -1; c.lv = 0; c.slideFrom = null; c.slideT = 1;
          moved++;
        }
      }

      if (merges > 0) {
        state.camShake = Math.min(0.35, state.camShake + bestLv * 0.05);
      }
      if (moved > 0 || merges > 0) {
        emit({ type: 'rollSummary', moved: moved, merges: merges, bestLv: bestLv });
        refreshBoardMetrics();
      }
      return { moved: moved, merges: merges, bestLv: bestLv };
    }

    // CORE MECHANIC 2: Hold ("グー / 閉眼 / 指先長押し") Magnet Pull-in & Instant Merge!
    function performMagnetPull(targetCellId) {
      if (state.screen !== 'playing') return 0;
      const target = cells[targetCellId];
      if (!target || target.kind !== 'gem') return 0;
      const col = target.color;
      const cluster = floodSameColor(targetCellId);
      const clSet = new Set(cluster);

      const ring1 = [];
      const ring1Set = new Set();
      for (let i = 0; i < cluster.length; i++) {
        const adj = cells[cluster[i]].adj;
        for (let j = 0; j < adj.length; j++) {
          const nb = adj[j];
          if (!clSet.has(nb) && !ring1Set.has(nb)) { ring1Set.add(nb); ring1.push(nb); }
        }
      }

      let pulled = 0;
      const usedDonors = new Set();
      for (let i = 0; i < ring1.length && pulled < 2; i++) {
        const slot = cells[ring1[i]];
        if (slot.kind !== 'empty' && !(slot.kind === 'gem' && slot.lv === 1)) continue;
        for (let j = 0; j < slot.adj.length; j++) {
          const did = slot.adj[j];
          const donor = cells[did];
          if (!clSet.has(did) && !ring1Set.has(did) && !usedDonors.has(did) && donor.kind === 'gem' && donor.color === col) {
            if (slot.kind === 'empty') {
              slot.kind = 'gem'; slot.color = donor.color; slot.lv = donor.lv;
              donor.kind = 'empty'; donor.color = -1; donor.lv = 0;
            } else {
              const tmpC = slot.color, tmpL = slot.lv;
              slot.color = donor.color; slot.lv = donor.lv;
              donor.color = tmpC; donor.lv = tmpL;
              donor.slideFrom = [slot.n[0], slot.n[1], slot.n[2]]; donor.slideT = 0;
            }
            slot.slideFrom = [donor.n[0], donor.n[1], donor.n[2]];
            slot.slideT = 0;
            slot.flash = 0.95; slot.magnetGlow = 1.0;
            usedDonors.add(did);
            pulled++;
            emit({ type: 'magnet', from: donor.n, to: slot.n, color: col });
            break;
          }
        }
      }

      for (let i = 0; i < target.adj.length; i++) {
        const nb = cells[target.adj[i]];
        if (nb.kind === 'gem' && nb.color === col && nb.lv === target.lv && target.lv < 4) {
          target.lv++;
          target.flash = 1.0;
          target.slideFrom = [nb.n[0], nb.n[1], nb.n[2]];
          target.slideT = 0;
          nb.kind = 'empty'; nb.color = -1; nb.lv = 0; nb.slideFrom = null; nb.slideT = 1;
          pulled++;
          state.totalMerges++;
          emit({ type: 'merge', from: nb.n, to: target.n, lv: target.lv, color: col, pts: target.lv * 120 });
          break;
        }
      }

      if (pulled > 0) refreshBoardMetrics();
      return pulled;
    }

    // SUPER PA SPECIAL: Clears all gems of the most abundant color + strikes up to 2 cores (never wipes entire stage!)
    function triggerSuperPa(nowMs) {
      if (state.screen !== 'playing' || state.superPaCharge < 100) return false;

      const counts = [0, 0, 0];
      for (let i = 0; i < cells.length; i++) {
        if (cells[i].kind === 'gem') counts[cells[i].color]++;
      }
      let bestCol = 0;
      if (counts[1] > counts[bestCol]) bestCol = 1;
      if (counts[2] > counts[bestCol]) bestCol = 2;

      const targets = [];
      for (let i = 0; i < cells.length; i++) {
        if (cells[i].kind === 'gem' && cells[i].color === bestCol) targets.push(i);
      }
      if (targets.length === 0) return false;

      // Consume gauge ONLY after confirming valid targets exist
      state.superPaCharge = 0;

      const coreIds = [];
      for (let i = 0; i < cells.length; i++) if (cells[i].kind === 'core') coreIds.push(i);

      state.currentChain = 0;
      executeWave({
        gemIds: targets,
        color: bestCol,
        maxLv: 3,
        waveIndex: 1,
        isMagic: true,
        isSuperPa: true,
        extraCoreIds: coreIds.slice(0, 2),
        canDomino: false
      }, nowMs || 0);
      return true;
    }

    // CORE MECHANIC 3: Blast ("パー / 開眼 / Tap") -> Combo Momentum + Color-Shift Domino Chains + Supernova Planet Slash!
    function getBlastPreview(cellId) {
      if (cellId < 0 || !cells[cellId] || cells[cellId].kind !== 'gem') {
        return { ids: [], canBlast: false, maxLv: 0, color: -1 };
      }
      const cl = floodSameColor(cellId);
      let maxLv = 1;
      for (let i = 0; i < cl.length; i++) {
        if (cells[cl[i]].lv > maxLv) maxLv = cells[cl[i]].lv;
      }
      const minNeed = state.feverTimer > 0 ? 2 : 3;
      const canBlast = maxLv >= 2 || cl.length >= minNeed;
      return { ids: cl, canBlast: canBlast, maxLv: maxLv, color: cells[cellId].color };
    }

    function triggerBlast(targetCellId, isMagicCharged, nowMs) {
      if (state.screen !== 'playing') return false;
      const now = nowMs !== undefined ? nowMs : 0;
      const prev = getBlastPreview(targetCellId);
      if (!prev.canBlast) {
        if (targetCellId >= 0 && cells[targetCellId]) cells[targetCellId].flash = 0.45;
        return false;
      }

      state.currentChain = 0;
      executeWave({
        gemIds: prev.ids,
        color: prev.color,
        maxLv: prev.maxLv,
        waveIndex: 1,
        isMagic: !!isMagicCharged,
        isSuperPa: false,
        canDomino: prev.maxLv >= 2 || !!isMagicCharged || state.feverTimer > 0 || prev.ids.length >= 5
      }, now);
      return true;
    }

    function executeWave(wave, now) {
      const aliveGems = wave.gemIds.filter(function (id) { return cells[id].kind === 'gem'; });
      if (aliveGems.length === 0) return;

      const powerLv = wave.isSuperPa ? 3 : Math.min(4, wave.maxLv + (state.feverTimer > 0 && wave.waveIndex === 1 ? 1 : 0));
      const isSupernova = powerLv >= 4 || wave.isSuperPa;
      if (isSupernova && wave.waveIndex === 1) {
        if (!wave.isSuperPa) state.supernovasFired++;
        state.slowMoTimer = 0.24;
      }

      // Scoped splash: SuperPa clears all gems of 1 color cleanly (0-hop splash) + strikes its 2 target cores;
      // Earned ★4 Supernova blasts 2-hop radius + antipode beam!
      const splashHops = wave.isSuperPa ? 0 : (powerLv >= 4 ? 2 : (powerLv === 3 ? 2 : (powerLv === 2 ? 1 : 0)));
      const blastGemSet = new Set(aliveGems);
      const purgedAbyss = [];
      const damagedCores = new Set(wave.extraCoreIds || []);

      const checkRing = wave.isSuperPa ? aliveGems : bfsHops(aliveGems, Math.max(1, splashHops));
      const splashSet = new Set(splashHops > 0 ? bfsHops(aliveGems, splashHops) : aliveGems);

      for (let i = 0; i < checkRing.length; i++) {
        const id = checkRing[i];
        const c = cells[id];
        if (c.kind === 'core' && !wave.isSuperPa) {
          damagedCores.add(id);
        } else if (c.kind === 'abyss') {
          purgedAbyss.push(id);
        } else if (c.kind === 'gem' && splashSet.has(id)) {
          blastGemSet.add(id);
        }
      }

      // Earned ★4 Supernova OR Lv3 Magic/Dive Charge triggers Antipode Core Resonance Beam!
      let antipodePair = null;
      const antipodeCores = new Set();
      const canAntipode = !wave.isSuperPa && aliveGems.length > 0 && (powerLv >= 4 || (powerLv >= 3 && (wave.isMagic || state.inside)));
      if (canAntipode) {
        const originId = aliveGems[0];
        const oppId = cells[originId].antipodeId;
        if (oppId >= 0) {
          antipodePair = [originId, oppId];
          state.antipodeHits++;
          const oppZone = bfsHops([oppId], powerLv >= 4 ? 1 : 0);
          for (let i = 0; i < oppZone.length; i++) {
            const oc = cells[oppZone[i]];
            if (oc.kind === 'gem') blastGemSet.add(oc.id);
            else if (oc.kind === 'abyss') purgedAbyss.push(oc.id);
            else if (oc.kind === 'core') { damagedCores.add(oc.id); antipodeCores.add(oc.id); }
          }
          // For Lv3 Antipode Resonance, also resonate any adjacent core or matching gems at the opposite pole
          if (powerLv === 3) {
            const oppAdj = cells[oppId].adj;
            for (let i = 0; i < oppAdj.length; i++) {
              const ac = cells[oppAdj[i]];
              if (ac.kind === 'core') { damagedCores.add(ac.id); antipodeCores.add(ac.id); }
              else if (ac.kind === 'gem' && ac.color === wave.color) blastGemSet.add(ac.id);
            }
          }
        }
      }

      // Apply balanced core damage with Inner-Shell Core ("裏コア") phase-shield & Dive Crit rules:
      // - Outer blasts (Lv1-3) reflect off Inner Cores unless Inside, Antipode Piercing, SuperPa, or ★4 Supernova!
      // - Striking an Inner Core from Inside deals +1 Dive Crit bonus damage!
      const baseCoreDmg = wave.isSuperPa ? 1 : (powerLv >= 3 ? 2 : 1);
      const brokenCores = [];
      const shieldedCores = [];
      let diveCritHit = false;
      damagedCores.forEach(function (cid) {
        const core = cells[cid];
        if (core.kind !== 'core') return;
        const pierced = wave.isSuperPa || powerLv >= 4 || antipodeCores.has(cid);
        if (core.innerOnly && !state.inside && !pierced) {
          core.flash = 0.7;
          shieldedCores.push(cid);
          return;
        }
        const isDiveCrit = core.innerOnly && state.inside;
        if (isDiveCrit) diveCritHit = true;
        const dmg = baseCoreDmg + (isDiveCrit ? 1 : 0);
        core.hp = Math.max(0, core.hp - dmg);
        core.flash = 1.0;
        if (core.hp <= 0) {
          core.kind = 'empty';
          core.isAbyssCore = false;
          core.innerOnly = false;
          brokenCores.push(cid);
        }
      });

      if (shieldedCores.length > 0) {
        emit({ type: 'coreShielded', ids: shieldedCores, n: cells[shieldedCores[0]].n });
      }

      // Purge Abyss tiles!
      for (let i = 0; i < purgedAbyss.length; i++) {
        const ac = cells[purgedAbyss[i]];
        ac.kind = 'empty';
        ac.flash = 1.0;
      }

      // Clear blasted gems & tally level sum
      const clearedIds = Array.from(blastGemSet);
      let lvSum = 0;
      for (let i = 0; i < clearedIds.length; i++) {
        const gc = cells[clearedIds[i]];
        lvSum += gc.lv;
        gc.kind = 'empty';
        gc.color = -1;
        gc.lv = 0;
        gc.slideFrom = null;
        gc.slideT = 1;
      }

      // Update Combo Momentum (resets 4.8s timer on every blast!)
      state.combo++;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.comboTimer = state.comboMaxTime;

      state.currentChain = Math.max(state.currentChain, wave.waveIndex);
      if (state.currentChain > state.maxChain) state.maxChain = state.currentChain;
      state.totalCleared += clearedIds.length;

      // Score: exponential reward for High-Lv merges + Combo multiplier + Chain + Core breaks + Dive Crit!
      const comboMult = Math.min(8.0, 1 + (state.combo - 1) * 0.45);
      const chainMult = 1 + (wave.waveIndex - 1) * 0.9;
      const feverMult = state.feverTimer > 0 ? 2.0 : 1.0;
      const diveMult = diveCritHit ? 1.5 : 1.0;
      const lvBonus = isSupernova ? 6500 : (powerLv === 3 ? 1800 : (powerLv === 2 ? 420 : 0));
      const antipodeBonus = antipodePair ? 1200 : 0;
      const pts = Math.round(
        (clearedIds.length * 65 + lvSum * 55 + lvBonus + antipodeBonus + purgedAbyss.length * 160 + brokenCores.length * 1500)
        * comboMult * chainMult * feverMult * diveMult * (wave.isMagic ? 1.3 : 1.0)
      );
      state.score += pts;

      // Fill Aurora Fever & Super Pa Gauges
      if (state.feverTimer <= 0) {
        state.fever = Math.min(100, state.fever + clearedIds.length * 3.0 + brokenCores.length * 18 + (wave.waveIndex > 1 ? 10 : 0));
        if (state.fever >= 100) {
          state.fever = 100;
          state.feverTimer = 12.0;
          state.screenFlash = 0.65;
          state.flashRgb = [253, 224, 71];
          emit({ type: 'fever', n: computeCentroid(clearedIds) });
        }
      }
      if (!wave.isSuperPa) {
        state.superPaCharge = Math.min(100, state.superPaCharge + clearedIds.length * 2.2 + brokenCores.length * 14);
      }

      // Time Bonus in Arcade & Quest for big moments!
      let timeBonus = 0;
      if (state.mode === 'arcade' || state.mode === 'quest') {
        if (isSupernova) timeBonus = 3.5;
        else if (brokenCores.length > 0) timeBonus = 2.5;
        else if (wave.waveIndex >= 3 || powerLv === 3) timeBonus = 2.0;
        if (timeBonus > 0) state.timeLeft = Math.min(120, state.timeLeft + timeBonus);
      }

      const cent = computeCentroid(clearedIds);
      const colObj = COLORS[wave.color] || COLORS[1];
      state.nebulaHue = (state.nebulaHue + 18) % 360;
      state.camShake = Math.min(1.0, state.camShake + (isSupernova ? 0.85 : (powerLv >= 3 || brokenCores.length ? 0.55 : 0.24)));
      state.blastZoom = Math.min(1.0, state.blastZoom + (isSupernova ? 0.95 : (antipodePair || brokenCores.length ? 0.65 : (powerLv >= 3 ? 0.45 : 0.16))));
      if (isSupernova || antipodePair || brokenCores.length > 0) {
        state.hitStopTimer = Math.max(state.hitStopTimer, isSupernova ? 0.052 : 0.042);
      }
      state.screenFlash = Math.max(state.screenFlash, isSupernova ? 0.72 : (powerLv >= 3 ? 0.42 : 0.16));
      state.flashRgb = isSupernova || brokenCores.length ? [255, 238, 150] : colObj.rgb255;
      state.blastLightPos = cent;
      state.blastLightPower = isSupernova ? 2.0 : (powerLv >= 3 ? 1.4 : 0.9);

      emit({
        type: 'wave',
        waveIndex: wave.waveIndex,
        combo: state.combo,
        clearedIds: clearedIds,
        brokenCores: brokenCores,
        purgedAbyss: purgedAbyss,
        antipodePair: antipodePair,
        diveCritHit: diveCritHit,
        powerLv: powerLv,
        isSupernova: isSupernova,
        isSuperPa: !!wave.isSuperPa,
        color: wave.color,
        centroid: cent,
        points: pts,
        timeBonus: timeBonus
      });

      // Check if Quest victory is already achieved BEFORE queueing further domino waves or spawning gems!
      let coresLeftNow = 0;
      for (let i = 0; i < cells.length; i++) if (cells[i].kind === 'core') coresLeftNow++;
      const questJustWon = (state.mode === 'quest' && state.coresTotal > 0 && coresLeftNow === 0);

      // BOUNDED COLOR-SHIFT DOMINO CHAIN (max 4 waves, zero infinite loops!):
      // Adjacent gems of the next cyclic color resonate & chain-detonate!
      if (!questJustWon && wave.canDomino && wave.waveIndex < 4) {
        const nextCol = (wave.color + 1) % COLORS.length;
        const borderSeeds = new Set();
        const outerRing = bfsHops(clearedIds, 1);
        for (let i = 0; i < outerRing.length; i++) {
          const nc = cells[outerRing[i]];
          if (nc.kind === 'gem' && nc.color === nextCol) borderSeeds.add(nc.id);
        }
        const nextGemSet = new Set();
        let nextMaxLv = 1;
        borderSeeds.forEach(function (sid) {
          if (nextGemSet.has(sid)) return;
          const cl = floodSameColor(sid);
          let clLv = 1;
          for (let j = 0; j < cl.length; j++) if (cells[cl[j]].lv > clLv) clLv = cells[cl[j]].lv;
          if (cl.length >= 2 || clLv >= 2) {
            for (let j = 0; j < cl.length; j++) {
              nextGemSet.add(cl[j]);
              cells[cl[j]].flash = 0.9;
            }
            if (clLv > nextMaxLv) nextMaxLv = clLv;
          }
        });
        if (nextGemSet.size >= 2) {
          const nextArr = Array.from(nextGemSet);
          emit({ type: 'telegraph', from: cent, to: cells[nextArr[0]].n, color: nextCol });
          state.pendingWaves.push({
            triggerAt: now + 220,
            gemIds: nextArr,
            color: nextCol,
            maxLv: nextMaxLv,
            waveIndex: wave.waveIndex + 1,
            isMagic: wave.isMagic,
            isSuperPa: false,
            canDomino: wave.waveIndex + 1 < 4
          });
        }
      }

      // Immediately replenish a few fresh gems if sphere became very sparse so momentum never stalls!
      if (!questJustWon) {
        let remainGems = 0;
        for (let i = 0; i < cells.length; i++) if (cells[i].kind === 'gem') remainGems++;
        if (remainGems < 28) spawnGems(14, 0.25);
      }

      refreshBoardMetrics();
    }

    // M1: 1:1 Direct Analog Drag (zero lag / zero overshoot while finger holds sphere!)
    function applyDirectDrag(dxRad, dyRad) {
      if (state.screen !== 'playing' || !Number.isFinite(dxRad) || !Number.isFinite(dyRad)) return;
      const cx = Math.max(-0.45, Math.min(0.45, dxRad));
      const cy = Math.max(-0.45, Math.min(0.45, dyRad));
      const mag = Math.hypot(cx, cy);
      if (mag < 0.0001) return;
      const sign = state.insideBlend > 0.5 ? -1 : 1;
      const qYaw = Quat.fromAxisAngle(0, 1, 0, cx * sign);
      const qPitch = Quat.fromAxisAngle(1, 0, 0, cy * sign);
      const nextQ = Quat.norm(Quat.mul(qPitch, Quat.mul(qYaw, state.q)));
      state.q = (Number.isFinite(nextQ[0]) && Number.isFinite(nextQ[3])) ? nextQ : Quat.identity();
      // Suppress residual inertia while finger directly controls the sphere
      state.velX = 0;
      state.velY = 0;
      state.rollAccum += mag;
      if (state.rollAccum >= 0.095) {
        state.rollAccum = 0;
        const dir = [-cx, cy, 0];
        if (Math.hypot(dir[0], dir[1]) > 0.001) stepOrbitRoll(dir);
      }
    }

    function computeMergePreviews() {
      if (state.screen !== 'playing') { state.mergePreviewPairs = []; return; }
      const m = Quat.toMat3(state.q);
      const pairs = [];
      for (let i = 0; i < cells.length && pairs.length < 10; i++) {
        const a = cells[i];
        if (a.kind !== 'gem' || a.lv >= 4) continue;
        const va = Quat.applyMat3(m, a.n);
        if ((state.insideBlend < 0.5 ? va[2] : -va[2]) < 0.25) continue;
        for (let j = 0; j < a.adj.length; j++) {
          const nbId = a.adj[j];
          if (nbId <= a.id) continue;
          const b = cells[nbId];
          if (b.kind === 'gem' && b.color === a.color && b.lv === a.lv) {
            pairs.push([a.id, b.id, a.lv, a.color]);
            if (pairs.length >= 10) break;
          }
        }
      }
      // Prioritize higher-level merge opportunities (Lv3->★4, Lv2->Lv3)
      pairs.sort(function (p1, p2) { return p2[2] - p1[2]; });
      state.mergePreviewPairs = pairs.slice(0, 6);
    }

    function step(dt, nowMs) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      const safeDt = Math.min(0.1, dt);

      // M1: 48ms Tactile Hit-Stop Freeze (suspends motion briefly for unmistakable impact weight!)
      if (state.hitStopTimer > 0) {
        state.hitStopTimer = Math.max(0, state.hitStopTimer - safeDt);
        state.displayScore += (state.score - state.displayScore) * Math.min(1, safeDt * 14);
        return;
      }

      const effDt = state.slowMoTimer > 0 ? safeDt * 0.35 : safeDt;
      if (state.slowMoTimer > 0) state.slowMoTimer = Math.max(0, state.slowMoTimer - safeDt);

      const targetBlend = Number.isFinite(state.diveTarget) ? state.diveTarget : 0;
      state.insideBlend += (targetBlend - state.insideBlend) * Math.min(1, safeDt * 8.5);
      if (state.divePulse > 0) state.divePulse = Math.max(0, state.divePulse - safeDt * 2.2);

      // Sanitize velocities against buggy OEM orientation sensors (NaN / Infinity)
      if (!Number.isFinite(state.velX)) state.velX = 0;
      if (!Number.isFinite(state.velY)) state.velY = 0;
      state.velX = Math.max(-0.35, Math.min(0.35, state.velX));
      state.velY = Math.max(-0.35, Math.min(0.35, state.velY));

      const speed = Math.hypot(state.velX, state.velY);
      if (speed > 0.00006) {
        const sign = state.insideBlend > 0.5 ? -1 : 1;
        const qYaw = Quat.fromAxisAngle(0, 1, 0, state.velX * sign);
        const qPitch = Quat.fromAxisAngle(1, 0, 0, state.velY * sign);
        const nextQ = Quat.norm(Quat.mul(qPitch, Quat.mul(qYaw, state.q)));
        state.q = (Number.isFinite(nextQ[0]) && Number.isFinite(nextQ[3])) ? nextQ : Quat.identity();
      }

      // SPINNING ROLLS & MERGES GEMS ON THE SPHERE (true inertia: gems smoothly glide across the curved surface!)
      if (state.screen === 'playing' && speed > 0.006) {
        state.rollAccum += speed;
        if (state.rollAccum >= 0.095) {
          state.rollAccum = 0;
          const dir = [-state.velX, state.velY, 0];
          if (Math.hypot(dir[0], dir[1]) > 0.001) stepOrbitRoll(dir);
        }
        // Intuitive "Spin-to-Smash": during Aurora Fever (or fast flick over ★4 Supernova),
        // simply spinning gems through the center lens shatters them automatically!
        if (state.aimCellId >= 0 && state.pendingWaves.length === 0) {
          const prevSpin = getBlastPreview(state.aimCellId);
          if (prevSpin.canBlast && (state.feverTimer > 0 || (speed > 0.048 && prevSpin.maxLv >= 4))) {
            triggerBlast(state.aimCellId, false, nowMs);
          }
        }
      }

      const damp = state.screen === 'title' ? 1.0 : Math.pow(0.055, safeDt);
      state.velX *= damp;
      state.velY *= damp;
      if (state.screen === 'title') {
        state.velX = 0.0032;
        state.velY = 0.0009;
      }

      // Trigger pending domino waves
      for (let i = state.pendingWaves.length - 1; i >= 0; i--) {
        if (nowMs >= state.pendingWaves[i].triggerAt) {
          const w = state.pendingWaves.splice(i, 1)[0];
          executeWave(w, nowMs);
        }
      }

      // Periodic gem spawns & Abyss spread during play
      if (state.screen === 'playing') {
        state.spawnTimer += effDt;
        const spawnInterval = state.occupancy < 0.35 ? 1.8 : 2.9;
        if (state.spawnTimer >= spawnInterval) {
          state.spawnTimer = 0;
          spawnGems(state.occupancy < 0.35 ? 4 : 2, state.feverTimer > 0 ? 0.32 : 0.16);
        }

        if (state.mode === 'quest') {
          const abInt = QUEST_STAGES[state.questIndex].abyssInterval;
          if (abInt > 0) {
            state.abyssTimer += effDt;
            if (state.abyssTimer >= abInt) {
              state.abyssTimer = 0;
              spreadAbyss();
            }
          }
        }
      }

      // Combo Timer decay
      if (state.comboTimer > 0) {
        state.comboTimer = Math.max(0, state.comboTimer - effDt);
        if (state.comboTimer === 0) state.combo = 0;
      }

      // Cell visual animations (including smooth spherical slide interpolation!)
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (c.flash > 0) c.flash = Math.max(0, c.flash - safeDt * 2.6);
        if (c.magnetGlow > 0) c.magnetGlow = Math.max(0, c.magnetGlow - safeDt * 2.2);
        if (c.popAnim < 1) c.popAnim = Math.min(1, c.popAnim + safeDt * 4.5);
        if (c.slideT < 1) {
          c.slideT = Math.min(1, c.slideT + safeDt * 7.5);
          if (c.slideT >= 1) c.slideFrom = null;
        }
      }

      // Aim preview (prioritize fingertip chargeTargetId while charging!)
      if (state.screen === 'playing') {
        const previewId = (state.charging && state.chargeTargetId >= 0) ? state.chargeTargetId : state.aimCellId;
        const prev = getBlastPreview(previewId);
        state.aimGroup = prev.ids;
        state.aimCanBlast = prev.canBlast;
        state.aimPowerLv = prev.maxLv;
      } else {
        state.aimGroup = [];
        state.aimCanBlast = false;
        state.aimPowerLv = 0;
      }
      computeMergePreviews();
      const aimSet = new Set(state.aimGroup);
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        c.lift += ((aimSet.has(c.id) ? 1 : 0) - c.lift) * Math.min(1, safeDt * 14);
      }

      // Hold Charge -> Fingertip Super Magnet Pull at 0.26s!
      if (state.charging && state.screen === 'playing') {
        const prevT = state.chargeTime;
        state.chargeTime += safeDt;
        if (prevT < 0.11 && state.chargeTime >= 0.11) emit({ type: 'chargeTick', p: 0.4 });
        if (!state.chargeReady && state.chargeTime >= 0.26) {
          state.chargeReady = true;
          emit({ type: 'chargeReady' });
          const magTarget = state.chargeTargetId >= 0 ? state.chargeTargetId : state.aimCellId;
          if (!state.magnetPulled && magTarget >= 0) {
            state.magnetPulled = true;
            performMagnetPull(magTarget);
          }
        }
      }

      // Fever & Countdown Timer
      if (state.feverTimer > 0) {
        state.feverTimer = Math.max(0, state.feverTimer - effDt);
        if (state.feverTimer === 0) state.fever = 0;
      }
      if (state.screen === 'playing' && (state.mode === 'arcade' || state.mode === 'quest')) {
        state.timeLeft = Math.max(0, state.timeLeft - effDt);
        if (state.timeLeft <= 0) {
          finalizeResult(false, 'time');
        }
      }

      state.displayScore += (state.score - state.displayScore) * Math.min(1, safeDt * 14);
      state.camShake = Math.max(0, state.camShake - safeDt * 2.4);
      state.blastZoom = Math.max(0, state.blastZoom - safeDt * 3.8);
      state.screenFlash = Math.max(0, state.screenFlash - safeDt * 2.8);
      state.blastLightPower = Math.max(0, state.blastLightPower - safeDt * 2.2);
    }

    function drainEvents() {
      if (events.length === 0) return [];
      return events.splice(0, events.length);
    }

    startSession('quest', 0);
    state.screen = 'title';

    return {
      COLORS: COLORS,
      QUEST_STAGES: QUEST_STAGES,
      cells: cells,
      state: state,
      startSession: startSession,
      setDiveTarget: setDiveTarget,
      toggleDive: toggleDive,
      applyDirectDrag: applyDirectDrag,
      stepOrbitRoll: stepOrbitRoll,
      performMagnetPull: performMagnetPull,
      getBlastPreview: getBlastPreview,
      triggerBlast: triggerBlast,
      triggerSuperPa: triggerSuperPa,
      step: step,
      drainEvents: drainEvents
    };
  }

  return {
    COLORS: COLORS,
    QUEST_STAGES: QUEST_STAGES,
    createGame: createGame
  };
}));
