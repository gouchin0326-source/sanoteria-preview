(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonBeatModes = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 市場品質 3D 空間リズム＆エアシンセ エンジン
  // 全5曲プロシージャルBPMビートマップ（PERFECT/GREAT/MISS判定・FEVER×2・Z前傾OVERDRIVE・FULL COMBO）＋ FREE AIR SYNTH

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var SONGS = [
    {
      id: 'song_1', num: 1, title: 'NEON PULSE', sub: '基本ビート・心地よい112 BPM',
      diff: 'EASY', bpm: 112, duration: 60, scale: 'penta',
      bgTop: '#03081a', bgMid: '#0d1b44', bgBot: '#180c36', accent: '#38bdf8',
      bassProg: [0, 3, 4, 2], arpPattern: [0, 2, 4, 5, 4, 2, 3, 1],
      noteDensity: 0.45, dropEvery: 12, starScores: [4500, 9500, 15000]
    },
    {
      id: 'song_2', num: 2, title: 'SAKURA DRIFT', sub: '春風グルーヴ・120 BPM',
      diff: 'NORMAL', bpm: 120, duration: 60, scale: 'dream',
      bgTop: '#190616', bgMid: '#3a0f2f', bgBot: '#120826', accent: '#fb7185',
      bassProg: [0, 4, 5, 3], arpPattern: [0, 2, 4, 7, 5, 4, 2, 1],
      noteDensity: 0.56, dropEvery: 10, starScores: [6000, 12500, 19500]
    },
    {
      id: 'song_3', num: 3, title: 'CYBER TUNNEL', sub: '電脳シンセウェーブ・128 BPM',
      diff: 'HARD', bpm: 128, duration: 60, scale: 'cyber',
      bgTop: '#080520', bgMid: '#201152', bgBot: '#09243d', accent: '#a78bfa',
      bassProg: [0, 2, 3, 4], arpPattern: [0, 3, 4, 6, 7, 5, 3, 2],
      noteDensity: 0.66, dropEvery: 8, starScores: [7800, 16000, 24500]
    },
    {
      id: 'song_4', num: 4, title: 'SOLAR ARPEGGIO', sub: '高速アルペジオ・136 BPM',
      diff: 'EXPERT', bpm: 136, duration: 60, scale: 'lofi',
      bgTop: '#180904', bgMid: '#40180e', bgBot: '#1d0b34', accent: '#f59e0b',
      bassProg: [0, 4, 2, 5], arpPattern: [0, 2, 5, 7, 8, 6, 4, 2],
      noteDensity: 0.74, dropEvery: 8, starScores: [9500, 19000, 29000]
    },
    {
      id: 'song_5', num: 5, title: 'HYPER MIRROR', sub: '最速マスター空域・148 BPM',
      diff: 'MASTER', bpm: 148, duration: 60, scale: 'cyber',
      bgTop: '#041412', bgMid: '#0d3632', bgBot: '#1e0b3a', accent: '#2de1a0',
      bassProg: [0, 5, 3, 4], arpPattern: [0, 4, 7, 9, 7, 5, 3, 1],
      noteDensity: 0.82, dropEvery: 6, starScores: [11500, 23000, 35000]
    }
  ];

  var NOTE_FREQS = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];

  function calcStarsAndRank(score, starScores) {
    var stars = 0;
    if (score >= starScores[0]) stars = 1;
    if (score >= starScores[1]) stars = 2;
    if (score >= starScores[2]) stars = 3;
    var rank = stars === 3 ? 'S' : (stars === 2 ? 'A' : (stars === 1 ? 'B' : 'C'));
    return { stars: stars, rank: rank };
  }

  function buildBeatmap(song) {
    var notes = [];
    var stepSec = 60 / song.bpm / 2; // 8th-note resolution
    var totalSteps = Math.floor((song.duration - 2.2) / stepSec);
    var id = 0;
    for (var s = 4; s < totalSteps; s++) {
      var isDrop = (s % song.dropEvery === 0);
      var phase = s * 0.42 + song.num * 1.1;
      // Deterministic musical placement along smooth flowing curves
      var densityGate = ((s * 37 + song.num * 13) % 100) / 100;
      if (!isDrop && (s % 2 === 1 && densityGate > song.noteDensity)) continue;
      if (!isDrop && (s % 2 === 0 && densityGate > song.noteDensity + 0.35)) continue;

      var nx = isDrop ? 0 : clamp(Math.sin(phase) * 0.68, -0.74, 0.74);
      var ny = isDrop ? 0 : clamp(Math.cos(phase * 0.73) * 0.52, -0.58, 0.58);
      notes.push({
        id: id++,
        time: s * stepSec,
        kind: isDrop ? 'drop' : 'orb',
        nx: nx,
        ny: ny,
        freq: NOTE_FREQS[(s + song.num) % NOTE_FREQS.length],
        hit: false,
        missed: false
      });
    }
    return notes;
  }

  function createEngine() {
    var mode = 'attract'; // 'attract' | 'song' | 'studio'
    var song = SONGS[0];
    var themeAccent = '#38bdf8';
    var themeGlow = '#2de1a0';
    var studioScale = 'penta';

    var timeLeft = 60, elapsed = 0, finished = false;
    var score = 0, combo = 0, maxCombo = 0, fever = false;
    var perfect = 0, great = 0, miss = 0;
    var lastStepIdx = -1, beatPulse = 0, shakeT = 0, overdrive = false;
    var cursorX = 0, cursorY = 0;
    var studioBlooms = 0, studioNote = 'C4';

    var notes = [], sparks = [], ripples = [], popups = [], trail = [], eqBars = [];
    for (var eb = 0; eb < 16; eb++) eqBars.push(0.2);

    function resetCommon() {
      elapsed = 0; finished = false; score = 0; combo = 0; maxCombo = 0; fever = false;
      perfect = 0; great = 0; miss = 0; lastStepIdx = -1; beatPulse = 0; shakeT = 0; overdrive = false;
      cursorX = 0; cursorY = 0; studioBlooms = 0;
      sparks = []; ripples = []; popups = []; trail = [];
    }

    function setTheme(accent, glow) {
      themeAccent = accent || '#38bdf8';
      themeGlow = glow || '#2de1a0';
    }

    function setStudioScale(scId) {
      studioScale = scId || 'penta';
    }

    function addPopup(x, y, text, color) {
      popups.push({ x: x, y: y, vy: -74, text: text, col: color || '#fde047', life: 1.0 });
    }

    function burst(x, y, col, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.28318, sp = 110 + Math.random() * 340;
        sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, sz: 2.5 + Math.random() * 4, col: col });
      }
    }

    function startAttract() {
      mode = 'attract';
      song = SONGS[0];
      resetCommon();
      notes = [];
    }

    function startSong(songIdx) {
      mode = 'song';
      song = SONGS[clamp(songIdx || 0, 0, SONGS.length - 1)];
      timeLeft = song.duration;
      resetCommon();
      notes = buildBeatmap(song);
    }

    function startStudio() {
      mode = 'studio';
      timeLeft = 60;
      resetCommon();
      notes = [];
    }

    function registerHit(n, judgement, b, synth) {
      n.hit = true;
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      var wasFever = fever;
      fever = combo >= 8;
      if (fever && !wasFever) addPopup(b.w * 0.5, b.h * 0.3, '🔥 FEVER ×2!', '#fbbf24');

      var basePts = judgement === 'DROP' ? 420 : (judgement === 'PERFECT' ? 300 : 180);
      var mult = (1 + Math.min(8, combo) * 0.08) * (fever ? 2 : 1) * (overdrive ? 1.35 : 1);
      var pts = Math.round(basePts * mult);
      score += pts;

      if (judgement === 'GREAT') great++;
      else perfect++;

      var px = b.w * (0.5 + n.nx * 0.36);
      var py = b.h * (0.5 + n.ny * 0.32);
      var col = judgement === 'DROP' ? '#fb7185' : (judgement === 'PERFECT' ? themeGlow : themeAccent);
      if (judgement === 'DROP') {
        shakeT = 0.2;
        ripples.push({ x: b.w * 0.5, y: b.h * 0.5, r: 30, a: 0.95, col: '#fb7185' });
        burst(b.w * 0.5, b.h * 0.5, '#fb7185', 26);
        addPopup(b.w * 0.5, b.h * 0.42, '💥 DROP PERFECT +' + pts, '#fb7185');
      } else {
        ripples.push({ x: px, y: py, r: 16, a: 0.85, col: col });
        burst(px, py, col, judgement === 'PERFECT' ? 18 : 10);
        addPopup(px, py - 20, judgement + ' +' + pts, col);
      }
      if (synth && synth.playHit) synth.playHit(judgement, combo, fever, n.freq);
    }

    function onPulse(face, b, synth) {
      if (finished || mode === 'attract') return;
      if (mode === 'studio') {
        studioBlooms++;
        ripples.push({ x: b.w * (0.5 + cursorX * 0.38), y: b.h * (0.5 + cursorY * 0.34), r: 22, a: 1, col: themeGlow });
        burst(b.w * (0.5 + cursorX * 0.38), b.h * (0.5 + cursorY * 0.34), themeAccent, 24);
        addPopup(b.w * (0.5 + cursorX * 0.38), b.h * (0.45 + cursorY * 0.34), '✨ BLOOM ' + studioNote, themeGlow);
        if (synth && synth.triggerAirBloom) synth.triggerAirBloom(cursorX, face.z, studioScale);
        return;
      }

      if (mode === 'song') {
        // Trigger closest upcoming/active DROP ring (generous ±0.34s window for blink/tap accessibility)
        var target = null, bestAbs = Infinity;
        for (var i = 0; i < notes.length; i++) {
          var n = notes[i];
          if (n.hit || n.missed || n.kind !== 'drop') continue;
          var diff = Math.abs(n.time - elapsed);
          if (diff <= 0.38 && diff < bestAbs) { bestAbs = diff; target = n; }
        }
        if (target) {
          registerHit(target, 'DROP', b, synth);
        } else {
          // Also allow pulse to catch the nearest orb within reach as an accessibility assist
          var orbTarget = null, bestOrb = Infinity;
          for (var j = 0; j < notes.length; j++) {
            var o = notes[j];
            if (o.hit || o.missed || o.kind !== 'orb') continue;
            var od = Math.abs(o.time - elapsed);
            if (od <= 0.24 && od < bestOrb) { bestOrb = od; orbTarget = o; }
          }
          if (orbTarget) {
            registerHit(orbTarget, 'GREAT', b, synth);
          } else {
            ripples.push({ x: b.w * (0.5 + cursorX * 0.36), y: b.h * (0.5 + cursorY * 0.32), r: 16, a: 0.6, col: themeAccent });
          }
        }
      }
    }

    function update(dt, face, b, synth) {
      elapsed += dt;
      shakeT = Math.max(0, shakeT - dt);
      beatPulse = Math.max(0, beatPulse - dt * 3.8);

      cursorX = lerp(cursorX, clamp(face.x, -1, 1), clamp(dt * 14, 0, 1));
      cursorY = lerp(cursorY, clamp(face.y, -1, 1), clamp(dt * 14, 0, 1));
      overdrive = face.z > 0.24;

      for (var i = sparks.length - 1; i >= 0; i--) { sparks[i].x += sparks[i].vx * dt; sparks[i].y += sparks[i].vy * dt; sparks[i].life -= dt * 1.7; if (sparks[i].life <= 0) sparks.splice(i, 1); }
      for (var r = ripples.length - 1; r >= 0; r--) { ripples[r].r += 340 * dt; ripples[r].a -= dt * 1.4; if (ripples[r].a <= 0) ripples.splice(r, 1); }
      for (var p = popups.length - 1; p >= 0; p--) { popups[p].y += popups[p].vy * dt; popups[p].life -= dt * 1.25; if (popups[p].life <= 0) popups.splice(p, 1); }

      for (var e = 0; e < eqBars.length; e++) {
        var wave = 0.18 + 0.55 * Math.abs(Math.sin(elapsed * 4.5 + e * 0.65)) * (0.55 + beatPulse * 0.85) * (overdrive ? 1.25 : 1);
        eqBars[e] = lerp(eqBars[e], clamp(wave, 0.1, 1), clamp(dt * 12, 0, 1));
      }

      if (mode === 'attract') {
        var step0 = Math.floor(elapsed / (60 / 118 / 2));
        if (step0 !== lastStepIdx) { lastStepIdx = step0; beatPulse = 0.7; }
        return false;
      }

      if (finished) return false;
      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 0) {
        finished = true;
        if (synth && synth.silence) synth.silence();
        return true;
      }

      if (mode === 'studio') {
        trail.push({ x: b.w * (0.5 + cursorX * 0.38), y: b.h * (0.5 + cursorY * 0.34), life: 1 });
        if (trail.length > 26) trail.shift();
        for (var t0 = trail.length - 1; t0 >= 0; t0--) trail[t0].life -= dt * 2.2;
        if (synth && synth.updateAirSynth) {
          var info = synth.updateAirSynth(true, cursorX, cursorY, face.z, studioScale);
          if (info && info.noteName) studioNote = info.noteName;
        }
        return false;
      }

      // SONG MODE: BPM clock & note hit evaluation
      var stepSec = 60 / song.bpm / 2;
      var curStep = Math.floor(elapsed / stepSec);
      if (curStep > lastStepIdx) {
        lastStepIdx = curStep;
        beatPulse = (curStep % 2 === 0) ? 1.0 : 0.45;
        if (synth && synth.playBeatStep) synth.playBeatStep(song, curStep, overdrive, fever);
      }

      trail.push({ x: b.w * (0.5 + cursorX * 0.36), y: b.h * (0.5 + cursorY * 0.32), life: 1 });
      if (trail.length > 18) trail.shift();
      for (var tr = trail.length - 1; tr >= 0; tr--) trail[tr].life -= dt * 3.5;

      for (var ni = 0; ni < notes.length; ni++) {
        var n = notes[ni];
        if (n.hit || n.missed) continue;
        var dtNote = n.time - elapsed;
        if (n.kind === 'orb' && dtNote <= 0.14 && dtNote >= -0.18) {
          var dist = Math.hypot(cursorX - n.nx, cursorY - n.ny);
          if (dist <= 0.25) {
            registerHit(n, 'PERFECT', b, synth);
          } else if (dist <= 0.42 && dtNote <= 0.03) {
            registerHit(n, 'GREAT', b, synth);
          }
        }
        if (dtNote < -0.26) {
          n.missed = true;
          miss++;
          combo = 0;
          fever = false;
          if (synth && synth.playMiss) synth.playMiss();
          addPopup(b.w * (0.5 + n.nx * 0.36), b.h * (0.5 + n.ny * 0.32), 'MISS', '#94a3b8');
        }
      }

      return false;
    }

    function render(ctx, b, t, face) {
      var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5;
      var shX = shakeT > 0 ? (Math.random() - 0.5) * 10 * (shakeT / 0.2) : 0;
      var shY = shakeT > 0 ? (Math.random() - 0.5) * 10 * (shakeT / 0.2) : 0;
      var activeAccent = fever ? '#fbbf24' : (mode === 'song' ? song.accent : themeAccent);

      ctx.save();
      ctx.translate(shX, shY);

      // Background gradient
      var bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, mode === 'studio' ? '#05081d' : song.bgTop);
      bg.addColorStop(0.55, mode === 'studio' ? '#131645' : song.bgMid);
      bg.addColorStop(1, mode === 'studio' ? '#240f3b' : song.bgBot);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      if (mode === 'studio') {
        // 3D Aurora Air Synth Ribbons
        for (var rib = 0; rib < 4; rib++) {
          ctx.save();
          ctx.strokeStyle = rib % 2 === 0 ? themeAccent : themeGlow;
          ctx.globalAlpha = 0.28 + rib * 0.14;
          ctx.lineWidth = 2.5 + rib * 1.4;
          ctx.beginPath();
          for (var sx = 0; sx <= w; sx += 22) {
            var norm = sx / w;
            var amp = 32 + (1 - Math.abs(cursorY)) * 55 + Math.max(0, face.z) * 40;
            var sy = cy + Math.sin(norm * 6.2 + t * (2.2 + rib * 0.6) + cursorX * 3) * amp + (rib - 1.5) * 28;
            if (sx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
          ctx.restore();
        }

        // Musical pitch guides
        ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
        ctx.font = '900 42px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(studioNote, cx, cy - 110);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.fillText('左右X: 音程 · 上下Y: 音色フィルタ · 前傾Z: 厚み · 瞬き/タップ: 和音ブルーム', cx, cy - 78);

        // Glowing trail & orb
        for (var k = 1; k < trail.length; k++) {
          ctx.strokeStyle = themeGlow;
          ctx.globalAlpha = clamp(trail[k].life, 0, 1) * 0.7;
          ctx.lineWidth = 6 * clamp(trail[k].life, 0.1, 1);
          ctx.beginPath(); ctx.moveTo(trail[k - 1].x, trail[k - 1].y); ctx.lineTo(trail[k].x, trail[k].y); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        var ox = w * (0.5 + cursorX * 0.38), oy = h * (0.5 + cursorY * 0.34);
        var og = ctx.createRadialGradient(ox, oy, 4, ox, oy, 38 + Math.max(0, face.z) * 20);
        og.addColorStop(0, '#ffffff'); og.addColorStop(0.4, themeGlow); og.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, 38 + Math.max(0, face.z) * 20, 0, 6.28318); ctx.fill();
      } else {
        // 3D BPM NEON TUNNEL (Attract & Song Mode)
        var fov = 360 + (overdrive ? 75 : 0) + beatPulse * 24;
        var ringSpeed = (mode === 'song' ? song.bpm : 118) * 3.1;
        var zOff = (t * ringSpeed) % 150;

        for (var rk = 1; rk <= 12; rk++) {
          var rz = rk * 150 - zOff;
          if (rz < 25) continue;
          var sc = fov / rz;
          var rad = 240 * sc;
          var al = clamp(1 - rz / 1850, 0.06, 0.65);
          ctx.save();
          ctx.translate(cx - cursorX * 36 * sc, cy - cursorY * 26 * sc);
          ctx.rotate(t * 0.15 + rk * 0.08);
          ctx.strokeStyle = activeAccent;
          ctx.globalAlpha = al * (0.65 + beatPulse * 0.35);
          ctx.lineWidth = Math.max(1.2, 2.4 * sc);
          ctx.beginPath();
          for (var s = 0; s < 8; s++) {
            var ang = (s / 8) * 6.28318;
            if (s === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }

        // Horizon Live Equalizer Bars
        var barW = w / eqBars.length;
        ctx.save();
        for (var bi = 0; bi < eqBars.length; bi++) {
          var bh = eqBars[bi] * 58;
          ctx.fillStyle = activeAccent;
          ctx.globalAlpha = 0.24;
          ctx.fillRect(bi * barW + 3, h - bh, Math.max(4, barW - 6), bh);
        }
        ctx.restore();

        // 3D Beat Notes flying along Z approach (lead time = 1.65s)
        var lead = 1.65;
        if (mode === 'song') {
          for (var ni = notes.length - 1; ni >= 0; ni--) {
            var n = notes[ni];
            if (n.hit || n.missed) continue;
            var rem = n.time - elapsed;
            if (rem > lead || rem < -0.25) continue;
            var prog = clamp(1 - rem / lead, 0.02, 1.15);
            var depth = Math.pow(prog, 2.0);
            var col = n.kind === 'drop' ? '#fb7185' : (fever ? '#fbbf24' : themeGlow);

            if (n.kind === 'drop') {
              var dr = Math.max(18, 220 * depth);
              ctx.save();
              ctx.strokeStyle = col;
              ctx.globalAlpha = clamp(prog, 0.15, 0.98);
              ctx.lineWidth = 3 + depth * 4;
              ctx.shadowColor = col; ctx.shadowBlur = 18;
              ctx.beginPath(); ctx.arc(cx, cy, dr, 0, 6.28318); ctx.stroke();
              if (rem < 0.42) {
                ctx.fillStyle = '#ffe4e6'; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center';
                ctx.fillText('💥 BLINK / TAP!', cx, cy - dr - 12);
              }
              ctx.restore();
            } else {
              var tx = cx + n.nx * w * 0.36;
              var ty = cy + n.ny * h * 0.32;
              var nx = lerp(cx, tx, depth);
              var ny = lerp(cy, ty, depth);
              var orbR = Math.max(6, 30 * depth);

              ctx.save();
              // Approach ring at destination
              ctx.strokeStyle = col;
              ctx.globalAlpha = clamp(prog * 0.55, 0.1, 0.65);
              ctx.lineWidth = 1.8;
              ctx.beginPath(); ctx.arc(tx, ty, 30 + Math.max(0, 1 - prog) * 38, 0, 6.28318); ctx.stroke();

              // Solid glowing orb
              ctx.globalAlpha = clamp(prog * 1.1, 0.2, 1);
              ctx.fillStyle = col;
              ctx.shadowColor = col; ctx.shadowBlur = 16;
              ctx.beginPath(); ctx.arc(nx, ny, orbR, 0, 6.28318); ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.beginPath(); ctx.arc(nx, ny, orbR * 0.42, 0, 6.28318); ctx.fill();
              ctx.restore();
            }
          }

          // Player 3D Cursor & Trail
          for (var tk = 1; tk < trail.length; tk++) {
            ctx.strokeStyle = overdrive ? '#fbbf24' : themeAccent;
            ctx.globalAlpha = clamp(trail[tk].life, 0, 1) * 0.55;
            ctx.lineWidth = 4 * clamp(trail[tk].life, 0.1, 1);
            ctx.beginPath(); ctx.moveTo(trail[tk - 1].x, trail[tk - 1].y); ctx.lineTo(trail[tk].x, trail[tk].y); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          var px = cx + cursorX * w * 0.36, py = cy + cursorY * h * 0.32;
          ctx.save();
          ctx.strokeStyle = overdrive ? '#fbbf24' : '#ffffff';
          ctx.lineWidth = overdrive ? 3.5 : 2.5;
          ctx.shadowColor = overdrive ? '#fbbf24' : themeAccent; ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.arc(px, py, 24, 0, 6.28318); ctx.stroke();
          ctx.beginPath(); ctx.arc(px, py, 5, 0, 6.28318); ctx.fillStyle = '#ffffff'; ctx.fill();
          if (overdrive) {
            ctx.fillStyle = '#fde047'; ctx.font = '900 12px system-ui,sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('⚡ Z OVERDRIVE ×1.35', px, py - 32);
          }
          ctx.restore();
        }
      }

      // Particles, ripples & score popups
      ctx.save();
      sparks.forEach(function (sp) { ctx.fillStyle = sp.col; ctx.globalAlpha = clamp(sp.life, 0, 1); ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.sz, 0, 6.28318); ctx.fill(); });
      ripples.forEach(function (rp) { ctx.strokeStyle = rp.col; ctx.globalAlpha = clamp(rp.a, 0, 1); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, 6.28318); ctx.stroke(); });
      popups.forEach(function (pp) {
        ctx.globalAlpha = clamp(pp.life, 0, 1); ctx.fillStyle = pp.col; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(pp.text, pp.x, pp.y);
      });
      ctx.restore();
      ctx.restore();
    }

    function getAccuracy() {
      var tot = perfect + great + miss;
      if (tot === 0) return 100;
      return Math.round(((perfect + great * 0.65) / tot) * 100);
    }

    function getResult() {
      if (mode === 'song') {
        var sr = calcStarsAndRank(score, song.starScores);
        var acc = getAccuracy();
        var fc = miss === 0 && (perfect + great) > 0;
        return {
          mode: 'song', song: song, score: score, stars: sr.stars, rank: sr.rank,
          maxCombo: maxCombo, perfect: perfect, great: great, miss: miss,
          accuracyPct: acc, fullCombo: fc
        };
      }
      return { mode: 'studio', title: 'FREE AIR SYNTH', blooms: studioBlooms, stars: 3, rank: 'LIVE' };
    }

    function getHud() {
      return {
        mode: mode, song: song, timeLeft: Math.ceil(timeLeft), score: score,
        combo: combo, fever: fever, overdrive: overdrive, accuracyPct: getAccuracy(),
        studioNote: studioNote, studioBlooms: studioBlooms
      };
    }

    return {
      SONGS: SONGS,
      setTheme: setTheme,
      setStudioScale: setStudioScale,
      startAttract: startAttract,
      startSong: startSong,
      startStudio: startStudio,
      onPulse: onPulse,
      update: update,
      render: render,
      getResult: getResult,
      getHud: getHud
    };
  }

  return { SONGS: SONGS, calcStarsAndRank: calcStarsAndRank, buildBeatmap: buildBeatmap, createEngine: createEngine };
}));
