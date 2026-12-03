(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMachAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 100% プロシージャル超音速サウンド（外部音声ファイルゼロ・権利クリア）
  // ジェット風切り音＋クリスタル倍音チャイム＋音速衝撃波ドロップ＋共鳴レーザーハープ

  function createAudio() {
    var ctx = null;
    var master = null;
    var windGain = null;
    var windFilter = null;
    var muted = false;
    var running = false;

    function ensure() {
      if (muted) return false;
      if (!ctx) {
        var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.34;
        master.connect(ctx.destination);

        // 連続マッハ風切り音（ノイズバッファ→バンドパス）
        var len = ctx.sampleRate * 2;
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var ch = buf.getChannelData(0);
        for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        var noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.value = 260;
        windFilter.Q.value = 1.6;
        windGain = ctx.createGain();
        windGain.gain.value = 0.0;
        noise.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(master);
        noise.start();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      running = true;
      return true;
    }

    function updateWind(speedNorm, overdrive, active) {
      if (!ctx || !windGain || !windFilter) return;
      var now = ctx.currentTime;
      if (muted || !active) {
        windGain.gain.setTargetAtTime(0.0, now, 0.08);
        return;
      }
      windFilter.frequency.setTargetAtTime(220 + speedNorm * 1450 + overdrive * 900, now, 0.08);
      windGain.gain.setTargetAtTime(0.06 + speedNorm * 0.14 + overdrive * 0.08, now, 0.08);
    }

    function tone(freq, dur, type, vol, delay, slideTo) {
      if (!ensure()) return;
      var now = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(28, slideTo), now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol || 0.22, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    function playPrism(slot, colorIdx) {
      var base = [523.25, 587.33, 659.25, 783.99][colorIdx % 4];
      var mult = slot >= 2 ? 1.5 : 1.0;
      tone(base * mult, 0.18, 'triangle', 0.24, 0);
      tone(base * mult * 2.0, 0.14, 'sine', 0.12, 0.015);
    }

    function playChainBlast(chain) {
      var shift = Math.pow(1.06, Math.min(chain, 8));
      // サブベース衝撃波ドロップ
      tone(135, 0.42, 'sine', 0.42, 0, 38);
      // メジャー9th クリスタル和音アルペジオ
      tone(523.25 * shift, 0.34, 'triangle', 0.24, 0.0);
      tone(659.25 * shift, 0.34, 'triangle', 0.22, 0.035);
      tone(783.99 * shift, 0.38, 'sine', 0.22, 0.07);
      tone(1174.66 * shift, 0.44, 'sine', 0.18, 0.105);
    }

    function playGateShatter(chain) {
      var shift = Math.pow(1.05, Math.min(chain, 10));
      tone(110, 0.55, 'sawtooth', 0.26, 0, 32);
      tone(90, 0.55, 'sine', 0.44, 0, 30);
      // ガラス粉砕シマー
      var notes = [880, 1174.66, 1318.5, 1760, 2093];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i] * shift, 0.28, 'sine', 0.14, i * 0.028);
      }
    }

    function playResonanceWave() {
      // 上昇レーザーハープ共鳴波
      tone(330, 0.36, 'sine', 0.24, 0, 1320);
      tone(495, 0.32, 'triangle', 0.18, 0.04, 1760);
    }

    function playGateDamp() {
      tone(220, 0.22, 'sawtooth', 0.14, 0, 110);
    }

    function playSectorShift() {
      tone(392, 0.35, 'triangle', 0.2, 0, 784);
      tone(587.33, 0.45, 'sine', 0.18, 0.08, 1174.66);
    }

    function playBarrelRoll() {
      tone(280, 0.22, 'triangle', 0.22, 0, 880);
      tone(560, 0.18, 'sine', 0.14, 0.03, 1240);
    }

    function setMuted(m) {
      muted = !!m;
      if (muted && windGain && ctx) windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    }

    function stopAll() {
      running = false;
      if (windGain && ctx) windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      if (ctx && ctx.state === 'running') ctx.suspend().catch(function () {});
    }

    return {
      ensure: ensure,
      updateWind: updateWind,
      playPrism: playPrism,
      playChainBlast: playChainBlast,
      playGateShatter: playGateShatter,
      playResonanceWave: playResonanceWave,
      playGateDamp: playGateDamp,
      playSectorShift: playSectorShift,
      playBarrelRoll: playBarrelRoll,
      setMuted: setMuted,
      stopAll: stopAll,
      isRunning: function () { return running; }
    };
  }

  return { createAudio: createAudio };
}));
