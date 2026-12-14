// HEX AURA v2 — Procedural Web Audio Synthesizer (Zero external files, noise-free envelopes)
// Combo-pitch scaling, rolling crystal taps, merge level chimes, Planet Slash fanfare, Victory chord.
(function (root) {
  'use strict';

  const SCALES = [
    // 0: Cosmic Major Pentatonic (Azure / Crown)
    [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51],
    // 1: Lydian Nebula (Magnet / Supernova Forge)
    [293.66, 329.63, 369.99, 415.30, 440.00, 587.33, 659.25, 739.99, 830.61, 880.00, 1174.66, 1318.51, 1479.98],
    // 2: Crystalline Hirajoshi (Frozen Moon / Bipolar Storm / Zen)
    [261.63, 293.66, 311.13, 392.00, 415.30, 523.25, 587.33, 622.25, 783.99, 830.61, 1046.50, 1174.66, 1244.51],
    // 3: Crimson Minor Pentatonic (Abyss / Fortress)
    [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66]
  ];
  let scaleIdx = 0;
  let ctx = null;
  let enabled = true;
  let master = null;

  function activeScale() { return SCALES[scaleIdx % SCALES.length]; }

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }

  function unlock() {
    if (!enabled) return;
    try { ensure(); } catch (_) {}
  }

  function suspend() {
    if (ctx && ctx.state === 'running') ctx.suspend().catch(function () {});
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!Number.isFinite(freq) || freq <= 20 || !Number.isFinite(dur) || dur <= 0) return;
    const c = ensure(); if (!c) return;
    const t = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo && Number.isFinite(slideTo) && slideTo > 20) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function playRoll() {
    tone(195 + Math.random() * 55, 0.055, 'sine', 0.028, 135, 0);
  }

  function playMerge(lv) {
    const sc = activeScale();
    const f = sc[Math.min(sc.length - 2, lv + 2)];
    tone(f, 0.16, 'triangle', 0.065, f * 1.24, 0);
    if (lv >= 3) tone(f * 1.5, 0.28, 'sine', 0.075, f * 2.0, 0.03);
    if (lv >= 4) {
      tone(sc[10], 0.36, 'triangle', 0.08, sc[12] * 1.2, 0.06);
      tone(sc[12], 0.42, 'sine', 0.07, sc[12] * 1.5, 0.10);
    }
  }

  function playChargeTick(p) {
    tone(320 + p * 420, 0.14, 'sine', 0.045, 420 + p * 450, 0);
  }

  function playChargeReady() {
    const sc = activeScale();
    [sc[5], sc[8], sc[10]].forEach(function (f, i) {
      tone(f, 0.22, 'triangle', 0.055, null, i * 0.032);
    });
  }

  function playMagnetPull() {
    tone(420, 0.13, 'sine', 0.06, 900, 0);
  }

  function playBlast(combo, chainStep, powerLv, brokeCore, isSupernova) {
    const c = ensure(); if (!c) return;
    const t = c.currentTime;
    const sc = activeScale();
    // Pitch climbs steadily with Combo & Chain for unmistakable puzzle momentum!
    const pitchIdx = Math.min(sc.length - 4, Math.floor(combo / 2) + chainStep * 2);
    const notes = [sc[pitchIdx], sc[pitchIdx + 1], sc[pitchIdx + 2]];
    if (powerLv >= 3 || brokeCore || isSupernova) notes.push(sc[Math.min(sc.length - 1, pitchIdx + 3)] * 1.5);

    // Sub punch
    tone(isSupernova ? 195 : (powerLv >= 3 ? 160 : 122), isSupernova ? 0.42 : 0.22, 'sine', isSupernova ? 0.19 : 0.12, 38, 0);

    // Crystal chord arpeggio
    notes.forEach(function (f, i) {
      tone(f, isSupernova ? 0.44 : 0.32, i % 2 === 0 ? 'triangle' : 'sine', Math.min(0.11, 0.055 + powerLv * 0.012), f * 1.012, i * 0.026);
    });

    // M1: Combo Overdrive Harmonic Shimmer (combo >= 4 adds luminous fifth; >= 8 adds MAX Overdrive octave bell!)
    if (combo >= 4) {
      const topNote = notes[notes.length - 1];
      tone(topNote * 1.5, 0.36, 'sine', 0.048, topNote * 1.51, 0.055);
    }
    if (combo >= 8) {
      const topNote = notes[notes.length - 1];
      tone(topNote * 2.0, 0.48, 'triangle', 0.055, topNote * 2.02, 0.085);
    }

    // Supernova / Planet Slash laser sweep
    if (isSupernova) {
      const beam = c.createOscillator();
      const bg = c.createGain();
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t);
      beam.type = 'sawtooth';
      beam.frequency.setValueAtTime(210, t);
      beam.frequency.exponentialRampToValueAtTime(1480, t + 0.26);
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.exponentialRampToValueAtTime(0.075, t + 0.03);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      beam.connect(lp).connect(bg).connect(master);
      beam.start(t); beam.stop(t + 0.44);
    }

    // Crisp glass shatter shimmer
    const bufLen = Math.floor(c.sampleRate * 0.12);
    const buf = c.createBuffer(1, bufLen, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufLen, 2.3);
    const src = c.createBufferSource(); src.buffer = buf;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600 + chainStep * 420;
    const ng = c.createGain();
    ng.gain.setValueAtTime(isSupernova || brokeCore ? 0.09 : 0.048, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(hp).connect(ng).connect(master);
    src.start(t);
  }

  function playAntipode() {
    const sc = activeScale();
    tone(sc[7], 0.34, 'sine', 0.07, sc[11], 0);
    tone(sc[10], 0.38, 'triangle', 0.06, sc[12] * 1.25, 0.04);
  }

  function playDive(inside) {
    if (inside) {
      tone(520, 0.28, 'sine', 0.075, 165, 0);
      tone(780, 0.22, 'triangle', 0.045, 340, 0.03);
    } else {
      tone(210, 0.26, 'sine', 0.065, 640, 0);
      tone(440, 0.20, 'triangle', 0.045, 880, 0.03);
    }
  }

  function playShieldDeflect() {
    tone(880, 0.12, 'triangle', 0.055, 620, 0);
    tone(1180, 0.14, 'sine', 0.04, 740, 0.02);
  }

  function playFever() {
    const sc = activeScale();
    [sc[5], sc[7], sc[8], sc[10], sc[12]].forEach(function (f, i) {
      tone(f, 0.50, 'triangle', 0.085, null, i * 0.05);
    });
  }

  function playVictory(stars) {
    const sc = activeScale();
    const chord = stars >= 3
      ? [sc[5], sc[7], sc[8], sc[10], sc[12], sc[12] * 1.2]
      : [sc[4], sc[5], sc[7], sc[9]];
    chord.forEach(function (f, i) {
      tone(f, 0.65, 'triangle', 0.09, null, i * 0.07);
    });
  }

  function playViewSwitch() {
    playDive(false);
  }

  root.HexAudio = {
    get enabled() { return enabled; },
    toggle: function () {
      enabled = !enabled;
      if (!enabled) suspend();
      return enabled;
    },
    setPlanetScale: function (idx) { scaleIdx = Math.max(0, idx | 0); },
    unlock: unlock,
    suspend: suspend,
    playRoll: playRoll,
    playMerge: playMerge,
    playChargeTick: playChargeTick,
    playChargeReady: playChargeReady,
    playMagnetPull: playMagnetPull,
    playBlast: playBlast,
    playAntipode: playAntipode,
    playDive: playDive,
    playShieldDeflect: playShieldDeflect,
    playFever: playFever,
    playVictory: playVictory,
    playViewSwitch: playViewSwitch
  };
}(typeof globalThis === 'object' ? globalThis : this));
