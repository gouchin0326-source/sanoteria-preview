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
    },
    {
      id: 'eclipse_gold', name: '純金月蝕', label: '純金・月蝕ロイヤル',
      deckEdge: '#ffe570', accent: '#ff4848', gold: '#fff080',
      bulbA: '#ffe570', bulbB: '#ff5268', marqueeBg: 'rgba(32, 10, 14, 0.94)'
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

  // ★v7.2 豪華・月時計の秘宝円盤（12分割アンティーク真鍮ホイール＆バネ式指針＆縁揺れドキドキ演出）
  function drawTreasureShelfOverlay(ctx, ts, nowT, w, h) {
    var cx = w * 0.5;
    var wheelR = Math.min(w * 0.34, h * 0.19, 126);
    var cy = ts.phase === 'reveal' ? Math.max(wheelR + 58, h * 0.36) : h * 0.45;

    ctx.save();
    // 深いベルベット暗転＋中央スポットライト
    var bgDim = ctx.createRadialGradient(cx, cy, wheelR * 0.3, cx, cy, Math.max(w, h) * 0.72);
    bgDim.addColorStop(0, ts.grade === 'gold' || ts.rimWobble ? 'rgba(64, 44, 12, 0.76)' : 'rgba(18, 22, 46, 0.78)');
    bgDim.addColorStop(1, 'rgba(5, 4, 10, 0.90)');
    ctx.fillStyle = bgDim;
    ctx.fillRect(0, 0, w, h);

    // タイトル帯（高級真鍮リボン）
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var titleTxt = ts.phase === 'rolling'
      ? (ts.rimWobble ? '✦ ギリギリ!! 金か銀か…!? ✦' : '✦ 月時計の秘宝円盤 ✦')
      : ts.phase === 'hold' ? '✦ 針が止まった……!! ✦'
      : ts.phase === 'upgrade' ? '👑 奇跡の昇格!! GOLD 確定!! 👑'
      : (ts.grade === 'gold' ? '👑 GOLD 秘宝 獲得!! 👑' : (ts.grade === 'silver' ? '✦ SILVER 秘宝 獲得!! ✦' : '◆ BRONZE 秘宝 獲得!! ◆'));
    ctx.fillStyle = (ts.phase === 'upgrade' || ts.grade === 'gold' || ts.rimWobble) ? '#ffe878' : '#f4e4bc';
    ctx.font = '900 ' + Math.max(14, Math.min(18, Math.round(w * 0.044))) + 'px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 10;
    ctx.fillText(titleTxt, cx, cy - wheelR - 32);
    ctx.shadowBlur = 0;

    // 12セグメント定義（0=B,1=S,2=G を4周配置し、現在グレードが必ず12時指針の下に来るよう精密同期）
    var segGrades = ['bronze', 'silver', 'gold', 'bronze', 'silver', 'gold', 'bronze', 'silver', 'gold', 'bronze', 'silver', 'gold'];
    var segStep = (Math.PI * 2) / 12;
    var targetIdx = ts.grade === 'gold' ? 2 : (ts.grade === 'silver' ? 1 : 0);
    var wheelAng;
    if (ts.phase === 'rolling') {
      var normX = (Math.max(-5.1, Math.min(5.1, ts.bx || 0)) + 5.1) / 10.2;
      // 回転＋縁揺れ（rimWobble時は銀と金の境界ピン上で小刻みに震えて極限のドキドキ感！）
      var wobble = ts.rimWobble ? Math.sin(nowT * 26) * 0.095 : 0;
      wheelAng = -Math.PI * 0.5 - (normX * 2.4 + 3.0) * segStep * 3.0 + wobble;
    } else {
      wheelAng = -Math.PI * 0.5 - (targetIdx + 0.5) * segStep;
    }

    // 開封・昇格時の後光サンバースト
    if (ts.phase === 'reveal' || ts.phase === 'upgrade' || ts.rimWobble) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(nowT * 0.5);
      for (var ray = 0; ray < 12; ray++) {
        ctx.rotate(Math.PI / 6);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-14, -wheelR * 1.55); ctx.lineTo(14, -wheelR * 1.55); ctx.closePath();
        ctx.fillStyle = ts.grade === 'gold' ? 'rgba(255, 220, 96, 0.13)' : 'rgba(130, 220, 255, 0.09)';
        ctx.fill();
      }
      ctx.restore();
    }

    // 外周・重厚真鍮ベゼル（二重彫金リング）
    var bezelG = ctx.createRadialGradient(cx - wheelR * 0.3, cy - wheelR * 0.3, wheelR * 0.7, cx, cy, wheelR + 16);
    bezelG.addColorStop(0, '#fff0a8'); bezelG.addColorStop(0.5, '#c99430'); bezelG.addColorStop(1, '#4a2e08');
    ctx.beginPath(); ctx.arc(cx, cy, wheelR + 14, 0, Math.PI * 2); ctx.fillStyle = bezelG; ctx.fill();
    ctx.strokeStyle = '#ffe896'; ctx.lineWidth = 1.6; ctx.stroke();

    // 回転ホイール本体（12分割ウェッジ）
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(wheelAng);
    for (var s = 0; s < 12; s++) {
      var a0 = s * segStep, a1 = (s + 1) * segStep;
      var gd = segGrades[s];
      var wg = ctx.createRadialGradient(0, 0, wheelR * 0.18, 0, 0, wheelR);
      if (gd === 'gold') { wg.addColorStop(0, '#fff098'); wg.addColorStop(0.6, '#d9981c'); wg.addColorStop(1, '#7a4a06'); }
      else if (gd === 'silver') { wg.addColorStop(0, '#c8f0ff'); wg.addColorStop(0.6, '#3a6696'); wg.addColorStop(1, '#162844'); }
      else { wg.addColorStop(0, '#d6965c'); wg.addColorStop(0.6, '#6e3b1c'); wg.addColorStop(1, '#2b1408'); }
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, wheelR, a0, a1); ctx.closePath();
      ctx.fillStyle = wg; ctx.fill();
      ctx.strokeStyle = '#f2cc6e'; ctx.lineWidth = 1.5; ctx.stroke();

      // セグメント内アイコン＆刻印
      var midA = (a0 + a1) * 0.5;
      ctx.save(); ctx.rotate(midA);
      ctx.fillStyle = gd === 'gold' ? '#fffbe0' : (gd === 'silver' ? '#e6f8ff' : '#f5cfa4');
      ctx.font = '900 ' + Math.round(wheelR * 0.14) + 'px system-ui, sans-serif';
      ctx.fillText(gd === 'gold' ? '👑' : (gd === 'silver' ? '✦' : '◆'), wheelR * 0.68, 0);
      ctx.restore();

      // 外周の真鍮ペグ（指針を弾くピン）
      ctx.beginPath(); ctx.arc(Math.cos(a0) * (wheelR - 3), Math.sin(a0) * (wheelR - 3), 3.0, 0, Math.PI * 2);
      ctx.fillStyle = '#fff3be'; ctx.fill();
    }
    ctx.restore();

    // 外周24連チェイス電球（ベゼル上）
    var chaseIdx = Math.floor(nowT * (ts.phase === 'rolling' ? 18 : 8)) % 24;
    for (var bi = 0; bi < 24; bi++) {
      var ba = (bi / 24) * Math.PI * 2 - Math.PI * 0.5;
      var litB = (bi % 2 === chaseIdx % 2) || (ts.phase === 'reveal');
      ctx.beginPath(); ctx.arc(cx + Math.cos(ba) * (wheelR + 7), cy + Math.sin(ba) * (wheelR + 7), litB ? 3.2 : 2.0, 0, Math.PI * 2);
      ctx.fillStyle = litB ? '#fff4a8' : 'rgba(255,220,120,0.28)'; ctx.fill();
    }

    // 中央クロックワーク・メダリオン軸
    var hubG = ctx.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, wheelR * 0.25);
    hubG.addColorStop(0, '#fff5c0'); hubG.addColorStop(0.55, '#c89028'); hubG.addColorStop(1, '#3e2406');
    ctx.beginPath(); ctx.arc(cx, cy, wheelR * 0.24, 0, Math.PI * 2); ctx.fillStyle = hubG; ctx.fill();
    ctx.strokeStyle = '#ffe896'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.fillStyle = '#241204'; ctx.font = '900 ' + Math.round(wheelR * 0.13) + 'px system-ui, sans-serif';
    ctx.fillText('✦', cx, cy + 1);

    // 12時位置のバネ式・立体真鍮指針（ペグを通過するたびにパチッと傾く！）
    var flap = ts.phase === 'rolling' ? Math.sin(wheelAng * 12) * 0.28 : 0;
    ctx.save(); ctx.translate(cx, cy - wheelR - 12); ctx.rotate(flap);
    ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(10, -4); ctx.lineTo(0, 24); ctx.closePath();
    ctx.fillStyle = ts.rimWobble ? '#fff275' : '#ff4668'; ctx.fill();
    ctx.strokeStyle = '#fff6cc'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.restore();

    // 下部ステータス／獲得お宝ベルベットカード
    if (ts.phase === 'reveal' && ts.items && ts.items.length) {
      var cardW = Math.min(w - 24, 380), itemW = cardW / ts.items.length;
      var baseX = cx - cardW * 0.5, baseY = cy + wheelR + 24;
      for (var ii = 0; ii < ts.items.length; ii++) {
        var it = ts.items[ii], ix = baseX + ii * itemW;
        ctx.fillStyle = 'rgba(14, 12, 26, 0.94)';
        ctx.strokeStyle = it.rarity === 'relic' ? '#ff82c8' : (it.rarity === 'sr' ? '#ffe066' : (it.rarity === 'rare' ? '#7affc8' : '#9fe2ff'));
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(ix + 4, baseY, itemW - 8, 66, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = '800 20px system-ui, sans-serif';
        ctx.fillText(it.icon || '✦', ix + itemW * 0.5, baseY + 20);
        ctx.font = '900 10.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(it.name, ix + itemW * 0.5, baseY + 41);
        ctx.fillStyle = '#ffe588'; ctx.font = '800 9px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText(it.label + ' GET!', ix + itemW * 0.5, baseY + 56);
      }
    } else {
      var subMsg = ts.phase === 'upgrade' ? '★ 黄金の光が溢れ出す…!! ★'
        : (ts.phase === 'hold' ? '……運命の瞬間……' : (ts.rimWobble ? '止まれっ!! 金の枠へ!!' : '👑 GOLD に止まれば SR以上3個確定！'));
      ctx.fillStyle = ts.rimWobble ? '#fff080' : '#ebd498';
      ctx.font = '900 12.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText(subMsg, cx, cy + wheelR + 34);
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
        ctx.fillText(rs.plungerCharge > 0.05 ? '引き具合 ' + Math.round(rs.plungerCharge * 100) + '%' : '▲ 長押し/TAPで発射', Math.min(w - 76, plP.x), plP.y - 24);
        if (rs.plungerCharge > 0.02) {
          var gx = Math.min(w - 18, plP.x + 14), gy = plP.y - 8, gh = 54;
          ctx.fillStyle = 'rgba(10, 18, 42, 0.85)'; ctx.fillRect(gx - 3, gy, 6, gh);
          ctx.fillStyle = rs.plungerCharge > 0.75 ? '#ff7048' : '#ffe566';
          var fh = gh * Math.min(1, rs.plungerCharge);
          ctx.fillRect(gx - 3, gy + gh - fh, 6, fh);
        }
      }
    }

    // ★v10.0 初回プレイだけの超シンプル操作ガイド（最初のフリップまで下端に控えめ表示）
    if (!rs.hasFlipped && !rs.ballInLane) {
      var hAlpha = (0.42 + 0.25 * Math.sin(nowT * 4.5)).toFixed(2);
      ctx.font = '900 11px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255, 238, 170, ' + hAlpha + ')';
      ctx.textAlign = 'left'; ctx.fillText('◀ 左タップ：左フリッパー', 14, h - 22);
      ctx.textAlign = 'right'; ctx.fillText('右フリッパー：右タップ ▶', w - 14, h - 22);
      ctx.textAlign = 'center';
    }

    // 3) ★v10.0 上部電光マーキー（ウィザード残り秒数・動的ターゲット誘導・ラストボール表示）
    var mq = projFn(PLAY_CX, 0.8, -29.8);
    if (mq) {
      var mh = Math.max(21, mq.s * 2.1);
      var mc = tb.moonClock || {};
      var remJ = 0;
      if (tb.jewels) for (var jci = 0; jci < tb.jewels.length; jci++) if (!tb.jewels[jci].lit) remJ++;
      var statusText = rs.wizardActive
        ? ('👑 GRAND ECLIPSE  ' + (rs.wizardTimer || 0).toFixed(1) + 's  ×3無敵!! 👑')
        : (mc.midnightTimer > 0)
        ? ('🌑 皆既月食・真夜中の大解放!! 残り ' + Math.ceil(mc.midnightTimer) + 's')
        : questActive
        ? ('✦ ムーンクエスト STEP ' + tb.quest.step + '/' + tb.quest.maxSteps + '  ✦' + tb.quest.shardsEarned + ' ✦')
        : (tb.treasureShelf && tb.treasureShelf.active) ? '✦ 月時計の秘宝円盤 回転中!! ✦'
        : (ws.phase === 'star_rail') ? '✦ 流れ星レール突入!! ✦'
        : (ws.altarNear) ? '✦ チャンスタイム!! 祭壇へ入れっ!! ✦'
        : (tb.rollovers && tb.rollovers.skillWindow > 0) ? '✦ SKILL SHOT! 光る上レーンを通せ!! ✦'
        : (tb.doors && tb.doors.angle > 0.25) ? '✦ 月の扉OPEN!! 中央の工房へ撃て!! ✦'
        : (remJ > 0 && remJ <= 2) ? ('💎 あと' + remJ + '宝石でコンプ!! 左右を狙え!')
        : rs.lastBallMagic ? '✦ LAST BALL 守護バリア発動中!! ✦'
        : ((rs.combo || 0) >= 5 ? ('⚡ ' + rs.combo + ' COMBO!! 倍率 ×' + (rs.multiplier || 1) + ' ⚡')
        : ('月時計 ' + Math.floor(mc.hour || 0) + '/12時 · 秘宝✦' + (tb.relicPool || 1500).toLocaleString()));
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

    // ★v8.0 ムーン・フォーカス（止め打ち時の金色スナイパー照準ガイド）
    if (rs.aimGuide && rs.aimGuide.active) {
      var ag = rs.aimGuide;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 132, 0.72)';
      ctx.lineWidth = 2.0;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      for (var step = 0; step <= 14; step++) {
        var dist = step * 1.45;
        var sp = projFn(ag.x + ag.dx * dist, 0.45, ag.z + ag.dz * dist);
        if (!sp) break;
        if (step === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 4) 宝箱の秘宝円盤オーバーレイ＆下部チャンスタイム帯
    if (tb.treasureShelf && tb.treasureShelf.active) drawTreasureShelfOverlay(ctx, tb.treasureShelf, nowT, w, h);
    if (ct.bannerTimer > 0 && ct.bannerText) drawChanceClockBar(ctx, ct, nowT, w, h, theme);

    ctx.restore();
  }

  return { THEMES: THEMES, getTheme: getTheme, createShardShower: createShardShower, renderBoard: renderBoard };
}));
