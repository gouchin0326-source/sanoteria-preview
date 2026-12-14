// HEX AURA M1.5 — Built-in Zero-Storage Camera & Tilt Providers wired onto HexInputHub
// Upgrades over v1:
//  - Built on pluggable HexInputHub (standardized InputFrame contract + registerProvider extension point)
//  - Temporal frame-difference motion weighting (prevLuma) suppresses static beige walls/curtains
//  - Adaptive low-light / bright-window exposure threshold guard
//  - Real-time tracking confidence (0..1) surfaced to HUD signal dot
// Strictly in-memory 96x72 RGBA processing. Zero frames saved, zero network requests,
// immediate MediaStream track stop on visibilitychange / pagehide / mode switch.
(function (root) {
  'use strict';

  function createSensors(videoEl, canvasEl, callbacks) {
    const hub = root.HexInputHub.createInputHub(callbacks);
    const cCtx = canvasEl.getContext('2d', { willReadFrequently: true });
    const W = 96, H = 72, GW = 48, GH = 36, N = GW * GH;
    const mask = new Uint8Array(N);
    const lab = new Int16Array(N);
    const prevLuma = new Uint8Array(N);
    let hasPrevLuma = false;

    let stream = null;
    let lastAnalyze = 0;

    const hand = { prevX: null, prevY: null, sx: 0.5, sy: 0.5, areaBase: null, diveSmooth: 0, hist: [], coolUntil: 0, present: false };
    const face = { nx: null, ny: null, areaBase: null, diveSmooth: 0, eyeBase: null, closed: false, closeStart: 0, present: false };
    let tiltBase = null;
    let tiltEmit = null;
    let tiltActive = false;

    function resetTrackers() {
      hand.prevX = null; hand.prevY = null; hand.areaBase = null; hand.diveSmooth = 0; hand.hist.length = 0; hand.present = false;
      face.nx = null; face.ny = null; face.areaBase = null; face.diveSmooth = 0; face.eyeBase = null; face.closed = false; face.present = false;
      tiltBase = null;
      hasPrevLuma = false;
    }

    function stopStream() {
      if (stream) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        stream = null;
      }
      if (videoEl) videoEl.srcObject = null;
      mask.fill(0);
      lab.fill(0);
      prevLuma.fill(0);
      resetTrackers();
    }

    async function startCamera(readyKey, emitStatus) {
      stopStream();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        emitStatus(false, 'cam_unsupported', 0);
        return false;
      }
      emitStatus(true, 'cam_starting', 0.35);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false
        });
        videoEl.srcObject = stream;
        await videoEl.play();
        resetTrackers();
        emitStatus(true, readyKey, 0.5);
        return true;
      } catch (_) {
        stopStream();
        emitStatus(false, 'cam_denied', 0);
        return false;
      }
    }

    function analyzeFrame(now, mode, ingest) {
      if (!stream || videoEl.readyState < 2) return;
      if (now - lastAnalyze < 40) return; // ~25Hz low-power sensing
      lastAnalyze = now;

      cCtx.save();
      cCtx.scale(-1, 1);
      cCtx.drawImage(videoEl, -W, 0, W, H);
      cCtx.restore();
      const d = cCtx.getImageData(0, 0, W, H).data;

      // Grey-world white balance + scene brightness measurement
      let mr = 0, mg = 0, mb = 0, cnt = 0;
      for (let i = 0; i < d.length; i += 28) { mr += d[i]; mg += d[i + 1]; mb += d[i + 2]; cnt++; }
      mr /= cnt; mg /= cnt; mb /= cnt;
      const mAll = (mr + mg + mb) / 3 + 1e-3;
      const kr = Math.max(0.72, Math.min(1.38, mAll / (mr + 1e-3)));
      const kg = Math.max(0.72, Math.min(1.38, mAll / (mg + 1e-3)));
      const kb = Math.max(0.72, Math.min(1.38, mAll / (mb + 1e-3)));
      const meanL = 0.299 * mr + 0.587 * mg + 0.114 * mb;

      // M1.5: Adaptive exposure guard for dim rooms (<55) & bright windows (>200)
      const minSum = meanL < 55 ? 24 : 45;
      const minLuma = meanL < 55 ? meanL * 0.20 : meanL * 0.30;
      const lightQuality = (meanL >= 35 && meanL <= 220) ? 1.0 : 0.65;

      for (let gy = 0; gy < GH; gy++) {
        for (let gx = 0; gx < GW; gx++) {
          const k = gy * GW + gx;
          const i = ((gy * 2) * W + gx * 2) * 4;
          const r = d[i] * kr, g = d[i + 1] * kg, b = d[i + 2] * kb;
          const s = r + g + b + 1e-3;
          const L = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const rn = r / s, gn = g / s;
          mask[k] = (s > minSum && L > minLuma && r > b && rn - gn > 0.045 && rn > 0.34 && rn < 0.64 && gn > 0.22 && gn < 0.39) ? 1 : 0;
          lab[k] = 0;
        }
      }

      // Connected components with temporal frame-difference motion scoring
      const blobs = [];
      let nl = 0;
      const stack = [];
      for (let k0 = 0; k0 < N; k0++) {
        if (!mask[k0] || lab[k0]) continue;
        nl++; lab[k0] = nl; stack.push(k0);
        let c = 0, sx = 0, sy = 0, x0 = GW, x1 = 0, y0 = GH, y1 = 0, motSum = 0;
        while (stack.length) {
          const k = stack.pop();
          const x = k % GW, y = (k / GW) | 0;
          const idx = ((y * 2) * W + x * 2) * 4;
          const curL = (0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]) | 0;
          if (hasPrevLuma) motSum += Math.abs(curL - prevLuma[k]);
          prevLuma[k] = curL;
          c++; sx += x; sy += y;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x > 0 && mask[k - 1] && !lab[k - 1]) { lab[k - 1] = nl; stack.push(k - 1); }
          if (x < GW - 1 && mask[k + 1] && !lab[k + 1]) { lab[k + 1] = nl; stack.push(k + 1); }
          if (y > 0 && mask[k - GW] && !lab[k - GW]) { lab[k - GW] = nl; stack.push(k - GW); }
          if (y < GH - 1 && mask[k + GW] && !lab[k + GW]) { lab[k + GW] = nl; stack.push(k + GW); }
        }
        if (c >= 12) {
          const avgMot = hasPrevLuma ? (motSum / c) : 0;
          const motBoost = Math.min(1.5, avgMot / 10);
          blobs.push({
            cx: (sx / c) / GW, cy: (sy / c) / GH, area: c,
            x0: x0, x1: x1, y0: y0, y1: y1,
            score: c * (0.55 + motBoost)
          });
        }
      }
      hasPrevLuma = true;
      blobs.sort(function (a, b) { return b.score - a.score; });

      if (mode === 'hand') {
        let hb = blobs[0];
        if (blobs.length >= 2 && blobs[0].area > 160 && Math.abs(blobs[0].cx - 0.5) < 0.22 && blobs[1].area >= 16) {
          hb = blobs[1];
        }
        if (!hb || hb.area > 700) {
          hand.present = false;
          hand.prevX = null;
          ingest({ confidence: 0.1, statusKey: 'hand_wait' });
          return;
        }
        hand.present = true;
        hand.sx = hand.sx * 0.64 + hb.cx * 0.36;
        hand.sy = hand.sy * 0.64 + hb.cy * 0.36;
        let steerX = 0, steerY = 0;
        if (hand.prevX !== null) {
          const dx = hand.sx - hand.prevX;
          const dy = hand.sy - hand.prevY;
          if (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004) {
            steerX = dx * 0.38;
            steerY = dy * 0.38;
          }
        }
        hand.prevX = hand.sx;
        hand.prevY = hand.sy;

        if (hand.areaBase === null) hand.areaBase = hb.area;
        else if (hb.area < hand.areaBase * 1.15) hand.areaBase = hand.areaBase * 0.994 + hb.area * 0.006;
        const hRatio = hb.area / Math.max(20, hand.areaBase);
        const hDiveRaw = Math.max(0, Math.min(1, (hRatio - 1.12) / 0.55));
        hand.diveSmooth = hand.diveSmooth * 0.84 + hDiveRaw * 0.16;

        // Open-palm "パー" rapid expansion detection
        let gesture = 'none';
        let statusKey = 'hand_tracking';
        hand.hist.push({ t: now, a: hb.area, x: hand.sx, y: hand.sy });
        while (hand.hist.length && now - hand.hist[0].t > 360) hand.hist.shift();
        if (hand.hist.length >= 3 && now > hand.coolUntil) {
          const old = hand.hist[0];
          const move = Math.hypot(hand.sx - old.x, hand.sy - old.y);
          const ratio = hb.area / Math.max(12, old.a);
          if (ratio >= 1.32 && move < 0.11) {
            hand.coolUntil = now + 750;
            gesture = 'blast';
            statusKey = 'hand_pa';
          }
        }
        ingest({
          steerX: steerX, steerY: steerY, dive01: hand.diveSmooth,
          confidence: Math.min(1, (hb.area / 60) * lightQuality),
          gesture: gesture, charged: true, statusKey: statusKey
        });
      } else if (mode === 'face' || mode === 'hb') {
        // For face, prefer largest centered skin blob
        blobs.sort(function (a, b) { return b.area - a.area; });
        const fb = blobs[0];
        if (!fb || fb.area < 45) {
          face.present = false;
          ingest({ confidence: 0.1, statusKey: mode === 'hb' ? 'hb_wait' : 'face_wait' });
          return;
        }
        face.present = true;
        if (face.nx === null) {
          face.nx = fb.cx; face.ny = fb.cy; face.areaBase = fb.area;
        } else {
          face.nx = face.nx * 0.992 + fb.cx * 0.008;
          face.ny = face.ny * 0.992 + fb.cy * 0.008;
          if (fb.area < face.areaBase * 1.12) {
            face.areaBase = face.areaBase * 0.996 + fb.area * 0.004;
          }
        }
        const ox = fb.cx - face.nx;
        const oy = fb.cy - face.ny;
        const dz = 0.025;
        let sx = 0, sy = 0;
        const steerGain = mode === 'hb' ? 0.13 : 0.15;
        if (Math.abs(ox) > dz) sx = (ox - Math.sign(ox) * dz) * steerGain;
        if (Math.abs(oy) > dz) sy = (oy - Math.sign(oy) * dz) * steerGain;

        const zRatio = fb.area / Math.max(45, face.areaBase);
        const diveRaw = Math.max(0, Math.min(1, (zRatio - 1.08) / 0.42));
        face.diveSmooth = face.diveSmooth * 0.80 + diveRaw * 0.20;

        // Eye band luminance change for Closed-Eyelid Charge -> Open-Eye Magic Unleash
        const bx0 = Math.max(0, Math.floor((fb.x0 + (fb.x1 - fb.x0) * 0.18) * 2));
        const bx1 = Math.min(W - 1, Math.floor((fb.x0 + (fb.x1 - fb.x0) * 0.82) * 2));
        const by0 = Math.max(0, Math.floor((fb.y0 + (fb.y1 - fb.y0) * 0.28) * 2));
        const by1 = Math.min(H - 1, Math.floor((fb.y0 + (fb.y1 - fb.y0) * 0.48) * 2));
        let darkCnt = 0, pix = 0;
        for (let y = by0; y <= by1; y++) {
          for (let x = bx0; x <= bx1; x++) {
            const idx = (y * W + x) * 4;
            const L = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
            if (L < meanL * 0.58) darkCnt++;
            pix++;
          }
        }
        let gesture = 'none', valid = false, charged = false;
        let statusKey = mode === 'hb' ? (face.diveSmooth >= 0.55 ? 'hb_inside' : 'hb_tracking') : 'face_tracking';
        if (pix > 10) {
          const ratio = darkCnt / pix;
          if (face.eyeBase === null) face.eyeBase = ratio;
          const closedNow = ratio < face.eyeBase * 0.72 || ratio > face.eyeBase * 1.38;
          if (closedNow && !face.closed) {
            face.closed = true;
            face.closeStart = now;
            gesture = 'charge_start';
            statusKey = 'face_charging';
          } else if (!closedNow && face.closed) {
            face.closed = false;
            const held = now - face.closeStart;
            gesture = 'charge_release';
            valid = held >= 180;
            charged = held >= 290;
            statusKey = 'face_unleash';
          } else if (!face.closed) {
            face.eyeBase = face.eyeBase * 0.96 + ratio * 0.04;
          }
        }
        ingest({
          steerX: sx, steerY: sy, dive01: face.diveSmooth,
          confidence: Math.min(1, (fb.area / 90) * lightQuality),
          gesture: gesture, valid: valid, charged: charged, statusKey: statusKey
        });
      }
    }

    // Register built-in zero-storage providers onto InputHub (can be replaced cleanly by future local WASM providers!)
    ['hand', 'face', 'hb'].forEach(function (m) {
      const readyKey = m === 'hb' ? 'hb_ready' : (m === 'hand' ? 'hand_ready' : 'face_ready');
      hub.registerProvider(m, {
        start: function (_ingest, emitStatus) { return startCamera(readyKey, emitStatus); },
        stop: stopStream,
        recenter: resetTrackers,
        tick: function (now, ingest) { analyzeFrame(now, m, ingest); }
      });
    });

    function onOrientation(e) {
      if (!tiltActive || !tiltEmit || !Number.isFinite(e.gamma) || !Number.isFinite(e.beta)) return;
      if (!tiltBase) { tiltBase = { g: e.gamma, b: e.beta }; return; }
      const dg = Math.max(-2, Math.min(2, (e.gamma - tiltBase.g) / 28));
      const db = Math.max(-2, Math.min(2, (e.beta - tiltBase.b) / 28));
      if (Math.abs(dg) > 0.08 || Math.abs(db) > 0.08) {
        tiltEmit({ steerX: dg * 0.020, steerY: db * 0.020, confidence: 1.0 });
      }
    }
    root.addEventListener('deviceorientation', onOrientation);

    hub.registerProvider('tilt', {
      start: async function (ingest, emitStatus) {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          try { await DeviceOrientationEvent.requestPermission(); } catch (_) {}
        }
        tiltBase = null;
        tiltEmit = ingest;
        tiltActive = true;
        emitStatus(true, 'tilt_ready', 1.0);
        return true;
      },
      stop: function () {
        tiltActive = false;
        tiltEmit = null;
        tiltBase = null;
      },
      recenter: function () { tiltBase = null; }
    });

    return hub;
  }

  root.HexSensors = { createSensors: createSensors };
}(typeof globalThis === 'object' ? globalThis : this));
