(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonBeatSynth = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 音声ファイル0・著作権フリー100%プロシージャル BPM シンセサイザー＆3D空間楽器エンジン
  var SCALES = {
    penta: {
      id: 'penta', name: 'ペンタトニック',
      notes: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00],
      names: ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5']
    },
    cyber: {
      id: 'cyber', name: 'サイバーマイナー',
      notes: [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99],
      names: ['A3', 'C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5']
    },
    dream: {
      id: 'dream', name: 'ドリームメジャー',
      notes: [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25, 587.33, 659.25],
      names: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5']
    },
    lofi: {
      id: 'lofi', name: 'ローファイジャズ',
      notes: [233.08, 261.63, 293.66, 349.23, 392.00, 466.16, 523.25, 587.33, 698.46, 783.99],
      names: ['Bb3', 'C4', 'D4', 'F4', 'G4', 'Bb4', 'C5', 'D5', 'F5', 'G5']
    }
  };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function createSynth() {
    var ctx = null, master = null, noiseBuf = null;
    var airOsc1 = null, airOsc2 = null, airFilter = null, airGain = null;
    var volume = 0.78;
    var muted = false;

    function applyMaster() {
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume * 0.55, ctx.currentTime, 0.03);
    }

    function init() {
      var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      try {
        if (!ctx) {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : volume * 0.55;
          master.connect(ctx.destination);

          var len = Math.floor(ctx.sampleRate * 0.5);
          noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
          var d = noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

          // Continuous 3D Air Synth voice
          airOsc1 = ctx.createOscillator(); airOsc1.type = 'sawtooth'; airOsc1.frequency.value = 261.63;
          airOsc2 = ctx.createOscillator(); airOsc2.type = 'triangle'; airOsc2.frequency.value = 130.81;
          airFilter = ctx.createBiquadFilter(); airFilter.type = 'lowpass'; airFilter.frequency.value = 900; airFilter.Q.value = 3.2;
          airGain = ctx.createGain(); airGain.gain.value = 0.0001;
          airOsc1.connect(airFilter); airOsc2.connect(airFilter);
          airFilter.connect(airGain); airGain.connect(master);
          airOsc1.start(); airOsc2.start();
        }
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        return true;
      } catch (_) {
        return false;
      }
    }

    function setVolume(v) { volume = clamp(v, 0, 1); applyMaster(); }
    function setMuted(m) { muted = !!m; applyMaster(); }

    function tone(freq, dur, wave, vol, slide) {
      if (!ctx || muted) return;
      var now = ctx.currentTime, d = dur || 0.2;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave || 'sine';
      o.frequency.setValueAtTime(Math.max(36, freq), now);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(36, slide), now + d);
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(vol || 0.16, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, now + d);
      o.connect(g); g.connect(master);
      o.start(now); o.stop(now + d + 0.02);
    }

    function playKick(accent) {
      if (!ctx || muted) return;
      var now = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(accent ? 155 : 132, now);
      o.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      g.gain.setValueAtTime(accent ? 0.34 : 0.25, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      o.connect(g); g.connect(master);
      o.start(now); o.stop(now + 0.21);
    }

    function playHat(open) {
      if (!ctx || muted || !noiseBuf) return;
      var now = ctx.currentTime;
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var flt = ctx.createBiquadFilter(); flt.type = 'highpass'; flt.frequency.value = 6800;
      var g = ctx.createGain();
      var dur = open ? 0.12 : 0.045;
      g.gain.setValueAtTime(open ? 0.09 : 0.06, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(now); src.stop(now + dur + 0.01);
    }

    function playSnare() {
      if (!ctx || muted || !noiseBuf) return;
      var now = ctx.currentTime;
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var flt = ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1850; flt.Q.value = 1.2;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(now); src.stop(now + 0.14);
      tone(190, 0.08, 'triangle', 0.12, 110);
    }

    function playBass(freq, overdrive) {
      if (!ctx || muted) return;
      var now = ctx.currentTime;
      var o = ctx.createOscillator(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = overdrive ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(Math.max(40, freq), now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(overdrive ? 1200 : 540, now);
      flt.frequency.exponentialRampToValueAtTime(180, now + 0.22);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      o.connect(flt); flt.connect(g); g.connect(master);
      o.start(now); o.stop(now + 0.26);
    }

    // 16-step per bar procedural groove engine (8th-note grid = 8 steps/bar)
    function playBeatStep(song, stepIdx, overdrive, fever) {
      if (!ctx || muted || !song) return;
      var step = stepIdx % 8;
      var bar = Math.floor(stepIdx / 8) % 4;
      var sc = SCALES[song.scale] || SCALES.penta;
      var rootFreq = sc.notes[song.bassProg[bar] % sc.notes.length] * 0.5;

      // Kick on 0 & 4 (four-on-the-floor on faster tracks)
      if (step === 0 || step === 4 || (song.bpm >= 128 && (step === 2 || step === 6))) {
        playKick(step === 0);
      }
      // Snare on 2 & 6
      if (step === 2 || step === 6) playSnare();
      // Hi-hat on offbeats
      if (step % 2 === 1) playHat(step === 7 && fever);
      // Syncopated bass
      if (step === 0 || step === 3 || step === 4 || (overdrive && step === 6)) {
        playBass(rootFreq * (step === 3 ? 1.5 : 1), overdrive);
      }
      // Melodic arp shimmer during fever or upbeat
      if (step % 2 === 0 || fever) {
        var arpNote = sc.notes[(song.arpPattern[step % song.arpPattern.length] + bar) % sc.notes.length];
        tone(arpNote, 0.16, fever ? 'triangle' : 'sine', fever ? 0.095 : 0.06);
      }
    }

    function playHit(judgement, combo, fever, noteFreq) {
      var f = noteFreq || 523.25;
      if (judgement === 'DROP') {
        playKick(true);
        tone(f, 0.34, 'triangle', 0.22, f * 1.03);
        tone(f * 1.5, 0.4, 'sine', 0.14);
        tone(f * 2, 0.28, 'sine', 0.1);
      } else if (judgement === 'PERFECT') {
        tone(f, 0.24, 'triangle', 0.18);
        tone(f * 1.5, 0.3, 'sine', fever ? 0.13 : 0.08);
      } else {
        tone(f, 0.18, 'sine', 0.13);
      }
    }

    function playMiss() {
      tone(125, 0.15, 'sine', 0.09, 88);
    }

    function updateAirSynth(active, normX, normY, normZ, scaleId) {
      if (!ctx || !airGain) return { noteName: '--', freq: 0 };
      var now = ctx.currentTime;
      var sc = SCALES[scaleId] || SCALES.penta;
      var idx = clamp(Math.floor(((normX + 1) * 0.5) * sc.notes.length), 0, sc.notes.length - 1);
      var freq = sc.notes[idx];
      if (!active || muted) {
        airGain.gain.setTargetAtTime(0.0001, now, 0.09);
        return { noteName: sc.names[idx], freq: freq };
      }
      var cutoff = 320 + clamp(1 - (normY + 1) * 0.5, 0, 1) * 2900 + Math.max(0, normZ) * 900;
      var gainTarget = 0.09 + clamp((normZ + 1) * 0.5, 0, 1) * 0.11;
      airOsc1.frequency.setTargetAtTime(freq, now, 0.035);
      airOsc2.frequency.setTargetAtTime(freq * (normZ > 0.2 ? 0.5 : 1.5), now, 0.04);
      airFilter.frequency.setTargetAtTime(cutoff, now, 0.05);
      airGain.gain.setTargetAtTime(gainTarget, now, 0.06);
      return { noteName: sc.names[idx], freq: freq };
    }

    function triggerAirBloom(normX, normZ, scaleId) {
      var sc = SCALES[scaleId] || SCALES.penta;
      var idx = clamp(Math.floor(((normX + 1) * 0.5) * sc.notes.length), 0, sc.notes.length - 1);
      playKick(normZ > 0.2);
      [0, 2, 4].forEach(function (off, i) {
        var f = sc.notes[(idx + off) % sc.notes.length];
        setTimeout(function () { tone(f, 0.42, 'triangle', 0.14); }, i * 48);
      });
    }

    function playFanfare(rank) {
      var notes = rank === 'S' ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rank === 'A' ? [440, 554.37, 659.25, 880]
        : [392, 493.88, 587.33];
      notes.forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.34, 'triangle', 0.16); }, i * 85);
      });
    }

    function playUiClick() { tone(680, 0.06, 'sine', 0.08, 860); }
    function silence() {
      if (airGain && ctx) airGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    }

    return {
      SCALES: SCALES,
      init: init,
      setVolume: setVolume,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      playBeatStep: playBeatStep,
      playHit: playHit,
      playMiss: playMiss,
      updateAirSynth: updateAirSynth,
      triggerAirBloom: triggerAirBloom,
      playFanfare: playFanfare,
      playUiClick: playUiClick,
      silence: silence
    };
  }

  return { SCALES: SCALES, createSynth: createSynth };
}));
