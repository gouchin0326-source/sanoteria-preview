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
      deckEdge: '#e6b85c', accent: '#5ef2ff', gold: '#ffd966',
      bulbA: '#ffe57f', bulbB: '#66f3ff', marqueeBg: 'rgba(10, 20, 48, 0.92)'
    },
    {
      id: 'festival', name: '星祭り', label: '星祭りの金時計',
      deckEdge: '#ffd54f', accent: '#ff70c0', gold: '#ffe044',
      bulbA: '#ffdf4d', bulbB: '#ff70c0', marqueeBg: 'rgba(22, 12, 48, 0.93)'
    },
    {
      id: 'fantasy', name: '魔法陣', label: 'からくり魔法陣',
      deckEdge: '#d99a56', accent: '#64ffcb', gold: '#ffcb6b',
      bulbA: '#64ffcb', bulbB: '#d28aff', marqueeBg: 'rgba(26, 16, 14, 0.93)'
    }
  ];

  function getTheme(idx) {
    return THEMES[((idx || 0) % THEMES.length + THEMES.length) % THEMES.length];
  }

  function drawChasingBulbs(ctx, projFn, nowT, theme, questActive, chanceActive) {
    var coords = [];
    for (var z = 17.5; z >= -20.5; z -= 4.2) coords.push([-13.2, 1.72, z]);
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI - (i / 10) * Math.PI;
      coords.push([0.4 + Math.cos(a) * 13.6, 1.72, -20.5 - Math.sin(a) * 11.4]);
    }
    for (var zr = -20.5; zr <= 17.5; zr += 4.2) coords.push([14.0, 1.72, zr]);

    var n = coords.length;
    var meteorHead = (nowT * 24) % n;
    var phase = Math.floor(nowT * (questActive ? 14 : 6));
    for (var b = 0; b < n; b++) {
      var p = projFn(coords[b][0], coords[b][1], coords[b][2]);
      if (!p) continue;
      var dist = (meteorHead - b + n) % n;
      var lit = chanceActive ? (dist < 4.5) : (((b + phase) % 3) === 0);
      var r = Math.max(2.0, p.s * 0.24);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * (lit ? 2.1 : 1.0), 0, Math.PI * 2);
      ctx.fillStyle = lit ? ((b % 2 === 0) ? theme.bulbA : theme.bulbB) : 'rgba(180,210,255,0.16)';
      ctx.globalAlpha = lit ? (chanceActive ? Math.max(0.25, 1.0 - dist / 4.5) : 0.82) : 0.32;
      ctx.fill();
      if (lit) {
        ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function createShardShower() {
    var shards = [];
    function spawn(x, y, count, power) {
      var n = Math.min(18, Math.max(4, Math.round((count || 10) * 0.35)));
      var sp = power || 1.0;
      for (var i = 0; i < n; i++) {
        if (shards.length > 36) shards.shift();
        var side = (x < 180) ? -1 : 1;
        shards.push({
          sx: x + (Math.random() - 0.5) * 18, sy: y + (Math.random() - 0.5) * 14,
          cx: (side < 0 ? 22 : Math.max(220, x + 70)) + (Math.random() - 0.5) * 30,
          cy: Math.max(40, y - 60 - Math.random() * 50),
          spin: Math.random() * Math.PI * 2, spinV: 4 + Math.random() * 6,
          r: 2.6 + Math.random() * 1.6, life: 0, maxLife: (0.55 + Math.random() * 0.28) / Math.min(1.2, Math.max(0.8, sp)),
          col: (i % 3 === 0) ? '#9ff6ff' : '#ffe588'
        });
      }
    }
    function stepAndDraw(ctx, dt, w, h) {
      if (!shards.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var tx = 44, ty = 26;
      for (var i = shards.length - 1; i >= 0; i--) {
        var s = shards[i];
        s.life += dt;
        if (s.life >= s.maxLife) { shards.splice(i, 1); continue; }
        var t = s.life / s.maxLife;
        var u = 1 - t;
        // 二次ベジェ曲線で盤面中央を避けつつ左上スコアへ吸い込まれる
        var px = u * u * s.sx + 2 * u * t * s.cx + t * t * tx;
        var py = u * u * s.sy + 2 * u * t * s.cy + t * t * ty;
        s.spin += s.spinV * dt;
        var alpha = (t < 0.15 ? t / 0.15 : (1 - t)) * 0.56;
        ctx.save();
        ctx.globalAlpha = alpha; ctx.translate(px, py); ctx.rotate(s.spin);
        ctx.beginPath();
        for (var k = 0; k < 8; k++) {
          var ka = (k * Math.PI) / 4, kr = (k % 2 === 0) ? s.r * 1.15 : s.r * 0.36;
          if (k === 0) ctx.moveTo(Math.cos(ka) * kr, Math.sin(ka) * kr); else ctx.lineTo(Math.cos(ka) * kr, Math.sin(ka) * kr);
        }
        ctx.closePath(); ctx.fillStyle = s.col; ctx.fill();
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
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.55, '#d6f4ff'); bg.addColorStop(1, '#4c6896');
    ctx.beginPath(); ctx.arc(ballX, ballY, br, 0, Math.PI * 2); ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();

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

  function drawChanceClockBar(ctx, ct, nowT, w, h, theme) {
    if (!ct || !ct.bannerText || ct.bannerTimer <= 0) return;
    var boxW = Math.min(w - 28, 360), boxH = 52;
    var boxX = (w - boxW) * 0.5, boxY = h - boxH - 16;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 16, 38, 0.94)';
    ctx.strokeStyle = theme.gold; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.roundRect(boxX, boxY, boxW, boxH, 14); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe588'; ctx.font = '900 10px system-ui, sans-serif';
    ctx.fillText('✦ CHANCE TIME ✦', w * 0.5, boxY + 17);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 13.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(ct.bannerText, w * 0.5, boxY + 36);
    ctx.restore();
  }

  // ★ 2D塗り絵ゼロ：盤面立体はすべて WebGL2 3D PBR で描画。ここは軽量刻印ラベル＆HUDオーバーレイ専用
  function renderBoard(ctx, rs, projFn, w, h) {
    var tb = rs && rs.table;
    if (!tb) return;
    var nowT = rs.time || 0;
    var theme = getTheme(tb.cabinetTheme || 0);
    var questActive = !!(tb.quest && tb.quest.active);
    var ct = tb.chanceTime || {};
    var chanceActive = !!(ct.active);
    var ws = tb.workshop || {};

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    // 1) 外周イルミネーション球（木枠の上）
    drawChasingBulbs(ctx, projFn, nowT, theme, questActive, chanceActive);

    // 2) 極小刻印テキスト（WebGL2 3Dパーツの邪魔をせず機能だけ伝える）
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    // 倍率メダリオン文字（×1〜×4）
    var medP = projFn(PLAY_CX, 0.12, 6.2);
    if (medP) {
      ctx.fillStyle = rs.multiplier >= 2 ? '#ffe875' : 'rgba(180, 232, 255, 0.85)';
      ctx.font = '900 ' + Math.max(11, Math.round(medP.s * 1.25)) + 'px system-ui, sans-serif';
      ctx.fillText('×' + (rs.multiplier || 1), medP.x, medP.y);
    }

    // ★1 / ★2 鍵穴刻印
    if (tb.keyholes) {
      for (var ci = 0; ci < tb.keyholes.length; ci++) {
        var kh = tb.keyholes[ci], cp = projFn(kh.x, 0.35, kh.z);
        if (!cp) continue;
        ctx.fillStyle = kh.flash > 0 ? '#ffffff' : (kh.opens >= 2 ? '#ffb8dc' : '#ffe885');
        ctx.font = '900 ' + Math.max(9, Math.round(cp.s * 0.82)) + 'px system-ui, sans-serif';
        ctx.fillText('★' + kh.opens, cp.x, cp.y);
      }
    }

    // ロック穴カウンタ（L0/2）
    if (tb.lockHole) {
      var lkP = projFn(tb.lockHole.x, 0.25, tb.lockHole.z);
      if (lkP) {
        ctx.fillStyle = tb.lockHole.lit ? '#f5d0ff' : 'rgba(180, 200, 240, 0.55)';
        ctx.font = '900 ' + Math.max(8, Math.round(lkP.s * 0.72)) + 'px system-ui, sans-serif';
        ctx.fillText('L' + (tb.lockHole.count || 0) + '/2', lkP.x, lkP.y);
      }
    }

    // 月の扉 OPEN 誘導
    if (tb.doors && tb.doors.angle > 0.25) {
      var ykTop = projFn(PLAY_CX, 1.2, -15.2);
      if (ykTop) {
        ctx.fillStyle = 'rgba(255, 240, 112, ' + (0.6 + 0.4 * Math.sin(nowT * 14)).toFixed(2) + ')';
        ctx.font = '900 ' + Math.max(10, Math.round(ykTop.s * 0.92)) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(questActive ? '▼ クエスト開放中！狙え!! ▼' : '▼ 月の扉OPEN! 入れろ! ▼', ykTop.x, ykTop.y);
      }
    }

    // 3連ロールオーバー刻印（月・星・時）
    if (tb.rollovers) {
      var rLab = ['月', '星', '時'];
      for (var rl = 0; rl < 3; rl++) {
        var rp = projFn(tb.rollovers.xs[rl], 0.25, tb.rollovers.z);
        if (!rp) continue;
        ctx.fillStyle = tb.rollovers.lanes[rl] ? '#fff490' : 'rgba(180, 215, 255, 0.55)';
        ctx.font = '900 ' + Math.max(9, Math.round(rp.s * 0.78)) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(rLab[rl], rp.x, rp.y);
      }
    }

    // プランジャー待機プロンプト＆引き心地パワー目盛り（⑧）
    if (rs.ballInLane) {
      var plP = projFn(10.62, 0.8, 16.2);
      if (plP) {
        ctx.fillStyle = 'rgba(255, 238, 130, ' + (0.55 + 0.45 * Math.sin(nowT * 7.0)).toFixed(2) + ')';
        ctx.font = '900 12px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(rs.plungerCharge > 0.05 ? '引き具合 ' + Math.round(rs.plungerCharge * 100) + '%' : '▲ 長押し/TAPで発射', Math.min(w - 56, plP.x), plP.y - 24);
        if (rs.plungerCharge > 0.02) {
          var gx = Math.min(w - 18, plP.x + 14), gy = plP.y - 8, gh = 54;
          ctx.fillStyle = 'rgba(10, 18, 42, 0.85)'; ctx.fillRect(gx - 3, gy, 6, gh);
          ctx.fillStyle = rs.plungerCharge > 0.75 ? '#ff7048' : '#ffe566';
          var fh = gh * Math.min(1, rs.plungerCharge);
          ctx.fillRect(gx - 3, gy + gh - fh, 6, fh);
        }
      }
    }

    // 3) 上部電光マーキー＋チャンスタイムゲージ
    var mq = projFn(PLAY_CX, 0.8, -29.8);
    if (mq) {
      var mh = Math.max(21, mq.s * 2.1);
      var mc = tb.moonClock || {};
      var statusText = (mc.midnightTimer > 0)
        ? ('👑 真夜中のからくり大解放!! 残り ' + Math.ceil(mc.midnightTimer) + 's 👑')
        : questActive
        ? ('✦ ムーンクエスト STEP ' + tb.quest.step + '/' + tb.quest.maxSteps + '  ✦' + tb.quest.shardsEarned + ' ✦')
        : (tb.treasureShelf && tb.treasureShelf.active) ? '✦ 宝箱の3段棚 チャレンジ中!! ✦'
        : (ws.phase === 'star_rail') ? '✦ 流れ星レール突入!! ✦'
        : (ws.altarNear) ? '✦ チャンスタイム!! 祭壇へ入れっ!! ✦'
        : (tb.rollovers && tb.rollovers.skillWindow > 0) ? '✦ SKILL SHOT! 光る上レーンを通せ!! ✦'
        : (tb.doors && tb.doors.angle > 0.25) ? '✦ 月の扉OPEN!! 中央の工房へ撃て!! ✦'
        : ('月時計 ' + Math.floor(mc.hour || 0) + '/12時 · 秘宝✦' + (tb.relicPool || 1500).toLocaleString());
      ctx.font = '900 ' + Math.max(9, Math.round(mh * 0.44)) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      var mw = Math.min(w * 0.88, Math.max(186, ctx.measureText(statusText).width + 30));
      var mg = ctx.createLinearGradient(mq.x - mw * 0.5, mq.y - mh * 0.5, mq.x + mw * 0.5, mq.y + mh * 0.5);
      mg.addColorStop(0, 'rgba(18, 24, 52, 0.96)'); mg.addColorStop(0.5, 'rgba(32, 24, 48, 0.96)'); mg.addColorStop(1, 'rgba(16, 22, 46, 0.96)');
      ctx.fillStyle = mg;
      ctx.strokeStyle = (questActive || chanceActive || mc.midnightTimer > 0) ? '#fff080' : '#f0c868'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.roundRect(mq.x - mw * 0.5, mq.y - mh * 0.5, mw, mh, mh * 0.45); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 232, 150, 0.45)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.roundRect(mq.x - mw * 0.5 + 3, mq.y - mh * 0.5 + 3, mw - 6, mh - 6, mh * 0.38); ctx.stroke();
      ctx.fillStyle = (questActive || ws.altarNear || chanceActive || mc.midnightTimer > 0) ? '#ffe866' : '#f6ecd2';
      ctx.fillText(statusText, mq.x, mq.y + 0.5);
      if (chanceActive && ct.maxTimer > 0) {
        var frac = Math.max(0, Math.min(1, ct.timer / ct.maxTimer));
        var gw = mw * 0.86, gy = mq.y + mh * 0.5 + 4;
        ctx.fillStyle = 'rgba(10, 18, 42, 0.85)'; ctx.beginPath(); ctx.roundRect(mq.x - gw * 0.5, gy, gw, 4, 2); ctx.fill();
        ctx.fillStyle = '#ffe55c'; ctx.beginPath(); ctx.roundRect(mq.x - gw * 0.5, gy, gw * frac, 4, 2); ctx.fill();
      }
    }

    // 3b) 下段エプロン真鍮刻印プレート（手前額縁の限定版プレミア感）
    var apP = projFn(PLAY_CX, 0.15, 18.95);
    if (apP) {
      ctx.fillStyle = 'rgba(248, 214, 128, 0.72)';
      ctx.font = '800 ' + Math.max(8, Math.round(apP.s * 0.62)) + 'px system-ui, serif';
      ctx.fillText('◆ TSUKIMORI · ROYAL EDITION ◆', apP.x, apP.y);
    }

    // 4) 宝箱の3段棚オーバーレイ＆下部チャンスタイム帯
    if (tb.treasureShelf && tb.treasureShelf.active) drawTreasureShelfOverlay(ctx, tb.treasureShelf, nowT, w, h);
    if (ct.bannerTimer > 0 && ct.bannerText) drawChanceClockBar(ctx, ct, nowT, w, h, theme);

    ctx.restore();
  }

  return { THEMES: THEMES, getTheme: getTheme, createShardShower: createShardShower, renderBoard: renderBoard };
}));
