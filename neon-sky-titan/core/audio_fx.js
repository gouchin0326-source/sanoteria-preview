(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyTitanAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function createAudio() {
    var ctx = null, master = null, enabled = false;

    function ensure() {
      if (!enabled) return false;
      if (!ctx) {
        var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.28; master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return true;
    }

    function tone(f, dur, type, vol, delay, toF) {
      if (!ensure()) return;
      var now = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f, now);
      if (toF) o.frequency.exponentialRampToValueAtTime(Math.max(28, toF), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol || 0.22, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g); g.connect(master); o.start(now); o.stop(now + dur + 0.02);
    }

    return {
      enable: function () { enabled = true; ensure(); },
      disable: function () { enabled = false; if (ctx && ctx.state === 'running') ctx.suspend().catch(function () {}); },
      isEnabled: function () { return enabled; },
      playShot: function () { tone(760, 0.11, 'triangle', 0.18, 0, 290); },
      playChargeBlast: function () { tone(180, 0.42, 'sawtooth', 0.30, 0, 48); tone(880, 0.36, 'sine', 0.22, 0.02, 1760); },
      playDroneDown: function () { tone(240, 0.24, 'sawtooth', 0.24, 0, 52); tone(660, 0.2, 'sine', 0.16, 0.02, 990); },
      playBossAppear: function () { tone(92, 0.9, 'sawtooth', 0.32, 0, 54); tone(138, 0.9, 'sine', 0.28, 0.06, 82); },
      playBossDown: function () {
        tone(110, 0.75, 'sawtooth', 0.36, 0, 28);
        [523.25, 659.25, 783.99, 1046.5].forEach(function (n, i) { tone(n, 0.55, 'sine', 0.18, 0.12 + i * 0.06); });
      },
      playRoll: function () { tone(320, 0.2, 'triangle', 0.18, 0, 920); },
      playPowerup: function () { tone(587.33, 0.24, 'sine', 0.22, 0); tone(880, 0.28, 'sine', 0.22, 0.06); tone(1174.66, 0.36, 'sine', 0.22, 0.12); },
      playHit: function () { tone(160, 0.22, 'sawtooth', 0.26, 0, 62); }
    };
  }

  return { createAudio: createAudio };
}));
