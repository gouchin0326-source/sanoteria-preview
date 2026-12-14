// HEX AURA M3 — Built-in Zero-Storage Camera & Tilt Providers wired onto HexInputHub + HexVisionCore
// Upgrades in M3:
//  - Delegates 96x72 RGBA analysis to HexVisionCore (YCbCr + Normalized-RGB + Adaptive Exposure Guard)
//  - Simultaneous Dual-Target Tracking in HB mode (Face rotation/dive + secondary Hand open-palm blast)
//  - Real-time lighting quality & tracking confidence (0..1) surfaced to HUD signal dot
// Strictly in-memory 96x72 RGBA processing. Zero frames saved, zero network requests,
// immediate MediaStream track stop + vision.reset() on visibilitychange / pagehide / mode switch.
(function (root) {
  'use strict';

  function createSensors(videoEl, canvasEl, callbacks) {
    const hub = root.HexInputHub.createInputHub(callbacks);
    const cCtx = canvasEl.getContext('2d', { willReadFrequently: true });
    const W = 96, H = 72;
    const vision = root.HexVisionCore.createVisionCore(W, H);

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
      vision.reset();
    }

    function stopStream() {
      if (stream) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        stream = null;
      }
      if (videoEl) videoEl.srcObject = null;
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

    function checkHandOpenPalm(hb, now) {
      hand.hist.push({ t: now, a: hb.area, x: hb.cx, y: hb.cy });
      while (hand.hist.length && now - hand.hist[0].t > 360) hand.hist.shift();
      if (hand.hist.length >= 3 && now > hand.coolUntil) {
        const old = hand.hist[0];
        const move = Math.hypot(hb.cx - old.x, hb.cy - old.y);
        const ratio = hb.area / Math.max(12, old.a);
        if (ratio >= 1.32 && move < 0.12) {
          hand.coolUntil = now + 750;
          return true;
        }
      }
      return false;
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

      // M3: Pure in-memory YCbCr + Adaptive Exposure + Dual Face/Hand analysis
      const res = vision.analyze(d);
      const lightQuality = res.lighting.quality;

      if (mode === 'hand') {
        const hb = res.hand;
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

        let gesture = 'none';
        let statusKey = 'hand_tracking';
        if (checkHandOpenPalm(hb, now)) {
          gesture = 'blast';
          statusKey = 'hand_pa';
        }
        ingest({
          steerX: steerX, steerY: steerY, dive01: hand.diveSmooth,
          confidence: Math.min(1, (hb.area / 60) * lightQuality),
          gesture: gesture, charged: true, statusKey: statusKey
        });
      } else if (mode === 'face' || mode === 'hb') {
        const fb = res.face;
        if (!fb) {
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

        let gesture = 'none', valid = false, charged = false;
        let statusKey = mode === 'hb' ? (face.diveSmooth >= 0.55 ? 'hb_inside' : 'hb_tracking') : 'face_tracking';

        // Bilateral eye-band dark ratio for Closed-Eyelid Charge -> Open-Eye Magic Unleash
        if (fb.eyePix > 10) {
          const ratio = fb.eyeDarkRatio;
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

        // M3 HB Multi-Point Bonus: secondary hand open-palm "パー" triggers instant blast alongside face steering!
        if (mode === 'hb' && gesture === 'none' && res.hand && res.hand !== fb && res.hand.area >= 18) {
          if (checkHandOpenPalm(res.hand, now)) {
            gesture = 'blast';
            charged = true;
            statusKey = 'hand_pa';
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
