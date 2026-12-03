(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaWonderAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 音声ファイル0・MIRAIA SKY STREAM DNA 継承 プロシージャル音響エンジン
  // 心地よい3Dフライト風音（バンドパス濾過ノイズ）＋浮遊ハーモニックパッド＋ルピ擬似ボイス＋和音ゲート音
  var DREAM_SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];

  function createAudio() {
    var ctx = null, master = null;
    var windGain = null, windFilter = null, pad1 = null, pad2 = null, padGain = null;
    var volume = 0.74;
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

          // 3Dフライトの心地よい風音（v1 継承）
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
          windFilter.type = 'bandpass'; windFilter.frequency.value = 320; windFilter.Q.value = 0.9;
          windGain = ctx.createGain(); windGain.gain.value = 0.0001;
          src.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
          src.start();

          // 浮遊ドローン＆温かい5度和音パッド
          pad1 = ctx.createOscillator(); pad1.type = 'sine'; pad1.frequency.value = 110;
          pad2 = ctx.createOscillator(); pad2.type = 'triangle'; pad2.frequency.value = 165;
          padGain = ctx.createGain(); padGain.gain.value = 0.0001;
          var padFilter = ctx.createBiquadFilter();
          padFilter.type = 'lowpass'; padFilter.frequency.value = 540;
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
      o.frequency.setValueAtTime(Math.max(40, freq), now);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now + d);
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(vol || 0.15, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, now + d);
      o.connect(g); g.connect(master);
      o.start(now); o.stop(now + d + 0.03);
    }

    function setDreamPad(active, baseFreq, speedNorm, roll) {
      if (!ctx || !windGain || !padGain) return;
      var now = ctx.currentTime;
      if (!active || muted) {
        windGain.gain.setTargetAtTime(0.0001, now, 0.18);
        padGain.gain.setTargetAtTime(0.0001, now, 0.18);
        return;
      }
      var s = Math.max(0, Math.min(1, speedNorm || 0.35));
      var bf = (baseFreq || 110) * (0.95 + s * 0.16 + (roll || 0) * 0.03);
      windFilter.frequency.setTargetAtTime(220 + s * 980, now, 0.1);
      windGain.gain.setTargetAtTime(0.035 + s * 0.13, now, 0.12);
      pad1.frequency.setTargetAtTime(bf, now, 0.16);
      pad2.frequency.setTargetAtTime(bf * 1.5, now, 0.16);
      padGain.gain.setTargetAtTime(0.055, now, 0.2);
    }

    function playLupiChirp(mood, count) {
      var seq = mood === 'happy' ? [523.25, 659.25, 783.99, 1046.5]
        : mood === 'warp' ? [330, 494, 659.25, 987.77]
        : [440, 554.37, 659.25];
      var lim = count ? Math.min(count, seq.length) : seq.length;
      for (var i = 0; i < lim; i++) {
        (function (f, idx) {
          setTimeout(function () { tone(f, 0.14, 'sine', 0.15, f * 1.04); }, idx * 54);
        })(seq[i], i);
      }
    }

    function playGate(idx) {
      var f = DREAM_SCALE[Math.abs(idx || 0) % DREAM_SCALE.length];
      tone(f, 0.35, 'triangle', 0.17);
      tone(f * 1.5, 0.45, 'sine', 0.09);
    }

    function playRipple(idx) {
      var f = DREAM_SCALE[Math.abs(idx || 0) % DREAM_SCALE.length];
      tone(f * 1.5, 0.48, 'sine', 0.13);
    }

    function playSmileBloom(warmth) {
      var baseIdx = warmth > 0.55 ? 2 : 0;
      [0, 2, 4, 5].forEach(function (off, i) {
        var f = DREAM_SCALE[(baseIdx + off) % DREAM_SCALE.length];
        setTimeout(function () { tone(f, 0.42, 'triangle', 0.1); }, i * 52);
      });
    }

    function playBubble() {
      var f = 320 + Math.random() * 240;
      tone(f, 0.16, 'sine', 0.11, f * 1.68);
    }

    function playShatterFlower() {
      tone(135, 0.28, 'sine', 0.28, 42);
      [1320, 1760, 2349].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.14, 'triangle', 0.1); }, i * 24);
      });
    }

    function playWarpHole() { playLupiChirp('warp', 4); }
    function playJarDrop() {
      tone(1046.5, 0.24, 'sine', 0.14);
      setTimeout(function () { tone(1567.98, 0.48, 'triangle', 0.12); }, 95);
    }
    function silence() { setDreamPad(false, 110, 0, 0); }

    return {
      init: init,
      setVolume: setVolume,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      tone: tone,
      setDreamPad: setDreamPad,
      playLupiChirp: playLupiChirp,
      playGate: playGate,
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
