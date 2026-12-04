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

  // ===== 専用・高精細アニメ立ち絵ポートレート（まばたき・口パク・耳/翼/マント揺れ・固有しぐさ！） =====
  function isBlinking(time, offset) {
    var cyc = (time + offset) % 3.6;
    return cyc > 3.44 && cyc < 3.56;
  }

  function mouthOpenAmt(talking, typing, time) {
    if (!talking) return 0;
    if (!typing) return 0.12 + 0.08 * Math.sin(time * 4.0);
    return 0.3 + 0.7 * Math.abs(Math.sin(time * 17.0));
  }

  // 1) 主役・コロ（整備士ゴーグル＋モモンガ耳＋赤スカーフ＋フリッパー飛膜＋三日月尻尾＋銀玉＋ガッツポーズ）
  function drawPortraitKoro(ctx, x, y, sc, time, talking, typing, mood, gesture) {
    var breathe = Math.sin(time * 3.4) * 3.5;
    var hop = talking ? Math.abs(Math.sin(time * 7.5)) * 12 : 0;
    var tailAng = Math.sin(time * 3.8) * 0.16 + (talking ? 0.12 : 0);
    var wingFlap = Math.sin(time * (talking ? 9.5 : 3.2)) * (talking ? 0.18 : 0.06);
    var earTwitch = Math.sin(time * 5.2) * 0.08;
    var blink = isBlinking(time, 0.3);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#16203c';

    ctx.save();
    ctx.translate(x, y + breathe - hop);
    ctx.scale(sc, sc);

    // 大きな三日月尻尾（後ろでフワフワ揺れる）
    ctx.save();
    ctx.translate(-34, 34);
    ctx.rotate(-0.35 + tailAng);
    var tg = ctx.createLinearGradient(-30, -60, 20, 20);
    tg.addColorStop(0, '#ffe680'); tg.addColorStop(1, '#e8a224');
    ctx.fillStyle = tg; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-55, -20, -62, -92, -6, -108);
    ctx.bezierCurveTo(-28, -76, -18, -32, 16, -12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // 左右フリッパー飛膜翼（喋るとパタッと広がる！）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(22, 14);
      ctx.rotate(wingFlap * 0.9 - (gesture === 'cheer' && s === 1 ? 0.45 : 0));
      ctx.fillStyle = '#185c6b'; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.bezierCurveTo(42, -26, 68, 4, 52, 42);
      ctx.bezierCurveTo(32, 46, 12, 34, 0, 26);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#7ef8ff'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(10, 4); ctx.quadraticCurveTo(34, 2, 44, 22); ctx.stroke();
      ctx.restore();
    }

    // 胴体＆クリーム色のお腹
    ctx.fillStyle = '#2d4160'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, 32, 34, 42, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f8ecd6';
    ctx.beginPath(); ctx.ellipse(0, 36, 22, 30, 0, 0, Math.PI * 2); ctx.fill();

    // 赤スカーフ（風になびく！）
    var sw = Math.sin(time * 7.5) * 8;
    ctx.fillStyle = '#e8422a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-26, 4); ctx.quadraticCurveTo(0, 18, 26, 4);
    ctx.lineTo(22, 18); ctx.quadraticCurveTo(0, 28, -22, 18); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-18, 14); ctx.quadraticCurveTo(-44, 22 + sw * 0.5, -54, 44 + sw);
    ctx.lineTo(-34, 48 + sw * 0.7); ctx.quadraticCurveTo(-24, 30, -8, 18); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 頭＆ピクピク動く大きな丸耳
    for (var es = -1; es <= 1; es += 2) {
      ctx.save();
      ctx.translate(es * 28, -36);
      ctx.rotate(es * (0.35 + earTwitch));
      ctx.fillStyle = '#2d4160'; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.ellipse(0, -14, 15, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f5c7b8';
      ctx.beginPath(); ctx.ellipse(0, -13, 8, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#2d4160'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, -24, 38, 33, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f8ecd6';
    ctx.beginPath(); ctx.ellipse(0, -16, 30, 24, 0, 0, Math.PI * 2); ctx.fill();

    // 整備士ゴーグル（額＋斜め光沢）
    ctx.fillStyle = '#8e5128'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, -45, 36, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    for (var gs = -1; gs <= 1; gs += 2) {
      ctx.fillStyle = '#f5be36'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(gs * 14, -46, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#74f0ff';
      ctx.beginPath(); ctx.arc(gs * 14, -46, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(gs * 14 - 2.5, -48.5, 3.2, 1.8, -0.5, 0, Math.PI * 2); ctx.fill();
    }

    // 瞳（まばたき＆表情変化）
    for (var ps = -1; ps <= 1; ps += 2) {
      var ex = ps * 14, ey = -20;
      if (blink || mood === 'happy') {
        ctx.strokeStyle = INK; ctx.lineWidth = 3.0; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(ex, ey + 2, 6.5, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      } else {
        ctx.fillStyle = '#141e38';
        ctx.beginPath(); ctx.ellipse(ex, ey, 6.2, 7.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6cf6ff';
        ctx.beginPath(); ctx.arc(ex, ey + 2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex - 2.2, ey - 2.8, 2.5, 0, Math.PI * 2); ctx.fill();
        if (mood === 'determined') {
          ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.moveTo(ex - ps * 8, ey - 10); ctx.lineTo(ex + ps * 7, ey - 7); ctx.stroke();
        }
      }
      // ぷっくり頬
      ctx.fillStyle = 'rgba(255, 130, 140, 0.45)';
      ctx.beginPath(); ctx.ellipse(ex + ps * 8, ey + 8, 5.5, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 鼻＆口パク！
    ctx.fillStyle = '#e86878';
    ctx.beginPath(); ctx.ellipse(0, -13, 3.2, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    if (mouth > 0.15) {
      ctx.fillStyle = '#d94c62'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(0, -5, 6.5, 2.5 + mouth * 6.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-6, -7); ctx.quadraticCurveTo(0, -3, 6, -7); ctx.stroke();
    }

    // 手＆銀玉（ガッツポーズで片手上げ！）
    var raiseY = (gesture === 'cheer' && talking) ? (-18 - Math.abs(Math.sin(time * 9)) * 10) : 14;
    ctx.fillStyle = '#2d4160'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(-22, 28, 10, 12, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(26, raiseY, 10, 13, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 輝く銀のピンボール玉を抱える！
    var bg = ctx.createRadialGradient(22, raiseY - 12, 2, 26, raiseY - 8, 14);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.55, '#b8e8ff'); bg.addColorStop(1, '#5882a8');
    ctx.fillStyle = bg; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(26, raiseY - 8, 12.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 2) ピン（透き通る4枚羽の妖精ホタル＋揺れる黄金ランタン＋慌てジャンプ）
  function drawPortraitPin(ctx, x, y, sc, time, talking, typing) {
    var hover = Math.sin(time * 5.2) * 8 - (talking ? Math.abs(Math.sin(time * 9.5)) * 10 : 0);
    var wingAng = Math.sin(time * 26) * 0.42;
    var blink = isBlinking(time, 1.1);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#261e0c';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 透き通る4枚の妖精羽（高速羽ばたき！）
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(10, -8);
      ctx.rotate(-0.2 + wingAng);
      ctx.fillStyle = 'rgba(180, 248, 255, 0.58)'; ctx.strokeStyle = '#a8f6ff'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.ellipse(28, -14, 30, 13, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(22, 8, 22, 10, 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 光るしっぽランプ
    var glow = ctx.createRadialGradient(0, 34, 4, 0, 34, 48);
    glow.addColorStop(0, 'rgba(255, 236, 120, 0.85)'); glow.addColorStop(1, 'rgba(255, 200, 50, 0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 34, 48, 0, Math.PI * 2); ctx.fill();

    // 体＆ケープ
    ctx.fillStyle = '#fff0b2'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.ellipse(0, 22, 22, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#36588c';
    ctx.beginPath(); ctx.moveTo(-24, 4); ctx.quadraticCurveTo(0, 18, 24, 4); ctx.lineTo(28, 30); ctx.quadraticCurveTo(0, 38, -28, 30); ctx.closePath(); ctx.fill(); ctx.stroke();

    // 触角＆頭
    for (var as = -1; as <= 1; as += 2) {
      var aw = Math.sin(time * 7 + as) * 5;
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(as * 10, -40); ctx.quadraticCurveTo(as * 24, -62 + aw, as * 30, -56 + aw); ctx.stroke();
      ctx.fillStyle = '#fff5b8'; ctx.beginPath(); ctx.arc(as * 30, -56 + aw, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff4d8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.arc(0, -18, 29, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 大きな瞳＆口パク
    for (var ps = -1; ps <= 1; ps += 2) {
      var ex = ps * 11, ey = -18;
      if (blink) {
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(ex - 5, ey); ctx.lineTo(ex + 5, ey); ctx.stroke();
      } else {
        ctx.fillStyle = '#1c2440'; ctx.beginPath(); ctx.arc(ex, ey, 6.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(ex, ey + 1.5, 2.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - 2, ey - 2.5, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#e05a68';
    ctx.beginPath(); ctx.ellipse(0, -6, 4.5, 1.8 + mouth * 5.2, 0, 0, Math.PI * 2); ctx.fill();

    // 手で揺らす黄金ランタン！
    var lx = -32, ly = 14 + Math.sin(time * 9) * (talking ? 9 : 3);
    ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-18, 12); ctx.lineTo(lx, ly - 10); ctx.stroke();
    ctx.fillStyle = '#ffe985'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    roundRect(ctx, lx - 10, ly - 10, 20, 24, 6); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 3) ルノ（三日月冠の蒼白のライバル月鳥・翼広げ＆首傾げしぐさ）
  function drawPortraitLuno(ctx, x, y, sc, time, talking, typing, mood) {
    var bob = Math.sin(time * 3.0) * 4 - (talking ? Math.abs(Math.sin(time * 6.5)) * 7 : 0);
    var headTilt = Math.sin(time * 2.4) * 0.06 + (talking ? -0.07 : 0);
    var spread = talking ? 0.25 + 0.1 * Math.sin(time * 7) : 0;
    var blink = isBlinking(time, 2.0);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#12223d';

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(sc, sc);

    // 大きく広がる蒼白のマント翼
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.scale(s, 1);
      ctx.translate(16, 12);
      ctx.rotate(-0.18 - spread);
      var wg = ctx.createLinearGradient(0, -20, 68, 40);
      wg.addColorStop(0, '#c8f0ff'); wg.addColorStop(1, '#3d7bb8');
      ctx.fillStyle = wg; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(66, -24); ctx.lineTo(54, 6); ctx.lineTo(62, 24); ctx.lineTo(26, 42); ctx.lineTo(0, 30);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // スタイリッシュな胴体＋胸の三日月ブローチ
    ctx.fillStyle = '#e6f7ff'; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.ellipse(0, 30, 28, 42, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#204a7d';
    ctx.beginPath(); ctx.moveTo(-26, 6); ctx.lineTo(0, 26); ctx.lineTo(26, 6); ctx.lineTo(20, 58); ctx.lineTo(-20, 58); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath(); ctx.arc(0, 22, 8.5, 0.3, Math.PI * 1.8); ctx.fill();

    // 頭＋鋭い飾り羽＋三日月冠
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(headTilt);
    for (var fs = -1; fs <= 1; fs += 2) {
      ctx.fillStyle = '#4c8ed0'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(fs * 14, -22); ctx.lineTo(fs * 46, -46); ctx.lineTo(fs * 28, -10); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#eefaff'; ctx.strokeStyle = INK; ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.ellipse(0, 0, 32, 29, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 黄金の三日月クレスト
    ctx.fillStyle = '#ffe27a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, -26, 13, 0.25 * Math.PI, 0.75 * Math.PI, true); ctx.quadraticCurveTo(0, -14, 10, -18); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 鋭い黄金の瞳
    for (var es = -1; es <= 1; es += 2) {
      var ex = es * 13, ey = -2;
      if (blink) {
        ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(ex - 7, ey); ctx.lineTo(ex + 7, ey); ctx.stroke();
      } else {
        ctx.fillStyle = '#ffe052'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(ex - es * 9, ey - 4); ctx.lineTo(ex + es * 9, ey - 7); ctx.lineTo(ex + es * 7, ey + 5); ctx.lineTo(ex - es * 6, ey + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#141c32'; ctx.beginPath(); ctx.arc(ex, ey, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    // クチバシ（喋ると開閉！）
    ctx.fillStyle = '#f5b836'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-7, 6); ctx.lineTo(7, 6); ctx.lineTo(0, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (mouth > 0.2) {
      ctx.fillStyle = '#c84256';
      ctx.beginPath(); ctx.ellipse(0, 14, 4.5, 2 + mouth * 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  }

  // 4) トバリ（黒曜石の守護騎士・ルーン仮面＋浮遊クリスタル＋腕組み）
  function drawPortraitTobari(ctx, x, y, sc, time, talking) {
    var pulse = 0.65 + 0.35 * Math.sin(time * (talking ? 8 : 3));
    var floatY = Math.sin(time * 2.5) * 4;
    var INK = '#0a0c18';

    ctx.save();
    ctx.translate(x, y + floatY);
    ctx.scale(sc, sc);

    // 浮遊する黒曜クリスタル肩甲
    for (var s = -1; s <= 1; s += 2) {
      var cy = -10 + Math.sin(time * 4 + s) * 6;
      ctx.fillStyle = '#2c2246'; ctx.strokeStyle = '#c48eff'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(s * 48, cy - 26); ctx.lineTo(s * 66, cy); ctx.lineTo(s * 48, cy + 26); ctx.lineTo(s * 34, cy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // 重厚な鎧＆マント
    ctx.fillStyle = '#1c1830'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(-44, 0); ctx.lineTo(44, 0); ctx.lineTo(54, 72); ctx.lineTo(-54, 72); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 腕組みパーツ
    ctx.fillStyle = '#2e2748'; ctx.strokeStyle = '#9a74d8'; ctx.lineWidth = 2.2;
    roundRect(ctx, -40, 26, 80, 22, 10); ctx.fill(); ctx.stroke();

    // 黒曜仮面
    ctx.fillStyle = '#241e3a'; ctx.strokeStyle = '#d49eff'; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -64); ctx.lineTo(34, -40); ctx.lineTo(28, 6); ctx.lineTo(0, 20); ctx.lineTo(-28, 6); ctx.lineTo(-34, -40);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    // 発光するルーン＆双眸
    ctx.fillStyle = 'rgba(110, 245, 255, ' + pulse.toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(-12, -22, 8, 3.6, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -22, 8, 3.6, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(212, 158, 255, ' + pulse.toFixed(2) + ')'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -34); ctx.moveTo(-10, -4); ctx.lineTo(0, 6); ctx.lineTo(10, -4); ctx.stroke();
    ctx.restore();
  }

  // 5) コマリ（氷風の精霊・雪結晶の髪飾り＋口元クスクスしぐさ＋氷晶オーブ）
  function drawPortraitKomari(ctx, x, y, sc, time, talking, typing) {
    var hover = Math.sin(time * 3.6) * 7;
    var sway = Math.sin(time * 4.5) * 6;
    var blink = isBlinking(time, 0.8);
    var mouth = mouthOpenAmt(talking, typing, time);
    var INK = '#15304d';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // なびく銀青のロングヘア＆氷ケープ
    ctx.fillStyle = '#6ec8f0'; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-28, -28); ctx.quadraticCurveTo(-50 + sway, 16, -40 + sway, 62);
    ctx.lineTo(40 + sway, 62); ctx.quadraticCurveTo(50 + sway, 16, 28, -28); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 透き通る氷のケープ
    ctx.fillStyle = 'rgba(160, 238, 255, 0.78)'; ctx.strokeStyle = '#d8f8ff'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-22, 6); ctx.lineTo(22, 6); ctx.lineTo(42, 62); ctx.lineTo(-42, 62); ctx.closePath(); ctx.fill(); ctx.stroke();

    // 顔＆雪の結晶ティアラ
    ctx.fillStyle = '#f6fbff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, -18, 27, 29, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8be4ff';
    ctx.beginPath(); ctx.arc(0, -28, 29, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(14, -22); ctx.lineTo(0, -30); ctx.lineTo(-14, -22); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 雪結晶オーナメント
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
    for (var k = 0; k < 3; k++) {
      var ka = k * Math.PI / 3 + time * 0.6;
      ctx.beginPath(); ctx.moveTo(22 - Math.cos(ka) * 10, -44 - Math.sin(ka) * 10); ctx.lineTo(22 + Math.cos(ka) * 10, -44 + Math.sin(ka) * 10); ctx.stroke();
    }

    // いたずらっぽい瞳＆口元クスクス手振り！
    for (var ps = -1; ps <= 1; ps += 2) {
      var ex = ps * 10, ey = -16;
      if (blink || talking) {
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(ex, ey + 2, 5.5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      } else {
        ctx.fillStyle = '#2466a8'; ctx.beginPath(); ctx.ellipse(ex, ey, 5.2, 6.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex - 1.8, ey - 2, 2.0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#e06e88';
    ctx.beginPath(); ctx.ellipse(0, -4, 4.2, 1.5 + mouth * 4.0, 0, 0, Math.PI * 2); ctx.fill();

    // 口元に添える手＋公転する氷晶オーブ
    ctx.fillStyle = '#f6fbff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(10, 4 + Math.sin(time * 8) * (talking ? 3 : 0), 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var ox = Math.cos(time * 2.6) * 52, oy = Math.sin(time * 2.6) * 18;
    ctx.fillStyle = '#b4f6ff'; ctx.beginPath(); ctx.arc(ox, oy, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 6) ヤクモ（日食の冠・大ボス：燃える日食コロナ＋3つに割れる浮遊冠＋威圧の掲げ手）
  function drawPortraitYakumo(ctx, x, y, sc, time, talking, mood) {
    var hover = Math.sin(time * 2.4) * 5;
    var calm = mood === 'calm';
    var split = calm ? 4 : (10 + Math.sin(time * 4.5) * 6);
    var INK = '#14060c';

    ctx.save();
    ctx.translate(x, y + hover);
    ctx.scale(sc, sc);

    // 背後の日食コロナ
    var cg = ctx.createRadialGradient(0, -24, 20, 0, -24, 78);
    cg.addColorStop(0, calm ? 'rgba(255, 232, 140, 0.85)' : 'rgba(255, 92, 68, 0.82)');
    cg.addColorStop(0.6, calm ? 'rgba(255, 196, 72, 0.25)' : 'rgba(180, 24, 62, 0.26)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, -24, 78, 0, Math.PI * 2); ctx.fill();

    // うねる星雲マント
    var mw = Math.sin(time * 4) * 8;
    ctx.fillStyle = '#240b1c'; ctx.strokeStyle = calm ? '#ffe27a' : '#ff6b58'; ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-36, -6); ctx.quadraticCurveTo(-66 - mw, 32, -56, 76);
    ctx.lineTo(56, 76); ctx.quadraticCurveTo(66 + mw, 32, 36, -6); ctx.closePath();
    ctx.fill(); ctx.stroke();

    // 3つに割れて浮遊する黄金の日食の冠！
    ctx.fillStyle = '#ffd25a'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    // 左冠
    ctx.beginPath(); ctx.moveTo(-14 - split, -54); ctx.lineTo(-34 - split, -78); ctx.lineTo(-26 - split, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 右冠
    ctx.beginPath(); ctx.moveTo(14 + split, -54); ctx.lineTo(34 + split, -78); ctx.lineTo(26 + split, -46); ctx.closePath(); ctx.fill(); ctx.stroke();
    // 中央冠＆光るダイヤ核
    ctx.beginPath(); ctx.moveTo(-10, -58 - split * 0.5); ctx.lineTo(0, -88 - split * 0.5); ctx.lineTo(10, -58 - split * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();

    // 顔・暗黒の月面仮面
    ctx.fillStyle = '#180914'; ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, -22, 30, 32, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 鋭い双眸
    ctx.fillStyle = calm ? '#ffe27a' : '#ff4d5a';
    for (var es = -1; es <= 1; es += 2) {
      ctx.beginPath(); ctx.moveTo(es * 6, -24); ctx.lineTo(es * 20, -28); ctx.lineTo(es * 16, -18); ctx.closePath(); ctx.fill();
    }

    // 威圧の掲げ手（闇オーラ）
    if (!calm && talking) {
      var hy = -4 + Math.sin(time * 6) * 6;
      ctx.fillStyle = '#2c0f22'; ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-44, hy, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(-44, hy - 14, 10 + Math.sin(time * 10) * 3, 0, Math.PI * 2); ctx.stroke();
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
