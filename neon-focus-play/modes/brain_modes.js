(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonFocusModes = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 市場品質 3D脳トレ・視空間＆反応トレーニング エンジン
  // 4種目（3Dオーブ記憶 / 3Dカラー切替ストループ / 光速GO-NOGO反応 / 3Dターゲット追尾）
  // 顔3軸(X/Y/Z)＋ホバー確定・長瞬き・Z前傾決定、およびタッチ/クリック/キーボードに100%対応

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var MODES = [
    {
      id: 'memory', num: 1, icon: '🧠', title: '3Dオーブ記憶', domain: '記憶力',
      sub: '光る3Dリングの順番を再現（最大9桁）',
      duration: 60, accent: '#38bdf8', starScores: [900, 1900, 3100]
    },
    {
      id: 'stroop', num: 2, icon: '🎨', title: '3Dカラー切替', domain: '判断・切替',
      sub: '文字の意味か色かを見抜くストループ',
      duration: 60, accent: '#a78bfa', starScores: [1100, 2200, 3400]
    },
    {
      id: 'reflex', num: 3, icon: '⚡', title: '光速フラッシュ反応', domain: '瞬間反応',
      sub: '光ったら即反応・赤トラップは我慢（ms計測）',
      duration: 60, accent: '#2de1a0', starScores: [1000, 2000, 3100]
    },
    {
      id: 'spatial', num: 4, icon: '🔮', title: '3Dターゲット追尾', domain: '空間把握',
      sub: '3D軌道で交差する金色の玉を追い続ける',
      duration: 60, accent: '#fbbf24', starScores: [900, 1900, 3000]
    }
  ];

  var STROOP_COLORS = [
    { id: 'red',    label: 'あか',   hex: '#fb7185', nx: 0,     ny: -0.64 },
    { id: 'blue',   label: 'あお',   hex: '#38bdf8', nx: 0.68,  ny: 0 },
    { id: 'green',  label: 'みどり', hex: '#2de1a0', nx: 0,     ny: 0.64 },
    { id: 'yellow', label: 'きいろ', hex: '#fbbf24', nx: -0.68, ny: 0 }
  ];

  function calcStarsAndRank(score, starScores) {
    var stars = 0;
    if (score >= starScores[0]) stars = 1;
    if (score >= starScores[1]) stars = 2;
    if (score >= starScores[2]) stars = 3;
    var rank = stars === 3 ? 'S' : (stars === 2 ? 'A' : (stars === 1 ? 'B' : 'C'));
    return { stars: stars, rank: rank };
  }

  function createEngine() {
    var mode = 'attract'; // 'attract' | 'memory' | 'stroop' | 'reflex' | 'spatial'
    var modeMeta = MODES[0];
    var themeAccent = '#38bdf8';
    var themeGlow = '#2de1a0';

    var timeLeft = 60, elapsed = 0, finished = false;
    var score = 0, streak = 0, maxStreak = 0, correct = 0, wrong = 0;
    var cursorX = 0, cursorY = 0, zPrev = 0, shakeT = 0;
    var dwellTarget = -1, dwellProg = 0;
    var bannerText = '';

    var sparks = [], ripples = [], popups = [], bgNodes = [];
    for (var bn = 0; bn < 36; bn++) {
      bgNodes.push({
        x: (Math.random() - 0.5) * 1600,
        y: (Math.random() - 0.5) * 1100,
        z: 160 + Math.random() * 1400,
        ph: Math.random() * 6.28
      });
    }

    // Mode-specific states
    var mem = { phase: 'watch', span: 3, maxSpan: 0, seq: [], showIdx: 0, showTimer: 0, inputIdx: 0, flashNode: -1, flashT: 0 };
    var strp = { rule: 'ink', wordIdx: 0, inkIdx: 1, z: 1000, lockCd: 0 };
    var ref = { phase: 'wait', timer: 1.2, isTrap: false, tx: 0, ty: 0, showT: 0, times: [], bestMs: 0, avgMs: 0 };
    var spa = { phase: 'mark', level: 1, maxLevel: 1, timer: 1.6, orbs: [], needCount: 2, foundCount: 0 };

    function resetCommon() {
      elapsed = 0; finished = false; score = 0; streak = 0; maxStreak = 0; correct = 0; wrong = 0;
      cursorX = 0; cursorY = 0; zPrev = 0; shakeT = 0; dwellTarget = -1; dwellProg = 0;
      sparks = []; ripples = []; popups = [];
    }

    function setTheme(accent, glow) {
      themeAccent = accent || '#38bdf8';
      themeGlow = glow || '#2de1a0';
    }

    function addPopup(x, y, text, color) {
      popups.push({ x: x, y: y, vy: -64, text: text, col: color || '#fde047', life: 1.0 });
    }

    function burst(x, y, col, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.28318, sp = 90 + Math.random() * 280;
        sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, sz: 2.2 + Math.random() * 3.8, col: col });
      }
    }

    function memNodePos(i, b, t) {
      var a = (i / 6) * Math.PI * 2 - Math.PI * 0.5 + Math.sin(t * 0.6) * 0.05;
      var rx = Math.min(b.w, b.h) * 0.31;
      var ry = rx * 0.78;
      return { x: b.w * 0.5 + Math.cos(a) * rx, y: b.h * 0.52 + Math.sin(a) * ry };
    }

    function startMemoryRound(audio) {
      mem.phase = 'watch';
      mem.seq = [];
      for (var i = 0; i < mem.span; i++) {
        var next = Math.floor(Math.random() * 6);
        if (i > 0 && next === mem.seq[i - 1]) next = (next + 1 + Math.floor(Math.random() * 4)) % 6;
        mem.seq.push(next);
      }
      mem.showIdx = 0;
      mem.showTimer = 0.55;
      mem.inputIdx = 0;
      mem.flashNode = -1;
      mem.flashT = 0;
      dwellTarget = -1; dwellProg = 0;
      bannerText = '👀 光る順番を覚えて！（' + mem.span + '桁）';
      if (audio && audio.playUiClick) audio.playUiClick();
    }

    function nextStroopQuestion() {
      strp.rule = (correct >= 3 && Math.random() < 0.48) ? 'word' : 'ink';
      strp.wordIdx = Math.floor(Math.random() * 4);
      strp.inkIdx = Math.floor(Math.random() * 4);
      if (strp.inkIdx === strp.wordIdx) strp.inkIdx = (strp.inkIdx + 1 + Math.floor(Math.random() * 2)) % 4;
      strp.z = 920;
      strp.lockCd = 0.25;
      dwellTarget = -1; dwellProg = 0;
      bannerText = strp.rule === 'ink' ? '🎨 「文字の色」を選べ！' : '🔤 「ことばの意味」を選べ！';
    }

    function nextReflexTrial() {
      ref.phase = 'wait';
      ref.timer = 0.95 + Math.random() * 1.45;
      ref.isTrap = (correct >= 2 && Math.random() < 0.26);
      ref.tx = (Math.random() - 0.5) * 1.1;
      ref.ty = (Math.random() - 0.5) * 0.85;
      ref.showT = 0;
      bannerText = '👁 集中… シアンに光ったら即反応！';
    }

    function startSpatialRound() {
      spa.phase = 'mark';
      spa.timer = 1.65;
      spa.needCount = clamp(1 + Math.ceil(spa.level * 0.6), 2, 4);
      var total = clamp(4 + spa.level, 5, 8);
      spa.foundCount = 0;
      spa.orbs = [];
      for (var i = 0; i < total; i++) {
        var ang = (i / total) * Math.PI * 2;
        var sp = 0.34 + Math.min(0.24, spa.level * 0.045);
        spa.orbs.push({
          id: i,
          x: Math.cos(ang) * 0.55,
          y: Math.sin(ang) * 0.45,
          z: (Math.random() - 0.5) * 0.6,
          vx: (Math.random() > 0.5 ? 1 : -1) * (sp * (0.7 + Math.random() * 0.5)),
          vy: (Math.random() > 0.5 ? 1 : -1) * (sp * (0.65 + Math.random() * 0.5)),
          vz: (Math.random() - 0.5) * 0.55,
          isTarget: i < spa.needCount,
          picked: false
        });
      }
      dwellTarget = -1; dwellProg = 0;
      bannerText = '🔮 金色の玉 ' + spa.needCount + ' 個を記憶！';
    }

    function startAttract() {
      mode = 'attract';
      modeMeta = MODES[0];
      resetCommon();
      bannerText = '';
    }

    function startMode(modeId, durationOverride) {
      var found = MODES.find(function (m) { return m.id === modeId; }) || MODES[0];
      mode = found.id;
      modeMeta = found;
      timeLeft = typeof durationOverride === 'number' && durationOverride > 5 ? durationOverride : found.duration;
      resetCommon();

      if (mode === 'memory') {
        mem.span = 3; mem.maxSpan = 0;
        startMemoryRound(null);
      } else if (mode === 'stroop') {
        nextStroopQuestion();
      } else if (mode === 'reflex') {
        ref.times = []; ref.bestMs = 0; ref.avgMs = 0;
        nextReflexTrial();
      } else if (mode === 'spatial') {
        spa.level = 1; spa.maxLevel = 1;
        startSpatialRound();
      }
    }

    function pickMemoryNode(idx, b, audio) {
      if (mem.phase !== 'recall') return;
      var pos = memNodePos(idx, b, elapsed);
      mem.flashNode = idx;
      mem.flashT = 0.28;
      if (idx === mem.seq[mem.inputIdx]) {
        mem.inputIdx++;
        if (audio && audio.playNode) audio.playNode(idx);
        burst(pos.x, pos.y, themeGlow, 12);
        if (mem.inputIdx >= mem.seq.length) {
          correct++;
          streak++;
          maxStreak = Math.max(maxStreak, streak);
          mem.maxSpan = Math.max(mem.maxSpan, mem.span);
          var pts = 260 + mem.span * 95 + Math.min(5, streak) * 45;
          score += pts;
          if (audio && audio.playRoundClear) audio.playRoundClear();
          ripples.push({ x: b.w * 0.5, y: b.h * 0.52, r: 30, a: 0.95, col: themeGlow });
          addPopup(b.w * 0.5, b.h * 0.38, 'CLEAR! ' + mem.span + '桁 +' + pts, themeGlow);
          mem.span = Math.min(9, mem.span + 1);
          startMemoryRound(null);
        }
      } else {
        wrong++;
        streak = 0;
        shakeT = 0.2;
        if (audio && audio.playWrong) audio.playWrong();
        addPopup(pos.x, pos.y - 24, 'MISS! やり直し', '#fb7185');
        mem.span = Math.max(3, mem.span - 1);
        startMemoryRound(null);
      }
      dwellTarget = -1; dwellProg = 0;
    }

    function pickStroopOption(idx, b, audio) {
      if (strp.lockCd > 0) return;
      var expected = strp.rule === 'ink' ? strp.inkIdx : strp.wordIdx;
      var opt = STROOP_COLORS[idx];
      var ox = b.w * (0.5 + opt.nx * 0.42);
      var oy = b.h * (0.52 + opt.ny * 0.38);
      if (idx === expected) {
        correct++;
        streak++;
        maxStreak = Math.max(maxStreak, streak);
        var speedBonus = Math.round(clamp(strp.z / 920, 0, 1) * 140);
        var pts = 180 + speedBonus + Math.min(6, streak) * 30;
        score += pts;
        if (audio && audio.playCorrect) audio.playCorrect(streak);
        burst(ox, oy, opt.hex, 18);
        ripples.push({ x: ox, y: oy, r: 18, a: 0.9, col: opt.hex });
        addPopup(ox, oy - 22, 'PERFECT +' + pts, opt.hex);
      } else {
        wrong++;
        streak = 0;
        shakeT = 0.2;
        if (audio && audio.playWrong) audio.playWrong();
        addPopup(ox, oy - 22, 'MISS', '#fb7185');
      }
      nextStroopQuestion();
    }

    function triggerReflex(b, audio) {
      var cx = b.w * 0.5, cy = b.h * 0.52;
      if (ref.phase === 'wait') {
        wrong++;
        streak = 0;
        shakeT = 0.18;
        if (audio && audio.playWrong) audio.playWrong();
        addPopup(cx, cy - 26, 'フライング！', '#fb7185');
        nextReflexTrial();
        return;
      }
      if (ref.phase === 'go') {
        if (ref.isTrap) {
          wrong++;
          streak = 0;
          shakeT = 0.22;
          if (audio && audio.playWrong) audio.playWrong();
          addPopup(cx, cy - 26, '赤トラップ！我慢', '#fb7185');
          nextReflexTrial();
          return;
        }
        var ms = Math.max(110, Math.round(ref.showT * 1000));
        ref.times.push(ms);
        if (ref.bestMs === 0 || ms < ref.bestMs) ref.bestMs = ms;
        var sum = ref.times.reduce(function (a, v) { return a + v; }, 0);
        ref.avgMs = Math.round(sum / ref.times.length);
        correct++;
        streak++;
        maxStreak = Math.max(maxStreak, streak);
        var pts = Math.max(120, Math.round(520 - ms * 0.65)) + Math.min(5, streak) * 30;
        score += pts;
        if (audio && audio.playCorrect) audio.playCorrect(streak);
        var gx = b.w * (0.5 + ref.tx * 0.34), gy = b.h * (0.52 + ref.ty * 0.3);
        burst(gx, gy, themeGlow, 22);
        ripples.push({ x: gx, y: gy, r: 22, a: 0.95, col: themeGlow });
        addPopup(gx, gy - 26, ms + 'ms! +' + pts, themeGlow);
        nextReflexTrial();
      }
    }

    function pickSpatialOrb(orb, b, audio, scZoom) {
      if (spa.phase !== 'pick' || orb.picked) return;
      orb.picked = true;
      var sx = b.w * 0.5 + orb.x * b.w * 0.34 * scZoom;
      var sy = b.h * 0.52 + orb.y * b.h * 0.30 * scZoom;
      if (orb.isTarget) {
        spa.foundCount++;
        if (audio && audio.playCorrect) audio.playCorrect(spa.foundCount);
        burst(sx, sy, '#fbbf24', 18);
        addPopup(sx, sy - 20, 'HIT!', '#fbbf24');
        if (spa.foundCount >= spa.needCount) {
          correct++;
          streak++;
          maxStreak = Math.max(maxStreak, streak);
          var pts = 320 + spa.level * 120 + Math.min(5, streak) * 40;
          score += pts;
          spa.maxLevel = Math.max(spa.maxLevel, spa.level);
          if (audio && audio.playRoundClear) audio.playRoundClear();
          ripples.push({ x: b.w * 0.5, y: b.h * 0.52, r: 30, a: 0.95, col: '#fbbf24' });
          addPopup(b.w * 0.5, b.h * 0.38, 'LEVEL ' + spa.level + ' CLEAR +' + pts, '#fbbf24');
          spa.level = Math.min(8, spa.level + 1);
          startSpatialRound();
        }
      } else {
        wrong++;
        streak = 0;
        shakeT = 0.2;
        if (audio && audio.playWrong) audio.playWrong();
        addPopup(sx, sy - 20, 'ハズレ！', '#fb7185');
        spa.level = Math.max(1, spa.level - 1);
        startSpatialRound();
      }
      dwellTarget = -1; dwellProg = 0;
    }

    function findHoveredIndex(b, face) {
      var px = b.w * (0.5 + cursorX * 0.39);
      var py = b.h * (0.52 + cursorY * 0.36);

      if (mode === 'memory' && mem.phase === 'recall') {
        var best = -1, bestD = 58;
        for (var i = 0; i < 6; i++) {
          var np = memNodePos(i, b, elapsed);
          var d = Math.hypot(px - np.x, py - np.y);
          if (d < bestD) { bestD = d; best = i; }
        }
        return best;
      }
      if (mode === 'stroop') {
        var bestS = -1, bestSD = 78;
        for (var s = 0; s < 4; s++) {
          var ox = b.w * (0.5 + STROOP_COLORS[s].nx * 0.42);
          var oy = b.h * (0.52 + STROOP_COLORS[s].ny * 0.38);
          var ds = Math.hypot(px - ox, py - oy);
          if (ds < bestSD) { bestSD = ds; bestS = s; }
        }
        return bestS;
      }
      if (mode === 'spatial' && spa.phase === 'pick') {
        var zoom = 1 + Math.max(0, face.z) * 0.22;
        var bestO = -1, bestOD = 56;
        for (var k = 0; k < spa.orbs.length; k++) {
          var o = spa.orbs[k];
          if (o.picked) continue;
          var sx = b.w * 0.5 + o.x * b.w * 0.34 * zoom;
          var sy = b.h * 0.52 + o.y * b.h * 0.30 * zoom;
          var do2 = Math.hypot(px - sx, py - sy);
          if (do2 < bestOD) { bestOD = do2; bestO = k; }
        }
        return bestO;
      }
      return -1;
    }

    function onConfirm(face, b, audio) {
      if (finished || mode === 'attract') return;
      if (mode === 'reflex') {
        triggerReflex(b, audio);
        return;
      }
      var hov = findHoveredIndex(b, face);
      if (hov < 0) return;
      if (mode === 'memory') pickMemoryNode(hov, b, audio);
      else if (mode === 'stroop') pickStroopOption(hov, b, audio);
      else if (mode === 'spatial') pickSpatialOrb(spa.orbs[hov], b, audio, 1 + Math.max(0, face.z) * 0.22);
    }

    function update(dt, face, b, audio) {
      elapsed += dt;
      shakeT = Math.max(0, shakeT - dt);
      cursorX = lerp(cursorX, clamp(face.x, -1, 1), clamp(dt * 13, 0, 1));
      cursorY = lerp(cursorY, clamp(face.y, -1, 1), clamp(dt * 13, 0, 1));

      // Forward Z-dive confirmation gesture (crossing +0.38)
      var zDive = (face.z > 0.38 && zPrev <= 0.38);
      zPrev = face.z;

      for (var i = sparks.length - 1; i >= 0; i--) { sparks[i].x += sparks[i].vx * dt; sparks[i].y += sparks[i].vy * dt; sparks[i].life -= dt * 1.8; if (sparks[i].life <= 0) sparks.splice(i, 1); }
      for (var r = ripples.length - 1; r >= 0; r--) { ripples[r].r += 320 * dt; ripples[r].a -= dt * 1.5; if (ripples[r].a <= 0) ripples.splice(r, 1); }
      for (var p = popups.length - 1; p >= 0; p--) { popups[p].y += popups[p].vy * dt; popups[p].life -= dt * 1.25; if (popups[p].life <= 0) popups.splice(p, 1); }

      bgNodes.forEach(function (n) { n.z -= 120 * dt; if (n.z < 90) n.z = 1550; });

      if (mode === 'attract' || finished) return false;

      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 0) {
        finished = true;
        if (audio && audio.silence) audio.silence();
        return true;
      }

      if (zDive) onConfirm(face, b, audio);

      // Mode updates
      if (mode === 'memory') {
        mem.flashT = Math.max(0, mem.flashT - dt);
        if (mem.phase === 'watch') {
          mem.showTimer -= dt;
          if (mem.showTimer <= 0) {
            if (mem.showIdx < mem.seq.length) {
              mem.flashNode = mem.seq[mem.showIdx];
              mem.flashT = 0.44;
              if (audio && audio.playNode) audio.playNode(mem.flashNode);
              mem.showIdx++;
              mem.showTimer = 0.62;
            } else {
              mem.phase = 'recall';
              mem.flashNode = -1;
              bannerText = '🎯 覚えた順番に選んで！（残り ' + mem.seq.length + '）';
            }
          }
        } else {
          bannerText = '🎯 覚えた順番に選んで！（' + mem.inputIdx + '/' + mem.seq.length + '）';
        }
      } else if (mode === 'stroop') {
        strp.lockCd = Math.max(0, strp.lockCd - dt);
        strp.z -= 145 * dt;
        if (strp.z <= 95) {
          wrong++; streak = 0;
          if (audio && audio.playWrong) audio.playWrong();
          addPopup(b.w * 0.5, b.h * 0.45, 'TIME UP!', '#fb7185');
          nextStroopQuestion();
        }
      } else if (mode === 'reflex') {
        if (ref.phase === 'wait') {
          ref.timer -= dt;
          if (ref.timer <= 0) {
            ref.phase = 'go';
            ref.showT = 0;
            if (ref.isTrap) {
              bannerText = '🚫 赤トラップ！触らず我慢！';
            } else {
              bannerText = '⚡ GO！今すぐ反応（瞬き/タップ/前傾）！';
              if (audio && audio.playGoCue) audio.playGoCue();
            }
          }
        } else if (ref.phase === 'go') {
          ref.showT += dt;
          // Also allow snapping cursor directly onto the GO ring!
          if (!ref.isTrap) {
            var px = b.w * (0.5 + cursorX * 0.39), py = b.h * (0.52 + cursorY * 0.36);
            var gx = b.w * (0.5 + ref.tx * 0.34), gy = b.h * (0.52 + ref.ty * 0.3);
            if (Math.hypot(px - gx, py - gy) < 42) {
              triggerReflex(b, audio);
              return false;
            }
          }
          if (ref.showT >= (ref.isTrap ? 1.15 : 1.45)) {
            if (ref.isTrap) {
              correct++; streak++; maxStreak = Math.max(maxStreak, streak);
              score += 180;
              if (audio && audio.playCorrect) audio.playCorrect(streak);
              addPopup(b.w * 0.5, b.h * 0.44, 'NICE HOLD! +180', themeGlow);
            } else {
              wrong++; streak = 0;
              if (audio && audio.playWrong) audio.playWrong();
              addPopup(b.w * 0.5, b.h * 0.44, '遅すぎ！', '#fb7185');
            }
            nextReflexTrial();
          }
        }
      } else if (mode === 'spatial') {
        if (spa.phase === 'mark') {
          spa.timer -= dt;
          if (spa.timer <= 0) {
            spa.phase = 'shuffle';
            spa.timer = 2.6;
            bannerText = '👀 動きを目で追って…';
          }
        } else if (spa.phase === 'shuffle') {
          spa.timer -= dt;
          spa.orbs.forEach(function (o) {
            o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
            if (Math.abs(o.x) > 0.85) { o.x = clamp(o.x, -0.85, 0.85); o.vx *= -1; }
            if (Math.abs(o.y) > 0.78) { o.y = clamp(o.y, -0.78, 0.78); o.vy *= -1; }
            if (Math.abs(o.z) > 0.55) { o.z = clamp(o.z, -0.55, 0.55); o.vz *= -1; }
          });
          if (spa.timer <= 0) {
            spa.phase = 'pick';
            bannerText = '🎯 最初の金色 ' + spa.needCount + ' 個を選べ！';
          }
        }
      }

      // Hover dwell confirmation for hands-free accessibility (0.42s dwell)
      var hov = findHoveredIndex(b, face);
      if (hov >= 0) {
        if (hov === dwellTarget) {
          dwellProg = clamp(dwellProg + dt / 0.42, 0, 1);
          if (dwellProg >= 1) onConfirm(face, b, audio);
        } else {
          dwellTarget = hov;
          dwellProg = 0;
        }
      } else {
        dwellTarget = -1;
        dwellProg = 0;
      }

      return false;
    }

    function render(ctx, b, t, face) {
      var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.52;
      var shX = shakeT > 0 ? (Math.random() - 0.5) * 10 * (shakeT / 0.2) : 0;
      var shY = shakeT > 0 ? (Math.random() - 0.5) * 10 * (shakeT / 0.2) : 0;

      ctx.save();
      ctx.translate(shX, shY);

      var bg = ctx.createRadialGradient(cx, cy * 0.8, 30, cx, cy, Math.max(w, h) * 0.85);
      bg.addColorStop(0, '#0d1d42');
      bg.addColorStop(0.55, '#070f28');
      bg.addColorStop(1, '#030612');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 3D Synapse Constellation Background
      var fov = 340 + Math.max(0, face.z) * 90;
      bgNodes.forEach(function (n) {
        var sc = fov / Math.max(40, n.z);
        var sx = cx + (n.x - cursorX * 90) * sc;
        var sy = cy + (n.y - cursorY * 70) * sc;
        var al = clamp(1 - n.z / 1550, 0.05, 0.5);
        ctx.fillStyle = themeAccent;
        ctx.globalAlpha = al;
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.2, 2.8 * sc), 0, 6.28318); ctx.fill();
      });
      ctx.globalAlpha = 1;

      if (mode === 'attract') {
        // Rotating 3D brain-synapse rings
        for (var r = 0; r < 3; r++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(t * (0.28 + r * 0.14) * (r % 2 === 0 ? 1 : -1));
          ctx.strokeStyle = r === 1 ? themeGlow : themeAccent;
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, 120 + r * 42, 70 + r * 26, r * 0.7, 0, 6.28318);
          ctx.stroke();
          ctx.restore();
        }
      } else if (mode === 'memory') {
        // 3D Hexagon Orbital Ring
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (var e = 0; e <= 6; e++) {
          var ep = memNodePos(e % 6, b, t);
          if (e === 0) ctx.moveTo(ep.x, ep.y); else ctx.lineTo(ep.x, ep.y);
        }
        ctx.stroke();

        for (var i = 0; i < 6; i++) {
          var np = memNodePos(i, b, t);
          var isLit = (mem.flashNode === i && mem.flashT > 0);
          var isHov = (mem.phase === 'recall' && dwellTarget === i);
          var rad = isLit ? 38 : (isHov ? 33 : 28);
          ctx.save();
          ctx.fillStyle = isLit ? '#fde047' : (isHov ? 'rgba(45, 225, 160, 0.35)' : 'rgba(15, 28, 56, 0.85)');
          ctx.strokeStyle = isLit ? '#ffffff' : (isHov ? themeGlow : themeAccent);
          ctx.lineWidth = isLit ? 4 : 2.5;
          ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = isLit ? 26 : 12;
          ctx.beginPath(); ctx.arc(np.x, np.y, rad, 0, 6.28318); ctx.fill(); ctx.stroke();
          ctx.fillStyle = isLit ? '#091124' : '#f8fafc';
          ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(i + 1), np.x, np.y);
          ctx.restore();
        }
      } else if (mode === 'stroop') {
        // 4 surrounding color portals
        STROOP_COLORS.forEach(function (c, idx) {
          var ox = w * (0.5 + c.nx * 0.42), oy = h * (0.52 + c.ny * 0.38);
          var isHov = (dwellTarget === idx);
          ctx.save();
          ctx.fillStyle = isHov ? c.hex + '55' : 'rgba(10, 18, 40, 0.82)';
          ctx.strokeStyle = c.hex;
          ctx.lineWidth = isHov ? 4 : 2.5;
          ctx.shadowColor = c.hex; ctx.shadowBlur = isHov ? 22 : 10;
          ctx.beginPath(); ctx.arc(ox, oy, isHov ? 44 : 38, 0, 6.28318); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.font = '900 16px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(c.label, ox, oy);
          ctx.restore();
        });
        // Flying 3D Stroop Word Card
        var scS = clamp(320 / Math.max(95, strp.z), 0.35, 1.55);
        var wObj = STROOP_COLORS[strp.wordIdx];
        var iObj = STROOP_COLORS[strp.inkIdx];
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scS, scS);
        ctx.fillStyle = 'rgba(6, 12, 28, 0.86)';
        ctx.strokeStyle = iObj.hex; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-84, -44, 168, 88, 18) : ctx.fillRect(-84, -44, 168, 88);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = iObj.hex;
        ctx.font = '900 44px system-ui, "Hiragino Sans", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(wObj.label, 0, 2);
        ctx.restore();
      } else if (mode === 'reflex') {
        // Focus tunnel rings
        for (var k = 1; k <= 4; k++) {
          ctx.strokeStyle = ref.phase === 'go' ? (ref.isTrap ? 'rgba(251,113,133,0.35)' : 'rgba(45,225,160,0.4)') : 'rgba(56,189,248,0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, 45 * k + Math.sin(t * 4) * 4, 0, 6.28318); ctx.stroke();
        }
        if (ref.phase === 'go') {
          var gx = w * (0.5 + ref.tx * 0.34), gy = h * (0.52 + ref.ty * 0.3);
          var gcol = ref.isTrap ? '#fb7185' : '#2de1a0';
          ctx.save();
          ctx.fillStyle = gcol + '44'; ctx.strokeStyle = gcol; ctx.lineWidth = 5;
          ctx.shadowColor = gcol; ctx.shadowBlur = 28;
          ctx.beginPath(); ctx.arc(gx, gy, 52, 0, 6.28318); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.font = '900 22px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(ref.isTrap ? 'STOP!' : 'GO!', gx, gy);
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
          ctx.font = '800 18px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('WAIT...', cx, cy);
        }
      } else if (mode === 'spatial') {
        var zoom = 1 + Math.max(0, face.z) * 0.22;
        spa.orbs.slice().sort(function (a, b2) { return a.z - b2.z; }).forEach(function (o) {
          var sx = cx + o.x * w * 0.34 * zoom;
          var sy = cy + o.y * h * 0.30 * zoom;
          var rad = (24 + o.z * 11) * zoom;
          var showGold = (spa.phase === 'mark' && o.isTarget) || (o.picked && o.isTarget);
          var isHov = (spa.phase === 'pick' && dwellTarget === o.id);
          ctx.save();
          ctx.fillStyle = showGold ? '#fbbf24' : (isHov ? 'rgba(45, 225, 160, 0.55)' : 'rgba(56, 189, 248, 0.34)');
          ctx.strokeStyle = showGold ? '#fef08a' : (isHov ? themeGlow : themeAccent);
          ctx.lineWidth = showGold || isHov ? 3.5 : 2;
          ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = showGold ? 24 : 12;
          ctx.beginPath(); ctx.arc(sx, sy, Math.max(12, rad), 0, 6.28318); ctx.fill(); ctx.stroke();
          ctx.restore();
        });
      }

      // Instruction Banner + 3D Cursor with Dwell Progress Ring
      if (mode !== 'attract') {
        if (bannerText) {
          ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
          ctx.font = '900 15px system-ui, "Hiragino Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(bannerText, cx, h * 0.19);
        }
        var px = w * (0.5 + cursorX * 0.39), py = h * (0.52 + cursorY * 0.36);
        ctx.save();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(px, py, 16, 0, 6.28318); ctx.stroke();
        if (dwellProg > 0.02) {
          ctx.strokeStyle = themeGlow; ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(px, py, 22, -Math.PI * 0.5, -Math.PI * 0.5 + dwellProg * Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = themeGlow;
        ctx.beginPath(); ctx.arc(px, py, 3.5, 0, 6.28318); ctx.fill();
        ctx.restore();
      }

      // Particles, ripples & popups
      ctx.save();
      sparks.forEach(function (sp) { ctx.fillStyle = sp.col; ctx.globalAlpha = clamp(sp.life, 0, 1); ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.sz, 0, 6.28318); ctx.fill(); });
      ripples.forEach(function (rp) { ctx.strokeStyle = rp.col; ctx.globalAlpha = clamp(rp.a, 0, 1); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, 6.28318); ctx.stroke(); });
      popups.forEach(function (pp) { ctx.globalAlpha = clamp(pp.life, 0, 1); ctx.fillStyle = pp.col; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(pp.text, pp.x, pp.y); });
      ctx.restore();
      ctx.restore();
    }

    function getResult() {
      var sr = calcStarsAndRank(score, modeMeta.starScores);
      var tot = correct + wrong;
      var acc = tot > 0 ? Math.round((correct / tot) * 100) : 100;
      var metric = 0, metricLabel = '';
      if (mode === 'memory') { metric = mem.maxSpan; metricLabel = 'MAX ' + mem.maxSpan + '桁'; }
      else if (mode === 'stroop') { metric = acc; metricLabel = '正答 ' + acc + '%'; }
      else if (mode === 'reflex') { metric = ref.bestMs; metricLabel = ref.bestMs > 0 ? ('最速 ' + ref.bestMs + 'ms') : '--'; }
      else if (mode === 'spatial') { metric = spa.maxLevel; metricLabel = 'MAX LV.' + spa.maxLevel; }
      return {
        mode: mode, meta: modeMeta, score: score, stars: sr.stars, rank: sr.rank,
        correct: correct, wrong: wrong, accuracyPct: acc, maxStreak: maxStreak,
        metric: metric, metricLabel: metricLabel, avgMs: ref.avgMs
      };
    }

    function getHud() {
      return { mode: mode, meta: modeMeta, timeLeft: Math.ceil(timeLeft), score: score, streak: streak, banner: bannerText };
    }

    function snapCursor(x, y) {
      cursorX = clamp(x, -1, 1);
      cursorY = clamp(y, -1, 1);
    }

    return {
      MODES: MODES,
      setTheme: setTheme,
      startAttract: startAttract,
      startMode: startMode,
      snapCursor: snapCursor,
      onConfirm: onConfirm,
      update: update,
      render: render,
      getResult: getResult,
      getHud: getHud
    };
  }

  return { MODES: MODES, calcStarsAndRank: calcStarsAndRank, createEngine: createEngine };
}));
