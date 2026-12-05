(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../gl/char_portraits.js'));
  else root.NeonTsukimoriStory = factory(root.NeonTsukimoriPortraits);
}(typeof globalThis === 'object' ? globalThis : this, function (PortraitsMod) {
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
        sensitivity: 1.0,
        koroStyle: '3d'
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

  function drawPortrait(ctx, who, x, y, sc, time, talking, typing, mood, gesture) {
    if (PortraitsMod && PortraitsMod.drawPortrait) {
      PortraitsMod.drawPortrait(ctx, who, x, y, sc, time, talking, typing, mood, gesture);
    }
  }

  // ===== 100%不透明・商業ノベル風・月夜神殿シアター背景＋左右高精細立ち絵＋会話ウィンドウ =====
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

    // 1) 深い月夜のグラデーション空
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, isEnd ? '#0a1842' : '#04091d');
    sky.addColorStop(0.48, isEnd ? '#1b3068' : '#0d1c44');
    sky.addColorStop(0.72, '#081230');
    sky.addColorStop(1, '#030714');
    ctx.fillStyle = sky;
    ctx.fillRect(-10, -10, w + 20, h + 20);

    // 2) 瞬く星空（28個の星＋淡い天の川帯）
    for (var si = 0; si < 28; si++) {
      var sx = ((si * 137.5) % 100) / 100 * w;
      var sy = ((si * 73.1) % 58) / 100 * h;
      var sa = 0.25 + 0.65 * Math.abs(Math.sin(time * (1.2 + (si % 5) * 0.4) + si));
      ctx.fillStyle = si % 4 === 0 ? 'rgba(255, 232, 140, ' + sa.toFixed(2) + ')' : 'rgba(185, 238, 255, ' + sa.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, (si % 3 === 0) ? 2.1 : 1.3, 0, Math.PI * 2); ctx.fill();
    }

    // 3) 大きな満月＆流れる夜雲＆遠景の月光神殿シルエット＋鏡面水面の月光反射！
    var mx = w * 0.5, my = h * 0.25;
    var moonR = Math.min(w, h) * (isEnd ? 0.21 : 0.135);
    var halo = ctx.createRadialGradient(mx, my, moonR * 0.4, mx, my, moonR * 2.4);
    halo.addColorStop(0, isEnd ? 'rgba(255, 238, 158, 0.54)' : 'rgba(138, 224, 255, 0.34)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, moonR * 2.4, 0, Math.PI * 2); ctx.fill();

    var moonGrad = ctx.createRadialGradient(mx - moonR * 0.25, my - moonR * 0.25, moonR * 0.1, mx, my, moonR);
    moonGrad.addColorStop(0, '#fffef2'); moonGrad.addColorStop(0.75, '#ffe89a'); moonGrad.addColorStop(1, '#e8b954');
    ctx.fillStyle = moonGrad; ctx.beginPath(); ctx.arc(mx, my, moonR, 0, Math.PI * 2); ctx.fill();

    // 流れる薄い夜雲
    ctx.fillStyle = 'rgba(148, 204, 255, 0.08)';
    for (var ci = 0; ci < 3; ci++) {
      var cx = ((time * (10 + ci * 5) + ci * 210) % (w + 260)) - 130;
      var cy = h * (0.18 + ci * 0.09);
      ctx.beginPath(); ctx.ellipse(cx, cy, 118 + ci * 22, 17 + ci * 4, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 遠景の月光神殿の柱とアーチ（世界観の奥行き！）
    var horY = h * 0.56;
    ctx.fillStyle = 'rgba(8, 16, 40, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, horY);
    ctx.quadraticCurveTo(w * 0.22, horY - 34, w * 0.5, horY - 12);
    ctx.quadraticCurveTo(w * 0.78, horY - 36, w, horY);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140, 215, 255, 0.16)'; ctx.lineWidth = 2.0;
    for (var pl = 0; pl < 4; pl++) {
      var px2 = w * (0.14 + pl * 0.24);
      ctx.fillStyle = 'rgba(16, 30, 68, 0.55)';
      ctx.fillRect(px2 - 6, horY - 62, 12, 62);
      ctx.strokeRect(px2 - 6, horY - 62, 12, 62);
    }

    // 水面の月光きらめきライン
    for (var wi = 0; wi < 6; wi++) {
      var wy = horY + 14 + wi * 12;
      var ww = (44 - wi * 5) + Math.sin(time * 3 + wi) * 10;
      ctx.fillStyle = 'rgba(255, 232, 148, ' + (0.22 - wi * 0.025).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(mx + Math.sin(time * 2 + wi) * 6, wy, Math.max(8, ww), 2.0, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 2.5) キャラ連動の環境パーティクル（ルノ=白い羽根／コマリ=雪結晶／ヤクモ=紅い火の粉／ピン=黄金ホタル）
    var pKind = beat.castRight || beat.speaker;
    for (var pi = 0; pi < 14; pi++) {
      var px = (((pi * 89 + time * (pKind === 'komari' ? 22 : 16) * (pi % 2 ? 1 : -0.6)) % w) + w) % w;
      var py = pKind === 'yakumo'
        ? (((h - (pi * 53 + time * 48) % h) + h) % h)
        : (((pi * 61 + time * (pKind === 'komari' ? 36 : 20)) % (h * 0.72) + h * 0.72) % (h * 0.72));
      ctx.save();
      ctx.translate(px, py);
      if (pKind === 'luno') {
        ctx.rotate(Math.sin(time * 2 + pi) * 0.8);
        ctx.fillStyle = 'rgba(220, 248, 255, 0.58)';
        ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      } else if (pKind === 'komari') {
        ctx.strokeStyle = 'rgba(195, 246, 255, 0.65)'; ctx.lineWidth = 1.4;
        for (var sk = 0; sk < 3; sk++) {
          var a = sk * Math.PI / 3 + time * 0.8 + pi;
          ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 5.5, -Math.sin(a) * 5.5); ctx.lineTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5); ctx.stroke();
        }
      } else if (pKind === 'yakumo') {
        ctx.fillStyle = isEnd ? 'rgba(255, 232, 130, 0.68)' : 'rgba(255, 108, 78, 0.72)';
        ctx.beginPath(); ctx.arc(0, 0, 2.5 + (pi % 3), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 234, 130, ' + (0.3 + 0.5 * Math.abs(Math.sin(time * 3 + pi))).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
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

    // キャラを大きく中央描画（3Dコロはタップで「とことこ歩き・背面・ズサーッ・お返し・360°スピン」切替！）
    var koroPoseSeq = ['walk', 0, 10, 2, 3, 'spin'];
    var koroPoseLabels = ['とことこ歩き!', '正面', '背面・三日月尻尾', 'ズサーッ!', 'お返し!!', '360°必殺スピン'];
    var curStyle = (PortraitsMod && PortraitsMod.getKoroStyle) ? PortraitsMod.getKoroStyle() : '3d';
    var isKoro3D = (item.id === 'koro' && curStyle === '3d');
    var zPose = isKoro3D ? koroPoseSeq[(zukanState.quoteIdx || 0) % koroPoseSeq.length] : 'cheer';
    drawPortrait(ctx, item.id, w * 0.5, cy, sc, time, talking, talking, talking ? 'excited' : 'happy', zPose);

    // ヘッダー
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe27a';
    ctx.font = '900 13px system-ui, sans-serif';
    var zHint = isKoro3D
      ? ('月図鑑  ' + (idx + 1) + ' / ' + ZUKAN_CAST.length + '   ·   タップで切替 (' + koroPoseLabels[(zukanState.quoteIdx || 0) % koroPoseLabels.length] + ')')
      : ('月図鑑  ' + (idx + 1) + ' / ' + ZUKAN_CAST.length + '   ·   タップで喋る！');
    ctx.fillText(zHint, w * 0.5, Math.max(36, h * 0.08));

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
