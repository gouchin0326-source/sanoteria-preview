(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriCabinetArt = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  var PLAY_CX = -0.9;

  // 3つの精巧な筐体デザイン（ワンタップでリアルタイム切替・すべて採用！）
  var THEMES = [
    {
      id: 'clockwork',
      name: '月時計',
      label: '月時計・真鍮',
      deckA: '#0a1632',
      deckB: '#122652',
      deckEdge: '#e6b85c',
      railA: '#f5d27a',
      railB: '#8e6322',
      gearCol: 'rgba(232, 184, 88, 0.24)',
      gearRim: 'rgba(255, 226, 138, 0.42)',
      accent: '#5ef2ff',
      gold: '#ffd966',
      ruby: '#ff5277',
      bulbA: '#ffe57f',
      bulbB: '#66f3ff',
      domeTint: 'rgba(110, 215, 255, 0.14)',
      marqueeBg: 'rgba(10, 20, 48, 0.92)'
    },
    {
      id: 'arcade',
      name: '王道金',
      label: '王道ゴールド筐体',
      deckA: '#0b1c48',
      deckB: '#16357a',
      deckEdge: '#ffd54f',
      railA: '#fff0a0',
      railB: '#c48a14',
      gearCol: 'rgba(255, 210, 74, 0.22)',
      gearRim: 'rgba(255, 240, 150, 0.48)',
      accent: '#ff52a8',
      gold: '#ffe044',
      ruby: '#ff3b5c',
      bulbA: '#ffdf4d',
      bulbB: '#ff52a8',
      domeTint: 'rgba(255, 224, 102, 0.13)',
      marqueeBg: 'rgba(22, 12, 48, 0.94)'
    },
    {
      id: 'fantasy',
      name: '魔法陣',
      label: 'からくり魔法陣',
      deckA: '#1c120d',
      deckB: '#2d1c15',
      deckEdge: '#d99a56',
      railA: '#e8b97c',
      railB: '#6b421f',
      gearCol: 'rgba(112, 248, 198, 0.20)',
      gearRim: 'rgba(182, 138, 255, 0.44)',
      accent: '#64ffcb',
      gold: '#ffcb6b',
      ruby: '#c978ff',
      bulbA: '#64ffcb',
      bulbB: '#d28aff',
      domeTint: 'rgba(128, 255, 212, 0.12)',
      marqueeBg: 'rgba(26, 16, 14, 0.94)'
    }
  ];

  function getTheme(idx) {
    return THEMES[((idx || 0) % THEMES.length + THEMES.length) % THEMES.length];
  }

  function poly(ctx, pts, close) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (close) ctx.closePath();
  }

  function projPts(projFn, coords) {
    var out = [];
    for (var i = 0; i < coords.length; i++) {
      var p = projFn(coords[i][0], coords[i][1] || 0.08, coords[i][2]);
      if (p) out.push(p);
    }
    return out;
  }

  function drawGear(ctx, cx, cy, r, teeth, rot, fillCol, strokeCol) {
    if (r < 6) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    var step = (Math.PI * 2) / teeth;
    for (var i = 0; i < teeth; i++) {
      var a0 = i * step;
      var a1 = a0 + step * 0.22;
      var a2 = a0 + step * 0.50;
      var a3 = a0 + step * 0.72;
      var ri = r * 0.84, ro = r;
      if (i === 0) ctx.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
      else ctx.lineTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
      ctx.lineTo(Math.cos(a1) * ro, Math.sin(a1) * ro);
      ctx.lineTo(Math.cos(a2) * ro, Math.sin(a2) * ro);
      ctx.lineTo(Math.cos(a3) * ri, Math.sin(a3) * ri);
    }
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(1, r * 0.045);
    ctx.stroke();

    // Inner hub & spokes
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    for (var s = 0; s < 4; s++) {
      var sa = (s * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * r * 0.18, Math.sin(sa) * r * 0.18);
      ctx.lineTo(Math.cos(sa) * r * 0.56, Math.sin(sa) * r * 0.56);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = strokeCol;
    ctx.fill();
    ctx.restore();
  }

  function drawRunicRing(ctx, cx, cy, r, rot, colA, colB) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = colA;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2); ctx.stroke();
    // 6-point hexagram star
    ctx.strokeStyle = colB;
    ctx.lineWidth = 1.1;
    for (var tri = 0; tri < 2; tri++) {
      ctx.beginPath();
      for (var k = 0; k < 3; k++) {
        var ang = (k * Math.PI * 2) / 3 + (tri ? Math.PI / 3 : 0);
        var px = Math.cos(ang) * r * 0.82, py = Math.sin(ang) * r * 0.82;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawChasingBulbs(ctx, projFn, nowT, theme, bonusActive) {
    var coords = [];
    // Left wall up to arch
    for (var z = 17.5; z >= -20.5; z -= 3.8) coords.push([-13.2, 0.25, z]);
    // Top semicircle arch
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI - (i / 10) * Math.PI;
      coords.push([0.4 + Math.cos(a) * 13.6, 0.25, -20.5 - Math.sin(a) * 11.4]);
    }
    // Right wall down
    for (var zr = -20.5; zr <= 17.5; zr += 3.8) coords.push([14.0, 0.25, zr]);

    var phase = Math.floor(nowT * (bonusActive ? 16 : 6));
    for (var b = 0; b < coords.length; b++) {
      var p = projFn(coords[b][0], coords[b][1], coords[b][2]);
      if (!p) continue;
      var lit = ((b + phase) % 3) === 0;
      var r = Math.max(2.2, p.s * 0.22);
      var col = bonusActive
        ? ((b + phase) % 2 === 0 ? '#ffe85c' : '#ff58b8')
        : (b % 2 === 0 ? theme.bulbA : theme.bulbB);
      ctx.beginPath();
      ctx.arc(p.x, p.y, lit ? r * 1.45 : r * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = lit ? col : 'rgba(255,255,255,0.16)';
      ctx.fill();
      if (lit) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
    }
  }

  // メダル大噴火パーティクル（3D回転する金メダル！）
  function createMedalShower() {
    var coins = [];
    function spawn(x, y, count, power) {
      var n = Math.min(90, count || 16);
      var sp = power || 1.0;
      for (var i = 0; i < n; i++) {
        if (coins.length > 150) coins.shift();
        var ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.85;
        var spd = (200 + Math.random() * 340) * sp;
        coins.push({
          x: x + (Math.random() - 0.5) * 34,
          y: y + (Math.random() - 0.5) * 18,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 90 * sp,
          spin: Math.random() * Math.PI * 2,
          spinV: 7 + Math.random() * 12,
          r: 7.5 + Math.random() * 5.0,
          life: 0,
          maxLife: 1.55 + Math.random() * 0.95,
          bounced: false
        });
      }
    }
    function stepAndDraw(ctx, dt, w, h) {
      if (!coins.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      for (var i = coins.length - 1; i >= 0; i--) {
        var c = coins[i];
        c.life += dt;
        if (c.life >= c.maxLife) { coins.splice(i, 1); continue; }
        c.vy += 860 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.spin += c.spinV * dt;
        if (c.y > h - 30 && !c.bounced) {
          c.y = h - 30;
          c.vy = -Math.abs(c.vy) * 0.48;
          c.vx *= 0.82;
          c.bounced = true;
        }
        var alpha = c.life > c.maxLife - 0.35 ? Math.max(0, (c.maxLife - c.life) / 0.35) : 1;
        var flip = Math.max(0.22, Math.abs(Math.cos(c.spin)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.vx * 0.0014);
        ctx.scale(flip, 1);
        // Rim thickness
        ctx.beginPath();
        ctx.arc(1.5, 1.5, c.r, 0, Math.PI * 2);
        ctx.fillStyle = '#9e6808';
        ctx.fill();
        // Metallic gold face
        var g = ctx.createRadialGradient(-c.r * 0.3, -c.r * 0.35, 1, 0, 0, c.r);
        g.addColorStop(0, '#fffbe0');
        g.addColorStop(0.45, '#ffd84d');
        g.addColorStop(1, '#c7820a');
        ctx.beginPath();
        ctx.arc(0, 0, c.r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#fff5b8';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Embossed crescent emblem
        ctx.fillStyle = '#a86706';
        ctx.beginPath();
        ctx.arc(0, 0, c.r * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe574';
        ctx.beginPath();
        ctx.arc(c.r * 0.16, -c.r * 0.08, c.r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    return { spawn: spawn, stepAndDraw: stepAndDraw, count: function () { return coins.length; } };
  }

  function renderBoard(ctx, rs, projFn, w, h) {
    var hm = rs && rs.hanemono;
    if (!hm || !hm.enabled) return;
    var nowT = rs.time || 0;
    var theme = getTheme(hm.cabinetTheme || 0);
    var bonusActive = !!(hm.bonus && hm.bonus.active);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    // 1) 精巧な盤面インレイ＆回転する真鍮歯車・魔法陣（盤面下地を豊かに彩る）
    var deckCtr = projFn(PLAY_CX, 0.04, -5.0);
    if (deckCtr) {
      var gr = deckCtr.s * 6.8;
      if (theme.id === 'fantasy') {
        drawRunicRing(ctx, deckCtr.x, deckCtr.y, gr * 1.15, nowT * 0.22, theme.gearCol, theme.gearRim);
        drawGear(ctx, deckCtr.x - gr * 0.72, deckCtr.y - gr * 0.95, gr * 0.56, 12, -nowT * 0.45, theme.gearCol, theme.gearRim);
        drawGear(ctx, deckCtr.x + gr * 0.72, deckCtr.y + gr * 0.82, gr * 0.62, 14, nowT * 0.38, theme.gearCol, theme.gearRim);
      } else {
        drawGear(ctx, deckCtr.x, deckCtr.y - gr * 0.25, gr * 1.05, 18, nowT * 0.22, theme.gearCol, theme.gearRim);
        drawGear(ctx, deckCtr.x - gr * 0.85, deckCtr.y + gr * 0.78, gr * 0.62, 12, -nowT * 0.36, theme.gearCol, theme.gearRim);
        drawGear(ctx, deckCtr.x + gr * 0.88, deckCtr.y + gr * 0.52, gr * 0.54, 10, -nowT * 0.42, theme.gearCol, theme.gearRim);
        if (theme.id === 'arcade') {
          // Royal arcade radial sunburst stripes
          ctx.save();
          ctx.translate(deckCtr.x, deckCtr.y - gr * 0.2);
          ctx.strokeStyle = 'rgba(255, 224, 96, 0.11)';
          ctx.lineWidth = Math.max(2, deckCtr.s * 0.35);
          for (var ray = 0; ray < 12; ray++) {
            var ra = (ray / 12) * Math.PI * 2 + nowT * 0.08;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ra) * gr * 0.35, Math.sin(ra) * gr * 0.35);
            ctx.lineTo(Math.cos(ra) * gr * 1.35, Math.sin(ra) * gr * 1.35);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // 2) 筐体外周のアーケード電飾チェイスバルブ（ゲーセン筐体の華やかさ！）
    drawChasingBulbs(ctx, projFn, nowT, theme, bonusActive);

    // 3) 右上クローム・ワイヤーレール「SPルート直通ランプ」
    var rampPts = projPts(projFn, [
      [8.4, 0.4, -14.0], [9.2, 0.7, -18.5], [8.2, 0.9, -22.2],
      [5.8, 0.9, -23.8], [3.1, 0.75, -18.5], [2.4, 0.55, -13.5]
    ]);
    if (rampPts.length >= 4) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Outer gold rail glow
      poly(ctx, rampPts, false);
      ctx.strokeStyle = bonusActive ? 'rgba(255, 232, 92, 0.65)' : 'rgba(255, 212, 102, 0.42)';
      ctx.lineWidth = Math.max(5, rampPts[0].s * 0.85);
      ctx.stroke();
      // Chrome inner wire rail
      poly(ctx, rampPts, false);
      ctx.strokeStyle = '#fff5cc';
      ctx.lineWidth = Math.max(1.8, rampPts[0].s * 0.24);
      ctx.stroke();
      // Animated SP chase label at entrance
      var spEnt = rampPts[1];
      ctx.fillStyle = '#ffe875';
      ctx.font = '900 ' + Math.max(9, Math.round(spEnt.s * 0.85)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★SP', spEnt.x, spEnt.y - spEnt.s * 0.55);
      ctx.restore();
    }

    // 4) 左壁 3連ゴールド・ドロップターゲット（全倒しでSPブースト＋羽根開放！）
    if (hm.dropTargets && hm.dropTargets.length) {
      ctx.save();
      for (var dt = 0; dt < hm.dropTargets.length; dt++) {
        var trg = hm.dropTargets[dt];
        var tp = projFn(trg.x, 0.35, trg.z);
        if (!tp) continue;
        var tw = Math.max(6, tp.s * 0.65);
        var th = Math.max(12, tp.s * 1.45);
        ctx.fillStyle = trg.down ? 'rgba(40, 62, 95, 0.55)' : (trg.flash > 0 ? '#ffffff' : theme.gold);
        ctx.strokeStyle = trg.down ? 'rgba(130, 190, 255, 0.4)' : '#fff6c2';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(tp.x - tw * 0.5, tp.y - th * 0.5, tw, th, 3);
        ctx.fill();
        ctx.stroke();
        if (!trg.down) {
          ctx.fillStyle = '#331c00';
          ctx.font = '900 ' + Math.max(8, Math.round(tp.s * 0.7)) + 'px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', tp.x, tp.y);
        }
      }
      ctx.restore();
    }

    // 5) 羽根モノの命！『1』『2』スタートチャッカー（狙うべき場所が一目でわかる発光ゲート）
    if (hm.chackers && hm.chackers.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var ci = 0; ci < hm.chackers.length; ci++) {
        var ch = hm.chackers[ci];
        var cp = projFn(ch.x, 0.32, ch.z);
        if (!cp) continue;
        var cr = Math.max(10, cp.s * ch.r * 0.92);
        var pulse = 0.55 + 0.45 * Math.sin(nowT * 6.5 + ci * 1.7);
        // Outer metallic bezel
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, cr * 1.22, 0, Math.PI * 2);
        ctx.fillStyle = ch.flash > 0 ? 'rgba(255, 245, 160, 0.95)' : (ch.opens >= 2 ? 'rgba(255, 92, 138, 0.35)' : 'rgba(255, 212, 82, 0.28)');
        ctx.fill();
        // Pocket well
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, cr, 0, Math.PI * 2);
        ctx.fillStyle = ch.flash > 0 ? '#fff6a0' : (ch.opens >= 2 ? '#4d0e28' : '#102448');
        ctx.fill();
        ctx.strokeStyle = ch.opens >= 2 ? '#ff6ea8' : theme.gold;
        ctx.lineWidth = ch.flash > 0 ? 3.2 : 2.1;
        ctx.stroke();
        // Bold "1" or "2" number
        ctx.fillStyle = ch.flash > 0 ? '#1d1000' : (ch.opens >= 2 ? '#ffd2e6' : '#ffe885');
        ctx.font = '900 ' + Math.round(cr * 1.15) + 'px system-ui, sans-serif';
        ctx.fillText(String(ch.opens), cp.x, cp.y + 0.5);
        // Tiny guide caption
        ctx.fillStyle = 'rgba(255, 240, 175, ' + (0.65 + pulse * 0.35).toFixed(2) + ')';
        ctx.font = '800 ' + Math.max(8, Math.round(cp.s * 0.62)) + 'px system-ui, sans-serif';
        ctx.fillText(ch.opens >= 2 ? '2回開放' : 'チャッカー', cp.x, cp.y + cr * 1.62);
      }
      ctx.restore();
    }

    // 6) 巨大からくり羽根モノ役物（透明クリスタルドーム＋シーソー＋SP金シュート＋5穴回転体Vゾーン＋開閉する黄金の大羽根!!）
    var yk = hm.yakumono;
    var ykTop = projFn(PLAY_CX, 0.55, -14.4);
    var ykCtr = projFn(PLAY_CX, 0.45, -7.2);
    var ykBot = projFn(PLAY_CX, 0.35, -2.8);
    if (ykTop && ykCtr && ykBot) {
      var domeRx = ykCtr.s * 5.6;
      var domeRy = Math.abs(ykBot.y - ykTop.y) * 0.56;
      var domeCy = (ykTop.y + ykBot.y) * 0.5;

      // 6a) Crystal Yakumono Housing Dome
      ctx.save();
      var domeGrad = ctx.createRadialGradient(ykCtr.x, domeCy - domeRy * 0.25, domeRx * 0.1, ykCtr.x, domeCy, domeRx * 1.15);
      domeGrad.addColorStop(0, bonusActive ? 'rgba(255, 224, 96, 0.26)' : theme.domeTint);
      domeGrad.addColorStop(0.75, 'rgba(10, 22, 52, 0.72)');
      domeGrad.addColorStop(1, 'rgba(6, 12, 28, 0.88)');
      ctx.beginPath();
      ctx.ellipse(ykCtr.x, domeCy, domeRx, domeRy, 0, 0, Math.PI * 2);
      ctx.fillStyle = domeGrad;
      ctx.fill();
      ctx.strokeStyle = bonusActive ? '#ffe666' : theme.deckEdge;
      ctx.lineWidth = Math.max(2.4, ykCtr.s * 0.28);
      ctx.stroke();
      // Inner brass filigree ring
      ctx.beginPath();
      ctx.ellipse(ykCtr.x, domeCy, domeRx * 0.91, domeRy * 0.91, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 232, 150, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 6b) SP Route Golden Chute (right curved channel inside dome!)
      var spCurve = projPts(projFn, [
        [3.1, 0.65, -13.6], [3.6, 0.6, -11.4], [3.2, 0.55, -9.2], [1.9, 0.5, -7.8]
      ]);
      if (spCurve.length >= 3) {
        poly(ctx, spCurve, false);
        ctx.strokeStyle = yk.phase === 'sp_chute' ? '#fff494' : 'rgba(255, 212, 82, 0.62)';
        ctx.lineWidth = Math.max(4.5, ykCtr.s * 0.68);
        ctx.lineCap = 'round';
        ctx.stroke();
        poly(ctx, spCurve, false);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // 6c) Normal Route Oscillating Brass Seesaw Bridge (upper deck inside dome!)
      var brCtr = projFn(PLAY_CX - 0.6, 0.55, -11.2);
      if (brCtr) {
        var brW = brCtr.s * 4.4;
        var brAng = Math.sin(yk.bridgeAngle || 0) * 0.34;
        ctx.save();
        ctx.translate(brCtr.x, brCtr.y);
        ctx.rotate(brAng);
        var brGrad = ctx.createLinearGradient(-brW * 0.5, 0, brW * 0.5, 0);
        brGrad.addColorStop(0, '#a87020');
        brGrad.addColorStop(0.5, '#ffe588');
        brGrad.addColorStop(1, '#a87020');
        ctx.fillStyle = brGrad;
        ctx.strokeStyle = '#fff4c2';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-brW * 0.5, -brCtr.s * 0.32, brW, brCtr.s * 0.64, 4);
        ctx.fill();
        ctx.stroke();
        // Pivot rivet
        ctx.beginPath();
        ctx.arc(0, 0, brCtr.s * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = '#331c00';
        ctx.fill();
        ctx.restore();
      }

      // 6d) 5-Pocket Rotating Brass V-Disk（回転体：5穴中1つが黄金のVゾーン!!）
      var vDiskR = ykCtr.s * 3.15;
      var diskAng = yk.diskAngle || 0;
      ctx.save();
      ctx.translate(ykCtr.x, ykCtr.y + ykCtr.s * 0.45);
      // Outer rotating brass bezel
      var dGrad = ctx.createRadialGradient(0, 0, vDiskR * 0.15, 0, 0, vDiskR);
      dGrad.addColorStop(0, '#2a3d6e');
      dGrad.addColorStop(0.7, '#16254a');
      dGrad.addColorStop(1, '#c8922e');
      ctx.beginPath();
      ctx.arc(0, 0, vDiskR, 0, Math.PI * 2);
      ctx.fillStyle = dGrad;
      ctx.fill();
      ctx.strokeStyle = yk.vReach ? '#fff078' : theme.gold;
      ctx.lineWidth = yk.vReach ? 3.5 : 2.2;
      ctx.stroke();

      // 5 physical rotating pockets (Index 0 is the BLAZING GOLDEN V-ZONE!)
      for (var pk = 0; pk < 5; pk++) {
        var pa = diskAng + (pk * Math.PI * 2) / 5;
        var px = Math.cos(pa) * vDiskR * 0.64;
        var py = Math.sin(pa) * vDiskR * 0.64;
        var pr = vDiskR * 0.25;
        var isV = pk === 0;
        if (isV) {
          // Radiant golden spotlight cone for V-pocket
          ctx.save();
          ctx.beginPath();
          ctx.arc(px, py, pr * 1.48, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 224, 72, ' + (0.38 + 0.28 * Math.sin(nowT * 14)).toFixed(2) + ')';
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fillStyle = isV ? '#ffd52e' : '#081024';
        ctx.fill();
        ctx.strokeStyle = isV ? '#ffffff' : 'rgba(130, 185, 255, 0.55)';
        ctx.lineWidth = isV ? 2.4 : 1.3;
        ctx.stroke();
        ctx.fillStyle = isV ? '#5a0018' : 'rgba(140, 175, 220, 0.55)';
        ctx.font = '900 ' + Math.max(9, Math.round(pr * 1.35)) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isV ? 'V' : '×', px, py + 0.5);
      }

      // Center cap emblem
      ctx.beginPath();
      ctx.arc(0, 0, vDiskR * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = yk.vReach ? '#ff4f86' : '#ffe074';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // V-REACH Heartbeat ring!
      if (yk.vReach) {
        var hb = 0.5 + 0.5 * Math.sin(nowT * 22);
        ctx.beginPath();
        ctx.arc(0, 0, vDiskR * (1.12 + hb * 0.14), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 92, 150, ' + (0.45 + hb * 0.5).toFixed(2) + ')';
        ctx.lineWidth = 3.2;
        ctx.stroke();
      }
      ctx.restore();

      // 6e) 開閉する黄金の大羽根（MECHANICAL GOLDEN WINGS — 羽根モノの主役!!）
      var wingAng = hm.wings ? (hm.wings.angle || 0) : 0; // 0 = closed, 1 = wide open!
      var wingOpen = wingAng > 0.22;
      for (var side = -1; side <= 1; side += 2) {
        var hingeX = PLAY_CX + side * 5.6;
        var hp = projFn(hingeX, 0.6, -13.6);
        if (!hp) continue;
        var wLen = hp.s * 4.55;
        var wThick = hp.s * 1.15;
        // Closed points inward toward mouth; Open swings outward & upward to scoop balls in!
        var rot = side === -1
          ? (-0.18 - wingAng * 0.92)
          : (Math.PI + 0.18 + wingAng * 0.92);
        ctx.save();
        ctx.translate(hp.x, hp.y);
        ctx.rotate(rot);
        // Sculpted mechanical gold wing blade
        var wg = ctx.createLinearGradient(0, -wThick * 0.5, wLen, wThick * 0.5);
        wg.addColorStop(0, wingOpen ? '#fff4a8' : theme.railA);
        wg.addColorStop(0.55, wingOpen ? '#ffc82e' : theme.deckEdge);
        wg.addColorStop(1, theme.railB);
        ctx.beginPath();
        ctx.moveTo(0, -wThick * 0.48);
        ctx.lineTo(wLen * 0.86, -wThick * 0.34);
        ctx.lineTo(wLen, 0);
        ctx.lineTo(wLen * 0.86, wThick * 0.42);
        ctx.lineTo(0, wThick * 0.48);
        ctx.closePath();
        ctx.fillStyle = wg;
        ctx.fill();
        ctx.strokeStyle = wingOpen ? '#ffffff' : '#ffe8a8';
        ctx.lineWidth = wingOpen ? 2.4 : 1.6;
        ctx.stroke();
        // Feather mechanical grooves
        ctx.strokeStyle = 'rgba(90, 48, 0, 0.45)';
        ctx.lineWidth = 1.2;
        for (var fg = 1; fg <= 3; fg++) {
          ctx.beginPath();
          ctx.moveTo(wLen * fg * 0.22, -wThick * 0.3);
          ctx.lineTo(wLen * fg * 0.22, wThick * 0.3);
          ctx.stroke();
        }
        // Brass hinge gear
        ctx.beginPath();
        ctx.arc(0, 0, wThick * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = '#5e3908';
        ctx.fill();
        ctx.strokeStyle = '#ffe588';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Wing OPEN! glowing intake arrow beacon
      if (wingOpen) {
        var opPulse = 0.55 + 0.45 * Math.sin(nowT * 14);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 240, 108, ' + opPulse.toFixed(2) + ')';
        ctx.font = '900 ' + Math.max(11, Math.round(ykTop.s * 1.1)) + 'px system-ui, sans-serif';
        ctx.fillText(bonusActive ? '▼ V開放中！狙え!! ▼' : '▼ 羽根OPEN! 入れろ! ▼', ykTop.x, ykTop.y - ykTop.s * 1.25);
        ctx.restore();
      }

      // Yakumono live ball inside chamber (drawn clearly on top of glass!)
      if (yk.phase !== 'idle' && yk.ballPos) {
        var ybp = projFn(yk.ballPos.x, 0.85, yk.ballPos.z);
        if (ybp) {
          var br = Math.max(6.5, ybp.s * 0.68);
          var bg = ctx.createRadialGradient(ybp.x - br * 0.3, ybp.y - br * 0.3, 1, ybp.x, ybp.y, br);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(0.45, yk.phase === 'sp_chute' ? '#ffe668' : '#d6f2ff');
          bg.addColorStop(1, '#4c6d99');
          ctx.beginPath();
          ctx.arc(ybp.x, ybp.y, br * 1.45, 0, Math.PI * 2);
          ctx.fillStyle = yk.phase === 'sp_chute' ? 'rgba(255, 224, 72, 0.42)' : 'rgba(120, 232, 255, 0.32)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ybp.x, ybp.y, br, 0, Math.PI * 2);
          ctx.fillStyle = bg;
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 7) 盤面最上部の電光アーケード・マーキー（JP / OPEN / ROUND を筐体一体表示！）
    var mq = projFn(PLAY_CX, 0.5, -29.2);
    if (mq) {
      var mh = Math.max(22, mq.s * 2.35);
      var statusText = bonusActive
        ? ('★ BIG BONUS  R' + hm.bonus.round + '/' + hm.bonus.maxRounds + '  🪙' + hm.bonus.medalsEarned + ' ★')
        : (hm.roulette && hm.roulette.active)
          ? '★ ROUND LOTTERY SPINNING!! ★'
          : (yk.phase === 'sp_chute')
            ? '★ 激アツ SPルート突入!! ★'
            : (yk.vReach)
              ? '★ V-CHANCE!! ドキドキ!! ★'
              : (hm.wings && hm.wings.angle > 0.22)
                ? '★ 羽根OPEN!! 中央へ撃て!! ★'
                : ('JP ' + (hm.jackpotPool || 1500).toLocaleString() + ' · 1/2チャッカーを狙え');
      ctx.save();
      ctx.font = '900 ' + Math.max(9, Math.round(mh * 0.45)) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      var tw = ctx.measureText(statusText).width;
      var mw = Math.min(w * 0.86, Math.max(168, tw + 26));
      ctx.fillStyle = theme.marqueeBg;
      ctx.strokeStyle = bonusActive ? '#ffe658' : theme.deckEdge;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(mq.x - mw * 0.5, mq.y - mh * 0.5, mw, mh, mh * 0.45);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = bonusActive || yk.vReach ? '#ffe866' : '#e6f8ff';
      ctx.fillText(statusText, mq.x, mq.y + 0.5);
      ctx.restore();
    }

    // 8) 大当たりラウンド抽選ルーレット盤（3R / 7R / 16R BIG!! — V入賞時の最高潮ドキドキ!!）
    var rl = hm.roulette;
    if (rl && rl.active) {
      var rcx = w * 0.5;
      var rcy = h * 0.44;
      var rRad = Math.min(w, h) * 0.25;
      var slices = [
        { label: '16R', sub: 'BIG!!', col: '#ff3870', txt: '#fff7a8' },
        { label: '3R',  sub: 'MEDAL', col: '#1f4d9e', txt: '#d8f4ff' },
        { label: '7R',  sub: 'SUPER', col: '#c98812', txt: '#fff8c8' },
        { label: '3R',  sub: 'MEDAL', col: '#1a3f82', txt: '#d8f4ff' },
        { label: '7R',  sub: 'SUPER', col: '#d49014', txt: '#fff8c8' },
        { label: '3R',  sub: 'MEDAL', col: '#1f4d9e', txt: '#d8f4ff' }
      ];
      ctx.save();
      // Subtle dark spotlight backdrop
      ctx.fillStyle = 'rgba(4, 10, 26, 0.62)';
      ctx.fillRect(0, 0, w, h);

      // Outer golden bezel with lights
      ctx.beginPath();
      ctx.arc(rcx, rcy, rRad * 1.14, 0, Math.PI * 2);
      ctx.fillStyle = '#2d1c04';
      ctx.fill();
      ctx.strokeStyle = '#ffe566';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Rotating 6-slice wheel
      ctx.save();
      ctx.translate(rcx, rcy);
      ctx.rotate(rl.angle || 0);
      var step = (Math.PI * 2) / slices.length;
      for (var si = 0; si < slices.length; si++) {
        var a0 = si * step - step * 0.5;
        var a1 = a0 + step;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rRad, a0, a1);
        ctx.closePath();
        ctx.fillStyle = slices[si].col;
        ctx.fill();
        ctx.strokeStyle = '#ffe896';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Slice label
        ctx.save();
        ctx.rotate(si * step);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = slices[si].txt;
        ctx.font = '900 ' + Math.round(rRad * 0.24) + 'px system-ui, sans-serif';
        ctx.fillText(slices[si].label, rRad * 0.62, -rRad * 0.05);
        ctx.font = '800 ' + Math.round(rRad * 0.11) + 'px system-ui, sans-serif';
        ctx.fillText(slices[si].sub, rRad * 0.62, rRad * 0.14);
        ctx.restore();
      }
      // Hub
      ctx.beginPath();
      ctx.arc(0, 0, rRad * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe052';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#4a1c00';
      ctx.font = '900 ' + Math.round(rRad * 0.16) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('V', 0, 1);
      ctx.restore();

      // Top pointer arrow (pointing down at winning slice!)
      ctx.beginPath();
      ctx.moveTo(rcx, rcy - rRad * 0.92);
      ctx.lineTo(rcx - 14, rcy - rRad * 1.26);
      ctx.lineTo(rcx + 14, rcy - rRad * 1.26);
      ctx.closePath();
      ctx.fillStyle = '#ff4478';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Title above wheel
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe875';
      ctx.font = '900 ' + Math.max(16, Math.round(rRad * 0.22)) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText(rl.locked ? ('★ ' + rl.result + 'R 大当たり確定!! ★') : '★ V入賞！ラウンド抽選!! ★', rcx, rcy - rRad * 1.44);
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    THEMES: THEMES,
    getTheme: getTheme,
    createMedalShower: createMedalShower,
    renderBoard: renderBoard
  };
}));
