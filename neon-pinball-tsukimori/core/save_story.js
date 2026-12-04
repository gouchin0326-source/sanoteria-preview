(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonTsukimoriStory = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり — 端末内オートセーブ（通信ゼロ・カメラ画像保存ゼロ）＆専用立ち絵・掛け合い会話劇モジュール

  var SAVE_KEY = 'tsukimori_pinball_save_v1';

  function defaultSave() {
    return {
      v: 1,
      storyStage: 0,
      clearedCount: 0,
      highScore: 0,
      trialBest: 0,
      vsWins: 0,
      perfectFlips: 0,
      endingSeen: false,
      settings: {
        sound: true,
        nodFlip: true,
        haptics: true,
        sensitivity: 1.0
      }
    };
  }

  function createSaveStore(storageOverride) {
    var mem = defaultSave();
    function getStorage() {
      if (storageOverride) return storageOverride;
      try { return (typeof window !== 'undefined' && window.localStorage) ? window.localStorage : null; } catch (_) { return null; }
    }
    function load() {
      var st = getStorage();
      var base = defaultSave();
      if (!st) return Object.assign(base, mem, { settings: Object.assign(base.settings, mem.settings || {}) });
      try {
        var raw = st.getItem(SAVE_KEY);
        if (!raw) return base;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;
        mem = Object.assign(base, parsed, { settings: Object.assign(base.settings, parsed.settings || {}) });
        return mem;
      } catch (_) {
        return base;
      }
    }
    function save(data) {
      var base = defaultSave();
      mem = Object.assign(base, data || {}, { settings: Object.assign(base.settings, (data && data.settings) || {}) });
      var st = getStorage();
      if (st) {
        try { st.setItem(SAVE_KEY, JSON.stringify(mem)); } catch (_) {}
      }
      return mem;
    }
    function clear() {
      mem = defaultSave();
      var st = getStorage();
      if (st) {
        try { st.removeItem(SAVE_KEY); } catch (_) {}
      }
      return mem;
    }
    function hasContinue(data) {
      var d = data || load();
      return !!(d.storyStage > 0 || d.clearedCount > 0 || d.highScore > 0);
    }
    return { load: load, save: save, clear: clear, hasContinue: hasContinue, defaultSave: defaultSave };
  }

  var SPEAKERS = {
    koro:   { name: 'コロ',   col: '#7af4ff', badge: '月空のモモンガ' },
    pin:    { name: 'ピン',   col: '#ffe27a', badge: '灯火ホタル' },
    luno:   { name: 'ルノ',   col: '#a8e6ff', badge: 'ライバル月鳥' },
    tobari: { name: 'トバリ', col: '#d49eff', badge: '黒曜の門番' },
    komari: { name: 'コマリ', col: '#84d8ff', badge: '氷風の精霊' },
    yakumo: { name: 'ヤクモ', col: '#ff8a7a', badge: '日食の冠' },
    all:    { name: 'みんな', col: '#ffe27a', badge: '24の月世界' }
  };

  var SCENES = {
    prologue: [
      { dur: 5.5, castRight: 'pin', speaker: 'pin', side: 'right', emote: '!', mood: 'surprised', gesture: 'wave', title: 'PROLOGUE · 夜空の異変', line: 'たいへんコロ！ 24の月光が砕けて、夜空じゅうに散らばっちゃった！' },
      { dur: 5.2, castRight: 'pin', speaker: 'koro', side: 'left', emote: '✦', mood: 'excited', gesture: 'cheer', title: 'PROLOGUE · 旅立ち', line: 'まかせてピン！ ぼくの翼と銀玉で、ぜんぶ取り戻してくるよ！' },
      { dur: 5.6, castRight: 'luno', speaker: 'luno', side: 'right', emote: '♪', mood: 'smug', gesture: 'spread', title: 'RIVAL · 月鳥ルノ登場', line: 'ふふん、新米モモンガに務まるかな？ 月の銀玉はこのルノが一番に集めてみせる！' },
      { dur: 5.2, castRight: 'luno', speaker: 'koro', side: 'left', emote: '!', mood: 'determined', gesture: 'cheer', title: 'STAGE 1 · 満月神殿', line: '負けないよルノ！ よーし、最初の満月神殿へ飛び込むぞ！' }
    ],
    ch0_vs: [
      { dur: 5.2, castRight: 'tobari', speaker: 'tobari', side: 'right', emote: '!', mood: 'serious', gesture: 'guard', title: 'VS DUEL · 黒曜の門番', line: 'これより先は月の聖域。門番トバリの守りを抜けるか試させてもらう。' },
      { dur: 5.0, castRight: 'tobari', speaker: 'koro', side: 'left', emote: '✦', mood: 'determined', gesture: 'cheer', title: 'VS DUEL · 5点先取', line: 'うわっ、大きな門番！ パドルの隙を突いて5ゴール決めて突破するぞ！' }
    ],
    ch1: [
      { dur: 5.4, castRight: 'komari', speaker: 'komari', side: 'right', emote: '♪', mood: 'tease', gesture: 'giggle', title: 'CHAPTER II · 氷風の精霊', line: 'ふふっ、ここまで来るとはね。でも私の氷風で、銀玉は思い通りに飛ばないよ？' },
      { dur: 5.4, castRight: 'luno', speaker: 'luno', side: 'right', emote: '!', mood: 'serious', gesture: 'spread', title: 'CHAPTER II · ライバルの助言', line: 'コロ、風の向きを読むんだ！ 逆らわず翼で乗れば、逆に加速できるぞ！' },
      { dur: 5.0, castRight: 'komari', speaker: 'koro', side: 'left', emote: '✦', mood: 'happy', gesture: 'cheer', title: 'CHAPTER II · 旋風の空へ', line: 'ルノ、ヒントありがとう！ 氷の風も味方にしてみせるよ！' }
    ],
    ch2: [
      { dur: 5.5, castRight: 'yakumo', speaker: 'yakumo', side: 'right', emote: '!', mood: 'menace', gesture: 'summon', title: 'FINAL CHAPTER · 日食の冠', line: '愚かな光の子らよ……日食の冠ヤクモが、すべての月を闇に沈める。' },
      { dur: 5.5, castRight: 'pin', speaker: 'pin', side: 'right', emote: '✦', mood: 'surprised', gesture: 'wave', title: 'FINAL CHAPTER · 弱点発見', line: 'コロ！ ヤクモの冠が3つに割れた瞬間、真ん中の光る核が弱点になるよ！' },
      { dur: 5.2, castRight: 'yakumo', speaker: 'koro', side: 'left', emote: '!', mood: 'determined', gesture: 'cheer', title: 'FINAL BATTLE', line: 'みんなの想いを銀玉に乗せて――いざ、最終決戦だ！' }
    ],
    ending: [
      { dur: 5.4, castRight: 'yakumo', speaker: 'yakumo', side: 'right', emote: '✦', mood: 'calm', gesture: 'calm', title: 'MOON RESTORED', line: '……見事だ。砕けた24の月光は、再びひとつの満月へ還った。' },
      { dur: 5.4, castRight: 'luno', speaker: 'luno', side: 'right', emote: '♪', mood: 'happy', gesture: 'spread', title: 'EPILOGUE · ライバル', line: 'ちぇっ、今回はお前の勝ちだコロ。でも次の競演では負けないからな！' },
      { dur: 5.6, castRight: 'ensemble', speaker: 'all', side: 'both', emote: '✦', mood: 'happy', gesture: 'cheer', title: 'GRAND ENDING', line: 'やったねコロ！ 満月の夜空に、みんなの笑顔が戻ってきたよ！' },
      { dur: 7.0, castRight: 'ensemble', speaker: 'koro', side: 'both', emote: '♪', mood: 'happy', gesture: 'cheer', title: 'THANK YOU FOR PLAYING', line: 'TSUKIMORI PINBALL — コロとみんなの旅は、いつでも『つづきから』。', showStats: true }
    ]
  };

  function getSceneForStage(stageIdx) {
    if (stageIdx === 0) return 'prologue';
    if (stageIdx === 1) return 'ch0_vs';
    if (stageIdx === 8) return 'ch1';
    if (stageIdx === 18) return 'ch2';
    return null;
  }

  function createCutscenePlayer(onVoice) {
    var activeKey = null, beats = [], idx = 0, elapsed = 0, lastChar = 0, onDone = null;
    function start(key, cb) {
      var list = SCENES[key];
      if (!list || !list.length) { if (cb) cb(); return false; }
      activeKey = key; beats = list; idx = 0; elapsed = 0; lastChar = 0; onDone = cb || null;
      return true;
    }
    function advance() {
      if (!activeKey) return false;
      idx++; elapsed = 0; lastChar = 0;
      if (idx >= beats.length) {
        var done = onDone;
        activeKey = null; beats = []; idx = 0; onDone = null;
        if (done) done();
      }
      return true;
    }
    function tapAdvance() {
      if (!activeKey) return false;
      var beat = beats[idx];
      var fullLen = (beat && beat.line) ? beat.line.length : 0;
      var shown = Math.floor(elapsed * 26) + 2;
      if (shown < fullLen) {
        elapsed = fullLen / 26 + 0.1;
        lastChar = fullLen;
        return 'revealed';
      }
      advance();
      return 'advanced';
    }
    function skip() {
      if (!activeKey) return;
      var done = onDone;
      activeKey = null; beats = []; idx = 0; lastChar = 0; onDone = null;
      if (done) done();
    }
    function step(dt) {
      if (!activeKey) return null;
      elapsed += Math.min(0.05, dt || 0.016);
      var beat = beats[idx];
      var fullLen = beat.line ? beat.line.length : 0;
      var shown = Math.min(fullLen, Math.floor(elapsed * 26) + 2);
      if (shown > lastChar) {
        if (onVoice && shown % 2 === 0) {
          var ch = beat.line[shown - 1];
          if (ch && ch !== ' ' && ch !== '、' && ch !== '。' && ch !== '・') onVoice(beat.speaker);
        }
        lastChar = shown;
      }
      if (elapsed >= beat.dur) {
        advance();
        return activeKey ? beats[idx] : null;
      }
      return beat;
    }
    function isPlaying() { return !!activeKey; }
    function getState() {
      if (!activeKey) return null;
      return { key: activeKey, beat: beats[idx], idx: idx, total: beats.length, t: elapsed };
    }
    return { start: start, advance: advance, tapAdvance: tapAdvance, skip: skip, step: step, isPlaying: isPlaying, getState: getState };
  }

  function wrapLines(ctx, text, maxW) {
    var lines = [], cur = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) { lines.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function roundRect(ctx, x, y, rw, rh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + rw, y, x + rw, y + rh, r);
    ctx.arcTo(x + rw, y + rh, x, y + rh, r);
    ctx.arcTo(x, y + rh, x, y, r);
    ctx.arcTo(x, y, x + rw, y, r);
    ctx.closePath();
  }

  // ===== Lv.2 Live2D風・リッチアニメ立ち絵ポートレート（2段階セル影・リムライト・毛束/羽/マント独立揺れ・多層瞳・細密装飾！） =====
  function isBlinking(time, offset) {
    var cyc = (time + offset) % 3.5;
    return cyc > 3.35 && cyc < 3.47;
  }

  function mouthOpenAmt(talking, typing, time) {
    if (!talking) return 0;
    if (!typing) return 0.14 + 0.08 * Math.sin(time * 4.2);
    return 0.28 + 0.72 * Math.abs(Math.sin(time * 17.5));
  }

  // 共通：多層アニメ瞳（上まつげ・虹彩グラデーション・白星ハイライト・下部三日月反射）
  function drawAnimeEye(ctx, x, y, rx, ry, irisTop, irisBot, ink, blink, smileArc, glanceX) {
    if (blink || smileArc) {
      ctx.strokeStyle = ink; ctx.lineWidth = 3.0; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y + 2, rx * 0.95, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      return;
    }
    var gx = glanceX || 0;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var ig = ctx.createLinearGradient(x, y - ry * 0.8, x, y + ry * 0.8);
    ig.addColorStop(0, irisTop); ig.addColorStop(1, irisBot);
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.ellipse(x + gx, y + 0.6, rx * 0.72, ry * 0.78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0e1428';
    ctx.beginPath(); ctx.ellipse(x + gx, y + 0.4, rx * 0.36, ry * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    // 下部三日月反射＋上部白星ハイライト
    ctx.fillStyle = 'rgba(180, 250, 255, 0.85)';
    ctx.beginPath(); ctx.ellipse(x + gx, y + ry * 0.44, rx * 0.36, ry * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + gx - rx * 0.3, y - ry * 0.34, rx * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + gx + rx * 0.32, y - ry * 0.12, rx * 0.12, 0, Math.PI * 2); ctx.fill();
    // 濃い上まつげライン
    ctx.strokeStyle = ink; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, rx * 1.04, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  }

  // 1) 主役・コロ（Lv.2：2段階セル影・揺れる前髪毛束・真鍮二重ゴーグル・工具ポーチ＆回転歯車・2層赤スカーフ・銀玉ガッツポーズ）
  function drawPortraitKoro(ctx, x, y, sc, time, talking, typing, mood, gesture) {
    var breathe = Math.sin(time * 3.4) * 3.2;
    var hop = talking ? Math.abs(Math.sin(time * 7.5)) * 11 : 0;
    var tailAng = Math.sin(time * 3.6 - 0.5) * 0.17 + (talking ? 0.12 : 0);
    var wingFlap = Math.sin(time * (talking ? 9.5 : 3.2)) * (talking ? 0.18 : 0.06);
    var earTwitch = Math.sin(time * 5.2 - 0.3) * 0.09;
    var tuftSway = Math.sin(time * 6.4 - 0.8) * 3.0;
    var blink = isBlinking(time, 0.3);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#151e38';

    ctx.save();
    ctx.translate(x, y + breathe - hop);
    ctx.scale(sc, sc);

    // 大きな三日月尻尾（ダークファー外郭＋黄金三日月グラデ＋リムライト）
    ctx.save();
    ctx.translate(-34, 34);
    ctx.rotate(-0.34 + tailAng);
    var tBg = ctx.createLinearGradient(-45, -100, 15, 10);
    tBg.addColorStop(0, '#364d74'); tBg.addColorStop(1, '#1e2c48');
    ctx.fillStyle = tBg; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-58, -22, -66, -98, -6, -112);
    ctx.bezierCurveTo(-26, -78, -16, -34, 18, -12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    var tg = ctx.createLinearGradient(-44, -96, 6, -14);
    tg.addColorStop(0, '#fff4b8'); tg.addColorStop(0.55, '#ffd45e'); tg.addColorStop(1, '#d98f1e');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.bezierCurveTo(-44, -30, -50, -86, -10, -100);
    ctx.bezierCurveTo(-30, -72, -20, -34, 8, -16);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // 左右フリッパー飛膜翼（2段階ティール影＋黄金フリッパー紋様＋肉球つき小手）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(22, 14);
      ctx.rotate(wingFlap * 0.9 - (gesture === 'cheer' && s === 1 ? 0.45 : 0));
      var wg = ctx.createLinearGradient(0, -20, 56, 42);
      wg.addColorStop(0, '#1f7486'); wg.addColorStop(1, '#0e3c48');
      ctx.fillStyle = wg; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.bezierCurveTo(44, -28, 70, 4, 54, 44);
      ctx.bezierCurveTo(32, 48, 12, 36, 0, 26);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffd862'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(12, 16); ctx.lineTo(42, 4); ctx.arc(41, 10, 5, -0.8, 1.8); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = 'rgba(138, 248, 255, 0.72)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(8, -6); ctx.quadraticCurveTo(36, -16, 54, 4); ctx.stroke();
      ctx.restore();
    }

    // 胴体（2段階セル影＋クリームお腹＋革ベルト＆回転歯車の工具ポーチ）
    var bodyG = ctx.createLinearGradient(-32, 0, 32, 70);
    bodyG.addColorStop(0, '#364d74'); bodyG.addColorStop(1, '#1e2c48');
    ctx.fillStyle = bodyG; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.ellipse(0, 34, 34, 42, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#faf0dc';
    ctx.beginPath(); ctx.ellipse(0, 38, 22, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dec9aa';
    ctx.beginPath(); ctx.arc(0, 44, 20, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
    // 斜め革ベルト＋真鍮バックル
    ctx.strokeStyle = '#7e4420'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(20, 12); ctx.lineTo(-22, 48); ctx.stroke();
    ctx.fillStyle = '#f5be36'; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
    roundRect(ctx, -6, 26, 12, 11, 2); ctx.fill(); ctx.stroke();
    // 腰の工具ポーチ＋回転金歯車
    ctx.save(); ctx.translate(-26, 46); ctx.rotate(0.18);
    ctx.fillStyle = '#844824'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
    roundRect(ctx, -10, -8, 20, 18, 5); ctx.fill(); ctx.stroke();
    ctx.rotate(time * 2.2);
    ctx.fillStyle = '#ffd45e';
    for (var gi = 0; gi < 6; gi++) {
      var ga = gi * Math.PI / 3;
      ctx.beginPath(); ctx.arc(Math.cos(ga) * 5, Math.sin(ga) * 5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 2層の赤スカーフ（表＋裏影が遅延してなびく！）
    var sw1 = Math.sin(time * 7.2 - 0.4) * 9, sw2 = Math.sin(time * 7.2 - 1.1) * 11;
    ctx.fillStyle = '#a82018'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, 16); ctx.quadraticCurveTo(-48, 28 + sw2 * 0.5, -60, 52 + sw2);
    ctx.lineTo(-42, 56 + sw2 * 0.7); ctx.quadraticCurveTo(-28, 34, -8, 20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ee4830';
    ctx.beginPath();
    ctx.moveTo(-18, 12); ctx.quadraticCurveTo(-44, 20 + sw1 * 0.5, -54, 42 + sw1);
    ctx.lineTo(-34, 46 + sw1 * 0.7); ctx.quadraticCurveTo(-24, 28, -8, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-28, 4); ctx.quadraticCurveTo(0, 20, 28, 4);
    ctx.lineTo(24, 19); ctx.quadraticCurveTo(0, 30, -24, 19); ctx.closePath(); ctx.fill(); ctx.stroke();

    // 大きな丸耳（右耳に黄金フープピアス＋耳内ピンクグラデ）
    for (var es = -1; es <= 1; es += 2) {
      ctx.save();
      ctx.translate(es * 29, -36);
      ctx.rotate(es * (0.36 + earTwitch));
      ctx.fillStyle = '#2d4264'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.ellipse(0, -14, 16, 23, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      var eg = ctx.createLinearGradient(0, -28, 0, 2);
      eg.addColorStop(0, '#ffd8cc'); eg.addColorStop(1, '#e89d8e');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.ellipse(0, -13, 8.5, 14, 0, 0, Math.PI * 2); ctx.fill();
      if (es > 0) {
        ctx.strokeStyle = '#ffd45e'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.arc(13, -6, 5.5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    // 頭（ふさふさ頬毛＋クリーム顔＋揺れる3本前髪毛束！）
    ctx.fillStyle = '#2d4264'; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.bezierCurveTo(26, -56, 40, -40, 38, -22);
    ctx.lineTo(46, -17); ctx.lineTo(37, -10);
    ctx.bezierCurveTo(35, 4, 20, 10, 0, 10);
    ctx.bezierCurveTo(-20, 10, -35, 4, -37, -10);
    ctx.lineTo(-46, -17); ctx.lineTo(-38, -22);
    ctx.bezierCurveTo(-40, -40, -26, -56, 0, -56);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#faf0dc';
    ctx.beginPath(); ctx.ellipse(0, -15, 31, 24, 0, 0, Math.PI * 2); ctx.fill();
    // 額のダーク模様＆揺れる前髪毛束
    ctx.fillStyle = '#2d4264';
    ctx.beginPath();
    ctx.moveTo(-28, -32); ctx.quadraticCurveTo(-12, -38, 0, -26 + tuftSway * 0.3);
    ctx.quadraticCurveTo(12, -38, 28, -32); ctx.quadraticCurveTo(18, -48, 0, -48); ctx.quadraticCurveTo(-18, -48, -28, -32);
    ctx.closePath(); ctx.fill();

    // 真鍮二重枠の整備士ゴーグル（斜め反射＋革ステッチ）
    ctx.fillStyle = '#844824'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    roundRect(ctx, -36, -52, 72, 13, 6); ctx.fill(); ctx.stroke();
    for (var gs = -1; gs <= 1; gs += 2) {
      ctx.fillStyle = '#f5be36'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(gs * 14.5, -46, 12.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      var lg = ctx.createLinearGradient(gs * 14.5 - 8, -54, gs * 14.5 + 8, -38);
      lg.addColorStop(0, '#eefaff'); lg.addColorStop(0.55, '#72e2ff'); lg.addColorStop(1, '#2d7ea8');
      ctx.fillStyle = lg; ctx.strokeStyle = '#9c6214'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(gs * 14.5, -46, 8.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(gs * 14.5 - 4.5, -42.5); ctx.lineTo(gs * 14.5 + 3.5, -50.5); ctx.stroke();
    }

    // 多層アニメ瞳＋感情眉＋ふんわりチーク＆やんちゃ線
    for (var ps = -1; ps <= 1; ps += 2) {
      drawAnimeEye(ctx, ps * 14, -20, 6.8, 8.2, '#243a78', '#68f4ff', INK, blink, mood === 'happy', talking ? 0.8 : 0);
      if (mood === 'determined' || mood === 'excited') {
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(ps * 22, -31); ctx.lineTo(ps * 8, mood === 'determined' ? -28 : -32); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 136, 130, 0.44)';
      ctx.beginPath(); ctx.ellipse(ps * 22, -11, 6.2, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#c83428'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(19, -11); ctx.lineTo(25, -13); ctx.moveTo(20, -8); ctx.lineTo(26, -10); ctx.stroke();

    // 鼻＆口パク（小さな八重歯！）
    ctx.fillStyle = '#e86878';
    ctx.beginPath(); ctx.moveTo(-3.2, -14); ctx.lineTo(3.2, -14); ctx.lineTo(0, -10.5); ctx.closePath(); ctx.fill();
    if (mouth > 0.15) {
      ctx.fillStyle = '#d94860'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(0, -4.5, 7.0, 2.4 + mouth * 6.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-3.0, -7.2, 6.0, 2.4);
    } else {
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-6.5, -7); ctx.quadraticCurveTo(0, -2.5, 6.5, -7); ctx.stroke();
    }

    // 手＆輝くクローム銀玉（ガッツポーズ！）
    var raiseY = (gesture === 'cheer' && talking) ? (-18 - Math.abs(Math.sin(time * 9)) * 10) : 16;
    ctx.fillStyle = '#2d4264'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(-22, 30, 10, 12, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(26, raiseY, 10, 13, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var ballG = ctx.createRadialGradient(22, raiseY - 12, 2, 26, raiseY - 8, 14);
    ballG.addColorStop(0, '#ffffff'); ballG.addColorStop(0.45, '#c8ecff'); ballG.addColorStop(1, '#486c96');
    ctx.fillStyle = ballG; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(26, raiseY - 8, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 2) ピン（Lv.2：ステンドグラス風4枚羽脈・金縁ケープ・揺らめく炎入りの細密ランタン・ウルウルアニメ瞳）
  function drawPortraitPin(ctx, x, y, sc, time, talking, typing) {
    var hover = Math.sin(time * 5.2) * 8 - (talking ? Math.abs(Math.sin(time * 9.5)) * 10 : 0);
    var wingAng = Math.sin(time * 26) * 0.42;
    var blink = isBlinking(time, 1.1);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#241b0a';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 4枚のステンドグラス風・妖精羽（羽脈ライン＋虹色グラデ）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(10, -8);
      ctx.rotate(-0.2 + wingAng);
      var wGrad = ctx.createLinearGradient(0, -24, 58, 18);
      wGrad.addColorStop(0, 'rgba(210, 252, 255, 0.78)'); wGrad.addColorStop(0.6, 'rgba(130, 232, 255, 0.48)'); wGrad.addColorStop(1, 'rgba(255, 232, 150, 0.62)');
      ctx.fillStyle = wGrad; ctx.strokeStyle = '#c8f8ff'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(30, -14, 32, 14, -0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(23, 8, 23, 10.5, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(48, -22); ctx.moveTo(6, 4); ctx.lineTo(38, 12); ctx.stroke();
      ctx.restore();
    }

    // 黄金ホタルの暖色オーラ
    var glow = ctx.createRadialGradient(0, 34, 4, 0, 34, 54);
    glow.addColorStop(0, 'rgba(255, 240, 140, 0.90)'); glow.addColorStop(1, 'rgba(255, 200, 50, 0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 34, 54, 0, Math.PI * 2); ctx.fill();

    // 体＆金縁トリムの夜空ケープ＋赤いリボン
    ctx.fillStyle = '#fff2be'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, 22, 22, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var capG = ctx.createLinearGradient(0, 4, 0, 38);
    capG.addColorStop(0, '#3e64a0'); capG.addColorStop(1, '#1e345c');
    ctx.fillStyle = capG;
    ctx.beginPath(); ctx.moveTo(-25, 4); ctx.quadraticCurveTo(0, 18, 25, 4); ctx.lineTo(30, 32); ctx.quadraticCurveTo(0, 42, -30, 32); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(-28, 29); ctx.quadraticCurveTo(0, 38, 28, 29); ctx.stroke();

    // 光る触角＆ふわり前髪＋頭
    for (var as = -1; as <= 1; as += 2) {
      var aw = Math.sin(time * 7 + as) * 5;
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(as * 10, -40); ctx.quadraticCurveTo(as * 24, -64 + aw, as * 32, -56 + aw); ctx.stroke();
      ctx.fillStyle = '#fff8c8'; ctx.beginPath(); ctx.arc(as * 32, -56 + aw, 6.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff5dc'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, -18, 29, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe072';
    ctx.beginPath(); ctx.arc(0, -24, 29, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(14, -26); ctx.lineTo(0, -34); ctx.lineTo(-14, -26); ctx.closePath(); ctx.fill(); ctx.stroke();

    // ウルウル多層アニメ瞳＋ほっぺ＋口パク
    for (var ps = -1; ps <= 1; ps += 2) {
      drawAnimeEye(ctx, ps * 11.5, -18, 6.2, 7.2, '#8a5210', '#ffe478', INK, blink, false, Math.sin(time * 2.5) * 0.8);
      ctx.fillStyle = 'rgba(255, 145, 130, 0.45)';
      ctx.beginPath(); ctx.ellipse(ps * 17, -10, 4.8, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e05a68'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, -5, 4.8, 1.8 + mouth * 5.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 細密な黄金ランタン（真鍮上下キャップ＋ガラス枠＋揺らめく炎の芯！）
    var lx = -34, ly = 14 + Math.sin(time * 9) * (talking ? 9 : 3);
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-18, 12); ctx.lineTo(lx, ly - 13); ctx.stroke();
    var lg2 = ctx.createRadialGradient(lx, ly + 2, 2, lx, ly + 2, 26);
    lg2.addColorStop(0, 'rgba(255, 240, 150, 0.72)'); lg2.addColorStop(1, 'rgba(255, 200, 60, 0)');
    ctx.fillStyle = lg2; ctx.beginPath(); ctx.arc(lx, ly + 2, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff0a8'; ctx.strokeStyle = '#9c6c18'; ctx.lineWidth = 2.2;
    roundRect(ctx, lx - 10, ly - 10, 20, 24, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d49a2a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    roundRect(ctx, lx - 12, ly - 14, 24, 5, 2); ctx.fill(); ctx.stroke();
    roundRect(ctx, lx - 12, ly + 12, 24, 5, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(lx, ly + 2 + Math.sin(time * 16) * 1.5, 4.2, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 3) ルノ（Lv.2：3段羽弁マント・遅延揺れ飾り羽・宝石入り三日月冠・襟付きベスト＆鋭い黄金アニメ瞳）
  function drawPortraitLuno(ctx, x, y, sc, time, talking, typing, mood) {
    var bob = Math.sin(time * 3.0) * 4 - (talking ? Math.abs(Math.sin(time * 6.5)) * 7 : 0);
    var headTilt = Math.sin(time * 2.4) * 0.06 + (talking ? -0.07 : 0);
    var spread = talking ? 0.26 + 0.1 * Math.sin(time * 7) : 0;
    var plumeSway = Math.sin(time * 4.4 - 0.6) * 0.12;
    var blink = isBlinking(time, 2.0);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#10203a';

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(sc, sc);

    // 3段羽弁の蒼白マント翼（銀縁ハイライト付き）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(16, 10);
      ctx.rotate(-0.18 - spread);
      var wg = ctx.createLinearGradient(0, -24, 72, 46);
      wg.addColorStop(0, '#dcf6ff'); wg.addColorStop(0.55, '#6cb0e8'); wg.addColorStop(1, '#265896');
      ctx.fillStyle = wg; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(70, -26); ctx.lineTo(58, -4); ctx.lineTo(66, 12); ctx.lineTo(48, 24); ctx.lineTo(54, 38); ctx.lineTo(24, 46); ctx.lineTo(0, 32);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(12, -4); ctx.lineTo(56, -16); ctx.moveTo(12, 10); ctx.lineTo(52, 8); ctx.stroke();
      ctx.restore();
    }

    // 胴体＋襟付きネイビーベスト＋三日月ブローチ
    ctx.fillStyle = '#eef9ff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(0, 32, 28, 42, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var vg = ctx.createLinearGradient(0, 4, 0, 62);
    vg.addColorStop(0, '#2a5a96'); vg.addColorStop(1, '#142d52');
    ctx.fillStyle = vg;
    ctx.beginPath(); ctx.moveTo(-27, 6); ctx.lineTo(0, 28); ctx.lineTo(27, 6); ctx.lineTo(21, 60); ctx.lineTo(-21, 60); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(-26, 8); ctx.lineTo(0, 30); ctx.lineTo(26, 8); ctx.stroke();
    ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 24, 8.8, 0.3, Math.PI * 1.8); ctx.fill(); ctx.stroke();

    // 頭＋独立遅延揺れの飾り羽＋宝石入り三日月冠
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(headTilt);
    for (var fs = -1; fs <= 1; fs += 2) {
      ctx.save();
      ctx.translate(fs * 16, -20);
      ctx.rotate(fs * plumeSway);
      ctx.fillStyle = '#4c8ed0'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(fs * 34, -28); ctx.lineTo(fs * 16, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#f2fbff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(0, 0, 32, 29, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -27, 13.5, 0.25 * Math.PI, 0.75 * Math.PI, true); ctx.quadraticCurveTo(0, -14, 10.5, -18.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#6cf6ff'; ctx.beginPath(); ctx.arc(0, -24, 3.6, 0, Math.PI * 2); ctx.fill();

    // 鋭い黄金のアニメ瞳＋キザな眉
    for (var es = -1; es <= 1; es += 2) {
      drawAnimeEye(ctx, es * 13, -2, 6.8, 5.6, '#d48210', '#fff078', INK, blink, mood === 'happy', -0.6);
      ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(es * 21, -10); ctx.lineTo(es * 6, -7); ctx.stroke();
    }
    ctx.fillStyle = '#f5b836'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-7, 6); ctx.lineTo(7, 6); ctx.lineTo(0, 16.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (mouth > 0.2) {
      ctx.fillStyle = '#c84256';
      ctx.beginPath(); ctx.ellipse(0, 14.5, 4.5, 2 + mouth * 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  // 4) トバリ（Lv.2：多面体黒曜石アーマー・ファセット浮遊クリスタル・2層マント・リベット付き腕組みガントレット）
  function drawPortraitTobari(ctx, x, y, sc, time, talking) {
    var pulse = 0.65 + 0.35 * Math.sin(time * (talking ? 8 : 3));
    var floatY = Math.sin(time * 2.5) * 4;
    var capeSway = Math.sin(time * 3.2 - 0.5) * 6;
    var INK = '#080a16';

    ctx.save();
    ctx.translate(x, y + floatY);
    ctx.scale(sc, sc);

    // 2層マント揺れ
    ctx.fillStyle = '#141028'; ctx.strokeStyle = '#6a4ca8'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-48, 2); ctx.quadraticCurveTo(-62 + capeSway, 42, -58 + capeSway, 76);
    ctx.lineTo(58 + capeSway, 76); ctx.quadraticCurveTo(62 + capeSway, 42, 48, 2); ctx.closePath(); ctx.fill(); ctx.stroke();

    // ファセット面つき浮遊黒曜クリスタル肩甲
    for (var s = -1; s <= 1; s += 2) {
      var cy = -10 + Math.sin(time * 4 + s) * 6;
      var cg = ctx.createLinearGradient(s * 34, cy - 26, s * 66, cy + 26);
      cg.addColorStop(0, '#4a3672'); cg.addColorStop(1, '#1a1230');
      ctx.fillStyle = cg; ctx.strokeStyle = '#d49eff'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(s * 48, cy - 28); ctx.lineTo(s * 68, cy); ctx.lineTo(s * 48, cy + 28); ctx.lineTo(s * 34, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(s * 48, cy - 26); ctx.lineTo(s * 48, cy + 26); ctx.stroke();
    }

    // 重厚な黒曜アーマー＋腕組みガントレット（リベット付き）
    var ag = ctx.createLinearGradient(0, 0, 0, 72);
    ag.addColorStop(0, '#2a2346'); ag.addColorStop(1, '#141024');
    ctx.fillStyle = ag; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.moveTo(-44, 0); ctx.lineTo(44, 0); ctx.lineTo(52, 72); ctx.lineTo(-52, 72); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#362d58'; ctx.strokeStyle = '#b488f0'; ctx.lineWidth = 2.2;
    roundRect(ctx, -42, 24, 84, 24, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8b4ff';
    for (var ri = -28; ri <= 28; ri += 28) { ctx.beginPath(); ctx.arc(ri, 36, 2.6, 0, Math.PI * 2); ctx.fill(); }

    // 幾何学・古代ルーン仮面（左右ファセット陰影＋シアン双眸）
    ctx.fillStyle = '#241e3c'; ctx.strokeStyle = '#d8a6ff'; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -66); ctx.lineTo(35, -40); ctx.lineTo(28, 6); ctx.lineTo(0, 21); ctx.lineTo(-28, 6); ctx.lineTo(-35, -40);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath(); ctx.moveTo(0, -66); ctx.lineTo(35, -40); ctx.lineTo(28, 6); ctx.lineTo(0, 21); ctx.closePath(); ctx.fill();

    ctx.fillStyle = 'rgba(110, 248, 255, ' + pulse.toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(-12.5, -22, 8.5, 3.8, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12.5, -22, 8.5, 3.8, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(218, 168, 255, ' + pulse.toFixed(2) + ')'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -54); ctx.lineTo(0, -34); ctx.moveTo(-11, -4); ctx.lineTo(0, 7); ctx.lineTo(11, -4); ctx.stroke();
    ctx.restore();
  }

  // 5) コマリ（Lv.2：3房独立揺れの銀青ロングヘア＋天使の輪・氷レースケープ・多層アニメ瞳・多面体氷晶オーブ）
  function drawPortraitKomari(ctx, x, y, sc, time, talking, typing) {
    var hover = Math.sin(time * 3.6) * 7;
    var swL = Math.sin(time * 4.2 - 0.3) * 7, swC = Math.sin(time * 4.2 - 0.8) * 5, swR = Math.sin(time * 4.2 - 1.3) * 7;
    var blink = isBlinking(time, 0.8);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#142c48';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 3房に分かれて独立してなびく銀青ロングヘア！
    var hg = ctx.createLinearGradient(0, -48, 0, 68);
    hg.addColorStop(0, '#b4f0ff'); hg.addColorStop(0.55, '#68c4f0'); hg.addColorStop(1, '#3074b4');
    ctx.fillStyle = hg; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-26, -24); ctx.quadraticCurveTo(-54 + swL, 18, -44 + swL, 66); ctx.lineTo(-14 + swC, 62); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(26, -24); ctx.quadraticCurveTo(54 + swR, 18, 44 + swR, 66); ctx.lineTo(14 + swC, 62); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-22, -20); ctx.lineTo(22, -20); ctx.lineTo(28 + swC, 64); ctx.lineTo(-28 + swC, 64); ctx.closePath(); ctx.fill(); ctx.stroke();

    // 結晶レース付きオーガンジー氷ケープ
    var kg = ctx.createLinearGradient(0, 4, 0, 64);
    kg.addColorStop(0, 'rgba(210, 250, 255, 0.90)'); kg.addColorStop(1, 'rgba(110, 215, 255, 0.68)');
    ctx.fillStyle = kg; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-22, 6); ctx.lineTo(22, 6); ctx.lineTo(44, 62); ctx.lineTo(-44, 62); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-36, 54); ctx.quadraticCurveTo(0, 62, 36, 54); ctx.stroke();

    // 顔＆前髪＋天使の輪ハイライト＋雪結晶ティアラ
    ctx.fillStyle = '#f8fcff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, -18, 27, 29, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8be4ff';
    ctx.beginPath(); ctx.arc(0, -26, 29, Math.PI * 1.04, Math.PI * 1.96); ctx.lineTo(15, -20); ctx.lineTo(0, -30); ctx.lineTo(-15, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, -28, 22, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
    for (var k = 0; k < 3; k++) {
      var ka = k * Math.PI / 3 + time * 0.7;
      ctx.beginPath(); ctx.moveTo(22 - Math.cos(ka) * 11, -44 - Math.sin(ka) * 11); ctx.lineTo(22 + Math.cos(ka) * 11, -44 + Math.sin(ka) * 11); ctx.stroke();
    }

    // 艶やかな青い多層アニメ瞳＋口元クスクス手振り
    for (var ps = -1; ps <= 1; ps += 2) {
      drawAnimeEye(ctx, ps * 10.5, -16, 5.6, 6.8, '#1a4c92', '#82f0ff', INK, blink, talking, 0);
      ctx.fillStyle = 'rgba(255, 160, 185, 0.42)';
      ctx.beginPath(); ctx.ellipse(ps * 16, -8, 4.8, 2.6, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#e06e88';
    ctx.beginPath(); ctx.ellipse(0, -4, 4.2, 1.5 + mouth * 4.0, 0, 0, Math.PI * 2); ctx.fill();

    // 口元の可愛い手＋公転する多面体クリスタルオーブ
    ctx.fillStyle = '#f8fcff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(10, 4 + Math.sin(time * 8) * (talking ? 3 : 0), 8.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var ox = Math.cos(time * 2.6) * 54, oy = Math.sin(time * 2.6) * 18;
    ctx.fillStyle = '#ccf8ff'; ctx.strokeStyle = '#5ac8f0'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(ox, oy - 10); ctx.lineTo(ox + 8, oy); ctx.lineTo(ox, oy + 10); ctx.lineTo(ox - 8, oy); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 6) ヤクモ（Lv.2：二重日食コロナ・星空紋様マント・3分割立体黄金冠＋真紅ダイヤ核・渦巻く暗黒月光オーブ）
  function drawPortraitYakumo(ctx, x, y, sc, time, talking, mood) {
    var hover = Math.sin(time * 2.4) * 5;
    var calm = mood === 'calm';
    var split = calm ? 4 : (10 + Math.sin(time * 4.5) * 6);
    var mw = Math.sin(time * 3.8 - 0.4) * 9;
    var INK = '#12050a';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 二重に回転する日食コロナリング
    var cg = ctx.createRadialGradient(0, -24, 18, 0, -24, 84);
    cg.addColorStop(0, calm ? 'rgba(255, 236, 150, 0.88)' : 'rgba(255, 96, 68, 0.86)');
    cg.addColorStop(0.55, calm ? 'rgba(255, 196, 72, 0.28)' : 'rgba(180, 24, 62, 0.30)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -24, 84, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = calm ? 'rgba(255,232,140,0.65)' : 'rgba(255,140,92,0.65)'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(0, -24, 58, time * 1.4, time * 1.4 + Math.PI * 1.3); ctx.stroke();

    // 暗黒星雲マント（内側に金糸紋様＆星空）
    var mg = ctx.createLinearGradient(0, -8, 0, 76);
    mg.addColorStop(0, '#320f26'); mg.addColorStop(1, '#120610');
    ctx.fillStyle = mg; ctx.strokeStyle = calm ? '#ffe27a' : '#ff6b58'; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-38, -6); ctx.quadraticCurveTo(-68 - mw, 32, -58, 76);
    ctx.lineTo(58, 76); ctx.quadraticCurveTo(68 + mw, 32, 38, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 214, 102, 0.52)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-26, 12); ctx.lineTo(0, 42); ctx.lineTo(26, 12); ctx.stroke();

    // 3つに割れて浮遊する立体黄金の日食冠＋中央の真紅ダイヤ核！
    var crG = ctx.createLinearGradient(0, -90, 0, -44);
    crG.addColorStop(0, '#fff2a8'); crG.addColorStop(1, '#d89220');
    ctx.fillStyle = crG; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-14 - split, -54); ctx.lineTo(-36 - split, -80); ctx.lineTo(-26 - split, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14 + split, -54); ctx.lineTo(36 + split, -80); ctx.lineTo(26 + split, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-11, -58 - split * 0.5); ctx.lineTo(0, -90 - split * 0.5); ctx.lineTo(11, -58 - split * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = calm ? '#7ef8ff' : '#ff3b58';
    ctx.beginPath(); ctx.moveTo(0, -76 - split * 0.5); ctx.lineTo(5.5, -67 - split * 0.5); ctx.lineTo(0, -58 - split * 0.5); ctx.lineTo(-5.5, -67 - split * 0.5); ctx.closePath(); ctx.fill();

    // 古代月王の仮面＆鎧襟
    ctx.fillStyle = '#180814'; ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, -22, 30, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = calm ? '#ffe27a' : '#ff4d5a';
    for (var es = -1; es <= 1; es += 2) {
      ctx.beginPath(); ctx.moveTo(es * 6, -24); ctx.lineTo(es * 21, -29); ctx.lineTo(es * 17, -18); ctx.closePath(); ctx.fill();
    }

    // 天に掲げる手＆渦巻く暗黒月光オーブ
    if (!calm && talking) {
      var hy = -4 + Math.sin(time * 6) * 6;
      ctx.fillStyle = '#2c0f22'; ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-46, hy, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-46, hy - 16, 11 + Math.sin(time * 10) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 100, 80, 0.72)';
      ctx.beginPath(); ctx.arc(-46, hy - 16, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawPortrait(ctx, who, x, y, sc, time, talking, typing, mood, gesture) {
    if (who === 'koro') drawPortraitKoro(ctx, x, y, sc, time, talking, typing, mood, gesture);
    else if (who === 'pin') drawPortraitPin(ctx, x, y, sc, time, talking, typing);
    else if (who === 'luno') drawPortraitLuno(ctx, x, y, sc, time, talking, typing, mood);
    else if (who === 'tobari') drawPortraitTobari(ctx, x, y, sc, time, talking);
    else if (who === 'komari') drawPortraitKomari(ctx, x, y, sc, time, talking, typing);
    else if (who === 'yakumo') drawPortraitYakumo(ctx, x, y, sc, time, talking, mood);
  }

  // ===== 100%不透明・専用月夜シアター背景＋左右キャラ立ち絵＋会話ウィンドウ =====
  function renderCutscene(ctx, w, h, cs, _RabbitMod, time, saveData) {
    if (!ctx || !cs || !cs.beat) return;
    var beat = cs.beat;
    var sp = SPEAKERS[beat.speaker] || SPEAKERS.koro;
    var isEnd = cs.key === 'ending';
    var leftTalk = beat.side === 'left' || beat.side === 'both';
    var rightTalk = beat.side === 'right' || beat.side === 'both';
    var fullLine = beat.line || '';
    var chars = Math.min(fullLine.length, Math.max(1, Math.floor((cs.t || 0) * 26) + 2));
    var typing = chars < fullLine.length;

    var shakeAmt = (beat.emote === '!' && (cs.t || 0) < 0.28) ? (1 - (cs.t || 0) / 0.28) * 6 : 0;
    ctx.save();
    if (shakeAmt > 0.2) ctx.translate(Math.sin(time * 95) * shakeAmt, Math.cos(time * 82) * shakeAmt * 0.7);
    // 1) ピンボールが一切透けない 100%不透明の専用・月夜シアター背景！
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, isEnd ? '#0a1638' : '#050b20');
    sky.addColorStop(0.58, isEnd ? '#162858' : '#0b183a');
    sky.addColorStop(1, '#040918');
    ctx.fillStyle = sky;
    ctx.fillRect(-10, -10, w + 20, h + 20);

    // 2) 瞬く星空（24個の月星）
    for (var si = 0; si < 24; si++) {
      var sx = ((si * 137.5) % 100) / 100 * w;
      var sy = ((si * 73.1) % 62) / 100 * h;
      var sa = 0.25 + 0.65 * Math.abs(Math.sin(time * (1.2 + (si % 5) * 0.4) + si));
      ctx.fillStyle = si % 4 === 0 ? 'rgba(255, 232, 140, ' + sa.toFixed(2) + ')' : 'rgba(185, 238, 255, ' + sa.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, (si % 3 === 0) ? 2.1 : 1.3, 0, Math.PI * 2); ctx.fill();
    }

    // 2.5) キャラ連動の環境パーティクル（ルノ=白い羽根／コマリ=雪結晶／ヤクモ=紅い火の粉／ピン=黄金ホタル）
    var pKind = beat.castRight || beat.speaker;
    for (var pi = 0; pi < 12; pi++) {
      var px = (((pi * 89 + time * (pKind === 'komari' ? 22 : 16) * (pi % 2 ? 1 : -0.6)) % w) + w) % w;
      var py = pKind === 'yakumo'
        ? (((h - (pi * 53 + time * 48) % h) + h) % h)
        : (((pi * 61 + time * (pKind === 'komari' ? 36 : 20)) % (h * 0.72) + h * 0.72) % (h * 0.72));
      ctx.save();
      ctx.translate(px, py);
      if (pKind === 'luno') {
        ctx.rotate(Math.sin(time * 2 + pi) * 0.8);
        ctx.fillStyle = 'rgba(215, 245, 255, 0.55)';
        ctx.beginPath(); ctx.ellipse(0, 0, 7, 2.4, 0, 0, Math.PI * 2); ctx.fill();
      } else if (pKind === 'komari') {
        ctx.strokeStyle = 'rgba(185, 244, 255, 0.62)'; ctx.lineWidth = 1.4;
        for (var sk = 0; sk < 3; sk++) {
          var a = sk * Math.PI / 3 + time * 0.8 + pi;
          ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 5, -Math.sin(a) * 5); ctx.lineTo(Math.cos(a) * 5, Math.sin(a) * 5); ctx.stroke();
        }
      } else if (pKind === 'yakumo') {
        ctx.fillStyle = isEnd ? 'rgba(255, 232, 130, 0.65)' : 'rgba(255, 108, 78, 0.68)';
        ctx.beginPath(); ctx.arc(0, 0, 2.5 + (pi % 3), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 234, 130, ' + (0.3 + 0.5 * Math.abs(Math.sin(time * 3 + pi))).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 3) 大きな満月＆流れる夜雲＆月光テラス（水面反射）
    var mx = w * 0.5, my = h * 0.27;
    var moonR = Math.min(w, h) * (isEnd ? 0.22 : 0.14);
    var halo = ctx.createRadialGradient(mx, my, moonR * 0.4, mx, my, moonR * 2.2);
    halo.addColorStop(0, isEnd ? 'rgba(255, 238, 158, 0.52)' : 'rgba(138, 224, 255, 0.32)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, moonR * 2.2, 0, Math.PI * 2); ctx.fill();

    var moonGrad = ctx.createRadialGradient(mx - moonR * 0.25, my - moonR * 0.25, moonR * 0.1, mx, my, moonR);
    moonGrad.addColorStop(0, '#fffdf0'); moonGrad.addColorStop(0.75, '#ffe89a'); moonGrad.addColorStop(1, '#e8b954');
    ctx.fillStyle = moonGrad; ctx.beginPath(); ctx.arc(mx, my, moonR, 0, Math.PI * 2); ctx.fill();

    // 流れる薄い月雲
    ctx.fillStyle = 'rgba(140, 195, 255, 0.08)';
    for (var ci = 0; ci < 3; ci++) {
      var cx = ((time * (12 + ci * 6) + ci * 210) % (w + 260)) - 130;
      var cy = h * (0.20 + ci * 0.09);
      ctx.beginPath(); ctx.ellipse(cx, cy, 110 + ci * 20, 18 + ci * 4, 0, 0, Math.PI * 2); ctx.fill();
    }

    // キャラクターが立つ月光の鏡面ステージ床
    var stageFloorY = h * 0.62;
    var fl = ctx.createRadialGradient(w * 0.5, stageFloorY, 12, w * 0.5, stageFloorY, Math.min(w * 0.52, 260));
    fl.addColorStop(0, sp.col + '30'); fl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fl; ctx.beginPath(); ctx.ellipse(w * 0.5, stageFloorY, Math.min(w * 0.52, 260), 28, 0, 0, Math.PI * 2); ctx.fill();

    // 4) 左右に専用・高精細立ち絵キャラを大きく描画！
    var sc = Math.max(0.72, Math.min(1.25, Math.min(w, h) / 420));
    var charY = h * 0.49;
    var leftX = w * (w < 460 ? 0.27 : 0.31);
    var rightX = w * (w < 460 ? 0.73 : 0.69);

    ctx.save();
    ctx.globalAlpha = leftTalk ? 1.0 : 0.48;
    drawPortrait(ctx, 'koro', leftX, charY, sc * (leftTalk ? 1.08 : 0.92), time, leftTalk, typing, beat.mood, beat.gesture);
    ctx.restore();

    var rKey = beat.castRight || 'pin';
    ctx.save();
    ctx.globalAlpha = rightTalk ? 1.0 : 0.48;
    if (rKey === 'ensemble') {
      drawPortrait(ctx, 'pin', w * 0.50, charY - 26 * sc, sc * 0.76, time, true, typing, 'happy', 'wave');
      drawPortrait(ctx, 'luno', rightX - 18 * sc, charY + 4, sc * 0.92, time, true, typing, 'happy', 'spread');
      drawPortrait(ctx, 'komari', Math.min(w - 46, rightX + 46 * sc), charY + 12, sc * 0.80, time, true, typing, 'happy', 'giggle');
    } else {
      drawPortrait(ctx, rKey, rightX, charY, sc * (rightTalk ? 1.08 : 0.92), time, rightTalk, typing, beat.mood, beat.gesture);
    }
    ctx.restore();

    if (beat.emote) {
      var emX = beat.side === 'left' ? leftX : (beat.side === 'right' ? rightX : w * 0.5);
      var emY = charY - 94 * sc - Math.abs(Math.sin(time * 6.5)) * 10;
      ctx.fillStyle = sp.col;
      ctx.font = '900 ' + Math.round(24 * sc) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(beat.emote, emX, emY);
    }

    // 5) 上部チャプター見出し＆進行ドット
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 226, 122, 0.95)';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.fillText(beat.title || '', w * 0.5, Math.max(36, h * 0.08));
    for (var di = 0; di < cs.total; di++) {
      ctx.fillStyle = di === cs.idx ? '#ffe27a' : 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(w * 0.5 + (di - (cs.total - 1) * 0.5) * 14, Math.max(52, h * 0.115), di === cs.idx ? 4.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6) 下部ガラス会話ウィンドウ＋話者名プレート＋タイプライター
    var boxW = Math.min(w - 28, 480);
    var boxH = beat.showStats ? 158 : 134;
    var boxX = (w - boxW) * 0.5;
    var boxY = h - boxH - Math.max(22, h * 0.045);

    roundRect(ctx, boxX, boxY, boxW, boxH, 18);
    ctx.fillStyle = 'rgba(8, 16, 40, 0.94)';
    ctx.fill();
    ctx.strokeStyle = sp.col;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    var plateW = 164, plateH = 28;
    var plateX = beat.side === 'right' ? (boxX + boxW - plateW - 14) : (boxX + 14);
    roundRect(ctx, plateX, boxY - 15, plateW, plateH, 14);
    ctx.fillStyle = 'rgba(12, 26, 58, 0.98)';
    ctx.fill();
    ctx.strokeStyle = sp.col;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = sp.col;
    ctx.font = '900 13px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(sp.name + ' · ' + sp.badge, plateX + plateW * 0.5, boxY + 4);

    var visible = fullLine.slice(0, chars);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f5fbff';
    ctx.font = '700 15px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    var lines = wrapLines(ctx, visible, boxW - 36);
    for (var li = 0; li < lines.length; li++) {
      ctx.fillText(lines[li], boxX + 18, boxY + 44 + li * 24);
    }

    if (beat.showStats && saveData) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe27a';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillText('BEST ' + (saveData.highScore || 0).toLocaleString() + '  ·  VS ' + (saveData.vsWins || 0) + '勝  ·  TRIAL ' + (saveData.trialBest || 0).toLocaleString(), w * 0.5, boxY + boxH - 32);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(typing ? 'TAP 全文' : 'TAP ▸', boxX + boxW - 16, boxY + boxH - 12);
    ctx.restore();
  }

  // ===== 月図鑑（6キャラ鑑賞＋タップで喋る＋実績バッジ） =====
  var ZUKAN_CAST = [
    { id: 'koro',   desc: '銀玉を抱えて夜空を滑空する整備士モモンガ。月見団子で3種のアビリティが覚醒！', quotes: ['よーし、銀玉と翼でどこまでも飛ぶよ！', 'フリッパー先端のジャスト返し、気持ちいいよね！'] },
    { id: 'pin',    desc: 'ランタンを揺らして狙い目を照らす灯火ホタル。困ったときの頼れる案内役。', quotes: ['光るラインを狙うと大チャンスだよ！', 'ランタンの光についてきてねコロ！'] },
    { id: 'luno',   desc: '三日月冠を戴く誇り高き月鳥ライバル。リングを通過させると高得点ブースト！', quotes: ['ふふん、俺の三日月リングをくぐってみろ！', '次は絶対にお前よりハイスコアを出してやる。'] },
    { id: 'tobari', desc: '月の聖域を守る黒曜石の門番。VSデュエルで堅いパドル守備を見せる。', quotes: ['聖域を抜けたければ、5ゴール決めてみよ。', 'お主の反射神経、なかなか見事だ。'] },
    { id: 'komari', desc: '氷の風と雪結晶を操るいたずらな精霊。風向きを読めば逆に加速の味方に！', quotes: ['ふふっ、私の氷風に乗れるかな？', '雪の結晶みたいにキラキラ弾んでね♪'] },
    { id: 'yakumo', desc: '日食の冠を戴く最上段の月王。3つに割れた冠の奥に光る核が弱点！', quotes: ['日食の闇を貫く光、見せてみよ。', '24の月光が揃うとき、真の満月が現れる。'] }
  ];

  function getBadges(saveData) {
    var d = saveData || defaultSave();
    return [
      { id: 'first',   label: '初クリア',   ok: (d.clearedCount || 0) >= 1 },
      { id: 'vs',      label: 'VS初勝利',   ok: (d.vsWins || 0) >= 1 },
      { id: 'crit',    label: 'ジャスト5回', ok: (d.perfectFlips || 0) >= 5 },
      { id: 'trial',   label: 'TRIAL 5000', ok: (d.trialBest || 0) >= 5000 },
      { id: 'worlds',  label: '12世界踏破', ok: (d.clearedCount || 0) >= 12 },
      { id: 'ending',  label: '満月完全制覇', ok: !!d.endingSeen }
    ];
  }

  function renderZukan(ctx, w, h, zukanState, time, saveData) {
    if (!ctx || !zukanState) return;
    var idx = ((zukanState.idx || 0) % ZUKAN_CAST.length + ZUKAN_CAST.length) % ZUKAN_CAST.length;
    var item = ZUKAN_CAST[idx];
    var sp = SPEAKERS[item.id] || SPEAKERS.koro;
    var talkTimer = zukanState.talkTimer || 0;
    var talking = talkTimer > 0;

    ctx.save();
    // 100%不透明な専用ギャラリー背景
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#050c22'); bg.addColorStop(0.6, '#0d1c44'); bg.addColorStop(1, '#040918');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    // 星空＆中央スポットライト
    for (var si = 0; si < 20; si++) {
      var sx = ((si * 131) % 100) / 100 * w, sy = ((si * 67) % 58) / 100 * h;
      ctx.fillStyle = 'rgba(200, 240, 255, ' + (0.25 + 0.55 * Math.abs(Math.sin(time * 2 + si))).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    var sc = Math.max(0.95, Math.min(1.45, Math.min(w, h) / 360));
    var cy = h * 0.36;
    var spG = ctx.createRadialGradient(w * 0.5, cy, 12, w * 0.5, cy, 150 * sc);
    spG.addColorStop(0, sp.col + '42'); spG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spG; ctx.beginPath(); ctx.arc(w * 0.5, cy, 150 * sc, 0, Math.PI * 2); ctx.fill();

    // キャラを大きく中央描画（タップで喋る！）
    drawPortrait(ctx, item.id, w * 0.5, cy, sc, time, talking, talking, talking ? 'excited' : 'happy', 'cheer');

    // ヘッダー
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe27a';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillText('月図鑑  ' + (idx + 1) + ' / ' + ZUKAN_CAST.length + '   ·   タップで喋る！', w * 0.5, Math.max(36, h * 0.08));

    // プロフィール＆セリフカード
    var boxW = Math.min(w - 28, 460), boxH = 176;
    var boxX = (w - boxW) * 0.5, boxY = h - boxH - Math.max(82, h * 0.13);
    roundRect(ctx, boxX, boxY, boxW, boxH, 18);
    ctx.fillStyle = 'rgba(8, 16, 40, 0.94)'; ctx.fill();
    ctx.strokeStyle = sp.col; ctx.lineWidth = 1.6; ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = sp.col;
    ctx.font = '900 17px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(sp.name + '  —  ' + sp.badge, w * 0.5, boxY + 28);

    var textShow = talking ? ('「' + item.quotes[(zukanState.quoteIdx || 0) % item.quotes.length] + '」') : item.desc;
    ctx.fillStyle = talking ? '#ffe999' : '#e6f6ff';
    ctx.font = '700 13px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    var lines = wrapLines(ctx, textShow, boxW - 32);
    for (var li = 0; li < lines.length; li++) ctx.fillText(lines[li], w * 0.5, boxY + 54 + li * 20);

    // 実績バッジ6種
    var badges = getBadges(saveData);
    var bw = (boxW - 36) / 3;
    for (var bi = 0; bi < badges.length; bi++) {
      var bx = boxX + 12 + (bi % 3) * (bw + 6);
      var by = boxY + 106 + Math.floor(bi / 3) * 30;
      roundRect(ctx, bx, by, bw, 24, 8);
      ctx.fillStyle = badges[bi].ok ? 'rgba(255, 224, 110, 0.22)' : 'rgba(255, 255, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = badges[bi].ok ? '#ffe27a' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.0; ctx.stroke();
      ctx.fillStyle = badges[bi].ok ? '#ffe896' : 'rgba(255,255,255,0.38)';
      ctx.font = '800 10px -apple-system, "Hiragino Sans", system-ui, sans-serif';
      ctx.fillText((badges[bi].ok ? '★ ' : '· ') + badges[bi].label, bx + bw * 0.5, by + 15);
    }
    ctx.restore();
  }

  return {
    SAVE_KEY: SAVE_KEY,
    SPEAKERS: SPEAKERS,
    SCENES: SCENES,
    ZUKAN_CAST: ZUKAN_CAST,
    getBadges: getBadges,
    getSceneForStage: getSceneForStage,
    createSaveStore: createSaveStore,
    createCutscenePlayer: createCutscenePlayer,
    renderCutscene: renderCutscene,
    renderZukan: renderZukan
  };
}));
