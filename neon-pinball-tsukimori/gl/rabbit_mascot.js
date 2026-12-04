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

  // コロ本体の全パーツ描画（stickerMode=true でクリーム白フチ輪郭を先に敷き、暗い盤面で圧倒的な視認性を生む！）
  function drawKoroParts(ctx, st) {
    var sticker = st.sticker;
    var time = st.time, mood = st.mood, vx = st.vx, hop = st.hop, runPhase = st.runPhase;
    var isTwin = st.isTwin, isFever = st.isFever, rank = st.rank, gait = st.gait || 'glide';
    var wingFold = gait === 'dash' ? 0.58 : (gait === 'walk' ? 0.72 : 1.0);
    var wingLift = (mood === 'kick' ? -0.22 : 0) + Math.sin(time * 9.5 + runPhase) * (gait === 'glide' ? 0.11 : 0.05) - hop * 0.28 + (gait === 'dash' ? 0.25 : 0);
    var tailSway = Math.sin(time * 4.8) * 0.08 - vx * 0.012;
    var scarfSway = Math.sin(time * 9.0) * 3.2 - vx * 0.5;
    var lookX = Math.max(-1.2, Math.min(1.2, vx * 0.07));

    function strokeFill(fillCol, lw) {
      if (fillCol) { ctx.fillStyle = fillCol; ctx.fill(); }
      ctx.strokeStyle = INK;
      ctx.lineWidth = (lw || 2.0) * 0.68;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }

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

    // 2) 巨大な「三日月」モモンガ尻尾（背景に大きく弧を描いて揺れる！）
    ctx.save();
    ctx.translate(4, 8);
    ctx.rotate(tailSway);
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.bezierCurveTo(-10, -26, 10, -44, 28, -32);
    ctx.bezierCurveTo(14, -26, 15, -10, 32, -12);
    ctx.bezierCurveTo(36, 4, 22, 16, 4, 14);
    ctx.closePath();
    strokeFill(isTwin ? '#2b6c88' : FUR_DARK, 2.3);
    if (!sticker) {
      // 尻尾の内側に輝く黄金の三日月模様！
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

    // 3) 左右の「ピンボール・フリッパー模様」飛膜（羽）！
    var drawWing = function (dir) {
      ctx.save();
      ctx.scale(dir, 1);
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

    // 4) なびく赤い冒険スカーフの尻尾（右後ろへ風になびく！）
    ctx.beginPath();
    ctx.moveTo(8, 4);
    ctx.quadraticCurveTo(20 + scarfSway * 0.4, 2, 27 + scarfSway, -4);
    ctx.quadraticCurveTo(25 + scarfSway * 0.8, 4, 29 + scarfSway * 0.6, 8);
    ctx.quadraticCurveTo(18 + scarfSway * 0.3, 9, 8, 9);
    ctx.closePath();
    strokeFill(isFever ? '#ff3a8c' : SCARF_RED, 2.0);

    // 5) 足（トコトコ走る＆滑空キック！）
    var footOff = Math.sin(runPhase) * 3.8;
    ctx.beginPath(); ctx.ellipse(-7.5, 23 + footOff * 0.4, 5.2, 3.6, -0.25, 0, Math.PI * 2); strokeFill(FUR_DARK, 2.0);
    ctx.beginPath(); ctx.ellipse( 7.5, 23 - footOff * 0.4, 5.2, 3.6,  0.25, 0, Math.PI * 2); strokeFill(FUR_DARK, 2.0);

    // 6) ふっくらモモンガ胴体（クリームお腹＋ダーク背中＋セル影）
    ctx.beginPath();
    ctx.moveTo(-11, 5);
    ctx.bezierCurveTo(-15, 13, -12, 23, 0, 23.5);
    ctx.bezierCurveTo(12, 23, 15, 13, 11, 5);
    ctx.closePath();
    strokeFill(FUR_CREAM, 2.2);
    if (!sticker) {
      ctx.fillStyle = FUR_SHADE;
      ctx.beginPath();
      ctx.arc(0, 17, 10.5, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.fill();
      // 斜め掛け革ベルト＋金色バックル
      ctx.strokeStyle = LEATHER; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(7, 6); ctx.lineTo(-8, 18); ctx.stroke();
      ctx.fillStyle = GOLD; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
      ctx.fillRect(-2.5, 10.5, 4.6, 4.6); ctx.strokeRect(-2.5, 10.5, 4.6, 4.6);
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
    strokeFill(FUR_CREAM, 2.3);

    if (!sticker) {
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
        // 通常・滑空(glide)・フリック(flick)・キック(kick)
        var drawKoroEye = function (ex) {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(ex, -5.2, 3.9, mood === 'glide' ? 3.8 : 4.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#1b2038';
          ctx.beginPath(); ctx.ellipse(ex + lookX, -5.0, 2.7, mood === 'glide' ? 3.0 : 3.5, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(ex + lookX - 1.1, -6.4, 1.3, 0, Math.PI * 2); ctx.fill();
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
    }

    // 12) 額の整備士「真鍮ゴーグル」（斜めガラス光沢つき！びっくり時は少し跳ねる！）
    ctx.save();
    ctx.translate(0, -14.5 + (mood === 'shock' ? -2.4 : 0));
    ctx.rotate(mood === 'dizzy' ? Math.sin(time * 16) * 0.14 : -0.04);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-14.5, -2.6, 29.0, 5.2, 2.2); else ctx.rect(-14.5, -2.6, 29.0, 5.2);
    strokeFill(LEATHER, 1.8);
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
        // 斜めのガラス反射ハイライト！
        ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(lx - 2.2, 1.6); ctx.lineTo(lx + 1.4, -2.0); ctx.stroke();
      }
    };
    drawLens(-6.2);
    drawLens( 6.2);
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

    // 14) 胸元にしっかり抱えた「輝くクローム銀玉」＆小さな手！
    var ballY = 10.5 + Math.sin(time * 7.0) * 0.8;
    ctx.beginPath(); ctx.arc(4.8, ballY, 6.4, 0, Math.PI * 2);
    if (sticker) {
      strokeFill(CREAM_EDGE, 2.0);
    } else {
      var bg = ctx.createRadialGradient(2.6, ballY - 2.4, 0.8, 4.8, ballY, 6.6);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.35, '#d8e4f2');
      bg.addColorStop(0.75, '#7c8ea8');
      bg.addColorStop(1, '#3b4860');
      strokeFill(bg, 1.8);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.ellipse(2.6, ballY - 2.3, 2.0, 1.2, -0.5, 0, Math.PI * 2); ctx.fill();
    }
    // 銀玉を抱える可愛い手
    ctx.beginPath(); ctx.ellipse(9.5, ballY + 2.4, 3.8, 3.0, -0.2, 0, Math.PI * 2);
    strokeFill(FUR_CREAM, 1.8);
  }

  function drawSingleRabbit(ctx, r, rx, rz, projFn, time, moonCharge, isFever, isTwin, world) {
    var alt = (typeof r.alt === 'number' ? r.alt : 0.85) + Math.sin(time * 3.8) * 0.16;
    var pFloor = projFn(rx, 0.05, rz);
    var p = projFn(rx, alt, rz);
    if (!p) return;
    var giantMul = (!isTwin && r.ability === 'giant') ? 1.62 : 1.0;
    var sc = Math.max(0.78, Math.min(1.48, p.s / 19.5)) * giantMul;
    var vx = r.vx || 0;
    var bank = (typeof r.bank === 'number' ? r.bank : Math.max(-0.35, Math.min(0.35, vx * 0.04))) * (isTwin ? -1 : 1);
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

    // 2) ガラス盤面への柔らかい接地シャドウ＆月光リフレクション（盤面に溶け込む決め手！）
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
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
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

    // 4) 滑らかな3Dバンク旋回＋ぷにぷに滑空伸縮＋環境光リムグロー（白フチ廃止→盤面の光に自然融合！）
    var breathe = Math.sin(time * 4.5) * 0.028;
    var jumpStretch = (r.hop || 0) * 0.13 + (r.flickFlash || 0) * 0.12;
    var sy = 1.0 + breathe + jumpStretch;
    var sx = 1.0 - breathe * 0.75 - jumpStretch * 0.5;
    ctx.rotate(bank);
    ctx.scale(sx, sy);

    ctx.shadowColor = worldRgb(isFever ? moonCol : railCol, isTwin ? 0.75 : 0.48);
    ctx.shadowBlur = isFever ? 16 : 11;

    var st = {
      time: time, mood: mood, vx: vx, hop: r.hop || 0, runPhase: r.runPhase || 0,
      gait: r.gait || 'glide', isTwin: isTwin, isFever: isFever, rank: r.rank || 0, sticker: false
    };
    drawKoroParts(ctx, st);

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

  // ライバル「クロ」＆テーマ別本格ボス3体（月食フクロウ皇／カラクリ提灯大将／氷晶ナイト）
  function drawRivalBoss(ctx, vs, world, projFn, time) {
    if (!vs || !vs.active) return;
    var p = projFn(vs.paddleX, 0.95, vs.paddleZ);
    if (!p) return;
    var sc = Math.max(0.75, Math.min(1.35, p.s / 21.0));
    var pat = world ? world.pattern : 1;
    var hurt = (vs.goalFlash || 0) > 0.05;
    var flap = Math.sin(time * 9.0) * 0.14 + (vs.paddleFlash || 0) * 0.25;

    ctx.save();
    ctx.translate(p.x, p.y - 12 * sc);
    ctx.scale(sc, sc);
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowColor = vs.isBoss ? 'rgba(255, 70, 110, 0.65)' : 'rgba(130, 90, 255, 0.55)';
    ctx.shadowBlur = 12;

    // 翼／ガード腕
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.rotate(-flap);
      ctx.fillStyle = vs.isBoss ? (pat === 8 ? '#285e8c' : '#581228') : '#22183a';
      ctx.strokeStyle = vs.isBoss ? '#ffd858' : '#ff4d88';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(8, 2); ctx.quadraticCurveTo(22, -10, 30, 4); ctx.quadraticCurveTo(20, 12, 8, 9); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 胴体・兜（ライバル・クロ／月食フクロウ／提灯大将／氷晶ナイト）
    ctx.fillStyle = vs.isBoss ? (pat === 8 ? '#18385c' : (pat === 10 ? '#8c1c14' : '#2a0d22')) : '#1b1a30';
    ctx.strokeStyle = vs.isBoss ? '#ffe052' : '#ff528e';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, vs.isBoss ? 15.5 : 13.0, vs.isBoss ? 13.5 : 11.5, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // 角・耳・王冠
    ctx.fillStyle = vs.isBoss ? '#ffe052' : '#ff427a';
    ctx.beginPath();
    ctx.moveTo(-11, -9); ctx.lineTo(-15, -21); ctx.lineTo(-4, -12);
    ctx.lineTo(0, vs.isBoss ? -22 : -14);
    ctx.lineTo(4, -12); ctx.lineTo(15, -21); ctx.lineTo(11, -9);
    ctx.closePath(); ctx.fill();

    // 表情（ゴールされると >< 悔しがり、通常は鋭く光るライバルアイ！）
    ctx.strokeStyle = '#ffe052'; ctx.fillStyle = vs.isBoss ? '#ff5268' : '#7ef8ff'; ctx.lineWidth = 2.0;
    if (hurt) {
      ctx.beginPath();
      ctx.moveTo(-7, -3); ctx.lineTo(-3, 0); ctx.lineTo(-7, 3);
      ctx.moveTo( 7, -3); ctx.lineTo( 3, 0); ctx.lineTo( 7, 3);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(-5.2, -1, 3.2, 2.2, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse( 5.2, -1, 3.2, 2.2, -0.25, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-4.8, -1.6, 1.0, 0, Math.PI * 2); ctx.arc(4.8, -1.6, 1.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawRabbit(ctx, r, projFn, time, moonCharge, isFever, world) {
    if (!r) return;
    drawSingleRabbit(ctx, r, r.x, r.z, projFn, time, moonCharge, isFever, false, world);
    if (r.ability === 'twin') {
      var twinX = -1.8 - r.x;
      drawSingleRabbit(ctx, r, twinX, r.z - 0.8, projFn, time, moonCharge, isFever, true, world);
    }
  }

  return { drawRabbit: drawRabbit, drawMochi: drawMochi, drawRivalBoss: drawRivalBoss };
}));
