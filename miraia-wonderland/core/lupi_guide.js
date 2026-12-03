(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaLupiGuide = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 鏡の向こうの案内役「ルピ（白ウサギの精霊）」プロシージャル60fps描画エンジン
  // ユーザーの微細な首かしげ・ほほえみ・ウインク・眉間・まばたきにリアルタイム共鳴する。

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function createLupi() {
    var tilt = 0, earL = 0, earR = 0, earLV = 0, earRV = 0;
    var smileSmooth = 0, zoom = 1.0, blush = 0, hop = 0;
    var petals = [];

    function update(dt, face, t) {
      var f = face || {};
      var targetTilt = clamp((f.roll || 0) * 0.35 + (f.dx || 0) * 0.14, -0.45, 0.45);
      tilt = lerp(tilt, targetTilt, clamp(dt * 7, 0, 1));
      smileSmooth = lerp(smileSmooth, clamp(f.smile || 0, 0, 1), clamp(dt * 6, 0, 1));
      blush = lerp(blush, clamp(0.22 + (f.smile || 0) * 0.78, 0, 1), clamp(dt * 5, 0, 1));

      // 眉間が険しいときは優しく画面に近づいて覗き込む
      var targetZoom = 1.0 + (f.frown || 0) * 0.14 + Math.max(0, f.dz || 0) * 0.12;
      zoom = lerp(zoom, clamp(targetZoom, 0.92, 1.24), clamp(dt * 4.5, 0, 1));

      // 耳のスプリング物理（ウインクや驚きでピコンと跳ねる）
      var targetEarL = -0.18 + tilt * 0.55 - (f.winkL ? 0.55 : 0) - (f.browUp || 0) * 0.25;
      var targetEarR = 0.18 + tilt * 0.55 + (f.winkR ? 0.55 : 0) + (f.browUp || 0) * 0.25;
      earLV += ((targetEarL - earL) * 42 - earLV * 6.5) * dt;
      earRV += ((targetEarR - earR) * 42 - earRV * 6.5) * dt;
      earL += earLV * dt;
      earR += earRV * dt;

      if (f.winkL || f.winkR || f.blinkPulse) hop = 1.0;
      hop = Math.max(0, hop - dt * 3.5);

      // ほほえみ時に光の粒をふわっと放つ
      if ((f.smile || 0) > 0.25 && Math.random() < dt * 7) {
        petals.push({
          x: (Math.random() - 0.5) * 120,
          y: 10 + (Math.random() - 0.5) * 60,
          vx: (Math.random() - 0.5) * 28,
          vy: -24 - Math.random() * 34,
          life: 1.0,
          sz: 2.5 + Math.random() * 3.5,
          col: Math.random() > 0.4 ? '#fde68a' : '#f9a8d4'
        });
      }
      for (var i = petals.length - 1; i >= 0; i--) {
        petals[i].x += petals[i].vx * dt;
        petals[i].y += petals[i].vy * dt;
        petals[i].life -= dt * 0.9;
        if (petals[i].life <= 0) petals.splice(i, 1);
      }
    }

    function render(ctx, cx, cy, scaleBase, t, face, accessoryId) {
      var f = face || {};
      var sc = (scaleBase || 1) * zoom;
      var breath = Math.sin(t * 2.1) * 4.5;
      var hopY = -Math.sin(hop * Math.PI) * 14;

      ctx.save();
      ctx.translate(cx + (f.dx || 0) * 16, cy + breath + hopY + (f.dy || 0) * 10);
      ctx.scale(sc, sc);

      // 柔らかい鏡のオーラ（表情の温かさで色が変わる）
      var auraR = 118 + smileSmooth * 22;
      var aura = ctx.createRadialGradient(0, -4, 18, 0, -4, auraR);
      if ((f.frown || 0) > 0.35) {
        aura.addColorStop(0, 'rgba(167, 139, 250, 0.38)');
        aura.addColorStop(0.6, 'rgba(56, 189, 248, 0.16)');
      } else {
        aura.addColorStop(0, smileSmooth > 0.3 ? 'rgba(253, 224, 71, 0.36)' : 'rgba(186, 230, 253, 0.30)');
        aura.addColorStop(0.6, smileSmooth > 0.3 ? 'rgba(244, 114, 182, 0.14)' : 'rgba(167, 139, 250, 0.12)');
      }
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(0, -4, auraR, 0, 6.28318); ctx.fill();

      // ほほえみの光粒
      petals.forEach(function (p) {
        ctx.save();
        ctx.globalAlpha = clamp(p.life, 0, 1);
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.sz, 0, 6.28318); ctx.fill();
        ctx.restore();
      });

      // 体（ふんわりマントシルエット）
      ctx.save();
      ctx.fillStyle = '#f8fafc';
      ctx.shadowColor = 'rgba(186, 230, 253, 0.55)';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(0, 56, 36, 32, 0, 0, 6.28318);
      ctx.fill();
      ctx.restore();

      // 小物：星くずマフラー
      if (accessoryId === 'scarf') {
        ctx.save();
        ctx.fillStyle = '#a78bfa';
        ctx.beginPath(); ctx.ellipse(0, 34, 34, 10, 0, 0, 6.28318); ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath(); ctx.arc(-12, 34, 2.2, 0, 6.28318); ctx.arc(6, 35, 2.2, 0, 6.28318); ctx.arc(18, 33, 2, 0, 6.28318); ctx.fill();
        ctx.restore();
      }

      // 小物：金の懐中時計（ゆらゆら揺れる）
      if (accessoryId === 'watch') {
        var sw = Math.sin(t * 2.8 + tilt * 3) * 0.25;
        ctx.save();
        ctx.translate(34, 48);
        ctx.rotate(sw);
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 4); ctx.stroke();
        ctx.fillStyle = '#fef08a'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 14, 11, 0, 6.28318); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, 8); ctx.moveTo(0, 14); ctx.lineTo(5, 16); ctx.stroke();
        ctx.restore();
      }

      // 頭部グループ（首かしげ連動）
      ctx.save();
      ctx.rotate(tilt);

      // 左耳・右耳
      function drawEar(ox, rot) {
        ctx.save();
        ctx.translate(ox, -28);
        ctx.rotate(rot);
        ctx.fillStyle = '#f8fafc';
        ctx.shadowColor = 'rgba(224, 242, 254, 0.5)'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.ellipse(0, -34, 13, 38, 0, 0, 6.28318); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(251, 182, 206, 0.62)';
        ctx.beginPath(); ctx.ellipse(0, -32, 6.5, 26, 0, 0, 6.28318); ctx.fill();
        ctx.restore();
      }
      drawEar(-20, earL);
      drawEar(20, earR);

      // 顔本体
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(186, 230, 253, 0.45)'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.ellipse(0, -4, 44, 38, 0, 0, 6.28318); ctx.fill();
      ctx.restore();

      // ほっぺ（ほほえみでポッとピンク）
      ctx.fillStyle = 'rgba(251, 113, 133, ' + (0.16 + blush * 0.34).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(-25, 4, 8.5, 5.2, 0, 0, 6.28318); ctx.fill();
      ctx.beginPath(); ctx.ellipse(25, 4, 8.5, 5.2, 0, 0, 6.28318); ctx.fill();

      // 両目（まばたき・ウインク・ほほえみ三日月目）
      function drawEye(ex, closed, happy) {
        ctx.save();
        ctx.translate(ex, -6);
        if (closed) {
          ctx.strokeStyle = '#334155'; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(0, 2, 6.5, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
        } else if (happy) {
          ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(0, 3, 7, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.beginPath(); ctx.ellipse(0, 0, 5.4, 7.2, 0, 0, 6.28318); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(-1.8, -2.5, 2.2, 0, 6.28318); ctx.fill();
          ctx.fillStyle = '#7dd3fc';
          ctx.beginPath(); ctx.arc(1.5, 2.2, 1.3, 0, 6.28318); ctx.fill();
        }
        ctx.restore();
      }
      var eyeClosedL = !!(f.eyesClosed || (f.blinkL || 0) > 0.52);
      var eyeClosedR = !!(f.eyesClosed || (f.blinkR || 0) > 0.52);
      var happyEyes = smileSmooth > 0.42;
      drawEye(-16, eyeClosedL, happyEyes);
      drawEye(16, eyeClosedR, happyEyes);

      // 小物：ふしぎ丸メガネ
      if (accessoryId === 'glasses') {
        ctx.save();
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-16, -6, 11.5, 0, 6.28318); ctx.stroke();
        ctx.beginPath(); ctx.arc(16, -6, 11.5, 0, 6.28318); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-4.5, -6); ctx.lineTo(4.5, -6); ctx.stroke();
        ctx.restore();
      }

      // 鼻＆口（おどろき/ため息で丸い「o」、笑顔でニコッ）
      ctx.fillStyle = '#fb7185';
      ctx.beginPath(); ctx.ellipse(0, 3, 3.2, 2.2, 0, 0, 6.28318); ctx.fill();

      ctx.strokeStyle = '#334155'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      if ((f.jawOpen || 0) > 0.4) {
        ctx.fillStyle = '#fb7185';
        ctx.beginPath(); ctx.ellipse(0, 11, 4.5, 5.2, 0, 0, 6.28318); ctx.fill();
      } else {
        var mouthCurve = 5 + smileSmooth * 4;
        ctx.beginPath();
        ctx.moveTo(-7, 9);
        ctx.quadraticCurveTo(-3.5, 9 + mouthCurve, 0, 9);
        ctx.quadraticCurveTo(3.5, 9 + mouthCurve, 7, 9);
        ctx.stroke();
      }

      // 小物：小さな王冠
      if (accessoryId === 'crown') {
        ctx.save();
        ctx.translate(0, -44);
        ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-14, 6); ctx.lineTo(-16, -8); ctx.lineTo(-6, -1); ctx.lineTo(0, -12);
        ctx.lineTo(6, -1); ctx.lineTo(16, -8); ctx.lineTo(14, 6); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      ctx.restore(); // head
      ctx.restore(); // root
    }

    return { update: update, render: render };
  }

  return { createLupi: createLupi };
}));
