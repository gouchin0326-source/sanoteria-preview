(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonAudioSynth = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 完全プロシージャル Web Audio エンジン（音声ファイル0・通信0）
  // リアルタイム風音・和音ドローン・ペンタトニック共鳴・結晶粉砕・空間シンセを純粋計算で合成
  var PENTA = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];

  function createAudio() {
    var ctx = null;
    var master = null;
    var windGain = null;
    var windFilter = null;
    var padOsc = null;
    var padGain = null;
    var synthOsc = null;
    var synthFilter = null;
    var synthGain = null;
    var muted = false;

    function init() {
      var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      try {
        if (!ctx) {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : 0.42;
          master.connect(ctx.destination);

          // フィルタ付きピンク寄りノイズ（滑空風音）
          var len = ctx.sampleRate * 2;
          var buf = ctx.createBuffer(1, len, ctx.sampleRate);
          var data = buf.getChannelData(0);
          var last = 0;
          for (var i = 0; i < len; i++) {
            last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
            data[i] = last * 2.2;
          }
          var src = ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          windFilter = ctx.createBiquadFilter();
          windFilter.type = 'bandpass';
          windFilter.frequency.value = 320;
          windFilter.Q.value = 0.9;
          windGain = ctx.createGain();
          windGain.gain.value = 0.0001;
          src.connect(windFilter);
          windFilter.connect(windGain);
          windGain.connect(master);
          src.start();

          // 空間ドローン
          padOsc = ctx.createOscillator();
          padOsc.type = 'sine';
          padOsc.frequency.value = 110;
          padGain = ctx.createGain();
          padGain.gain.value = 0.0001;
          padOsc.connect(padGain);
          padGain.connect(master);
          padOsc.start();

          // 空間テルミン（オーロラ楽器用）
          synthOsc = ctx.createOscillator();
          synthOsc.type = 'triangle';
          synthOsc.frequency.value = 329.63;
          synthFilter = ctx.createBiquadFilter();
          synthFilter.type = 'lowpass';
          synthFilter.frequency.value = 1200;
          synthGain = ctx.createGain();
          synthGain.gain.value = 0.0001;
          synthOsc.connect(synthFilter);
          synthFilter.connect(synthGain);
          synthGain.connect(master);
          synthOsc.start();
        }
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        return true;
      } catch (_) {
        return false;
      }
    }

    function setMuted(m) {
      muted = !!m;
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.04);
      }
    }

    function setAmbient(active, windNorm, baseFreq) {
      if (!ctx || !windGain) return;
      var now = ctx.currentTime;
      if (!active || muted) {
        windGain.gain.setTargetAtTime(0.0001, now, 0.14);
        padGain.gain.setTargetAtTime(0.0001, now, 0.14);
        return;
      }
      var wn = Math.max(0, Math.min(1, windNorm || 0));
      windFilter.frequency.setTargetAtTime(220 + wn * 980, now, 0.08);
      windGain.gain.setTargetAtTime(0.03 + wn * 0.14, now, 0.1);
      padOsc.frequency.setTargetAtTime((baseFreq || 110) * (0.95 + wn * 0.16), now, 0.12);
      padGain.gain.setTargetAtTime(0.055, now, 0.15);
    }

    function setSynthVoice(active, freq, cutoff, vol) {
      if (!ctx || !synthGain) return;
      var now = ctx.currentTime;
      if (!active || muted) {
        synthGain.gain.setTargetAtTime(0.0001, now, 0.12);
        return;
      }
      synthOsc.frequency.setTargetAtTime(Math.max(80, freq || 329.63), now, 0.06);
      synthFilter.frequency.setTargetAtTime(Math.max(240, cutoff || 1200), now, 0.08);
      synthGain.gain.setTargetAtTime(Math.max(0.001, Math.min(0.22, vol || 0.11)), now, 0.08);
    }

    function playTone(freq, dur, wave, vol, slide) {
      if (!ctx || muted) return;
      var now = ctx.currentTime;
      var d = dur || 0.25;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = wave || 'sine';
      osc.frequency.setValueAtTime(Math.max(40, freq || 440), now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now + d);
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(vol || 0.18, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + d);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + d + 0.03);
    }

    function playChord(freqs, dur, wave, vol) {
      (freqs || [261.63, 329.63, 392.0]).forEach(function (f, i) {
        playTone(f, dur || 0.4, wave || 'sine', (vol || 0.12) / Math.max(1, freqs.length * 0.65), f * 1.01);
      });
    }

    function playShatter(intensity) {
      var k = Math.max(0.5, Math.min(1.5, intensity || 1));
      playTone(145 * k, 0.26, 'sine', 0.28, 42);
      [1174, 1568, 2093].forEach(function (f, i) {
        setTimeout(function () { playTone(f * k, 0.11, 'triangle', 0.09); }, i * 22);
      });
    }

    function playWarp() {
      [330, 440, 587, 880].forEach(function (f, i) {
        setTimeout(function () { playTone(f, 0.18, 'triangle', 0.14, f * 1.08); }, i * 48);
      });
    }

    function silence() {
      setAmbient(false, 0, 110);
      setSynthVoice(false, 330, 1000, 0);
    }

    return {
      PENTA: PENTA,
      init: init,
      isMuted: function () { return muted; },
      setMuted: setMuted,
      setAmbient: setAmbient,
      setSynthVoice: setSynthVoice,
      playTone: playTone,
      playChord: playChord,
      playShatter: playShatter,
      playWarp: playWarp,
      silence: silence
    };
  }

  return { PENTA: PENTA, createAudio: createAudio };
}));
