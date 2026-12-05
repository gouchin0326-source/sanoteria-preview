(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriCraftAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function createAudio() {
    var ctx = null;
    var enabled = false;
    var bgmTimer = null;
    var bgmStep = 0;
    var isFever = false;
    var isGameOver = false;
    var comboLv = 0;
    var bgmTempoMs = 112;
    var rootHz = 130.81; // C3

    function ensure() {
      if (!ctx && typeof window !== 'undefined') {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    }

    function tone(freq, dur, type, gain, slideTo, delay) {
      if (!enabled) return;
      ensure();
      if (!ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain || 0.05, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }

    function playHat(vol) {
      if (!enabled || !ctx) return;
      var bufSize = Math.floor(ctx.sampleRate * 0.028);
      var buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      var ch = buf.getChannelData(0);
      for (var i = 0; i < bufSize; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var flt = ctx.createBiquadFilter();
      flt.type = 'highpass'; flt.frequency.value = 6200;
      var g = ctx.createGain();
      g.gain.value = vol || 0.02;
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start();
    }

    var BASS_PAT = [0, 0, 7, 0, 10, 0, 7, 5, 3, 3, 10, 3, 7, 5, 3, 2];
    var ARP_PAT  = [0, 4, 7, 12, 7, 4, 10, 7, 5, 9, 12, 17, 12, 9, 7, 10];

    function tickBgm() {
      if (!enabled || !ctx || ctx.state !== 'running' || isGameOver) return;
      var st = bgmStep & 15;
      bgmStep++;
      var root = isFever ? rootHz * 1.1892 : rootHz;
      if (st % 4 === 0 || (isFever && st === 14)) tone(isFever ? 144 : 122, 0.10, 'sine', 0.068, 36);
      // ⑦ 機械式時計のエスケープメント・チクタク音（微細で高級な刻音）
      if (st % 2 === 0) tone(st % 4 === 0 ? 3100 : 2650, 0.012, 'sine', 0.012);
      if (isFever || st % 2 === 1) playHat(st % 4 === 2 ? 0.024 : 0.013);
      var bFreq = root * Math.pow(2, BASS_PAT[st] / 12);
      tone(bFreq, 0.10, isFever ? 'sawtooth' : 'triangle', isFever ? 0.032 : 0.038, bFreq * 0.98);
      if (isFever || st % 2 === 0 || comboLv >= 3) {
        var aFreq = root * Math.pow(2, (ARP_PAT[st] + (isFever ? 24 : 12)) / 12);
        tone(aFreq, 0.11, isFever ? 'sawtooth' : 'sine', 0.020);
      }
    }

    function startBgm() { if (!bgmTimer) { bgmStep = 0; bgmTimer = setInterval(tickBgm, bgmTempoMs); } }
    function stopBgm() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }
    function setTempoMs(ms) {
      if (ms === bgmTempoMs) return;
      bgmTempoMs = ms;
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = setInterval(tickBgm, bgmTempoMs); }
    }

    return {
      enable: function () { enabled = true; ensure(); startBgm(); },
      disable: function () { enabled = false; stopBgm(); },
      isEnabled: function () { return enabled; },
      setState: function (fever, gameOver, combo, chanceActive) {
        isFever = !!(fever || chanceActive);
        isGameOver = !!gameOver;
        comboLv = combo || 0;
        setTempoMs(chanceActive ? 82 : (fever ? 96 : 112));
      },
      playFlipper: function (charged) {
        playHat(0.032);
        tone(charged ? 260 : 195, charged ? 0.11 : 0.048, charged ? 'sawtooth' : 'square', 0.058, charged ? 680 : 68);
        tone(110, 0.035, 'triangle', 0.062, 48);
      },
      playLaunch: function () { tone(180, 0.24, 'sawtooth', 0.06, 720); },
      playClockTick: function () {
        tone(1980, 0.045, 'triangle', 0.048, 1620);
        tone(990, 0.06, 'sine', 0.032, 880, 0.02);
      },
      playSkillShot: function () {
        [659.25, 880, 1174.66, 1567.98, 2093.0].forEach(function (f, i) {
          tone(f, 0.20, 'triangle', 0.068, f * 1.02, i * 0.042);
        });
      },
      playMidnightChime: function () {
        // 12時の重厚な鐘の音（金属倍音ブレンド×3打）
        for (var c = 0; c < 3; c++) {
          var d = c * 0.36;
          tone(220.0, 0.78, 'sine', 0.085, 218.5, d);
          tone(440.0, 0.62, 'triangle', 0.055, 438.0, d);
          tone(659.25, 0.45, 'sine', 0.042, 656.0, d);
          tone(1174.66, 0.28, 'sine', 0.028, 1168.0, d);
        }
      },
      playBumper: function (combo) {
        var f = PENTA[Math.min(PENTA.length - 1, Math.max(0, (combo || 1) - 1))];
        playHat(0.026);
        tone(f, 0.14, 'triangle', 0.074, f * 1.06);
        tone(f * 2.0, 0.08, 'sine', 0.036);
        tone(f * 3.12, 0.032, 'sine', 0.022);
      },
      playNudge: function (warn) {
        tone(warn ? 140 : 92, warn ? 0.16 : 0.08, warn ? 'sawtooth' : 'triangle', 0.085, 42);
        if (warn) tone(210, 0.14, 'square', 0.04, 120, 0.06);
      },
      playSlingshot: function () { tone(420, 0.09, 'sawtooth', 0.055, 860); },
      playTarget: function () { tone(784, 0.13, 'sine', 0.068, 1175); },
      playSpinner: function () {
        playHat(0.022);
        tone(1320 + Math.random() * 240, 0.038, 'triangle', 0.045, 1760);
      },
      playRamp: function () {
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
          tone(f, 0.16, 'sine', 0.055, f * 1.06, i * 0.042);
        });
      },
      playMagnetHold: function () {
        tone(240, 0.28, 'sine', 0.065, 520);
        tone(480, 0.28, 'triangle', 0.04, 960, 0.04);
      },
      playMagnetRelease: function () {
        tone(520, 0.18, 'sawtooth', 0.065, 1480);
      },
      playSafeBounce: function () {
        tone(523.25, 0.11, 'triangle', 0.075, 1046.5);
        tone(783.99, 0.16, 'sine', 0.060, 1567.98, 0.04);
      },
      playKeyhole: function (opens) {
        var ns = (opens >= 2) ? [659.25, 880, 1174.66, 1567.98] : [659.25, 987.77, 1318.51];
        for (var i = 0; i < ns.length; i++) tone(ns[i], 0.13, 'triangle', 0.075, ns[i] * 1.03, i * 0.048);
      },
      playDoorOpen: function () {
        playHat(0.045);
        tone(160, 0.06, 'square', 0.065, 92);
        tone(587.33, 0.18, 'triangle', 0.068, 880, 0.03);
      },
      playWorkshopIn: function (starRail) {
        if (starRail) {
          [523.25, 783.99, 1046.5, 1567.98].forEach(function (f, i) {
            tone(f, 0.22, 'sawtooth', 0.055, f * 1.05, i * 0.045);
          });
        } else {
          tone(440, 0.14, 'triangle', 0.065, 880);
          tone(659.25, 0.16, 'sine', 0.055, 987.77, 0.05);
        }
      },
      playHeartbeat: function (fast) {
        var d = fast ? 0.06 : 0.09;
        tone(fast ? 108 : 88, 0.075, 'sine', 0.09, 52);
        tone(fast ? 132 : 108, 0.065, 'sine', 0.07, 58, d);
      },
      playAltarLit: function () {
        var fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51, 1567.98];
        for (var i = 0; i < fanfare.length; i++) tone(fanfare[i], 0.34, i % 2 ? 'sawtooth' : 'triangle', 0.068, fanfare[i] * 1.01, i * 0.068);
      },
      playShelfTick: function () { playHat(0.025); tone(1120, 0.035, 'square', 0.042, 760); },
      playChestOpen: function (grade) {
        var ns = grade === 'gold'
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0]
          : (grade === 'silver' ? [523.25, 659.25, 783.99, 1046.5, 1318.51] : [440, 554.37, 659.25, 880]);
        for (var i = 0; i < ns.length; i++) tone(ns[i], 0.28, 'triangle', 0.072, ns[i] * 1.02, i * 0.055);
      },
      playChestUpgrade: function () {
        [587.33, 880, 1174.66, 1760].forEach(function (f, i) { tone(f, 0.24, 'sawtooth', 0.058, f * 1.08, i * 0.05); });
      },
      playShardShower: function (big) {
        var count = big ? 8 : 3;
        for (var i = 0; i < count; i++) {
          var f = 1760 + (i % 4) * 280 + Math.random() * 140;
          tone(f, 0.085, 'sine', 0.045, f * 1.18, i * 0.055);
        }
      },
      playCritical: function () {
        tone(880, 0.09, 'triangle', 0.08, 1760);
        tone(1318.5, 0.16, 'sine', 0.07, 2093, 0.04);
      },
      playThemeShift: function () {
        [392, 523.25, 659.25, 783.99].forEach(function (f, i) { tone(f, 0.25, 'sine', 0.055, f * 1.01, i * 0.06); });
      },
      playNudge: function () { tone(110, 0.09, 'triangle', 0.06, 52); },
      playBallLost: function () { tone(320, 0.35, 'sawtooth', 0.055, 95); }
    };
  }

  return { createAudio: createAudio };
}));
