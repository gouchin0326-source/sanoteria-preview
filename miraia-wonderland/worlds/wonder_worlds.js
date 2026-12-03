(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaWonderWorlds = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // MIRAIA 不思議のワールド・プラグインエンジン（全5ワールド・1分体験）
  // 強制タスク・ゲームオーバー・失敗音は一切なし。
  // 動画を見るようなわずかな首の動き・ほほえみ・まばたき・ため息に世界がやさしく呼応する。

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var WORLDS = [
    {
      id: 'quiet_tide', icon: '🌊', title: '深海ゆらぎ鏡', moodTag: 'いやし・ほっこり',
      desc: '首をそっと傾けると水流がゆらぎ、まばたきで光の波紋、ため息で虹の泡が浮かぶ静かな海。',
      gestureHint: 'そっと首を傾けて水流 · まばたきで波紋 · ほほえみで珊瑚が光る',
      accent: '#38bdf8', dropColor: '#7dd3fc', baseFreq: 146.83
    },
    {
      id: 'star_hammock', icon: '🌙', title: 'まどろみ星屑ハンモック', moodTag: 'まったり・安心',
      desc: '三日月のハンモックに揺られ、まばたきで流れ星、ほほえみで星座の花がひらく夜空。',
      gestureHint: 'ゆらゆら首で星が揺れる · まばたきで流れ星 · ほほえみで星座の花',
      accent: '#a78bfa', dropColor: '#c4b5fd', baseFreq: 130.81
    },
    {
      id: 'smile_prism', icon: '🌸', title: '万華鏡プリズム庭園', moodTag: 'うきうき・創造',
      desc: 'わずかなほほえみで光の万華鏡が咲き、ウインクで蝶が舞う、アリスだけのステンドグラス庭園。',
      gestureHint: 'ふっとほほえむと花が咲く · ウインクで光の蝶 · 首かしげで万華鏡が回る',
      accent: '#f472b6', dropColor: '#fbcfe8', baseFreq: 174.61
    },
    {
      id: 'tea_clock', icon: '⏱', title: '逆さ時計のお茶会', moodTag: 'ふしぎ・わくわく',
      desc: '無重力に浮かぶ懐中時計とティーカップ。まばたきで時が巻き戻り、笑顔で星の紅茶が注がれる。',
      gestureHint: '顔の向きでお茶会が巡る · まばたきで時が逆回転 · 眉上げでカップがふわり',
      accent: '#fbbf24', dropColor: '#fde68a', baseFreq: 164.81
    },
    {
      id: 'gravity_bloom', icon: '💎', title: '光の結晶ほぐし鏡', moodTag: 'すっきり・解放',
      desc: 'もやもや結晶をそっと見つめて、まばたきやため息でふわりと粉砕。ほほえむと金の蝶へ変わる。',
      gestureHint: '近づくと光が集まる · まばたき/口開きで結晶がほどける · ほほえみで蝶が舞う',
      accent: '#2de1a0', dropColor: '#6ee7b7', baseFreq: 196.00
    }
  ];

  // 今の表情と未発見ワールドのバランスから、一番ほっこりする扉を選ぶ
  function pickWorldForMood(face, discoveredMap) {
    var f = face || {};
    var disc = discoveredMap || {};
    var unseen = WORLDS.filter(function (w) { return !disc[w.id]; });
    // 表情特徴が明確なら共鳴ワールドを優先、そうでなければ未発見の扉を優先してワクワク感を演出
    if ((f.frown || 0) > 0.38) return WORLDS[4]; // gravity_bloom
    if ((f.smile || 0) > 0.42 && !disc.smile_prism) return WORLDS[2]; // smile_prism
    if (f.eyesClosed && !disc.star_hammock) return WORLDS[1]; // star_hammock
    if ((f.browUp || 0) > 0.38 && !disc.tea_clock) return WORLDS[3]; // tea_clock
    if (unseen.length > 0) return unseen[0];
    // 全発見後は表情に応じてローテーション
    if ((f.smile || 0) > 0.35) return WORLDS[2];
    if ((f.calm || 0) > 0.65) return Math.random() > 0.5 ? WORLDS[0] : WORLDS[1];
    return WORLDS[Math.floor(Math.random() * WORLDS.length)];
  }

  function createRunner() {
    var world = WORLDS[0];
    var duration = 60, elapsed = 0, timeLeft = 60, finished = false;
    var blooms = 0, ripplesCount = 0, bubblesCount = 0, butterfliesCount = 0;
    var smileCd = 0, jawCd = 0, reverseTimeT = 0;
    var sway = 0, swayV = 0, rotAngle = 0;

    var stars = [], ripples = [], bubbles = [], petals = [], butterflies = [], jellies = [], teacups = [], crystals = [], meteors = [];

    function initWorld(worldObj, durSec) {
      world = worldObj || WORLDS[0];
      duration = typeof durSec === 'number' && durSec > 5 ? durSec : 60;
      elapsed = 0; timeLeft = duration; finished = false;
      blooms = 0; ripplesCount = 0; bubblesCount = 0; butterfliesCount = 0;
      smileCd = 0; jawCd = 0; reverseTimeT = 0; sway = 0; swayV = 0; rotAngle = 0;
      ripples = []; bubbles = []; petals = []; butterflies = []; meteors = [];

      stars = [];
      for (var i = 0; i < 85; i++) {
        stars.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.9, sz: 1.2 + Math.random() * 2.4, ph: Math.random() * 6.28 });
      }
      jellies = [];
      for (var j = 0; j < 7; j++) {
        jellies.push({ x: 0.14 + (j / 6) * 0.72, y: 0.25 + Math.random() * 0.55, r: 22 + Math.random() * 20, ph: Math.random() * 6.28, hue: j % 2 === 0 ? '#7dd3fc' : '#c4b5fd' });
      }
      teacups = [];
      for (var c = 0; c < 6; c++) {
        teacups.push({ a: (c / 6) * 6.28, dist: 110 + (c % 2) * 55, yOff: (Math.random() - 0.5) * 90, kind: c % 2 === 0 ? 'clock' : 'cup' });
      }
      crystals = [];
      for (var k = 0; k < 5; k++) {
        crystals.push({ x: (Math.random() - 0.5) * 260, y: (Math.random() - 0.5) * 180, r: 28 + Math.random() * 18, rot: Math.random() * 6.28, col: k % 2 === 0 ? '#6ee7b7' : '#a78bfa' });
      }
    }

    function spawnButterfly(x, y, col) {
      butterfliesCount++;
      butterflies.push({ x: x, y: y, vx: (Math.random() - 0.5) * 90, vy: -45 - Math.random() * 55, flap: Math.random() * 6.28, life: 1.0, col: col || '#fde68a' });
    }

    function spawnBloom(cx, cy, col, audio, warmth) {
      blooms++;
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * 6.28318 + Math.random() * 0.2;
        var sp = 38 + Math.random() * 95;
        petals.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.0, sz: 4 + Math.random() * 4.5, col: col });
      }
      if (audio && audio.playSmileBloom) audio.playSmileBloom(warmth || 0.5);
    }

    function onGentleGesture(kind, face, b, audio) {
      if (finished) return;
      var cx = b.w * 0.5 + (face.dx || 0) * b.w * 0.22;
      var cy = b.h * 0.5 + (face.dy || 0) * b.h * 0.18;

      if (kind === 'blink' || kind === 'wink') {
        ripplesCount++;
        ripples.push({ x: cx, y: cy, r: 16, a: 0.92, col: world.dropColor });
        if (audio && audio.playRipple) audio.playRipple(ripplesCount);

        if (world.id === 'star_hammock') {
          meteors.push({ x: b.w * (0.18 + Math.random() * 0.64), y: b.h * (0.1 + Math.random() * 0.25), vx: (Math.random() > 0.5 ? 1 : -1) * 260, vy: 115, life: 1.0 });
        } else if (world.id === 'smile_prism') {
          spawnButterfly(cx, cy, kind === 'wink' ? '#fde68a' : '#f9a8d4');
          spawnButterfly(cx + 18, cy - 12, '#7dd3fc');
        } else if (world.id === 'tea_clock') {
          reverseTimeT = 2.2;
        } else if (world.id === 'gravity_bloom') {
          if (crystals.length > 0) {
            var cr = crystals[0];
            var sx = b.w * 0.5 + cr.x, sy = b.h * 0.5 + cr.y;
            for (var p = 0; p < 18; p++) {
              var a = Math.random() * 6.28, sp = 70 + Math.random() * 190;
              petals.push({ x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.0, sz: 3.5 + Math.random() * 3.5, col: cr.col });
            }
            spawnButterfly(sx, sy, '#fde68a');
            cr.x = (Math.random() - 0.5) * 260; cr.y = (Math.random() - 0.5) * 180;
            if (audio && audio.playShatterFlower) audio.playShatterFlower();
          }
        }
      } else if (kind === 'smile') {
        spawnBloom(cx, cy, world.id === 'smile_prism' ? '#f9a8d4' : '#fde68a', audio, face.warmth);
        if (world.id === 'gravity_bloom' || world.id === 'smile_prism') spawnButterfly(cx, cy, '#fde68a');
      } else if (kind === 'breath') {
        bubblesCount++;
        for (var k = 0; k < 5; k++) {
          bubbles.push({ x: cx + (Math.random() - 0.5) * 70, y: cy + 40, vx: (Math.random() - 0.5) * 24, vy: -45 - Math.random() * 55, r: 8 + Math.random() * 14, life: 1.0, col: world.dropColor });
        }
        if (audio && audio.playBubble) audio.playBubble();
      }
    }

    function update(dt, face, b, audio) {
      if (finished) return false;
      var f = face || {};
      elapsed += dt;
      timeLeft = Math.max(0, timeLeft - dt);
      smileCd = Math.max(0, smileCd - dt);
      jawCd = Math.max(0, jawCd - dt);
      reverseTimeT = Math.max(0, reverseTimeT - dt);

      // 自然な顔の動き・表情への穏やかな自動応答（一切の操作強制なし）
      swayV += (-sway * 2.6 + ((f.roll || 0) * 1.4 + (f.dx || 0) * 1.1) - swayV * 1.5) * dt;
      sway = clamp(sway + swayV * dt, -0.5, 0.5);
      rotAngle += (reverseTimeT > 0 ? -1.4 : 0.45 + (f.roll || 0) * 0.9) * dt;

      if (f.blinkPulse) onGentleGesture('blink', f, b, audio);
      else if (f.winkL || f.winkR) onGentleGesture('wink', f, b, audio);

      if ((f.smile || 0) > 0.34 && smileCd <= 0) {
        onGentleGesture('smile', f, b, audio);
        smileCd = 1.6;
      }
      if ((f.jawOpen || 0) > 0.42 && jawCd <= 0) {
        onGentleGesture('breath', f, b, audio);
        jawCd = 1.15;
      }

      // 結晶のやさしい重力引き寄せ（gravity_bloom）
      if (world.id === 'gravity_bloom') {
        var pull = Math.max(0, f.dz || 0) * 1.5 + (f.frown || 0) * 1.2;
        crystals.forEach(function (cr, idx) {
          cr.rot += (0.5 + pull) * dt;
          cr.x += (Math.cos(elapsed * 0.6 + idx) * 26 - cr.x * pull * 0.5) * dt;
          cr.y += (Math.sin(elapsed * 0.7 + idx) * 22 - cr.y * pull * 0.5) * dt;
        });
      }

      // 粒子更新
      for (var i = ripples.length - 1; i >= 0; i--) { ripples[i].r += 165 * dt; ripples[i].a -= dt * 0.62; if (ripples[i].a <= 0) ripples.splice(i, 1); }
      for (var j = bubbles.length - 1; j >= 0; j--) { bubbles[j].x += (bubbles[j].vx + sway * 40) * dt; bubbles[j].y += bubbles[j].vy * dt; bubbles[j].life -= dt * 0.42; if (bubbles[j].life <= 0) bubbles.splice(j, 1); }
      for (var p = petals.length - 1; p >= 0; p--) { petals[p].x += petals[p].vx * dt; petals[p].y += petals[p].vy * dt; petals[p].vy += 12 * dt; petals[p].life -= dt * 0.65; if (petals[p].life <= 0) petals.splice(p, 1); }
      for (var bt = butterflies.length - 1; bt >= 0; bt--) { butterflies[bt].x += (butterflies[bt].vx + Math.sin(elapsed * 4 + bt) * 35) * dt; butterflies[bt].y += butterflies[bt].vy * dt; butterflies[bt].flap += dt * 14; butterflies[bt].life -= dt * 0.35; if (butterflies[bt].life <= 0) butterflies.splice(bt, 1); }
      for (var m = meteors.length - 1; m >= 0; m--) { meteors[m].x += meteors[m].vx * dt; meteors[m].y += meteors[m].vy * dt; meteors[m].life -= dt * 0.9; if (meteors[m].life <= 0) meteors.splice(m, 1); }

      if (audio && audio.setDreamPad) audio.setDreamPad(true, world.baseFreq, f.warmth || 0.3, sway);

      if (timeLeft <= 0) {
        finished = true;
        if (audio && audio.silence) audio.silence();
        return true;
      }
      return false;
    }

    function render(ctx, b, t, face) {
      var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5, f = face || {};
      var zoom = 1 + Math.max(0, f.dz || 0) * 0.14;

      ctx.save();
      // ワールド別の物語グラデーション背景
      var bg = ctx.createLinearGradient(0, 0, 0, h);
      if (world.id === 'quiet_tide') {
        bg.addColorStop(0, '#041428'); bg.addColorStop(0.55, '#0c2f4f'); bg.addColorStop(1, '#081b38');
      } else if (world.id === 'star_hammock') {
        bg.addColorStop(0, '#090924'); bg.addColorStop(0.58, '#23194d'); bg.addColorStop(1, '#4c254a');
      } else if (world.id === 'smile_prism') {
        bg.addColorStop(0, '#180929'); bg.addColorStop(0.55, '#3b154c'); bg.addColorStop(1, '#1a274f');
      } else if (world.id === 'tea_clock') {
        bg.addColorStop(0, '#120c28'); bg.addColorStop(0.55, '#2b1c48'); bg.addColorStop(1, '#3d2420');
      } else {
        bg.addColorStop(0, '#061a24'); bg.addColorStop(0.55, '#113344'); bg.addColorStop(1, '#1d143c');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 共通の星くず・光塵
      stars.forEach(function (s) {
        var sx = ((s.x * w - sway * 60 * s.z) % w + w) % w;
        var sy = ((s.y * h - (f.dy || 0) * 28 * s.z) % h + h) % h;
        var al = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.8 + s.ph));
        ctx.fillStyle = 'rgba(241, 245, 249, ' + al.toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(sx, sy, s.sz * zoom, 0, 6.28318); ctx.fill();
      });

      if (world.id === 'quiet_tide') {
        // ゆらめく光の海流リボン＆クラゲ
        for (var r = 0; r < 4; r++) {
          ctx.save();
          ctx.strokeStyle = r % 2 === 0 ? 'rgba(125,211,252,0.22)' : 'rgba(196,181,253,0.18)';
          ctx.lineWidth = 3 + r * 2;
          ctx.beginPath();
          for (var x = 0; x <= w; x += 26) {
            var y = h * (0.28 + r * 0.16) + Math.sin(x * 0.012 + t * (1.1 + r * 0.2) + sway * 3) * 26;
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke(); ctx.restore();
        }
        jellies.forEach(function (jl) {
          var jx = jl.x * w + Math.sin(t * 0.9 + jl.ph) * 28 + sway * 75;
          var jy = jl.y * h + Math.cos(t * 1.1 + jl.ph) * 18 - (f.smile || 0) * 24;
          var jr = jl.r * zoom;
          var g = ctx.createRadialGradient(jx, jy, 4, jx, jy, jr * 1.6);
          g.addColorStop(0, (f.smile || 0) > 0.3 ? 'rgba(253,230,138,0.65)' : jl.hue + 'aa');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(jx, jy, jr * 1.6, 0, 6.28318); ctx.fill();
          ctx.fillStyle = jl.hue; ctx.globalAlpha = 0.65;
          ctx.beginPath(); ctx.arc(jx, jy, jr * 0.6, Math.PI, 0); ctx.fill();
          ctx.globalAlpha = 1;
        });
      } else if (world.id === 'star_hammock') {
        // 三日月のハンモック＆ゆっくり呼吸の輪
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(sway * 0.45);
        ctx.scale(zoom, zoom);
        var bEase = 0.5 - 0.5 * Math.cos((t * 0.78));
        var halo = ctx.createRadialGradient(0, -10, 14, 0, -10, 120 + bEase * 48);
        halo.addColorStop(0, 'rgba(253, 230, 138, 0.34)');
        halo.addColorStop(0.6, 'rgba(196, 181, 253, 0.14)');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, -10, 120 + bEase * 48, 0, 6.28318); ctx.fill();
        // 三日月
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#fde047'; ctx.shadowBlur = 22;
        ctx.beginPath(); ctx.arc(0, -10, 56, 0.3, Math.PI * 1.65);
        ctx.arc(20, -20, 48, Math.PI * 1.55, 0.42, true);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (world.id === 'smile_prism') {
        // 万華鏡プリズムの花びら（ほほえみで花弁がふわりと開花）
        ctx.save();
        ctx.translate(cx + (f.dx || 0) * 30, cy + (f.dy || 0) * 24);
        ctx.rotate(rotAngle);
        ctx.scale(zoom, zoom);
        var petalN = 8 + Math.round((f.smile || 0) * 6);
        var openR = 72 + (f.smile || 0) * 58 + Math.sin(t * 1.6) * 8;
        for (var pi = 0; pi < petalN; pi++) {
          ctx.save();
          ctx.rotate((pi / petalN) * 6.28318);
          ctx.fillStyle = pi % 2 === 0 ? 'rgba(249, 168, 212, 0.32)' : 'rgba(125, 211, 252, 0.28)';
          ctx.strokeStyle = pi % 2 === 0 ? '#fbcfe8' : '#fde68a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(openR * 0.55, 0, openR * 0.48, 22 + (f.smile || 0) * 12, 0, 0, 6.28318);
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      } else if (world.id === 'tea_clock') {
        // 逆さ時計のお茶会（中央の黄金時計＋浮かぶティーカップ）
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(zoom, zoom);
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 74, 0, 6.28318); ctx.stroke();
        // 時計の針（まばたきで逆回転！）
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(Math.cos(rotAngle * 1.2) * 48, Math.sin(rotAngle * 1.2) * 48);
        ctx.moveTo(0, 0); ctx.lineTo(Math.cos(rotAngle * 0.3) * 32, Math.sin(rotAngle * 0.3) * 32);
        ctx.stroke();

        var lift = (f.browUp || 0) * 42;
        teacups.forEach(function (tc, i) {
          var a = tc.a + rotAngle * 0.45 + sway * 0.8;
          var tx = Math.cos(a) * tc.dist, ty = Math.sin(a) * tc.dist * 0.68 + tc.yOff * 0.3 - lift;
          ctx.save();
          ctx.translate(tx, ty);
          ctx.rotate(sway * 0.5);
          ctx.fillStyle = tc.kind === 'cup' ? 'rgba(254, 240, 138, 0.25)' : 'rgba(196, 181, 253, 0.25)';
          ctx.strokeStyle = tc.kind === 'cup' ? '#fde68a' : '#c4b5fd';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, 18, 0, 6.28318); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(tc.kind === 'cup' ? '☕' : '⏱', 0, 1);
          ctx.restore();
        });
        ctx.restore();
      } else if (world.id === 'gravity_bloom') {
        // 光の結晶（見つめてほぐすと金の蝶になる）
        ctx.save();
        ctx.translate(cx + (f.dx || 0) * 24, cy + (f.dy || 0) * 18);
        ctx.scale(zoom, zoom);
        crystals.forEach(function (cr) {
          ctx.save();
          ctx.translate(cr.x, cr.y);
          ctx.rotate(cr.rot);
          ctx.fillStyle = cr.col + '33'; ctx.strokeStyle = cr.col; ctx.lineWidth = 2.4;
          ctx.shadowColor = cr.col; ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.moveTo(0, -cr.r); ctx.lineTo(cr.r * 0.65, 0); ctx.lineTo(0, cr.r); ctx.lineTo(-cr.r * 0.65, 0);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.restore();
        });
        ctx.restore();
      }

      // 共通エフェクト（流れ星・波紋・泡・花びら・蝶々）
      meteors.forEach(function (m) {
        ctx.save(); ctx.strokeStyle = 'rgba(254, 240, 138, ' + clamp(m.life, 0, 1).toFixed(2) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 0.16, m.y - m.vy * 0.16); ctx.stroke(); ctx.restore();
      });
      ripples.forEach(function (rp) {
        ctx.save(); ctx.strokeStyle = rp.col; ctx.globalAlpha = clamp(rp.a, 0, 1); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, 6.28318); ctx.stroke(); ctx.restore();
      });
      bubbles.forEach(function (bb) {
        ctx.save(); ctx.strokeStyle = bb.col; ctx.globalAlpha = clamp(bb.life, 0, 1) * 0.85; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bb.x, bb.y, bb.r, 0, 6.28318); ctx.stroke(); ctx.restore();
      });
      petals.forEach(function (pt) {
        ctx.save(); ctx.fillStyle = pt.col; ctx.globalAlpha = clamp(pt.life, 0, 1);
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.sz, 0, 6.28318); ctx.fill(); ctx.restore();
      });
      butterflies.forEach(function (bt) {
        var wing = 5 + Math.abs(Math.sin(bt.flap)) * 8;
        ctx.save(); ctx.translate(bt.x, bt.y); ctx.globalAlpha = clamp(bt.life, 0, 1);
        ctx.fillStyle = bt.col;
        ctx.beginPath(); ctx.ellipse(-wing * 0.6, 0, wing, 5, -0.3, 0, 6.28318); ctx.fill();
        ctx.beginPath(); ctx.ellipse(wing * 0.6, 0, wing, 5, 0.3, 0, 6.28318); ctx.fill();
        ctx.restore();
      });

      // さりげない1分間の光のライン（上端の極細ポケットウォッチ弧：画面の邪魔ゼロ）
      var progress = clamp(timeLeft / duration, 0, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fillRect(0, 0, w, 3);
      ctx.fillStyle = world.dropColor;
      ctx.fillRect(0, 0, w * progress, 3);
      ctx.restore();

      ctx.restore();
    }

    // アリスのうさぎ穴・鍵穴ワープ演出
    function renderWarp(ctx, b, progress, accent) {
      var w = b.w, h = b.h, cx = w * 0.5, cy = h * 0.5;
      ctx.fillStyle = '#06091c';
      ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 12; i++) {
        var p = ((i / 12) + progress * 2.2) % 1;
        var rad = 20 + Math.pow(p, 2.2) * Math.hypot(w, h) * 0.65;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(progress * 4 + i * 0.4);
        ctx.strokeStyle = i % 2 === 0 ? (accent || '#fde68a') : '#c4b5fd';
        ctx.globalAlpha = (1 - p) * 0.8;
        ctx.lineWidth = 2 + p * 3;
        ctx.beginPath(); ctx.arc(0, 0, rad, 0, 6.28318); ctx.stroke();
        ctx.restore();
      }
    }

    function getSummary() {
      return {
        world: world,
        blooms: blooms,
        ripples: ripplesCount,
        bubbles: bubblesCount,
        butterflies: butterfliesCount,
        timeLeft: Math.ceil(timeLeft)
      };
    }

    return {
      WORLDS: WORLDS,
      initWorld: initWorld,
      onGentleGesture: onGentleGesture,
      update: update,
      render: render,
      renderWarp: renderWarp,
      getSummary: getSummary
    };
  }

  return { WORLDS: WORLDS, pickWorldForMood: pickWorldForMood, createRunner: createRunner };
}));
