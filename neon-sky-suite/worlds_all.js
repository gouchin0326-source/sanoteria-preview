(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyWorlds = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON SKY SUITE — 4ジャンル完全プロシージャル 3D ワールドプラグイン群
  // 共通契約 (WorldPlugin): id, title, genre, color, controls[], init(audio), update(dt, face, bounds, audio), render(ctx, bounds, t, face), onPulse(face, bounds, audio), statusText()
  // すべて 3軸顔入力 (face.x, face.y, face.z, face.blink) ＋ タッチ/マウス両対応！

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  var PENTA = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];

  /* =========================================================================
   * GENRE 1: 爽快 3D フライト — NEON SKY STREAM 2.0
   * ========================================================================= */
  function createSkyStreamWorld() {
    var camX = 0, camY = 0, camRoll = 0, vx = 0, vy = 0, fov = 380, speed = 1.0, boostT = 0;
    var passed = 0, shattered = 0, stars = [], gates = [], sparks = [], ripples = [];

    function makeGate(z, idx) {
      var crystal = (idx % 4 === 3);
      return {
        x: (Math.random() - 0.5) * 900,
        y: (Math.random() - 0.5) * 520,
        z: z, r: crystal ? 76 : 138, rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 1.1, crystal: crystal, cleared: false
      };
    }

    function proj(x, y, z) { var sc = fov / Math.max(25, z); return { x: x * sc, y: y * sc, sc: sc }; }

    function burst(x, y, col, n) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, s = 130 + Math.random() * 380;
        sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, sz: 2.5 + Math.random() * 4.5, col: col });
      }
    }

    return {
      id: 'sky_stream',
      title: 'NEON SKY STREAM 2.0',
      genre: '✈️ 爽快3Dフライト',
      color: '#38bdf8',
      controls: ['顔X/Y：360度3D滑空', '顔前傾(Z+)：超音速FOVワープ', 'まばたき/タップ：結晶粉砕パルス'],
      init: function () {
        camX = 0; camY = 0; camRoll = 0; vx = 0; vy = 0; fov = 380; speed = 1.0; boostT = 0;
        passed = 0; shattered = 0; sparks = []; ripples = [];
        stars = [];
        for (var i = 0; i < 120; i++) stars.push({ x: (Math.random() - 0.5) * 2400, y: (Math.random() - 0.5) * 1500, z: 60 + Math.random() * 1900, sz: 1.5 + Math.random() * 3 });
        gates = [];
        for (var g = 0; g < 14; g++) gates.push(makeGate(280 + g * 165, g));
      },
      onPulse: function (face, b, audio) {
        boostT = 0.85;
        ripples.push({ r: 22, a: 0.95, col: '#38bdf8' });
        var target = gates.filter(function (g) { return !g.cleared && g.z > 60 && g.z < 920; }).sort(function (a, b2) { return a.z - b2.z; })[0];
        if (target && target.crystal) {
          target.cleared = true; shattered++; passed++;
          audio.playShatter(1.1);
          burst(b.w * 0.5, b.h * 0.5, '#fb7185', 28);
        } else {
          audio.playTone(330, 0.32, 'triangle', 0.16, 740);
        }
      },
      update: function (dt, face, b, audio) {
        boostT = Math.max(0, boostT - dt);
        var targetSp = (1.05 + Math.max(0, face.z) * 1.15 - Math.max(0, -face.z) * 0.35) * (boostT > 0 ? 1.45 : 1.0);
        speed = lerp(speed, clamp(targetSp, 0.45, 2.7), clamp(dt * 5.5, 0, 1));
        fov = lerp(fov, clamp(420 - (speed - 0.8) * 115 - face.z * 70, 210, 540), clamp(dt * 6, 0, 1));

        vx = lerp(vx, face.x * 580, clamp(dt * 6.5, 0, 1));
        vy = lerp(vy, face.y * 440, clamp(dt * 6.5, 0, 1));
        camX = clamp(camX + vx * dt, -640, 640);
        camY = clamp(camY + vy * dt, -400, 400);
        camRoll = lerp(camRoll, clamp(face.x * 0.36, -0.65, 0.65), clamp(dt * 7, 0, 1));

        var dz = 470 * speed * dt;
        stars.forEach(function (s) {
          s.z -= dz * 1.18;
          if (s.z < 20) { s.z = 1950; s.x = camX + (Math.random() - 0.5) * 2400; s.y = camY + (Math.random() - 0.5) * 1500; }
        });

        gates.forEach(function (g, idx) {
          g.z -= dz; g.rot += g.vrot * dt;
          if (!g.cleared && g.z < 95 && g.z > 10) {
            if (Math.hypot(g.x - camX, g.y - camY) < g.r * 1.45) {
              g.cleared = true; passed++;
              if (g.crystal) { shattered++; audio.playShatter(1.0); burst(b.w * 0.5, b.h * 0.5, '#fb7185', 24); }
              else {
                var n = PENTA[passed % PENTA.length];
                audio.playTone(n, 0.34, 'triangle', 0.16);
                audio.playTone(n * 1.5, 0.44, 'sine', 0.08);
                burst(b.w * 0.5, b.h * 0.5, '#38bdf8', 16);
              }
            }
          }
          if (g.z < 12) Object.assign(g, makeGate(2280, passed + idx));
        });

        for (var i = sparks.length - 1; i >= 0; i--) { var sp = sparks[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt * 1.6; if (sp.life <= 0) sparks.splice(i, 1); }
        for (var r = ripples.length - 1; r >= 0; r--) { ripples[r].r += 380 * dt; ripples[r].a -= dt * 1.3; if (ripples[r].a <= 0) ripples.splice(r, 1); }

        audio.setSynthVoice(false);
        audio.setAmbient(true, clamp((speed - 0.45) / 1.8, 0, 1), 110);
      },
      render: function (ctx, b, t, face) {
        var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5, diag = Math.hypot(w, h);
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-camRoll);
        var grad = ctx.createLinearGradient(0, -diag * 0.55, 0, diag * 0.55);
        grad.addColorStop(0, '#020718'); grad.addColorStop(0.5, '#0b1940'); grad.addColorStop(1, '#1d0d3d');
        ctx.fillStyle = grad; ctx.fillRect(-diag, -diag, diag * 2, diag * 2);

        // 水平3Dグリッド
        ctx.strokeStyle = 'rgba(56,189,248,0.22)'; ctx.lineWidth = 1.4;
        for (var i = -8; i <= 8; i++) {
          var x1 = i * 180 - (camX % 180);
          var p1 = proj(x1, 260 - camY, 90), p2 = proj(x1, 260 - camY, 1800);
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        }
        var zOff = (t * 470 * speed) % 160;
        for (var k = 1; k <= 12; k++) {
          var zz = k * 160 - zOff; if (zz < 35) continue;
          var pL = proj(-1600, 260 - camY, zz), pR = proj(1600, 260 - camY, zz);
          ctx.globalAlpha = clamp(1 - zz / 1900, 0.05, 0.48);
          ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pR.x, pR.y); ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // 高速スターストリーム
        stars.forEach(function (s) {
          var p = proj(s.x - camX, s.y - camY, s.z), pp = proj(s.x - camX, s.y - camY, s.z + 50 * speed);
          ctx.strokeStyle = 'rgba(210,242,255,' + clamp(1 - s.z / 1950, 0.08, 0.92).toFixed(2) + ')';
          ctx.lineWidth = Math.max(1, s.sz * p.sc * 2.2);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(pp.x, pp.y); ctx.stroke();
        });

        // 3Dゲート＆結晶（奥→手前）
        gates.slice().sort(function (a, b2) { return b2.z - a.z; }).forEach(function (g) {
          if (g.cleared) return;
          var p = proj(g.x - camX, g.y - camY, g.z), rad = g.r * p.sc;
          if (rad < 2 || rad > diag) return;
          var al = clamp(1 - g.z / 2250, 0.08, 0.96);
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(g.rot); ctx.globalAlpha = al;
          var col = g.crystal ? '#fb7185' : '#38bdf8';
          ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.6, 4.5 * p.sc * 2.4); ctx.shadowColor = col; ctx.shadowBlur = 14 * al;
          if (g.crystal) {
            ctx.fillStyle = 'rgba(251,113,133,0.24)'; ctx.beginPath();
            ctx.moveTo(0, -rad); ctx.lineTo(rad * 0.68, 0); ctx.lineTo(0, rad); ctx.lineTo(-rad * 0.68, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
          } else {
            ctx.beginPath();
            for (var n = 0; n < 6; n++) { var a = (n / 6) * Math.PI * 2; if (n === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
            ctx.closePath(); ctx.stroke();
          }
          ctx.restore();
        });
        ctx.restore();

        // 中央フライト照準＋粒子＋波紋
        ctx.save();
        var rx = cx + face.x * 52, ry = cy + face.y * 40;
        ctx.strokeStyle = 'rgba(248,250,252,0.42)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(rx, ry, 14, 0, Math.PI * 2); ctx.stroke();
        sparks.forEach(function (sp) { ctx.fillStyle = sp.col; ctx.globalAlpha = clamp(sp.life, 0, 1); ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.sz, 0, Math.PI * 2); ctx.fill(); });
        ripples.forEach(function (rp) { ctx.strokeStyle = rp.col; ctx.globalAlpha = clamp(rp.a, 0, 1); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, rp.r, 0, Math.PI * 2); ctx.stroke(); });
        ctx.restore();
      },
      statusText: function () { return '速度 ' + Math.round(speed * 100) + '% ／ 通過 ' + passed + (shattered ? ' ／ 粉砕 ' + shattered : ''); }
    };
  }

  /* =========================================================================
   * GENRE 2: 癒やし・1分メンタルケア — STARLIGHT HAMMOCK（星空ハンモック＆深呼吸）
   * ========================================================================= */
  function createHammockWorld() {
    var sway = 0, swayV = 0, breathT = 0, meteors = [], clouds = [], stars = [], wishes = 0;

    return {
      id: 'starlight_hammock',
      title: 'STARLIGHT HAMMOCK',
      genre: '🌙 癒やし・深呼吸',
      color: '#a78bfa',
      controls: ['顔X：ハンモックのやさしい揺れ', '顔Z：呼吸リングの近さ調整', 'まばたき/タップ：流れ星と風鈴和音'],
      init: function () {
        sway = 0; swayV = 0; breathT = 0; wishes = 0; meteors = [];
        stars = [];
        for (var i = 0; i < 110; i++) stars.push({ x: Math.random(), y: Math.random() * 0.78, sz: 0.8 + Math.random() * 2.2, ph: Math.random() * 6.28 });
        clouds = [];
        for (var c = 0; c < 12; c++) clouds.push({ x: (Math.random() - 0.5) * 1600, y: 120 + Math.random() * 220, z: 220 + c * 140, r: 120 + Math.random() * 140 });
      },
      onPulse: function (face, b, audio) {
        wishes++;
        meteors.push({ x: b.w * (0.2 + Math.random() * 0.6), y: b.h * (0.08 + Math.random() * 0.25), vx: (Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 160), vy: 110 + Math.random() * 90, life: 1 });
        var base = PENTA[wishes % 5];
        audio.playChord([base, base * 1.25, base * 1.5], 0.85, 'sine', 0.14);
      },
      update: function (dt, face, b, audio) {
        breathT += dt;
        // ばね振り子ハンモック（顔をわずかに傾けると心地よく揺れる）
        swayV += (-sway * 2.8 + face.x * 1.8 - swayV * 1.4) * dt;
        sway = clamp(sway + swayV * dt, -0.42, 0.42);
        clouds.forEach(function (cl) { cl.z -= 48 * dt; if (cl.z < 90) { cl.z = 1850; cl.x = (Math.random() - 0.5) * 1600; } });
        for (var i = meteors.length - 1; i >= 0; i--) { var m = meteors[i]; m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dt * 0.9; if (m.life <= 0) meteors.splice(i, 1); }
        audio.setSynthVoice(false);
        audio.setAmbient(true, 0.14 + Math.sin(breathT * 0.78) * 0.08, 98);
      },
      render: function (ctx, b, t, face) {
        var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5;
        ctx.save();
        var g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#070b22'); g.addColorStop(0.58, '#1e1948'); g.addColorStop(1, '#4c264a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

        // 瞬く星空（視差あり）
        stars.forEach(function (s) {
          var al = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.1 + s.ph));
          ctx.fillStyle = 'rgba(235,244,255,' + al.toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(s.x * w - sway * 48, s.y * h - face.y * 20, s.sz, 0, Math.PI * 2); ctx.fill();
        });

        // 流れ星
        meteors.forEach(function (m) {
          ctx.save(); ctx.strokeStyle = 'rgba(251,191,36,' + clamp(m.life, 0, 1).toFixed(2) + ')'; ctx.lineWidth = 3;
          ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 14;
          ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 0.18, m.y - m.vy * 0.18); ctx.stroke(); ctx.restore();
        });

        // 3D 雲海（奥からゆったり流れる）
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(sway * 0.45);
        clouds.slice().sort(function (a, b2) { return b2.z - a.z; }).forEach(function (cl) {
          var sc = (380 + face.z * 90) / Math.max(60, cl.z);
          var sx = (cl.x - sway * 300) * sc, sy = (cl.y - face.y * 90) * sc, rad = cl.r * sc;
          var al = clamp(1 - cl.z / 1900, 0.04, 0.36);
          var cg = ctx.createRadialGradient(sx, sy, rad * 0.1, sx, sy, rad);
          cg.addColorStop(0, 'rgba(244,180,210,' + al.toFixed(2) + ')'); cg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
        });

        // 8秒サイクルの3D深呼吸ガイド光輪（4秒吸う／4秒吐く）
        var phase = (breathT % 8) / 8;
        var inhale = phase < 0.5;
        var pNorm = inhale ? (phase * 2) : (2 - phase * 2);
        var ease = 0.5 - 0.5 * Math.cos(pNorm * Math.PI);
        var ringR = (54 + ease * 72) * (1 + face.z * 0.22);
        var halo = ctx.createRadialGradient(0, -24, 12, 0, -24, ringR * 1.45);
        halo.addColorStop(0, 'rgba(167,139,250,0.42)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, -24, ringR * 1.45, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = inhale ? '#a78bfa' : '#34d399'; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, -24, ringR, 0, Math.PI * 2); ctx.stroke();

        ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '800 20px system-ui, "Hiragino Sans", sans-serif';
        ctx.fillText(inhale ? 'ゆっくり すって…' : 'ふーっと はいて…', 0, -24);
        ctx.restore(); ctx.restore();
      },
      statusText: function () { return '流れ星 ' + wishes + ' 個 ／ 8秒ゆったり呼吸中'; }
    };
  }

  /* =========================================================================
   * GENRE 3: 脳トレ・3D空間ゲーム — BLINK SNIPER 3D（3D照準＆瞬きロック撃破）
   * ========================================================================= */
  function createBlinkSniperWorld() {
    var score = 0, combo = 0, bestCombo = 0, targets = [], sparks = [], lasers = [];

    function spawnTarget(z) {
      return {
        x: (Math.random() - 0.5) * 760,
        y: (Math.random() - 0.5) * 440,
        z: z, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 70,
        r: 68, hue: Math.random() > 0.3 ? '#2de1a0' : '#fbbf24', rot: Math.random() * 6.28
      };
    }

    function proj(x, y, z, fov) { var sc = fov / Math.max(40, z); return { x: x * sc, y: y * sc, sc: sc }; }

    function aimPos(face, b) {
      return { sx: b.w * (0.5 + face.x * 0.42), sy: b.h * (0.5 + face.y * 0.38) };
    }

    return {
      id: 'blink_sniper',
      title: 'BLINK SNIPER 3D',
      genre: '🎯 3D空間ゲーム',
      color: '#2de1a0',
      controls: ['顔X/Y：3D照準を合わせる', '顔前傾(Z+)：スローモーション精密ズーム', 'まばたき/タップ：ロック撃破コンボ'],
      init: function () {
        score = 0; combo = 0; bestCombo = 0; sparks = []; lasers = []; targets = [];
        for (var i = 0; i < 8; i++) targets.push(spawnTarget(420 + i * 210));
      },
      onPulse: function (face, b, audio) {
        var aim = aimPos(face, b), fov = 420 + Math.max(0, face.z) * 180;
        var hit = null, bestDist = Infinity;
        targets.forEach(function (tg) {
          var p = proj(tg.x - face.x * 160, tg.y - face.y * 120, tg.z, fov);
          var sx = b.w * 0.5 + p.x, sy = b.h * 0.5 + p.y, rr = Math.max(38, tg.r * p.sc * 1.45);
          var d = Math.hypot(sx - aim.sx, sy - aim.sy);
          if (d <= rr && d < bestDist) { bestDist = d; hit = { tg: tg, sx: sx, sy: sy }; }
        });
        lasers.push({ x: aim.sx, y: aim.sy, hit: !!hit, life: 1 });
        if (hit) {
          combo++; bestCombo = Math.max(bestCombo, combo);
          score += 100 * Math.min(5, combo);
          audio.playShatter(0.9 + Math.min(0.5, combo * 0.08));
          audio.playTone(PENTA[combo % PENTA.length], 0.24, 'triangle', 0.16);
          for (var i = 0; i < 22; i++) {
            var a = Math.random() * 6.28, s = 120 + Math.random() * 340;
            sparks.push({ x: hit.sx, y: hit.sy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, col: hit.tg.hue });
          }
          Object.assign(hit.tg, spawnTarget(1880));
        } else {
          combo = 0;
          audio.playTone(190, 0.14, 'sine', 0.1, 140);
        }
      },
      update: function (dt, face, b, audio) {
        // 顔を近づける（Z+）とスローモーション精密エイム発動！
        var slowMo = face.z > 0.2 ? (1 - clamp((face.z - 0.2) * 0.75, 0, 0.6)) : 1.0;
        var dts = dt * slowMo;
        targets.forEach(function (tg) {
          tg.z -= 230 * dts; tg.x += tg.vx * dts; tg.y += tg.vy * dts; tg.rot += 1.4 * dts;
          if (Math.abs(tg.x) > 480) tg.vx *= -1;
          if (Math.abs(tg.y) > 290) tg.vy *= -1;
          if (tg.z < 90) { combo = 0; Object.assign(tg, spawnTarget(1850)); }
        });
        for (var i = sparks.length - 1; i >= 0; i--) { var sp = sparks[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt * 1.8; if (sp.life <= 0) sparks.splice(i, 1); }
        for (var l = lasers.length - 1; l >= 0; l--) { lasers[l].life -= dt * 4.2; if (lasers[l].life <= 0) lasers.splice(l, 1); }
        audio.setSynthVoice(false);
        audio.setAmbient(true, 0.25 * slowMo, 130.8);
      },
      render: function (ctx, b, t, face) {
        var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5, fov = 420 + Math.max(0, face.z) * 180;
        var bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, Math.max(w, h) * 0.75);
        bg.addColorStop(0, '#0a2233'); bg.addColorStop(1, '#040912');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

        // 3D ターゲット奥行きリング
        [360, 720, 1180, 1680].forEach(function (rz) {
          var sc = fov / rz;
          ctx.strokeStyle = 'rgba(45,225,160,0.13)'; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(cx - face.x * 160 * sc, cy - face.y * 120 * sc, 540 * sc, 0, Math.PI * 2); ctx.stroke();
        });

        var aim = aimPos(face, b);
        var lockedAny = false;
        targets.slice().sort(function (a, b2) { return b2.z - a.z; }).forEach(function (tg) {
          var p = proj(tg.x - face.x * 160, tg.y - face.y * 120, tg.z, fov);
          var sx = cx + p.x, sy = cy + p.y, rad = Math.max(8, tg.r * p.sc);
          var isLock = Math.hypot(sx - aim.sx, sy - aim.sy) <= Math.max(38, rad * 1.45);
          if (isLock) lockedAny = true;
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(tg.rot);
          ctx.strokeStyle = isLock ? '#ff6b6b' : tg.hue; ctx.fillStyle = isLock ? 'rgba(255,107,107,0.28)' : 'rgba(45,225,160,0.16)';
          ctx.lineWidth = isLock ? 3.5 : 2; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = isLock ? 22 : 10;
          ctx.beginPath();
          for (var n = 0; n < 4; n++) { var a = (n / 4) * Math.PI * 2; if (n === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
          ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        });

        // レーザー＆粒子
        lasers.forEach(function (l) {
          ctx.save(); ctx.strokeStyle = l.hit ? '#2de1a0' : '#fb7185'; ctx.globalAlpha = clamp(l.life, 0, 1); ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(cx, h); ctx.lineTo(l.x, l.y); ctx.stroke(); ctx.restore();
        });
        sparks.forEach(function (sp) { ctx.fillStyle = sp.col; ctx.globalAlpha = clamp(sp.life, 0, 1); ctx.beginPath(); ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2); ctx.fill(); });

        // 照準レティクル（ロックオン時に赤く発光）
        ctx.save(); ctx.globalAlpha = 1;
        ctx.strokeStyle = lockedAny ? '#ff6b6b' : '#38bdf8'; ctx.lineWidth = lockedAny ? 3 : 2;
        ctx.beginPath(); ctx.arc(aim.sx, aim.sy, lockedAny ? 26 : 20, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(aim.sx - 32, aim.sy); ctx.lineTo(aim.sx - 12, aim.sy); ctx.moveTo(aim.sx + 12, aim.sy); ctx.lineTo(aim.sx + 32, aim.sy);
        ctx.moveTo(aim.sx, aim.sy - 32); ctx.lineTo(aim.sx, aim.sy - 12); ctx.moveTo(aim.sx, aim.sy + 12); ctx.lineTo(aim.sx, aim.sy + 32); ctx.stroke();
        if (face.z > 0.2) { ctx.fillStyle = '#2de1a0'; ctx.font = '800 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('SLOW ZOOM', aim.sx, aim.sy - 34); }
        ctx.restore();
      },
      statusText: function () { return 'SCORE ' + score + ' ／ コンボ ' + combo + '（最高 ' + bestCombo + '）'; }
    };
  }

  /* =========================================================================
   * GENRE 4: 空間楽器・アート創造 — AURORA SYNTH 3D（3軸万華鏡＆天空シンセ）
   * ========================================================================= */
  function createAuroraSynthWorld() {
    var trail = [], noteIdx = 0, chordCount = 0;

    return {
      id: 'aurora_synth',
      title: 'AURORA SYNTH 3D',
      genre: '🎵 空間楽器・アート',
      color: '#f472b6',
      controls: ['顔X：ペンタトニック音階（不協和音ゼロ）', '顔Y：音の明るさ＆万華鏡の広がり', '顔Z/まばたき：和音バースト＆3D開花'],
      init: function () { trail = []; noteIdx = 4; chordCount = 0; },
      onPulse: function (face, b, audio) {
        chordCount++;
        var i = clamp(Math.floor((face.x * 0.5 + 0.5) * 7), 0, 6);
        audio.playChord([PENTA[i], PENTA[i + 2], PENTA[i + 4]], 0.7, 'triangle', 0.16);
        for (var k = 0; k < 8; k++) {
          trail.push({ r: 50 + k * 24, a: (k / 8) * 6.28, z: 0.9, hue: (chordCount * 47 + k * 25) % 360, life: 1.0, burst: true });
        }
      },
      update: function (dt, face, b, audio) {
        var idx = clamp(Math.floor((face.x * 0.5 + 0.5) * PENTA.length), 0, PENTA.length - 1);
        noteIdx = idx;
        var freq = PENTA[idx];
        var cutoff = 420 + (1 - (face.y * 0.5 + 0.5)) * 2200 + Math.max(0, face.z) * 1400;
        var vol = 0.06 + Math.min(0.14, (Math.abs(face.x) + Math.abs(face.y) + Math.max(0, face.z)) * 0.09);
        audio.setAmbient(false);
        audio.setSynthVoice(true, freq, cutoff, vol);

        trail.push({
          r: 40 + Math.hypot(face.x, face.y) * 170 * (1 + face.z * 0.35),
          a: Math.atan2(face.y, face.x),
          z: 1.0,
          hue: (idx * 34 + (face.z + 1) * 60) % 360,
          life: 1.0, burst: false
        });
        if (trail.length > 90) trail.shift();
        for (var i = trail.length - 1; i >= 0; i--) {
          trail[i].z += dt * (1.2 + Math.max(0, face.z));
          trail[i].life -= dt * 0.55;
          if (trail[i].life <= 0) trail.splice(i, 1);
        }
      },
      render: function (ctx, b, t, face) {
        var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5;
        ctx.fillStyle = '#070614'; ctx.fillRect(0, 0, w, h);

        // 6回対称の3Dオーロラ万華鏡
        var sym = 6;
        ctx.save(); ctx.translate(cx, cy);
        trail.forEach(function (pt) {
          var sc = 1.2 / Math.max(0.4, pt.z);
          var rad = pt.r * sc * (Math.min(w, h) / 480);
          var sz = (pt.burst ? 14 : 9) * sc * pt.life;
          ctx.fillStyle = 'hsla(' + pt.hue + ', 92%, 68%, ' + clamp(pt.life * 0.85, 0, 1).toFixed(2) + ')';
          for (var s = 0; s < sym; s++) {
            var ang = pt.a + (s / sym) * Math.PI * 2 + t * 0.25;
            ctx.beginPath(); ctx.arc(Math.cos(ang) * rad, Math.sin(ang) * rad, Math.max(1.5, sz), 0, Math.PI * 2); ctx.fill();
          }
        });

        // 中央に現在の音階リングを表示
        var coreR = 26 + Math.max(0, face.z) * 28;
        ctx.strokeStyle = 'hsl(' + (noteIdx * 34) + ', 92%, 72%)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, coreR, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      },
      statusText: function () {
        var names = ['ド', 'レ', 'ミ', 'ソ', 'ラ', '高いド', '高いレ', '高いミ', '高いソ', '高いラ'];
        return '演奏中：' + names[noteIdx] + ' ／ 和音開花 ' + chordCount + ' 回';
      }
    };
  }

  function createAllWorlds() {
    return [
      createSkyStreamWorld(),
      createHammockWorld(),
      createBlinkSniperWorld(),
      createAuroraSynthWorld()
    ];
  }

  return { createAllWorlds: createAllWorlds };
}));
