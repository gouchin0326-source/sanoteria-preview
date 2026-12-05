(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriCraftAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function createAudio() {
    var ctx = null;
    var hallBus = null;
    var dryBus = null;
    var enabled = false;
    var bgmTimer = null;
    var bgmStep = 0;
    var isFever = false;
    var isChance = false;
    var isGameOver = false;
    var comboLv = 0;
    var bgmTempoMs = 210; // 優雅なワルツ／オーケストラ8分音符（約143BPM）

    function midiHz(m) { return 440.0 * Math.pow(2, (m - 69) / 12); }

    function buildHallReverb(ac) {
      var len = Math.floor(ac.sampleRate * 1.85);
      var buf = ac.createBuffer(2, len, ac.sampleRate);
      for (var c = 0; c < 2; c++) {
        var ch = buf.getChannelData(c);
        var seed = c === 0 ? 12345 : 67891;
        for (var i = 0; i < len; i++) {
          seed = (seed * 16807) % 2147483647;
          var n = (seed / 1073741823.5) - 1.0;
          var env = Math.pow(1 - i / len, 2.6) * (i < 420 ? i / 420 : 1.0);
          ch[i] = n * env * 0.42;
        }
      }
      var conv = ac.createConvolver();
      conv.buffer = buf;
      var lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3400;
      var wet = ac.createGain();
      wet.gain.value = 0.44;
      conv.connect(lp); lp.connect(wet); wet.connect(ac.destination);
      return conv;
    }

    function ensure() {
      if (!ctx && typeof window !== 'undefined') {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          ctx = new AC();
          dryBus = ctx.createGain(); dryBus.gain.value = 0.88; dryBus.connect(ctx.destination);
          hallBus = buildHallReverb(ctx);
        }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    }

    function outBus(node, sendHall) {
      node.connect(dryBus || ctx.destination);
      if (sendHall && hallBus) node.connect(hallBus);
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
      osc.connect(g); outBus(g, true);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }

    // ★オーケストラ楽器①：弦楽合奏（デチューン2重ノコギリ波＋温かなローパス＋弓のうねり）
    function playStringNote(midi, dur, vol, delay) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var hz = midiHz(midi);
      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(isFever ? 2400 : 1650, t0);
      flt.Q.value = 1.2;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.28, dur * 0.35));
      g.gain.setValueAtTime(vol * 0.86, t0 + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var detunes = [-7, 7];
      for (var i = 0; i < 2; i++) {
        var o = ctx.createOscillator();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, t0); o.detune.setValueAtTime(detunes[i], t0);
        o.connect(flt); o.start(t0); o.stop(t0 + dur + 0.04);
      }
      flt.connect(g); outBus(g, true);
    }

    // ★オーケストラ楽器②：チェレスタ＆コンサートハープ（透明な金属倍音＋澄んだ余韻）
    function playCelesta(midi, dur, vol, delay) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var hz = midiHz(midi);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
      o1.type = 'sine'; o1.frequency.setValueAtTime(hz, t0);
      o2.type = 'triangle'; o2.frequency.setValueAtTime(hz * 2.0, t0);
      g2.gain.value = 0.26;
      o1.connect(g); o2.connect(g2); g2.connect(g); outBus(g, true);
      o1.start(t0); o2.start(t0); o1.stop(t0 + dur + 0.03); o2.stop(t0 + dur + 0.03);
    }

    // ★オーケストラ楽器③：フレンチホルン／金管スウェル（フィーバー＆盛り上がり用）
    function playHorn(midi, dur, vol, delay) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var hz = midiHz(midi);
      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(480, t0);
      flt.frequency.linearRampToValueAtTime(1750, t0 + Math.min(0.24, dur * 0.4));
      flt.frequency.exponentialRampToValueAtTime(620, t0 + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, t0);
      o.connect(flt); flt.connect(g); outBus(g, true);
      o.start(t0); o.stop(t0 + dur + 0.04);
    }

    // ★オーケストラ楽器④：ティンパニ（重厚な音程付き大太鼓）
    function playTimpani(midi, vol) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime;
      var hz = midiHz(midi);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(hz * 1.18, t0);
      o.frequency.exponentialRampToValueAtTime(hz, t0 + 0.06);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);
      o.connect(g); outBus(g, true);
      o.start(t0); o.stop(t0 + 0.50);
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
      src.connect(flt); flt.connect(g); g.connect(dryBus || ctx.destination);
      src.start();
    }

    // 完全オリジナル組曲『月時計の工房 — 交響的ワルツ（ニ短調 3/4拍子・全8小節48ステップ）』
    // 和声進行：Dm → Bb → Gm → A7 → Dm → F → C → A7（優雅で幻想的な時計工房オーケストラ）
    var CHORDS = [
      [50, 57, 62, 65], // Dm
      [46, 53, 58, 62], // Bb
      [43, 50, 55, 58], // Gm
      [45, 52, 57, 61], // A7
      [50, 57, 62, 65], // Dm
      [41, 48, 53, 57], // F
      [48, 55, 60, 64], // C
      [45, 52, 57, 61]  // A7
    ];
    // バイオリン＆チェレスタ主旋律（48ステップ・8小節×6拍）
    var MELODY = [
      74, 0, 77, 81, 0, 79,  77, 0, 74, 70, 0, 74,
      79, 0, 77, 74, 0, 70,  73, 0, 76, 81, 0, 0,
      86, 0, 81, 77, 0, 74,  81, 0, 77, 72, 0, 77,
      79, 0, 76, 72, 0, 76,  81, 0, 79, 76, 73, 0
    ];
    // ハープ分散和音パターン（6拍ワルツ）
    var HARP_IDX = [0, 1, 2, 3, 2, 1];

    function tickBgm() {
      if (!enabled || !ctx || ctx.state !== 'running' || isGameOver) return;
      var step = bgmStep % 48;
      var bar = Math.floor(step / 6);
      var beat = step % 6;
      bgmStep++;
      var ch = CHORDS[bar];
      var tr = isFever ? 2 : 0; // フィーバー時は全音転調（ホ短調）で高揚感！

      // 1) 弦楽アンサンブル（毎小節頭で深い4声パッド＋チェロ低音）
      if (beat === 0) {
        var barDur = (bgmTempoMs * 6) / 1000.0;
        playStringNote(ch[0] - 12 + tr, barDur * 1.08, isFever ? 0.046 : 0.036); // コントラバス＆チェロ
        playStringNote(ch[1] + tr, barDur * 1.05, 0.022);
        playStringNote(ch[2] + tr, barDur * 1.05, 0.022);
        playStringNote(ch[3] + tr, barDur * 1.05, 0.020);
        // ティンパニ（重厚な拍頭）
        playTimpani(ch[0] - 12 + tr, isFever ? 0.095 : 0.055);
      }

      // 2) コンサートハープ＆チェレスタの優雅な3拍子アルペジオ
      var hNote = ch[HARP_IDX[beat]] + 12 + tr;
      playCelesta(hNote, 0.55, beat === 0 ? 0.030 : 0.019);

      // 3) 機械式懐中時計のエスケープメント・チクタク刻音（微細なアクセント）
      if (beat % 2 === 0) tone(beat === 0 ? 3200 : 2680, 0.011, 'sine', 0.008);

      // 4) 主旋律（チェレスタ＋高コンボ／フィーバー時はバイオリン弦楽がユニゾンで歌う！）
      var mNote = MELODY[step];
      if (mNote > 0) {
        playCelesta(mNote + tr, 0.72, isFever ? 0.036 : 0.028);
        if (isFever || comboLv >= 2 || bar >= 4) {
          playStringNote(mNote + tr, (bgmTempoMs * 2.2) / 1000.0, isFever ? 0.026 : 0.016);
        }
      }

      // 5) フィーバー／チャンスタイム時のフレンチホルン金管＆ティンパニ連打！
      if ((isFever || isChance) && (beat === 0 || beat === 3)) {
        playHorn(ch[beat === 0 ? 2 : 3] + tr, (bgmTempoMs * 3.2) / 1000.0, 0.028);
        if (beat === 3) playTimpani(ch[0] - 5 + tr, 0.068);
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
        isFever = !!fever;
        isChance = !!chanceActive;
        isGameOver = !!gameOver;
        comboLv = combo || 0;
        setTempoMs(chanceActive ? 160 : (fever ? 176 : 210));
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
