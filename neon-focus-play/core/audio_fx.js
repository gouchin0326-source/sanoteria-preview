(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonFocusAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 音声ファイル0 プロシージャル脳トレ音響エンジン（記憶音階・GO合図・正解チャイム・ファンファーレ）
  var NODE_NOTES = [293.66, 329.63, 392.00, 440.00, 523.25, 659.25]; // D4 E4 G4 A4 C5 E5

  function createAudio() {
    var ctx = null, master = null;
    var volume = 0.75;
    var muted = false;

    function applyMaster() {
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : volume * 0.5, ctx.currentTime, 0.03);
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
        }
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        return true;
      } catch (_) {
        return false;
      }
    }

    function setVolume(v) { volume = Math.max(0, Math.min(1, v)); applyMaster(); }
    function setMuted(m) { muted = !!m; applyMaster(); }

    function tone(freq, dur, wave, vol, slide) {
      if (!ctx || muted) return;
      var now = ctx.currentTime, d = dur || 0.2;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave || 'sine';
      o.frequency.setValueAtTime(Math.max(40, freq), now);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now + d);
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(vol || 0.16, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, now + d);
      o.connect(g); g.connect(master);
      o.start(now); o.stop(now + d + 0.02);
    }

    function playNode(idx) {
      var f = NODE_NOTES[Math.abs(idx || 0) % NODE_NOTES.length];
      tone(f, 0.28, 'triangle', 0.19);
      tone(f * 2, 0.22, 'sine', 0.07);
    }

    function playCorrect(streak) {
      var k = 1 + Math.min(6, streak || 0) * 0.04;
      tone(523.25 * k, 0.16, 'triangle', 0.17);
      setTimeout(function () { tone(659.25 * k, 0.24, 'sine', 0.15); }, 65);
    }

    function playWrong() {
      tone(196, 0.15, 'triangle', 0.14, 140);
      setTimeout(function () { tone(140, 0.18, 'sine', 0.12, 110); }, 90);
    }

    function playGoCue() {
      tone(880, 0.14, 'triangle', 0.2);
      tone(1318.5, 0.18, 'sine', 0.12);
    }

    function playRoundClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.26, 'triangle', 0.15); }, i * 60);
      });
    }

    function playFanfare(rank) {
      var notes = rank === 'S' ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rank === 'A' ? [440, 554.37, 659.25, 880]
        : [392, 493.88, 587.33];
      notes.forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.34, 'triangle', 0.15); }, i * 85);
      });
    }

    function playUiClick() { tone(640, 0.055, 'sine', 0.08, 800); }
    function silence() {}

    return {
      init: init,
      setVolume: setVolume,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      tone: tone,
      playNode: playNode,
      playCorrect: playCorrect,
      playWrong: playWrong,
      playGoCue: playGoCue,
      playRoundClear: playRoundClear,
      playFanfare: playFanfare,
      playUiClick: playUiClick,
      silence: silence
    };
  }

  return { createAudio: createAudio };
}));
