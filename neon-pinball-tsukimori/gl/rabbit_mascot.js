(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonRabbitMascot = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり（仮）— Google Play級・完全オリジナル「コミカル月うさぎ」マスコット描画モジュール
  // ・もちもちほっぺ＋ぴょこぴょこ跳ねる長い耳＋トコトコ走る足＋6種のコミカル表情（happy/kick/shock/fever/dizzy/proud）
  // ・盤面の月見団子アイテムも同時描画（外部画像0・0.25ms/フレーム）

  function drawStar(ctx, x, y, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = (i * Math.PI) / 5 - Math.PI * 0.5;
      var rad = (i % 2 === 0) ? r : r * 0.44;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawMochi(ctx, mochi, projFn, time) {
    if (!mochi || !mochi.active) return;
    var p = projFn(mochi.x, 0.9 + Math.sin(time * 6.0) * 0.25, mochi.z);
    if (!p) return;
    var s = Math.max(0.55, Math.min(1.4, p.s / 24.0));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // 黄金オーラ
    var glow = 0.65 + 0.35 * Math.sin(time * 8.0);
    var grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    grad.addColorStop(0, 'rgba(255, 240, 150, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 210, 80, 0.45)');
    grad.addColorStop(1, 'rgba(255, 200, 50, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 26 * glow, 0, Math.PI * 2);
    ctx.fill();

    // ぷっくり月見団子（3粒ピラミッド）
    var pts = [[-7, 4], [7, 4], [0, -6]];
    for (var i = 0; i < pts.length; i++) {
      ctx.fillStyle = '#fff9e8';
      ctx.strokeStyle = '#ffd45c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pts[i][0], pts[i][1], 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    drawStar(ctx, 11, -11, 5.5, '#ffe866');
    ctx.restore();
  }

  function drawRabbit(ctx, r, projFn, time, moonCharge, isFever) {
    if (!r) return;
    var hopH = Math.sin(r.hop * Math.PI) * 1.9;
    var p = projFn(r.x, 0.5 + hopH, r.z);
    if (!p) return;
    var sc = Math.max(0.65, Math.min(1.45, p.s / 22.0));
    var bob = Math.abs(Math.sin(r.runPhase || 0)) * 4.5;
    var lean = Math.max(-0.22, Math.min(0.22, (r.vx || 0) * 0.032));
    var mood = r.mood || 'happy';

    ctx.save();
    ctx.translate(p.x, p.y - bob * sc);
    ctx.scale(sc, sc);

    // ガラス盤面への柔らかい影
    ctx.fillStyle = 'rgba(0, 10, 30, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 22 + hopH * 5, 19 - hopH * 2, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 「月返し」チャージ中／FEVER中の黄金オーラリング
    if (moonCharge > 0.12 || isFever) {
      var aR = 30 + Math.sin(time * 10) * 3;
      ctx.strokeStyle = isFever ? '#ffe052' : ('rgba(255, 228, 102, ' + (0.35 + moonCharge * 0.65).toFixed(2) + ')');
      ctx.lineWidth = isFever ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, aR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * (isFever ? 1 : moonCharge));
      ctx.stroke();
    }

    ctx.rotate(lean);

    // ぴょこぴょこ跳ねる長い耳（左右）
    var earBounce = (mood === 'shock') ? 0.05 : Math.sin(time * 9 + (r.runPhase || 0)) * 0.18;
    var earL = -0.26 - earBounce + (r.hop * 0.25);
    var earR =  0.26 + earBounce - (r.hop * 0.25);
    var drawEar = function (ox, rot) {
      ctx.save();
      ctx.translate(ox, -15);
      ctx.rotate(rot);
      ctx.fillStyle = '#fff7fb';
      ctx.strokeStyle = '#362c54';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -13, 6.2, 15.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff9ec8';
      ctx.beginPath();
      ctx.ellipse(0, -12, 3.0, 10.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawEar(-9, earL);
    drawEar( 9, earR);

    // トコトコ走る小さな足
    var footOff = Math.sin(r.runPhase || 0) * 5.0;
    ctx.fillStyle = '#fff5fa';
    ctx.strokeStyle = '#362c54';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-9, 17 + footOff * 0.5, 6.0, 4.2, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse( 9, 17 - footOff * 0.5, 6.0, 4.2, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // もちもち丸ボディ（少し下膨れのコミカルフォルム）
    ctx.fillStyle = '#fff9fc';
    ctx.strokeStyle = '#362c54';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 2, 19.5, 17.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 首元の月色スカーフ＆金の鈴
    ctx.fillStyle = '#4ad8ff';
    ctx.beginPath();
    ctx.ellipse(0, 13.5, 11.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe04a';
    ctx.strokeStyle = '#6c4d12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 16, 3.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // ぷっくりピンクほっぺ
    ctx.fillStyle = 'rgba(255, 130, 175, 0.62)';
    ctx.beginPath(); ctx.ellipse(-11.5, 4.5, 4.5, 2.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse( 11.5, 4.5, 4.5, 2.7, 0, 0, Math.PI * 2); ctx.fill();

    // 6種のコミカル表情！
    ctx.strokeStyle = '#2a2244';
    ctx.fillStyle = '#2a2244';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';

    if (mood === 'fever') {
      // キラキラ星目（★ ★）＋満面の笑み
      drawStar(ctx, -7, -2, 5.2, '#ffb820');
      drawStar(ctx,  7, -2, 5.2, '#ffb820');
      ctx.beginPath(); ctx.arc(0, 5, 4.2, 0, Math.PI); ctx.fill();
    } else if (mood === 'shock') {
      // びっくり大目玉＋汗しぶき＋「O」口（ギリギリ一瞬スロー時！）
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-7, -2, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc( 7, -2, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2a2244';
      ctx.beginPath(); ctx.arc(-7, -2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc( 7, -2, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 6.2, 3.2, 4.2, 0, 0, Math.PI * 2); ctx.stroke();
      // コミカル汗ドロップ
      ctx.fillStyle = '#64e8ff';
      ctx.beginPath(); ctx.ellipse(18, -8, 2.6, 5.0, 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (mood === 'dizzy') {
      // ぐるぐる目（@ @）＋頭上に星（ボール直撃バウンド時！）
      for (var s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.arc(s * 7, -2, 3.8, time * 10, time * 10 + Math.PI * 1.6);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-3, 6); ctx.quadraticCurveTo(0, 3, 3, 6); ctx.stroke();
      drawStar(ctx, Math.cos(time * 9) * 14, -22, 4.2, '#ffe45c');
    } else if (mood === 'kick') {
      // 気合いのキリッと眉＋ふんばり口（フリッパー蹴り！）
      ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(-4, -3); ctx.moveTo(11, -6); ctx.lineTo(4, -3); ctx.stroke();
      ctx.beginPath(); ctx.arc(-7, -1, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc( 7, -1, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(4, 6); ctx.stroke();
    } else if (mood === 'proud') {
      // ドヤ笑顔（^ ^）＋キラキラ（月見団子ゲット！）
      ctx.beginPath(); ctx.arc(-7, -1, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc( 7, -1, 3.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 4.2, 3.6, 0.1, Math.PI - 0.1); ctx.stroke();
      drawStar(ctx, -18, -12, 4.5, '#ffe45c');
      drawStar(ctx,  18, -10, 4.0, '#72f8ff');
    } else {
      // 通常：うるうる黒目＋かわいい「ω」くち
      ctx.beginPath(); ctx.arc(-7, -2, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc( 7, -2, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-8, -3.2, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc( 6, -3.2, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.arc(-2.5, 4.5, 2.5, 0.1, Math.PI - 0.1);
      ctx.arc( 2.5, 4.5, 2.5, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }

    // ちょこんと可愛い前足（フリッパーを叩く動き！）
    ctx.fillStyle = '#fff9fc';
    ctx.strokeStyle = '#362c54';
    ctx.lineWidth = 2.0;
    var pawY = mood === 'kick' ? -2 : 7;
    ctx.beginPath(); ctx.arc(-15, pawY, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc( 15, pawY, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.restore();
  }

  return { drawRabbit: drawRabbit, drawMochi: drawMochi };
}));
