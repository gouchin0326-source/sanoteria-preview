(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonRabbitMascot = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり（仮）— スタジオ作画「コミカル月うさぎ」透過WebP(14.4KB)＋スクワッシュ＆ストレッチ物理アニメ描画モジュール
  // ・本物のキャラクターイラストを盤面上でぷにぷに伸縮・左右反転・ホップ・感情エフェクト・王冠/マント進化で生き生きと動かす
  // ・読み込み前／ヘッドレス環境では内蔵2Dアニメベクター描画へシームレスにフォールバック

  var spriteImg = null;
  var spriteReady = false;
  if (typeof Image === 'function') {
    spriteImg = new Image();
    spriteImg.onload = function () { spriteReady = true; };
    spriteImg.src = 'assets/rabbit_mascot.webp';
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

  function drawCrescent(ctx, x, y, r, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0.25 * Math.PI, 1.75 * Math.PI, false);
    ctx.quadraticCurveTo(-r * 0.25, 0, Math.cos(0.25 * Math.PI) * r, Math.sin(0.25 * Math.PI) * r);
    ctx.closePath();
    ctx.fill();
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

    // 柔らかな月光オーラ（白飛びを抑えた黄金グラデ）
    var glow = 0.72 + 0.28 * Math.sin(time * 7.5);
    var grad = ctx.createRadialGradient(0, 2, 2, 0, 2, 26);
    grad.addColorStop(0, 'rgba(255, 224, 108, 0.65)');
    grad.addColorStop(0.55, 'rgba(255, 185, 58, 0.22)');
    grad.addColorStop(1, 'rgba(255, 180, 40, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 2, 26 * glow, 0, Math.PI * 2); ctx.fill();

    // 三方（小さな木製お供え台）
    ctx.fillStyle = '#c8924e';
    ctx.strokeStyle = '#3b2416';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-13, 8, 26, 6, 2) : ctx.rect(-13, 8, 26, 6);
    ctx.fill(); ctx.stroke();

    // ぷっくり月見団子（3粒ピラミッド＋艶ハイライト）
    var pts = [[-6.8, 3.5], [6.8, 3.5], [0, -5.8]];
    for (var i = 0; i < pts.length; i++) {
      var dg = ctx.createRadialGradient(pts[i][0] - 2, pts[i][1] - 2, 1, pts[i][0], pts[i][1], 8);
      dg.addColorStop(0, '#ffffff');
      dg.addColorStop(0.7, '#fff2d8');
      dg.addColorStop(1, '#e8c49a');
      ctx.fillStyle = dg;
      ctx.strokeStyle = '#4e3322';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(pts[i][0], pts[i][1], 7.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(pts[i][0] - 2.3, pts[i][1] - 2.4, 2.2, 1.2, -0.5, 0, Math.PI * 2); ctx.fill();
    }
    drawStar(ctx, 12, -12, 5.2, '#ffe052');
    ctx.restore();
  }

  function drawAnimeEye(ctx, x, y, lookX, isFever) {
    // 深い藍色のグラデ瞳＋下部の月光ハイライト＋2粒の艶キャッチライト
    var eg = ctx.createLinearGradient(x, y - 4.5, x, y + 4.5);
    eg.addColorStop(0, '#191436');
    eg.addColorStop(0.6, '#2e2768');
    eg.addColorStop(1, isFever ? '#ffd84a' : '#5ad8ff');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.ellipse(x + lookX, y, 3.6, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 上まつげライン（キャラ感を一気に引き上げるアクセント！）
    ctx.strokeStyle = '#241c44';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(x + lookX, y - 0.5, 4.1, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    // 艶ハイライト（大＋小）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + lookX - 1.3, y - 1.8, 1.55, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + lookX + 1.2, y + 1.5, 0.75, 0, Math.PI * 2); ctx.fill();
  }

  function drawSingleRabbit(ctx, r, rx, rz, projFn, time, moonCharge, isFever, isTwin) {
    var hopH = Math.sin((r.hop || 0) * Math.PI) * 1.9;
    var p = projFn(rx, 0.5 + hopH, rz);
    if (!p) return;
    var giantMul = (!isTwin && r.ability === 'giant') ? 1.75 : 1.0;
    var sc = Math.max(0.82, Math.min(1.58, p.s / 18.5)) * giantMul;
    var bob = Math.abs(Math.sin(r.runPhase || 0)) * 4.2;
    var vx = r.vx || 0;
    var lean = Math.max(-0.20, Math.min(0.20, vx * (isTwin ? -0.028 : 0.028)));
    var lookX = Math.max(-1.2, Math.min(1.2, vx * 0.08));
    var mood = r.mood || 'happy';
    var ink = isTwin ? '#1c4d66' : '#32254c';

    ctx.save();
    ctx.translate(p.x, p.y - bob * sc);
    ctx.scale(sc, sc);
    if (isTwin) ctx.globalAlpha = 0.78;

    // 1) 盤面への接地シャドウ
    ctx.fillStyle = 'rgba(2, 6, 18, 0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 26 + hopH * 4.5, 19 - hopH * 1.8, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) アビリティ＆チャージ用オーラリング
    if (!isTwin && r.ability === 'magnet') {
      for (var mi = 0; mi < 2; mi++) {
        var mr = 25 + ((time * 32 + mi * 18) % 32);
        ctx.strokeStyle = 'rgba(255, 224, 96, ' + ((1 - (mr - 25) / 32) * 0.75).toFixed(2) + ')';
        ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.arc(0, 2, mr, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (moonCharge > 0.12 || isFever || (!isTwin && r.ability === 'giant')) {
      var aR = 32 + Math.sin(time * 10) * 2.5;
      ctx.strokeStyle = (isFever || r.ability === 'giant') ? '#ffe052' : ('rgba(255, 228, 102, ' + (0.3 + moonCharge * 0.6).toFixed(2) + ')');
      ctx.lineWidth = (isFever || r.ability === 'giant') ? 2.8 : 2.2;
      ctx.beginPath();
      ctx.arc(0, 2, aR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ((isFever || r.ability === 'giant') ? 1 : moonCharge));
      ctx.stroke();
    }

    ctx.rotate(lean);

    // 3) ランク2進化：星空マント（ひらひら揺れる）
    if ((r.rank || 0) >= 2) {
      var wave = Math.sin(time * 7.5) * 3.5;
      var cg = ctx.createLinearGradient(0, 6, 0, 27);
      cg.addColorStop(0, '#3a2284');
      cg.addColorStop(1, '#1b1148');
      ctx.fillStyle = cg;
      ctx.strokeStyle = '#ffd858';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-12, 8);
      ctx.quadraticCurveTo(-24, 19 + wave, -14, 26);
      ctx.quadraticCurveTo(0, 23 - wave * 0.5, 14, 26);
      ctx.quadraticCurveTo(24, 19 - wave, 12, 8);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      drawStar(ctx, -11, 20, 2.4, '#ffe46c');
      drawStar(ctx, 11, 18, 2.0, '#78f4ff');
    }

    // 3.5) スタジオ作画「透過WebP月うさぎ」(14.4KB)＋ぷにぷにスクワッシュ＆ストレッチ物理アニメ！
    if (spriteReady && spriteImg) {
      var breathe = Math.sin(time * 5.0) * 0.035;
      var jumpStretch = (r.hop || 0) * 0.16 + (mood === 'kick' ? 0.10 : 0);
      var runSquash = Math.sin((r.runPhase || 0) * 2.0) * 0.055;
      var sy = 1.0 + breathe + jumpStretch - runSquash;
      var sx = 1.0 - breathe * 0.8 - jumpStretch * 0.65 + runSquash;
      var flipX = isTwin ? (vx > 1.4 ? -1 : 1) : (vx < -1.4 ? -1 : 1);
      var wobble = mood === 'dizzy' ? Math.sin(time * 22.0) * 0.22 : 0;

      ctx.save();
      ctx.rotate(wobble);
      ctx.translate(0, 24); // 足元基準でぷにぷに伸縮！
      ctx.scale(sx * flipX, sy);
      if (isTwin) {
        ctx.shadowColor = '#4cf4ff';
        ctx.shadowBlur = 14;
      } else if (isFever || r.ability === 'giant') {
        ctx.shadowColor = '#ffe052';
        ctx.shadowBlur = 16;
      }
      ctx.drawImage(spriteImg, -36, -68, 72, 72);
      ctx.restore();

      // ランク1以上：黄金の月王冠（頭上にちょこんと載る！）
      if ((r.rank || 0) >= 1) {
        ctx.fillStyle = '#ffe04a';
        ctx.strokeStyle = '#6c4d12';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-7.5, -24); ctx.lineTo(-9.5, -33); ctx.lineTo(-3.5, -29);
        ctx.lineTo(0, -35); ctx.lineTo(3.5, -29); ctx.lineTo(9.5, -33); ctx.lineTo(7.5, -24);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff4888';
        ctx.beginPath(); ctx.arc(0, -28, 1.8, 0, Math.PI * 2); ctx.fill();
      }

      // コミカル感情エフェクト（星キラキラ／びっくり汗＆！／ぐるぐる星）
      if (mood === 'fever' || mood === 'proud') {
        drawStar(ctx, -26, -24 + Math.sin(time * 9) * 3, 5.2, '#ffe45c');
        drawStar(ctx,  26, -20 + Math.cos(time * 8) * 3, 4.4, '#72f8ff');
      } else if (mood === 'shock') {
        ctx.fillStyle = '#5ae8ff';
        ctx.beginPath(); ctx.ellipse(24, -18, 2.8, 5.8, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe052';
        ctx.font = '900 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!!', -22, -22);
      } else if (mood === 'dizzy') {
        drawStar(ctx, Math.cos(time * 9) * 18, -36, 4.6, '#ffe45c');
        drawStar(ctx, -Math.cos(time * 9) * 18, -32, 3.8, '#72f8ff');
      }
      ctx.restore();
      return;
    }

    // 4) 後ろからちょこんと覗くふわふわ丸尻尾
    ctx.fillStyle = isTwin ? '#d6fbff' : '#fff4fa';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(13.5, 16, 5.2, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // 5) なびく月色マフラーの尻尾（速度に合わせて風になびく！）
    var scarfSway = Math.sin(time * 8.5) * 3.0 - vx * 0.65;
    ctx.fillStyle = isFever ? '#ff4e92' : '#2cc6ff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.quadraticCurveTo(18 + scarfSway * 0.5, 12, 23 + scarfSway, 19);
    ctx.lineTo(17 + scarfSway * 0.8, 23);
    ctx.quadraticCurveTo(13 + scarfSway * 0.4, 16, 6, 14);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 6) トコトコ走る小さなうさぎ足（丸っこい靴下風）
    var footOff = Math.sin(r.runPhase || 0) * 4.5;
    ctx.fillStyle = isTwin ? '#cef8ff' : '#fff4f9';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.ellipse(-7.5, 22 + footOff * 0.45, 5.8, 4.0, -0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse( 7.5, 22 - footOff * 0.45, 5.8, 4.0,  0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 7) ちびボディ（頭とは別のぷっくり胴体＋クリーム色のお腹）
    var bodyGrad = ctx.createLinearGradient(0, 6, 0, 23);
    bodyGrad.addColorStop(0, isTwin ? '#e4fdff' : '#ffffff');
    bodyGrad.addColorStop(0.72, isTwin ? '#bcf3ff' : '#ffeef6');
    bodyGrad.addColorStop(1, isTwin ? '#93e0f5' : '#e8d0ea');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-11, 9);
    ctx.bezierCurveTo(-15, 16, -13, 23, 0, 23);
    ctx.bezierCurveTo(13, 23, 15, 16, 11, 9);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // ふわっと丸いお腹パッチ
    ctx.fillStyle = isTwin ? 'rgba(255,255,255,0.55)' : '#fff9ee';
    ctx.beginPath(); ctx.ellipse(0, 16.8, 7.2, 5.2, 0, 0, Math.PI * 2); ctx.fill();

    // 8) 造形された長い耳（付け根が細く先がふっくら、右耳の先が可愛くしなる！）
    var earBounce = (mood === 'shock') ? 0.04 : Math.sin(time * 8.5 + (r.runPhase || 0)) * 0.14;
    var earL = -0.24 - earBounce + ((r.hop || 0) * 0.22);
    var earR =  0.28 + earBounce - ((r.hop || 0) * 0.22);
    var drawSculptedEar = function (ox, rot, bend) {
      ctx.save();
      ctx.translate(ox, -14.5);
      ctx.rotate(rot);
      var eg = ctx.createLinearGradient(0, 0, 0, -30);
      eg.addColorStop(0, isTwin ? '#d6fbff' : '#fff8fc');
      eg.addColorStop(1, isTwin ? '#aef0ff' : '#ffe5f2');
      ctx.fillStyle = eg;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-4.4, 2);
      ctx.bezierCurveTo(-8.2, -10, -7.8 + bend, -26, 0 + bend * 1.4, -29);
      ctx.bezierCurveTo(7.8 + bend, -26, 8.2, -10, 4.4, 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 桜ピンクの内耳グラデーション
      var ig = ctx.createLinearGradient(0, -4, 0, -24);
      ig.addColorStop(0, isTwin ? '#58e2ff' : '#ff89ba');
      ig.addColorStop(1, isTwin ? '#b8f8ff' : '#ffc2de');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.moveTo(-2.2, -2);
      ctx.bezierCurveTo(-4.5, -10, -4.2 + bend * 0.8, -21, 0 + bend * 1.1, -23.5);
      ctx.bezierCurveTo(4.2 + bend * 0.8, -21, 4.5, -10, 2.2, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawSculptedEar(-8.5, earL, -1.2);
    drawSculptedEar( 8.5, earR,  3.2);

    // 9) ふっくら頬のチビキャラ頭部（下膨れの愛らしいベジェ輪郭＋アニメ調セル影）
    var headGrad = ctx.createRadialGradient(-5, -10, 3, 0, -2, 22);
    headGrad.addColorStop(0, isTwin ? '#f0feff' : '#ffffff');
    headGrad.addColorStop(0.75, isTwin ? '#c8f5ff' : '#fff2f8');
    headGrad.addColorStop(1, isTwin ? '#9adff2' : '#e6cee8');
    ctx.fillStyle = headGrad;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -17.5);
    ctx.bezierCurveTo(13, -17.5, 19.5, -9, 19.2, 0.5);
    ctx.bezierCurveTo(19.0, 8.5, 11.5, 11.5, 0, 11.5);
    ctx.bezierCurveTo(-11.5, 11.5, -19.0, 8.5, -19.2, 0.5);
    ctx.bezierCurveTo(-19.5, -9, -13, -17.5, 0, -17.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 頭頂のぴょこんと可愛い前髪ふわ毛
    ctx.fillStyle = isTwin ? '#e8feff' : '#ffffff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-3.5, -16.8);
    ctx.quadraticCurveTo(-1, -22.5, 3.2, -18.5);
    ctx.quadraticCurveTo(1.5, -16.5, 4.2, -16.5);
    ctx.stroke();

    // 額の「黄金の三日月」チャームマーク（つきもりの象徴！）
    drawCrescent(ctx, 0, -11.8, 3.4, '#ffc82e');

    // ランク1以上：黄金の月王冠（宝石付き）
    if ((r.rank || 0) >= 1) {
      ctx.fillStyle = '#ffe04a';
      ctx.strokeStyle = '#6c4d12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-7.5, -16.5); ctx.lineTo(-9.5, -25.5); ctx.lineTo(-3.5, -21.5);
      ctx.lineTo(0, -27.5); ctx.lineTo(3.5, -21.5); ctx.lineTo(9.5, -25.5); ctx.lineTo(7.5, -16.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff4888';
      ctx.beginPath(); ctx.arc(0, -20.5, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    // 10) 首元の月色スカーフ＆立体感のある金の鈴
    ctx.fillStyle = isFever ? '#ff4e92' : '#2cc6ff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 11.2, 12.2, 3.8, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    var bellGrad = ctx.createRadialGradient(-1.2, 13.4, 0.6, 0, 14.5, 4.2);
    bellGrad.addColorStop(0, '#fff7a8');
    bellGrad.addColorStop(0.6, '#ffd230');
    bellGrad.addColorStop(1, '#c28510');
    ctx.fillStyle = bellGrad;
    ctx.strokeStyle = '#5c3c0a';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 14.5, 3.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2.5, 15.2); ctx.lineTo(2.5, 15.2); ctx.stroke();

    // 11) ふわっと可愛いピンクほっぺ＋アニメ調チーク線（///）
    var cheekG = ctx.createRadialGradient(-12, 2.5, 0.5, -12, 2.5, 5.2);
    cheekG.addColorStop(0, 'rgba(255, 112, 166, 0.72)');
    cheekG.addColorStop(1, 'rgba(255, 112, 166, 0)');
    ctx.fillStyle = cheekG;
    ctx.beginPath(); ctx.ellipse(-12, 2.5, 5.2, 3.3, 0, 0, Math.PI * 2); ctx.fill();
    var cheekGR = ctx.createRadialGradient(12, 2.5, 0.5, 12, 2.5, 5.2);
    cheekGR.addColorStop(0, 'rgba(255, 112, 166, 0.72)');
    cheekGR.addColorStop(1, 'rgba(255, 112, 166, 0)');
    ctx.fillStyle = cheekGR;
    ctx.beginPath(); ctx.ellipse(12, 2.5, 5.2, 3.3, 0, 0, Math.PI * 2); ctx.fill();

    // 12) 6種の生き生きとしたコミカル表情！
    ctx.strokeStyle = '#2a1f45';
    ctx.fillStyle = '#2a1f45';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';

    if (mood === 'fever') {
      drawStar(ctx, -7.2, -3.2, 5.4, '#ffb820');
      drawStar(ctx,  7.2, -3.2, 5.4, '#ffb820');
      ctx.fillStyle = '#ff6d9a';
      ctx.beginPath(); ctx.arc(0, 3.2, 4.4, 0, Math.PI); ctx.fill(); ctx.stroke();
    } else if (mood === 'shock') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-7.2, -3.2, 4.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc( 7.2, -3.2, 4.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2a1f45';
      ctx.beginPath(); ctx.arc(-7.2, -3.2, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc( 7.2, -3.2, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff78a4';
      ctx.beginPath(); ctx.ellipse(0, 4.8, 3.1, 4.0, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5ae8ff';
      ctx.beginPath(); ctx.ellipse(18.5, -9, 2.5, 5.0, 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (mood === 'dizzy') {
      for (var s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.arc(s * 7.2, -3.2, 3.8, time * 10, time * 10 + Math.PI * 1.6); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-3.2, 4.5); ctx.quadraticCurveTo(0, 1.8, 3.2, 4.5); ctx.stroke();
      drawStar(ctx, Math.cos(time * 9) * 14, -23, 4.2, '#ffe45c');
    } else if (mood === 'kick') {
      ctx.beginPath(); ctx.moveTo(-11.5, -8.5); ctx.lineTo(-4.5, -6.2); ctx.moveTo(11.5, -8.5); ctx.lineTo(4.5, -6.2); ctx.stroke();
      drawAnimeEye(ctx, -7.2, -2.8, lookX, false);
      drawAnimeEye(ctx,  7.2, -2.8, lookX, false);
      ctx.beginPath(); ctx.moveTo(-3.5, 4.6); ctx.quadraticCurveTo(0, 3.2, 3.5, 4.6); ctx.stroke();
    } else if (mood === 'proud') {
      ctx.beginPath(); ctx.arc(-7.2, -2.2, 3.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc( 7.2, -2.2, 3.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = '#ff6d9a';
      ctx.beginPath(); ctx.arc(0, 3.0, 3.6, 0.08, Math.PI - 0.08); ctx.fill(); ctx.stroke();
      drawStar(ctx, -19, -12, 4.4, '#ffe45c');
      drawStar(ctx,  19, -10, 3.8, '#72f8ff');
    } else {
      // 通常：アニメ調の艶瞳＋ちっちゃいピンク鼻＋かわいい「ω」くち
      drawAnimeEye(ctx, -7.2, -3.2, lookX, isFever);
      drawAnimeEye(ctx,  7.2, -3.2, lookX, isFever);
      ctx.fillStyle = '#ff78a8';
      ctx.beginPath();
      ctx.moveTo(-1.8, 0.6); ctx.lineTo(1.8, 0.6); ctx.lineTo(0, 2.5); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.arc(-2.5, 3.6, 2.5, 0.05, Math.PI - 0.05);
      ctx.arc( 2.5, 3.6, 2.5, 0.05, Math.PI - 0.05);
      ctx.stroke();
    }

    // 13) ピンクの肉球つき前足（元気よくフリッパーを応援！）
    var pawY = (mood === 'kick' || mood === 'fever') ? 4.5 : 13.5;
    var drawPaw = function (px, py) {
      ctx.fillStyle = isTwin ? '#e4fdff' : '#ffffff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(px, py, 4.4, 3.8, px < 0 ? -0.35 : 0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (mood === 'kick' || mood === 'fever' || mood === 'proud') {
        ctx.fillStyle = '#ff96c0';
        ctx.beginPath(); ctx.arc(px, py + 0.4, 1.8, 0, Math.PI * 2); ctx.fill();
      }
    };
    drawPaw(-13.8, pawY);
    drawPaw( 13.8, pawY);

    ctx.restore();
  }

  function drawRabbit(ctx, r, projFn, time, moonCharge, isFever) {
    if (!r) return;
    drawSingleRabbit(ctx, r, r.x, r.z, projFn, time, moonCharge, isFever, false);
    if (r.ability === 'twin') {
      var twinX = -1.8 - r.x;
      drawSingleRabbit(ctx, r, twinX, r.z - 0.8, projFn, time, moonCharge, isFever, true);
    }
  }

  return { drawRabbit: drawRabbit, drawMochi: drawMochi };
}));
