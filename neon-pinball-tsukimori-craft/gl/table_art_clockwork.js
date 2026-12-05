(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriCraftTableArt = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  var PLAY_CX = -0.9;

  var THEMES = [
    {
      id: 'clockwork', name: '月時計', label: '月時計・真鍮',
      deckEdge: '#e6b85c', railA: '#f5d27a', railB: '#8e6322',
      gearCol: 'rgba(232, 184, 88, 0.24)', gearRim: 'rgba(255, 226, 138, 0.44)',
      accent: '#5ef2ff', gold: '#ffd966', bulbA: '#ffe57f', bulbB: '#66f3ff',
      domeTint: 'rgba(110, 215, 255, 0.14)', marqueeBg: 'rgba(10, 20, 48, 0.93)'
    },
    {
      id: 'festival', name: '星祭り', label: '星祭りの金時計',
      deckEdge: '#ffd54f', railA: '#fff0a0', railB: '#c48a14',
      gearCol: 'rgba(255, 210, 74, 0.22)', gearRim: 'rgba(255, 240, 150, 0.48)',
      accent: '#ff70c0', gold: '#ffe044', bulbA: '#ffdf4d', bulbB: '#ff70c0',
      domeTint: 'rgba(255, 224, 102, 0.13)', marqueeBg: 'rgba(22, 12, 48, 0.94)'
    },
    {
      id: 'fantasy', name: '魔法陣', label: 'からくり魔法陣',
      deckEdge: '#d99a56', railA: '#e8b97c', railB: '#6b421f',
      gearCol: 'rgba(112, 248, 198, 0.20)', gearRim: 'rgba(182, 138, 255, 0.44)',
      accent: '#64ffcb', gold: '#ffcb6b', bulbA: '#64ffcb', bulbB: '#d28aff',
      domeTint: 'rgba(128, 255, 212, 0.12)', marqueeBg: 'rgba(26, 16, 14, 0.94)'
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
    if (r < 5) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    var step = (Math.PI * 2) / teeth;
    for (var i = 0; i < teeth; i++) {
      var a0 = i * step, a1 = a0 + step * 0.22, a2 = a0 + step * 0.50, a3 = a0 + step * 0.72;
      var ri = r * 0.84, ro = r;
      if (i === 0) ctx.moveTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
      else ctx.lineTo(Math.cos(a0) * ri, Math.sin(a0) * ri);
      ctx.lineTo(Math.cos(a1) * ro, Math.sin(a1) * ro);
      ctx.lineTo(Math.cos(a2) * ro, Math.sin(a2) * ro);
      ctx.lineTo(Math.cos(a3) * ri, Math.sin(a3) * ri);
    }
    ctx.closePath();
    ctx.fillStyle = fillCol; ctx.fill();
    ctx.strokeStyle = strokeCol; ctx.lineWidth = Math.max(1, r * 0.045); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2); ctx.stroke();
    for (var s = 0; s < 4; s++) {
      var sa = (s * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * r * 0.18, Math.sin(sa) * r * 0.18);
      ctx.lineTo(Math.cos(sa) * r * 0.56, Math.sin(sa) * r * 0.56);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fillStyle = strokeCol; ctx.fill();
    ctx.restore();
  }

  function drawRunicRing(ctx, cx, cy, r, rot, colA, colB) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = colA; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = colB; ctx.lineWidth = 1.1;
    for (var tri = 0; tri < 2; tri++) {
      ctx.beginPath();
      for (var k = 0; k < 3; k++) {
        var ang = (k * Math.PI * 2) / 3 + (tri ? Math.PI / 3 : 0);
        var px = Math.cos(ang) * r * 0.82, py = Math.sin(ang) * r * 0.82;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawChasingBulbs(ctx, projFn, nowT, theme, questActive, chanceActive) {
    var coords = [];
    for (var z = 17.5; z >= -20.5; z -= 3.8) coords.push([-13.2, 0.25, z]);
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI - (i / 10) * Math.PI;
      coords.push([0.4 + Math.cos(a) * 13.6, 0.25, -20.5 - Math.sin(a) * 11.4]);
    }
    for (var zr = -20.5; zr <= 17.5; zr += 3.8) coords.push([14.0, 0.25, zr]);

    var n = coords.length;
    var meteorHead = (nowT * 26) % n;
    var phase = Math.floor(nowT * (questActive ? 15 : 6));
    for (var b = 0; b < n; b++) {
      var p = projFn(coords[b][0], coords[b][1], coords[b][2]);
      if (!p) continue;
      var r = Math.max(2.2, p.s * 0.22);
      var lit = false, glow = 0;
      if (chanceActive) {
        var d1 = (meteorHead - b + n) % n;
        var d2 = ((meteorHead + n * 0.5) - b + n) % n;
        var dMin = Math.min(d1, d2);
        if (dMin < 5.0) { lit = true; glow = 1 - dMin / 5.0; }
      } else {
        lit = ((b + phase) % 3) === 0;
        glow = lit ? 1 : 0;
      }
      var col = chanceActive
        ? (glow > 0.65 ? '#fff8a6' : '#66f5ff')
        : (questActive ? ((b + phase) % 2 === 0 ? '#ffe85c' : '#ff70c0') : (b % 2 === 0 ? theme.bulbA : theme.bulbB));
      ctx.beginPath();
      ctx.arc(p.x, p.y, lit ? r * (1.05 + glow * 0.65) : r * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = lit ? col : 'rgba(255,255,255,0.14)';
      ctx.fill();
      if (lit && glow > 0.45) {
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
      }
    }
  }

  function createShardShower() {
    var shards = [];
    function spawn(x, y, count, power) {
      var n = Math.min(85, count || 14);
      var sp = power || 1.0;
      for (var i = 0; i < n; i++) {
        if (shards.length > 140) shards.shift();
        var ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
        var spd = (190 + Math.random() * 320) * sp;
        shards.push({
          x: x + (Math.random() - 0.5) * 32, y: y + (Math.random() - 0.5) * 16,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 85 * sp,
          spin: Math.random() * Math.PI * 2, spinV: 6 + Math.random() * 10,
          r: 6.5 + Math.random() * 4.5, life: 0, maxLife: 1.45 + Math.random() * 0.85,
          col: (i % 3 === 0) ? '#7cf7ff' : '#ffe570', bounced: false
        });
      }
    }
    function stepAndDraw(ctx, dt, w, h) {
      if (!shards.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      for (var i = shards.length - 1; i >= 0; i--) {
        var s = shards[i];
        s.life += dt;
        if (s.life >= s.maxLife) { shards.splice(i, 1); continue; }
        s.vy += 820 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.spin += s.spinV * dt;
        if (s.y > h - 30 && !s.bounced) { s.y = h - 30; s.vy = -Math.abs(s.vy) * 0.45; s.vx *= 0.82; s.bounced = true; }
        var alpha = s.life > s.maxLife - 0.35 ? Math.max(0, (s.maxLife - s.life) / 0.35) : 1;
        ctx.save();
        ctx.globalAlpha = alpha; ctx.translate(s.x, s.y); ctx.rotate(s.spin);
        ctx.beginPath();
        for (var k = 0; k < 8; k++) {
          var ka = (k * Math.PI) / 4, kr = (k % 2 === 0) ? s.r * 1.15 : s.r * 0.42;
          if (k === 0) ctx.moveTo(Math.cos(ka) * kr, Math.sin(ka) * kr); else ctx.lineTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
        }
        ctx.closePath(); ctx.fillStyle = s.col; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
    return { spawn: spawn, stepAndDraw: stepAndDraw, count: function () { return shards.length; } };
  }

  function drawTreasureShelfOverlay(ctx, ts, nowT, w, h) {
    var panelW = Math.min(w - 24, 416);
    var panelH = ts.phase === 'reveal' ? 196 : 154;
    var px = (w - panelW) * 0.5, py = h * 0.25;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 26, 0.52)';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(10, 20, 48, 0.95)';
    ctx.strokeStyle = ts.grade === 'gold' ? '#ffe566' : (ts.grade === 'silver' ? '#b8f0ff' : '#e6a866');
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.roundRect(px, py, panelW, panelH, 18); ctx.fill(); ctx.stroke();

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var titleTxt = ts.phase === 'rolling'
      ? (ts.rimWobble ? '✦ ギリギリ!! どの宝箱に止まる!? ✦' : '✦ 宝箱の3段棚！転がれ銀玉!! ✦')
      : ts.phase === 'hold' ? '✦ 結果確定……！宝箱が開く!! ✦'
      : ts.phase === 'upgrade' ? '✦ 光が昇格!! 宝箱がグレードアップ!! ✦'
      : (ts.grade === 'gold' ? '👑 金の宝箱 開封!! 👑' : (ts.grade === 'silver' ? '✦ 銀の宝箱 開封!! ✦' : '✦ 銅の宝箱 開封!! ✦'));
    ctx.fillStyle = ts.phase === 'upgrade' || ts.grade === 'gold' ? '#ffe870' : '#d8f6ff';
    ctx.font = '900 ' + Math.max(13, Math.min(16, Math.round(panelW * 0.041))) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(titleTxt, w * 0.5, py + 24);

    var trackX = px + 22, trackW = panelW - 44, trackY = py + 52, trackH = 54;
    var zones = [
      { id: 'bronze', label: '銅の宝箱', sub: 'お宝1個', colA: '#6b3f1e', colB: '#b97842', hi: '#f2b87a' },
      { id: 'silver', label: '銀の宝箱', sub: 'レア確定2個', colA: '#2a4668', colB: '#6ba0cc', hi: '#ccf2ff' },
      { id: 'gold',   label: '金の宝箱', sub: 'SR以上3個!', colA: '#6d4b0a', colB: '#e6b22e', hi: '#fff28a' }
    ];
    var zw = trackW / 3;
    for (var zi = 0; zi < 3; zi++) {
      var z = zones[zi], zx = trackX + zi * zw;
      var activeZ = (ts.phase === 'rolling')
        ? ((zi === 0 && ts.bx < -1.7) || (zi === 1 && ts.bx >= -1.7 && ts.bx < 1.7) || (zi === 2 && ts.bx >= 1.7))
        : (ts.grade === z.id);
      var zg = ctx.createLinearGradient(zx, trackY, zx, trackY + trackH);
      zg.addColorStop(0, activeZ ? z.colB : z.colA); zg.addColorStop(1, z.colA);
      ctx.fillStyle = zg;
      ctx.beginPath(); ctx.roundRect(zx + 3, trackY, zw - 6, trackH, 10); ctx.fill();
      ctx.strokeStyle = activeZ ? z.hi : 'rgba(255,255,255,0.22)'; ctx.lineWidth = activeZ ? 2.6 : 1.1; ctx.stroke();
      ctx.fillStyle = activeZ ? '#ffffff' : 'rgba(255,255,255,0.72)';
      ctx.font = '900 12px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText(z.label, zx + zw * 0.5, trackY + 20);
      ctx.fillStyle = activeZ ? z.hi : 'rgba(255,255,255,0.52)';
      ctx.font = '800 10px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText(z.sub, zx + zw * 0.5, trackY + 38);
    }

    for (var ri = 1; ri <= 2; ri++) {
      var rx = trackX + ri * zw;
      ctx.beginPath();
      ctx.moveTo(rx - 6, trackY + trackH); ctx.lineTo(rx, trackY + trackH - 16); ctx.lineTo(rx + 6, trackY + trackH);
      ctx.closePath();
      ctx.fillStyle = (ri === 2 && ts.rimWobble) ? '#fff275' : '#e6b85c';
      ctx.fill();
    }

    var normX = (Math.max(-5.1, Math.min(5.1, ts.bx || 0)) + 5.1) / 10.2;
    var ballX = trackX + normX * trackW;
    var ballY = trackY + trackH - 12 - (ts.by || 0) * 14;
    var br = 10;
    if (ts.rimWobble && ts.phase === 'rolling') {
      var wp = 0.5 + 0.5 * Math.sin(nowT * 24);
      ctx.beginPath(); ctx.arc(ballX, ballY, br * (1.8 + wp * 0.6), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 232, 92, ' + (0.35 + wp * 0.35).toFixed(2) + ')'; ctx.fill();
    }
    var bg = ctx.createRadialGradient(ballX - 3, ballY - 3, 1, ballX, ballY, br);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.55, '#d6f4ff'); bg.addColorStop(1, '#5878a8');
    ctx.beginPath(); ctx.arc(ballX, ballY, br, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();

    if (ts.phase === 'hold' || ts.phase === 'upgrade') {
      var pulse = 0.5 + 0.5 * Math.sin(nowT * 22);
      ctx.fillStyle = ts.phase === 'upgrade' ? '#ffe868' : 'rgba(255, 240, 175, ' + (0.65 + pulse * 0.35).toFixed(2) + ')';
      ctx.font = '900 13px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText(ts.phase === 'upgrade' ? '★ 銅 → 銀 → 金 昇格フラッシュ!! ★' : '……ドキドキ……', w * 0.5, py + 128);
    } else if (ts.phase === 'reveal' && ts.items && ts.items.length) {
      var itemW = (panelW - 36) / ts.items.length;
      for (var ii = 0; ii < ts.items.length; ii++) {
        var it = ts.items[ii], ix = px + 18 + ii * itemW, iy = py + 116;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.strokeStyle = it.rarity === 'relic' ? '#ff82c8' : (it.rarity === 'sr' ? '#ffd866' : (it.rarity === 'rare' ? '#7affc8' : '#9fe2ff'));
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(ix + 4, iy, itemW - 8, 62, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = '800 18px system-ui, sans-serif';
        ctx.fillText(it.icon || '✦', ix + itemW * 0.5, iy + 18);
        ctx.font = '900 10.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(it.name, ix + itemW * 0.5, iy + 39);
        ctx.fillStyle = '#ffe588'; ctx.font = '800 9px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(it.label + ' GET!', ix + itemW * 0.5, iy + 53);
      }
    } else {
      ctx.fillStyle = '#a8e4ff'; ctx.font = '800 11px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText('右の金の棚に止まるほどレアなお宝がGETできる！', w * 0.5, py + 128);
    }
    ctx.restore();
  }

  // キャラなし高級からくり版：下部真鍮クロック・チャンスタイム帯
  function drawChanceClockBar(ctx, ct, nowT, w, h, theme) {
    if (!ct || !ct.bannerText || ct.bannerTimer <= 0) return;
    var boxW = Math.min(w - 28, 360), boxH = 54;
    var boxX = (w - boxW) * 0.5, boxY = h - boxH - 16;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(8, 16, 38, 0.94)';
    ctx.strokeStyle = theme.gold;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14); ctx.fill(); ctx.stroke();

    // 左端の回転真鍮歯車エンブレム
    drawGear(ctx, boxX + 28, boxY + boxH * 0.5, 16, 10, nowT * 4.5, 'rgba(255,216,102,0.28)', '#ffe885');

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe588';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.fillText('✦ CHANCE TIME', boxX + 54, boxY + 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(ct.bannerText, boxX + 54, boxY + 37);
    ctx.restore();
  }

  function renderBoard(ctx, rs, projFn, w, h) {
    var tb = rs && rs.table;
    if (!tb) return;
    var nowT = rs.time || 0;
    var theme = getTheme(tb.cabinetTheme || 0);
    var questActive = !!(tb.quest && tb.quest.active);
    var ct = tb.chanceTime || {};
    var chanceActive = !!(ct.active);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    // 1) 盤面インレイ＆回転する真鍮歯車・魔法陣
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
      }
    }

    // 1b) ★実機ピンボール象徴：床埋め込み点滅矢印インサートライト（狙い目5レーン＋中央倍率メダリオン！）
    function drawInsertArrow(tx, tz, ang, col, lit, pulseSpeed) {
      var ip = projFn(tx, 0.08, tz);
      if (!ip) return;
      var sz = Math.max(6, ip.s * 0.85);
      var glow = lit ? (0.55 + 0.45 * Math.sin(nowT * (pulseSpeed || 7.5))) : 0.16;
      ctx.save();
      ctx.translate(ip.x, ip.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.72, sz * 0.65); ctx.lineTo(0, sz * 0.32); ctx.lineTo(-sz * 0.72, sz * 0.65);
      ctx.closePath();
      ctx.fillStyle = lit ? col : 'rgba(255,255,255,0.08)';
      ctx.globalAlpha = glow;
      ctx.fill();
      ctx.globalAlpha = lit ? 0.92 : 0.25;
      ctx.strokeStyle = col;
      ctx.lineWidth = lit ? 1.5 : 0.9;
      ctx.stroke();
      ctx.restore();
    }
    var doorIsOpen = !!(tb.doors && tb.doors.angle > 0.25);
    // 左オービット＆スピナー誘導（シアン）
    drawInsertArrow(-8.9, 1.8, -0.08, '#5ef2ff', true, 5.5);
    drawInsertArrow(-8.9, -5.2, -0.08, '#5ef2ff', tb.orbits && tb.orbits.flashL > 0 || true, 6.5);
    // 左奥クロスランプ誘導（ゴールド）
    drawInsertArrow(-7.0, 2.6, -0.35, '#ffd866', true, 6.0);
    drawInsertArrow(-7.8, -1.2, -0.32, '#ffd866', tb.crossRamp && tb.crossRamp.flash > 0 || true, 7.5);
    // 中央・月の扉誘導（扉OPEN時は高速点滅！）
    drawInsertArrow(PLAY_CX, 2.2, 0, doorIsOpen ? '#ff64a8' : '#ffe570', doorIsOpen, 12.0);
    drawInsertArrow(PLAY_CX, -0.4, 0, doorIsOpen ? '#ff64a8' : '#ffe570', doorIsOpen, 12.0);
    // 右上流れ星レール＆右オービット誘導（エメラルド）
    drawInsertArrow(5.4, 2.6, 0.32, '#64ffcb', true, 6.0);
    drawInsertArrow(6.6, -1.6, 0.24, '#64ffcb', !!(tb.starRailBoost || doorIsOpen), 9.0);
    // ロック穴誘導（バイオレット：3連撃破で激しく点滅！）
    drawInsertArrow(-4.8, 3.8, -0.42, '#d28aff', !!(tb.lockHole && tb.lockHole.lit), 11.0);

    // 中央下段：真鍮の倍率メダリオン（×1〜×4）＆オービットコンボ表示
    var medP = projFn(PLAY_CX, 0.08, 6.8);
    if (medP) {
      var mr2 = Math.max(15, medP.s * 1.95);
      ctx.save();
      ctx.beginPath(); ctx.arc(medP.x, medP.y, mr2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 22, 48, 0.72)'; ctx.fill();
      ctx.strokeStyle = rs.multiplier >= 3 ? '#ffe566' : 'rgba(230, 184, 92, 0.65)';
      ctx.lineWidth = rs.multiplier >= 2 ? 2.4 : 1.4; ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rs.multiplier >= 2 ? '#ffe875' : '#9fe2ff';
      ctx.font = '900 ' + Math.round(mr2 * 0.72) + 'px system-ui, sans-serif';
      ctx.fillText('×' + (rs.multiplier || 1), medP.x, medP.y + 0.5);
      ctx.restore();
    }

    // 1c) ★左アウトレーン「キックバック」バネ救済インジケーター
    if (tb.kickback) {
      var kbP = projFn(tb.kickback.x, 0.25, tb.kickback.z);
      if (kbP) {
        var kr = Math.max(8, kbP.s * 0.85);
        var kbLit = tb.kickback.lit || tb.kickback.flash > 0;
        ctx.save();
        ctx.beginPath(); ctx.arc(kbP.x, kbP.y, kr, 0, Math.PI * 2);
        ctx.fillStyle = kbLit ? 'rgba(255, 196, 60, 0.88)' : 'rgba(20, 34, 62, 0.55)'; ctx.fill();
        ctx.strokeStyle = kbLit ? '#ffffff' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = kbLit ? '#3a1a00' : 'rgba(255,255,255,0.32)';
        ctx.font = '900 ' + Math.max(8, Math.round(kr * 0.95)) + 'px system-ui, sans-serif';
        ctx.fillText('▲', kbP.x, kbP.y);
        ctx.restore();
      }
    }

    // 1d) ★左上「物理ロック穴」（3連ターゲット全倒しで開放→2球ロックでマルチボール・ラッシュ！）
    if (tb.lockHole) {
      var lkP = projFn(tb.lockHole.x, 0.3, tb.lockHole.z);
      if (lkP) {
        var lr = Math.max(10, lkP.s * 1.15);
        var lkLit = tb.lockHole.lit || tb.lockHole.flash > 0;
        ctx.save();
        if (lkLit) {
          var lp = 0.5 + 0.5 * Math.sin(nowT * 10);
          ctx.beginPath(); ctx.arc(lkP.x, lkP.y, lr * (1.28 + lp * 0.24), 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(210, 138, 255, ' + (0.45 + lp * 0.5).toFixed(2) + ')';
          ctx.lineWidth = 2.4; ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(lkP.x, lkP.y, lr, 0, Math.PI * 2);
        ctx.fillStyle = lkLit ? '#2c1052' : '#0a1428'; ctx.fill();
        ctx.strokeStyle = lkLit ? '#e0a8ff' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = lkLit ? '#fff2b0' : 'rgba(255,255,255,0.32)';
        ctx.font = '900 ' + Math.max(8, Math.round(lr * 0.65)) + 'px system-ui, sans-serif';
        ctx.fillText('L' + tb.lockHole.locked + '/2', lkP.x, lkP.y + 0.5);
        ctx.restore();
      }
    }

    // 2) 外周電飾（チャンスタイム中は流れ星チェイス！）
    drawChasingBulbs(ctx, projFn, nowT, theme, questActive, chanceActive);

    // 3) ★二層真鍮クロスランプ（落ち影＋クローム二重ワイヤーレール）
    var crossPts = projPts(projFn, [
      [-9.0, 0.45, -17.6], [-6.4, 2.2, -23.5], [-0.5, 3.4, -27.2],
      [5.4, 2.2, -23.5], [8.2, 0.75, -17.8]
    ]);
    if (crossPts.length >= 4) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // 盤面への落ち影
      ctx.save(); ctx.translate(4, 10);
      poly(ctx, crossPts, false);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = Math.max(7, crossPts[0].s * 1.05); ctx.stroke();
      ctx.restore();
      // 外側発光＆金属チューブ
      poly(ctx, crossPts, false);
      ctx.strokeStyle = tb.crossRamp.flash > 0 ? 'rgba(128, 248, 255, 0.92)' : 'rgba(92, 224, 255, 0.45)';
      ctx.lineWidth = Math.max(6, crossPts[0].s * 0.92); ctx.stroke();
      poly(ctx, crossPts, false);
      ctx.strokeStyle = '#dffaff'; ctx.lineWidth = Math.max(2.0, crossPts[0].s * 0.25); ctx.stroke();
      ctx.restore();
    }

    // 4) 右上クローム「流れ星レール」（落ち影＋真鍮レール）
    var rampPts = projPts(projFn, [
      [8.4, 0.4, -14.0], [9.2, 0.7, -18.5], [8.2, 0.9, -22.2],
      [5.8, 0.9, -23.8], [3.1, 0.75, -18.5], [2.4, 0.55, -13.5]
    ]);
    if (rampPts.length >= 4) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.save(); ctx.translate(3, 7);
      poly(ctx, rampPts, false);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.lineWidth = Math.max(6, rampPts[0].s * 0.95); ctx.stroke();
      ctx.restore();
      poly(ctx, rampPts, false);
      ctx.strokeStyle = (questActive || chanceActive) ? 'rgba(255, 232, 92, 0.78)' : 'rgba(240, 194, 78, 0.52)';
      ctx.lineWidth = Math.max(5.5, rampPts[0].s * 0.85); ctx.stroke();
      poly(ctx, rampPts, false);
      ctx.strokeStyle = '#fff6cc'; ctx.lineWidth = Math.max(1.8, rampPts[0].s * 0.24); ctx.stroke();
      ctx.restore();
    }

    // 5) ★左レーン物理スピナー（真鍮の回転ブレード＋金属ブラケット）
    var spn = tb.spinner;
    var spnP = projFn(spn.x, 0.5, spn.z);
    if (spnP) {
      var sw = Math.max(16, spnP.s * 2.0);
      var sh = Math.max(4.5, Math.abs(Math.cos(spn.angle || 0)) * sw * 0.56 + 3.5);
      ctx.save();
      ctx.translate(spnP.x, spnP.y);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.roundRect(-sw * 0.5 + 2, -sh * 0.5 + 4, sw, sh, 3); ctx.fill();
      var spG = ctx.createLinearGradient(0, -sh * 0.5, 0, sh * 0.5);
      spG.addColorStop(0, spn.flash > 0 ? '#ffffff' : '#fff4b8');
      spG.addColorStop(0.5, '#e8b038');
      spG.addColorStop(1, '#7a4f0a');
      ctx.fillStyle = spG;
      ctx.strokeStyle = '#ffe999'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 3); ctx.fill(); ctx.stroke();
      // 左右の真鍮支柱リベット
      ctx.fillStyle = '#ffe278';
      ctx.beginPath(); ctx.arc(-sw * 0.56, 0, 2.8, 0, Math.PI * 2); ctx.arc(sw * 0.56, 0, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 6) ★月光の磁石ロック（立体コイル＆エネルギーリング）
    var mag = tb.magnet;
    var magP = projFn(mag.x, 0.35, mag.z);
    if (magP) {
      var mr = Math.max(11, magP.s * 1.35);
      var mPulse = 0.5 + 0.5 * Math.sin(nowT * (mag.holdTimer > 0 ? 24 : 5));
      ctx.save();
      if (mag.armed || mag.holdTimer > 0) {
        ctx.beginPath(); ctx.arc(magP.x, magP.y, mr * (1.22 + mPulse * 0.32), 0, Math.PI * 2);
        ctx.strokeStyle = mag.holdTimer > 0 ? 'rgba(255, 240, 100, 0.92)' : 'rgba(110, 242, 255, 0.55)';
        ctx.lineWidth = mag.holdTimer > 0 ? 3.2 : 1.8; ctx.stroke();
      }
      var mgG = ctx.createRadialGradient(magP.x - mr * 0.25, magP.y - mr * 0.25, 1, magP.x, magP.y, mr * 0.9);
      mgG.addColorStop(0, mag.holdTimer > 0 ? '#fffbe0' : (mag.armed ? '#8cf8ff' : '#2a3d60'));
      mgG.addColorStop(0.55, mag.holdTimer > 0 ? '#f0b828' : (mag.armed ? '#1a4c8a' : '#0f1c36'));
      mgG.addColorStop(1, '#081020');
      ctx.beginPath(); ctx.arc(magP.x, magP.y, mr * 0.88, 0, Math.PI * 2);
      ctx.fillStyle = mgG; ctx.fill();
      ctx.strokeStyle = mag.armed ? '#ffe288' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = mag.holdTimer > 0 ? '#3a1c00' : (mag.armed ? '#ffffff' : 'rgba(255,255,255,0.35)');
      ctx.font = '900 ' + Math.max(8, Math.round(mr * 0.62)) + 'px system-ui, sans-serif';
      ctx.fillText('✦', magP.x, magP.y + 0.5);
      ctx.restore();
    }

    // 7) 左壁 3連ゴールドターゲット（立体ベベル）
    for (var dt = 0; dt < tb.dropTargets.length; dt++) {
      var trg = tb.dropTargets[dt], tp = projFn(trg.x, 0.35, trg.z);
      if (!tp) continue;
      var tw = Math.max(6.5, tp.s * 0.68), th = Math.max(13, tp.s * 1.48);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.roundRect(tp.x - tw * 0.5 + 2, tp.y - th * 0.5 + 3, tw, th, 3); ctx.fill();
      ctx.fillStyle = trg.down ? 'rgba(30, 48, 78, 0.55)' : (trg.flash > 0 ? '#ffffff' : theme.gold);
      ctx.strokeStyle = trg.down ? 'rgba(130, 190, 255, 0.35)' : '#fff6c2'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(tp.x - tw * 0.5, tp.y - th * 0.5, tw, th, 3); ctx.fill(); ctx.stroke();
    }

    // 8) 星の鍵穴（★1 / ★2：立体金属ベゼル＆落ち影・余計な日本語ラベルなし）
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (var ci = 0; ci < tb.keyholes.length; ci++) {
      var kh = tb.keyholes[ci], cp = projFn(kh.x, 0.32, kh.z);
      if (!cp) continue;
      var cr = Math.max(10, cp.s * kh.r * 0.92);
      ctx.beginPath(); ctx.arc(cp.x + 2, cp.y + 4, cr * 1.15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.48)'; ctx.fill();
      var bezel = ctx.createLinearGradient(cp.x, cp.y - cr, cp.x, cp.y + cr);
      bezel.addColorStop(0, '#fff2b0'); bezel.addColorStop(0.5, kh.opens >= 2 ? '#e65896' : '#d69d34'); bezel.addColorStop(1, '#4a2a06');
      ctx.beginPath(); ctx.arc(cp.x, cp.y, cr * 1.16, 0, Math.PI * 2);
      ctx.fillStyle = kh.flash > 0 ? '#ffffff' : bezel; ctx.fill();
      ctx.beginPath(); ctx.arc(cp.x, cp.y, cr * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = kh.flash > 0 ? '#fff6a0' : (kh.opens >= 2 ? '#3d0a20' : '#0b1b3a'); ctx.fill();
      ctx.fillStyle = kh.flash > 0 ? '#1d1000' : (kh.opens >= 2 ? '#ffd2e6' : '#ffe885');
      ctx.font = '900 ' + Math.round(cr * 0.92) + 'px system-ui, sans-serif';
      ctx.fillText('★' + kh.opens, cp.x, cp.y + 0.5);
    }
    ctx.restore();

    // 8b) 玉がプランジャーレーン待機中なら右下に分かりやすい発射プロンプトを表示
    if (rs.ballInLane) {
      var plP = projFn(10.62, 0.5, 16.5);
      if (plP) {
        var ppPulse = 0.55 + 0.45 * Math.sin(nowT * 7.0);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 238, 130, ' + ppPulse.toFixed(2) + ')';
        ctx.font = '900 12px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText('▲ TAPで発射', Math.min(w - 48, plP.x), plP.y - 26);
        ctx.restore();
      }
    }

    // 9) 月の工房（クリスタルドーム＋物理シーソー＋回転する星の歯車＆5本仕切りピン＋バネ減衰の月の扉）
    var ws = tb.workshop;
    var ykTop = projFn(PLAY_CX, 0.55, -14.4), ykCtr = projFn(PLAY_CX, 0.45, -6.8), ykBot = projFn(PLAY_CX, 0.35, -2.6);
    if (ykTop && ykCtr && ykBot) {
      var domeRx = ykCtr.s * 5.6, domeRy = Math.abs(ykBot.y - ykTop.y) * 0.56, domeCy = (ykTop.y + ykBot.y) * 0.5;
      ctx.save();
      var domeGrad = ctx.createRadialGradient(ykCtr.x, domeCy - domeRy * 0.25, domeRx * 0.1, ykCtr.x, domeCy, domeRx * 1.15);
      domeGrad.addColorStop(0, questActive ? 'rgba(255, 224, 96, 0.26)' : theme.domeTint);
      domeGrad.addColorStop(0.75, 'rgba(10, 22, 52, 0.72)'); domeGrad.addColorStop(1, 'rgba(6, 12, 28, 0.88)');
      ctx.beginPath(); ctx.ellipse(ykCtr.x, domeCy, domeRx, domeRy, 0, 0, Math.PI * 2);
      ctx.fillStyle = domeGrad; ctx.fill();
      ctx.strokeStyle = (questActive || chanceActive) ? '#ffe666' : theme.deckEdge;
      ctx.lineWidth = Math.max(2.4, ykCtr.s * 0.28); ctx.stroke();

      // 物理シーソー
      var brCtr = projFn(PLAY_CX, 0.55, -11.3);
      if (brCtr) {
        var brW = brCtr.s * 5.2;
        ctx.save(); ctx.translate(brCtr.x, brCtr.y); ctx.rotate(ws.seesawAngle || 0);
        var brGrad = ctx.createLinearGradient(-brW * 0.5, 0, brW * 0.5, 0);
        brGrad.addColorStop(0, '#a87020'); brGrad.addColorStop(0.5, '#ffe588'); brGrad.addColorStop(1, '#a87020');
        ctx.fillStyle = brGrad; ctx.strokeStyle = '#fff4c2'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(-brW * 0.5, -brCtr.s * 0.28, brW, brCtr.s * 0.56, 4); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, brCtr.s * 0.22, 0, Math.PI * 2); ctx.fillStyle = '#331c00'; ctx.fill();
        ctx.restore();
      }

      // 回転する星の歯車（5ポケット＋5本の回転仕切りピン＋黄金の月の祭壇）
      var gearR = ykCtr.s * 3.25, gearAng = ws.gearAngle || 0;
      ctx.save(); ctx.translate(ykCtr.x, ykCtr.y);
      var dGrad = ctx.createRadialGradient(0, 0, gearR * 0.15, 0, 0, gearR);
      dGrad.addColorStop(0, '#2a3d6e'); dGrad.addColorStop(0.7, '#16254a'); dGrad.addColorStop(1, '#c8922e');
      ctx.beginPath(); ctx.arc(0, 0, gearR, 0, Math.PI * 2); ctx.fillStyle = dGrad; ctx.fill();
      ctx.strokeStyle = ws.altarNear ? '#fff078' : theme.gold; ctx.lineWidth = ws.altarNear ? 3.5 : 2.2; ctx.stroke();
      for (var pk = 0; pk < 5; pk++) {
        var pa = gearAng + (pk * Math.PI * 2) / 5;
        var ppx = Math.cos(pa) * gearR * 0.62, ppy = Math.sin(pa) * gearR * 0.62, pr = gearR * 0.24, isAltar = pk === 0;
        if (isAltar) {
          ctx.beginPath(); ctx.arc(ppx, ppy, pr * 1.48, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 224, 72, ' + (0.38 + 0.28 * Math.sin(nowT * 14)).toFixed(2) + ')'; ctx.fill();
        }
        ctx.beginPath(); ctx.arc(ppx, ppy, pr, 0, Math.PI * 2);
        ctx.fillStyle = isAltar ? '#ffd52e' : '#081024'; ctx.fill();
        ctx.strokeStyle = isAltar ? '#ffffff' : 'rgba(130, 185, 255, 0.55)'; ctx.lineWidth = isAltar ? 2.4 : 1.3; ctx.stroke();
        ctx.fillStyle = isAltar ? '#5a2200' : 'rgba(140, 175, 220, 0.55)';
        ctx.font = '900 ' + Math.max(9, Math.round(pr * 1.25)) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(isAltar ? '✦' : '·', ppx, ppy + 0.5);

        var pinA = gearAng + ((pk + 0.5) * Math.PI * 2) / 5;
        ctx.beginPath(); ctx.arc(Math.cos(pinA) * gearR * 0.62, Math.sin(pinA) * gearR * 0.62, Math.max(2.6, gearR * 0.095), 0, Math.PI * 2);
        ctx.fillStyle = '#ffe588'; ctx.fill(); ctx.strokeStyle = '#663c00'; ctx.lineWidth = 1.0; ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, 0, gearR * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = ws.altarNear ? '#ff64a0' : '#ffe074'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();
      if (ws.altarNear) {
        var hb = 0.5 + 0.5 * Math.sin(nowT * 24);
        ctx.beginPath(); ctx.arc(0, 0, gearR * (1.12 + hb * 0.14), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 112, 170, ' + (0.45 + hb * 0.5).toFixed(2) + ')'; ctx.lineWidth = 3.2; ctx.stroke();
      }
      ctx.restore();

      // バネ減衰の月の扉
      var doorAng = tb.doors ? (tb.doors.angle || 0) : 0, doorOpen = doorAng > 0.25;
      for (var side = -1; side <= 1; side += 2) {
        var hp = projFn(PLAY_CX + side * 5.6, 0.6, -13.6);
        if (!hp) continue;
        var wLen = hp.s * 4.4, wThick = hp.s * 1.1;
        var rot = side === -1 ? (-0.18 - doorAng * 0.92) : (Math.PI + 0.18 + doorAng * 0.92);
        ctx.save(); ctx.translate(hp.x, hp.y); ctx.rotate(rot);
        var wg = ctx.createLinearGradient(0, -wThick * 0.5, wLen, wThick * 0.5);
        wg.addColorStop(0, doorOpen ? '#fff4a8' : theme.railA);
        wg.addColorStop(0.55, doorOpen ? '#ffc82e' : theme.deckEdge);
        wg.addColorStop(1, theme.railB);
        ctx.beginPath();
        ctx.moveTo(0, -wThick * 0.48); ctx.lineTo(wLen * 0.86, -wThick * 0.34); ctx.lineTo(wLen, 0);
        ctx.lineTo(wLen * 0.86, wThick * 0.42); ctx.lineTo(0, wThick * 0.48); ctx.closePath();
        ctx.fillStyle = wg; ctx.fill();
        ctx.strokeStyle = doorOpen ? '#ffffff' : '#ffe8a8'; ctx.lineWidth = doorOpen ? 2.4 : 1.6; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, wThick * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = '#5e3908'; ctx.fill(); ctx.strokeStyle = '#ffe588'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }
      if (doorOpen) {
        var opPulse = 0.55 + 0.45 * Math.sin(nowT * 14);
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 240, 108, ' + opPulse.toFixed(2) + ')';
        ctx.font = '900 ' + Math.max(10, Math.round(ykTop.s * 1.0)) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(questActive ? '▼ クエスト開放中！狙え!! ▼' : '▼ 月の扉OPEN! 入れろ! ▼', ykTop.x, ykTop.y - ykTop.s * 1.25);
      }

      if (ws.phase !== 'idle' && ws.ballPos) {
        var ybp = projFn(ws.ballPos.x, 0.85, ws.ballPos.z);
        if (ybp) {
          var br2 = Math.max(6.5, ybp.s * 0.68);
          var bg2 = ctx.createRadialGradient(ybp.x - br2 * 0.3, ybp.y - br2 * 0.3, 1, ybp.x, ybp.y, br2);
          bg2.addColorStop(0, '#ffffff'); bg2.addColorStop(0.45, ws.phase === 'star_rail' ? '#ffe668' : '#d6f2ff'); bg2.addColorStop(1, '#4c6d99');
          ctx.beginPath(); ctx.arc(ybp.x, ybp.y, br2, 0, Math.PI * 2); ctx.fillStyle = bg2; ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 10) 上部電光マーキー＋チャンスタイム残り時間ゲージ
    var mq = projFn(PLAY_CX, 0.5, -29.2);
    if (mq) {
      var mh = Math.max(22, mq.s * 2.35);
      var statusText = questActive
        ? ('✦ ムーンクエスト STEP ' + tb.quest.step + '/' + tb.quest.maxSteps + '  ✦' + tb.quest.shardsEarned + ' ✦')
        : (tb.treasureShelf && tb.treasureShelf.active) ? '✦ 宝箱の3段棚 チャレンジ中!! ✦'
        : (ws.phase === 'star_rail') ? '✦ 流れ星レール突入!! ✦'
        : (ws.altarNear) ? '✦ チャンスタイム!! 祭壇へ入れっ!! ✦'
        : (tb.doors && tb.doors.angle > 0.25) ? '✦ 月の扉OPEN!! 中央の工房へ撃て!! ✦'
        : ('月の秘宝 ✦' + (tb.relicPool || 1500).toLocaleString() + ' · 鍵穴・ランプ・星車輪を狙え');
      ctx.save();
      ctx.font = '900 ' + Math.max(9, Math.round(mh * 0.44)) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      var tw2 = ctx.measureText(statusText).width;
      var mw = Math.min(w * 0.88, Math.max(180, tw2 + 26));
      ctx.fillStyle = theme.marqueeBg;
      ctx.strokeStyle = (questActive || chanceActive) ? '#ffe658' : theme.deckEdge; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.roundRect(mq.x - mw * 0.5, mq.y - mh * 0.5, mw, mh, mh * 0.45); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = (questActive || ws.altarNear || chanceActive) ? '#ffe866' : '#e6f8ff';
      ctx.fillText(statusText, mq.x, mq.y + 0.5);

      if (chanceActive && ct.maxTimer > 0) {
        var frac = Math.max(0, Math.min(1, ct.timer / ct.maxTimer));
        var gw = mw * 0.86, gy = mq.y + mh * 0.5 + 5;
        ctx.fillStyle = 'rgba(10, 18, 42, 0.85)'; ctx.beginPath(); ctx.roundRect(mq.x - gw * 0.5, gy, gw, 5, 3); ctx.fill();
        ctx.fillStyle = '#ffe55c'; ctx.beginPath(); ctx.roundRect(mq.x - gw * 0.5, gy, gw * frac, 5, 3); ctx.fill();
      }
      ctx.restore();
    }

    // 11) チャンスタイム・スポットライト
    if (ct.spotlight > 0.05 && !(tb.treasureShelf && tb.treasureShelf.active)) {
      var spPt = projFn(ct.focusX || PLAY_CX, 0.5, ct.focusZ || -6.8);
      if (spPt) {
        ctx.save();
        var spotR = Math.max(76, Math.min(w, h) * 0.22);
        var sg = ctx.createRadialGradient(spPt.x, spPt.y, spotR * 0.25, spPt.x, spPt.y, spotR * 2.4);
        sg.addColorStop(0, 'rgba(255, 236, 120, 0.06)');
        sg.addColorStop(0.35, 'rgba(8, 14, 34, ' + (0.28 * ct.spotlight).toFixed(2) + ')');
        sg.addColorStop(1, 'rgba(4, 8, 22, ' + (0.64 * ct.spotlight).toFixed(2) + ')');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    // 12) 宝箱の3段棚オーバーレイ
    if (tb.treasureShelf && tb.treasureShelf.active) drawTreasureShelfOverlay(ctx, tb.treasureShelf, nowT, w, h);

    // 13) 下部真鍮クロック・チャンスタイム帯
    if (ct.bannerTimer > 0 && ct.bannerText) drawChanceClockBar(ctx, ct, nowT, w, h, theme);

    ctx.restore();
  }

  return { THEMES: THEMES, getTheme: getTheme, createShardShower: createShardShower, renderBoard: renderBoard };
}));
