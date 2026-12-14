// HEX AURA M3 — Pure In-Memory Local Vision Kernel (YCbCr + Adaptive Exposure + Dual Face/Hand Tracking)
// Zero DOM, zero network, zero persistent storage. Processes 96x72 RGBA in fixed pre-allocated buffers
// and zeroes all buffers immediately on reset().
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HexVisionCore = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function createVisionCore(width, height) {
    const W = width || 96;
    const H = height || 72;
    const GW = (W / 2) | 0;
    const GH = (H / 2) | 0;
    const N = GW * GH;

    const mask = new Uint8Array(N);
    const lab = new Int16Array(N);
    const prevLuma = new Uint8Array(N);
    const stack = new Int32Array(N);
    let hasPrevLuma = false;

    function reset() {
      mask.fill(0);
      lab.fill(0);
      prevLuma.fill(0);
      hasPrevLuma = false;
    }

    // Analyzes a 96x72 RGBA Uint8ClampedArray / Uint8Array in-memory without retaining it.
    function analyze(rgbaData) {
      if (!rgbaData || rgbaData.length < W * H * 4) {
        return {
          face: null,
          hand: null,
          blobs: [],
          lighting: { meanL: 0, contrast: 0, condition: 'dim', quality: 0 }
        };
      }

      // 1) Scene Grey-World White Balance + Luminance & Contrast Profiling
      let mr = 0, mg = 0, mb = 0, cnt = 0;
      let minL = 255, maxL = 0;
      let brightPix = 0;
      for (let i = 0; i < rgbaData.length; i += 28) {
        const r = rgbaData[i], g = rgbaData[i + 1], b = rgbaData[i + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        mr += r; mg += g; mb += b; cnt++;
        if (l < minL) minL = l;
        if (l > maxL) maxL = l;
        if (l > 215) brightPix++;
      }
      mr /= Math.max(1, cnt);
      mg /= Math.max(1, cnt);
      mb /= Math.max(1, cnt);

      const mAll = (mr + mg + mb) / 3 + 1e-3;
      const kr = clamp(mAll / (mr + 1e-3), 0.65, 1.48);
      const kg = clamp(mAll / (mg + 1e-3), 0.68, 1.42);
      const kb = clamp(mAll / (mb + 1e-3), 0.65, 1.52);

      const meanL = 0.299 * mr + 0.587 * mg + 0.114 * mb;
      const contrast = maxL - minL;
      const brightRatio = brightPix / Math.max(1, cnt);

      // Classify lighting condition & compute adaptive exposure gain
      let condition = 'normal';
      let expGain = 1.0;
      let lightQuality = 1.0;
      if (meanL < 62) {
        condition = 'dim';
        expGain = clamp(105 / Math.max(18, meanL), 1.25, 2.8);
        lightQuality = meanL < 24 ? 0.52 : 0.78;
      } else if (meanL > 195 && brightRatio > 0.35) {
        condition = contrast > 85 ? 'backlit' : 'bright';
        expGain = clamp(155 / Math.max(195, meanL), 0.72, 0.90);
        lightQuality = 0.76;
      } else if (brightRatio > 0.28 && contrast > 110) {
        condition = 'backlit';
        expGain = 0.92;
        lightQuality = 0.84;
      }

      const minSum = condition === 'dim' ? 18 : 38;
      const minLuma = condition === 'dim' ? meanL * 0.16 : meanL * 0.24;

      // 2) Dual YCbCr + Normalized-RGB Skin Classification on 48x36 grid
      for (let gy = 0; gy < GH; gy++) {
        const yOff = (gy * 2) * W;
        for (let gx = 0; gx < GW; gx++) {
          const k = gy * GW + gx;
          const idx = (yOff + gx * 2) * 4;
          const rawR = rgbaData[idx];
          const rawG = rgbaData[idx + 1];
          const rawB = rgbaData[idx + 2];
          const rawL = 0.299 * rawR + 0.587 * rawG + 0.114 * rawB;

          const r = clamp(rawR * kr * expGain, 0, 255);
          const g = clamp(rawG * kg * expGain, 0, 255);
          const b = clamp(rawB * kb * expGain, 0, 255);
          const sum = r + g + b + 1e-3;

          const rn = r / sum;
          const gn = g / sum;
          const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

          const rgbOk = (r > b && rn - gn > 0.038 && rn > 0.33 && rn < 0.65 && gn > 0.21 && gn < 0.40);
          const yccOk = (cb >= 74 && cb <= 130 && cr >= 131 && cr <= 178);

          mask[k] = (sum > minSum && rawL > minLuma && (rgbOk || (yccOk && r > b))) ? 1 : 0;
          lab[k] = 0;
        }
      }

      // 3) Connected Components + Temporal Frame-Difference Motion Weighting
      const blobs = [];
      let nl = 0;
      for (let k0 = 0; k0 < N; k0++) {
        if (!mask[k0] || lab[k0]) continue;
        nl++;
        lab[k0] = nl;
        let sp = 0;
        stack[sp++] = k0;
        let c = 0, sx = 0, sy = 0, x0 = GW, x1 = 0, y0 = GH, y1 = 0, motSum = 0;

        while (sp > 0) {
          const k = stack[--sp];
          const x = k % GW;
          const y = (k / GW) | 0;
          const idx = ((y * 2) * W + x * 2) * 4;
          const curL = (0.299 * rgbaData[idx] + 0.587 * rgbaData[idx + 1] + 0.114 * rgbaData[idx + 2]) | 0;
          if (hasPrevLuma) motSum += Math.abs(curL - prevLuma[k]);
          prevLuma[k] = curL;
          c++; sx += x; sy += y;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;

          if (x > 0 && mask[k - 1] && !lab[k - 1]) { lab[k - 1] = nl; stack[sp++] = k - 1; }
          if (x < GW - 1 && mask[k + 1] && !lab[k + 1]) { lab[k + 1] = nl; stack[sp++] = k + 1; }
          if (y > 0 && mask[k - GW] && !lab[k - GW]) { lab[k - GW] = nl; stack[sp++] = k - GW; }
          if (y < GH - 1 && mask[k + GW] && !lab[k + GW]) { lab[k + GW] = nl; stack[sp++] = k + GW; }
        }

        if (c >= 12) {
          const avgMot = hasPrevLuma ? (motSum / c) : 0;
          const motBoost = Math.min(1.8, avgMot / 9);
          const cx = (sx / c) / GW;
          const cy = (sy / c) / GH;
          const centerBias = 1.0 - Math.min(0.45, Math.hypot(cx - 0.5, cy - 0.45));
          blobs.push({
            cx: cx, cy: cy, area: c,
            x0: x0, x1: x1, y0: y0, y1: y1,
            avgMot: avgMot,
            handScore: c * (0.45 + motBoost),
            faceScore: c * (0.70 + centerBias * 0.65)
          });
        }
      }
      hasPrevLuma = true;

      // 4) Dual-Target Separation: Primary Face Anchor + Secondary Active Hand Blob
      let face = null;
      let hand = null;
      if (blobs.length > 0) {
        let bestFaceIdx = -1;
        let bestFaceScore = 0;
        for (let i = 0; i < blobs.length; i++) {
          const b = blobs[i];
          if (b.area >= 42 && b.faceScore > bestFaceScore) {
            bestFaceScore = b.faceScore;
            bestFaceIdx = i;
          }
        }
        if (bestFaceIdx >= 0) {
          const fb = blobs[bestFaceIdx];
          // Multi-zone eye-band dark ratio (bilateral left & right eye bands inside upper face)
          const bx0 = Math.max(0, Math.floor((fb.x0 + (fb.x1 - fb.x0) * 0.18) * 2));
          const bx1 = Math.min(W - 1, Math.floor((fb.x0 + (fb.x1 - fb.x0) * 0.82) * 2));
          const by0 = Math.max(0, Math.floor((fb.y0 + (fb.y1 - fb.y0) * 0.28) * 2));
          const by1 = Math.min(H - 1, Math.floor((fb.y0 + (fb.y1 - fb.y0) * 0.48) * 2));
          let darkCnt = 0, pix = 0, leftL = 0, rightL = 0, lCnt = 0, rCnt = 0;
          const midX = (bx0 + bx1) * 0.5;
          const darkThresh = Math.max(14, meanL * (condition === 'dim' ? 0.52 : 0.60));
          for (let y = by0; y <= by1; y++) {
            const row = y * W;
            for (let x = bx0; x <= bx1; x++) {
              const idx = (row + x) * 4;
              const L = 0.299 * rgbaData[idx] + 0.587 * rgbaData[idx + 1] + 0.114 * rgbaData[idx + 2];
              if (L < darkThresh) darkCnt++;
              if (x < midX) { leftL += L; lCnt++; } else { rightL += L; rCnt++; }
              pix++;
            }
          }
          const eyeDarkRatio = pix > 8 ? (darkCnt / pix) : 0;
          const yawBalance = (lCnt > 0 && rCnt > 0) ? clamp(((leftL / lCnt) - (rightL / rCnt)) / 128, -1, 1) : 0;
          face = {
            cx: fb.cx, cy: fb.cy, area: fb.area,
            x0: fb.x0, x1: fb.x1, y0: fb.y0, y1: fb.y1,
            eyeDarkRatio: eyeDarkRatio,
            eyePix: pix,
            yawBalance: yawBalance
          };
        }

        // Choose active hand blob: prefer non-face motion-weighted blob when face exists, else best blob
        let bestHandScore = 0;
        for (let i = 0; i < blobs.length; i++) {
          const b = blobs[i];
          if (i === bestFaceIdx && blobs.length >= 2) continue;
          if (b.area <= 720 && b.handScore > bestHandScore) {
            bestHandScore = b.handScore;
            hand = b;
          }
        }
      }

      return {
        face: face,
        hand: hand,
        blobs: blobs,
        lighting: {
          meanL: meanL,
          contrast: contrast,
          condition: condition,
          quality: lightQuality
        }
      };
    }

    return {
      analyze: analyze,
      reset: reset,
      get width() { return W; },
      get height() { return H; }
    };
  }

  return { createVisionCore: createVisionCore };
}));
