(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaWonderAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 音声ファイル0・不思議の国プロシージャル音響エンジン
  // ルピの可愛いチャープ擬似ボイス・オルゴール・水琴・ハープ和音・標本瓶の「チャリン」音
  var DREAM_SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];

  function createAudio() {
    var ctx = null, master = null, pad1 = null, pad2 = null, padFilter = null, padGain = null;
    var volume = 0.72;
    var muted = false;

    function applyMaster() {
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume * 0.48, ctx.currentTime, 0.05);
    }

    function init() {
      var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      try {
        if (!ctx) {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : volume * 0.48;
          master.connect(ctx.destination);

          pad1 = ctx.createOscillator(); pad1.type = 'sine'; pad1.frequency.value = 174.61;
          pad2 = ctx.createOscillator(); pad2.type = 'triangle'; pad2.frequency.value = 261.63;
          padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 620;
          padGain = ctx.createGain(); padGain.gain.value = 0.0001;
          pad1.connect(padFilter); pad2.connect(padFilter);
          padFilter.connect(padGain); padGain.connect(master);
          pad1.start(); pad2.start();
        }
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        return true;
      } catch (_) { return false; }
    }

    function setVolume(v) { volume = Math.max(0, Math.min(1, v)); applyMaster(); }
    function setMuted(m) { muted = !!m; applyMaster(); }

    function tone(freq, dur, wave, vol, slide) {
      if (!ctx || muted) return;
      var now = ctx.currentTime, d = dur || 0.25;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave || 'sine';
      o.frequency.setValueAtTime(Math.max(50, freq), now);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(50, slide), now + d);
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(vol || 0.14, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0008, now + d);
      o.connect(g); g.connect(master);
      o.start(now); o.stop(now + d + 0.03);
    }

    function setDreamPad(active, baseFreq, warmth, roll) {
      if (!ctx || !padGain) return;
      var now = ctx.currentTime;
      if (!active || muted) {
        padGain.gain.setTargetAtTime(0.0001, now, 0.2);
        return;
      }
      var bf = (baseFreq || 174.61) * (1 + (roll || 0) * 0.04);
      pad1.frequency.setTargetAtTime(bf, now, 0.22);
      pad2.frequency.setTargetAtTime(bf * (warmth > 0.5 ? 1.5 : 1.498), now, 0.22);
      padFilter.frequency.setTargetAtTime(380 + (warmth || 0) * 900, now, 0.2);
      padGain.gain.setTargetAtTime(0.065 + (warmth || 0) * 0.03, now, 0.25);
    }

    // ルピの可愛いピコポコ・ベル調擬似ボイス
    function playLupiChirp(mood, count) {
      var n = count || 4;
      var base = mood === 'happy' ? 587.33 : (mood === 'gentle' ? 440 : 523.25);
      for (var i = 0; i < n; i++) {
        (function (idx) {
          var f = base * (1 + ((idx * 3 + 1) % 5) * 0.09);
          setTimeout(function () {
            tone(f, 0.09, 'triangle', 0.11, f * 1.08);
          }, idx * 78);
        })(i);
      }
    }

    function playRipple(idx) {
      var f = DREAM_SCALE[Math.abs(idx || 0) % DREAM_SCALE.length];
      tone(f, 0.65, 'sine', 0.14);
      tone(f * 2, 0.45, 'sine', 0.05);
    }

    function playSmileBloom(warmth) {
      var baseIdx = warmth > 0.6 ? 2 : 0;
      [0, 2, 4, 5].forEach(function (off, i) {
        var f = DREAM_SCALE[(baseIdx + off) % DREAM_SCALE.length];
        setTimeout(function () { tone(f, 0.55, 'triangle', 0.1); }, i * 65);
      });
    }

    function playBubble() {
      var f = 340 + Math.random() * 260;
      tone(f, 0.15, 'sine', 0.11, f * 1.65);
    }

    function playShatterFlower() {
      [783.99, 1046.5, 1318.5, 1567.98].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.38, 'sine', 0.09); }, i * 38);
      });
    }

    function playWarpHole() {
      [783.99, 659.25, 587.33, 523.25, 440, 392, 523.25, 783.99].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.28, 'triangle', 0.11); }, i * 75);
      });
    }

    function playJarDrop() {
      tone(1046.5, 0.25, 'sine', 0.14);
      setTimeout(function () { tone(1567.98, 0.48, 'triangle', 0.12); }, 95);
    }

    function silence() { setDreamPad(false, 174.61, 0, 0); }

    return {
      init: init,
      setVolume: setVolume,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      setDreamPad: setDreamPad,
      playLupiChirp: playLupiChirp,
      playRipple: playRipple,
      playSmileBloom: playSmileBloom,
      playBubble: playBubble,
      playShatterFlower: playShatterFlower,
      playWarpHole: playWarpHole,
      playJarDrop: playJarDrop,
      silence: silence
    };
  }

  return { createAudio: createAudio };
}));
