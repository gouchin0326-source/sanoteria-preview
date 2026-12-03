(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonWordSoftAudio = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // やわらかなハープ効果音 ＋ 呼び出しチャイム（隣の部屋まで届く澄んだ和音ベル）＋ 誤爆ゼロ安全読み上げ
  function createAudio() {
    var ctx = null;
    var master = null;
    var chimeMuted = false;
    var bellTimer = null;

    function ensure(forceAudible) {
      if (chimeMuted && !forceAudible) return false;
      if (!ctx) {
        var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.28;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return true;
    }

    function tone(freq, dur, vol, delay, type, forceAudible) {
      if (!ensure(forceAudible)) return;
      var now = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol || 0.24, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (dur || 0.45));
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + (dur || 0.45) + 0.03);
    }

    function playDive(idx) {
      var pent = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
      tone(pent[Math.abs(idx | 0) % pent.length], 0.34, 0.2, 0, 'sine', false);
    }

    function playWeave(count) {
      var base = [523.25, 587.33, 659.25, 783.99, 880.0][count % 5];
      tone(base, 0.4, 0.22, 0, 'sine', false);
      tone(base * 1.5, 0.48, 0.12, 0.045, 'sine', false);
    }

    function playUndo() {
      tone(349.23, 0.22, 0.14, 0, 'sine', false);
    }

    function playShow() {
      tone(523.25, 0.48, 0.2, 0, 'sine', false);
      tone(659.25, 0.52, 0.16, 0.05, 'sine', false);
      tone(1046.5, 0.65, 0.13, 0.1, 'sine', false);
    }

    // 呼び出しベル（不快な警告音ではなく、隣の部屋にも通る澄んだ2連ドアチャイム和音）
    function ringOnce() {
      tone(659.25, 0.75, 0.75, 0.0, 'triangle', true);
      tone(1318.5, 0.65, 0.35, 0.0, 'sine', true);
      tone(523.25, 0.95, 0.75, 0.38, 'triangle', true);
      tone(1046.5, 0.85, 0.35, 0.38, 'sine', true);
    }

    function startCallBell() {
      stopCallBell();
      ringOnce();
      bellTimer = setInterval(ringOnce, 2200);
    }

    function stopCallBell() {
      if (bellTimer) {
        clearInterval(bellTimer);
        bellTimer = null;
      }
    }

    // 明示操作時のみ発声する安全読み上げ（自動読み上げは構造上禁止）
    function speakExplicit(text, confirmed) {
      if (!confirmed || !text || !String(text).trim()) return false;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
      try {
        window.speechSynthesis.cancel();
        var ut = new SpeechSynthesisUtterance(String(text).trim());
        ut.lang = 'ja-JP';
        ut.rate = 0.95;
        ut.pitch = 1.02;
        window.speechSynthesis.speak(ut);
        return true;
      } catch (_) {
        return false;
      }
    }

    function stopAll() {
      stopCallBell();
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
      startCallBell: startCallBell,
      stopCallBell: stopCallBell,
      isCalling: function () { return !!bellTimer; },
      speakExplicit: speakExplicit,
      setChimeMuted: function (m) { chimeMuted = !!m; },
      stopAll: stopAll
    };
  }

  return { createAudio: createAudio };
}));
