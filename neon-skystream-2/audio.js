(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyStream2Audio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 風切り音＋澄んだ天空和音パッド（高度・速度・雲海突破・ほほえみと1対1で呼吸する）
  function createAudio() {
    var ctx = null, master = null, windF = null, windG = null, padG = null;
    var enabled = false;

    function start() {
      if (!ctx) {
        var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.28;
        master.connect(ctx.destination);

        // 風のノイズ
        var len = ctx.sampleRate * 2;
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var ch = buf.getChannelData(0);
        for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        var src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        windF = ctx.createBiquadFilter();
        windF.type = 'bandpass'; windF.frequency.value = 320; windF.Q.value = 1.4;
        windG = ctx.createGain(); windG.gain.value = 0.0;
        src.connect(windF); windF.connect(windG); windG.connect(master);
        src.start();

        // 澄んだ5度＋9度 天空パッド
        padG = ctx.createGain(); padG.gain.value = 0.0; padG.connect(master);
        [220.0, 329.63, 493.88].forEach(function (f) {
          var o = ctx.createOscillator();
          o.type = 'sine'; o.frequency.value = f;
          var og = ctx.createGain(); og.gain.value = 0.07;
          o.connect(og); og.connect(padG); o.start();
        });
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      enabled = true;
      return true;
    }

    function update(speedNorm, boost, warmth, cloudBand) {
      if (!ctx || !enabled) return;
      var now = ctx.currentTime;
      windF.frequency.setTargetAtTime(240 + speedNorm * 1100 + boost * 800 + cloudBand * 420, now, 0.1);
      windG.gain.setTargetAtTime(0.08 + speedNorm * 0.14 + boost * 0.10 + cloudBand * 0.12, now, 0.1);
      padG.gain.setTargetAtTime(0.18 + warmth * 0.35 + (1.0 - cloudBand) * 0.12, now, 0.18);
    }

    function stop() {
      enabled = false;
      if (ctx && windG && padG) {
        windG.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        padG.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        if (ctx.state === 'running') ctx.suspend().catch(function () {});
      }
    }

    return {
      start: start,
      update: update,
      stop: stop,
      isEnabled: function () { return enabled; }
    };
  }

  return { createAudio: createAudio };
}));
