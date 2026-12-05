(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり（仮）— 6つの月世界ごとにキーが変わる132BPMシンセBGM＋音階バンパー＋うさぎコミカルSE

  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function createAudio() {
    var ctx = null;
    var enabled = false;
    var bgmTimer = null;
    var bgmStep = 0;
    var isFever = false;
    var isGameOver = false;
    var isBoss = false;
    var comboLv = 0;
    var worldRoot = 110.0;
    var noiseBuf = null;

    function ensure() {
      if (!ctx && typeof window !== 'undefined') {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
      if (ctx && !noiseBuf) {
        noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      return ctx;
    }

    function tone(freq, dur, type, gainVal, endFreq, delay) {
      if (!enabled) return;
      var c = ensure();
      if (!c) return;
      var now = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, now);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainVal || 0.06, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g); g.connect(c.destination);
      o.start(now); o.stop(now + dur + 0.02);
    }

    function playHat(vol) {
      if (!enabled || !ctx || !noiseBuf) return;
      var now = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      var f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 6800;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start(now); src.stop(now + 0.05);
    }

    var BASS_PAT = [0, 0, 12, 0, 7, 7, 10, 7, 5, 5, 12, 5, 7, 10, 12, 10];
    var ARP_PAT  = [0, 4, 7, 12, 7, 4, 10, 7, 5, 9, 12, 17, 12, 9, 7, 10];

    function tickBgm() {
      if (!enabled || !ctx || ctx.state !== 'running' || isGameOver) return;
      var st = bgmStep & 15;
      bgmStep++;
      var root = isFever ? worldRoot * 1.1892 : worldRoot;

      if (st % 4 === 0 || (isFever && st === 14)) {
        tone(isFever ? 142 : 122, 0.11, 'sine', 0.072, 36);
      }
      if (isFever || st % 2 === 1) {
        playHat(st % 4 === 2 ? 0.026 : 0.014);
      }
      var bFreq = root * Math.pow(2, BASS_PAT[st] / 12);
      tone(bFreq, 0.10, isFever ? 'sawtooth' : 'triangle', isFever ? 0.034 : 0.040, bFreq * 0.98);
      if (isFever || st % 2 === 0 || comboLv >= 3) {
        var aFreq = root * Math.pow(2, (ARP_PAT[st] + (isFever ? 24 : 12)) / 12);
        tone(aFreq, 0.12, isFever || isBoss ? 'sawtooth' : 'sine', isFever ? 0.022 : 0.020);
      }
      if ((comboLv >= 4 || isBoss) && st % 4 === 2) {
        var mFreq = root * Math.pow(2, (ARP_PAT[(st + 4) & 15] + 24) / 12);
        tone(mFreq, 0.14, 'triangle', 0.018);
      }
    }

    var bgmTempoMs = 113;
    function startBgm() {
      if (!bgmTimer) { bgmStep = 0; bgmTimer = setInterval(tickBgm, bgmTempoMs); }
    }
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
      setState: function (fever, gameOver, rootHz, combo, boss, chanceActive) {
        isFever = !!(fever || chanceActive);
        isGameOver = !!gameOver;
        if (rootHz) worldRoot = rootHz;
        comboLv = combo || 0;
        isBoss = !!boss;
        setTempoMs(chanceActive ? 84 : (fever ? 98 : 113));
      },
      playLunoRing: function () {
        tone(659.25, 0.12, 'sine', 0.07, 987.77);
        tone(987.77, 0.18, 'triangle', 0.06, 1318.51, 0.05);
      },
      playCritical: function () {
        tone(880, 0.09, 'triangle', 0.08, 1760);
        tone(1318.5, 0.16, 'sine', 0.07, 2093, 0.04);
      },
      playUltStart: function () {
        var ns = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        for (var i = 0; i < ns.length; i++) tone(ns[i], 0.18, 'triangle', 0.065, ns[i] * 1.04, i * 0.065);
      },
      playUltFire: function () {
        tone(220, 0.32, 'sawtooth', 0.075, 880);
        tone(523.25, 0.35, 'triangle', 0.08, 1568, 0.04);
        tone(1046.5, 0.42, 'sine', 0.075, 2093, 0.08);
      },
      playGuardReflect: function () {
        tone(698.46, 0.10, 'sine', 0.075, 1396.9);
        tone(1046.5, 0.14, 'triangle', 0.055, 1568, 0.03);
      },
      playVoice: function (speaker) {
        var map = {
          koro:   { f: 660, r: 160, t: 'triangle', d: 0.045, g: 0.042 },
          pin:    { f: 980, r: 240, t: 'sine',     d: 0.038, g: 0.036 },
          luno:   { f: 520, r: 110, t: 'sine',     d: 0.055, g: 0.042 },
          tobari: { f: 165, r: 35,  t: 'sawtooth', d: 0.065, g: 0.032 },
          komari: { f: 840, r: 190, t: 'sine',     d: 0.050, g: 0.036 },
          yakumo: { f: 125, r: 28,  t: 'sawtooth', d: 0.075, g: 0.038 },
          all:    { f: 740, r: 180, t: 'triangle', d: 0.050, g: 0.040 }
        };
        var p = map[speaker] || map.koro;
        var hz = p.f + (Math.random() - 0.5) * p.r;
        tone(hz, p.d, p.t, p.g, hz * 1.08);
      },
      playFlipper: function (charged) {
        playHat(0.032);
        tone(charged ? 260 : 195, charged ? 0.12 : 0.048, charged ? 'sawtooth' : 'square', 0.058, charged ? 680 : 68);
        tone(110, 0.035, 'triangle', 0.065, 48);
      },
      playRollover: function () {
        tone(783.99, 0.09, 'sine', 0.065, 1046.5);
        tone(1174.66, 0.12, 'triangle', 0.048, 1567.98, 0.04);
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
        tone(fast ? 105 : 88, 0.075, 'sine', 0.09, 52);
        tone(fast ? 128 : 108, 0.065, 'sine', 0.07, 58, d);
      },
      playAltarLit: function () {
        // 月の祭壇点灯ファンファーレ！
        var fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51, 1567.98];
        for (var i = 0; i < fanfare.length; i++) {
          tone(fanfare[i], 0.34, i % 2 ? 'sawtooth' : 'triangle', 0.068, fanfare[i] * 1.01, i * 0.068);
        }
      },
      playShelfTick: function () {
        playHat(0.025);
        tone(1120, 0.035, 'square', 0.042, 760);
      },
      playChestOpen: function (grade) {
        var ns = grade === 'gold'
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0]
          : (grade === 'silver' ? [523.25, 659.25, 783.99, 1046.5, 1318.51] : [440, 554.37, 659.25, 880]);
        for (var i = 0; i < ns.length; i++) tone(ns[i], 0.28, 'triangle', 0.072, ns[i] * 1.02, i * 0.055);
      },
      playChestUpgrade: function () {
        [587.33, 880, 1174.66, 1760].forEach(function (f, i) {
          tone(f, 0.24, 'sawtooth', 0.058, f * 1.08, i * 0.05);
        });
      },
      playShardShower: function (big) {
        // 星のかけらキラキラ音カスケード！
        var count = big ? 8 : 3;
        for (var i = 0; i < count; i++) {
          var f = 1760 + (i % 4) * 280 + Math.random() * 140;
          tone(f, 0.085, 'sine', 0.045, f * 1.18, i * 0.055);
          tone(f * 1.5, 0.055, 'triangle', 0.028, f * 1.62, i * 0.055 + 0.015);
        }
      },
      playLaunch: function () { tone(180, 0.24, 'sawtooth', 0.06, 700); },
      playBumper: function (combo) {
        var f = PENTA[Math.min(PENTA.length - 1, Math.max(0, (combo || 1) - 1))];
        tone(f, 0.14, 'triangle', 0.075, f * 1.06);
        tone(f * 2, 0.08, 'sine', 0.035);
      },
      playSlingshot: function () { tone(420, 0.09, 'sawtooth', 0.055, 860); },
      playTarget: function () { tone(784, 0.14, 'sine', 0.07, 1175); },
      playVortex: function () {
        tone(220, 0.26, 'sine', 0.065, 880);
        tone(440, 0.22, 'triangle', 0.045, 1320, 0.05);
      },
      playMochi: function () {
        tone(587.33, 0.09, 'sine', 0.07, 880);
        tone(880, 0.14, 'triangle', 0.07, 1318.5, 0.06);
      },
      playRabbitBounce: function () { tone(320, 0.16, 'sine', 0.07, 780); },
      playJackpot: function () {
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
          tone(f, 0.34, 'triangle', 0.075, f * 1.02, i * 0.055);
        });
      },
      playMultiball: function () {
        [440, 554.37, 659.25, 880, 1108.73, 1318.51].forEach(function (f, i) {
          tone(f, 0.42, 'sawtooth', 0.065, f * 1.05, i * 0.06);
        });
      },
      playWorldShift: function () {
        [392, 523.25, 659.25, 783.99].forEach(function (f, i) {
          tone(f, 0.3, 'sine', 0.06, f * 1.01, i * 0.07);
        });
      },
      playNudge: function () { tone(110, 0.09, 'triangle', 0.06, 52); },
      playBallLost: function () { tone(320, 0.35, 'sawtooth', 0.055, 95); }
    };
  }

  return { createAudio: createAudio };
}));
