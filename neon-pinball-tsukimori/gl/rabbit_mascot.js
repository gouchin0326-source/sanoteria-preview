(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonRabbitMascot = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり（仮）— 100%純粋コード作画「銀玉を抱えた三日月モモンガ・コロ」
  // ・画像ファイル0バイト！GDrive原案(tsukimori_koro_v1.png)の意匠をベジェ曲線＋セル塗り＋白フチステッカー輪郭で完全再現
  // ・巨大な三日月尻尾の揺れ／フリッパー模様の飛膜羽ばたき／整備士ゴーグル＋斜め光沢／赤スカーフなびき／
  //   工具ポーチ(スパナ＆回転歯車)／銀玉抱え／6種のコミカル表情＋王冠・星空マント進化までリアルタイム駆動！

  var INK = 'rgba(20, 26, 52, 0.74)';
  var FUR_DARK = '#2a3c58';
  var FUR_CREAM = '#f7ebd4';
  var FUR_SHADE = '#d5c2a4';
  var WING_TEAL = '#105460';
  var GOLD = '#f5be36';
  var GOLD_DARK = '#a86b14';
  var SCARF_RED = '#e8422a';
  var SCARF_DARK = '#9e1f14';
  var LEATHER = '#824724';
  var glideTrail = [];
  var koroTurnX = 0, koroTurnZ = 1, koroTurnPop = 0, koroSpin = 0;
  var boardKoroImgs = {};
  if (typeof Image !== 'undefined') {
    ['a', 'b'].forEach(function (k) {
      var im = new Image();
      im.decoding = 'async';
      im.src = 'assets/koro_' + k + '.webp';
      boardKoroImgs[k] = im;
    });
    var im3d = new Image();
    im3d.decoding = 'async';
    im3d.src = 'assets/koro_3d_atlas.webp';
    boardKoroImgs['3d'] = im3d;
  }

  function worldRgb(col, alpha) {
    if (!col) return 'rgba(110, 235, 255, ' + alpha + ')';
    return 'rgba(' + Math.round(col[0] * 255) + ',' + Math.round(col[1] * 255) + ',' + Math.round(col[2] * 255) + ',' + alpha + ')';
  }

  function drawStar(ctx, x, y, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = (i * Math.PI) / 5 - Math.PI * 0.5;
      var rad = (i % 2 === 0) ? r : r * 0.42;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawGear(ctx, cx, cy, r, rot) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = GOLD;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    var teeth = 8;
    for (var i = 0; i < teeth * 2; i++) {
      var a = (i * Math.PI) / teeth;
      var rad = (i % 2 === 0) ? r : r * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = LEATHER;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawMochi(ctx, mochi, projFn, time) {
    if (!mochi || !mochi.active) return;
    var p = projFn(mochi.x, 0.9 + Math.sin(time * 6.0) * 0.25, mochi.z);
    if (!p) return;
    var s = Math.max(0.62, Math.min(1.45, p.s / 22.0));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    var glow = 0.72 + 0.28 * Math.sin(time * 7.5);
    var grad = ctx.createRadialGradient(0, 2, 2, 0, 2, 26);
    grad.addColorStop(0, 'rgba(255, 224, 108, 0.58)');
    grad.addColorStop(0.55, 'rgba(255, 185, 58, 0.20)');
    grad.addColorStop(1, 'rgba(255, 180, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 2, 26 * glow, 0, Math.PI * 2); ctx.fill();

    // 三方台
    ctx.fillStyle = '#c8924e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-13, 8, 26, 6, 2); else ctx.rect(-13, 8, 26, 6);
    ctx.fill(); ctx.stroke();

    // 月見団子3粒＋艶ハイライト
    var pts = [[-6.8, 3.5], [6.8, 3.5], [0, -5.8]];
    for (var i = 0; i < pts.length; i++) {
      var dg = ctx.createRadialGradient(pts[i][0] - 2, pts[i][1] - 2, 1, pts[i][0], pts[i][1], 8);
      dg.addColorStop(0, '#ffffff');
      dg.addColorStop(0.7, '#fff2d8');
      dg.addColorStop(1, '#e8c49a');
      ctx.fillStyle = dg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], 7.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(pts[i][0] - 2.3, pts[i][1] - 2.4, 2.2, 1.2, -0.5, 0, Math.PI * 2); ctx.fill();
    }
    drawStar(ctx, 12, -12, 5.2, '#ffe052');
    ctx.restore();
  }

  // コロ本体の全パーツ描画（8方向疑似2.5D向き変え：正面・斜め前・真横・斜め後ろ・後ろ姿まで数式だけで表現！）
  function drawKoroParts(ctx, st) {
    var sticker = st.sticker;
    var time = st.time, mood = st.mood, vx = st.vx, hop = st.hop, runPhase = st.runPhase;
    var isTwin = st.isTwin, isFever = st.isFever, rank = st.rank, gait = st.gait || 'glide';
    var tx = typeof st.turnX === 'number' ? st.turnX : 0; // -1(左) .. 0(正面) .. +1(右)
    var tz = typeof st.turnZ === 'number' ? st.turnZ : 1; // -1(奥/後ろ姿) .. +1(手前/正面)
    var isBack = tz < -0.22;
    var fx = tx * 5.4; // 顔パーツの進行方向スライド
    var wingFold = gait === 'dash' ? 0.58 : (gait === 'walk' ? 0.72 : 1.0);
    var wingLift = (mood === 'kick' ? -0.22 : 0) + Math.sin(time * 9.5 + runPhase) * (gait === 'glide' ? 0.14 : 0.08) - hop * 0.28 + (gait === 'dash' ? 0.25 : 0);
    var tailDir = tx >= 0 ? -1 : 1; // 進行方向の逆側へ三日月尻尾がなびく！
    var tailSway = Math.sin(time * 5.4 + runPhase * 0.3) * 0.12 - tx * 0.18;
    var scarfDir = tx >= 0 ? -1 : 1;
    var scarfSway = Math.sin(time * 9.5) * 3.4 - vx * 0.45;
    var lookX = Math.max(-1.6, Math.min(1.6, tx * 1.4));

    function strokeFill(fillCol, lw) {
      if (fillCol) { ctx.fillStyle = fillCol; ctx.fill(); }
      ctx.strokeStyle = INK;
      ctx.lineWidth = (lw || 2.0) * 0.68;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    var drawTail = function () {
      ctx.save();
      ctx.translate(tailDir * 4, isBack ? 11 : 8);
      ctx.scale(tailDir, 1);
      ctx.rotate(tailSway);
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.bezierCurveTo(-10, -26, 10, -44, 28, -32);
      ctx.bezierCurveTo(14, -26, 15, -10, 32, -12);
      ctx.bezierCurveTo(36, 4, 22, 16, 4, 14);
      ctx.closePath();
      strokeFill(isTwin ? '#2b6c88' : FUR_DARK, 2.3);
      if (!sticker) {
        var tg = ctx.createLinearGradient(4, -34, 26, 2);
        tg.addColorStop(0, '#fff0b3');
        tg.addColorStop(0.6, '#ffd468');
        tg.addColorStop(1, '#f0ae34');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.moveTo(4, -18);
        ctx.bezierCurveTo(10, -32, 24, -34, 29, -28);
        ctx.bezierCurveTo(16, -24, 16, -9, 30, -10);
        ctx.bezierCurveTo(24, 0, 12, 4, 4, -2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    // 1) ランク2進化：星空マント
    if (rank >= 2) {
      var cw = Math.sin(time * 7.5) * 3.0;
      ctx.beginPath();
      ctx.moveTo(-14, 6);
      ctx.quadraticCurveTo(-26, 20 + cw, -15, 29);
      ctx.quadraticCurveTo(0, 25 - cw * 0.5, 15, 29);
      ctx.quadraticCurveTo(26, 20 - cw, 14, 6);
      ctx.closePath();
      strokeFill('#2c1d6e', 2.0);
      if (!sticker) {
        ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.stroke();
        drawStar(ctx, -12, 22, 2.3, '#ffe46c');
        drawStar(ctx,  12, 21, 2.0, '#78f4ff');
      }
    }

    // 2) 巨大な「三日月」モモンガ尻尾（正面向き時は背面、後ろ向き時は最前面でプリプリ揺れる！）
    if (!isBack) drawTail();

    // 3) 左右の「ピンボール・フリッパー模様」飛膜（進行方向のパースで立体感！）
    var drawWing = function (dir) {
      var pScale = Math.max(0.55, 1.0 + dir * tx * 0.24) * wingFold;
      ctx.save();
      ctx.scale(dir * pScale, 1);
      ctx.rotate(wingLift);
      // 腕＋飛膜の外形
      ctx.beginPath();
      ctx.moveTo(8, 2);
      ctx.lineTo(27, -4);
      ctx.quadraticCurveTo(34, -6, 33, 2);
      ctx.bezierCurveTo(31, 14, 19, 20, 7, 17);
      ctx.closePath();
      strokeFill(isTwin ? '#196f85' : WING_TEAL, 2.2);
      if (!sticker) {
        // 腕の上端（ダークファー）
        ctx.fillStyle = isTwin ? '#2d7b99' : FUR_DARK;
        ctx.beginPath();
        ctx.moveTo(8, 1); ctx.lineTo(29, -5); ctx.lineTo(28, 0); ctx.lineTo(8, 5); ctx.closePath();
        ctx.fill();
        // 飛膜に描かれた黄金のピンボール・フリッパー意匠！
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(14, 12);
        ctx.lineTo(27, 4.5);
        ctx.arc(26.5, 7.2, 3.0, -0.8, 1.8);
        ctx.lineTo(14.5, 14.2);
        ctx.arc(14.2, 13.1, 1.3, 1.6, 4.5);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = GOLD;
        ctx.beginPath(); ctx.arc(26.2, 7.2, 2.0, 0, Math.PI * 2); ctx.fill();
      }
      // 広げた小さな手（肉球つき！）
      ctx.beginPath();
      ctx.arc(31.5, -4.5, 4.2, 0, Math.PI * 2);
      strokeFill(FUR_CREAM, 1.8);
      if (!sticker) {
        ctx.fillStyle = '#e8967c';
        ctx.beginPath(); ctx.arc(31.5, -4.5, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    };
    drawWing(-1);
    drawWing( 1);

    // 4) なびく赤い冒険スカーフの尻尾（進行方向の後ろへ風になびく！）
    ctx.save();
    ctx.scale(scarfDir, 1);
    ctx.beginPath();
    ctx.moveTo(8, 4);
    ctx.quadraticCurveTo(20 + Math.abs(scarfSway) * 0.4, 2, 27 + Math.abs(scarfSway), -4);
    ctx.quadraticCurveTo(25 + Math.abs(scarfSway) * 0.8, 4, 29 + Math.abs(scarfSway) * 0.6, 8);
    ctx.quadraticCurveTo(18 + Math.abs(scarfSway) * 0.3, 9, 8, 9);
    ctx.closePath();
    strokeFill(isFever ? '#ff3a8c' : SCARF_RED, 2.0);
    ctx.restore();

    // 5) 足（ちょこちょこパタパタ走る＆滑空キック！）
    var footOff = Math.sin(runPhase) * 4.8;
    ctx.beginPath(); ctx.ellipse(-7.5 + tx * 2.0, 23 + footOff * 0.55, 5.2, 3.6, -0.25, 0, Math.PI * 2); strokeFill(FUR_DARK, 2.0);
    ctx.beginPath(); ctx.ellipse( 7.5 + tx * 2.0, 23 - footOff * 0.55, 5.2, 3.6,  0.25, 0, Math.PI * 2); strokeFill(FUR_DARK, 2.0);

    // 6) ふっくらモモンガ胴体（手前向き=クリームお腹／奥向き=ダークネイビー背中！）
    ctx.beginPath();
    ctx.moveTo(-11, 5);
    ctx.bezierCurveTo(-15, 13, -12, 23, 0, 23.5);
    ctx.bezierCurveTo(12, 23, 15, 13, 11, 5);
    ctx.closePath();
    strokeFill(isBack ? (isTwin ? '#2a6f8c' : FUR_DARK) : FUR_CREAM, 2.2);
    if (!sticker) {
      if (!isBack) {
        ctx.fillStyle = FUR_SHADE;
        ctx.beginPath();
        ctx.arc(0, 17, 10.5, 0.25 * Math.PI, 0.75 * Math.PI);
        ctx.fill();
      }
      // 斜め掛け革ベルト＋金色バックル
      ctx.strokeStyle = LEATHER; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(7 * (isBack ? -1 : 1), 6); ctx.lineTo(-8 * (isBack ? -1 : 1), 18); ctx.stroke();
      if (!isBack) {
        ctx.fillStyle = GOLD; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
        ctx.fillRect(-2.5 + tx * 2.5, 10.5, 4.6, 4.6); ctx.strokeRect(-2.5 + tx * 2.5, 10.5, 4.6, 4.6);
      }
    }

    // 7) 整備士の工具ポーチ（スパナ＋赤ドライバー＋回転する金の歯車！）
    ctx.save();
    ctx.translate(-11.5, 15.5);
    ctx.rotate(0.18);
    if (!sticker) {
      // スパナ（銀色レンチ）
      ctx.fillStyle = '#dce6f2'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-2.6, -10.5, 3.0, 9.5, 1) : ctx.rect(-2.6, -10.5, 3.0, 9.5);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-1.1, -10.8, 2.8, 0.5, Math.PI * 1.85); ctx.fill(); ctx.stroke();
      // 赤ドライバー
      ctx.fillStyle = '#e83a2e';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(1.6, -8.8, 2.6, 7.5, 1.2) : ctx.rect(1.6, -8.8, 2.6, 7.5);
      ctx.fill(); ctx.stroke();
    }
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-5.8, -3.2, 11.6, 11.0, 3.0); else ctx.rect(-5.8, -3.2, 11.6, 11.0);
    strokeFill(LEATHER, 1.9);
    if (!sticker) {
      drawGear(ctx, 0, 2.4, 3.6, isFever ? time * 5.0 : time * 0.6);
    }
    ctx.restore();

    // 8) 首元の赤いスカーフ＆結び目
    ctx.beginPath();
    ctx.ellipse(0, 6.2, 12.2, 4.0, 0, 0, Math.PI * 2);
    strokeFill(isFever ? '#ff3a8c' : SCARF_RED, 2.0);
    if (!sticker) {
      ctx.fillStyle = SCARF_DARK;
      ctx.beginPath(); ctx.ellipse(0, 7.6, 10.2, 1.8, 0, 0, Math.PI); ctx.fill();
      // 結び目
      ctx.fillStyle = isFever ? '#ff3a8c' : SCARF_RED;
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(-5.5, 7.8, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // 9) ピンと立ったモモンガの大きな耳（右耳に金のフープピアス付き！）
    var earB = Math.sin(time * 8.0 + runPhase) * 0.08;
    var drawEar = function (side) {
      ctx.save();
      ctx.translate(side * 10.5, -14.5);
      ctx.rotate(side * (0.28 + earB));
      ctx.beginPath();
      ctx.moveTo(-5.5, 4);
      ctx.bezierCurveTo(-8.5, -6, -4.5, -15, 0, -17);
      ctx.bezierCurveTo(6.5, -14, 8.0, -4, 5.5, 4);
      ctx.closePath();
      strokeFill(isTwin ? '#2a6f8c' : FUR_DARK, 2.2);
      if (!sticker) {
        ctx.fillStyle = FUR_CREAM;
        ctx.beginPath();
        ctx.moveTo(-2.8, 2);
        ctx.bezierCurveTo(-4.5, -4, -2.5, -10.5, 0.2, -11.5);
        ctx.bezierCurveTo(3.5, -9.5, 4.2, -3, 2.5, 2);
        ctx.closePath();
        ctx.fill();
        if (side > 0) {
          // 右耳の小さな黄金ピアス
          ctx.strokeStyle = GOLD; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.arc(5.5, -3.5, 2.4, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.restore();
    };
    drawEar(-1);
    drawEar( 1);

    // 10) ふさふさ頬毛のモモンガ顔（ダークマスク＋クリーム頬＋元気な毛並み）
    ctx.beginPath();
    ctx.moveTo(0, -18.5);
    ctx.bezierCurveTo(11, -18.5, 16.5, -12, 16.2, -4.5);
    ctx.lineTo(19.5, -2.2); ctx.lineTo(15.8, 0.5); // 右頬ふさ毛！
    ctx.bezierCurveTo(15.2, 6.2, 9.2, 8.2, 0, 8.2);
    ctx.bezierCurveTo(-9.2, 8.2, -15.2, 6.2, -15.8, 0.5);
    ctx.lineTo(-19.5, -2.2); ctx.lineTo(-16.2, -4.5); // 左頬ふさ毛！
    ctx.bezierCurveTo(-16.5, -12, -11, -18.5, 0, -18.5);
    ctx.closePath();
    strokeFill(isBack ? (isTwin ? '#2a6f8c' : FUR_DARK) : FUR_CREAM, 2.3);

    if (!sticker && !isBack) {
      ctx.save();
      ctx.translate(fx, 0);
      // モモンガ特有の額〜眉間のダークネイビー・ファー模様
      ctx.fillStyle = isTwin ? '#2a6f8c' : FUR_DARK;
      ctx.beginPath();
      ctx.moveTo(-14.5, -8.5);
      ctx.bezierCurveTo(-13.5, -16.5, -6, -18.2, 0, -18.2);
      ctx.bezierCurveTo(6, -18.2, 13.5, -16.5, 14.5, -8.5);
      ctx.quadraticCurveTo(7.5, -11.5, 3.2, -6.5);
      ctx.lineTo(0, -3.0);
      ctx.lineTo(-3.2, -6.5);
      ctx.quadraticCurveTo(-7.5, -11.5, -14.5, -8.5);
      ctx.closePath();
      ctx.fill();

      // ほっぺ（左：暖色オレンジチーク、右：やんちゃな赤の2本線）
      ctx.fillStyle = 'rgba(242, 146, 78, 0.78)';
      ctx.beginPath(); ctx.ellipse(-10.2, 0.6, 3.8, 2.3, 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c83428'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(8.5, 0.5); ctx.lineTo(12.2, -0.8);
      ctx.moveTo(9.2, 2.5); ctx.lineTo(12.8, 1.4);
      ctx.stroke();

      // 11) 6種の生き生きとしたコミカル表情！
      ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
      if (mood === 'fever') {
        drawStar(ctx, -6.2, -5.2, 4.8, '#ffb820');
        drawStar(ctx,  6.2, -5.2, 4.8, '#ffb820');
        ctx.fillStyle = '#e86868';
        ctx.beginPath(); ctx.arc(0, 1.2, 4.4, 0, Math.PI); ctx.fill(); ctx.stroke();
      } else if (mood === 'shock') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(-6.2, -5.2, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc( 6.2, -5.2, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(-6.2, -5.2, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc( 6.2, -5.2, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e86868';
        ctx.beginPath(); ctx.ellipse(0, 2.8, 2.8, 3.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5ae8ff';
        ctx.beginPath(); ctx.ellipse(19, -12, 2.5, 5.2, 0.25, 0, Math.PI * 2); ctx.fill();
      } else if (mood === 'dizzy') {
        for (var ds = -1; ds <= 1; ds += 2) {
          ctx.beginPath(); ctx.arc(ds * 6.2, -5.2, 3.5, time * 10, time * 10 + Math.PI * 1.6); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(-3, 2.5); ctx.quadraticCurveTo(0, 0, 3, 2.5); ctx.stroke();
        drawStar(ctx, Math.cos(time * 9) * 15, -27, 4.2, '#ffe45c');
      } else if (mood === 'proud') {
        ctx.beginPath(); ctx.arc(-6.2, -4.5, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        ctx.beginPath(); ctx.arc( 6.2, -4.5, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        ctx.fillStyle = '#e86868';
        ctx.beginPath(); ctx.arc(0, 1.0, 3.8, 0.05, Math.PI - 0.05); ctx.fill(); ctx.stroke();
        drawStar(ctx, -20, -15, 4.4, '#ffe45c');
        drawStar(ctx,  20, -13, 3.8, '#72f8ff');
      } else if (mood === 'wink') {
        var drawOpenEye = function (ex) {
          ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(ex, -5.2, 3.8, 4.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#1b2038'; ctx.beginPath(); ctx.ellipse(ex + lookX, -5.0, 2.6, 3.4, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex + lookX - 1.0, -6.4, 1.3, 0, Math.PI * 2); ctx.fill();
        };
        drawOpenEye(-6.2);
        ctx.beginPath(); ctx.arc(6.2, -4.6, 3.4, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
        ctx.fillStyle = '#e87878'; ctx.beginPath(); ctx.moveTo(-1.5, -2.0); ctx.lineTo(1.5, -2.0); ctx.lineTo(0, -0.4); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 1.2, 3.2, 0.1, Math.PI - 0.1); ctx.stroke();
      } else {
        // 通常・滑空(glide)・フリック(flick)・キック(kick)：もっと可愛いキラキラ瞳＆自然なまばたき！
        var koroBlink = ((time * 1.0) % 3.4) > 3.26 && mood === 'happy';
        var drawKoroEye = function (ex) {
          if (koroBlink) {
            ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.arc(ex, -4.6, 3.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(ex, -5.2, 4.3, mood === 'glide' ? 4.2 : 5.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#182040';
          ctx.beginPath(); ctx.ellipse(ex + lookX, -5.0, 3.1, mood === 'glide' ? 3.4 : 4.0, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#6cf6ff';
          ctx.beginPath(); ctx.arc(ex + lookX + 0.6, -3.4, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex + lookX - 1.2, -6.7, 1.6, 0, Math.PI * 2); ctx.fill();
        };
        drawKoroEye(-6.2);
        drawKoroEye( 6.2);
        if (mood === 'kick' || mood === 'flick') {
          ctx.strokeStyle = INK; ctx.lineWidth = 1.7;
          ctx.beginPath(); ctx.moveTo(-10.2, -10.2); ctx.lineTo(-3.6, -8.4); ctx.moveTo(10.2, -10.2); ctx.lineTo(3.6, -8.4); ctx.stroke();
        }
        ctx.fillStyle = '#e87878';
        ctx.beginPath(); ctx.moveTo(-1.5, -2.0); ctx.lineTo(1.5, -2.0); ctx.lineTo(0, -0.4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d95b5b'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-4.0, 0.6);
        ctx.quadraticCurveTo(0, 1.4, 4.0, 0.6);
        ctx.bezierCurveTo(3.6, 5.4, -3.6, 5.4, -4.0, 0.6);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-1.2, 0.9, 2.4, 1.8);
      }
      ctx.restore();
    }

    // 12) 額の整備士「真鍮ゴーグル」（前向き=真鍮レンズ＋斜め光沢、後ろ向き=革バンド！）
    ctx.save();
    ctx.translate(isBack ? 0 : fx * 0.85, -14.5 + (mood === 'shock' ? -2.4 : 0));
    ctx.rotate(mood === 'dizzy' ? Math.sin(time * 16) * 0.14 : -0.04);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-14.5, -2.6, 29.0, 5.2, 2.2); else ctx.rect(-14.5, -2.6, 29.0, 5.2);
    strokeFill(LEATHER, 1.8);
    if (!isBack) {
      var drawLens = function (lx) {
        ctx.beginPath(); ctx.ellipse(lx, 0, 5.8, 4.8, 0, 0, Math.PI * 2);
        strokeFill(GOLD, 1.9);
        if (!sticker) {
          var lg = ctx.createLinearGradient(lx - 4, -4, lx + 4, 4);
          lg.addColorStop(0, '#eef7ff');
          lg.addColorStop(0.55, '#9ec0d8');
          lg.addColorStop(1, '#587898');
          ctx.fillStyle = lg;
          ctx.strokeStyle = GOLD_DARK; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.ellipse(lx, 0, 4.0, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(lx - 2.2, 1.6); ctx.lineTo(lx + 1.4, -2.0); ctx.stroke();
        }
      };
      drawLens(-6.2);
      drawLens( 6.2);
    }
    ctx.restore();

    // 13) ランク1以上：黄金の月王冠（ゴーグルの上に輝く！）
    if (rank >= 1) {
      ctx.beginPath();
      ctx.moveTo(-7.2, -19.5); ctx.lineTo(-9.0, -28.0); ctx.lineTo(-3.2, -24.2);
      ctx.lineTo(0, -29.8); ctx.lineTo(3.2, -24.2); ctx.lineTo(9.0, -28.0); ctx.lineTo(7.2, -19.5);
      ctx.closePath();
      strokeFill('#ffe04a', 1.6);
      if (!sticker) {
        ctx.fillStyle = '#ff4888';
        ctx.beginPath(); ctx.arc(0, -23.2, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 14) 胸元に抱えた「輝くクローム銀玉」（後ろ向き時は大きな三日月尻尾が最前面でプリプリ揺れる！）
    if (isBack) {
      drawTail();
    } else {
      var ballX = 4.8 + fx * 0.7;
      var ballY = 10.5 + Math.sin(time * 7.0) * 0.8;
      ctx.beginPath(); ctx.arc(ballX, ballY, 6.4, 0, Math.PI * 2);
      if (sticker) {
        strokeFill(CREAM_EDGE, 2.0);
      } else {
        var bg = ctx.createRadialGradient(ballX - 2.2, ballY - 2.4, 0.8, ballX, ballY, 6.6);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.35, '#d8e4f2');
        bg.addColorStop(0.75, '#7c8ea8');
        bg.addColorStop(1, '#3b4860');
        strokeFill(bg, 1.8);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.ellipse(ballX - 2.2, ballY - 2.3, 2.0, 1.2, -0.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.ellipse(ballX + 4.7 * (tx < -0.2 ? -1 : 1), ballY + 2.4, 3.8, 3.0, -0.2, 0, Math.PI * 2);
      strokeFill(FUR_CREAM, 1.8);
    }
  }

  function drawSingleRabbit(ctx, r, rx, rz, projFn, time, moonCharge, isFever, isTwin, world) {
    var alt = (typeof r.alt === 'number' ? r.alt : 0.85) + Math.sin(time * 3.8) * 0.16;
    var pFloor = projFn(rx, 0.05, rz);
    var p = projFn(rx, alt, rz);
    if (!p) return;
    var giantMul = (!isTwin && r.ability === 'giant') ? 1.62 : 1.0;
    var sc = Math.max(0.78, Math.min(1.48, p.s / 19.5)) * giantMul;
    var vx = r.vx || 0;
    var vz = r.vz || 0;
    var spd = Math.hypot(vx, vz);
    if (!isTwin) {
      var tgtX = spd > 0.35 ? (vx / spd) : 0;
      var tgtZ = spd > 0.35 ? (vz / spd) : 0.85;
      if (koroTurnX * tgtX < -0.25 && spd > 2.2) koroTurnPop = 1.0;
      koroTurnX += (tgtX - koroTurnX) * 0.22;
      koroTurnZ += (tgtZ - koroTurnZ) * 0.20;
      koroTurnPop = Math.max(0, koroTurnPop - 0.09);
      if ((r.flickFlash || 0) > 0.72 && koroSpin <= 0.01) koroSpin = 1.0;
      if (koroSpin > 0) koroSpin = Math.max(0, koroSpin - 0.085);
    }
    var bank = (typeof r.bank === 'number' ? r.bank : Math.max(-0.35, Math.min(0.35, vx * 0.04))) * (isTwin ? -1 : 1);
    var waddle = spd > 0.5 ? Math.sin(r.runPhase || 0) * 0.14 : 0;
    var spinAng = !isTwin && koroSpin > 0 ? (1.0 - koroSpin) * Math.PI * 2 * (koroTurnX >= 0 ? 1 : -1) : 0;
    var mood = r.mood || 'happy';
    var railCol = world ? world.railCol : [0.22, 0.92, 1.0];
    var moonCol = world ? world.moonCol : [1.0, 0.88, 0.55];

    // 1) 滑空ウィンドリボン（盤面の上をスーッと飛ぶ滑らかな気流トレイル！）
    if (!isTwin) {
      glideTrail.push({ x: p.x, y: p.y + 4 * sc, sc: sc });
      if (glideTrail.length > 12) glideTrail.shift();
      if (glideTrail.length > 2) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var ti = 1; ti < glideTrail.length; ti++) {
          var tf = ti / glideTrail.length;
          ctx.strokeStyle = worldRgb(isFever ? moonCol : railCol, (tf * 0.28).toFixed(2));
          ctx.lineWidth = (1.5 + tf * 9.0) * sc;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(glideTrail[ti - 1].x, glideTrail[ti - 1].y);
          ctx.lineTo(glideTrail[ti].x, glideTrail[ti].y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 2) ガラス盤面への柔らかい接地シャドウ＆急ターン時の「ぽふっ」砂煙！
    if (pFloor) {
      var shScale = Math.max(0.45, 1.0 - alt * 0.14);
      ctx.save();
      ctx.translate(pFloor.x, pFloor.y);
      ctx.scale(sc * shScale, sc * shScale);
      var sg = ctx.createRadialGradient(0, 4, 2, 0, 4, 26);
      sg.addColorStop(0, 'rgba(2, 6, 20, 0.52)');
      sg.addColorStop(0.55, worldRgb(railCol, 0.14));
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, 4, 26, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!isTwin && (koroTurnPop > 0.15 || (r.catchTimer || 0) > 0)) {
        var skA = (r.catchTimer || 0) > 0 ? 0.82 : (koroTurnPop * 0.55);
        ctx.fillStyle = 'rgba(230, 250, 255, ' + skA.toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(-koroTurnX * 14, 2, 7 + (1 - koroTurnPop) * 8, 0, Math.PI * 2); ctx.fill();
        if ((r.catchTimer || 0) > 0) {
          ctx.beginPath(); ctx.arc(-11, 5, 5.5, 0, Math.PI * 2); ctx.arc(11, 5, 5.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y - Math.abs(Math.sin(r.runPhase || 0)) * (spd > 0.5 ? 3.5 : 0));
    ctx.scale(sc, sc);
    if (isTwin) ctx.globalAlpha = 0.72;

    // 3) 状態・アビリティの「言葉ゼロ」光学表現（オーラ／マグネット波紋）
    if (!isTwin && r.ability === 'magnet') {
      for (var mi = 0; mi < 2; mi++) {
        var mr = 24 + ((time * 30 + mi * 18) % 34);
        ctx.strokeStyle = worldRgb(moonCol, ((1 - (mr - 24) / 34) * 0.55).toFixed(2));
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(0, 0, mr, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (moonCharge > 0.12 || isFever || (!isTwin && r.ability === 'giant')) {
      var aR = 32 + Math.sin(time * 9) * 2.5;
      ctx.strokeStyle = worldRgb(moonCol, (isFever || r.ability === 'giant') ? '0.82' : (0.28 + moonCharge * 0.55).toFixed(2));
      ctx.lineWidth = (isFever || r.ability === 'giant') ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, aR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ((isFever || r.ability === 'giant') ? 1 : moonCharge));
      ctx.stroke();
    }

    // 4) 8方向バンク旋回＋ちょこちょこワドル＋ズサーッ踏ん張り＋必殺ダンス＋玉弾き1回転スピン！
    var breathe = Math.sin(time * 4.5) * 0.028;
    var jumpStretch = (r.hop || 0) * 0.13 + (r.flickFlash || 0) * 0.12;
    var turnSquash = !isTwin ? Math.sin(koroTurnPop * Math.PI) * 0.16 : 0;
    var catching = (r.catchTimer || 0) > 0;
    var dancing = !!(r._ultDance);
    var sy = 1.0 + breathe + jumpStretch - turnSquash - (catching ? 0.16 : 0) + (dancing ? Math.sin(time * 22) * 0.12 : 0);
    var sx = 1.0 - breathe * 0.75 - jumpStretch * 0.5 + turnSquash * 1.1 + (catching ? 0.18 : 0);
    var danceAng = dancing ? (Math.sin(time * 18) * 0.42 + (time * 9.5) % (Math.PI * 2)) : 0;
    ctx.rotate(catching ? (Math.sin(time * 40) * 0.09) : (dancing ? danceAng : (bank + waddle + spinAng)));
    ctx.scale(sx, sy);

    ctx.shadowColor = worldRgb(isFever ? moonCol : railCol, isTwin ? 0.75 : 0.48);
    ctx.shadowBlur = isFever ? 16 : 11;

    var styleKey = (typeof window !== 'undefined' && window.NeonTsukimoriPortraits && window.NeonTsukimoriPortraits.getKoroStyle)
      ? window.NeonTsukimoriPortraits.getKoroStyle() : '3d';
    var kImg = boardKoroImgs[styleKey] || boardKoroImgs['3d'] || boardKoroImgs['a'];
    if (kImg && kImg.complete && kImg.naturalWidth > 0) {
      if (styleKey === '3d' && kImg === boardKoroImgs['3d']) {
        // 帯B主力：256px高精細ベイク3Dアトラス（4コマとことこ歩行＋ズサーッ＋お返し＋360°必殺ダンス！）
        var speed2D = Math.hypot(vx, r.vz || 0);
        var isWalking = !dancing && !catching && !((r.flickFlash || 0) > 0.14) && speed2D > 0.35;
        var frameIdx = 0;
        var mirrorX = 1;
        var wStep = 0;
        if (dancing) {
          var ultSeq = [8, 9, 10, 11];
          frameIdx = ultSeq[Math.floor(time * 8.5) % 4];
        } else if (catching) {
          frameIdx = 2; // ズサーッ！銀玉キャッチ
        } else if ((r.flickFlash || 0) > 0.14) {
          frameIdx = 3; // お返し!!銀玉発射
        } else if (isWalking) {
          // アニメーションのように「とことこ」4コマ歩行サイクル（歩幅＆足上げ連動！）
          var walkHz = Math.max(7.2, Math.min(13.5, 6.2 + speed2D * 0.95));
          wStep = Math.floor(time * walkHz) % 4;
          frameIdx = 4 + wStep;
          mirrorX = (vx < -0.25 || (Math.abs(vx) <= 0.25 && koroTurnX < -0.15)) ? -1 : 1;
        } else if ((time % 3.4) > 3.24) {
          frameIdx = 1; // にっこりまばたき(^ ^)
        }

        // とことこ着地コマ（0・2）で足元に小さな「ぽふっ」砂煙！
        if (isWalking && (wStep === 0 || wStep === 2)) {
          ctx.save();
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(220, 248, 255, 0.52)';
          var puffX = -mirrorX * 15;
          ctx.beginPath(); ctx.arc(puffX, 24, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(puffX - mirrorX * 7, 21, 3.0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }

        var cw = kImg.naturalWidth / 4, ch = kImg.naturalHeight / 3;
        var sx3 = (frameIdx % 4) * cw, sy3 = Math.floor(frameIdx / 4) * ch;
        var kSz3 = 90;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'high';
        // 歩行・必殺ダンス時は過度な2D傾きを抑えて256pxベイク3Dのくっきり輪郭を活かす！
        if (dancing) ctx.rotate(-danceAng * 0.85);
        else if (isWalking) ctx.rotate(-(bank + waddle) * 0.65);
        ctx.scale(mirrorX, 1);
        ctx.drawImage(kImg, sx3, sy3, cw, ch, -kSz3 * 0.5, -kSz3 * 0.54, kSz3, kSz3);
        ctx.restore();
      } else {
        var faceDir = (koroTurnX < -0.15) ? -1 : 1;
        var kSz = 78;
        ctx.save();
        ctx.scale(faceDir, 1);
        ctx.drawImage(kImg, -kSz * 0.5, -kSz * 0.54, kSz, kSz);
        ctx.restore();
      }
    } else {
      var st = {
        time: time, mood: mood, vx: vx, hop: r.hop || 0, runPhase: r.runPhase || 0,
        turnX: isTwin ? -koroTurnX : koroTurnX, turnZ: koroTurnZ,
        gait: r.gait || 'glide', isTwin: isTwin, isFever: isFever, rank: r.rank || 0, sticker: false
      };
      drawKoroParts(ctx, st);
    }

    // 5) 世界の月光リムハイライトをうっすら重ねて盤面と光学的に一体化！
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'lighter';
    var rimG = ctx.createRadialGradient(0, -14, 2, 0, -4, 30);
    rimG.addColorStop(0, worldRgb(moonCol, 0.16));
    rimG.addColorStop(0.6, worldRgb(railCol, 0.08));
    rimG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rimG;
    ctx.beginPath(); ctx.arc(0, -4, 30, 0, Math.PI * 2); ctx.fill();

    // 6) ウィング・フリック瞬間の三日月風斬りアーク！
    if ((r.flickFlash || 0) > 0.05) {
      var ff = r.flickFlash;
      ctx.strokeStyle = worldRgb(moonCol, (ff * 0.92).toFixed(2));
      ctx.lineWidth = 3.2 * ff;
      ctx.beginPath();
      ctx.arc(0, -4, 26 + (1 - ff) * 18, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }

    ctx.restore();
  }

  // CODEX tsukimori.cast.v1 準拠：トバリ（石門番）＆ヤクモ（日食ボス・3欠片開放弱点）
  function drawRivalBoss(ctx, vs, world, projFn, time, cast) {
    if (!vs || !vs.active) return;
    var p = projFn(vs.paddleX, 0.95, vs.paddleZ);
    if (!p) return;
    var sc = Math.max(0.76, Math.min(1.36, p.s / 20.5));
    var hurt = (vs.goalFlash || 0) > 0.05;
    var yk = cast && cast.yakumo;
    var tb = cast && cast.tobari;

    ctx.save();
    ctx.translate(p.x, p.y - 13 * sc);
    ctx.scale(sc, sc);
    ctx.globalCompositeOperation = 'source-over';

    if (vs.isBoss) {
      // ヤクモ（BOSS / 04：日食×冠の影 — tell/actionで3つの冠欠片が開き中心のひし形弱点が現れる！）
      var openAmt = yk ? (yk.phase === 'action' ? 1.0 : (yk.phase === 'tell' ? 0.55 : 0.0)) : 0.0;
      ctx.shadowColor = 'rgba(255, 199, 119, 0.65)';
      ctx.shadowBlur = 14;
      // 3つの黄金冠欠片（予兆で外へ開く！）
      for (var ci = -1; ci <= 1; ci++) {
        ctx.save();
        var ang = ci * (0.42 + openAmt * 0.28);
        var lift = openAmt * 6.5;
        ctx.rotate(ang);
        ctx.fillStyle = '#ffc777'; ctx.strokeStyle = '#3a2210'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-4.5, -11 - lift); ctx.lineTo(-6, -19 - lift); ctx.lineTo(0, -16 - lift);
        ctx.lineTo(6, -19 - lift); ctx.lineTo(4.5, -11 - lift); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // 日食コア本体
      ctx.fillStyle = '#18142a'; ctx.strokeStyle = '#ffc777'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 14.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 199, 119, 0.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 11.4, 0, Math.PI * 2); ctx.stroke();
      // 弱点ひし形（action中は眩しく発光！idle時は鋭い日食の目）
      if (hurt) {
        ctx.strokeStyle = '#ffe052'; ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-6, -3); ctx.lineTo(-2, 0); ctx.lineTo(-6, 3);
        ctx.moveTo( 6, -3); ctx.lineTo( 2, 0); ctx.lineTo( 6, 3);
        ctx.stroke();
      } else if (openAmt > 0.3) {
        ctx.fillStyle = openAmt > 0.8 ? '#fff0a6' : '#ffc777';
        ctx.beginPath();
        ctx.moveTo(0, -8 * openAmt); ctx.lineTo(6.2 * openAmt, 0);
        ctx.lineTo(0,  8 * openAmt); ctx.lineTo(-6.2 * openAmt, 0);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = '#ffe39c';
        ctx.beginPath(); ctx.ellipse(0, 0, 6.2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#18142a';
        ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // トバリ（GUARD / 02：黒曜石×石の門番 — 三角翼が開き予兆を出す！）
      var spread = tb && (tb.phase === 'tell' || tb.phase === 'action') ? 0.28 : 0.08;
      ctx.shadowColor = 'rgba(198, 162, 250, 0.58)';
      ctx.shadowBlur = 12;
      for (var s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.scale(s, 1); ctx.rotate(-spread - Math.sin(time * 7) * 0.06);
        ctx.fillStyle = '#382a54'; ctx.strokeStyle = '#c6a2fa'; ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(8, -2); ctx.lineTo(22, -13); ctx.lineTo(26, -3); ctx.lineTo(18, 8); ctx.lineTo(8, 5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#2c2242'; ctx.strokeStyle = '#c6a2fa'; ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(11, -5); ctx.lineTo(9, 8); ctx.lineTo(0, 13); ctx.lineTo(-9, 8); ctx.lineTo(-11, -5);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = hurt ? '#ffe052' : '#ff9ee8';
      ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(-2, -1); ctx.lineTo(-5, 1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo( 6, -3); ctx.lineTo( 2, -1); ctx.lineTo( 5, 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(2.4, 7); ctx.lineTo(0, 10); ctx.lineTo(-2.4, 7); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // CODEX tsukimori.cast.v1 盤面キャスト描画（ルノ：三日月リング競争／ピン：灯籠案内／コマリ：氷晶よこ風）
  function drawCast(ctx, cast, rs, projFn, time) {
    if (!cast) return;

    // 1) ピン（FRIEND / 01：月灯籠×蛍 — 球に触れずスカイランプ入口を二重膨張＋点線でそっと案内！）
    var pin = cast.pin;
    if (pin) {
      var pp = projFn(pin.x, 1.4 + Math.sin(time * 4.2) * 0.25, pin.z);
      var pt = projFn(pin.tx, 0.8, pin.tz);
      if (pp) {
        var swell = pin.phase === 'tell' ? (1.0 + 0.35 * Math.abs(Math.sin(time * 9.0))) : (pin.phase === 'action' ? 1.25 : 0.9);
        ctx.save();
        if ((pin.phase === 'tell' || pin.phase === 'action') && pt) {
          ctx.setLineDash([4, 5]);
          ctx.strokeStyle = 'rgba(255, 227, 156, 0.58)'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.moveTo(pp.x, pp.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
          ctx.setLineDash([]);
        }
        var pg = ctx.createRadialGradient(pp.x, pp.y, 1, pp.x, pp.y, 14 * swell);
        pg.addColorStop(0, 'rgba(255, 245, 195, 0.95)');
        pg.addColorStop(0.55, 'rgba(255, 227, 156, 0.45)');
        pg.addColorStop(1, 'rgba(255, 227, 156, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(pp.x, pp.y, 14 * swell, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff9df';
        ctx.beginPath(); ctx.arc(pp.x, pp.y, 4.2 * swell, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // 2) ルノ（RIVAL / 01：三日月×月鳥 — tellで二重輪郭予兆、actionで通過高得点の三日月リング展開！）
    var luno = cast.luno;
    if (luno) {
      var lp = projFn(luno.x, 1.35 + Math.sin(time * 5.0) * 0.2, luno.z);
      if (lp) {
        var ls = Math.max(0.65, Math.min(1.25, lp.s / 22.0));
        ctx.save();
        // 三日月リング（tellは二重輪郭の予兆、actionは輝く通過リング！）
        if (luno.phase === 'tell' || luno.phase === 'action') {
          var ringR = luno.r * lp.s * 0.85;
          ctx.strokeStyle = luno.flash > 0.05 ? '#ffe052' : '#7ddcfa';
          ctx.lineWidth = luno.phase === 'action' ? 3.0 : 1.6;
          ctx.globalAlpha = luno.phase === 'action' ? 0.88 : 0.55;
          ctx.beginPath(); ctx.arc(lp.x, lp.y + 8 * ls, ringR, 0, Math.PI * 2); ctx.stroke();
          if (luno.phase === 'tell') {
            ctx.beginPath(); ctx.arc(lp.x, lp.y + 8 * ls, ringR * 1.16, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        // 月鳥ルノ本体（翼・三日月トサカ・爽やかな笑顔）
        ctx.translate(lp.x, lp.y - 10 * ls);
        ctx.scale(ls, ls);
        var wf = (luno.phase === 'tell' || luno.phase === 'action') ? 0.35 : Math.sin(time * 8.0) * 0.14;
        ctx.shadowColor = 'rgba(125, 220, 250, 0.55)'; ctx.shadowBlur = 10;
        for (var ws = -1; ws <= 1; ws += 2) {
          ctx.save(); ctx.scale(ws, 1); ctx.rotate(-wf);
          ctx.fillStyle = '#6ec8f5'; ctx.strokeStyle = '#dff6ff'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(7, 0); ctx.quadraticCurveTo(18, -14, 23, -6); ctx.quadraticCurveTo(18, 6, 7, 5); ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = '#8ce0ff'; ctx.strokeStyle = '#e4f8ff'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, 10.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // 金色の三日月トサカ
        ctx.fillStyle = '#ffe078';
        ctx.beginPath(); ctx.arc(0, -10.5, 4.2, 0.3 * Math.PI, 1.7 * Math.PI); ctx.fill();
        ctx.fillStyle = '#18243c';
        ctx.beginPath(); ctx.arc(-3.6, -1.5, 1.8, 0, Math.PI * 2); ctx.arc(3.6, -1.5, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffaa44';
        ctx.beginPath(); ctx.moveTo(-2, 2); ctx.lineTo(2, 2); ctx.lineTo(0, 5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    // 3) コマリ（WIND / 03：氷晶×風の精 — 旋風テーブルで風向を矢羽根で予兆し横風を起こす！）
    var km = cast.komari;
    if (km && rs && rs.mode === 'wind_storm') {
      var kp = projFn(km.x, 1.5, km.z);
      if (kp) {
        var ks = Math.max(0.68, Math.min(1.25, kp.s / 22.0));
        ctx.save();
        ctx.translate(kp.x, kp.y);
        ctx.scale(ks, ks);
        ctx.shadowColor = 'rgba(141, 239, 219, 0.6)'; ctx.shadowBlur = 11;
        // 氷晶3耳＋ミント色の丸い精霊ボディ＋風尾
        ctx.fillStyle = '#8defdb'; ctx.strokeStyle = '#e6fff9'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(5, -11); ctx.lineTo(0, -7); ctx.lineTo(-5, -11); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#143036';
        ctx.beginPath(); ctx.arc(-3.6, -1, 1.8, 0, Math.PI * 2); ctx.arc(3.6, -1, 1.8, 0, Math.PI * 2); ctx.fill();
        // 風向予兆の矢羽根（音なしでも風の向きが一目で分かる！）
        var wd = km.dir >= 0 ? 1 : -1;
        ctx.strokeStyle = '#b8fff0'; ctx.lineWidth = 2.0;
        for (var ai = 0; ai < 2; ai++) {
          var ax = wd * (18 + ai * 9 + ((time * 24) % 8));
          ctx.beginPath();
          ctx.moveTo(ax - wd * 4, -4); ctx.lineTo(ax, 0); ctx.lineTo(ax - wd * 4, 4);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  function drawRabbit(ctx, r, projFn, time, moonCharge, isFever, world, ultDance) {
    if (!r) return;
    r._ultDance = (ultDance || 0) > 0;
    drawSingleRabbit(ctx, r, r.x, r.z, projFn, time, moonCharge, isFever || r._ultDance, false, world);
  }

  return { drawRabbit: drawRabbit, drawMochi: drawMochi, drawRivalBoss: drawRivalBoss, drawCast: drawCast };
}));
