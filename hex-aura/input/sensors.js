// HEX AURA — Zero-Storage Local Camera & Tilt Sensors (Hand "くるくる+パー" / Face "閉眼→開眼" / Tilt)
// Strictly in-memory 96x72 RGBA processing. Zero frames saved, zero network requests,
// immediate MediaStream track stop on visibilitychange / pagehide / mode switch.
(function (root) {
  'use strict';

  function createSensors(videoEl, canvasEl, callbacks) {
    const cCtx = canvasEl.getContext('2d', { willReadFrequently: true });
    const W = 96, H = 72, GW = 48, GH = 36, N = GW * GH;
    const mask = new Uint8Array(N);
    const lab = new Int16Array(N);

    let stream = null;
    let activeMode = 'touch'; // 'touch' | 'hb' | 'hand' | 'face' | 'tilt'
    let sensitivity = 1.0;
    let lastAnalyze = 0;

    const hand = { prevX: null, prevY: null, sx: 0.5, sy: 0.5, areaBase: null, diveSmooth: 0, hist: [], coolUntil: 0, present: false };
    const face = { nx: null, ny: null, areaBase: null, diveSmooth: 0, eyeBase: null, closed: false, closeStart: 0, present: false };
    let tiltBase = null;

    function resetTrackers() {
      hand.prevX = null; hand.prevY = null; hand.areaBase = null; hand.diveSmooth = 0; hand.hist.length = 0; hand.present = false;
      face.nx = null; face.ny = null; face.areaBase = null; face.diveSmooth = 0; face.eyeBase = null; face.closed = false; face.present = false;
      tiltBase = null;
    }

    function stopCamera() {
      if (stream) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        stream = null;
      }
      videoEl.srcObject = null;
      mask.fill(0);
      lab.fill(0);
      resetTrackers();
    }

    async function setMode(mode) {
      stopCamera();
      activeMode = mode;
      if (mode === 'hand' || mode === 'face' || mode === 'hb') {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          callbacks.onStatus(false, 'cam_unsupported');
          return false;
        }
        callbacks.onStatus(true, 'cam_starting');
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
            audio: false
          });
          videoEl.srcObject = stream;
          await videoEl.play();
          resetTrackers();
          const readyKey = mode === 'hb' ? 'hb_ready' : (mode === 'hand' ? 'hand_ready' : 'face_ready');
          callbacks.onStatus(true, readyKey);
          return true;
        } catch (err) {
          stopCamera();
          activeMode = 'touch';
          callbacks.onStatus(false, 'cam_denied');
          return false;
        }
      } else if (mode === 'tilt') {
        if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          try { await DeviceOrientationEvent.requestPermission(); } catch (_) {}
        }
        callbacks.onStatus(true, 'tilt_ready');
        return true;
      } else {
        callbacks.onStatus(false, 'touch_ready');
        return true;
      }
    }

    function onOrientation(e) {
      if (activeMode !== 'tilt' || !Number.isFinite(e.gamma) || !Number.isFinite(e.beta)) return;
      if (!tiltBase) { tiltBase = { g: e.gamma, b: e.beta }; return; }
      const dg = Math.max(-2, Math.min(2, (e.gamma - tiltBase.g) / 28));
      const db = Math.max(-2, Math.min(2, (e.beta - tiltBase.b) / 28));
      if (Math.abs(dg) > 0.08 || Math.abs(db) > 0.08) {
        callbacks.onSteer(dg * 0.020 * sensitivity, db * 0.020 * sensitivity);
      }
    }
    root.addEventListener('deviceorientation', onOrientation);

    function tick(now) {
      if ((activeMode !== 'hand' && activeMode !== 'face' && activeMode !== 'hb') || !stream || videoEl.readyState < 2) return;
      if (now - lastAnalyze < 40) return; // ~25Hz low-power sensing
      lastAnalyze = now;

      cCtx.save();
      cCtx.scale(-1, 1);
      cCtx.drawImage(videoEl, -W, 0, W, H);
      cCtx.restore();
      const d = cCtx.getImageData(0, 0, W, H).data;

      // Grey-world white balance
      let mr = 0, mg = 0, mb = 0, cnt = 0;
      for (let i = 0; i < d.length; i += 28) { mr += d[i]; mg += d[i + 1]; mb += d[i + 2]; cnt++; }
      mr /= cnt; mg /= cnt; mb /= cnt;
      const mAll = (mr + mg + mb) / 3 + 1e-3;
      const kr = Math.max(0.75, Math.min(1.35, mAll / (mr + 1e-3)));
      const kg = Math.max(0.75, Math.min(1.35, mAll / (mg + 1e-3)));
      const kb = Math.max(0.75, Math.min(1.35, mAll / (mb + 1e-3)));
      const meanL = 0.299 * mr + 0.587 * mg + 0.114 * mb;

      for (let gy = 0; gy < GH; gy++) {
        for (let gx = 0; gx < GW; gx++) {
          const k = gy * GW + gx;
          const i = ((gy * 2) * W + gx * 2) * 4;
          const r = d[i] * kr, g = d[i + 1] * kg, b = d[i + 2] * kb;
          const s = r + g + b + 1e-3;
          const L = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const rn = r / s, gn = g / s;
          mask[k] = (s > 45 && L > meanL * 0.3 && r > b && rn - gn > 0.05 && rn > 0.35 && rn < 0.63 && gn > 0.23 && gn < 0.38) ? 1 : 0;
          lab[k] = 0;
        }
      }

      const blobs = [];
      let nl = 0;
      const stack = [];
      for (let k0 = 0; k0 < N; k0++) {
        if (!mask[k0] || lab[k0]) continue;
        nl++; lab[k0] = nl; stack.push(k0);
        let c = 0, sx = 0, sy = 0, x0 = GW, x1 = 0, y0 = GH, y1 = 0;
        while (stack.length) {
          const k = stack.pop();
          const x = k % GW, y = (k / GW) | 0;
          c++; sx += x; sy += y;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x > 0 && mask[k - 1] && !lab[k - 1]) { lab[k - 1] = nl; stack.push(k - 1); }
          if (x < GW - 1 && mask[k + 1] && !lab[k + 1]) { lab[k + 1] = nl; stack.push(k + 1); }
          if (y > 0 && mask[k - GW] && !lab[k - GW]) { lab[k - GW] = nl; stack.push(k - GW); }
          if (y < GH - 1 && mask[k + GW] && !lab[k + GW]) { lab[k + GW] = nl; stack.push(k + GW); }
        }
        if (c >= 12) {
          blobs.push({ cx: (sx / c) / GW, cy: (sy / c) / GH, area: c, x0: x0, x1: x1, y0: y0, y1: y1 });
        }
      }
      blobs.sort(function (a, b) { return b.area - a.area; });

      if (activeMode === 'hand') {
        let hb = blobs[0];
        if (blobs.length >= 2 && blobs[0].area > 160 && Math.abs(blobs[0].cx - 0.5) < 0.22 && blobs[1].area >= 16) {
          hb = blobs[1];
        }
        if (!hb || hb.area > 700) {
          hand.present = false;
          hand.prevX = null;
          callbacks.onStatus(true, 'hand_wait');
          return;
        }
        hand.present = true;
        hand.sx = hand.sx * 0.64 + hb.cx * 0.36;
        hand.sy = hand.sy * 0.64 + hb.cy * 0.36;
        if (hand.prevX !== null) {
          const dx = hand.sx - hand.prevX;
          const dy = hand.sy - hand.prevY;
          if (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004) {
            callbacks.onSteer(dx * 0.38 * sensitivity, dy * 0.38 * sensitivity);
          }
        }
        hand.prevX = hand.sx;
        hand.prevY = hand.sy;

        // Z-distance Hand Dive: bring hand steadily closer to dive Inside, pull back to surface Outside
        if (hand.areaBase === null) hand.areaBase = hb.area;
        else if (hb.area < hand.areaBase * 1.15) hand.areaBase = hand.areaBase * 0.994 + hb.area * 0.006;
        const hRatio = hb.area / Math.max(20, hand.areaBase);
        const hDiveRaw = Math.max(0, Math.min(1, (hRatio - 1.12) / 0.55));
        hand.diveSmooth = hand.diveSmooth * 0.84 + hDiveRaw * 0.16;
        if (callbacks.onDive) callbacks.onDive(hand.diveSmooth);

        // Open-palm "パー" rapid expansion detection (aligned with hand_core.js)
        hand.hist.push({ t: now, a: hb.area, x: hand.sx, y: hand.sy });
        while (hand.hist.length && now - hand.hist[0].t > 360) hand.hist.shift();
        if (hand.hist.length >= 3 && now > hand.coolUntil) {
          const old = hand.hist[0];
          const move = Math.hypot(hand.sx - old.x, hand.sy - old.y);
          const ratio = hb.area / Math.max(12, old.a);
          if (ratio >= 1.32 && move < 0.11) {
            hand.coolUntil = now + 750;
            callbacks.onMagicBlast(true);
            callbacks.onStatus(true, 'hand_pa');
            return;
          }
        }
        callbacks.onStatus(true, 'hand_tracking');
      } else if (activeMode === 'face' || activeMode === 'hb') {
        const fb = blobs[0];
        if (!fb || fb.area < 45) {
          face.present = false;
          callbacks.onStatus(true, activeMode === 'hb' ? 'hb_wait' : 'face_wait');
          return;
        }
        face.present = true;
        if (face.nx === null) {
          face.nx = fb.cx; face.ny = fb.cy; face.areaBase = fb.area;
        } else {
          // Gentle auto-recenter prevents neck strain
          face.nx = face.nx * 0.992 + fb.cx * 0.008;
          face.ny = face.ny * 0.992 + fb.cy * 0.008;
          // Only adapt distance baseline when user is at normal resting distance
          if (fb.area < face.areaBase * 1.12) {
            face.areaBase = face.areaBase * 0.996 + fb.area * 0.004;
          }
        }
        const ox = fb.cx - face.nx;
        const oy = fb.cy - face.ny;
        const dz = 0.025;
        let sx = 0, sy = 0;
        const steerGain = activeMode === 'hb' ? 0.13 : 0.15;
        if (Math.abs(ox) > dz) sx = (ox - Math.sign(ox) * dz) * steerGain * sensitivity;
        if (Math.abs(oy) > dz) sy = (oy - Math.sign(oy) * dz) * steerGain * sensitivity;
        if (sx || sy) callbacks.onSteer(sx, sy);

        // Z-Axis Camera Distance Dive: lean closer -> dive Inside sphere, lean back -> surface Outside!
        const zRatio = fb.area / Math.max(45, face.areaBase);
        const diveRaw = Math.max(0, Math.min(1, (zRatio - 1.08) / 0.42));
        face.diveSmooth = face.diveSmooth * 0.80 + diveRaw * 0.20;
        if (callbacks.onDive) callbacks.onDive(face.diveSmooth);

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
        if (pix > 10) {
          const ratio = darkCnt / pix;
          if (face.eyeBase === null) face.eyeBase = ratio;
          const closedNow = ratio < face.eyeBase * 0.72 || ratio > face.eyeBase * 1.38;
          if (closedNow && !face.closed) {
            face.closed = true;
            face.closeStart = now;
            callbacks.onChargeStart();
            callbacks.onStatus(true, 'face_charging');
          } else if (!closedNow && face.closed) {
            face.closed = false;
            const held = now - face.closeStart;
            callbacks.onChargeRelease(held >= 180, held >= 290);
            callbacks.onStatus(true, 'face_unleash');
          } else if (!face.closed) {
            face.eyeBase = face.eyeBase * 0.96 + ratio * 0.04;
            callbacks.onStatus(true, activeMode === 'hb' ? (face.diveSmooth >= 0.55 ? 'hb_inside' : 'hb_tracking') : 'face_tracking');
          }
        }
      }
    }

    return {
      get mode() { return activeMode; },
      setMode: setMode,
      stopCamera: stopCamera,
      recenter: resetTrackers,
      setSensitivity: function (v) { if (Number.isFinite(v)) sensitivity = Math.max(0.5, Math.min(2.0, v)); },
      tick: tick
    };
  }

  root.HexSensors = { createSensors: createSensors };
}(typeof globalThis === 'object' ? globalThis : this));
