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
    var rollGain = null;
    var rollFilter = null;
    var enabled = false;
    var bgmTimer = null;
    var bgmStep = 0;
    var trackIdx = 0; // 0:月光のアリア 1:夜想曲 2:トッカータ 3:黄金ワルツ 4:星屑オルゴール 5:真紅の守護者
    var isFever = false;
    var isChance = false;
    var isBoss = false;
    var isGameOver = false;
    var comboLv = 0;
    var bgmTempoMs = 235;

    var TRACK_NAMES = [
      '♪ 月光のアリア — Ave Luna',
      '♪ 時計職人の夜想曲 — Nocturne',
      '♪ 星降る大聖堂のトッカータ — Toccata',
      '♪ 王宮の黄金ワルツ — Royal Waltz',
      '♪ 星屑のオルゴール — Celestial Music Box',
      '♪ 真紅の守護者 — Boss Requiem',
      '♪ 深海のノーチラス — Abyssal Nocturne',
      '♪ 夜桜の雅 — Sakura Koto Elegy',
      '♪ 天空のワルツ — Celestial Waltz'
    ];

    function midiHz(m) { return 440.0 * Math.pow(2, (m - 69) / 12); }

    // ★大聖堂ステレオ・コンボリューションリバーブ（2.6秒の豊かな聖堂残響）
    function buildHallReverb(ac) {
      var len = Math.floor(ac.sampleRate * 2.6);
      var buf = ac.createBuffer(2, len, ac.sampleRate);
      for (var c = 0; c < 2; c++) {
        var ch = buf.getChannelData(c);
        var seed = c === 0 ? 12345 : 67891;
        for (var i = 0; i < len; i++) {
          seed = (seed * 16807) % 2147483647;
          var n = (seed / 1073741823.5) - 1.0;
          var env = Math.pow(1 - i / len, 2.2) * (i < 600 ? i / 600 : 1.0);
          ch[i] = n * env * 0.45;
        }
      }
      var conv = ac.createConvolver();
      conv.buffer = buf;
      var lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3000;
      var wet = ac.createGain();
      wet.gain.value = 0.56;
      conv.connect(lp); lp.connect(wet); wet.connect(ac.destination);
      return conv;
    }

    // ★物理モデリング：木製盤面を鋼球が転がる連続ロール音（極微細でリアルな手触り）
    function buildBallRollNode(ac) {
      var len = Math.floor(ac.sampleRate * 1.5);
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var ch = buf.getChannelData(0);
      var last = 0;
      for (var i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        last = (last + 0.04 * w) / 1.04;
        ch[i] = last * 3.5;
      }
      var src = ac.createBufferSource();
      src.buffer = buf; src.loop = true;
      rollFilter = ac.createBiquadFilter();
      rollFilter.type = 'bandpass'; rollFilter.frequency.value = 340; rollFilter.Q.value = 1.6;
      rollGain = ac.createGain(); rollGain.gain.value = 0.0001;
      src.connect(rollFilter); rollFilter.connect(rollGain); rollGain.connect(dryBus || ac.destination);
      src.start();
    }

    function ensure() {
      if (!ctx && typeof window !== 'undefined') {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          ctx = new AC();
          // ★スタジオ・コンサートホール・マスタリング段（コンプレッサー＋温厚ローシェルフ＋絹のハイシェルフ）
          var comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 3.2;
          comp.attack.value = 0.008; comp.release.value = 0.22;
          var eqLow = ctx.createBiquadFilter();
          eqLow.type = 'lowshelf'; eqLow.frequency.value = 170; eqLow.gain.value = 2.8;
          var eqAir = ctx.createBiquadFilter();
          eqAir.type = 'highshelf'; eqAir.frequency.value = 5800; eqAir.gain.value = 1.8;
          dryBus = ctx.createGain(); dryBus.gain.value = 0.90;
          dryBus.connect(eqLow); eqLow.connect(eqAir); eqAir.connect(comp); comp.connect(ctx.destination);
          hallBus = buildHallReverb(ctx);
          buildBallRollNode(ctx);
        }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    }

    function outBus(node, sendHall, panVal) {
      var dst = dryBus || ctx.destination;
      if (ctx && ctx.createStereoPanner && typeof panVal === 'number') {
        var pan = ctx.createStereoPanner();
        pan.pan.value = panVal;
        node.connect(pan);
        pan.connect(dst);
        if (sendHall && hallBus) pan.connect(hallBus);
      } else {
        node.connect(dst);
        if (sendHall && hallBus) node.connect(hallBus);
      }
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
      osc.connect(g); outBus(g, true, 0);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }

    // ★実機ソレノイド電磁コイル音（木製キャビネットに響く重い「ガチャン！」）
    function playSolenoid(pitch, power) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(pitch || 92, t0);
      o.frequency.exponentialRampToValueAtTime(34, t0 + 0.055);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(power || 0.14, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);
      o.connect(g); g.connect(dryBus || ctx.destination);
      o.start(t0); o.stop(t0 + 0.075);
      playHat((power || 0.14) * 0.25);
    }

    // ★高音質・ステレオ3重デチューン弦楽聖歌隊＆パイプオルガン（左右ステージ定位）
    function playStringNote(midi, dur, vol, delay) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime + (delay || 0);
      var hz = midiHz(midi);
      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(isFever ? 2350 : 1480, t0);
      flt.Q.value = 0.85;
      var body = ctx.createBiquadFilter();
      body.type = 'peaking'; body.frequency.value = 460; body.Q.value = 1.4; body.gain.value = 3.2;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.45, dur * 0.34));
      g.gain.setValueAtTime(vol * 0.88, t0 + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var dets = [-8, 0, 8];
      for (var i = 0; i < 3; i++) {
        var o = ctx.createOscillator();
        o.type = (i === 1 && trackIdx === 2) ? 'triangle' : 'sawtooth';
        o.frequency.setValueAtTime(i === 1 && trackIdx === 2 ? hz * 2.0 : hz, t0);
        o.detune.setValueAtTime(dets[i], t0);
        o.connect(flt); o.start(t0); o.stop(t0 + dur + 0.06);
      }
      flt.connect(body); body.connect(g);
      outBus(g, true, midi < 54 ? 0.16 : ((midi % 2 === 0) ? -0.34 : 0.34));
    }

    // ★高音質・バイオリン胴鳴りフォルマント＆ビブラートLFO付きソロ・カンタービレ
    function playCantabile(midi, dur, vol) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime;
      var hz = midiHz(midi);
      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1250, t0);
      flt.frequency.linearRampToValueAtTime(isFever ? 2900 : 2300, t0 + Math.min(0.42, dur * 0.4));
      flt.frequency.exponentialRampToValueAtTime(1320, t0 + dur);
      var body = ctx.createBiquadFilter();
      body.type = 'peaking'; body.frequency.value = 2150; body.Q.value = 1.8; body.gain.value = 3.5;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.24, dur * 0.28));
      g.gain.setValueAtTime(vol * 0.90, t0 + dur * 0.74);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var osc = ctx.createOscillator(), osc2 = ctx.createOscillator(), gSub = ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.setValueAtTime(hz, t0);
      osc2.type = 'triangle'; osc2.frequency.setValueAtTime(hz, t0); osc2.detune.setValueAtTime(4, t0);
      gSub.gain.value = 0.42;
      var lfo = ctx.createOscillator(), lfoG = ctx.createGain();
      lfo.type = 'sine'; lfo.frequency.setValueAtTime(5.3, t0);
      lfoG.gain.setValueAtTime(0.0, t0);
      lfoG.gain.linearRampToValueAtTime(10.5, t0 + 0.34);
      lfo.connect(lfoG); lfoG.connect(osc.detune); lfoG.connect(osc2.detune);
      osc.connect(flt); osc2.connect(gSub); gSub.connect(flt);
      flt.connect(body); body.connect(g); outBus(g, true, -0.10);
      osc.start(t0); osc2.start(t0); lfo.start(t0);
      osc.stop(t0 + dur + 0.05); osc2.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
    }

    // ★高音質・3倍音減衰モデリングによるコンサートハープ＆グランドピアノ（アタックの輝きが自然に減衰）
    function playHarp(midi, dur, vol) {
      if (!enabled || !ctx) return;
      var t0 = ctx.currentTime;
      var hz = midiHz(midi);
      var g1 = ctx.createGain(), g2 = ctx.createGain(), g3 = ctx.createGain();
      g1.gain.setValueAtTime(0.0001, t0); g1.gain.linearRampToValueAtTime(vol, t0 + 0.007); g1.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      g2.gain.setValueAtTime(0.0001, t0); g2.gain.linearRampToValueAtTime(vol * 0.34, t0 + 0.005); g2.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.52);
      g3.gain.setValueAtTime(0.0001, t0); g3.gain.linearRampToValueAtTime(vol * 0.14, t0 + 0.004); g3.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.28);
      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator();
      o1.type = 'triangle'; o1.frequency.setValueAtTime(hz, t0);
      o2.type = 'sine'; o2.frequency.setValueAtTime(hz * 2.0, t0);
      o3.type = 'sine'; o3.frequency.setValueAtTime(hz * 3.0, t0);
      o1.connect(g1); o2.connect(g2); o3.connect(g3);
      var pan = ((midi - 64) / 28) * 0.35 - 0.15;
      outBus(g1, true, pan); outBus(g2, true, pan); outBus(g3, true, pan);
      o1.start(t0); o2.start(t0); o3.start(t0);
      o1.stop(t0 + dur + 0.04); o2.stop(t0 + dur * 0.56); o3.stop(t0 + dur * 0.32);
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

    // 曲0：『月光のアリア — Ave Luna』（アヴェ・マリア調・ヘ長調 12/8拍子）
    var AVE_CHORDS = [
      [53, 57, 60, 65], [50, 57, 60, 65], [55, 58, 62, 65], [48, 55, 58, 64],
      [53, 57, 60, 65], [57, 60, 64, 69], [46, 53, 58, 62], [48, 55, 60, 64]
    ];
    var AVE_NOTES = {
      0: [77, 4], 4: [76, 1], 5: [77, 1], 6: [74, 4], 10: [72, 2],
      12: [70, 3], 15: [74, 2], 17: [77, 1], 18: [76, 4], 22: [72, 2],
      24: [77, 3], 27: [81, 3], 30: [84, 3], 33: [81, 2], 35: [79, 1],
      36: [77, 3], 39: [74, 3], 42: [76, 4], 46: [79, 2]
    };
    // 曲1：『時計職人の夜想曲 — Nocturne』（ショパン調・ハ短調 3/4拍子）
    var NOC_CHORDS = [
      [48, 55, 60, 63], [44, 51, 56, 60], [41, 48, 53, 56], [43, 50, 55, 59],
      [48, 55, 60, 63], [46, 53, 58, 62], [44, 51, 56, 60], [43, 50, 55, 59]
    ];
    var NOC_NOTES = {
      0: [79, 3], 3: [75, 2], 5: [74, 1], 6: [72, 4], 10: [75, 2],
      12: [77, 3], 15: [75, 2], 17: [74, 1], 18: [74, 4], 22: [71, 2],
      24: [84, 3], 27: [82, 2], 29: [79, 1], 30: [77, 4], 34: [75, 2],
      36: [75, 3], 39: [74, 2], 41: [72, 1], 42: [74, 4], 46: [79, 2]
    };
    // 曲2：『星降る大聖堂のトッカータ — Toccata』（バッハ調・ニ短調 荘厳オルガン＆フーガ）
    var TOC_CHORDS = [
      [50, 57, 62, 65], [46, 53, 58, 62], [45, 52, 57, 61], [50, 57, 62, 65],
      [43, 50, 55, 58], [48, 55, 60, 64], [46, 53, 58, 62], [45, 52, 57, 61]
    ];
    var TOC_FUGUE = [
      74, 77, 81, 77, 79, 76,  74, 70, 74, 77, 74, 70,
      73, 76, 81, 76, 79, 76,  74, 77, 81, 86, 81, 77,
      79, 82, 86, 82, 81, 79,  76, 79, 84, 79, 76, 72,
      74, 77, 82, 77, 74, 70,  73, 76, 79, 81, 85, 81
    ];
    var HARP_PAT = [0, 1, 2, 3, 2, 1];
    // 曲3：『王宮の黄金ワルツ — Royal Waltz』（ト長調 華やかな3拍子宮廷舞曲）
    var WAL_CHORDS = [
      [55, 59, 62, 67], [50, 57, 62, 66], [48, 55, 60, 64], [50, 57, 60, 66],
      [55, 59, 62, 67], [52, 59, 64, 67], [48, 55, 60, 64], [50, 57, 62, 66]
    ];
    var WAL_NOTES = {
      0: [79, 2], 2: [83, 2], 4: [86, 2], 6: [81, 3], 9: [78, 3],
      12: [76, 2], 14: [79, 2], 16: [84, 2], 18: [81, 4], 22: [78, 2],
      24: [79, 2], 26: [83, 2], 28: [86, 2], 30: [88, 3], 33: [83, 3],
      36: [84, 2], 38: [81, 2], 40: [79, 2], 42: [78, 4], 46: [81, 2]
    };
    // 曲4：『星屑のオルゴール — Celestial Music Box』（変ホ長調 透明感チェレスタ幻想曲）
    var BOX_CHORDS = [
      [51, 58, 63, 67], [48, 55, 60, 63], [44, 51, 56, 60], [46, 53, 58, 62],
      [51, 58, 63, 67], [43, 50, 55, 58], [44, 51, 56, 60], [46, 53, 58, 62]
    ];
    var BOX_MEL = [
      87, 82, 79, 82, 87, 91,  84, 79, 75, 79, 84, 87,
      80, 75, 72, 75, 80, 84,  82, 77, 74, 77, 82, 86,
      87, 91, 94, 91, 87, 82,  86, 82, 79, 82, 86, 91,
      84, 80, 75, 80, 84, 87,  82, 77, 74, 77, 82, 86
    ];
    // 曲5：『真紅の守護者 — Boss Requiem』（ホ短調 緊迫パイプオルガン＆ティンパニ連打）
    var BOSS_CHORDS = [
      [40, 47, 52, 55], [40, 47, 52, 55], [48, 52, 55, 60], [47, 51, 54, 59],
      [45, 52, 57, 60], [43, 50, 55, 59], [48, 52, 55, 60], [47, 51, 54, 59]
    ];
    var BOSS_OST = [
      64, 67, 71, 67, 76, 71,  64, 67, 71, 74, 71, 67,
      72, 76, 79, 76, 72, 67,  71, 75, 78, 75, 71, 66,
      69, 72, 76, 72, 81, 76,  67, 71, 74, 71, 79, 74,
      72, 76, 79, 84, 79, 76,  71, 75, 78, 83, 78, 75
    ];

    // 曲6：『深海のノーチラス — Abyssal Nocturne』（ドビュッシー調・深海全音音階ハープ＆低音チェロ）
    var ABYSS_CHORDS = [
      [48, 54, 58, 62], [46, 52, 56, 60], [44, 50, 54, 58], [46, 52, 56, 62],
      [48, 54, 58, 64], [43, 49, 53, 59], [44, 50, 56, 60], [46, 52, 58, 62]
    ];
    var ABYSS_MEL = [
      74, 78, 82, 78, 76, 72,  74, 76, 80, 76, 74, 70,
      72, 76, 80, 84, 80, 76,  74, 78, 82, 86, 82, 78,
      76, 80, 84, 80, 78, 74,  72, 76, 78, 76, 72, 68,
      70, 74, 78, 82, 78, 74,  76, 80, 84, 88, 84, 80
    ];

    // 曲7：『夜桜の雅 — Sakura Koto Elegy』（日本都節音階・琴ハープ＆尺八風独奏）
    var SAKURA_CHORDS = [
      [45, 52, 53, 57], [41, 48, 52, 57], [40, 47, 52, 53], [45, 52, 57, 60],
      [45, 52, 53, 57], [48, 52, 57, 60], [40, 47, 52, 53], [45, 52, 57, 64]
    ];
    var SAKURA_MEL = [
      69, 76, 77, 76, 71, 69,  76, 77, 81, 77, 76, 71,
      77, 76, 71, 69, 71, 76,  81, 83, 81, 77, 76, 71,
      69, 71, 76, 77, 81, 83,  88, 83, 81, 77, 76, 71,
      77, 76, 71, 69, 64, 69,  76, 81, 77, 76, 71, 69
    ];

    // 曲8：『天空のワルツ — Celestial Waltz』（変ホ長調・3拍子ハープ＆天空フルート円舞曲）
    var SKY_CHORDS = [
      [51, 55, 58, 63], [48, 55, 60, 63], [53, 56, 60, 65], [50, 56, 58, 62],
      [51, 55, 58, 63], [46, 53, 58, 62], [48, 55, 60, 63], [50, 56, 58, 65]
    ];
    var SKY_MEL = [
      75, 79, 82, 87, 82, 79,  84, 79, 75, 79, 84, 87,
      80, 77, 72, 77, 80, 84,  82, 77, 74, 77, 82, 86,
      87, 91, 94, 91, 87, 82,  86, 82, 77, 82, 86, 89,
      84, 79, 75, 79, 84, 87,  86, 82, 77, 79, 82, 87
    ];

    function activeTrackIdx() { return isBoss ? 5 : trackIdx; }

    function getBaseTempo() {
      var ti = activeTrackIdx();
      var base = ti === 5 ? 132 : (ti === 2 ? 158 : (ti === 8 ? 178 : (ti === 3 ? 188 : (ti === 7 ? 196 : (ti === 4 ? 210 : (ti === 6 ? 218 : (ti === 1 ? 225 : 235)))))));
      return isChance ? Math.round(base * 0.84) : (isFever ? Math.round(base * 0.89) : base);
    }

    function tickBgm() {
      if (!enabled || !ctx || ctx.state !== 'running' || isGameOver) return;
      var ti = activeTrackIdx();
      var step = bgmStep % 48;
      var bar = Math.floor(step / 6);
      var beat = step % 6;
      bgmStep++;
      var tr = (isFever && ti !== 5) ? 2 : 0;
      var stepSec = bgmTempoMs / 1000.0;
      var chords = ti === 8 ? SKY_CHORDS : (ti === 7 ? SAKURA_CHORDS : (ti === 6 ? ABYSS_CHORDS : (ti === 5 ? BOSS_CHORDS : (ti === 4 ? BOX_CHORDS : (ti === 3 ? WAL_CHORDS : (ti === 2 ? TOC_CHORDS : (ti === 1 ? NOC_CHORDS : AVE_CHORDS)))))));
      var ch = chords[bar];

      if (beat === 0) {
        var barDur = stepSec * 6.35;
        playStringNote(ch[0] - 12 + tr, barDur, ti === 5 ? 0.052 : (isFever ? 0.046 : 0.035));
        playStringNote(ch[1] + tr, barDur, (ti === 2 || ti === 5) ? 0.028 : 0.020);
        playStringNote(ch[2] + tr, barDur, (ti === 2 || ti === 5) ? 0.028 : 0.020);
        playStringNote(ch[3] + tr, barDur, 0.019);
      }

      if (ti === 8) {
        // 天空のワルツ：軽やかなハープ円舞曲＆星屑フルート独奏
        var wNote = SKY_MEL[step] + tr;
        playHarp(wNote, stepSec * 3.2, beat === 0 ? 0.036 : 0.023);
        if (beat === 0 || beat === 3) playCantabile(wNote, stepSec * 2.8, 0.024);
      } else if (ti === 7) {
        // 夜桜の雅：都節音階の琴ハープ＆和太鼓アクセント
        var sNote = SAKURA_MEL[step] + tr;
        playHarp(sNote, stepSec * 3.4, beat === 0 ? 0.038 : 0.025);
        if (beat === 0) {
          playCantabile(sNote - 12, stepSec * 3.6, 0.026);
          tone(92, 0.14, 'triangle', 0.055, 58); // 雅な和太鼓アクセント
        }
      } else if (ti === 6) {
        // 深海のノーチラス：幻想的な深海ハープ＆チェロ残響
        var aNote = ABYSS_MEL[step] + tr;
        playHarp(aNote, stepSec * 4.0, beat === 0 ? 0.034 : 0.022);
        if (beat === 0 || beat === 3) playCantabile(aNote - 24, stepSec * 3.4, 0.026);
      } else if (ti === 5) {
        // 真紅の守護者：緊迫ボスオーケストラ（弦楽オステイナート＋ティンパニ轟音＋パイプオルガン）
        var bNote = BOSS_OST[step];
        playHarp(bNote, stepSec * 1.9, 0.030);
        if (beat === 0 || beat === 3) {
          playCantabile(bNote + 12, stepSec * 2.6, 0.034);
          tone(midiHz(ch[0] - 12), 0.16, 'triangle', 0.068, midiHz(ch[0] - 12) * 0.82); // ティンパニ連打
        }
      } else if (ti === 4) {
        // 星屑のオルゴール：透明な高音ベル＆チェレスタ結晶音
        var mB = BOX_MEL[step] + tr;
        tone(midiHz(mB), stepSec * 3.2, 'sine', 0.028, midiHz(mB) * 1.002);
        tone(midiHz(mB + 12), stepSec * 1.4, 'triangle', 0.012);
        if (beat === 0) playHarp(ch[0] + 12 + tr, stepSec * 4.5, 0.024);
      } else if (ti === 3) {
        // 王宮の黄金ワルツ：ズン・チャッ・チャッの優雅な3拍子＋華麗なバイオリン
        if (beat === 0) playHarp(ch[0] + tr, stepSec * 3.0, 0.036);
        else if (beat === 2 || beat === 4) { playHarp(ch[2] + tr, stepSec * 1.8, 0.022); playHarp(ch[3] + tr, stepSec * 1.8, 0.018); }
        var wNote = WAL_NOTES[step];
        if (wNote) playCantabile(wNote[0] + tr, stepSec * (wNote[1] * 1.08), isFever ? 0.036 : 0.030);
      } else if (ti === 2) {
        // バッハ調オルガン・フーガ疾走！
        var fNote = TOC_FUGUE[step] + tr;
        playHarp(fNote, stepSec * 2.2, 0.026);
        if (beat === 0 || beat === 3) playCantabile(fNote - 12, stepSec * 2.8, isFever ? 0.032 : 0.024);
      } else {
        var hMidi = ch[HARP_PAT[beat]] + (beat === 3 ? 12 : 0) + tr;
        playHarp(hMidi, stepSec * 4.2, beat === 0 ? 0.034 : 0.022);
        var map = ti === 1 ? NOC_NOTES : AVE_NOTES;
        var note = map[step];
        if (note) {
          var mDur = stepSec * (note[1] * 1.05);
          if (ti === 1) {
            playHarp(note[0] + tr, mDur * 1.4, 0.036);
            playCantabile(note[0] - 12 + tr, mDur, 0.022);
          } else {
            playCantabile(note[0] + tr, mDur, isFever ? 0.034 : 0.028);
          }
          if (isFever || isChance) playHarp(note[0] + 12 + tr, mDur * 1.2, 0.020);
        }
      }
      if (beat === 0 || beat === 3) tone(beat === 0 ? 2800 : 2400, 0.010, 'sine', 0.005);
    }

    function startBgm() { if (!bgmTimer) { bgmStep = 0; bgmTimer = setInterval(tickBgm, bgmTempoMs); } }
    function stopBgm() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }
    function setTempoMs(ms) {
      if (ms === bgmTempoMs) return;
      bgmTempoMs = ms;
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = setInterval(tickBgm, bgmTempoMs); }
    }

    return {
      enable: function () { enabled = true; ensure(); setTempoMs(getBaseTempo()); startBgm(); },
      disable: function () { enabled = false; stopBgm(); if (rollGain && ctx) rollGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); },
      isEnabled: function () { return enabled; },
      setTrack: function (idx) {
        trackIdx = ((idx | 0) % TRACK_NAMES.length + TRACK_NAMES.length) % TRACK_NAMES.length;
        bgmStep = 0; setTempoMs(getBaseTempo());
        return TRACK_NAMES[trackIdx];
      },
      cycleTrack: function () {
        trackIdx = (trackIdx + 1) % TRACK_NAMES.length;
        bgmStep = 0;
        setTempoMs(getBaseTempo());
        return TRACK_NAMES[trackIdx];
      },
      getTrackName: function () { return TRACK_NAMES[activeTrackIdx()]; },
      setBallSpeed: function (spd) {
        if (!enabled || !ctx || !rollGain || !rollFilter || isGameOver) return;
        var v = Math.min(1, Math.max(0, (spd || 0) / 42.0));
        rollGain.gain.setTargetAtTime(v > 0.08 ? v * 0.026 : 0.0001, ctx.currentTime, 0.06);
        rollFilter.frequency.setTargetAtTime(240 + v * 520, ctx.currentTime, 0.06);
      },
      setState: function (fever, gameOver, combo, chanceActive, wizardActive, bossActive) {
        isFever = !!fever || !!wizardActive;
        isChance = !!chanceActive;
        isBoss = !!bossActive;
        isGameOver = !!gameOver;
        comboLv = (combo || 0) + (wizardActive ? 6 : 0);
        var baseT = getBaseTempo();
        setTempoMs(wizardActive ? Math.max(124, Math.round(baseT * 0.88)) : baseT);
      },
      playFlipper: function (charged) {
        ensure();
        playSolenoid(charged ? 124 : 94, charged ? 0.19 : 0.14);
        playHat(charged ? 0.055 : 0.038);
        tone(charged ? 310 : 215, 0.036, 'triangle', 0.052, charged ? 720 : 88);
        tone(charged ? 1480 : 1120, 0.018, 'sine', 0.026, 620, 0.004);
      },
      playLaunch: function () {
        ensure();
        playSolenoid(110, 0.16);
        playHat(0.05);
        tone(160, 0.22, 'triangle', 0.068, 680);
        tone(520, 0.14, 'sine', 0.032, 1280, 0.03);
      },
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
        ensure();
        var f = PENTA[Math.min(PENTA.length - 1, Math.max(0, (combo || 1) - 1))];
        playSolenoid(138, 0.15);
        playHat(0.034);
        tone(f, 0.13, 'triangle', 0.072, f * 1.05);
        tone(f * 2.0, 0.08, 'sine', 0.036);
        tone(f * 3.12, 0.032, 'sine', 0.022);
      },
      playNudge: function (warn) {
        ensure();
        playSolenoid(warn ? 130 : 78, 0.18);
        tone(warn ? 140 : 92, warn ? 0.16 : 0.08, warn ? 'sawtooth' : 'triangle', 0.075, 42);
        if (warn) tone(210, 0.14, 'square', 0.04, 120, 0.06);
      },
      playSlingshot: function () {
        ensure();
        playSolenoid(112, 0.14);
        playHat(0.036);
        tone(340, 0.085, 'triangle', 0.062, 780);
      },
      playTarget: function (combo) {
        var sc = [349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0, 1046.5];
        var f = sc[Math.min(sc.length - 1, Math.max(0, (combo || 0) % sc.length))];
        tone(f, 0.13, 'sine', 0.065, f * 1.04);
        tone(f * 2.0, 0.09, 'triangle', 0.028, f * 2.02, 0.015);
      },
      playLiveCatch: function () {
        tone(523.25, 0.08, 'sine', 0.055, 659.25);
        tone(1046.5, 0.14, 'triangle', 0.045, 1318.5, 0.03);
      },
      playMascotChime: function (mood) {
        if (mood === 'panic') {
          tone(660, 0.08, 'triangle', 0.045, 440);
          tone(520, 0.10, 'sine', 0.038, 392, 0.07);
        } else if (mood === 'fanfare') {
          [698.46, 880.0, 1046.5, 1396.91].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.048, f * 1.01, i * 0.05); });
        } else {
          tone(880, 0.07, 'sine', 0.036, 1174.66);
          tone(1318.5, 0.11, 'sine', 0.032, 1567.98, 0.055);
        }
      },
      playBonusTick: function (step) {
        var f = 587.33 + Math.min(10, step || 0) * 68;
        tone(f, 0.07, 'triangle', 0.045, f * 1.05);
      },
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
      // ★v15.0 新アクション専用・豪華効果音一式（城門・ボス・キャノン・HURRY UP!・ムーンアーツ・ギア・UI）
      playGateHit: function () {
        playSolenoid(72, 0.18);
        tone(220, 0.18, 'sawtooth', 0.075, 96);
        tone(880, 0.14, 'triangle', 0.055, 640, 0.015);
      },
      playGateBreak: function () {
        playHat(0.08);
        tone(110, 0.48, 'sawtooth', 0.10, 38);
        tone(293.66, 0.55, 'triangle', 0.075, 220, 0.03);
        [587.33, 880, 1174.66, 1760].forEach(function (f, i) { tone(f, 0.34, 'sine', 0.055, f * 0.98, 0.05 + i * 0.04); });
      },
      playBossHit: function () {
        playSolenoid(128, 0.16);
        tone(310, 0.14, 'sawtooth', 0.08, 120);
        tone(1320, 0.16, 'triangle', 0.062, 1980, 0.01);
        tone(1760, 0.10, 'sine', 0.045, 2349, 0.03);
      },
      playBossDefeat: function () {
        tone(140, 0.65, 'sawtooth', 0.095, 36);
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0].forEach(function (f, i) {
          tone(f, 0.42, i % 2 ? 'triangle' : 'sine', 0.072, f * 1.01, 0.12 + i * 0.065);
        });
      },
      playCannonLoad: function () {
        playSolenoid(96, 0.14);
        tone(220, 0.34, 'triangle', 0.062, 880);
        tone(440, 0.34, 'sine', 0.045, 1320, 0.04);
      },
      playCannonFire: function () {
        playHat(0.09);
        tone(150, 0.36, 'sawtooth', 0.11, 38);
        tone(680, 0.24, 'triangle', 0.075, 1840, 0.01);
      },
      playHurryUp: function (hit) {
        if (hit) {
          [659.25, 880, 1046.5, 1318.5, 1567.98, 2093.0].forEach(function (f, i) {
            tone(f, 0.32, 'triangle', 0.074, f * 1.02, i * 0.042);
          });
        } else {
          tone(987.77, 0.09, 'square', 0.045, 1174.66);
          tone(1318.5, 0.12, 'square', 0.048, 1567.98, 0.10);
        }
      },
      playMoonArt: function (kind) {
        if (kind === 1) {
          // クロノス・スロー：時間減速ワープ音
          tone(460, 0.55, 'sine', 0.085, 88);
          tone(920, 0.45, 'triangle', 0.055, 180, 0.04);
        } else if (kind === 2) {
          // 月光マグネット：磁力展開ハミング
          tone(196, 0.42, 'sawtooth', 0.06, 587.33);
          tone(392, 0.42, 'sine', 0.05, 1174.66, 0.04);
        } else {
          // 分身スプリット：クリスタル二重和音
          [783.99, 1046.5, 1318.5, 1567.98, 2093.0].forEach(function (f, i) {
            tone(f, 0.22, 'sine', 0.06, f * 1.04, i * 0.032);
          });
        }
      },
      playGearPick: function () {
        [698.46, 880, 1046.5, 1396.91].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.062, f * 1.03, i * 0.036); });
      },
      playUiClick: function () {
        tone(1480, 0.028, 'triangle', 0.042, 920);
        tone(740, 0.032, 'sine', 0.026, 620, 0.01);
      },
      // ★2号台『アビス・ノーチラス』専用SE：深海ソナーPING＆水圧泡ジェット
      playSonarPing: function () {
        tone(1318.5, 0.55, 'sine', 0.085, 1308.0);
        tone(2637.0, 0.28, 'sine', 0.035, 2616.0, 0.02);
      },
      playHydroLift: function () {
        tone(240, 0.34, 'triangle', 0.075, 1180);
        tone(480, 0.28, 'sine', 0.055, 1760, 0.04);
      },
      // ★3号台『夜桜からくり城』専用SE：大太鼓轟音＆どんでん返し拍子木
      playTaikoDrum: function () {
        tone(118, 0.42, 'triangle', 0.12, 42);
        tone(176, 0.24, 'sine', 0.075, 68, 0.01);
        playHat(0.05);
      },
      playKarakuriFlip: function () {
        tone(1680, 0.045, 'square', 0.055, 1240);
        tone(1980, 0.055, 'triangle', 0.062, 1480, 0.065);
        tone(380, 0.26, 'sine', 0.055, 1320, 0.09);
      },
      // ★4号台『天空の星時計・飛行船 スカイ・アストロラーベ』専用SE：上昇気流ジェット＆星環チャイム
      playWindUpdraft: function () {
        tone(310, 0.36, 'sine', 0.072, 1380);
        tone(620, 0.30, 'triangle', 0.048, 1920, 0.03);
      },
      playStarChime: function () {
        [783.99, 1046.5, 1318.5, 1567.98].forEach(function (f, i) {
          tone(f, 0.22, 'sine', 0.055, f * 1.03, i * 0.038);
        });
      },
      playBallLost: function () { tone(320, 0.35, 'sawtooth', 0.055, 95); }
    };
  }

  return { createAudio: createAudio };
}));
