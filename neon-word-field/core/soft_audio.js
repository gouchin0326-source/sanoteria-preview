(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonWordSoftAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // やわらかなクリスタルハープ効果音 ＋ 誤爆ゼロ設計のオフライン読み上げ（明示操作時のみ発声）
  function createAudio() {
    var ctx = null;
    var master = null;
    var chimeMuted = false;

    function ensure() {
      if (chimeMuted) return false;
      if (!ctx) {
        var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.22;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return true;
    }

    function harp(freq, dur, vol, delay) {
      if (!ensure()) return;
      var now = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol || 0.25, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (dur || 0.45));
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + (dur || 0.45) + 0.03);
    }

    // 星座へダイブした時の静かな水滴音
    function playDive(idx) {
      var pent = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
      harp(pent[Math.abs(idx | 0) % pent.length], 0.36, 0.2, 0);
    }

    // 言葉を紡いだ時のやわらかな和音
    function playWeave(count) {
      var base = [523.25, 587.33, 659.25, 783.99, 880.0][count % 5];
      harp(base, 0.42, 0.24, 0);
      harp(base * 1.5, 0.5, 0.14, 0.045);
    }

    // 1つ戻す時のそっと引く音
    function playUndo() {
      harp(349.23, 0.22, 0.14, 0);
    }

    // 相手に見せる時の澄んだ鐘の音
    function playShow() {
      harp(523.25, 0.5, 0.2, 0);
      harp(659.25, 0.55, 0.18, 0.05);
      harp(1046.5, 0.7, 0.14, 0.1);
    }

    // 明示操作時のみ発声する安全読み上げ（自動読み上げは構造上禁止）
    function speakExplicit(text, confirmed) {
      if (!confirmed || !text || !String(text).trim()) return false;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
      try {
        window.speechSynthesis.cancel();
        var ut = new SpeechSynthesisUtterance(String(text).trim());
        ut.lang = 'ja-JP';
        ut.rate = 0.96;
        ut.pitch = 1.02;
        window.speechSynthesis.speak(ut);
        return true;
      } catch (_) {
        return false;
      }
    }

    function stopAll() {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      if (ctx && ctx.state === 'running') ctx.suspend().catch(function () {});
    }

    return {
      playDive: playDive,
      playWeave: playWeave,
      playUndo: playUndo,
      playShow: playShow,
      speakExplicit: speakExplicit,
      setChimeMuted: function (m) { chimeMuted = !!m; },
      stopAll: stopAll
    };
  }

  return { createAudio: createAudio };
}));
