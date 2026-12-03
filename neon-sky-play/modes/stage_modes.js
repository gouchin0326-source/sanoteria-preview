(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPlayModes = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 市場レベル 3D エンジン（全5ステージ STAGE RUN ＋ ZEN GLIDE ＋ SNIPER RUSH）
  // コンボ倍率・FEVER突入・Z超音速FOVワープ・画面シェイク・スコアポップアップ・★1〜3ランク評価を完全内蔵

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var STAGES = [
    {
      id: 'stage_1', num: 1, title: 'ネオン滑空', sub: '基本の3Dリング滑空',
      duration: 60, baseSpeed: 0.96, crystalRate: 0.15, gateShape: 'hex',
      bgTop: '#03081a', bgMid: '#0b1940', bgBot: '#1c0f3c', accent: '#38bdf8', baseFreq: 110,
      starScores: [1200, 2600, 4400]
    },
    {
      id: 'stage_2', num: 2, title: '流星キャニオン', sub: '結晶を瞬きパルスで粉砕',
      duration: 60, baseSpeed: 1.08, crystalRate: 0.40, gateShape: 'crystal',
      bgTop: '#160615', bgMid: '#310b27', bgBot: '#090617', accent: '#fb7185', baseFreq: 130.8,
      starScores: [1600, 3200, 5400]
    },
    {
      id: 'stage_3', num: 3, title: 'オーロラ回廊', sub: '連続ゲートでFEVER加速',
      duration: 60, baseSpeed: 1.15, crystalRate: 0.25, gateShape: 'ring',
      bgTop: '#041418', bgMid: '#0b303a', bgBot: '#18113a', accent: '#2de1a0', baseFreq: 123.5,
      starScores: [2000, 3800, 6200]
    },
    {
      id: 'stage_4', num: 4, title: '逆さ時計の空', sub: '懐中時計リングの高速旋回',
      duration: 60, baseSpeed: 1.24, crystalRate: 0.30, gateShape: 'clock',
      bgTop: '#0b0824', bgMid: '#211650', bgBot: '#10274a', accent: '#a78bfa', baseFreq: 146.8,
      starScores: [2400, 4500, 7200]
    },
    {
      id: 'stage_5', num: 5, title: 'ハイパー星雲', sub: '最速3Dワープ・マスター空域',
      duration: 60, baseSpeed: 1.36, crystalRate: 0.38, gateShape: 'prism',
      bgTop: '#140804', bgMid: '#381512', bgBot: '#160a2e', accent: '#fbbf24', baseFreq: 164.8,
      starScores: [2800, 5200, 8400]
    }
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
    var mode = 'attract'; // 'attract' | 'stage' | 'zen' | 'sniper'
    var stage = STAGES[0];
    var themeAccent = '#38bdf8';
    var themeGlow = '#2de1a0';

    var timeLeft = 60, elapsed = 0, finished = false;
    var score = 0, combo = 0, maxCombo = 0, passed = 0, shattered = 0, fever = false;
    var camX = 0, camY = 0, camRoll = 0, vx = 0, vy = 0, fov = 380, speed = 1.0, boostT = 0, shakeT = 0;
    var sway = 0, swayV = 0, wishes = 0;
    var stars = [], gates = [], sparks = [], ripples = [], popups = [], targets = [], lasers = [], clouds = [], meteors = [];

    function resetCommon() {
      elapsed = 0; finished = false; score = 0; combo = 0; maxCombo = 0; passed = 0; shattered = 0; fever = false;
      camX = 0; camY = 0; camRoll = 0; vx = 0; vy = 0; fov = 390; speed = 1.0; boostT = 0; shakeT = 0;
      sway = 0; swayV = 0; wishes = 0;
      sparks = []; ripples = []; popups = []; lasers = []; meteors = [];
      stars = [];
      for (var i = 0; i < 120; i++) {
        stars.push({ x: (Math.random() - 0.5) * 2400, y: (Math.random() - 0.5) * 1500, z: 60 + Math.random() * 1900, sz: 1.4 + Math.random() * 2.8, ph: Math.random() * 6.28 });
      }
    }

    function makeGate(z, idx) {
      var isCrys = Math.random() < stage.crystalRate;
      var spread = 420 + stage.num * 24;
      return {
        x: (Math.random() - 0.5) * spread * 2,
        y: (Math.random() - 0.5) * spread * 1.05,
        z: z, r: isCrys ? 78 : 138, rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * (0.8 + stage.num * 0.16),
        crystal: isCrys, cleared: false, idx: idx
      };
    }

    function makeTarget(z) {
      return {
        x: (Math.random() - 0.5) * 760, y: (Math.random() - 0.5) * 430, z: z,
        vx: (Math.random() - 0.5) * 95, vy: (Math.random() - 0.5) * 75,
        r: 68, col: Math.random() > 0.3 ? themeGlow : '#fbbf24', rot: Math.random() * 6.28
      };
    }

    function addPopup(x, y, text, color) {
      popups.push({ x: x, y: y, vy: -68, text: text, col: color || '#fde68a', life: 1.0 });
    }

    function burst(x, y, col, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.28, s = 120 + Math.random() * 380;
        sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, sz: 2.5 + Math.random() * 4.2, col: col });
      }
    }

    function setTheme(accent, glow) {
      themeAccent = accent || '#38bdf8';
      themeGlow = glow || '#2de1a0';
    }

    function startAttract() {
      mode = 'attract';
      stage = STAGES[0];
      resetCommon();
      gates = [];
      for (var g = 0; g < 12; g++) gates.push(makeGate(260 + g * 180, g));
    }

    function startStage(stageIndex) {
      mode = 'stage';
      stage = STAGES[clamp(stageIndex || 0, 0, STAGES.length - 1)];
      timeLeft = stage.duration;
      resetCommon();
      gates = [];
      for (var g = 0; g < 14; g++) gates.push(makeGate(300 + g * 165, g));
    }

    function startZen() {
      mode = 'zen';
      timeLeft = 60;
      resetCommon();
      clouds = [];
      for (var c = 0; c < 12; c++) clouds.push({ x: (Math.random() - 0.5) * 1600, y: 120 + Math.random() * 220, z: 220 + c * 140, r: 120 + Math.random() * 140 });
    }

    function startSniper() {
      mode = 'sniper';
      timeLeft = 60;
      resetCommon();
      targets = [];
      for (var i = 0; i < 8; i++) targets.push(makeTarget(440 + i * 200));
    }

    function proj(x, y, z, f) { var sc = (f || fov) / Math.max(25, z); return { x: x * sc, y: y * sc, sc: sc }; }

    function onPulse(face, b, audio) {
      if (finished || mode === 'attract') return;
      if (mode === 'stage') {
        boostT = 0.85;
        ripples.push({ r: 24, a: 0.95, col: fever ? '#fbbf24' : stage.accent });
        var target = gates.filter(function (g) { return !g.cleared && g.z > 55 && g.z < 960; }).sort(function (a, b2) { return a.z - b2.z; })[0];
        if (target && target.crystal) {
          target.cleared = true; shattered++; passed++; combo++; maxCombo = Math.max(maxCombo, combo);
          var wasFever = fever; fever = combo >= 6;
          if (fever && !wasFever) { audio.playFever(); addPopup(b.w * 0.5, b.h * 0.34, '🔥 FEVER ×2!', '#fbbf24'); }
          var pts = (250 + Math.min(5, combo) * 40) * (fever ? 2 : 1);
          score += pts; shakeT = 0.22;
          audio.playShatter(combo);
          burst(b.w * 0.5, b.h * 0.5, '#fb7185', 26);
          addPopup(b.w * 0.5, b.h * 0.44, 'SHATTER +' + pts, '#fb7185');
        } else {
          audio.tone(320, 0.28, 'triangle', 0.14, 720);
        }
      } else if (mode === 'zen') {
        wishes++;
        meteors.push({ x: b.w * (0.18 + Math.random() * 0.64), y: b.h * (0.08 + Math.random() * 0.25), vx: (Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 140), vy: 110 + Math.random() * 80, life: 1 });
        audio.playZenChime(wishes);
      } else if (mode === 'sniper') {
        var aimX = b.w * (0.5 + face.x * 0.42), aimY = b.h * (0.5 + face.y * 0.38);
        var sfov = 420 + Math.max(0, face.z) * 180;
        var hit = null, bestD = Infinity;
        targets.forEach(function (tg) {
          var p = proj(tg.x - face.x * 160, tg.y - face.y * 120, tg.z, sfov);
          var sx = b.w * 0.5 + p.x, sy = b.h * 0.5 + p.y, rr = Math.max(40, tg.r * p.sc * 1.45);
          var d = Math.hypot(sx - aimX, sy - aimY);
          if (d <= rr && d < bestD) { bestD = d; hit = { tg: tg, sx: sx, sy: sy }; }
        });
        lasers.push({ x: aimX, y: aimY, hit: !!hit, life: 1 });
        if (hit) {
          combo++; maxCombo = Math.max(maxCombo, combo); shattered++;
          var pts2 = 120 * Math.min(5, combo) + (face.z > 0.2 ? 60 : 0);
          score += pts2; shakeT = 0.14;
          audio.playShatter(combo); audio.playGate(combo, combo >= 6);
          burst(hit.sx, hit.sy, hit.tg.col, 22);
          addPopup(hit.sx, hit.sy - 20, '+' + pts2, hit.tg.col);
          Object.assign(hit.tg, makeTarget(1880));
        } else {
          combo = 0; audio.tone(185, 0.14, 'sine', 0.09, 130);
        }
      }
    }

    function update(dt, face, b, audio) {
      elapsed += dt;
      shakeT = Math.max(0, shakeT - dt);
      boostT = Math.max(0, boostT - dt);

      for (var i = sparks.length - 1; i >= 0; i--) { sparks[i].x += sparks[i].vx * dt; sparks[i].y += sparks[i].vy * dt; sparks[i].life -= dt * 1.6; if (sparks[i].life <= 0) sparks.splice(i, 1); }
      for (var r = ripples.length - 1; r >= 0; r--) { ripples[r].r += 380 * dt; ripples[r].a -= dt * 1.3; if (ripples[r].a <= 0) ripples.splice(r, 1); }
      for (var p = popups.length - 1; p >= 0; p--) { popups[p].y += popups[p].vy * dt; popups[p].life -= dt * 1.15; if (popups[p].life <= 0) popups.splice(p, 1); }

      if (mode === 'attract') {
        camX = Math.sin(elapsed * 0.45) * 180; camY = Math.cos(elapsed * 0.35) * 90; camRoll = Math.sin(elapsed * 0.45) * 0.14;
        var dz0 = 320 * dt;
        stars.forEach(function (s) { s.z -= dz0; if (s.z < 20) s.z = 1950; });
        gates.forEach(function (g, idx) { g.z -= dz0; g.rot += g.vrot * dt; if (g.z < 12) Object.assign(g, makeGate(2200, idx)); });
        return false;
      }

      if (finished) return false;
      timeLeft = Math.max(0, timeLeft - dt);
      if (timeLeft <= 0) {
        finished = true;
        audio.silence();
        return true; // just finished!
      }

      if (mode === 'stage') {
        var zBoost = Math.max(0, face.z) * 1.1 - Math.max(0, -face.z) * 0.32;
        var targetSp = (stage.baseSpeed + zBoost) * (boostT > 0 ? 1.42 : 1.0) * (fever ? 1.16 : 1.0);
        speed = lerp(speed, clamp(targetSp, 0.5, 2.8), clamp(dt * 5.5, 0, 1));
        fov = lerp(fov, clamp(420 - (speed - 0.8) * 110 - face.z * 70, 210, 540), clamp(dt * 6, 0, 1));

        vx = lerp(vx, face.x * 590, clamp(dt * 6.8, 0, 1));
        vy = lerp(vy, face.y * 450, clamp(dt * 6.8, 0, 1));
        camX = clamp(camX + vx * dt, -650, 650);
        camY = clamp(camY + vy * dt, -410, 410);
        camRoll = lerp(camRoll, clamp(face.x * 0.36, -0.65, 0.65), clamp(dt * 7, 0, 1));

        var dz = 465 * speed * dt;
        stars.forEach(function (s) { s.z -= dz * 1.2; if (s.z < 20) { s.z = 1950; s.x = camX + (Math.random() - 0.5) * 2400; s.y = camY + (Math.random() - 0.5) * 1500; } });

        gates.forEach(function (g, idx) {
          g.z -= dz; g.rot += g.vrot * dt;
          if (!g.cleared && g.z < 96 && g.z > 10) {
            if (Math.hypot(g.x - camX, g.y - camY) < g.r * 1.48) {
              g.cleared = true; passed++; combo++; maxCombo = Math.max(maxCombo, combo);
              var wasFever = fever; fever = combo >= 6;
              if (fever && !wasFever) { audio.playFever(); addPopup(b.w * 0.5, b.h * 0.34, '🔥 FEVER ×2!', '#fbbf24'); }
              var warpBonus = face.z > 0.25 ? 1.5 : 1.0;
              var pts = Math.round((150 + Math.min(6, combo) * 35) * (fever ? 2 : 1) * warpBonus);
              score += pts;
              if (g.crystal) { shattered++; shakeT = 0.18; audio.playShatter(combo); burst(b.w * 0.5, b.h * 0.5, '#fb7185', 24); }
              else { audio.playGate(combo, fever); burst(b.w * 0.5, b.h * 0.5, fever ? '#fbbf24' : themeAccent, 16); }
              addPopup(b.w * 0.5, b.h * 0.44, '+' + pts + (warpBonus > 1 ? ' WARP!' : ''), fever ? '#fbbf24' : themeGlow);
            }
          }
          if (g.z < 12) {
            if (!g.cleared && !g.crystal) { combo = 0; fever = false; }
            Object.assign(g, makeGate(2280, passed + idx));
          }
        });
        audio.setAmbient(true, clamp((speed - 0.5) / 1.9, 0, 1), stage.baseFreq);
      } else if (mode === 'zen') {
        swayV += (-sway * 2.8 + face.x * 1.8 - swayV * 1.4) * dt;
        sway = clamp(sway + swayV * dt, -0.42, 0.42);
        clouds.forEach(function (cl) { cl.z -= 48 * dt; if (cl.z < 90) { cl.z = 1850; cl.x = (Math.random() - 0.5) * 1600; } });
        for (var m = meteors.length - 1; m >= 0; m--) { meteors[m].x += meteors[m].vx * dt; meteors[m].y += meteors[m].vy * dt; meteors[m].life -= dt * 0.9; if (meteors[m].life <= 0) meteors.splice(m, 1); }
        audio.setAmbient(true, 0.14 + Math.sin(elapsed * 0.78) * 0.08, 98);
      } else if (mode === 'sniper') {
        var slowMo = face.z > 0.2 ? (1 - clamp((face.z - 0.2) * 0.75, 0, 0.6)) : 1;
        var dts = dt * slowMo;
        targets.forEach(function (tg) {
          tg.z -= 235 * dts; tg.x += tg.vx * dts; tg.y += tg.vy * dts; tg.rot += 1.4 * dts;
          if (Math.abs(tg.x) > 480) tg.vx *= -1;
          if (Math.abs(tg.y) > 290) tg.vy *= -1;
          if (tg.z < 90) { combo = 0; Object.assign(tg, makeTarget(1860)); }
        });
        for (var l = lasers.length - 1; l >= 0; l--) { lasers[l].life -= dt * 4.2; if (lasers[l].life <= 0) lasers.splice(l, 1); }
        audio.setAmbient(true, 0.22 * slowMo, 130.8);
      }
      return false;
    }

    function render(ctx, b, t, face) {
      var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5, diag = Math.hypot(w, h);
      var shX = shakeT > 0 ? (Math.random() - 0.5) * 12 * (shakeT / 0.22) : 0;
      var shY = shakeT > 0 ? (Math.random() - 0.5) * 12 * (shakeT / 0.22) : 0;

      ctx.save();
      ctx.translate(shX, shY);

      if (mode === 'zen') {
        var zg = ctx.createLinearGradient(0, 0, 0, h);
        zg.addColorStop(0, '#070b22'); zg.addColorStop(0.58, '#1e1948'); zg.addColorStop(1, '#4c264a');
        ctx.fillStyle = zg; ctx.fillRect(0, 0, w, h);
        stars.forEach(function (s) {
          var sx = ((s.x + 1200) / 2400) * w - sway * 45, sy = ((s.y + 750) / 1500) * h * 0.78 - face.y * 18;
          ctx.fillStyle = 'rgba(235,244,255,' + (0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2 + s.ph))).toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(sx, sy, s.sz * 0.7, 0, 6.28318); ctx.fill();
        });
        meteors.forEach(function (m) {
          ctx.save(); ctx.strokeStyle = 'rgba(251,191,36,' + clamp(m.life, 0, 1).toFixed(2) + ')'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 0.18, m.y - m.vy * 0.18); ctx.stroke(); ctx.restore();
        });
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(sway * 0.45);
        clouds.slice().sort(function (a, b2) { return b2.z - a.z; }).forEach(function (cl) {
          var sc = (380 + face.z * 90) / Math.max(60, cl.z), sx = (cl.x - sway * 300) * sc, sy = (cl.y - face.y * 90) * sc, rad = cl.r * sc;
          var cg = ctx.createRadialGradient(sx, sy, rad * 0.1, sx, sy, rad);
          cg.addColorStop(0, 'rgba(244,180,210,' + clamp(1 - cl.z / 1900, 0.04, 0.36).toFixed(2) + ')'); cg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(sx, sy, rad, 0, 6.28318); ctx.fill();
        });
        var phase = (elapsed % 8) / 8, inh = phase < 0.5, ease = 0.5 - 0.5 * Math.cos((inh ? phase * 2 : 2 - phase * 2) * Math.PI);
        var ringR = (54 + ease * 72) * (1 + face.z * 0.22);
        var halo = ctx.createRadialGradient(0, -18, 12, 0, -18, ringR * 1.45);
        halo.addColorStop(0, 'rgba(167,139,250,0.42)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, -18, ringR * 1.45, 0, 6.28318); ctx.fill();
        ctx.strokeStyle = inh ? '#a78bfa' : '#34d399'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(0, -18, ringR, 0, 6.28318); ctx.stroke();
        ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '800 20px system-ui,"Hiragino Sans",sans-serif';
        ctx.fillText(inh ? 'ゆっくり すって…' : 'ふーっと はいて…', 0, -18);
        ctx.restore(); ctx.restore();
        return;
      }

      if (mode === 'sniper') {
        var sfov = 420 + Math.max(0, face.z) * 180;
        var sbg = ctx.createRadialGradient(cx, cy, 30, cx, cy, Math.max(w, h) * 0.75);
        sbg.addColorStop(0, '#0a2436'); sbg.addColorStop(1, '#040912'); ctx.fillStyle = sbg; ctx.fillRect(0, 0, w, h);
        [360, 740, 1200, 1700].forEach(function (rz) {
          var sc = sfov / rz; ctx.strokeStyle = 'rgba(45,225,160,0.13)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(cx - face.x * 160 * sc, cy - face.y * 120 * sc, 540 * sc, 0, 6.28318); ctx.stroke();
        });
        var aimX = w * (0.5 + face.x * 0.42), aimY = h * (0.5 + face.y * 0.38), locked = false;
        targets.slice().sort(function (a, b2) { return b2.z - a.z; }).forEach(function (tg) {
          var p = proj(tg.x - face.x * 160, tg.y - face.y * 120, tg.z, sfov), sx = cx + p.x, sy = cy + p.y, rad = Math.max(8, tg.r * p.sc);
          var isL = Math.hypot(sx - aimX, sy - aimY) <= Math.max(40, rad * 1.45); if (isL) locked = true;
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(tg.rot);
          ctx.strokeStyle = isL ? '#ff6b6b' : tg.col; ctx.fillStyle = isL ? 'rgba(255,107,107,0.28)' : 'rgba(45,225,160,0.16)';
          ctx.lineWidth = isL ? 3.5 : 2; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = isL ? 20 : 10;
          ctx.beginPath(); for (var n = 0; n < 4; n++) { var a = (n / 4) * 6.28318; if (n === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
          ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        });
        lasers.forEach(function (l) { ctx.save(); ctx.strokeStyle = l.hit ? themeGlow : '#fb7185'; ctx.globalAlpha = clamp(l.life, 0, 1); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx, h); ctx.lineTo(l.x, l.y); ctx.stroke(); ctx.restore(); });
        ctx.save(); ctx.strokeStyle = locked ? '#ff6b6b' : themeAccent; ctx.lineWidth = locked ? 3 : 2;
        ctx.beginPath(); ctx.arc(aimX, aimY, locked ? 26 : 20, 0, 6.28318); ctx.stroke();
        if (face.z > 0.2) { ctx.fillStyle = themeGlow; ctx.font = '800 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('SLOW ZOOM', aimX, aimY - 34); }
        ctx.restore();
      } else {
        // STAGE RUN & ATTRACT 3D FLIGHT
        var activeAccent = fever ? '#fbbf24' : (mode === 'stage' ? stage.accent : themeAccent);
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-camRoll);
        var bg = ctx.createLinearGradient(0, -diag * 0.55, 0, diag * 0.55);
        bg.addColorStop(0, stage.bgTop); bg.addColorStop(0.5, stage.bgMid); bg.addColorStop(1, stage.bgBot);
        ctx.fillStyle = bg; ctx.fillRect(-diag, -diag, diag * 2, diag * 2);

        ctx.strokeStyle = activeAccent + '38'; ctx.lineWidth = 1.4;
        for (var gi = -8; gi <= 8; gi++) {
          var gx = gi * 180 - (camX % 180), p1 = proj(gx, 260 - camY, 90), p2 = proj(gx, 260 - camY, 1800);
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
        var zOff = (t * 465 * speed) % 160;
        for (var gk = 1; gk <= 12; gk++) {
          var zz = gk * 160 - zOff; if (zz < 35) continue;
          var pL = proj(-1600, 260 - camY, zz), pR = proj(1600, 260 - camY, zz);
          ctx.globalAlpha = clamp(1 - zz / 1900, 0.05, 0.48);
          ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pR.x, pR.y); ctx.stroke();
        }
        ctx.globalAlpha = 1;

        stars.forEach(function (s) {
          var p = proj(s.x - camX, s.y - camY, s.z), pp = proj(s.x - camX, s.y - camY, s.z + 52 * speed);
          ctx.strokeStyle = fever ? 'rgba(253,230,138,' + clamp(1 - s.z / 1950, 0.08, 0.92).toFixed(2) + ')' : 'rgba(216,244,255,' + clamp(1 - s.z / 1950, 0.08, 0.92).toFixed(2) + ')';
          ctx.lineWidth = Math.max(1, s.sz * p.sc * 2.2);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(pp.x, pp.y); ctx.stroke();
        });

        gates.slice().sort(function (a, b2) { return b2.z - a.z; }).forEach(function (g) {
          if (g.cleared) return;
          var p = proj(g.x - camX, g.y - camY, g.z), rad = g.r * p.sc;
          if (rad < 2 || rad > diag) return;
          var al = clamp(1 - g.z / 2250, 0.08, 0.96), col = g.crystal ? '#fb7185' : activeAccent;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(g.rot); ctx.globalAlpha = al;
          ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.6, 4.6 * p.sc * 2.4); ctx.shadowColor = col; ctx.shadowBlur = 14 * al;
          if (g.crystal) {
            ctx.fillStyle = 'rgba(251,113,133,0.24)'; ctx.beginPath();
            ctx.moveTo(0, -rad); ctx.lineTo(rad * 0.68, 0); ctx.lineTo(0, rad); ctx.lineTo(-rad * 0.68, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
          } else if (stage.gateShape === 'ring') {
            ctx.beginPath(); ctx.arc(0, 0, rad, 0, 6.28318); ctx.stroke();
          } else if (stage.gateShape === 'clock') {
            ctx.beginPath(); ctx.arc(0, 0, rad, 0, 6.28318); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -rad * 0.66); ctx.moveTo(0, 0); ctx.lineTo(rad * 0.44, rad * 0.2); ctx.stroke();
          } else {
            var sides = stage.gateShape === 'prism' ? 3 : 6;
            ctx.beginPath();
            for (var n = 0; n < sides; n++) { var a = (n / sides) * 6.28318; if (n === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
            ctx.closePath(); ctx.stroke();
          }
          ctx.restore();
        });
        ctx.restore();

        if (mode === 'stage') {
          ctx.save();
          var rx = cx + face.x * 54, ry = cy + face.y * 42;
          ctx.strokeStyle = fever ? '#fbbf24' : 'rgba(248,250,252,0.45)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(rx, ry, 14, 0, 6.28318); ctx.stroke();
          ctx.restore();
        }
      }

      // 共通粒子・波紋・スコアポップアップ
      ctx.save();
      sparks.forEach(function (sp) { ctx.fillStyle = sp.col; ctx.globalAlpha = clamp(sp.life, 0, 1); ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.sz, 0, 6.28318); ctx.fill(); });
      ripples.forEach(function (rp) { ctx.strokeStyle = rp.col; ctx.globalAlpha = clamp(rp.a, 0, 1); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, rp.r, 0, 6.28318); ctx.stroke(); });
      popups.forEach(function (pp) {
        ctx.globalAlpha = clamp(pp.life, 0, 1); ctx.fillStyle = pp.col; ctx.font = '900 20px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(pp.text, pp.x, pp.y);
      });
      ctx.restore();
      ctx.restore();
    }

    function getResult() {
      if (mode === 'stage') {
        var sr = calcStarsAndRank(score, stage.starScores);
        return { mode: 'stage', stage: stage, score: score, stars: sr.stars, rank: sr.rank, maxCombo: maxCombo, passed: passed, shattered: shattered };
      }
      if (mode === 'sniper') {
        var sr2 = calcStarsAndRank(score, [1200, 2600, 4200]);
        return { mode: 'sniper', title: 'SNIPER RUSH', score: score, stars: sr2.stars, rank: sr2.rank, maxCombo: maxCombo, shattered: shattered };
      }
      return { mode: 'zen', title: 'ZEN GLIDE', wishes: wishes, stars: 3, rank: 'ZEN' };
    }

    function getHud() {
      return { mode: mode, stage: stage, timeLeft: Math.ceil(timeLeft), score: score, combo: combo, fever: fever, speedPct: Math.round(speed * 100), wishes: wishes };
    }

    return {
      STAGES: STAGES,
      setTheme: setTheme,
      startAttract: startAttract,
      startStage: startStage,
      startZen: startZen,
      startSniper: startSniper,
      onPulse: onPulse,
      update: update,
      render: render,
      getResult: getResult,
      getHud: getHud
    };
  }

  return { STAGES: STAGES, calcStarsAndRank: calcStarsAndRank, createEngine: createEngine };
}));
