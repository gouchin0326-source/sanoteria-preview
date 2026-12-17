// Neko Musou — Zero-GC Hand Orientation & 21-Point Compatible Tracking Engine (S01-G)
// Zero external network calls, zero biometric storage, <0.8ms per frame.
// Supports both:
//   1. Built-in offline Geometric Hand Skeleton (PCA orientation + 36-bin polar fingertip peaks + pinch/fist/open)
//   2. Optional native 21-point MediaPipe Hand Landmarker bridge via window.__NEKO_HAND_BRIDGE__(landmarks21)
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function makeOneEuro(minCut = 1.6, beta = 0.08) {
    let x = 0, dx = 0, init = false;
    return {
      reset(v = 0) { x = v; dx = 0; init = false; },
      filter(val, dt) {
        if (!init) { x = val; dx = 0; init = true; return val; }
        const edt = Math.max(0.008, dt);
        const ad = 1 / (1 + 1 / (6.283 * 1.0 * edt));
        dx = dx + ad * ((val - x) / edt - dx);
        const cut = minCut + beta * Math.abs(dx);
        const ax = 1 / (1 + 1 / (6.283 * cut * edt));
        x = x + ax * (val - x);
        return x;
      }
    };
  }

  function createHandEngine(opts) {
    const cvW = (opts && opts.cvW) || 128;
    const cvH = (opts && opts.cvH) || 96;
    const N = cvW * cvH;

    // Pre-allocated Zero-GC buffers
    let bgLuma = null;
    let prevLuma = null;
    const polarMaxR = new Float32Array(36);
    const polarTipX = new Float32Array(36);
    const polarTipY = new Float32Array(36);
    const fgXs = new Uint8Array(N);
    const fgYs = new Uint8Array(N);

    const euroX = makeOneEuro(1.15, 0.045);
    const euroY = makeOneEuro(1.15, 0.045);
    const euroZ = makeOneEuro(1.1, 0.04);
    const euroRoll = makeOneEuro(1.6, 0.05);
    const euroYaw = makeOneEuro(1.8, 0.06);

    const state = {
      source: 'cv', // 'cv' | 'landmarks21'
      locked: false,
      calibrated: false,
      originX: 0.5, originY: 0.5, originScale: 0.22,
      trackX: cvW * 0.5, trackY: cvH * 0.5, lostT: 1.0,
      nx: 0, ny: 0, nz: 0,
      vx: 0, vy: 0, vz: 0,
      prevX: 0, prevY: 0, prevZ: 0,
      dirX: 0, dirY: -1,
      handYaw: 0,
      handRoll: 0,
      tipX: 0, tipY: 0,
      pose: 'none', // 'none' | 'open' | 'fist' | 'pinch' | 'point'
      pinch: false,
      petSpeed: 0,
      peaks: 0,
      fillRatio: 0,
      pixAspect: 1,
      fistFrames: 0,
      openFrames: 0,
      pinchFrames: 0,
      openHoldTime: 0,
      wasFist: false,
      bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, rawX: cvW * 0.5, rawY: cvH * 0.5, tipPxX: cvW * 0.5, tipPxY: cvH * 0.4 }
    };

    function reset() {
      bgLuma = null;
      prevLuma = null;
      state.locked = false;
      state.calibrated = false;
      state.lostT = 1.0;
      state.fistFrames = 0;
      state.openFrames = 0;
      state.pinchFrames = 0;
      state.openHoldTime = 0;
      state.wasFist = false;
      state.pose = 'none';
      state.pinch = false;
      state.petSpeed = 0;
      state.nx = 0; state.ny = 0; state.nz = 0;
      state.vx = 0; state.vy = 0; state.vz = 0;
      state.prevX = 0; state.prevY = 0; state.prevZ = 0;
      euroX.reset(0); euroY.reset(0); euroZ.reset(0);
      euroRoll.reset(0); euroYaw.reset(0);
    }

    // Native 21-point MediaPipe Hand Landmarker bridge (optional high-precision upgrade)
    function injectLandmarks21(lm, dt) {
      if (!lm || lm.length < 21) {
        state.lostT += dt;
        state.locked = false;
        state.pose = 'none';
        state.openHoldTime = 0;
        return state;
      }
      const cDt = Math.max(0.016, dt);
      state.source = 'landmarks21';
      state.lostT = 0;
      state.locked = true;

      // Mirror X for front camera natural control
      const wrist = lm[0], thumbTip = lm[4], idxMcp = lm[5], idxTip = lm[8], midMcp = lm[9], midTip = lm[12], ringTip = lm[16], pinkyTip = lm[20];
      const cx = 1 - midMcp.x;
      const cy = midMcp.y;
      const palmLen = Math.max(0.05, Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y));
      if (!state.calibrated) {
        state.originX = 0.50; state.originY = 0.56; state.originScale = palmLen; state.calibrated = true;
      }

      // Direct 1:1 screen-center absolute steering so moving hand L/R/U/D steers the cat reliably
      let fx = euroX.filter(clamp((cx - 0.50) / 0.30, -1, 1), cDt);
      let fy = euroY.filter(clamp((cy - 0.56) / 0.28, -1, 1), cDt);
      const fz = euroZ.filter(clamp((palmLen / state.originScale - 1.0) * 2.0, -1, 1), cDt);
      if (Math.hypot(fx, fy) < 0.025) { fx = 0; fy = 0; }
      state.vx = (fx - state.prevX) / cDt;
      state.vy = (fy - state.prevY) / cDt;
      state.vz = (fz - state.prevZ) / cDt;
      state.nx = clamp(fx, -1, 1); state.ny = clamp(fy, -1, 1); state.nz = fz;
      state.prevX = fx; state.prevY = fy; state.prevZ = fz;

      // Hand orientation vector (wrist -> middle MCP)
      const dx = (1 - midMcp.x) - (1 - wrist.x);
      const dy = midMcp.y - wrist.y;
      const dLen = Math.hypot(dx, dy) || 1;
      state.dirX = dx / dLen;
      state.dirY = dy / dLen;
      state.handRoll = euroRoll.filter(clamp(Math.atan2(dx, -dy) * 0.9, -0.65, 0.65), cDt);
      state.handYaw = euroYaw.filter(Math.atan2(state.dirX, state.dirY), cDt);

      // Index tip normalized screen coordinate
      state.tipX = clamp(((1 - idxTip.x) - 0.50) / 0.30, -1, 1);
      state.tipY = clamp((idxTip.y - 0.56) / 0.28, -1, 1);

      // Pinch distance (thumb tip 4 <-> index tip 8) normalized by palm length
      const pinchRatio = Math.hypot(thumbTip.x - idxTip.x, thumbTip.y - idxTip.y) / palmLen;
      const extCount =
        (Math.hypot(idxTip.x - wrist.x, idxTip.y - wrist.y) > palmLen * 1.45 ? 1 : 0) +
        (Math.hypot(midTip.x - wrist.x, midTip.y - wrist.y) > palmLen * 1.45 ? 1 : 0) +
        (Math.hypot(ringTip.x - wrist.x, ringTip.y - wrist.y) > palmLen * 1.35 ? 1 : 0) +
        (Math.hypot(pinkyTip.x - wrist.x, pinkyTip.y - wrist.y) > palmLen * 1.25 ? 1 : 0);

      const rawPinch = pinchRatio < 0.36;
      const rawFist = !rawPinch && extCount === 0;
      if (rawPinch) { state.pinchFrames = Math.min(6, state.pinchFrames + 1); state.fistFrames = 0; state.openFrames = 0; }
      else if (rawFist) { state.fistFrames = Math.min(6, state.fistFrames + 1); state.openFrames = 0; state.pinchFrames = 0; }
      else { state.openFrames = Math.min(6, state.openFrames + 1); state.fistFrames = 0; state.pinchFrames = 0; }

      state.pinch = state.pinchFrames >= 2;
      state.peaks = extCount;
      state.pose = state.pinch ? 'pinch' : (state.fistFrames >= 3 ? 'fist' : (extCount === 1 ? 'point' : 'open'));
      state.openHoldTime = (state.pose === 'open') ? (state.openHoldTime + cDt) : 0;
      state.petSpeed = (state.pose === 'open') ? Math.hypot(state.vx, state.vy) : 0;
      return state;
    }

    // Built-in offline Geometric Hand Skeleton (PCA orientation + 36-bin polar fingertip peaks)
    function processImageData(img, mode, cDt) {
      state.source = 'cv';
      if (!prevLuma) prevLuma = new Uint8Array(N);
      if (!bgLuma) {
        bgLuma = new Float32Array(N);
        for (let idx = 0; idx < N; idx++) {
          const i = idx * 4;
          const l = (img[i] * 3 + img[i + 1] * 6 + img[i + 2]) >> 4;
          bgLuma[idx] = l;
          prevLuma[idx] = l;
        }
        return state;
      }

      const useWindow = (mode === 'hand' && state.lostT < 0.35);
      const winR = 24;
      let sx = 0, sy = 0, wSum = 0, cnt = 0;
      let minX = cvW, maxX = 0, minY = cvH, maxY = 0;

      for (let y = 4; y < cvH - 4; y += 2) {
        for (let x = 4; x < cvW - 4; x += 2) {
          const idx = y * cvW + x;
          const i = idx * 4;
          const r = img[i], g = img[i + 1], b = img[i + 2];
          const luma = (r * 3 + g * 6 + b) >> 4;
          const motion = Math.abs(luma - prevLuma[idx]);
          const bgDiff = Math.abs(luma - bgLuma[idx]);
          prevLuma[idx] = luma;
          // Adapt static background (wall/face) slowly so only foreground hand stands out
          if (motion < 6 && (!useWindow || Math.abs(x - state.trackX) > winR || Math.abs(y - state.trackY) > winR)) {
            bgLuma[idx] = bgLuma[idx] * 0.96 + luma * 0.04;
          }

          const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          if (!(r > 62 && cr > 133 && cr < 176 && cb > 76 && cb < 128)) continue;

          if (mode === 'hand') {
            const dxW = Math.abs(x - state.trackX), dyW = Math.abs(y - state.trackY);
            const inWin = useWindow && dxW < winR && dyW < winR;
            const isFg = (bgDiff > 11 || motion > 10);
            if (!isFg && !(inWin && dxW < 17 && dyW < 17)) continue;
            const w = isFg ? (inWin ? 4.0 : 2.5) : 1.0;
            sx += x * w; sy += y * w; wSum += w;
            fgXs[cnt] = x; fgYs[cnt] = y; cnt++;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          } else {
            const w = motion > 12 ? 2.5 : 1.0;
            sx += x * w; sy += y * w; wSum += w;
            fgXs[cnt] = x; fgYs[cnt] = y; cnt++;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }

      if (cnt < 18) {
        state.lostT += cDt;
        state.locked = false;
        state.pose = 'none';
        state.pinch = false;
        state.petSpeed = 0;
        state.openHoldTime = 0;
        return state;
      }

      state.lostT = 0;
      state.locked = true;
      const rawX = sx / wSum;
      const rawY = sy / wSum;
      state.trackX = lerp(state.trackX, rawX, 0.55);
      state.trackY = lerp(state.trackY, rawY, 0.55);

      const cx = rawX / cvW;
      const cy = rawY / cvH;
      const boxW = Math.max(2, maxX - minX);
      const boxH = Math.max(2, maxY - minY);
      const bw = Math.max(0.05, boxW / cvW);
      const bh = Math.max(0.05, boxH / cvH);
      const pixAspect = boxH / boxW;
      const scale = Math.hypot(bw, bh);
      const fillRatio = (cnt * 4) / Math.max(1, boxW * boxH);

      state.fillRatio = +fillRatio.toFixed(3);
      state.pixAspect = +pixAspect.toFixed(3);

      // Compute 2nd central moments (PCA principal axis) + 36-bin polar fingertip envelope
      let mu20 = 0, mu02 = 0, mu11 = 0;
      polarMaxR.fill(0);
      let bestTipR = 0, tipPxX = rawX, tipPxY = rawY;
      for (let k = 0; k < cnt; k++) {
        const dx = fgXs[k] - rawX;
        const dy = fgYs[k] - rawY;
        mu20 += dx * dx;
        mu02 += dy * dy;
        mu11 += dx * dy;
        const r = Math.hypot(dx, dy);
        let ang = Math.atan2(dy, dx);
        if (ang < 0) ang += 6.2831853;
        const bin = Math.min(35, (ang * 5.729578) | 0);
        if (r > polarMaxR[bin]) {
          polarMaxR[bin] = r;
          polarTipX[bin] = fgXs[k];
          polarTipY[bin] = fgYs[k];
        }
        if (dy < 4 && r > bestTipR) {
          bestTipR = r;
          tipPxX = fgXs[k];
          tipPxY = fgYs[k];
        }
      }

      // Count distinct upper fingertip peaks in polar profile (distinguishes fist vs pinch vs open palm)
      let rMean = 0, rBins = 0;
      for (let b = 0; b < 36; b++) {
        if (polarMaxR[b] > 0) { rMean += polarMaxR[b]; rBins++; }
      }
      rMean = rBins > 0 ? rMean / rBins : 1;
      let peaks = 0;
      for (let b = 18; b < 36; b++) {
        const prev = polarMaxR[(b + 35) % 36];
        const curr = polarMaxR[b];
        const next = polarMaxR[(b + 1) % 36];
        if (curr > rMean * 1.18 && curr >= prev && curr >= next && curr > 11) {
          peaks++;
        }
      }
      state.peaks = peaks;

      // Principal axis orientation (PCA major eigenvector) -> noise-free handRoll & handYaw!
      const pcaAng = 0.5 * Math.atan2(2 * mu11, mu20 - mu02);
      let dirX = Math.cos(pcaAng);
      let dirY = Math.sin(pcaAng);
      // Always orient principal axis upward (from wrist toward fingertips: dirY <= 0)
      if (dirY > 0) { dirX = -dirX; dirY = -dirY; }
      state.dirX = dirX;
      state.dirY = dirY;
      // Tilt angle relative to vertical up (-Y): positive = tilted right, negative = tilted left
      const rawTilt = Math.atan2(dirX, -dirY);
      state.handRoll = euroRoll.filter(clamp(rawTilt * 0.9, -0.65, 0.65), cDt);
      state.handYaw = euroYaw.filter(Math.atan2(dirX, dirY), cDt);
      // Project tip indicator along principal axis for clear PiP visual feedback
      const axisLen = Math.max(10, Math.min(24, boxH * 0.65));
      tipPxX = clamp(rawX + dirX * axisLen, 2, cvW - 2);
      tipPxY = clamp(rawY + dirY * axisLen, 2, cvH - 2);

      state.bbox.minX = minX; state.bbox.minY = minY;
      state.bbox.maxX = maxX; state.bbox.maxY = maxY;
      state.bbox.rawX = rawX; state.bbox.rawY = rawY;
      state.bbox.tipPxX = tipPxX; state.bbox.tipPxY = tipPxY;

      if (!state.calibrated) {
        state.originX = mode === 'hand' ? 0.50 : cx;
        state.originY = mode === 'hand' ? 0.56 : cy;
        state.originScale = scale;
        state.calibrated = true;
      }

      if (mode === 'hand') {
        // Direct 1:1 screen-center absolute steering with micro-jitter hysteresis so cat never trembles
        let fx = euroX.filter(clamp((cx - 0.50) / 0.30, -1, 1), cDt);
        let fy = euroY.filter(clamp((cy - 0.56) / 0.28, -1, 1), cDt);
        const fz = euroZ.filter(clamp(((scale / state.originScale) - 1.0) * 1.8, -1, 1), cDt);
        if (Math.hypot(fx, fy) < 0.03) { fx = 0; fy = 0; }
        const stepDelta = Math.hypot(fx - state.prevX, fy - state.prevY);
        if (stepDelta < 0.018) {
          fx = lerp(state.prevX, fx, 0.16);
          fy = lerp(state.prevY, fy, 0.16);
        }
        state.vx = (fx - state.prevX) / cDt;
        state.vy = (fy - state.prevY) / cDt;
        state.vz = (fz - state.prevZ) / cDt;
        state.nx = clamp(fx, -1, 1); state.ny = clamp(fy, -1, 1); state.nz = fz;
        state.prevX = fx; state.prevY = fy; state.prevZ = fz;
        state.tipX = clamp(((tipPxX / cvW) - 0.50) / 0.30, -1, 1);
        state.tipY = clamp(((tipPxY / cvH) - 0.56) / 0.28, -1, 1);

        // Classify Fist vs Pinch vs Open-Palm using fillRatio + pixel aspect + polar peaks
        const rawFist = fillRatio > 0.58 && pixAspect < 1.25 && peaks <= 1;
        const rawPinch = !rawFist && pixAspect > 1.22 && fillRatio >= 0.36 && fillRatio <= 0.62 && peaks >= 1 && peaks <= 2;

        if (rawFist) {
          state.fistFrames = Math.min(6, state.fistFrames + 1);
          state.openFrames = 0; state.pinchFrames = 0;
        } else if (rawPinch) {
          state.pinchFrames = Math.min(6, state.pinchFrames + 1);
          state.fistFrames = 0; state.openFrames = 0;
        } else {
          state.openFrames = Math.min(6, state.openFrames + 1);
          state.fistFrames = 0; state.pinchFrames = 0;
        }

        state.pinch = state.pinchFrames >= 2;
        if (state.fistFrames >= 3) state.pose = 'fist';
        else if (state.pinch) state.pose = 'pinch';
        else if (state.openFrames >= 2) state.pose = 'open';
        state.openHoldTime = (state.pose === 'open') ? (state.openHoldTime + cDt) : 0;
        state.petSpeed = (state.pose === 'open') ? Math.hypot(state.vx, state.vy) : 0;
      } else {
        // Face mode: subtle handheld phone/head tilt micro-movement with smooth jitter suppression
        const rawFx = clamp((cx - state.originX) / 0.13, -1, 1);
        const rawFy = clamp((cy - state.originY) / 0.13, -1, 1);
        let fx = euroX.filter(Math.sign(rawFx) * Math.pow(Math.abs(rawFx), 1.15), cDt);
        let fy = euroY.filter(Math.sign(rawFy) * Math.pow(Math.abs(rawFy), 1.15), cDt);
        if (Math.hypot(fx, fy) < 0.032) { fx = 0; fy = 0; }
        if (Math.hypot(fx - state.prevX, fy - state.prevY) < 0.018) {
          fx = lerp(state.prevX, fx, 0.14);
          fy = lerp(state.prevY, fy, 0.14);
        }
        const cosCorr = Math.max(0.75, Math.cos(fx * 0.52));
        const fz = euroZ.filter(clamp((((scale / cosCorr) / state.originScale) - 1.0) * 2.0, -1, 1), cDt);
        state.vx = (fx - state.prevX) / cDt;
        state.vy = (fy - state.prevY) / cDt;
        state.vz = (fz - state.prevZ) / cDt;
        state.nx = fx; state.ny = fy; state.nz = fz;
        state.prevX = fx; state.prevY = fy; state.prevZ = fz;
        state.tipX = fx; state.tipY = fy;
        state.pose = 'open';
        state.pinch = false;
        state.openHoldTime = 0;
        state.petSpeed = 0;
      }

      return state;
    }

    return { state, reset, processImageData, injectLandmarks21 };
  }

  global.NekoHandEngine = { create: createHandEngine };
})(window);
