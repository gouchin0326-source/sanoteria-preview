// Neko Musou — Realistic Formant Cat Voice & 1981 Twilight Ambience Engine (v1.10.0)
// 100% Procedural Web Audio API (zero external audio files, zero network calls, zero GPU/FPS impact).
// Uses 3-band parallel vocal-tract formant filters (F1/F2/F3 vowel glide m->i->a->o),
// glottal sawtooth+triangle excitation, breath noise, 26Hz respiratory purr modulation,
// feline hiss resonance, and subtle 1981 sunset higurashi (evening cicada) ambience.
(function (global) {
  'use strict';

  function createCatVoice(getCtx, isSeOn, isBgmOn) {
    let noiseBuf = null;
    let cicadaTimer = null;

    function ensureNoise(ctx) {
      if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
      const len = Math.floor(ctx.sampleRate * 1.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = last * 0.35 + w * 0.65;
        data[i] = last;
      }
      return noiseBuf;
    }

    // Core 3-formant feline vocal tract synthesizer
    function synthVocal(opts) {
      if (!isSeOn()) return;
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = opts.dur || 0.42;
      const pitchMult = opts.pitchMult || 1.0;
      const gainLevel = opts.gain || 0.24;

      // Glottal source: dual detuned sawtooth + warm sub-triangle + subtle vibrato
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';

      const f0Start = (opts.f0Start || 520) * pitchMult;
      const f0Peak = (opts.f0Peak || 780) * pitchMult;
      const f0End = (opts.f0End || 460) * pitchMult;
      const peakT = now + dur * (opts.peakFrac || 0.36);

      osc1.frequency.setValueAtTime(f0Start, now);
      osc1.frequency.exponentialRampToValueAtTime(Math.max(80, f0Peak), peakT);
      osc1.frequency.exponentialRampToValueAtTime(Math.max(80, f0End), now + dur);

      osc2.frequency.setValueAtTime(f0Start * 0.502, now);
      osc2.frequency.exponentialRampToValueAtTime(Math.max(60, f0Peak * 0.502), peakT);
      osc2.frequency.exponentialRampToValueAtTime(Math.max(60, f0End * 0.502), now + dur);

      // Natural feline vibrato / trill modulation
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vib.frequency.setValueAtTime(opts.trill ? 24 : 6.2, now);
      vibGain.gain.setValueAtTime(opts.trill ? 42 : 11, now);
      vib.connect(vibGain);
      vibGain.connect(osc1.frequency);

      // Breathiness noise mixed into glottal excitation
      const breath = ctx.createBufferSource();
      breath.buffer = ensureNoise(ctx);
      const breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(opts.breath || 0.08, now);
      breath.connect(breathGain);

      const srcMix = ctx.createGain();
      const g1 = ctx.createGain(); g1.gain.value = 0.65;
      const g2 = ctx.createGain(); g2.gain.value = 0.35;
      osc1.connect(g1); g1.connect(srcMix);
      osc2.connect(g2); g2.connect(srcMix);
      breathGain.connect(srcMix);

      // 3 Parallel Vocal-Tract Formant Filters (m -> i -> a -> o glide!)
      const formants = opts.formants || [
        { s: 520, p: 960, e: 580, q: 4.5, g: 1.0 },   // F1 (jaw opening)
        { s: 1750, p: 2350, e: 1220, q: 6.0, g: 0.78 }, // F2 (tongue/lip "ee -> aa -> oo")
        { s: 3100, p: 3400, e: 2750, q: 7.0, g: 0.36 }  // F3 (nasal/head resonance)
      ];

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gainLevel, now + Math.min(0.055, dur * 0.18));
      env.gain.setValueAtTime(gainLevel * 0.88, now + dur * 0.62);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.04);

      for (const fm of formants) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = fm.q;
        bp.frequency.setValueAtTime(fm.s, now);
        bp.frequency.exponentialRampToValueAtTime(fm.p, peakT);
        bp.frequency.exponentialRampToValueAtTime(fm.e, now + dur);
        const fg = ctx.createGain();
        fg.gain.value = fm.g;
        srcMix.connect(bp);
        bp.connect(fg);
        fg.connect(env);
      }

      // Gentle master warm lowpass so it never sounds harsh on phone speakers
      const warm = ctx.createBiquadFilter();
      warm.type = 'lowpass';
      warm.frequency.value = 4600;
      env.connect(warm);
      warm.connect(ctx.destination);

      osc1.start(now); osc2.start(now); vib.start(now); breath.start(now);
      const stopT = now + dur + 0.06;
      osc1.stop(stopT); osc2.stop(stopT); vib.stop(stopT); breath.stop(stopT);
    }

    // 1. Sweet Affectionate Meow ("ミャ〜オ♪" — Raising Room / Coat Switch / Greeting)
    function playSweetMeow(pitchMult = 1.0) {
      const jitter = 0.94 + Math.random() * 0.12;
      synthVocal({
        dur: 0.44 + Math.random() * 0.10,
        pitchMult: pitchMult * jitter,
        f0Start: 540, f0Peak: 820, f0End: 510,
        peakFrac: 0.38, breath: 0.09, gain: 0.25
      });
    }

    // 2. Playful Chirp / Trill ("クルルッ！/ にゃっ！" — Finger Pounce / Happy Jump)
    function playChirp(pitchMult = 1.0) {
      synthVocal({
        dur: 0.24,
        pitchMult: pitchMult * (0.96 + Math.random() * 0.10),
        f0Start: 560, f0Peak: 960, f0End: 880,
        peakFrac: 0.65, trill: true, breath: 0.07, gain: 0.24,
        formants: [
          { s: 480, p: 820, e: 760, q: 4.5, g: 1.0 },
          { s: 1500, p: 2450, e: 2100, q: 5.5, g: 0.80 },
          { s: 2900, p: 3500, e: 3200, q: 6.5, g: 0.35 }
        ]
      });
    }

    // 3. Authentic Respiratory Cat Purr ("ゴロゴロゴロ…" — 26Hz AM pulse + warm chest resonance!)
    function playPurr(dur = 1.15) {
      if (!isSeOn()) return;
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = ensureNoise(ctx);
      src.loop = true;

      const sub = ctx.createOscillator();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(52, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(195, now);
      lp.Q.value = 2.6;

      // 26Hz feline diaphragm rumble modulator
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(25.5, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.42;

      const modGain = ctx.createGain();
      modGain.gain.value = 0.58;
      lfo.connect(lfoGain);
      lfoGain.connect(modGain.gain);

      // Inhale / exhale gentle swell envelope
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.24, now + 0.18);
      env.gain.linearRampToValueAtTime(0.14, now + dur * 0.50);
      env.gain.linearRampToValueAtTime(0.22, now + dur * 0.78);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      const subG = ctx.createGain(); subG.gain.value = 0.28;
      const nG = ctx.createGain(); nG.gain.value = 0.72;
      src.connect(nG); nG.connect(lp);
      sub.connect(subG); subG.connect(lp);
      lp.connect(modGain);
      modGain.connect(env);
      env.connect(ctx.destination);

      src.start(now); sub.start(now); lfo.start(now);
      src.stop(now + dur + 0.04); sub.stop(now + dur + 0.04); lfo.stop(now + dur + 0.04);
    }

    // 4. Crunch & Nibble Treat Sound ("カリカリ…もぐもぐ！" + happy soft meow)
    function playNibble() {
      if (!isSeOn()) return;
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.13;
        const src = ctx.createBufferSource();
        src.buffer = ensureNoise(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1600 + i * 260, t);
        bp.Q.value = 2.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
        src.connect(bp); bp.connect(g); g.connect(ctx.destination);
        src.start(t); src.stop(t + 0.09);
      }
      setTimeout(() => playSweetMeow(1.16), 340);
    }

    // 4b. Wet Feline Lens-Lick Sound ("ペロッ…ペロッ" — gentle upward resonant sweep + soft wet lip pop)
    function playLick() {
      if (!isSeOn()) return;
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.24;
        const src = ctx.createBufferSource();
        src.buffer = ensureNoise(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(720, t);
        bp.frequency.exponentialRampToValueAtTime(2200, t + 0.14);
        bp.Q.value = 4.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.035);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        src.connect(bp); bp.connect(g); g.connect(ctx.destination);
        src.start(t); src.stop(t + 0.18);
      }
    }

    // 5. Fierce Battle Cat-Punch Yowl ("ニャッ！/ シャッ！" — Crisp Musou Attack Voice)
    function playBattleYowl(combo = 1) {
      const p = 1.0 + Math.min(0.28, combo * 0.025);
      synthVocal({
        dur: 0.17,
        pitchMult: p,
        f0Start: 680, f0Peak: 1080, f0End: 620,
        peakFrac: 0.26, breath: 0.22, gain: 0.20,
        formants: [
          { s: 720, p: 1180, e: 820, q: 3.8, g: 1.0 },
          { s: 1950, p: 2650, e: 1700, q: 5.0, g: 0.85 },
          { s: 3300, p: 3800, e: 3000, q: 6.0, g: 0.42 }
        ]
      });
    }

    // 6. Authentic Feline Guard Hiss ("フシャーーッ！" — Guu Guard / Intimidation)
    function playHiss() {
      if (!isSeOn()) return;
      const ctx = getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = 0.28;
      const src = ctx.createBufferSource();
      src.buffer = ensureNoise(ctx);

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2800, now);
      hp.frequency.exponentialRampToValueAtTime(4600, now + 0.08);
      hp.frequency.exponentialRampToValueAtTime(2200, now + dur);
      hp.Q.value = 1.8;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.26, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(hp); hp.connect(g); g.connect(ctx.destination);
      src.start(now); src.stop(now + dur + 0.03);
    }

    // 7. Epic Ultimate Cat Roar ("ニャオォォォン!!" — Paa Burst / Overdrive)
    function playUltRoar() {
      synthVocal({
        dur: 0.62,
        pitchMult: 0.96,
        f0Start: 520, f0Peak: 1140, f0End: 410,
        peakFrac: 0.28, trill: false, breath: 0.24, gain: 0.30,
        formants: [
          { s: 650, p: 1220, e: 560, q: 3.6, g: 1.0 },
          { s: 1850, p: 2700, e: 1150, q: 4.8, g: 0.90 },
          { s: 3200, p: 3900, e: 2600, q: 6.0, g: 0.48 }
        ]
      });
    }

    // 8. Hurt Yelping Meow ("ミャッ！" — Damage Feedback)
    function playHurtMeow() {
      synthVocal({
        dur: 0.20,
        pitchMult: 1.15,
        f0Start: 880, f0Peak: 1180, f0End: 520,
        peakFrac: 0.20, breath: 0.18, gain: 0.22
      });
    }

    // 9. Subtle 1981 Sunset Higurashi (Evening Cicada "カナカナカナ…") Ambient Chirp
    function playTwilightCicada() {
      if (!isBgmOn()) return;
      const ctx = getCtx();
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      for (let i = 0; i < 6; i++) {
        const t = now + i * 0.175;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(i % 2 === 0 ? 4180 : 3720, t);
        osc.frequency.exponentialRampToValueAtTime(i % 2 === 0 ? 3960 : 3520, t + 0.13);
        const vol = 0.012 * (1.0 - i * 0.11);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.15);
      }
    }

    function startTwilightAmbience() {
      if (cicadaTimer) return;
      cicadaTimer = setInterval(() => {
        if (Math.random() < 0.42) playTwilightCicada();
      }, 4800);
    }

    return {
      playSweetMeow,
      playChirp,
      playPurr,
      playNibble,
      playLick,
      playBattleYowl,
      playHiss,
      playUltRoar,
      playHurtMeow,
      playTwilightCicada,
      startTwilightAmbience
    };
  }

  global.NekoCatVoice = { create: createCatVoice };
})(window);
