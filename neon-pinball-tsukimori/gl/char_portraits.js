(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonTsukimoriPortraits = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり — 商業アプリ品質 Lv.2.5 Live2D風ポートレート＆パーツ自動キャッシュエンジン
  // ・各キャラの繊細な静的パーツ（2段階セル影・落ち影・色トレス線・金属/氷/毛並み質感・リムライト）を
  //   初回のみ2倍解像度オフスクリーンCanvasへ焼き付け（自動キャッシュ）
  // ・毎フレームは高精細キャッシュを drawImage しながら、呼吸・首傾げ・髪/翼/マント遅延揺れ・
  //   まばたき・視線・口パク・全9種の表情差分を60fps超軽量でリアルタイム合成！

  var CACHE = {};
  var CACHE_SCALE = 2; // 2x スーパーサンプリング（フォールバック用）
  var SPRITE_URLS = {
    koro_3d: 'assets/koro_3d_atlas.webp',
    koro_a:  'assets/koro_a.webp',
    koro_b:  'assets/koro_b.webp',
    pin:     'assets/pin.webp',
    luno:    'assets/luno.webp',
    tobari:  'assets/tobari.webp',
    komari:  'assets/komari.webp',
    yakumo:  'assets/yakumo.webp'
  };
  var SPRITES = {};
  var koroStyle = '3d'; // '3d' = 高精細3Dベイク(帯B主力) / 'a' = 3D立体絵 / 'b' = 日本RPGアニメ
  var ATLAS_COLS = 4, ATLAS_ROWS = 4;

  function preloadSprites() {
    if (typeof Image === 'undefined') return;
    for (var k in SPRITE_URLS) {
      if (SPRITES[k]) continue;
      var img = new Image();
      img.decoding = 'async';
      img.src = SPRITE_URLS[k];
      SPRITES[k] = img;
    }
  }
  preloadSprites();

  function setKoroStyle(st) {
    koroStyle = (st === 'a' || st === 'b' || st === '3d') ? st : '3d';
  }
  function getKoroStyle() { return koroStyle; }

  function getCachedPart(key, w, h, ox, oy, drawFn) {
    if (CACHE[key]) return CACHE[key];
    if (typeof document === 'undefined' || !document.createElement) return null;
    var c = document.createElement('canvas');
    c.width = Math.round(w * CACHE_SCALE);
    c.height = Math.round(h * CACHE_SCALE);
    var g = c.getContext('2d');
    if (!g) return null;
    g.scale(CACHE_SCALE, CACHE_SCALE);
    g.translate(ox, oy);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    drawFn(g);
    var entry = { canvas: c, w: w, h: h, ox: ox, oy: oy };
    CACHE[key] = entry;
    return entry;
  }

  function blitPart(ctx, key, w, h, ox, oy, drawFn) {
    var entry = getCachedPart(key, w, h, ox, oy, drawFn);
    if (entry) {
      ctx.drawImage(entry.canvas, -entry.ox, -entry.oy, entry.w, entry.h);
    } else {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      drawFn(ctx);
      ctx.restore();
    }
  }

  function roundRect(ctx, x, y, rw, rh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, r);
    ctx.arcTo(x + rw, y + rh, x, y + rh, r);
    ctx.arcTo(x, y + rh, x, y, r);
    ctx.arcTo(x, y, x + rw, y, r);
    ctx.closePath();
  }

  function drawStar(ctx, x, y, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = (i * Math.PI) / 4;
      var rad = (i % 2 === 0) ? r : r * 0.34;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawSnowflake(ctx, x, y, r, rot, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.6;
    for (var i = 0; i < 6; i++) {
      var a = (i * Math.PI) / 3;
      var ca = Math.cos(a), sa = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(ca * r, sa * r);
      ctx.moveTo(ca * r * 0.62, sa * r * 0.62);
      ctx.lineTo(ca * r * 0.85 - sa * r * 0.22, sa * r * 0.85 + ca * r * 0.22);
      ctx.moveTo(ca * r * 0.62, sa * r * 0.62);
      ctx.lineTo(ca * r * 0.85 + sa * r * 0.22, sa * r * 0.85 - ca * r * 0.22);
      ctx.stroke();
    }
    ctx.restore();
  }

  function isBlinking(time, offset) {
    var cyc = (time + offset) % 3.4;
    return cyc > 3.26 && cyc < 3.37;
  }

  function mouthOpenAmt(talking, typing, time) {
    if (!talking) return 0;
    if (!typing) return 0.14 + 0.08 * Math.sin(time * 4.4);
    return 0.26 + 0.74 * Math.abs(Math.sin(time * 17.8));
  }

  // 商業ソシャゲ品質の宝石多層アニメ瞳（上まつげ2層・下まつげ・白目落ち影・虹彩3段グラデ・星ハイライト・三日月反射）
  function drawJewelEye(ctx, x, y, rx, ry, topCol, midCol, botCol, ink, opt) {
    opt = opt || {};
    if (opt.blink || opt.smile) {
      ctx.strokeStyle = ink; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y + 2.5, rx * 0.96, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(x, y + 4.2, rx * 0.68, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
      return;
    }
    var gx = opt.gx || 0, gy = opt.gy || 0;
    var scaleY = opt.surprised ? 1.14 : (opt.narrow ? 0.72 : 1.0);
    var ery = ry * scaleY;

    // 白目＋上まぶた落ち影
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ery, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(x, y, rx, ery, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(130, 152, 205, 0.28)';
    ctx.fillRect(x - rx - 2, y - ery - 2, rx * 2 + 4, ery * 0.52);

    // 虹彩3段グラデーション
    var ig = ctx.createLinearGradient(x, y - ery * 0.85, x, y + ery * 0.85);
    ig.addColorStop(0, topCol); ig.addColorStop(0.52, midCol); ig.addColorStop(1, botCol);
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.ellipse(x + gx, y + gy + 0.6, rx * 0.76, ery * 0.82, 0, 0, Math.PI * 2); ctx.fill();

    // 虹彩リング＆瞳孔
    ctx.strokeStyle = topCol; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.ellipse(x + gx, y + gy + 0.6, rx * 0.72, ery * 0.78, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#0c1022';
    ctx.beginPath(); ctx.ellipse(x + gx, y + gy + 0.4, rx * (opt.surprised ? 0.28 : 0.36), ery * (opt.surprised ? 0.32 : 0.42), 0, 0, Math.PI * 2); ctx.fill();

    // 下部の宝石三日月反射
    ctx.fillStyle = 'rgba(215, 252, 255, 0.88)';
    ctx.beginPath(); ctx.ellipse(x + gx, y + gy + ery * 0.46, rx * 0.42, ery * 0.19, 0, 0, Math.PI * 2); ctx.fill();

    // ハイライト（excited時は黄金の星！）
    if (opt.star) {
      drawStar(ctx, x + gx, y + gy + 0.4, rx * 0.48, '#fff29a');
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + gx - rx * 0.32, y + gy - ery * 0.34, rx * 0.30, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + gx + rx * 0.34, y + gy - ery * 0.14, rx * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 上まつげ（厚めの太線＋目尻ハネ）＆繊細な下まつげ＋二重ライン
    ctx.strokeStyle = ink; ctx.lineCap = 'round';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(x, y + 0.4, rx * 1.04, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y - 0.8, rx * 1.08, Math.PI * 1.22, Math.PI * 1.78); ctx.stroke(); // 二重
    ctx.strokeStyle = 'rgba(30, 40, 75, 0.45)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(x, y + 0.4, rx * 0.96, Math.PI * 0.16, Math.PI * 0.84); ctx.stroke();
  }

  // ===== 1) 主役・コロ（月空の整備士モモンガ：キャッシュ高精細パーツ＋表情4種＋ギア回転＋銀玉ポーズ） =====
  function drawPortraitKoro(ctx, x, y, sc, time, talking, typing, mood, gesture) {
    var breathe = Math.sin(time * 3.2) * 2.8;
    var hop = talking ? Math.abs(Math.sin(time * 7.2)) * 9.5 : 0;
    var headTilt = Math.sin(time * 2.4) * 0.04 + (mood === 'excited' ? -0.05 : 0);
    var tailAng = Math.sin(time * 3.5 - 0.5) * 0.16 + (talking ? 0.10 : 0);
    var wingFlap = Math.sin(time * (talking ? 9.0 : 3.0)) * (talking ? 0.17 : 0.05);
    var earTwitch = Math.sin(time * 5.0 - 0.3) * 0.08;
    var blink = isBlinking(time, 0.3);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#1d2746';

    ctx.save();
    ctx.translate(x, y + breathe - hop);
    ctx.scale(sc, sc);

    // A) 巨大三日月尻尾（キャッシュ）
    ctx.save();
    ctx.translate(-32, 34);
    ctx.rotate(-0.32 + tailAng);
    blitPart(ctx, 'koro_tail_v3', 110, 145, 72, 124, function (g) {
      var furG = g.createLinearGradient(-56, -112, 18, 12);
      furG.addColorStop(0, '#445e8e'); furG.addColorStop(0.55, '#2b3e64'); furG.addColorStop(1, '#1a2540');
      g.fillStyle = furG; g.strokeStyle = INK; g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(2, 2);
      g.bezierCurveTo(-58, -18, -68, -96, -8, -116);
      g.lineTo(-14, -104); g.lineTo(-2, -108); // 先端毛並みタフト
      g.bezierCurveTo(-24, -76, -14, -34, 20, -10);
      g.closePath(); g.fill(); g.stroke();
      // 内側の輝く黄金三日月グラデ＋リムライト
      var mg = g.createLinearGradient(-48, -102, 8, -14);
      mg.addColorStop(0, '#fff9cc'); mg.addColorStop(0.45, '#ffd966'); mg.addColorStop(1, '#d4881c');
      g.fillStyle = mg;
      g.beginPath();
      g.moveTo(-4, -14);
      g.bezierCurveTo(-46, -28, -52, -88, -10, -104);
      g.bezierCurveTo(-30, -74, -20, -34, 10, -16);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255, 252, 220, 0.85)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-40, -68); g.quadraticCurveTo(-36, -92, -14, -102); g.stroke();
    });
    ctx.restore();

    // B) 左右フリッパー飛膜翼（キャッシュ）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(21, 14);
      ctx.rotate(wingFlap * 0.9 - (gesture === 'cheer' && s === 1 ? 0.42 : 0));
      blitPart(ctx, 'koro_wing_v3', 96, 92, 16, 38, function (g) {
        var wg = g.createLinearGradient(0, -24, 66, 46);
        wg.addColorStop(0, '#2a8b9e'); wg.addColorStop(0.6, '#155c6c'); wg.addColorStop(1, '#0c333e');
        g.fillStyle = wg; g.strokeStyle = INK; g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(0, -10); g.bezierCurveTo(44, -28, 72, 2, 56, 44);
        g.bezierCurveTo(32, 48, 12, 36, 0, 26); g.closePath(); g.fill(); g.stroke();
        // 腕ボーンのダークファー＋ステッチ線
        g.fillStyle = '#2d4268';
        g.beginPath(); g.moveTo(0, -11); g.quadraticCurveTo(36, -22, 62, -4); g.lineTo(57, 4); g.quadraticCurveTo(32, -12, 0, -2); g.closePath(); g.fill(); g.stroke();
        // 黄金フリッパー紋様＋光沢リム
        g.strokeStyle = '#ffdc68'; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(12, 18); g.lineTo(44, 6); g.arc(43, 12, 5.5, -0.8, 1.8); g.closePath(); g.stroke();
        g.fillStyle = '#fff0a8'; g.beginPath(); g.arc(43, 12, 2.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(155, 250, 255, 0.72)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(10, 32); g.quadraticCurveTo(34, 42, 52, 36); g.stroke();
      });
      ctx.restore();
    }

    // C) 胴体・整備士ベスト・革ベルト・工具ポーチ（キャッシュ）＋ライブ回転歯車
    blitPart(ctx, 'koro_body_v3', 100, 110, 50, 16, function (g) {
      var bg = g.createLinearGradient(-34, 0, 34, 78);
      bg.addColorStop(0, '#3a527c'); bg.addColorStop(1, '#1e2c48');
      g.fillStyle = bg; g.strokeStyle = INK; g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(-24, 4); g.bezierCurveTo(-38, 22, -36, 62, -16, 74);
      g.quadraticCurveTo(0, 80, 16, 74);
      g.bezierCurveTo(36, 62, 38, 22, 24, 4); g.closePath(); g.fill(); g.stroke();
      // クリーム色のお腹＋2段階セル影
      g.fillStyle = '#fbf1de';
      g.beginPath(); g.ellipse(0, 42, 22, 31, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e2ccb0';
      g.beginPath(); g.arc(0, 46, 21, 0.16 * Math.PI, 0.84 * Math.PI); g.fill();
      // 首元の落ち影（立体感の決め手！）
      g.fillStyle = 'rgba(28, 42, 74, 0.28)';
      g.beginPath(); g.ellipse(0, 18, 24, 9, 0, 0, Math.PI * 2); g.fill();
      // 斜め革ベルト（ステッチ＋真鍮バックル）
      g.strokeStyle = '#7c421e'; g.lineWidth = 6.2;
      g.beginPath(); g.moveTo(22, 12); g.lineTo(-24, 52); g.stroke();
      g.strokeStyle = '#c4864c'; g.lineWidth = 1.2; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(22, 12); g.lineTo(-24, 52); g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#ffd45e'; g.strokeStyle = '#5c3410'; g.lineWidth = 1.8;
      roundRect(g, -7, 27, 14, 12, 3); g.fill(); g.stroke();
      // 工具ポーチ（銀スパナ＋赤ドライバー覗き）
      g.save(); g.translate(-26, 48); g.rotate(0.18);
      g.fillStyle = '#dde8f6'; g.strokeStyle = INK; g.lineWidth = 1.4;
      roundRect(g, -6, -20, 4.5, 16, 1.5); g.fill(); g.stroke();
      g.fillStyle = '#e84232';
      roundRect(g, 2, -18, 4.2, 14, 1.5); g.fill(); g.stroke();
      g.fillStyle = '#8a4c24'; g.strokeStyle = INK; g.lineWidth = 2.0;
      roundRect(g, -11, -8, 22, 19, 5); g.fill(); g.stroke();
      g.fillStyle = '#a86434'; roundRect(g, -9, -6, 18, 6, 2); g.fill();
      g.restore();
    });
    // ライブ回転する金歯車！
    ctx.save(); ctx.translate(-26, 51); ctx.rotate(time * 2.4);
    ctx.fillStyle = '#ffd862'; ctx.strokeStyle = '#6a4010'; ctx.lineWidth = 1.0;
    for (var gi = 0; gi < 6; gi++) {
      var ga = gi * Math.PI / 3;
      ctx.beginPath(); ctx.arc(Math.cos(ga) * 5.2, Math.sin(ga) * 5.2, 2.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    // D) 2層赤マフラー（ライブの遅延なびき＋布シワ線）
    var sw1 = Math.sin(time * 7.0 - 0.4) * 9, sw2 = Math.sin(time * 7.0 - 1.1) * 12;
    ctx.fillStyle = '#9e1c16'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, 16); ctx.quadraticCurveTo(-48, 28 + sw2 * 0.5, -62, 54 + sw2);
    ctx.lineTo(-42, 58 + sw2 * 0.7); ctx.quadraticCurveTo(-28, 34, -8, 20); ctx.closePath(); ctx.fill(); ctx.stroke();
    var scG = ctx.createLinearGradient(-56, 10, 20, 48);
    scG.addColorStop(0, '#ff6448'); scG.addColorStop(0.55, '#e63a28'); scG.addColorStop(1, '#a61c16');
    ctx.fillStyle = scG;
    ctx.beginPath();
    ctx.moveTo(-18, 12); ctx.quadraticCurveTo(-44, 20 + sw1 * 0.5, -56, 44 + sw1);
    ctx.lineTo(-34, 48 + sw1 * 0.7); ctx.quadraticCurveTo(-24, 28, -8, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-29, 3); ctx.quadraticCurveTo(0, 20, 29, 3);
    ctx.lineTo(25, 19); ctx.quadraticCurveTo(0, 31, -25, 19); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 220, 190, 0.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-20, 13); ctx.quadraticCurveTo(0, 22, 20, 13); ctx.stroke();

    // E) 頭部ブロック（首傾げ連動：動く丸耳＋キャッシュ頭・ゴーグル＋ライブ表情！）
    ctx.save();
    ctx.translate(0, -16);
    ctx.rotate(headTilt);

    // 動く大きな丸耳（毛並みギザ＋右耳黄金フープピアス）
    for (var es = -1; es <= 1; es += 2) {
      ctx.save();
      ctx.translate(es * 29, -20);
      ctx.rotate(es * (0.35 + earTwitch));
      ctx.fillStyle = '#2f456c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, -14, 16.5, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      var eg = ctx.createLinearGradient(0, -30, 0, 2);
      eg.addColorStop(0, '#ffe0d4'); eg.addColorStop(1, '#e69488');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.ellipse(0, -13, 9, 15, 0, 0, Math.PI * 2); ctx.fill();
      if (es > 0) {
        ctx.strokeStyle = '#ffd862'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(13, -6, 5.6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    // キャッシュされた頭輪郭・頬ふさ毛・整備士ゴーグル！
    blitPart(ctx, 'koro_head_v3', 114, 96, 57, 56, function (g) {
      var hBg = g.createLinearGradient(0, -44, 0, 26);
      hBg.addColorStop(0, '#3a537e'); hBg.addColorStop(1, '#253658');
      g.fillStyle = hBg; g.strokeStyle = INK; g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(0, -40);
      g.bezierCurveTo(26, -40, 40, -24, 38, -6);
      g.lineTo(47, -1); g.lineTo(39, 4); g.lineTo(44, 9); g.lineTo(35, 11);
      g.bezierCurveTo(31, 22, 18, 26, 0, 26);
      g.bezierCurveTo(-18, 26, -31, 22, -35, 11);
      g.lineTo(-44, 9); g.lineTo(-39, 4); g.lineTo(-47, -1); g.lineTo(-38, -6);
      g.bezierCurveTo(-40, -24, -26, -40, 0, -40); g.closePath(); g.fill(); g.stroke();
      // クリーム色の顔＋柔らかな陰影
      g.fillStyle = '#fcf2df';
      g.beginPath(); g.ellipse(0, 1, 31.5, 23.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(225, 198, 165, 0.45)';
      g.beginPath(); g.arc(0, 4, 29, 0.14 * Math.PI, 0.86 * Math.PI); g.fill();
      // 額のダークマスク＆3本毛束タフト
      g.fillStyle = '#2f456c';
      g.beginPath();
      g.moveTo(-29, -16); g.quadraticCurveTo(-14, -22, -5, -13); g.lineTo(0, -7);
      g.lineTo(5, -13); g.quadraticCurveTo(14, -22, 29, -16);
      g.quadraticCurveTo(18, -34, 0, -34); g.quadraticCurveTo(-18, -34, -29, -16); g.closePath(); g.fill();
      // 真鍮二重整備士ゴーグル（革バンド＋金属ハイライト＋斜め反射ガラス）
      g.fillStyle = '#844824'; g.strokeStyle = INK; g.lineWidth = 2.2;
      roundRect(g, -37, -36, 74, 13, 6); g.fill(); g.stroke();
      for (var gs = -1; gs <= 1; gs += 2) {
        var gx = gs * 14.8, gy = -30;
        var brG = g.createLinearGradient(gx - 12, gy - 12, gx + 12, gy + 12);
        brG.addColorStop(0, '#fff0a4'); brG.addColorStop(0.5, '#f0b630'); brG.addColorStop(1, '#9c6212');
        g.fillStyle = brG; g.strokeStyle = INK; g.lineWidth = 2.2;
        g.beginPath(); g.arc(gx, gy, 13, 0, Math.PI * 2); g.fill(); g.stroke();
        var lg = g.createLinearGradient(gx - 8, gy - 8, gx + 8, gy + 8);
        lg.addColorStop(0, '#f4fcff'); lg.addColorStop(0.5, '#72e6ff'); lg.addColorStop(1, '#226898');
        g.fillStyle = lg; g.strokeStyle = '#7e4e10'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(gx, gy, 8.8, 0, Math.PI * 2); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(gx - 4.8, gy + 3.6); g.lineTo(gx + 3.8, gy - 4.8); g.stroke();
      }
      // 頭頂の月光リムライト
      g.strokeStyle = 'rgba(170, 240, 255, 0.55)'; g.lineWidth = 1.8;
      g.beginPath(); g.arc(0, -8, 36, Math.PI * 1.25, Math.PI * 1.75); g.stroke();
    });

    // ライブ表情パーツ（宝石瞳・眉・チーク・八重歯口パク）
    var eyeOpt = {
      blink: blink,
      smile: mood === 'happy',
      star: mood === 'excited',
      surprised: mood === 'surprised',
      gx: talking ? 0.9 : 0
    };
    for (var ps = -1; ps <= 1; ps += 2) {
      drawJewelEye(ctx, ps * 14, -4, 7.2, 8.6, '#1c3272', '#3494e8', '#78f8ff', INK, eyeOpt);
      // 表情ごとの眉
      ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      if (mood === 'determined') {
        ctx.beginPath(); ctx.moveTo(ps * 22, -16); ctx.lineTo(ps * 8, -12.5); ctx.stroke();
      } else if (mood === 'surprised') {
        ctx.beginPath(); ctx.arc(ps * 14, -15, 6.5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(ps * 21, -15); ctx.quadraticCurveTo(ps * 14, -17.5, ps * 8, -14.5); ctx.stroke();
      }
      // ぷっくりチーク
      var cg = ctx.createRadialGradient(ps * 22, 5, 1, ps * 22, 5, 8);
      cg.addColorStop(0, 'rgba(255, 126, 120, 0.55)'); cg.addColorStop(1, 'rgba(255, 126, 120, 0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(ps * 22, 5, 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#c83428'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(19, 5); ctx.lineTo(25, 3); ctx.moveTo(20, 8); ctx.lineTo(26, 6); ctx.stroke();

    // 小さな鼻＆口パク（八重歯付き！）
    ctx.fillStyle = '#e86878';
    ctx.beginPath(); ctx.moveTo(-3.2, 2); ctx.lineTo(3.2, 2); ctx.lineTo(0, 5.4); ctx.closePath(); ctx.fill();
    if (mouth > 0.15) {
      ctx.fillStyle = '#c93a54'; ctx.strokeStyle = INK; ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.ellipse(0, 11.5, 7.2, 2.5 + mouth * 6.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff8a9c';
      ctx.beginPath(); ctx.ellipse(0, 13.5 + mouth * 2.5, 4.8, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(-4.5, 8.6); ctx.lineTo(-1.8, 8.6); ctx.lineTo(-3.1, 11.8); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-6.5, 9.5); ctx.quadraticCurveTo(0, 13.5, 6.5, 9.5); ctx.stroke();
    }
    ctx.restore(); // end head

    // F) ライブ腕＆輝くクローム銀玉（ガッツポーズ！）
    var raiseY = (gesture === 'cheer' && talking) ? (-18 - Math.abs(Math.sin(time * 9)) * 10) : 16;
    ctx.fillStyle = '#2f456c'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(-22, 32, 10, 12, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(26, raiseY, 10, 13, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 鏡面クローム銀玉（環境反射つき！）
    var ballG = ctx.createRadialGradient(22, raiseY - 12, 1.5, 26, raiseY - 8, 14);
    ballG.addColorStop(0, '#ffffff'); ballG.addColorStop(0.38, '#d8f4ff'); ballG.addColorStop(0.76, '#628ab8'); ballG.addColorStop(1, '#263a5c');
    ctx.fillStyle = ballG; ctx.strokeStyle = INK; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.arc(26, raiseY - 8, 13.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 240, 170, 0.55)';
    ctx.beginPath(); ctx.ellipse(30, raiseY - 2, 4.5, 2.2, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ===== 2) ピン（灯火ホタルの妖精：ステンドグラス4枚羽＋金糸ケープ＋アンティーク炎ランタン） =====
  function drawPortraitPin(ctx, x, y, sc, time, talking, typing, mood) {
    var hover = Math.sin(time * 5.0) * 7.5 - (talking ? Math.abs(Math.sin(time * 9.0)) * 9 : 0);
    var wingAng = Math.sin(time * 25) * 0.42;
    var blink = isBlinking(time, 1.1);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#2b200e';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 4枚のステンドグラス妖精羽（キャッシュ）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(10, -8);
      ctx.rotate(-0.18 + wingAng);
      blitPart(ctx, 'pin_wing_v3', 84, 72, 10, 36, function (g) {
        var wg = g.createLinearGradient(0, -28, 66, 22);
        wg.addColorStop(0, 'rgba(225, 254, 255, 0.85)'); wg.addColorStop(0.55, 'rgba(130, 232, 255, 0.55)'); wg.addColorStop(1, 'rgba(255, 232, 140, 0.72)');
        g.fillStyle = wg; g.strokeStyle = '#d4faff'; g.lineWidth = 2.0;
        g.beginPath(); g.ellipse(32, -14, 34, 15, -0.32, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(24, 9, 24, 11, 0.25, 0, Math.PI * 2); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(255, 255, 255, 0.72)'; g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(4, -8); g.lineTo(54, -24); g.moveTo(24, -14); g.lineTo(44, -6);
        g.moveTo(4, 4); g.lineTo(40, 14); g.stroke();
      });
      ctx.restore();
    }

    // 暖色ホタル発光オーラ
    var glow = ctx.createRadialGradient(0, 32, 4, 0, 32, 58);
    glow.addColorStop(0, 'rgba(255, 242, 145, 0.90)'); glow.addColorStop(1, 'rgba(255, 200, 50, 0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 32, 58, 0, Math.PI * 2); ctx.fill();

    // 胴体・金刺繍夜空ケープ・リボン・髪・顔ベース（キャッシュ）
    blitPart(ctx, 'pin_body_v3', 90, 120, 45, 58, function (g) {
      g.fillStyle = '#fff3c4'; g.strokeStyle = INK; g.lineWidth = 2.4;
      g.beginPath(); g.ellipse(0, 24, 21, 25, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      var capG = g.createLinearGradient(0, 4, 0, 44);
      capG.addColorStop(0, '#446eb4'); capG.addColorStop(0.6, '#264478'); capG.addColorStop(1, '#16284c');
      g.fillStyle = capG;
      g.beginPath(); g.moveTo(-25, 4); g.quadraticCurveTo(0, 18, 25, 4); g.lineTo(32, 34); g.quadraticCurveTo(0, 45, -32, 34); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#ffe47c'; g.lineWidth = 2.0;
      g.beginPath(); g.moveTo(-29, 30); g.quadraticCurveTo(0, 40, 29, 30); g.stroke();
      // 胸元の赤いリボン
      g.fillStyle = '#f05060'; g.strokeStyle = INK; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(0, 12); g.lineTo(-10, 7); g.lineTo(-10, 17); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, 12); g.lineTo(10, 7); g.lineTo(10, 17); g.closePath(); g.fill(); g.stroke();
      // 顔＆ふわりブロンドボブ＋天使の輪ハイライト
      g.fillStyle = '#fff5e0'; g.strokeStyle = INK; g.lineWidth = 2.4;
      g.beginPath(); g.arc(0, -18, 29, 0, Math.PI * 2); g.fill(); g.stroke();
      var hg = g.createLinearGradient(0, -48, 0, -10);
      hg.addColorStop(0, '#fff29e'); hg.addColorStop(1, '#e6b234');
      g.fillStyle = hg;
      g.beginPath();
      g.arc(0, -23, 30, Math.PI * 1.02, Math.PI * 1.98);
      g.lineTo(24, -12); g.lineTo(15, -24); g.lineTo(6, -16); g.lineTo(0, -28); g.lineTo(-6, -16); g.lineTo(-15, -24); g.lineTo(-24, -12);
      g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255, 255, 255, 0.78)'; g.lineWidth = 2.6;
      g.beginPath(); g.arc(0, -25, 22, Math.PI * 1.24, Math.PI * 1.76); g.stroke();
    });

    // 揺れる光触角
    for (var as = -1; as <= 1; as += 2) {
      var aw = Math.sin(time * 7 + as) * 5.5;
      ctx.strokeStyle = '#ffe47c'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(as * 10, -42); ctx.quadraticCurveTo(as * 24, -66 + aw, as * 33, -58 + aw); ctx.stroke();
      drawStar(ctx, as * 33, -58 + aw, 8.5, '#fff6b8');
    }

    // ウルウル宝石瞳＋困り/嬉し眉＋口パク
    for (var ps = -1; ps <= 1; ps += 2) {
      drawJewelEye(ctx, ps * 11.5, -16, 6.4, 7.6, '#6e3c08', '#d89820', '#fff08a', INK, {
        blink: blink, surprised: mood === 'surprised', gx: Math.sin(time * 2.5) * 0.8
      });
      ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      if (mood === 'surprised') {
        ctx.beginPath(); ctx.moveTo(ps * 17, -25); ctx.lineTo(ps * 7, -28); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 145, 130, 0.48)';
      ctx.beginPath(); ctx.ellipse(ps * 17.5, -8, 5.0, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e05a68'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, -3.5, 4.8, 1.8 + mouth * 5.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // アンティーク真鍮ランタン（揺れ＆揺らめく青い芯と黄金炎！）
    var lx = -35, ly = 14 + Math.sin(time * 9) * (talking ? 9 : 3);
    ctx.strokeStyle = '#ffe47c'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-18, 12); ctx.lineTo(lx, ly - 14); ctx.stroke();
    var lg2 = ctx.createRadialGradient(lx, ly + 2, 2, lx, ly + 2, 30);
    lg2.addColorStop(0, 'rgba(255, 244, 155, 0.82)'); lg2.addColorStop(1, 'rgba(255, 200, 60, 0)');
    ctx.fillStyle = lg2; ctx.beginPath(); ctx.arc(lx, ly + 2, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff4b8'; ctx.strokeStyle = '#8c5c12'; ctx.lineWidth = 2.2;
    roundRect(ctx, lx - 10.5, ly - 10, 21, 24, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d89c28'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    roundRect(ctx, lx - 13, ly - 14.5, 26, 5.5, 2); ctx.fill(); ctx.stroke();
    roundRect(ctx, lx - 13, ly + 12, 26, 5.5, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(lx, ly + 2 + Math.sin(time * 16) * 1.5, 4.4, 6.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7ef8ff';
    ctx.beginPath(); ctx.arc(lx, ly + 4, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ===== 3) ルノ（誇り高き蒼白のライバル月鳥：3段羽弁マント＋貴族ベスト＆ジャボタイ＋宝石三日月冠） =====
  function drawPortraitLuno(ctx, x, y, sc, time, talking, typing, mood) {
    var bob = Math.sin(time * 3.0) * 3.8 - (talking ? Math.abs(Math.sin(time * 6.4)) * 7 : 0);
    var headTilt = Math.sin(time * 2.4) * 0.055 + (talking ? -0.07 : 0);
    var spread = talking ? 0.25 + 0.09 * Math.sin(time * 7) : 0;
    var plumeSway = Math.sin(time * 4.2 - 0.6) * 0.12;
    var blink = isBlinking(time, 2.0);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#122240';

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(sc, sc);

    // 3段羽弁の蒼白マント翼（キャッシュ）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(15, 10);
      ctx.rotate(-0.18 - spread);
      blitPart(ctx, 'luno_wing_v3', 98, 102, 12, 42, function (g) {
        var wg = g.createLinearGradient(0, -28, 76, 50);
        wg.addColorStop(0, '#eefaff'); wg.addColorStop(0.45, '#78bcf2'); wg.addColorStop(1, '#204e8a');
        g.fillStyle = wg; g.strokeStyle = INK; g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(0, -14); g.lineTo(74, -28); g.lineTo(60, -4); g.lineTo(70, 12); g.lineTo(50, 24); g.lineTo(56, 40); g.lineTo(24, 48); g.lineTo(0, 32);
        g.closePath(); g.fill(); g.stroke();
        // 繊細な羽軸と銀縁リムライト
        g.strokeStyle = 'rgba(255, 255, 255, 0.85)'; g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(8, -8); g.lineTo(66, -22);
        g.moveTo(10, 6); g.lineTo(58, 10);
        g.moveTo(10, 18); g.lineTo(48, 34); g.stroke();
      });
      ctx.restore();
    }

    // 貴族風立ち襟ベスト＋白いジャボタイ＋三日月ブローチ（キャッシュ）
    blitPart(ctx, 'luno_body_v3', 84, 96, 42, 14, function (g) {
      g.fillStyle = '#f2fbff'; g.strokeStyle = INK; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(0, 32, 28, 42, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      var vg = g.createLinearGradient(0, 2, 0, 66);
      vg.addColorStop(0, '#3266aa'); vg.addColorStop(0.55, '#1d4074'); vg.addColorStop(1, '#102446');
      g.fillStyle = vg;
      g.beginPath(); g.moveTo(-28, 4); g.lineTo(-10, 18); g.lineTo(0, 32); g.lineTo(10, 18); g.lineTo(28, 4); g.lineTo(22, 62); g.lineTo(-22, 62); g.closePath(); g.fill(); g.stroke();
      // 白いレース・ジャボタイ
      g.fillStyle = '#ffffff'; g.strokeStyle = '#7ca4cc'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(-10, 8); g.lineTo(10, 8); g.lineTo(7, 28); g.lineTo(0, 34); g.lineTo(-7, 28); g.closePath(); g.fill(); g.stroke();
      // 金縁ラペル＆ボタン
      g.strokeStyle = '#ffe47c'; g.lineWidth = 2.0;
      g.beginPath(); g.moveTo(-27, 6); g.lineTo(0, 34); g.lineTo(27, 6); g.stroke();
      g.fillStyle = '#ffe47c'; g.strokeStyle = INK; g.lineWidth = 1.6;
      g.beginPath(); g.arc(0, 22, 8.2, 0.3, Math.PI * 1.8); g.fill(); g.stroke();
      g.fillStyle = '#72f6ff'; g.beginPath(); g.arc(-1, 22, 2.8, 0, Math.PI * 2); g.fill();
    });

    // 頭部（独立揺れ飾り羽＋キャッシュ頭・三日月冠＋シャープな黄金宝石瞳）
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(headTilt);
    for (var fs = -1; fs <= 1; fs += 2) {
      ctx.save();
      ctx.translate(fs * 16, -20);
      ctx.rotate(fs * plumeSway);
      var pg = ctx.createLinearGradient(0, 0, fs * 36, -32);
      pg.addColorStop(0, '#62a8e8'); pg.addColorStop(1, '#265696');
      ctx.fillStyle = pg; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(fs * 38, -30); ctx.lineTo(fs * 22, -4); ctx.lineTo(fs * 32, -8); ctx.lineTo(fs * 15, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    blitPart(ctx, 'luno_head_v3', 84, 88, 42, 48, function (g) {
      var hg = g.createLinearGradient(0, -30, 0, 30);
      hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, '#d8eefc');
      g.fillStyle = hg; g.strokeStyle = INK; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(0, 0, 32, 29, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // 額の蒼い羽模様＋黄金三日月冠＋宝石
      g.fillStyle = '#3b78bc';
      g.beginPath(); g.moveTo(-26, -16); g.quadraticCurveTo(0, -28, 26, -16); g.quadraticCurveTo(0, -8, -26, -16); g.closePath(); g.fill();
      var cg = g.createLinearGradient(-12, -40, 12, -16);
      cg.addColorStop(0, '#fff6b8'); cg.addColorStop(1, '#d8921c');
      g.fillStyle = cg; g.strokeStyle = INK; g.lineWidth = 2.0;
      g.beginPath(); g.arc(0, -28, 14, 0.25 * Math.PI, 0.75 * Math.PI, true); g.quadraticCurveTo(0, -14, 11, -19); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#6cf6ff'; g.beginPath(); g.arc(0, -25, 4.0, 0, Math.PI * 2); g.fill();
    });

    for (var es = -1; es <= 1; es += 2) {
      drawJewelEye(ctx, es * 13, -1, 7.0, 5.8, '#8a4806', '#e8a218', '#fff48a', INK, {
        blink: blink, smile: mood === 'happy', narrow: mood === 'smug' || mood === 'serious', gx: -0.9
      });
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      var browLift = (mood === 'smug' && es === -1) ? -3 : 0;
      ctx.beginPath(); ctx.moveTo(es * 22, -10 + browLift); ctx.lineTo(es * 6, -6.5); ctx.stroke();
    }
    ctx.fillStyle = '#f5b836'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(-7, 7); ctx.lineTo(7, 7); ctx.lineTo(0, 17); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (mouth > 0.2) {
      ctx.fillStyle = '#c84256';
      ctx.beginPath(); ctx.ellipse(0, 15, 4.5, 2 + mouth * 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  // ===== 4) トバリ（黒曜石の聖域守護騎士：多面体ファセット鎧＆仮面＋浮遊水晶＋重厚2層マント） =====
  function drawPortraitTobari(ctx, x, y, sc, time, talking) {
    var pulse = 0.65 + 0.35 * Math.sin(time * (talking ? 8 : 3));
    var floatY = Math.sin(time * 2.5) * 4;
    var capeSway = Math.sin(time * 3.2 - 0.5) * 7;

    ctx.save();
    ctx.translate(x, y + floatY);
    ctx.scale(sc, sc);

    // 揺れる2層マント
    var mG = ctx.createLinearGradient(0, 0, 0, 78);
    mG.addColorStop(0, '#2a1c4c'); mG.addColorStop(1, '#0e0a1e');
    ctx.fillStyle = mG; ctx.strokeStyle = '#9c72e0'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-48, 2); ctx.quadraticCurveTo(-64 + capeSway, 42, -58 + capeSway, 78);
    ctx.lineTo(58 + capeSway, 78); ctx.quadraticCurveTo(64 + capeSway, 42, 48, 2); ctx.closePath(); ctx.fill(); ctx.stroke();

    // ファセット浮遊黒曜クリスタル肩甲
    for (var s = -1; s <= 1; s += 2) {
      var cy = -10 + Math.sin(time * 4 + s) * 6.5;
      var cg = ctx.createLinearGradient(s * 34, cy - 28, s * 68, cy + 28);
      cg.addColorStop(0, '#624896'); cg.addColorStop(0.5, '#2b1e4a'); cg.addColorStop(1, '#120c24');
      ctx.fillStyle = cg; ctx.strokeStyle = '#deb2ff'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(s * 48, cy - 30); ctx.lineTo(s * 70, cy); ctx.lineTo(s * 48, cy + 30); ctx.lineTo(s * 34, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath(); ctx.moveTo(s * 48, cy - 30); ctx.lineTo(s * 70, cy); ctx.lineTo(s * 48, cy); ctx.closePath(); ctx.fill();
    }

    // 重厚アーマー・腕組みガントレット・古代ルーン仮面（キャッシュ）
    blitPart(ctx, 'tobari_armor_v3', 124, 160, 62, 76, function (g) {
      var ag = g.createLinearGradient(-46, 0, 46, 74);
      ag.addColorStop(0, '#3a3060'); ag.addColorStop(0.5, '#201a38'); ag.addColorStop(1, '#100d20');
      g.fillStyle = ag; g.strokeStyle = '#080a16'; g.lineWidth = 2.8;
      g.beginPath(); g.moveTo(-46, 0); g.lineTo(46, 0); g.lineTo(54, 74); g.lineTo(-54, 74); g.closePath(); g.fill(); g.stroke();
      // 胸の黄金月紋章
      g.strokeStyle = '#ffe27a'; g.lineWidth = 2.0;
      g.beginPath(); g.arc(0, 14, 9, 0.3, Math.PI * 1.8); g.stroke();
      // リベット＆金縁付き腕組みガントレット
      g.fillStyle = '#3c3262'; g.strokeStyle = '#c498ff'; g.lineWidth = 2.2;
      roundRect(g, -44, 24, 88, 25, 11); g.fill(); g.stroke();
      g.strokeStyle = '#ffe27a'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(-36, 36); g.lineTo(36, 36); g.stroke();
      g.fillStyle = '#ffe896';
      for (var ri = -28; ri <= 28; ri += 28) { g.beginPath(); g.arc(ri, 36, 2.8, 0, Math.PI * 2); g.fill(); }
      // 多面体黒曜仮面（左右ファセット明暗）
      g.fillStyle = '#241d3c'; g.strokeStyle = '#e0b4ff'; g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(0, -68); g.lineTo(36, -40); g.lineTo(29, 6); g.lineTo(0, 22); g.lineTo(-29, 6); g.lineTo(-36, -40);
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255, 255, 255, 0.11)';
      g.beginPath(); g.moveTo(0, -68); g.lineTo(36, -40); g.lineTo(29, 6); g.lineTo(0, 22); g.closePath(); g.fill();
    });

    // ライブ発光ルーン＆双眸
    ctx.fillStyle = 'rgba(115, 250, 255, ' + pulse.toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(-12.5, -22, 9.0, 4.0, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12.5, -22, 9.0, 4.0, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(222, 174, 255, ' + pulse.toFixed(2) + ')'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(0, -34); ctx.moveTo(-12, -4); ctx.lineTo(0, 8); ctx.lineTo(12, -4); ctx.stroke();
    ctx.restore();
  }

  // ===== 5) コマリ（氷風の美少女精霊：多層独立揺れ銀青ヘア＋氷レースドレス＋宝石青瞳＋結晶ティアラ） =====
  function drawPortraitKomari(ctx, x, y, sc, time, talking, typing, mood) {
    var hover = Math.sin(time * 3.5) * 6.5;
    var swL = Math.sin(time * 4.0 - 0.3) * 8, swC = Math.sin(time * 4.0 - 0.8) * 5, swR = Math.sin(time * 4.0 - 1.3) * 8;
    var headTilt = Math.sin(time * 2.6) * 0.045;
    var blink = isBlinking(time, 0.8);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#193556';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 3房独立揺れの銀青ロングヘア（毛先グラデ透過感）
    var hg = ctx.createLinearGradient(0, -48, 0, 72);
    hg.addColorStop(0, '#c8f6ff'); hg.addColorStop(0.5, '#6cc8f5'); hg.addColorStop(1, '#2864a8');
    ctx.fillStyle = hg; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-26, -24); ctx.quadraticCurveTo(-56 + swL, 18, -46 + swL, 70); ctx.lineTo(-14 + swC, 64); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(26, -24); ctx.quadraticCurveTo(56 + swR, 18, 46 + swR, 70); ctx.lineTo(14 + swC, 64); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-22, -20); ctx.lineTo(22, -20); ctx.lineTo(30 + swC, 68); ctx.lineTo(-30 + swC, 68); ctx.closePath(); ctx.fill(); ctx.stroke();

    // 結晶レース付きオーガンジー氷ドレス（キャッシュ）
    blitPart(ctx, 'komari_dress_v3', 104, 80, 52, 8, function (g) {
      var dg = g.createLinearGradient(0, 4, 0, 68);
      dg.addColorStop(0, 'rgba(225, 252, 255, 0.94)'); dg.addColorStop(0.55, 'rgba(130, 224, 255, 0.82)'); dg.addColorStop(1, 'rgba(66, 152, 228, 0.88)');
      g.fillStyle = dg; g.strokeStyle = '#eefcff'; g.lineWidth = 2.0;
      g.beginPath(); g.moveTo(-22, 6); g.lineTo(22, 6); g.lineTo(46, 66); g.quadraticCurveTo(0, 74, -46, 66); g.closePath(); g.fill(); g.stroke();
      // リボン＆氷晶ブローチ＆レース裾
      g.fillStyle = '#3878c4'; g.strokeStyle = INK; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(0, 14); g.lineTo(-14, 9); g.lineTo(-12, 20); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, 14); g.lineTo(14, 9); g.lineTo(12, 20); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#aaf4ff'; g.beginPath(); g.arc(0, 14, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(-38, 56); g.quadraticCurveTo(0, 65, 38, 56); g.stroke();
    });

    // 頭部（姫カット＋天使の輪＋雪結晶ティアラ＋宝石青瞳）
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(headTilt);
    blitPart(ctx, 'komari_head_v3', 92, 92, 46, 46, function (g) {
      g.fillStyle = '#fbfdff'; g.strokeStyle = INK; g.lineWidth = 2.2;
      g.beginPath(); g.ellipse(0, 0, 26.5, 29, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // 繊細な前髪束＆サイド姫カット
      var fg = g.createLinearGradient(0, -34, 0, 14);
      fg.addColorStop(0, '#c6f6ff'); fg.addColorStop(1, '#78d4fa');
      g.fillStyle = fg;
      g.beginPath();
      g.arc(0, -8, 29, Math.PI * 1.02, Math.PI * 1.98);
      g.lineTo(31, 18); g.lineTo(22, 16); g.lineTo(20, -4); g.lineTo(12, 4); g.lineTo(6, -8); g.lineTo(0, 2); g.lineTo(-6, -8); g.lineTo(-12, 4); g.lineTo(-20, -4); g.lineTo(-22, 16); g.lineTo(-31, 18);
      g.closePath(); g.fill(); g.stroke();
      // 天使の輪ハイライト
      g.strokeStyle = 'rgba(255, 255, 255, 0.85)'; g.lineWidth = 2.8;
      g.beginPath(); g.arc(0, -10, 22, Math.PI * 1.24, Math.PI * 1.76); g.stroke();
    });
    // 回転する雪の結晶髪飾り！
    drawSnowflake(ctx, 23, -27, 11.5, time * 0.7, '#ffffff');
    drawSnowflake(ctx, -22, -24, 7.5, -time * 0.5, '#ccf8ff');

    // 宝石青の多層アニメ瞳（tease時は可愛いウィンク！）
    for (var ps = -1; ps <= 1; ps += 2) {
      var winkRight = (mood === 'tease' && ps === 1);
      drawJewelEye(ctx, ps * 10.5, 2, 5.8, 7.0, '#103472', '#2878d0', '#8ef4ff', INK, {
        blink: blink, smile: winkRight || talking, gx: 0
      });
      var bc = ctx.createRadialGradient(ps * 16, 10, 1, ps * 16, 10, 6.5);
      bc.addColorStop(0, 'rgba(255, 145, 178, 0.52)'); bc.addColorStop(1, 'rgba(255, 145, 178, 0)');
      ctx.fillStyle = bc; ctx.beginPath(); ctx.arc(ps * 16, 10, 6.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e06884';
    ctx.beginPath(); ctx.ellipse(0, 14, 4.2, 1.5 + mouth * 4.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 口元に添える可愛い手＋公転する多面体クリスタルオーブ
    ctx.fillStyle = '#fbfdff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(10, 5 + Math.sin(time * 8) * (talking ? 3 : 0), 8.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var ox = Math.cos(time * 2.6) * 56, oy = Math.sin(time * 2.6) * 18;
    ctx.fillStyle = '#dcfaff'; ctx.strokeStyle = '#52c4f0'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(ox, oy - 11); ctx.lineTo(ox + 8.5, oy); ctx.lineTo(ox, oy + 11); ctx.lineTo(ox - 8.5, oy); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ===== 6) ヤクモ（日食の冠・大ボス月王：二重回転日食コロナ＋星雲金糸マント＋3分割装飾冠＆真紅核） =====
  function drawPortraitYakumo(ctx, x, y, sc, time, talking, mood) {
    var hover = Math.sin(time * 2.3) * 5;
    var calm = mood === 'calm';
    var split = calm ? 4 : (10 + Math.sin(time * 4.5) * 6);
    var mw = Math.sin(time * 3.6 - 0.4) * 9;
    var INK = '#12050a';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 二重回転の日食コロナ＆太陽プロミネンス弧
    var cg = ctx.createRadialGradient(0, -24, 18, 0, -24, 88);
    cg.addColorStop(0, calm ? 'rgba(255, 240, 155, 0.90)' : 'rgba(255, 98, 66, 0.88)');
    cg.addColorStop(0.52, calm ? 'rgba(255, 198, 72, 0.30)' : 'rgba(186, 24, 62, 0.32)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -24, 88, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = calm ? 'rgba(255,236,145,0.72)' : 'rgba(255,148,96,0.72)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -24, 58, time * 1.4, time * 1.4 + Math.PI * 1.35); ctx.stroke();
    ctx.strokeStyle = calm ? 'rgba(130,242,255,0.55)' : 'rgba(255,210,110,0.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, -24, 68, -time * 1.1, -time * 1.1 + Math.PI * 0.9); ctx.stroke();

    // 暗黒星雲王マント（金糸幾何学刺繍＆星粒）
    var mg = ctx.createLinearGradient(0, -8, 0, 78);
    mg.addColorStop(0, '#3a102a'); mg.addColorStop(0.55, '#1c0818'); mg.addColorStop(1, '#0d040c');
    ctx.fillStyle = mg; ctx.strokeStyle = calm ? '#ffe47c' : '#ff6c56'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-40, -6); ctx.quadraticCurveTo(-70 - mw, 32, -60, 78);
    ctx.lineTo(60, 78); ctx.quadraticCurveTo(70 + mw, 32, 40, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 218, 108, 0.62)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-30, 10); ctx.lineTo(0, 44); ctx.lineTo(30, 10); ctx.moveTo(-18, 42); ctx.lineTo(0, 62); ctx.lineTo(18, 42); ctx.stroke();

    // 3分割浮遊黄金冠（立体グラデ＋真紅ダイヤ核）
    var crG = ctx.createLinearGradient(0, -94, 0, -44);
    crG.addColorStop(0, '#fff8c4'); crG.addColorStop(0.55, '#f5c038'); crG.addColorStop(1, '#9c5e10');
    ctx.fillStyle = crG; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-14 - split, -54); ctx.lineTo(-38 - split, -82); ctx.lineTo(-26 - split, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14 + split, -54); ctx.lineTo(38 + split, -82); ctx.lineTo(26 + split, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -58 - split * 0.5); ctx.lineTo(0, -94 - split * 0.5); ctx.lineTo(12, -58 - split * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = calm ? '#7ef8ff' : '#ff3252';
    ctx.beginPath(); ctx.moveTo(0, -80 - split * 0.5); ctx.lineTo(6, -69 - split * 0.5); ctx.lineTo(0, -58 - split * 0.5); ctx.lineTo(-6, -69 - split * 0.5); ctx.closePath(); ctx.fill();

    // 古代月王仮面＋黄金の棘肩甲（キャッシュ）
    blitPart(ctx, 'yakumo_mask_v3', 110, 90, 55, 60, function (g) {
      g.fillStyle = '#240b1c'; g.strokeStyle = '#ffd45e'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(-48, 2); g.lineTo(-26, -12); g.lineTo(26, -12); g.lineTo(48, 2); g.lineTo(36, 16); g.lineTo(-36, 16); g.closePath(); g.fill(); g.stroke();
      var mkG = g.createLinearGradient(-30, -54, 30, 12);
      mkG.addColorStop(0, '#2c1026'); mkG.addColorStop(1, '#10040c');
      g.fillStyle = mkG; g.strokeStyle = '#ffd45e'; g.lineWidth = 2.6;
      g.beginPath(); g.ellipse(0, -22, 30, 32, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255, 224, 120, 0.52)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, -50); g.lineTo(0, -34); g.moveTo(-12, -4); g.quadraticCurveTo(0, 4, 12, -4); g.stroke();
    });

    // 鋭い双眸（calm時は穏やかな黄金眼）
    ctx.fillStyle = calm ? '#ffe888' : '#ff3d52';
    for (var es = -1; es <= 1; es += 2) {
      ctx.beginPath(); ctx.moveTo(es * 6, -24); ctx.lineTo(es * 22, -29); ctx.lineTo(es * 17, -18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(es * 13, -24, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = calm ? '#ffe888' : '#ff3d52';
    }

    // 掲げる漆黒ガントレット＆渦巻く暗黒日食オーブ
    if (!calm && talking) {
      var hy = -4 + Math.sin(time * 6) * 6;
      ctx.fillStyle = '#2e0f24'; ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-48, hy, 12.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffe47c'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-48, hy - 18, 12 + Math.sin(time * 10) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 86, 68, 0.80)';
      ctx.beginPath(); ctx.arc(-48, hy - 18, 6.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawSpritePortrait(ctx, key, x, y, sc, time, talking, typing, mood, gesture, facingLeft) {
    var img = SPRITES[key];
    if (!img || !img.complete || !(img.naturalWidth > 0)) return false;
    var breathe = Math.sin(time * 3.1) * 0.022;
    var hover = Math.sin(time * 2.6 + (key.length * 0.7)) * 5.0;
    var hop = talking ? Math.abs(Math.sin(time * 7.2)) * (typing ? 11.0 : 5.5) : 0;
    var sway = Math.sin(time * 2.4) * 0.028 + (talking ? Math.sin(time * 8.5) * 0.032 : 0);
    var cheerBoost = (gesture === 'cheer' && talking) ? (1.0 + Math.abs(Math.sin(time * 8)) * 0.05) : 1.0;
    var sz = (key === 'koro_3d' ? 236 : 216) * sc * cheerBoost;

    ctx.save();
    ctx.translate(x, y + hover - hop);
    ctx.rotate(sway);
    ctx.scale((facingLeft ? -1 : 1) * (1 - breathe * 0.65), 1 + breathe);
    if (key === 'koro_3d') {
      // 帯B制作時ベイク1024x1024高精細3Dアトラス：商業8コマとことこ歩き・表情・まばたき・360°回転対応！
      var fIdx = 0;
      if (gesture === 'walk') {
        fIdx = 4 + (Math.floor(time * 14.0) % 8);
      } else if (gesture === 'spin') {
        var spSeq = [12, 13, 14, 15];
        fIdx = spSeq[Math.floor(time * 6.5) % 4];
      } else if (typeof gesture === 'number') {
        fIdx = ((gesture % 16) + 16) % 16;
      } else if (gesture === 'cheer' || mood === 'excited') {
        fIdx = (Math.sin(time * 6) > 0.35) ? 3 : 0;
      } else if (mood === 'surprised' || mood === 'panic') {
        fIdx = 2;
      } else if ((time % 3.5) > 3.34) {
        fIdx = 1; // にっこりまばたき
      }
      ctx.imageSmoothingEnabled = true;
      if (ctx.imageSmoothingQuality) ctx.imageSmoothingQuality = 'high';
      var cw = img.naturalWidth / ATLAS_COLS, ch = img.naturalHeight / ATLAS_ROWS;
      ctx.drawImage(img, (fIdx % ATLAS_COLS) * cw, Math.floor(fIdx / ATLAS_COLS) * ch, cw, ch, -sz * 0.5, -sz * 0.52, sz, sz);
    } else {
      ctx.drawImage(img, -sz * 0.5, -sz * 0.52, sz, sz);
    }

    // 動く月光リムライト＆喋りオーラを全キャラ立ち絵へ重ねて立体感を強調！
    ctx.globalCompositeOperation = 'lighter';
    var lx = Math.cos(time * 1.4) * sz * 0.22, ly = -sz * 0.14 + Math.sin(time * 1.4) * sz * 0.10;
    var rimG = ctx.createRadialGradient(lx, ly, sz * 0.04, lx, ly, sz * 0.44);
    rimG.addColorStop(0, talking ? 'rgba(255, 240, 165, 0.22)' : 'rgba(130, 232, 255, 0.12)');
    rimG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rimG;
    ctx.beginPath(); ctx.arc(lx, ly, sz * 0.44, 0, Math.PI * 2); ctx.fill();

    if (talking) {
      var glowCol = (mood === 'menace') ? 'rgba(255, 92, 72, 0.22)' : 'rgba(255, 236, 150, 0.18)';
      var g = ctx.createRadialGradient(0, -sz * 0.06, sz * 0.08, 0, -sz * 0.06, sz * 0.48);
      g.addColorStop(0, glowCol); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -sz * 0.06, sz * 0.48, 0, Math.PI * 2); ctx.fill();
      if (mood === 'excited' || mood === 'happy') {
        drawStar(ctx, sz * 0.34, -sz * 0.32 + Math.sin(time * 7) * 5, 7 * sc, '#fff29a');
        drawStar(ctx, -sz * 0.32, -sz * 0.24 - Math.sin(time * 6) * 4, 5 * sc, '#8af8ff');
      }
    }
    ctx.restore();
    return true;
  }

  function drawPortrait(ctx, who, x, y, sc, time, talking, typing, mood, gesture, styleOverride) {
    var key = (who === 'koro') ? ('koro_' + (styleOverride || koroStyle)) : who;
    if (drawSpritePortrait(ctx, key, x, y, sc, time, talking, typing, mood, gesture, false)) return;
    if (who === 'koro') drawPortraitKoro(ctx, x, y, sc, time, talking, typing, mood, gesture);
    else if (who === 'pin') drawPortraitPin(ctx, x, y, sc, time, talking, typing, mood);
    else if (who === 'luno') drawPortraitLuno(ctx, x, y, sc, time, talking, typing, mood);
    else if (who === 'tobari') drawPortraitTobari(ctx, x, y, sc, time, talking);
    else if (who === 'komari') drawPortraitKomari(ctx, x, y, sc, time, talking, typing, mood);
    else if (who === 'yakumo') drawPortraitYakumo(ctx, x, y, sc, time, talking, mood);
  }

  // 必殺技発動中の超ド派手カットイン（3Dベイク／商業イラスト版コロが光の帯とともに登場！）
  function drawUltCutin(ctx, w, h, ultDance, time) {
    if (!ultDance || ultDance <= 0) return;
    var key = 'koro_' + koroStyle;
    var img = SPRITES[key] || SPRITES.koro_3d;
    if (!img || !img.complete || !(img.naturalWidth > 0)) return;
    var p = Math.min(1, ultDance / 1.15);
    var alpha = Math.sin(p * Math.PI);
    var slideX = (1 - Math.min(1, (1 - p) * 4.5)) * 120;
    var sz = Math.min(w, h) * 0.56;
    ctx.save();
    ctx.globalAlpha = Math.min(0.92, alpha * 1.35);
    ctx.fillStyle = 'rgba(10, 22, 56, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.34); ctx.lineTo(w, h * 0.24);
    ctx.lineTo(w, h * 0.56); ctx.lineTo(0, h * 0.66); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 3.0; ctx.stroke();
    if (key === 'koro_3d') {
      var ultF = (p > 0.5) ? 3 : 12; // お返し発射(3) → 必殺スピン(12)
      var cw = img.naturalWidth / ATLAS_COLS, ch = img.naturalHeight / ATLAS_ROWS;
      ctx.drawImage(img, (ultF % ATLAS_COLS) * cw, Math.floor(ultF / ATLAS_COLS) * ch, cw, ch, w * 0.5 - sz * 0.5 + slideX, h * 0.45 - sz * 0.5, sz, sz);
    } else {
      ctx.drawImage(img, w * 0.5 - sz * 0.5 + slideX, h * 0.45 - sz * 0.5, sz, sz);
    }
    ctx.restore();
  }

  function getCacheStats() {
    return { cachedParts: Object.keys(CACHE).length, scale: CACHE_SCALE, sprites: Object.keys(SPRITE_URLS).length, koroStyle: koroStyle };
  }

  return {
    drawPortrait: drawPortrait,
    drawUltCutin: drawUltCutin,
    setKoroStyle: setKoroStyle,
    getKoroStyle: getKoroStyle,
    getCacheStats: getCacheStats,
    SPRITE_URLS: SPRITE_URLS
  };
}));
