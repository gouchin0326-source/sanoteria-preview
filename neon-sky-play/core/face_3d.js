(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FaceMicroTracker = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // AIモデル0・128x80輝度のみで「顔の数ミリ動き（サブピクセル局所追跡）」と
  // 「長めのまばたき／口開けスイッチ」を算出する純粋計算エンジン。
  // 映像の保存・送信は行わず、Zero-Mean SAD により照明変化や背景の動きに強い。
  var DEFAULTS = {
    w: 128,
    h: 80,
    patchW: 24,
    patchH: 18,
    searchR: 12,         // 探索半径（画素）
    reachPxX: 7.5,       // この画素数の顔移動でカーソルが端まで届く（数ミリ〜数cm）
    reachPxY: 5.5,
    deadzonePx: 0.45,    // 微細な震えを止める不感帯（画素）
    deadzoneZ: 0.025,    // Z奥行きスケール不感帯（±2.5%未満の微揺れを無視）
    reachZ: 0.16,        // 顔が±16%拡大縮小（数cm前後）でZ軸最大
    smoothTauMs: 55,
    smoothTauZMs: 95,
    eyeThresh: 15,       // 目元変化しきい値（Zero-Mean差分）
    mouthThresh: 18,     // 口元変化しきい値
    holdMs: 450,         // 自然な一瞬のまばたき（〜200ms）を弾き、意図的な長閉じだけ拾う
    drainMs: 180,
    cooldownMs: 950,
    maxErr: 44,          // パッチ平均誤差がこれを超えたら見失い
    maxDtMs: 250
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function samplePatchMean(lum, w, cx, cy, pw, ph) {
    var x0 = Math.round(cx - pw / 2);
    var y0 = Math.round(cy - ph / 2);
    var sum = 0;
    var n = pw * ph;
    for (var y = 0; y < ph; y++) {
      var row = (y0 + y) * w + x0;
      for (var x = 0; x < pw; x++) sum += lum[row + x];
    }
    return sum / n;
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

  // Zero-Mean SAD（平均輝度差を除去して、明るさ変動に強いパターン一致誤差を出す）
  function zeroMeanSad(lum, w, cx, cy, pw, ph, tpl) {
    var x0 = Math.round(cx - pw / 2);
    var y0 = Math.round(cy - ph / 2);
    var mean = samplePatchMean(lum, w, cx, cy, pw, ph);
    var err = 0;
    var k = 0;
    for (var y = 0; y < ph; y++) {
      var row = (y0 + y) * w + x0;
      for (var x = 0; x < pw; x++, k++) {
        err += Math.abs((lum[row + x] - mean) - tpl[k]);
      }
    }
    return err / (pw * ph);
  }

  // 双線形補間で任意の浮動小数座標の輝度を取得（スケールZ推定用）
  function bilinearLum(lum, w, h, fx, fy) {
    var x0 = Math.floor(fx);
    var y0 = Math.floor(fy);
    var x1 = x0 + 1;
    var y1 = y0 + 1;
    if (x0 < 0) { x0 = 0; x1 = 0; } else if (x1 >= w) { x0 = w - 1; x1 = w - 1; }
    if (y0 < 0) { y0 = 0; y1 = 0; } else if (y1 >= h) { y0 = h - 1; y1 = h - 1; }
    var tx = fx - x0;
    var ty = fy - y0;
    var r0 = y0 * w;
    var r1 = y1 * w;
    var v0 = lum[r0 + x0] + (lum[r0 + x1] - lum[r0 + x0]) * tx;
    var v1 = lum[r1 + x0] + (lum[r1 + x1] - lum[r1 + x0]) * tx;
    return v0 + (v1 - v0) * ty;
  }

  // スケール付き Zero-Mean SAD（顔がカメラに近づく/離れる際の幾何拡大率 scale を照明不変で測定）
  function scaledZeroMeanSad(lum, w, h, cx, cy, pw, ph, scale, tpl) {
    var halfW = Math.floor(pw / 2);
    var halfH = Math.floor(ph / 2);
    var n = pw * ph;
    var sum = 0;
    var y, x, fy, fx;
    for (y = 0; y < ph; y++) {
      fy = cy + (y - halfH) * scale;
      for (x = 0; x < pw; x++) {
        fx = cx + (x - halfW) * scale;
        sum += bilinearLum(lum, w, h, fx, fy);
      }
    }
    var mean = sum / n;
    var err = 0;
    var k = 0;
    for (y = 0; y < ph; y++) {
      fy = cy + (y - halfH) * scale;
      for (x = 0; x < pw; x++, k++) {
        fx = cx + (x - halfW) * scale;
        err += Math.abs((bilinearLum(lum, w, h, fx, fy) - mean) - tpl[k]);
      }
    }
    return err / n;
  }

  // ±1px の微細な位置ズレを吸収する局所最小 Zero-Mean SAD（顔移動中の誤反応を防止）
  function minLocalSad(lum, w, h, cx, cy, pw, ph, tpl) {
    var minX = Math.ceil(pw / 2) + 1;
    var maxX = w - Math.ceil(pw / 2) - 2;
    var minY = Math.ceil(ph / 2) + 1;
    var maxY = h - Math.ceil(ph / 2) - 2;
    var bx = Math.round(cx);
    var by = Math.round(cy);
    var best = Infinity;
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        var sx = clamp(bx + dx, minX, maxX);
        var sy = clamp(by + dy, minY, maxY);
        var e = zeroMeanSad(lum, w, sx, sy, pw, ph, tpl);
        if (e < best) best = e;
      }
    }
    return best;
  }

  // 口元の暗化（口内が暗くなる変化）＋位置ズレ耐性付き Zero-Mean 変化を合わせたスコア
  function mouthDiffScore(lum, w, h, cx, cy, pw, ph, tpl, baseMean) {
    var sx = clamp(Math.round(cx), Math.ceil(pw / 2) + 1, w - Math.ceil(pw / 2) - 2);
    var sy = clamp(Math.round(cy), Math.ceil(ph / 2) + 1, h - Math.ceil(ph / 2) - 2);
    var curMean = samplePatchMean(lum, w, sx, sy, pw, ph);
    var sad = minLocalSad(lum, w, h, cx, cy, pw, ph, tpl);
    var darkBoost = Math.max(0, baseMean - curMean) * 0.65;
    return sad + darkBoost;
  }

  // 位置ズレに不変な目元コントラスト（白目と黒目の明暗差＝平均絶対偏差）。閉じると急落する。
  function patchContrast(lum, w, h, cx, cy, pw, ph) {
    var sx = clamp(Math.round(cx), Math.ceil(pw / 2) + 1, w - Math.ceil(pw / 2) - 2);
    var sy = clamp(Math.round(cy), Math.ceil(ph / 2) + 1, h - Math.ceil(ph / 2) - 2);
    var x0 = Math.round(sx - pw / 2);
    var y0 = Math.round(sy - ph / 2);
    var mean = samplePatchMean(lum, w, sx, sy, pw, ph);
    var dev = 0;
    for (var y = 0; y < ph; y++) {
      var row = (y0 + y) * w + x0;
      for (var x = 0; x < pw; x++) dev += Math.abs(lum[row + x] - mean);
    }
    return dev / (pw * ph);
  }

  function subpixelOffset(ePrev, eMid, eNext) {
    var denom = ePrev - 2 * eMid + eNext;
    if (denom <= 1e-4) return 0;
    return clamp(0.5 * (ePrev - eNext) / denom, -0.5, 0.5);
  }

  function shapeAxis(px, dz, reach) {
    var ap = Math.abs(px);
    if (ap <= dz) return 0;
    var norm = clamp((ap - dz) / Math.max(1e-4, reach - dz), 0, 1);
    // 微細域はなめらか、外側はスッと届く
    return (px < 0 ? -1 : 1) * clamp(norm * (0.76 + 0.24 * norm), 0, 1);
  }

  function createTracker(options) {
    var o = {};
    var k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    if (options) {
      for (k in options) {
        if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) o[k] = options[k];
      }
    }
    var w = o.w;
    var h = o.h;
    var n = w * h;
    var pw = o.patchW;
    var ph = o.patchH;
    var eyeW = 8;
    var eyeH = 5;
    var mouthW = 14;
    var mouthH = 7;
    var eyeOffX = 8;
    var eyeOffY = -6;
    var mouthOffY = 14;

    var tplMain = null;
    var tplMouth = new Float32Array(mouthW * mouthH);
    var eyeBaseContrastL = 20;
    var eyeBaseContrastR = 20;
    var mouthBaseMean = 128;

    var lockX = Math.round(w * 0.5);
    var lockY = Math.round(h * 0.44);
    var ax = lockX;
    var ay = lockY;
    var smoothDxPx = 0;
    var smoothDyPx = 0;
    var smoothScaleZ = 1.0;
    var lastT = null;
    var lost = true;
    var matchErr = 0;
    var blinkGauge = 0;
    var mouthGauge = 0;
    var eyeScore = 0;
    var mouthScore = 0;
    var cooldownUntil = -Infinity;
    var last = null;

    function boundsX(v, halfW) {
      return clamp(v, halfW + 2, w - halfW - 3);
    }
    function boundsY(v, halfH) {
      return clamp(v, halfH + 2, h - halfH - 3);
    }

    function captureTemplates(lum, cx, cy) {
      lockX = boundsX(Math.round(cx), Math.ceil(pw / 2) + eyeOffX);
      lockY = boundsY(Math.round(cy), Math.ceil(ph / 2) + mouthOffY + 4);
      ax = lockX;
      ay = lockY;
      tplMain = new Float32Array(pw * ph);
      extractZeroMean(lum, w, lockX, lockY, pw, ph, tplMain);
      eyeBaseContrastL = patchContrast(lum, w, h, lockX - eyeOffX, lockY + eyeOffY, eyeW, eyeH);
      eyeBaseContrastR = patchContrast(lum, w, h, lockX + eyeOffX, lockY + eyeOffY, eyeW, eyeH);
      mouthBaseMean = extractZeroMean(lum, w, lockX, lockY + mouthOffY, mouthW, mouthH, tplMouth);
      smoothDxPx = 0;
      smoothDyPx = 0;
      smoothScaleZ = 1.0;
      blinkGauge = 0;
      mouthGauge = 0;
      lost = false;
      matchErr = 0;
    }

    function makeOutput(swEvent) {
      var dx = lost ? 0 : shapeAxis(smoothDxPx, o.deadzonePx, o.reachPxX);
      var dy = lost ? 0 : shapeAxis(smoothDyPx, o.deadzonePx, o.reachPxY);
      var dz = lost ? 0 : shapeAxis(smoothScaleZ - 1.0, o.deadzoneZ, o.reachZ);
      var sc = smoothScaleZ;
      return {
        locked: tplMain !== null,
        lost: lost,
        ax: ax,
        ay: ay,
        lockX: lockX,
        lockY: lockY,
        dxPx: smoothDxPx,
        dyPx: smoothDyPx,
        scaleZ: sc,
        dx: dx,
        dy: dy,
        dz: dz,
        nx: 0.5 + dx * 0.46,
        ny: 0.5 + dy * 0.44,
        matchErr: matchErr,
        eyeScore: eyeScore,
        mouthScore: mouthScore,
        blinkGauge: blinkGauge,
        mouthGauge: mouthGauge,
        switchEvent: swEvent, // 'blink' | 'mouth' | null
        zones: {
          main: { x: ax, y: ay, w: pw * sc, h: ph * sc },
          eyeL: { x: ax - eyeOffX * sc, y: ay + eyeOffY * sc, w: eyeW, h: eyeH },
          eyeR: { x: ax + eyeOffX * sc, y: ay + eyeOffY * sc, w: eyeW, h: eyeH },
          mouth: { x: ax, y: ay + mouthOffY * sc, w: mouthW, h: mouthH }
        }
      };
    }

    function reset() {
      tplMain = null;
      lastT = null;
      ax = Math.round(w * 0.5);
      ay = Math.round(h * 0.44);
      lockX = ax;
      lockY = ay;
      smoothDxPx = 0;
      smoothDyPx = 0;
      smoothScaleZ = 1.0;
      lost = true;
      matchErr = 0;
      eyeScore = 0;
      mouthScore = 0;
      blinkGauge = 0;
      mouthGauge = 0;
      cooldownUntil = -Infinity;
      last = makeOutput(null);
    }

    function configure(patch) {
      if (!patch || typeof patch !== 'object') return optionsCopy();
      if (typeof patch.reachPxX === 'number' && Number.isFinite(patch.reachPxX)) o.reachPxX = clamp(patch.reachPxX, 2.5, 18);
      if (typeof patch.reachPxY === 'number' && Number.isFinite(patch.reachPxY)) o.reachPxY = clamp(patch.reachPxY, 2.0, 14);
      if (typeof patch.holdMs === 'number' && Number.isFinite(patch.holdMs)) o.holdMs = clamp(Math.round(patch.holdMs), 250, 1400);
      if (typeof patch.eyeThresh === 'number' && Number.isFinite(patch.eyeThresh)) o.eyeThresh = clamp(patch.eyeThresh, 6, 40);
      if (typeof patch.mouthThresh === 'number' && Number.isFinite(patch.mouthThresh)) o.mouthThresh = clamp(patch.mouthThresh, 8, 45);
      return optionsCopy();
    }

    function lock(frame, cx, cy) {
      var lum = frame && frame.lum;
      if (!lum || lum.length !== n) throw new TypeError('lum は ' + n + ' 画素');
      captureTemplates(lum, typeof cx === 'number' ? cx : w * 0.5, typeof cy === 'number' ? cy : h * 0.44);
      last = makeOutput(null);
      return last;
    }

    function step(frame, t) {
      var lum = frame && frame.lum;
      if (!lum || typeof lum.length !== 'number' || lum.length !== n) {
        throw new TypeError('lum は ' + n + ' 画素');
      }
      if (typeof t !== 'number' || !Number.isFinite(t)) {
        throw new TypeError('時刻はミリ秒の数');
      }

      if (tplMain === null) {
        captureTemplates(lum, w * 0.5, h * 0.44);
        lastT = t;
        last = makeOutput(null);
        return last;
      }

      var dt = clamp(t - lastT, 0, o.maxDtMs);
      lastT = Math.max(lastT, t);

      var minX = Math.ceil(pw / 2) + 2;
      var maxX = w - Math.ceil(pw / 2) - 3;
      var minY = Math.ceil(ph / 2) + 2;
      var maxY = h - Math.ceil(ph / 2) - 3;
      var cx0 = Math.round(ax);
      var cy0 = Math.round(ay);
      var r = o.searchR;

      // 第1段：粗探索（step=2）で高速に候補中心を見つける
      var bestX = clamp(cx0, minX, maxX);
      var bestY = clamp(cy0, minY, maxY);
      var bestErr = Infinity;
      var sy, sx, err;
      for (sy = Math.max(minY, cy0 - r); sy <= Math.min(maxY, cy0 + r); sy += 2) {
        for (sx = Math.max(minX, cx0 - r); sx <= Math.min(maxX, cx0 + r); sx += 2) {
          err = zeroMeanSad(lum, w, sx, sy, pw, ph, tplMain);
          if (err < bestErr) { bestErr = err; bestX = sx; bestY = sy; }
        }
      }

      // 第2段：精密探索（±2px, step=1）
      var fx = bestX;
      var fy = bestY;
      for (sy = Math.max(minY, bestY - 2); sy <= Math.min(maxY, bestY + 2); sy++) {
        for (sx = Math.max(minX, bestX - 2); sx <= Math.min(maxX, bestX + 2); sx++) {
          err = zeroMeanSad(lum, w, sx, sy, pw, ph, tplMain);
          if (err < bestErr) { bestErr = err; fx = sx; fy = sy; }
        }
      }

      matchErr = bestErr;
      var swEvent = null;

      if (bestErr > o.maxErr) {
        lost = true;
        blinkGauge = clamp(blinkGauge - dt / o.drainMs, 0, 1);
        mouthGauge = clamp(mouthGauge - dt / o.drainMs, 0, 1);
        smoothScaleZ += (1.0 - smoothScaleZ) * (1 - Math.exp(-dt / o.smoothTauZMs));
        last = makeOutput(null);
        return last;
      }

      lost = false;
      // 第3段：放物線サブピクセル補間（0.1px精度の顔移動）
      var eL = zeroMeanSad(lum, w, clamp(fx - 1, minX, maxX), fy, pw, ph, tplMain);
      var eR = zeroMeanSad(lum, w, clamp(fx + 1, minX, maxX), fy, pw, ph, tplMain);
      var eU = zeroMeanSad(lum, w, fx, clamp(fy - 1, minY, maxY), pw, ph, tplMain);
      var eD = zeroMeanSad(lum, w, fx, clamp(fy + 1, minY, maxY), pw, ph, tplMain);

      ax = fx + subpixelOffset(eL, bestErr, eR);
      ay = fy + subpixelOffset(eU, bestErr, eD);

      // 第4段：マルチスケール Zero-Mean SAD による実3D奥行き（Z＝顔の前後拡大率）推定
      // 顔の拡大縮小に伴う微小な上下ズレ（±1px）を同時に吸収し、Y軸ドリフトとスケール頭打ちを防ぐ
      var scaleGrid = [0.80, 0.86, 0.92, 0.98, 1.00, 1.06, 1.12, 1.18, 1.24];
      var bestSc = 1.0;
      var bestDyOff = 0;
      var bestScErr = Infinity;
      for (var si = 0; si < scaleGrid.length; si++) {
        var scTry = scaleGrid[si];
        for (var dyTry = -2; dyTry <= 2; dyTry++) {
          var se = scaledZeroMeanSad(lum, w, h, ax, clamp(ay + dyTry, minY, maxY), pw, ph, scTry, tplMain);
          if (se < bestScErr) { bestScErr = se; bestSc = scTry; bestDyOff = dyTry; }
        }
      }
      var aySc = clamp(ay + bestDyOff, minY, maxY);
      var scStep = 0.03;
      var eScL = scaledZeroMeanSad(lum, w, h, ax, aySc, pw, ph, clamp(bestSc - scStep, 0.76, 1.28), tplMain);
      var eScR = scaledZeroMeanSad(lum, w, h, ax, aySc, pw, ph, clamp(bestSc + scStep, 0.76, 1.28), tplMain);
      var rawScaleZ = clamp(bestSc + subpixelOffset(eScL, bestScErr, eScR) * scStep, 0.76, 1.28);
      // 最適スケール時の正確な顔中心Yへ微調整（前後移動によるY漏れを除去）
      var eYU = scaledZeroMeanSad(lum, w, h, ax, clamp(aySc - 1, minY, maxY), pw, ph, rawScaleZ, tplMain);
      var eYM = scaledZeroMeanSad(lum, w, h, ax, aySc, pw, ph, rawScaleZ, tplMain);
      var eYD = scaledZeroMeanSad(lum, w, h, ax, clamp(aySc + 1, minY, maxY), pw, ph, rawScaleZ, tplMain);
      ay = aySc + subpixelOffset(eYU, eYM, eYD);

      var rawDx = ax - lockX;
      var rawDy = ay - lockY;
      var s = 1 - Math.exp(-dt / o.smoothTauMs);
      var sz = 1 - Math.exp(-dt / o.smoothTauZMs);
      smoothDxPx += (rawDx - smoothDxPx) * s;
      smoothDyPx += (rawDy - smoothDyPx) * s;
      smoothScaleZ += (rawScaleZ - smoothScaleZ) * sz;

      // 顔中心＋実Zスケールに追従する「目元」「口元」センサーで長まばたき・口開けを判定
      var scNow = smoothScaleZ;
      var eLX = clamp(ax - eyeOffX * scNow, eyeW / 2 + 1, w - eyeW / 2 - 2);
      var eRX = clamp(ax + eyeOffX * scNow, eyeW / 2 + 1, w - eyeW / 2 - 2);
      var eY = clamp(ay + eyeOffY * scNow, eyeH / 2 + 1, h - eyeH / 2 - 2);
      var mX = clamp(ax, mouthW / 2 + 1, w - mouthW / 2 - 2);
      var mY = clamp(ay + mouthOffY * scNow, mouthH / 2 + 1, h - mouthH / 2 - 2);

      var curEyeL = patchContrast(lum, w, h, eLX, eY, eyeW, eyeH);
      var curEyeR = patchContrast(lum, w, h, eRX, eY, eyeW, eyeH);
      eyeScore = Math.max(0, ((eyeBaseContrastL - curEyeL) + (eyeBaseContrastR - curEyeR)) * 0.5);
      mouthScore = mouthDiffScore(lum, w, h, mX, mY, mouthW, mouthH, tplMouth, mouthBaseMean);

      var inCd = t < cooldownUntil;
      if (inCd) {
        blinkGauge = 0;
        mouthGauge = 0;
      } else {
        if (eyeScore >= o.eyeThresh) blinkGauge = clamp(blinkGauge + dt / o.holdMs, 0, 1);
        else blinkGauge = clamp(blinkGauge - dt / o.drainMs, 0, 1);

        if (mouthScore >= o.mouthThresh) mouthGauge = clamp(mouthGauge + dt / o.holdMs, 0, 1);
        else mouthGauge = clamp(mouthGauge - dt / o.drainMs, 0, 1);

        if (blinkGauge >= 1 || mouthGauge >= 1) {
          swEvent = blinkGauge >= mouthGauge ? 'blink' : 'mouth';
          blinkGauge = 0;
          mouthGauge = 0;
          cooldownUntil = t + o.cooldownMs;
        }
      }

      last = makeOutput(swEvent);
      return last;
    }

    function optionsCopy() {
      var c = {};
      for (var key in o) c[key] = o[key];
      return c;
    }

    reset();
    return {
      lock: lock,
      step: step,
      reset: reset,
      configure: configure,
      last: function () { return last; },
      options: optionsCopy
    };
  }

  // テスト・見本用のリアルな顔輝度フレーム生成（鼻筋・眉・目・口＋Zスケール＋任意の背景妨害物）
  function synthFaceFrame(spec) {
    spec = spec || {};
    var w = spec.w || DEFAULTS.w;
    var h = spec.h || DEFAULTS.h;
    var seed = spec.seed || 0;
    var lum = new Uint8Array(w * h);
    var cx = w * 0.5 + (spec.dxPx || 0);
    var cy = h * 0.44 + (spec.dyPx || 0);
    var sc = typeof spec.scale === 'number' && spec.scale > 0.5 ? spec.scale : 1.0;
    var blink = !!spec.blink;
    var mouthOpen = !!spec.mouthOpen;
    var lightShift = spec.lightShift || 0;
    var distractor = spec.distractor || null; // { x, y, r } 背景で動く妨害物

    for (var y = 0, i = 0; y < h; y++) {
      for (var x = 0; x < w; x++, i++) {
        var hash = ((x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)) >>> 0;
        var v = 42 + 16 * x / w + 8 * y / h + ((hash % 5) - 2) + lightShift;

        if (distractor) {
          var dd = Math.hypot(x - distractor.x, y - distractor.y);
          if (dd <= (distractor.r || 12)) v = 215;
        }

        // スケール反映した顔ローカル座標 (lx, ly)
        var lx = (x - cx) / sc;
        var ly = (y - cy) / sc;
        var fx = lx / 18;
        var fy = (ly - 3) / 24;
        if (fx * fx + fy * fy <= 1.0) {
          v = 165 - Math.abs(fx) * 32 - Math.abs(fy) * 16 + lightShift;
          // 鼻筋の縦ハイライト＋鼻下の影（強いアンカー特徴）
          if (Math.abs(lx) <= 2.2 && ly >= -4 && ly <= 6) v += 28;
          if (Math.abs(lx) <= 4.5 && Math.abs(ly - 7.5) <= 1.3) v -= 34;
          // 眉
          if ((Math.abs(lx + 8) <= 4.2 || Math.abs(lx - 8) <= 4.2) && Math.abs(ly + 10) <= 1.2) {
            v -= 48;
          }
          // 両目（開眼時は白目＋黒目、まばたき時は均一なまぶた明度へ変化）
          var inEyeL = Math.abs(lx + 8) <= 3.6 && Math.abs(ly + 6) <= 2.0;
          var inEyeR = Math.abs(lx - 8) <= 3.6 && Math.abs(ly + 6) <= 2.0;
          if (inEyeL || inEyeR) {
            if (blink) {
              v = 152 + lightShift;
            } else {
              var eyeC = inEyeL ? -8 : 8;
              v = Math.abs(lx - eyeC) <= 1.5 ? 28 + lightShift : 212 + lightShift;
            }
          }
          // 口（閉口時は細い線、開口時は大きく暗い口内）
          if (mouthOpen) {
            var mx = lx / 5.5;
            var my = (ly - 14) / 3.4;
            if (mx * mx + my * my <= 1.0) v = 26 + lightShift;
          } else {
            if (Math.abs(lx) <= 5.5 && Math.abs(ly - 14) <= 0.9) v = 105 + lightShift;
          }
        }
        lum[i] = clamp(Math.round(v), 0, 255);
      }
    }
    return { w: w, h: h, lum: lum };
  }

  return {
    DEFAULTS: DEFAULTS,
    createTracker: createTracker,
    synthFaceFrame: synthFaceFrame
  };
}));
