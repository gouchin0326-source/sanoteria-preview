(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPlayAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // Google Play 市場品質プロシージャル Web Audio エンジン（音声ファイル0・通信0）
  var PENTA = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];

  function createAudio() {
    var ctx = null, master = null, windGain = null, windFilter = null, padOsc = null, padGain = null;
    var volume = 0.75;
    var muted = false;

    function applyMaster() {
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume * 0.5, ctx.currentTime, 0.04);
    }

    function init() {
      var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      try {
        if (!ctx) {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : volume * 0.5;
          master.connect(ctx.destination);

          var len = ctx.sampleRate * 2;
          var buf = ctx.createBuffer(1, len, ctx.sampleRate);
          var data = buf.getChannelData(0);
          var last = 0;
          for (var i = 0; i < len; i++) {
            last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
            data[i] = last * 2.2;
          }
          var src = ctx.createBufferSource();
          src.buffer = buf; src.loop = true;
          windFilter = ctx.createBiquadFilter();
          windFilter.type = 'bandpass'; windFilter.frequency.value = 340; windFilter.Q.value = 0.9;
          windGain = ctx.createGain(); windGain.gain.value = 0.0001;
          src.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
          src.start();

          padOsc = ctx.createOscillator(); padOsc.type = 'sine'; padOsc.frequency.value = 110;
          padGain = ctx.createGain(); padGain.gain.value = 0.0001;
          padOsc.connect(padGain); padGain.connect(master);
          padOsc.start();
        }
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        return true;
      } catch (_) { return false; }
    }

    function setVolume(v) { volume = Math.max(0, Math.min(1, v)); applyMaster(); }
    function setMuted(m) { muted = !!m; applyMaster(); }

    function setAmbient(active, speedNorm, baseFreq) {
      if (!ctx || !windGain) return;
      var now = ctx.currentTime;
      if (!active || muted) {
        windGain.gain.setTargetAtTime(0.0001, now, 0.14);
        padGain.gain.setTargetAtTime(0.0001, now, 0.14);
        return;
      }
      var s = Math.max(0, Math.min(1, speedNorm || 0));
      windFilter.frequency.setTargetAtTime(220 + s * 1050, now, 0.08);
      windGain.gain.setTargetAtTime(0.03 + s * 0.14, now, 0.1);
      padOsc.frequency.setTargetAtTime((baseFreq || 110) * (0.94 + s * 0.18), now, 0.12);
      padGain.gain.setTargetAtTime(0.055, now, 0.15);
    }

    function tone(freq, dur, wave, vol, slide) {
      if (!ctx || muted) return;
      var now = ctx.currentTime, d = dur || 0.22;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave || 'sine';
      o.frequency.setValueAtTime(Math.max(40, freq), now);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now + d);
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(vol || 0.16, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, now + d);
      o.connect(g); g.connect(master);
      o.start(now); o.stop(now + d + 0.03);
    }

    function playGate(combo, fever) {
      var n = PENTA[Math.min(PENTA.length - 1, Math.max(0, combo % PENTA.length))];
      tone(n, 0.28, 'triangle', 0.18);
      tone(n * 1.5, 0.36, 'sine', fever ? 0.14 : 0.08);
      if (fever) tone(n * 2, 0.25, 'sine', 0.09);
    }

    function playShatter(combo) {
      var k = 0.95 + Math.min(0.45, (combo || 0) * 0.05);
      tone(140 * k, 0.26, 'sine', 0.28, 42);
      [1174, 1568, 2093].forEach(function (f, i) {
        setTimeout(function () { tone(f * k, 0.11, 'triangle', 0.09); }, i * 20);
      });
    }

    function playFever() {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.24, 'triangle', 0.15, f * 1.04); }, i * 40);
      });
    }

    function playFanfare(rank) {
      var notes = rank === 'S' ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rank === 'A' ? [440, 554.37, 659.25, 880]
        : [392, 493.88, 587.33];
      notes.forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.36, 'triangle', 0.16); }, i * 85);
      });
    }

    function playUiClick() { tone(660, 0.06, 'sine', 0.08, 820); }
    function playZenChime(i) {
      var b = PENTA[i % 5];
      tone(b, 0.75, 'sine', 0.11);
      tone(b * 1.5, 0.9, 'sine', 0.07);
    }

    return {
      init: init,
      setVolume: setVolume,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      setAmbient: setAmbient,
      tone: tone,
      playGate: playGate,
      playShatter: playShatter,
      playFever: playFever,
      playFanfare: playFanfare,
      playUiClick: playUiClick,
      playZenChime: playZenChime,
      silence: function () { setAmbient(false, 0, 110); }
    };
  }

  return { createAudio: createAudio };
}));
