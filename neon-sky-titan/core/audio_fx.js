(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyTitanAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 第4聖域：戦況連動プロシージャル・バトルBGM（+4 KB・権利クリア・60fps無影響）＋ 効果音
  // ・雑魚ウェーブ：疾走シンセアルペジオ＋4つ打ちキック＆ハイハット
  // ・パワーアップ(Overclock)：1オクターブ上昇＆フィルター解放
  // ・1対1 巨神ボス戦：重低音ベース＋倍速ハイハット＋緊迫マイナー進行
  // ・ボス撃破(Clear)：ビートがスッと消え、澄んだ朝焼け和音パッドへ

  function createAudio() {
    var ctx = null, master = null, bgmGain = null, noiseBuf = null;
    var enabled = false;
    var stepTimer = null;
    var stepIdx = 0;
    var bgmMode = 'waves'; // 'waves' | 'boss' | 'clear' | 'defeat'
    var overclock = false;
    var stageIdx = 0;

    // 4つのスケール進行（ステージごとに調が変わるので12面飽きない！）
    var ROOTS = [220.0, 246.94, 196.0, 261.63]; // A, B, G, C
    var WAVE_ARP = [0, 3, 7, 10, 12, 10, 7, 3, 5, 7, 10, 14, 12, 10, 7, 5];
    var BOSS_ARP = [0, 1, 7, 8, 12, 8, 7, 1, 0, 3, 7, 10, 12, 10, 7, 3];
    var BASS_PAT = [0, 0, -2, -2, -4, -4, -5, -2];

    function midiRatio(semi) { return Math.pow(2, semi / 12); }

    function ensure() {
      if (!enabled) return false;
      if (!ctx) {
        var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.28; master.connect(ctx.destination);
        bgmGain = ctx.createGain(); bgmGain.gain.value = 0.42; bgmGain.connect(master);

        var len = Math.floor(ctx.sampleRate * 0.12);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        var ch = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return true;
    }

    function tone(f, dur, type, vol, delay, toF, dest) {
      if (!ensure()) return;
      var now = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f, now);
      if (toF) o.frequency.exponentialRampToValueAtTime(Math.max(26, toF), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol || 0.2, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g); g.connect(dest || master); o.start(now); o.stop(now + dur + 0.02);
    }

    function playHat(vol) {
      if (!ensure() || !noiseBuf) return;
      var now = ctx.currentTime;
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6800;
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      src.connect(hp); hp.connect(g); g.connect(bgmGain);
      src.start(now); src.stop(now + 0.05);
    }

    function tickBgm() {
      if (!enabled || !ensure()) return;
      var s = stepIdx++ & 15;
      var root = ROOTS[stageIdx % ROOTS.length];

      // クリア余韻：ビートなし・澄んだ朝焼け和音だけ
      if (bgmMode === 'clear') {
        if (s === 0 || s === 8) {
          tone(root * 2, 0.9, 'sine', 0.12, 0, null, bgmGain);
          tone(root * 2.5, 0.9, 'sine', 0.09, 0.04, null, bgmGain);
          tone(root * 3.0, 1.0, 'sine', 0.08, 0.08, null, bgmGain);
        }
        return;
      }
      if (bgmMode === 'defeat') return;

      var isBoss = bgmMode === 'boss';
      // 1) 4つ打ちキック（ボス戦は裏拍アクセント追加）
      if (s % 4 === 0 || (isBoss && s === 14)) {
        tone(isBoss ? 130 : 115, 0.14, 'sine', isBoss ? 0.42 : 0.34, 0, 36, bgmGain);
      }
      // 2) ハイハット（ボス戦＆オーバークロックで16分疾走！）
      if (s % 2 === 1 || isBoss || overclock) {
        playHat((s % 4 === 2) ? 0.11 : 0.06);
      }
      // 3) シンセベース（8分刻み）
      if (s % 2 === 0) {
        var bSemi = BASS_PAT[(s >> 1) & 7];
        var bf = (root * 0.5) * midiRatio(bSemi);
        tone(bf, 0.14, isBoss ? 'sawtooth' : 'triangle', isBoss ? 0.16 : 0.18, 0, null, bgmGain);
      }
      // 4) 超音速シンセアルペジオ
      var arpArr = isBoss ? BOSS_ARP : WAVE_ARP;
      var noteF = root * midiRatio(arpArr[s]) * (overclock ? 2.0 : 1.0);
      tone(noteF, 0.11, overclock ? 'sawtooth' : 'triangle', overclock ? 0.11 : 0.13, 0, null, bgmGain);
    }

    function startSequencer() {
      if (stepTimer) return;
      // 136 BPM 相当の16分音符 (110ms)
      stepTimer = setInterval(tickBgm, 110);
    }

    function stopSequencer() {
      if (stepTimer) { clearInterval(stepTimer); stepTimer = null; }
    }

    return {
      enable: function () { enabled = true; ensure(); startSequencer(); },
      disable: function () {
        enabled = false;
        stopSequencer();
        if (ctx && ctx.state === 'running') ctx.suspend().catch(function () {});
      },
      updateBgm: function (phase, isOverclock, stIdx) {
        bgmMode = phase || 'waves';
        overclock = !!isOverclock;
        stageIdx = stIdx | 0;
      },
      isEnabled: function () { return enabled; },
      playShot: function () { tone(760, 0.11, 'triangle', 0.16, 0, 290); },
      playChargeBlast: function () { tone(180, 0.42, 'sawtooth', 0.28, 0, 48); tone(880, 0.36, 'sine', 0.20, 0.02, 1760); },
      playDroneDown: function () { tone(240, 0.24, 'sawtooth', 0.22, 0, 52); tone(660, 0.2, 'sine', 0.15, 0.02, 990); },
      playBossAppear: function () { tone(92, 0.9, 'sawtooth', 0.30, 0, 54); tone(138, 0.9, 'sine', 0.26, 0.06, 82); },
      playBossDown: function () {
        tone(110, 0.75, 'sawtooth', 0.34, 0, 28);
        [523.25, 659.25, 783.99, 1046.5].forEach(function (n, i) { tone(n, 0.55, 'sine', 0.18, 0.12 + i * 0.06); });
      },
      playRoll: function () { tone(320, 0.2, 'triangle', 0.18, 0, 920); },
      playPowerup: function () { tone(587.33, 0.24, 'sine', 0.22, 0); tone(880, 0.28, 'sine', 0.22, 0.06); tone(1174.66, 0.36, 'sine', 0.22, 0.12); },
      playHit: function () { tone(160, 0.22, 'sawtooth', 0.24, 0, 62); }
    };
  }

  return { createAudio: createAudio };
}));
