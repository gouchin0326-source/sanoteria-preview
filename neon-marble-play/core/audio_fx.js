(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMarbleAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 音声ファイル0・ガラス＆クリスタル玉ころがし プロシージャル音響
  var NOTES = [329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.5];

  function createAudio() {
    var ctx = null, master = null, rollOsc = null, rollGain = null;
    var volume = 0.75, muted = false;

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

          rollOsc = ctx.createOscillator(); rollOsc.type = 'sine'; rollOsc.frequency.value = 140;
          rollGain = ctx.createGain(); rollGain.gain.value = 0.0001;
          rollOsc.connect(rollGain); rollGain.connect(master);
          rollOsc.start();
        }
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        return true;
      } catch (_) { return false; }
    }

    function setVolume(v) { volume = Math.max(0, Math.min(1, v)); applyMaster(); }
    function setMuted(m) { muted = !!m; applyMaster(); }

    function setRollHum(active, speedNorm) {
      if (!ctx || !rollGain) return;
      var now = ctx.currentTime;
      if (!active || muted) { rollGain.gain.setTargetAtTime(0.0001, now, 0.1); return; }
      var s = Math.max(0, Math.min(1, speedNorm || 0));
      rollOsc.frequency.setTargetAtTime(115 + s * 160, now, 0.06);
      rollGain.gain.setTargetAtTime(0.004 + s * 0.045, now, 0.08);
    }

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

    function playWallTap(strength) {
      var s = Math.max(0.15, Math.min(1, strength || 0.4));
      tone(280 + s * 220, 0.11, 'triangle', 0.05 + s * 0.12, 180);
    }
    function playBumper() { tone(523.25, 0.2, 'triangle', 0.2, 880); }
    function playHop() { tone(392, 0.22, 'sine', 0.15, 784); }
    function playStar(idx) {
      var f = NOTES[(idx || 0) % NOTES.length];
      tone(f, 0.34, 'triangle', 0.19);
      tone(f * 1.5, 0.42, 'sine', 0.1);
    }
    function playFall() { tone(240, 0.38, 'sine', 0.15, 75); }
    function playGoal() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        setTimeout(function () { tone(f, 0.36, 'triangle', 0.16); }, i * 68);
      });
    }
    function playUiClick() { tone(660, 0.055, 'sine', 0.08, 820); }
    function silence() { setRollHum(false, 0); }

    return {
      init: init, setVolume: setVolume, setMuted: setMuted, isMuted: function () { return muted; },
      setRollHum: setRollHum, playWallTap: playWallTap, playBumper: playBumper,
      playHop: playHop, playStar: playStar, playFall: playFall, playGoal: playGoal,
      playUiClick: playUiClick, silence: silence
    };
  }

  return { createAudio: createAudio };
}));
