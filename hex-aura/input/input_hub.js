// HEX AURA M1.5 — Pluggable Offline InputHub (Standardized InputFrame Contract)
// Core Design (Zero Network, Zero Biometric Storage):
//  - Any input provider (built-in 96x72 motion/skin blob, device tilt, or future offline local WASM/MediaPipe)
//    registers via registerProvider(modeName, factory) and emits normalized InputFrames:
//    { steerX, steerY, dive01, confidence, gesture, charged, valid, statusKey, showStatus }
//  - Single-point adaptive smoothing (jitter-free hold + snappy motion), NaN firewall,
//    confidence coasting, automatic fallback to 'touch' on error, and guaranteed stopAll().
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HexInputHub = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function createInputHub(callbacks) {
    const cb = callbacks || {};
    const providers = new Map();
    let activeMode = 'touch';
    let activeProvider = null;
    let sensitivity = 1.0;

    // Single-point adaptive smoothing state (prevents micro-jitter while keeping fast moves crisp)
    let smoothSteerX = 0;
    let smoothSteerY = 0;
    let smoothDive = 0;
    let confidence = 0;
    let lastStatusKey = 'touch_ready';
    let lastShowStatus = false;

    function resetFilter() {
      smoothSteerX = 0;
      smoothSteerY = 0;
      smoothDive = 0;
      confidence = 0;
    }

    function emitStatus(show, key, conf) {
      lastShowStatus = !!show;
      lastStatusKey = key || '';
      if (cb.onStatus) cb.onStatus(lastShowStatus, lastStatusKey, clamp(Number.isFinite(conf) ? conf : confidence, 0, 1));
    }

    // Standard InputFrame ingestion with NaN firewall + adaptive smoothing + confidence gating
    function ingestFrame(frame) {
      if (!frame || typeof frame !== 'object') return;

      const conf = Number.isFinite(frame.confidence) ? clamp(frame.confidence, 0, 1) : 1.0;
      confidence = confidence * 0.72 + conf * 0.28;

      if (Number.isFinite(frame.steerX) || Number.isFinite(frame.steerY)) {
        const rawX = Number.isFinite(frame.steerX) ? clamp(frame.steerX, -0.25, 0.25) : 0;
        const rawY = Number.isFinite(frame.steerY) ? clamp(frame.steerY, -0.25, 0.25) : 0;
        // Adaptive alpha: low alpha for micro-jitter, high alpha for deliberate movement
        const mag = Math.hypot(rawX, rawY);
        const alpha = mag > 0.015 ? 0.62 : 0.28;
        smoothSteerX = smoothSteerX * (1 - alpha) + rawX * alpha;
        smoothSteerY = smoothSteerY * (1 - alpha) + rawY * alpha;
        if (confidence >= 0.18 && (Math.abs(smoothSteerX) > 0.0004 || Math.abs(smoothSteerY) > 0.0004)) {
          if (cb.onSteer) cb.onSteer(smoothSteerX * sensitivity, smoothSteerY * sensitivity);
        }
      } else if (conf < 0.2) {
        // Gentle coasting to zero when subject briefly leaves frame
        smoothSteerX *= 0.65;
        smoothSteerY *= 0.65;
      }

      if (Number.isFinite(frame.dive01)) {
        const dTarget = clamp(frame.dive01, 0, 1);
        smoothDive = smoothDive * 0.78 + dTarget * 0.22;
        if (cb.onDive && confidence >= 0.2) cb.onDive(smoothDive);
      }

      if (frame.gesture && frame.gesture !== 'none') {
        if (frame.gesture === 'charge_start' && cb.onChargeStart) cb.onChargeStart();
        else if (frame.gesture === 'charge_release' && cb.onChargeRelease) cb.onChargeRelease(!!frame.valid, !!frame.charged);
        else if (frame.gesture === 'blast' && cb.onMagicBlast) cb.onMagicBlast(!!frame.charged);
      }

      if (typeof frame.statusKey === 'string') {
        emitStatus(frame.showStatus !== false, frame.statusKey, confidence);
      }
    }

    function registerProvider(name, providerObj) {
      if (!name || !providerObj || typeof providerObj.start !== 'function' || typeof providerObj.stop !== 'function') {
        throw new Error('InputHub provider must implement start() and stop()');
      }
      providers.set(name, providerObj);
      return true;
    }

    function stopAll() {
      providers.forEach(function (p) {
        try { p.stop(); } catch (_) {}
      });
      activeProvider = null;
      activeMode = 'touch';
      resetFilter();
    }

    function setMode(mode) {
      if (activeProvider) {
        try { activeProvider.stop(); } catch (_) {}
        activeProvider = null;
      }
      resetFilter();
      activeMode = mode || 'touch';

      if (activeMode === 'touch') {
        emitStatus(false, 'touch_ready', 1.0);
        return Promise.resolve(true);
      }

      const prov = providers.get(activeMode);
      if (!prov) {
        activeMode = 'touch';
        emitStatus(false, 'cam_unsupported', 0);
        return Promise.resolve(false);
      }

      function finishStart(ok) {
        if (!ok) {
          try { prov.stop(); } catch (_) {}
          activeMode = 'touch';
          activeProvider = null;
          return false;
        }
        activeProvider = prov;
        return true;
      }

      try {
        const res = prov.start(ingestFrame, emitStatus);
        if (res && typeof res.then === 'function') {
          return res.then(finishStart, function () {
            try { prov.stop(); } catch (__) {}
            activeMode = 'touch';
            activeProvider = null;
            emitStatus(false, 'cam_denied', 0);
            return false;
          });
        }
        return Promise.resolve(finishStart(res));
      } catch (_) {
        try { prov.stop(); } catch (__) {}
        activeMode = 'touch';
        activeProvider = null;
        emitStatus(false, 'cam_denied', 0);
        return Promise.resolve(false);
      }
    }

    function tick(nowMs) {
      if (!activeProvider || typeof activeProvider.tick !== 'function') return;
      try {
        activeProvider.tick(nowMs, ingestFrame, emitStatus);
      } catch (_) {
        // Resilient runtime guard: never crash the game loop on a faulty sensor frame
        stopAll();
        emitStatus(false, 'cam_denied', 0);
      }
    }

    function recenter() {
      resetFilter();
      if (activeProvider && typeof activeProvider.recenter === 'function') {
        try { activeProvider.recenter(); } catch (_) {}
      }
    }

    return {
      get mode() { return activeMode; },
      get confidence() { return confidence; },
      get providerNames() { return Array.from(providers.keys()); },
      registerProvider: registerProvider,
      setMode: setMode,
      stopCamera: stopAll,
      stopAll: stopAll,
      recenter: recenter,
      setSensitivity: function (v) { if (Number.isFinite(v)) sensitivity = clamp(v, 0.5, 2.0); },
      ingestFrame: ingestFrame,
      tick: tick
    };
  }

  return { createInputHub: createInputHub };
}));
