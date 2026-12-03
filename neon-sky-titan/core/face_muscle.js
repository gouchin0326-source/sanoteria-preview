(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaFaceMuscle = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // AIモデル0・128x80輝度のみで「スマホを動画視聴のように持ったまま」の
  // 微細な頭動き(X/Y/Z/Roll)と顔筋(笑顔・眉上げ・眉間・口開き・左右ウインク・瞬き)を探知する
  // 照明不変 Zero-Mean SAD 10軸マイクロ表情エンジン（完全ローカル・映像/生体データ非保存）。

  var DEFAULTS = {
    w: 128,
    h: 80,
    patchW: 24,
    patchH: 18,
    searchR: 11,
    reachPxX: 5.2,       // 動画視聴時の「数ミリの微動き」で心地よく反応
    reachPxY: 4.0,
    reachZ: 0.14,
    deadzonePx: 0.25,
    deadzoneZ: 0.02,
    smoothTauMs: 65,
    smoothTauZMs: 110,
    muscleTauMs: 95,
    maxErr: 46,
    maxDtMs: 250
  };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function samplePatchMean(lum, w, cx, cy, pw, ph) {
    var x0 = Math.round(cx - pw / 2);
    var y0 = Math.round(cy - ph / 2);
    var sum = 0;
    for (var y = 0; y < ph; y++) {
      var row = (y0 + y) * w + x0;
      for (var x = 0; x < pw; x++) sum += lum[row + x];
    }
    return sum / (pw * ph);
  }

  function extractZeroMean(lum, w, cx, cy, pw, ph, out) {
    var x0 = Math.round(cx - pw / 2);
    var y0 = Math.round(cy - ph / 2);
    var mean = samplePatchMean(lum, w, cx, cy, pw, ph);
    var k = 0;
    for (var y = 0; y < ph; y++) {
      var row = (y0 + y) * w + x0;
      for (var x = 0; x < pw; x++, k++) out[k] = lum[row + x] - mean;
    }
    return mean;
  }

  function zeroMeanSad(lum, w, cx, cy, pw, ph, tpl) {
    var x0 = Math.round(cx - pw / 2);
    var y0 = Math.round(cy - ph / 2);
    var mean = samplePatchMean(lum, w, cx, cy, pw, ph);
    var err = 0, k = 0;
    for (var y = 0; y < ph; y++) {
      var row = (y0 + y) * w + x0;
      for (var x = 0; x < pw; x++, k++) err += Math.abs((lum[row + x] - mean) - tpl[k]);
    }
    return err / (pw * ph);
  }

  function bilinearLum(lum, w, h, fx, fy) {
    var x0 = Math.floor(fx), y0 = Math.floor(fy);
    var x1 = x0 + 1, y1 = y0 + 1;
    if (x0 < 0) { x0 = 0; x1 = 0; } else if (x1 >= w) { x0 = w - 1; x1 = w - 1; }
    if (y0 < 0) { y0 = 0; y1 = 0; } else if (y1 >= h) { y0 = h - 1; y1 = h - 1; }
    var tx = fx - x0, ty = fy - y0;
    var r0 = y0 * w, r1 = y1 * w;
    var v0 = lum[r0 + x0] + (lum[r0 + x1] - lum[r0 + x0]) * tx;
    var v1 = lum[r1 + x0] + (lum[r1 + x1] - lum[r1 + x0]) * tx;
    return v0 + (v1 - v0) * ty;
  }

  function scaledZeroMeanSad(lum, w, h, cx, cy, pw, ph, scale, tpl) {
    var halfW = Math.floor(pw / 2);
    var halfH = Math.floor(ph / 2);
    var n = pw * ph, sum = 0;
    for (var y = 0; y < ph; y++) {
      var fy = cy + (y - halfH) * scale;
      for (var x = 0; x < pw; x++) sum += bilinearLum(lum, w, h, cx + (x - halfW) * scale, fy);
    }
    var mean = sum / n, err = 0, k = 0;
    for (var y2 = 0; y2 < ph; y2++) {
      var fy2 = cy + (y2 - halfH) * scale;
      for (var x2 = 0; x2 < pw; x2++, k++) {
        err += Math.abs((bilinearLum(lum, w, h, cx + (x2 - halfW) * scale, fy2) - mean) - tpl[k]);
      }
    }
    return err / n;
  }

  function subpixelOffset(eMinus, eZero, ePlus) {
    var denom = eMinus - 2 * eZero + ePlus;
    if (denom <= 1e-6) return 0;
    return clamp(0.5 * (eMinus - ePlus) / denom, -0.5, 0.5);
  }

  function shapeAxis(val, dz, reach) {
    var mag = Math.abs(val);
    if (mag <= dz) return 0;
    var norm = clamp((mag - dz) / Math.max(1e-4, reach - dz), 0, 1);
    return (val < 0 ? -1 : 1) * (norm * (0.45 + 0.55 * norm));
  }

  // 指定領域の平均輝度とコントラスト（標準偏差近似）を算出
  function patchStats(lum, w, h, cx, cy, pw, ph) {
    var x0 = clamp(Math.round(cx - pw / 2), 0, w - pw);
    var y0 = clamp(Math.round(cy - ph / 2), 0, h - ph);
    var n = pw * ph, sum = 0;
    for (var y = 0; y < ph; y++) {
      var r = (y0 + y) * w + x0;
      for (var x = 0; x < pw; x++) sum += lum[r + x];
    }
    var mean = sum / n, dev = 0;
    for (var y2 = 0; y2 < ph; y2++) {
      var r2 = (y0 + y2) * w + x0;
      for (var x2 = 0; x2 < pw; x2++) dev += Math.abs(lum[r2 + x2] - mean);
    }
    return { mean: mean, contrast: dev / n };
  }

  // 局所垂直シフト探索（眉上げ・口角リフト・左右目の傾きRoll検出用）
  function bestLocalDy(lum, w, h, cx, cy, pw, ph, tpl, maxShift) {
    var bestY = 0, bestE = Infinity;
    var x0 = clamp(Math.round(cx - pw / 2), 1, w - pw - 2);
    for (var dy = -maxShift; dy <= maxShift; dy++) {
      var y0 = clamp(Math.round(cy + dy - ph / 2), 1, h - ph - 2);
      var sum = 0, n = pw * ph;
      for (var y = 0; y < ph; y++) {
        var r = (y0 + y) * w + x0;
        for (var x = 0; x < pw; x++) sum += lum[r + x];
      }
      var mean = sum / n, err = 0, k = 0;
      for (var y2 = 0; y2 < ph; y2++) {
        var r2 = (y0 + y2) * w + x0;
        for (var x2 = 0; x2 < pw; x2++, k++) err += Math.abs((lum[r2 + x2] - mean) - tpl[k]);
      }
      err /= n;
      if (err < bestE) { bestE = err; bestY = dy; }
    }
    return { dy: bestY, err: bestE };
  }

  function createEngine(opts) {
    var o = Object.assign({}, DEFAULTS, opts || {});
    var w = o.w, h = o.h, n = w * h, pw = o.patchW, ph = o.patchH;

    // 顔部位の基準オフセット（128x80空間、顔中心=鼻筋付近）
    var eyeOffX = 8, eyeOffY = -6, eyeW = 8, eyeH = 6;
    var browOffX = 8, browOffY = -10, browW = 8, browH = 4;
    var glabOffY = -10, glabW = 6, glabH = 4;
    var cheekOffX = 7, cheekOffY = 12, cheekW = 6, cheekH = 6;
    var mouthOffY = 14, mouthW = 12, mouthH = 7;

    var tplMain = null;
    var tplEyeL = new Float32Array(eyeW * eyeH);
    var tplEyeR = new Float32Array(eyeW * eyeH);
    var tplBrowL = new Float32Array(browW * browH);
    var tplBrowR = new Float32Array(browW * browH);
    var tplCheekL = new Float32Array(cheekW * cheekH);
    var tplCheekR = new Float32Array(cheekW * cheekH);
    var tplMouth = new Float32Array(mouthW * mouthH);

    var baseEyeL = 0, baseEyeR = 0, baseGlab = 0, baseMouthMean = 0, baseMainMean = 0;
    var lockX = w * 0.5, lockY = h * 0.44, ax = lockX, ay = lockY;
    var smoothDxPx = 0, smoothDyPx = 0, smoothScaleZ = 1.0, smoothRoll = 0;
    var smoothSmile = 0, smoothBrowUp = 0, smoothFrown = 0, smoothJaw = 0;
    var smoothBlinkL = 0, smoothBlinkR = 0;
    var smoothWarmth = 0.25, smoothCalm = 0.5, smoothWonder = 0.2;

    var lastT = null, lost = true, matchErr = 0;
    var prevBlinkState = false, blinkCooldownUntil = -Infinity;
    var winkLCooldownUntil = -Infinity, winkRCooldownUntil = -Infinity;
    var last = null;

    function captureBaseline(lum, cx, cy) {
      var minX = Math.ceil(pw / 2) + 4, maxX = w - Math.ceil(pw / 2) - 5;
      var minY = Math.ceil(ph / 2) + 12, maxY = h - Math.ceil(ph / 2) - 18;
      lockX = clamp(Math.round(cx), minX, maxX);
      lockY = clamp(Math.round(cy), minY, maxY);
      ax = lockX; ay = lockY;

      tplMain = new Float32Array(pw * ph);
      baseMainMean = extractZeroMean(lum, w, lockX, lockY, pw, ph, tplMain);

      extractZeroMean(lum, w, lockX - eyeOffX, lockY + eyeOffY, eyeW, eyeH, tplEyeL);
      extractZeroMean(lum, w, lockX + eyeOffX, lockY + eyeOffY, eyeW, eyeH, tplEyeR);
      extractZeroMean(lum, w, lockX - browOffX, lockY + browOffY, browW, browH, tplBrowL);
      extractZeroMean(lum, w, lockX + browOffX, lockY + browOffY, browW, browH, tplBrowR);
      extractZeroMean(lum, w, lockX - cheekOffX, lockY + cheekOffY, cheekW, cheekH, tplCheekL);
      extractZeroMean(lum, w, lockX + cheekOffX, lockY + cheekOffY, cheekW, cheekH, tplCheekR);
      baseMouthMean = extractZeroMean(lum, w, lockX, lockY + mouthOffY, mouthW, mouthH, tplMouth);

      baseEyeL = patchStats(lum, w, h, lockX - eyeOffX, lockY + eyeOffY, eyeW, eyeH).contrast;
      baseEyeR = patchStats(lum, w, h, lockX + eyeOffX, lockY + eyeOffY, eyeW, eyeH).contrast;
      baseGlab = patchStats(lum, w, h, lockX, lockY + glabOffY, glabW, glabH).contrast;

      smoothDxPx = 0; smoothDyPx = 0; smoothScaleZ = 1.0; smoothRoll = 0;
      smoothSmile = 0; smoothBrowUp = 0; smoothFrown = 0; smoothJaw = 0;
      smoothBlinkL = 0; smoothBlinkR = 0;
      lost = false; matchErr = 0;
    }

    function makeOutput(ev) {
      var dx = lost ? 0 : shapeAxis(smoothDxPx, o.deadzonePx, o.reachPxX);
      var dy = lost ? 0 : shapeAxis(smoothDyPx, o.deadzonePx, o.reachPxY);
      var dz = lost ? 0 : shapeAxis(smoothScaleZ - 1.0, o.deadzoneZ, o.reachZ);
      var eyesClosed = !lost && smoothBlinkL > 0.55 && smoothBlinkR > 0.55;
      return {
        locked: tplMain !== null,
        lost: lost,
        ax: ax, ay: ay, scaleZ: smoothScaleZ, matchErr: matchErr,
        dx: dx, dy: dy, dz: dz,
        roll: lost ? 0 : clamp(smoothRoll, -1, 1),
        smile: lost ? 0 : clamp(smoothSmile, 0, 1),
        browUp: lost ? 0 : clamp(smoothBrowUp, 0, 1),
        frown: lost ? 0 : clamp(smoothFrown, 0, 1),
        jawOpen: lost ? 0 : clamp(smoothJaw, 0, 1),
        blinkL: lost ? 0 : clamp(smoothBlinkL, 0, 1),
        blinkR: lost ? 0 : clamp(smoothBlinkR, 0, 1),
        eyesClosed: eyesClosed,
        blinkPulse: !!(ev && ev.blinkPulse),
        winkL: !!(ev && ev.winkL),
        winkR: !!(ev && ev.winkR),
        warmth: clamp(smoothWarmth, 0, 1),
        calm: clamp(smoothCalm, 0, 1),
        wonder: clamp(smoothWonder, 0, 1)
      };
    }

    function reset() {
      tplMain = null; lastT = null; lost = true; matchErr = 0;
      ax = Math.round(w * 0.5); ay = Math.round(h * 0.44);
      lockX = ax; lockY = ay;
      smoothDxPx = 0; smoothDyPx = 0; smoothScaleZ = 1.0; smoothRoll = 0;
      smoothSmile = 0; smoothBrowUp = 0; smoothFrown = 0; smoothJaw = 0;
      smoothBlinkL = 0; smoothBlinkR = 0;
      smoothWarmth = 0.25; smoothCalm = 0.5; smoothWonder = 0.2;
      prevBlinkState = false;
      blinkCooldownUntil = -Infinity; winkLCooldownUntil = -Infinity; winkRCooldownUntil = -Infinity;
      last = makeOutput(null);
    }

    function configure(patch) {
      if (!patch || typeof patch !== 'object') return;
      if (typeof patch.reachPxX === 'number') o.reachPxX = clamp(patch.reachPxX, 2.5, 14);
      if (typeof patch.reachPxY === 'number') o.reachPxY = clamp(patch.reachPxY, 2.0, 12);
      if (typeof patch.reachZ === 'number') o.reachZ = clamp(patch.reachZ, 0.08, 0.28);
    }

    function lock(frame, cx, cy) {
      var lum = frame && frame.lum;
      if (!lum || lum.length !== n) throw new TypeError('lum は ' + n + ' 画素');
      captureBaseline(lum, typeof cx === 'number' ? cx : w * 0.5, typeof cy === 'number' ? cy : h * 0.44);
      last = makeOutput(null);
      return last;
    }

    function step(frame, t) {
      var lum = frame && frame.lum;
      if (!lum || lum.length !== n) throw new TypeError('lum は ' + n + ' 画素');
      if (typeof t !== 'number' || !Number.isFinite(t)) throw new TypeError('時刻はミリ秒');

      if (tplMain === null) {
        captureBaseline(lum, w * 0.5, h * 0.44);
        lastT = t;
        last = makeOutput(null);
        return last;
      }

      var dt = clamp(t - lastT, 0, o.maxDtMs);
      lastT = Math.max(lastT, t);

      var minX = Math.ceil(pw / 2) + 2, maxX = w - Math.ceil(pw / 2) - 3;
      var minY = Math.ceil(ph / 2) + 2, maxY = h - Math.ceil(ph / 2) - 3;
      var cx0 = Math.round(ax), cy0 = Math.round(ay), r = o.searchR;

      // 1) Coarse + Fine Zero-Mean SAD Anchor Search
      var bestX = clamp(cx0, minX, maxX), bestY = clamp(cy0, minY, maxY), bestErr = Infinity;
      for (var sy = Math.max(minY, cy0 - r); sy <= Math.min(maxY, cy0 + r); sy += 2) {
        for (var sx = Math.max(minX, cx0 - r); sx <= Math.min(maxX, cx0 + r); sx += 2) {
          var e = zeroMeanSad(lum, w, sx, sy, pw, ph, tplMain);
          if (e < bestErr) { bestErr = e; bestX = sx; bestY = sy; }
        }
      }
      var fx = bestX, fy = bestY;
      for (var sy2 = Math.max(minY, bestY - 2); sy2 <= Math.min(maxY, bestY + 2); sy2++) {
        for (var sx2 = Math.max(minX, bestX - 2); sx2 <= Math.min(maxX, bestX + 2); sx2++) {
          var e2 = zeroMeanSad(lum, w, sx2, sy2, pw, ph, tplMain);
          if (e2 < bestErr) { bestErr = e2; fx = sx2; fy = sy2; }
        }
      }

      matchErr = bestErr;
      if (bestErr > o.maxErr) {
        lost = true;
        last = makeOutput(null);
        return last;
      }
      lost = false;

      // 2) Subpixel X/Y
      var eL = zeroMeanSad(lum, w, clamp(fx - 1, minX, maxX), fy, pw, ph, tplMain);
      var eR = zeroMeanSad(lum, w, clamp(fx + 1, minX, maxX), fy, pw, ph, tplMain);
      var eU = zeroMeanSad(lum, w, fx, clamp(fy - 1, minY, maxY), pw, ph, tplMain);
      var eD = zeroMeanSad(lum, w, fx, clamp(fy + 1, minY, maxY), pw, ph, tplMain);
      ax = fx + subpixelOffset(eL, bestErr, eR);
      ay = fy + subpixelOffset(eU, bestErr, eD);

      // 3) Joint (dy, scale) Multi-Scale Z depth
      var scaleGrid = [0.82, 0.88, 0.94, 1.00, 1.06, 1.12, 1.18, 1.24];
      var bestSc = 1.0, bestDyOff = 0, bestScErr = Infinity;
      for (var si = 0; si < scaleGrid.length; si++) {
        var scTry = scaleGrid[si];
        for (var dyTry = -2; dyTry <= 2; dyTry++) {
          var se = scaledZeroMeanSad(lum, w, h, ax, clamp(ay + dyTry, minY, maxY), pw, ph, scTry, tplMain);
          if (se < bestScErr) { bestScErr = se; bestSc = scTry; bestDyOff = dyTry; }
        }
      }
      var aySc = clamp(ay + bestDyOff, minY, maxY);
      var scStep = 0.03;
      var eScL = scaledZeroMeanSad(lum, w, h, ax, aySc, pw, ph, clamp(bestSc - scStep, 0.78, 1.28), tplMain);
      var eScR = scaledZeroMeanSad(lum, w, h, ax, aySc, pw, ph, clamp(bestSc + scStep, 0.78, 1.28), tplMain);
      var rawScaleZ = clamp(bestSc + subpixelOffset(eScL, bestScErr, eScR) * scStep, 0.78, 1.28);
      var eYU = scaledZeroMeanSad(lum, w, h, ax, clamp(aySc - 1, minY, maxY), pw, ph, rawScaleZ, tplMain);
      var eYM = scaledZeroMeanSad(lum, w, h, ax, aySc, pw, ph, rawScaleZ, tplMain);
      var eYD = scaledZeroMeanSad(lum, w, h, ax, clamp(aySc + 1, minY, maxY), pw, ph, rawScaleZ, tplMain);
      ay = aySc + subpixelOffset(eYU, eYM, eYD);

      var kPos = 1 - Math.exp(-dt / o.smoothTauMs);
      var kZ = 1 - Math.exp(-dt / o.smoothTauZMs);
      var kMus = 1 - Math.exp(-dt / o.muscleTauMs);

      smoothDxPx += ((ax - lockX) - smoothDxPx) * kPos;
      smoothDyPx += ((ay - lockY) - smoothDyPx) * kPos;
      smoothScaleZ += (rawScaleZ - smoothScaleZ) * kZ;

      var sc = smoothScaleZ;
      var curMainMean = samplePatchMean(lum, w, clamp(ax, minX, maxX), clamp(ay, minY, maxY), pw, ph);
      var lightDelta = curMainMean - baseMainMean;

      // 4) Micro Facial Muscle Zones (all anchored to moving + scaled face!)
      // 4a) Left & Right Eye contrast drop (independent blink & wink) + vertical shift for head roll
      var eLX = ax - eyeOffX * sc, eRX = ax + eyeOffX * sc, eY = ay + eyeOffY * sc;
      var stEyeL = patchStats(lum, w, h, eLX, eY, eyeW, eyeH);
      var stEyeR = patchStats(lum, w, h, eRX, eY, eyeW, eyeH);
      var rawBlinkL = clamp((baseEyeL - stEyeL.contrast) / Math.max(12, baseEyeL * 0.52), 0, 1);
      var rawBlinkR = clamp((baseEyeR - stEyeR.contrast) / Math.max(12, baseEyeR * 0.52), 0, 1);

      var shiftEyeL = bestLocalDy(lum, w, h, eLX, eY, eyeW, eyeH, tplEyeL, 3);
      var shiftEyeR = bestLocalDy(lum, w, h, eRX, eY, eyeW, eyeH, tplEyeR, 3);
      var rawRoll = clamp((shiftEyeR.dy - shiftEyeL.dy) / 3.5, -1, 1);

      // 4b) Eyebrow upward lift (browUp) & glabella tension (frown)
      var shBrL = bestLocalDy(lum, w, h, ax - browOffX * sc, ay + browOffY * sc, browW, browH, tplBrowL, 3);
      var shBrR = bestLocalDy(lum, w, h, ax + browOffX * sc, ay + browOffY * sc, browW, browH, tplBrowR, 3);
      var rawBrowUp = clamp((-(shBrL.dy + shBrR.dy) * 0.5) / 2.2, 0, 1);

      var stGlab = patchStats(lum, w, h, ax, ay + glabOffY * sc, glabW, glabH);
      var rawFrown = clamp((stGlab.contrast - baseGlab - 2.5) / 14, 0, 1);

      // 4c) Cheek & Mouth-Corner Lift (Smile — detects gentle mouth-corner upward muscle movement!)
      var shChL = bestLocalDy(lum, w, h, ax - cheekOffX * sc, ay + cheekOffY * sc, cheekW, cheekH, tplCheekL, 3);
      var shChR = bestLocalDy(lum, w, h, ax + cheekOffX * sc, ay + cheekOffY * sc, cheekW, cheekH, tplCheekR, 3);
      var cornerLift = clamp((-(shChL.dy + shChR.dy) * 0.5) / 1.9, 0, 1);
      var cheekErrBoost = clamp(((shChL.err + shChR.err) * 0.5 - 5) / 18, 0, 0.5);
      var rawSmile = clamp(cornerLift * 0.85 + (cornerLift > 0.15 ? cheekErrBoost * 0.4 : 0), 0, 1);

      // 4d) Mouth Opening / Gentle Sigh (lighting-compensated darkening + zero-mean change)
      var stMouth = patchStats(lum, w, h, ax, ay + mouthOffY * sc, mouthW, mouthH);
      var mouthDark = Math.max(0, (baseMouthMean + lightDelta) - stMouth.mean);
      var mouthShapeErr = zeroMeanSad(lum, w, clamp(ax, mouthW / 2 + 1, w - mouthW / 2 - 2), clamp(ay + mouthOffY * sc, mouthH / 2 + 1, h - mouthH / 2 - 2), mouthW, mouthH, tplMouth);
      var rawJaw = clamp((mouthDark * 0.7 + mouthShapeErr * 0.45 - 8) / 24, 0, 1);
      // Suppress false smile when jaw is wide open
      if (rawJaw > 0.55) rawSmile *= 0.45;

      smoothRoll += (rawRoll - smoothRoll) * kMus;
      smoothBlinkL += (rawBlinkL - smoothBlinkL) * Math.min(1, kMus * 1.8);
      smoothBlinkR += (rawBlinkR - smoothBlinkR) * Math.min(1, kMus * 1.8);
      smoothBrowUp += (rawBrowUp - smoothBrowUp) * kMus;
      smoothFrown += (rawFrown - smoothFrown) * kMus;
      smoothSmile += (rawSmile - smoothSmile) * kMus;
      smoothJaw += (rawJaw - smoothJaw) * kMus;

      // 5) Gentle Edge-Triggered Gestures (natural blink, left wink, right wink)
      var ev = { blinkPulse: false, winkL: false, winkR: false };
      var bothClosed = smoothBlinkL > 0.52 && smoothBlinkR > 0.52;
      if (bothClosed && !prevBlinkState && t >= blinkCooldownUntil) {
        ev.blinkPulse = true;
        blinkCooldownUntil = t + 550;
      }
      prevBlinkState = bothClosed;

      if (smoothBlinkL > 0.55 && smoothBlinkR < 0.28 && t >= winkLCooldownUntil) {
        ev.winkL = true;
        winkLCooldownUntil = t + 700;
      }
      if (smoothBlinkR > 0.55 && smoothBlinkL < 0.28 && t >= winkRCooldownUntil) {
        ev.winkR = true;
        winkRCooldownUntil = t + 700;
      }

      // 6) Poetic Emotional Resonance (slow cozy EMA)
      var kMood = 1 - Math.exp(-dt / 900);
      var targetWarmth = clamp(0.2 + smoothSmile * 0.8 + (ev.winkL || ev.winkR ? 0.25 : 0) - smoothFrown * 0.25, 0, 1);
      var targetCalm = clamp(0.55 + (bothClosed ? 0.35 : 0) + smoothJaw * 0.2 - smoothFrown * 0.45 - Math.abs(smoothDxPx) * 0.04, 0, 1);
      var targetWonder = clamp(0.15 + smoothBrowUp * 0.65 + Math.max(0, smoothScaleZ - 1.0) * 3.0 + Math.abs(smoothRoll) * 0.4, 0, 1);
      smoothWarmth += (targetWarmth - smoothWarmth) * kMood;
      smoothCalm += (targetCalm - smoothCalm) * kMood;
      smoothWonder += (targetWonder - smoothWonder) * kMood;

      last = makeOutput(ev);
      return last;
    }

    reset();
    return { lock: lock, step: step, reset: reset, configure: configure, last: function () { return last; } };
  }

  // 10軸表情テスト用の高忠実合成顔フレーム生成器（頭動き・Z・傾きRoll・笑顔・眉上げ・眉間・口開き・左右ウインク・照明変化）
  function synthFaceFrame(spec) {
    spec = spec || {};
    var w = spec.w || DEFAULTS.w, h = spec.h || DEFAULTS.h;
    var seed = spec.seed || 0;
    var lum = new Uint8Array(w * h);
    var cx = w * 0.5 + (spec.dxPx || 0);
    var cy = h * 0.44 + (spec.dyPx || 0);
    var sc = typeof spec.scale === 'number' && spec.scale > 0.5 ? spec.scale : 1.0;
    var roll = spec.rollRad || 0;
    var cosR = Math.cos(-roll), sinR = Math.sin(-roll);
    var smile = clamp(spec.smile || 0, 0, 1);
    var browUp = clamp(spec.browUp || 0, 0, 1);
    var frown = clamp(spec.frown || 0, 0, 1);
    var jawOpen = clamp(spec.jawOpen || 0, 0, 1);
    var blinkL = !!spec.blinkL || !!spec.blink;
    var blinkR = !!spec.blinkR || !!spec.blink;
    var lightShift = spec.lightShift || 0;

    for (var y = 0, i = 0; y < h; y++) {
      for (var x = 0; x < w; x++, i++) {
        var hash = ((x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)) >>> 0;
        var v = 42 + 14 * x / w + 8 * y / h + ((hash % 5) - 2) + lightShift;

        var rx = (x - cx) / sc, ry = (y - cy) / sc;
        var lx = rx * cosR - ry * sinR;
        var ly = rx * sinR + ry * cosR;
        var fx = lx / 18, fy = (ly - 3) / 24;

        if (fx * fx + fy * fy <= 1.0) {
          v = 166 - Math.abs(fx) * 30 - Math.abs(fy) * 15 + lightShift;
          // 鼻筋＆鼻下影（安定アンカー）
          if (Math.abs(lx) <= 2.2 && ly >= -4 && ly <= 6) v += 28;
          if (Math.abs(lx) <= 4.4 && Math.abs(ly - 7.5) <= 1.3) v -= 34;

          // 眉（browUp で上に -2.3px 移動）
          var browY = -10 - browUp * 2.3;
          if ((Math.abs(lx + 8) <= 4.0 || Math.abs(lx - 8) <= 4.0) && Math.abs(ly - browY) <= 1.2) v -= 50;

          // 眉間の縦ジワ（frown で高コントラスト化）
          if (frown > 0.1 && Math.abs(lx) <= 2.4 && Math.abs(ly + 10) <= 2.0) {
            v += (Math.abs(lx) < 0.9 ? -58 : 26) * frown;
          }

          // 両目（左右独立まばたき・ウインク）
          var inEyeL = Math.abs(lx + 8) <= 3.6 && Math.abs(ly + 6) <= 2.0;
          var inEyeR = Math.abs(lx - 8) <= 3.6 && Math.abs(ly + 6) <= 2.0;
          if (inEyeL) v = blinkL ? (154 + lightShift) : (Math.abs(lx + 8) <= 1.5 ? 26 + lightShift : 214 + lightShift);
          if (inEyeR) v = blinkR ? (154 + lightShift) : (Math.abs(lx - 8) <= 1.5 ? 26 + lightShift : 214 + lightShift);

          // 口角＆頬筋（smile で口角ラインが上に -2.2px リフト）
          var cornerY = 12 - smile * 2.2;
          if ((Math.abs(lx + 7) <= 2.4 || Math.abs(lx - 7) <= 2.4) && Math.abs(ly - cornerY) <= 1.1) {
            v -= 44;
          }

          // 口（jawOpen で暗い楕円が大きく開く）
          if (jawOpen > 0.15) {
            var mx = lx / (5.2 + jawOpen * 1.0);
            var my = (ly - 14) / (1.0 + jawOpen * 2.8);
            if (mx * mx + my * my <= 1.0) v = 24 + lightShift;
          } else {
            if (Math.abs(lx) <= 5.2 && Math.abs(ly - 14) <= 0.9) v = 104 + lightShift;
          }
        }
        lum[i] = clamp(Math.round(v), 0, 255);
      }
    }
    return { w: w, h: h, lum: lum };
  }

  return { DEFAULTS: DEFAULTS, createEngine: createEngine, synthFaceFrame: synthFaceFrame };
}));
