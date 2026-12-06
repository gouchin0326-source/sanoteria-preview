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

  // ★v11.0 ルーレット演出を除外し、盤面直結アクション（城門HP・3Dボス・月光キャノン照準・HURRY UP!）を描画
  function drawTreasureShelfOverlay() { /* v11.0: ルーレット除外・ノンストップ化 */ }

  function drawActionGimmicks(ctx, tb, projFn, nowT, w) {
    if (!tb || !projFn) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    // ① 3段階破壊「クロックワーク城門」装甲ピップ
    if (tb.gate && !tb.gate.broken) {
      var gp = projFn(tb.gate.x, 1.35, tb.gate.z);
      if (gp) {
        var r = Math.max(4, gp.s * 0.42);
        for (var gi = 0; gi < tb.gate.maxHp; gi++) {
          var gx = gp.x + (gi - 1) * (r * 2.9);
          var alive = gi < tb.gate.hp;
          ctx.beginPath();
          ctx.moveTo(gx, gp.y - r); ctx.lineTo(gx + r, gp.y); ctx.lineTo(gx, gp.y + r); ctx.lineTo(gx - r, gp.y); ctx.closePath();
          ctx.fillStyle = alive ? (tb.gate.flash > 0.1 ? '#ffffff' : '#ffe066') : 'rgba(255,255,255,0.14)';
          ctx.fill();
          ctx.strokeStyle = alive ? '#fff8c8' : 'rgba(255,220,120,0.28)';
          ctx.lineWidth = 1.2; ctx.stroke();
        }
      }
    }

    // ② 3Dカラクリ守護者ボス（回転シールド＋発光コア＋HPバー）
    if (tb.boss && tb.boss.active) {
      var bp = projFn(tb.boss.x, 1.4, tb.boss.z);
      if (bp) {
        var br = Math.max(20, bp.s * 2.1);
        var pulse = 0.72 + 0.28 * Math.sin(nowT * 10.0);
        var cg = ctx.createRadialGradient(bp.x, bp.y, br * 0.15, bp.x, bp.y, br * 1.15);
        cg.addColorStop(0, tb.boss.flash > 0.1 ? '#ffffff' : '#ff5068');
        cg.addColorStop(0.55, 'rgba(220, 42, 72, 0.55)');
        cg.addColorStop(1, 'rgba(220, 42, 72, 0.0)');
        ctx.beginPath(); ctx.arc(bp.x, bp.y, br * 1.15, 0, Math.PI * 2); ctx.fillStyle = cg; ctx.fill();

        ctx.strokeStyle = tb.boss.flash > 0.1 ? '#ffffff' : 'rgba(255, 218, 102, ' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 3.2;
        for (var si = 0; si < 3; si++) {
          var a0 = tb.boss.shieldAng + si * ((Math.PI * 2) / 3);
          ctx.beginPath(); ctx.arc(bp.x, bp.y, br * 0.92, a0, a0 + 1.25); ctx.stroke();
        }

        var bw = Math.max(66, br * 2.6), bh = 7;
        var bx = bp.x - bw * 0.5, by = bp.y - br - 16;
        ctx.fillStyle = 'rgba(10, 6, 18, 0.88)';
        ctx.strokeStyle = '#ffe074'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 4); ctx.fill(); ctx.stroke();
        var hpRatio = Math.max(0, tb.boss.hp / Math.max(1, tb.boss.maxHp));
        ctx.fillStyle = hpRatio > 0.4 ? '#ff4668' : '#ffd84a';
        ctx.beginPath(); ctx.roundRect(bx + 1, by + 1, Math.max(2, (bw - 2) * hpRatio), bh - 2, 3); ctx.fill();
        ctx.fillStyle = '#fff4c8';
        ctx.font = '900 10px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText('👑 GUARDIAN LV.' + tb.boss.level + ' (' + tb.boss.hp + '/' + tb.boss.maxHp + ')', bp.x, by - 9);
      }
    }

    // ③ 3D月光キャノン（目押し回転レーザー照準）
    if (tb.cannon && tb.cannon.active) {
      var cp0 = projFn(tb.cannon.x, 1.1, tb.cannon.z);
      var cp1 = projFn(tb.cannon.x + Math.cos(tb.cannon.angle) * 16.0, 1.1, tb.cannon.z + Math.sin(tb.cannon.angle) * 16.0);
      if (cp0 && cp1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 232, 102, 0.88)';
        ctx.lineWidth = 3.0;
        ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.moveTo(cp0.x, cp0.y); ctx.lineTo(cp1.x, cp1.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(cp0.x, cp0.y, Math.max(14, cp0.s * 1.4), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 212, 82, 0.25)'; ctx.fill();
        ctx.strokeStyle = '#fff29c'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.fillStyle = '#fff7b0';
        ctx.font = '900 12px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText('🎯 TAP で発射!!', cp0.x, cp0.y + Math.max(24, cp0.s * 2.2));
        ctx.restore();
      }
    }

    // ④ HURRY UP! 緊急カウントダウン・ビーコン
    if (tb.hurryUp && tb.hurryUp.active) {
      var hp = projFn(tb.hurryUp.x, 1.2, tb.hurryUp.z);
      if (hp) {
        var hr = Math.max(18, hp.s * 2.2) * (0.9 + 0.18 * Math.sin(nowT * 18.0));
        ctx.beginPath(); ctx.arc(hp.x, hp.y, hr, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 86, 64, 0.92)'; ctx.lineWidth = 3.2; ctx.stroke();
        ctx.fillStyle = 'rgba(255, 196, 62, 0.18)'; ctx.fill();
        ctx.fillStyle = '#fff4a0';
        ctx.font = '900 11px -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.fillText('🔥 HURRY UP! ' + tb.hurryUp.value + '✦', Math.max(68, Math.min(w - 68, hp.x)), hp.y - hr - 10);
      }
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

    // ★v11.0 城門装甲・3D守護者ボス・月光キャノン照準・HURRY UP!ビーコン描画
    drawActionGimmicks(ctx, tb, projFn, nowT, w);

    // ★v10.0 初回プレイだけの超シンプル操作ガイド（最初のフリップまで下端に控えめ表示）
    if (!rs.hasFlipped && !rs.ballInLane) {
      var hAlpha = (0.42 + 0.25 * Math.sin(nowT * 4.5)).toFixed(2);
      ctx.font = '900 11px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255, 238, 170, ' + hAlpha + ')';
      ctx.textAlign = 'left'; ctx.fillText('◀ 左タップ：左フリッパー', 14, h - 22);
      ctx.textAlign = 'right'; ctx.fillText('右フリッパー：右タップ ▶', w - 14, h - 22);
      ctx.textAlign = 'center';
    }

    // 3) ★v11.0 上部電光マーキー（キャノン・HURRY UP!・3Dボス・ウィザード・城門）
    var mq = projFn(PLAY_CX, 0.8, -29.8);
    if (mq) {
      var mh = Math.max(21, mq.s * 2.1);
      var mc = tb.moonClock || {};
      var remJ = 0;
      if (tb.jewels) for (var jci = 0; jci < tb.jewels.length; jci++) if (!tb.jewels[jci].lit) remJ++;
      var statusText = (tb.cannon && tb.cannon.active)
        ? '🎯 月光キャノン装填!! 狙ってタップ発射!! 🎯'
        : (tb.hurryUp && tb.hurryUp.active)
        ? ('🔥 HURRY UP! ' + tb.hurryUp.value + '✦  上部中央を撃ち抜け!! 🔥')
        : (tb.boss && tb.boss.active)
        ? ('👑 守護者ボス LV.' + tb.boss.level + '  HP ' + tb.boss.hp + '/' + tb.boss.maxHp + ' 撃破せよ!! 👑')
        : rs.wizardActive
        ? ('👑 GRAND ECLIPSE  ' + (rs.wizardTimer || 0).toFixed(1) + 's  ×3無敵!! 👑')
        : (mc.midnightTimer > 0)
        ? ('🌑 皆既月食・真夜中の大解放!! 残り ' + Math.ceil(mc.midnightTimer) + 's')
        : questActive
        ? ('✦ ムーンクエスト STEP ' + tb.quest.step + '/' + tb.quest.maxSteps + '  ✦' + tb.quest.shardsEarned + ' ✦')
        : (ws.phase === 'star_rail') ? '✦ 流れ星レール突入!! ✦'
        : (ws.altarNear) ? '✦ チャンスタイム!! 祭壇へ入れっ!! ✦'
        : (tb.rollovers && tb.rollovers.skillWindow > 0) ? '✦ SKILL SHOT! 光る上レーンを通せ!! ✦'
        : (tb.gate && !tb.gate.broken && tb.gate.hp < tb.gate.maxHp) ? ('⚔ 城門あと' + tb.gate.hp + '発で破壊!! 中央を撃て!')
        : (tb.doors && tb.doors.angle > 0.25) ? '✦ 月の扉OPEN!! 中央の工房へ撃て!! ✦'
        : (remJ > 0 && remJ <= 2) ? ('💎 あと' + remJ + '宝石でコンプ!! 左右を狙え!')
        : rs.lastBallMagic ? '✦ LAST BALL 守護バリア発動中!! ✦'
        : ((rs.combo || 0) >= 5 ? ('⚡ ' + rs.combo + ' COMBO!! 倍率 ×' + (rs.multiplier || 1) + ' ⚡')
        : ('月時計 ' + Math.floor(mc.hour || 0) + '/12時 · 城門 ◆×' + (tb.gate ? tb.gate.hp : 3)));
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
