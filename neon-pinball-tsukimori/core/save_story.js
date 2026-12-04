(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonTsukimoriStory = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり — 端末内オートセーブ（通信ゼロ・カメラ画像保存ゼロ）＆掛け合い会話劇（OP〜幕間〜ED）モジュール

  var SAVE_KEY = 'tsukimori_pinball_save_v1';

  function defaultSave() {
    return {
      v: 1,
      storyStage: 0,
      clearedCount: 0,
      highScore: 0,
      trialBest: 0,
      vsWins: 0,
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

  // 話者カラー＆肩書き（全6体のコードキャラが画面上で動いて掛け合う！）
  var SPEAKERS = {
    koro:   { name: 'コロ',   col: '#7af4ff', badge: '月空のムササビ' },
    pin:    { name: 'ピン',   col: '#ffe27a', badge: '灯火ホタル' },
    luno:   { name: 'ルノ',   col: '#a8e6ff', badge: 'ライバル月鳥' },
    tobari: { name: 'トバリ', col: '#d49eff', badge: '黒曜の門番' },
    komari: { name: 'コマリ', col: '#84d8ff', badge: '氷風の精霊' },
    yakumo: { name: 'ヤクモ', col: '#ff8a7a', badge: '日食の冠' },
    all:    { name: 'みんな', col: '#ffe27a', badge: '24の月世界' }
  };

  // 全5幕・掛け合い会話劇脚本（コロ・ピン・ルノ・トバリ・コマリ・ヤクモ全員登場！）
  var SCENES = {
    prologue: [
      { dur: 5.2, castRight: 'pin', speaker: 'pin', side: 'right', emote: '!', mood: 'happy', title: 'PROLOGUE · 夜空の異変', line: 'たいへんコロ！ 24の月光が砕けて、夜空じゅうに散らばっちゃった！' },
      { dur: 5.0, castRight: 'pin', speaker: 'koro', side: 'left', emote: '✦', mood: 'flick', title: 'PROLOGUE · 旅立ち', line: 'まかせてピン！ ぼくの翼と銀玉で、ぜんぶ取り戻してくるよ！' },
      { dur: 5.4, castRight: 'luno', speaker: 'luno', side: 'right', emote: '♪', mood: 'glide', title: 'RIVAL · 月鳥ルノ登場', line: 'ふふん、新米ムササビに務まるかな？ 月の銀玉はこのルノが一番に集めてみせる！' },
      { dur: 5.0, castRight: 'luno', speaker: 'koro', side: 'left', emote: '!', mood: 'kick', title: 'STAGE 1 · 満月神殿', line: '負けないよルノ！ よーし、最初の満月神殿へ飛び込むぞ！' }
    ],
    ch0_vs: [
      { dur: 5.0, castRight: 'tobari', speaker: 'tobari', side: 'right', emote: '!', mood: 'glide', title: 'VS DUEL · 黒曜の門番', line: 'これより先は月の聖域。門番トバリの守りを抜けるか試させてもらう。' },
      { dur: 4.8, castRight: 'tobari', speaker: 'koro', side: 'left', emote: '✦', mood: 'kick', title: 'VS DUEL · 5点先取', line: 'うわっ、大きな門番！ パドルの隙を突いて5ゴール決めて突破するぞ！' }
    ],
    ch1: [
      { dur: 5.2, castRight: 'komari', speaker: 'komari', side: 'right', emote: '♪', mood: 'glide', title: 'CHAPTER II · 氷風の精霊', line: 'ふふっ、ここまで来るとはね。でも私の氷風で、銀玉は思い通りに飛ばないよ？' },
      { dur: 5.2, castRight: 'luno', speaker: 'luno', side: 'right', emote: '!', mood: 'flick', title: 'CHAPTER II · ライバルの助言', line: 'コロ、風の向きを読むんだ！ 逆らわず翼で乗れば、逆に加速できるぞ！' },
      { dur: 4.8, castRight: 'komari', speaker: 'koro', side: 'left', emote: '✦', mood: 'happy', title: 'CHAPTER II · 旋風の空へ', line: 'ルノ、ヒントありがとう！ 氷の風も味方にしてみせるよ！' }
    ],
    ch2: [
      { dur: 5.4, castRight: 'yakumo', speaker: 'yakumo', side: 'right', emote: '!', mood: 'glide', title: 'FINAL CHAPTER · 日食の冠', line: '愚かな光の子らよ……日食の冠ヤクモが、すべての月を闇に沈める。' },
      { dur: 5.4, castRight: 'pin', speaker: 'pin', side: 'right', emote: '✦', mood: 'flick', title: 'FINAL CHAPTER · 弱点発見', line: 'コロ！ ヤクモの冠が3つに割れた瞬間、真ん中の光る核が弱点になるよ！' },
      { dur: 5.0, castRight: 'yakumo', speaker: 'koro', side: 'left', emote: '!', mood: 'kick', title: 'FINAL BATTLE', line: 'みんなの想いを銀玉に乗せて――いざ、最終決戦だ！' }
    ],
    ending: [
      { dur: 5.2, castRight: 'yakumo', speaker: 'yakumo', side: 'right', emote: '✦', mood: 'happy', title: 'MOON RESTORED', line: '……見事だ。砕けた24の月光は、再びひとつの満月へ還った。' },
      { dur: 5.2, castRight: 'luno', speaker: 'luno', side: 'right', emote: '♪', mood: 'proud', title: 'EPILOGUE · ライバル', line: 'ちぇっ、今回はお前の勝ちだコロ。でも次の競演では負けないからな！' },
      { dur: 5.4, castRight: 'ensemble', speaker: 'all', side: 'both', emote: '✦', mood: 'fever', title: 'GRAND ENDING', line: 'やったねコロ！ 満月の夜空に、みんなの笑顔が戻ってきたよ！' },
      { dur: 6.5, castRight: 'ensemble', speaker: 'koro', side: 'both', emote: '♪', mood: 'proud', title: 'THANK YOU FOR PLAYING', line: 'TSUKIMORI PINBALL — コロとみんなの旅は、いつでも『つづきから』。', showStats: true }
    ]
  };

  function getSceneForStage(stageIdx) {
    if (stageIdx === 0) return 'prologue';
    if (stageIdx === 1) return 'ch0_vs';
    if (stageIdx === 8) return 'ch1';
    if (stageIdx === 18) return 'ch2';
    return null;
  }

  function createCutscenePlayer() {
    var activeKey = null;
    var beats = [];
    var idx = 0;
    var elapsed = 0;
    var onDone = null;

    function start(key, cb) {
      var list = SCENES[key];
      if (!list || !list.length) { if (cb) cb(); return false; }
      activeKey = key;
      beats = list;
      idx = 0;
      elapsed = 0;
      onDone = cb || null;
      return true;
    }

    function advance() {
      if (!activeKey) return false;
      idx++;
      elapsed = 0;
      if (idx >= beats.length) {
        var done = onDone;
        activeKey = null; beats = []; idx = 0; onDone = null;
        if (done) done();
      }
      return true;
    }

    function skip() {
      if (!activeKey) return;
      var done = onDone;
      activeKey = null; beats = []; idx = 0; onDone = null;
      if (done) done();
    }

    function step(dt) {
      if (!activeKey) return null;
      elapsed += Math.min(0.05, dt || 0.016);
      var beat = beats[idx];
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

    return { start: start, advance: advance, skip: skip, step: step, isPlaying: isPlaying, getState: getState };
  }

  // 日本語テキストを画面幅に合わせて自然に折り返す
  function wrapLines(ctx, text, maxW) {
    var lines = [];
    var cur = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ctx.measureText(cur + ch).width > maxW && cur.length > 0) {
        lines.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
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

  // 掛け合い会話劇を2Dオーバーレイ上へ描画（左右コードキャラが動いて喋る！）
  function renderCutscene(ctx, w, h, cs, RabbitMod, time, saveData) {
    if (!ctx || !cs || !cs.beat) return;
    var beat = cs.beat;
    var sp = SPEAKERS[beat.speaker] || SPEAKERS.koro;
    var isEnd = cs.key === 'ending';
    var leftTalk = beat.side === 'left' || beat.side === 'both';
    var rightTalk = beat.side === 'right' || beat.side === 'both';

    ctx.save();
    // 劇場風の月夜ビネット背景（3D盤面が奥でうっすら光る）
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(4, 10, 28, 0.84)');
    bg.addColorStop(0.55, 'rgba(6, 14, 36, 0.72)');
    bg.addColorStop(1, 'rgba(2, 5, 16, 0.92)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 満月＆きらめく星粒
    var mx = w * 0.5, my = h * 0.28;
    var moonR = isEnd ? Math.min(w, h) * 0.28 : Math.min(w, h) * 0.17;
    var mg = ctx.createRadialGradient(mx, my, 8, mx, my, moonR);
    mg.addColorStop(0, isEnd ? 'rgba(255, 240, 160, 0.95)' : 'rgba(140, 232, 255, 0.55)');
    mg.addColorStop(0.52, isEnd ? 'rgba(255, 196, 72, 0.30)' : 'rgba(72, 140, 255, 0.16)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(mx, my, moonR, 0, Math.PI * 2); ctx.fill();

    // 話している側のスポットライトオーラ
    var stageY = h * 0.45;
    var spotX = beat.side === 'left' ? w * 0.28 : (beat.side === 'right' ? w * 0.72 : w * 0.5);
    var sg = ctx.createRadialGradient(spotX, stageY, 10, spotX, stageY, Math.min(w * 0.42, 150));
    sg.addColorStop(0, sp.col + '44');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(spotX, stageY, Math.min(w * 0.42, 150), 0, Math.PI * 2); ctx.fill();

    // 左右にコードキャラをドアップで登場＆話者がピョンと弾む！
    if (RabbitMod && RabbitMod.drawRabbit) {
      var unit = Math.min(w * 0.085, 36);
      var stageProj = function (tx, ty, tz) {
        return { x: w * 0.5 + tx * unit, y: stageY - ty * 15 + tz * 5, s: Math.min(w * 0.125, 50) };
      };
      var koroBounce = leftTalk ? Math.abs(Math.sin(time * 7.2)) * 0.75 : 0;
      var koroX = beat.side === 'both' ? -2.2 : (leftTalk ? -1.8 : -2.6);
      var demoKoro = {
        x: koroX, z: 0.4,
        vx: leftTalk ? 3.2 : 0.6, vz: 0,
        alt: 0.9 + Math.sin(time * 3.8) * 0.25 + koroBounce * 0.5,
        bank: Math.sin(time * 2.6) * (leftTalk ? 0.18 : 0.07),
        hop: koroBounce,
        runPhase: time * (leftTalk ? 14 : 7),
        mood: beat.mood || 'happy',
        gait: leftTalk ? 'glide' : 'walk',
        rank: isEnd ? 2 : 1,
        ability: 'none',
        flickFlash: leftTalk ? (0.4 + 0.5 * Math.abs(Math.sin(time * 4))) : 0
      };
      ctx.save();
      ctx.globalAlpha = leftTalk ? 1.0 : 0.62;
      RabbitMod.drawRabbit(ctx, demoKoro, stageProj, time, leftTalk ? 0.8 : 0.1, isEnd, { railCol: [0.35, 0.92, 1], moonCol: [1, 0.88, 0.48] });
      ctx.restore();

      // 右側キャラ（ピン・ルノ・トバリ・コマリ・ヤクモ／EDは全員集合！）
      var rKey = beat.castRight || 'pin';
      var rBounce = rightTalk ? Math.abs(Math.sin(time * 6.4)) * 0.55 : 0;
      var rx = rightTalk ? 1.9 : 2.5;
      ctx.save();
      ctx.globalAlpha = rightTalk ? 1.0 : 0.62;
      if ((rKey === 'yakumo' || rKey === 'tobari') && RabbitMod.drawRivalBoss) {
        var isBoss = rKey === 'yakumo';
        var demoVs = { active: true, isBoss: isBoss, paddleX: rx, paddleZ: -0.2 - rBounce * 0.6, goalFlash: 0 };
        var demoCastBoss = { yakumo: { phase: isBoss ? 'action' : 'idle', open: isBoss } };
        RabbitMod.drawRivalBoss(ctx, demoVs, { pattern: isBoss ? 2 : 1 }, stageProj, time, demoCastBoss);
      } else if (RabbitMod.drawCast) {
        var isEns = rKey === 'ensemble';
        var demoCast = {
          pin:    { phase: (rKey === 'pin' || isEns) ? 'action' : 'idle', x: isEns ? 0.2 : rx, z: isEns ? -1.4 : (-0.3 - rBounce), tx: -0.4, tz: -0.4 },
          luno:   { phase: (rKey === 'luno' || isEns) ? 'action' : 'idle', x: isEns ? 2.1 : rx, z: isEns ? -0.5 : (-0.4 - rBounce), r: 1.5, flash: rightTalk ? 0.6 : 0.1 },
          komari: { phase: (rKey === 'komari' || isEns) ? 'action' : 'idle', x: isEns ? 3.2 : rx, z: isEns ? 0.6 : (-0.2 - rBounce), dir: 1 },
          yakumo: { phase: 'idle', open: false }
        };
        if (rKey === 'pin') { demoCast.luno.phase = 'idle'; demoCast.luno.x = 99; }
        if (rKey === 'luno') { demoCast.pin.x = 99; }
        if (rKey === 'komari') { demoCast.pin.x = 99; demoCast.luno.x = 99; }
        var castMode = (rKey === 'komari' || isEns) ? 'wind_storm' : 'citadel';
        RabbitMod.drawCast(ctx, demoCast, { mode: castMode }, stageProj, time);
      }
      ctx.restore();

      // 話者の頭上に感情マーク（! / ♪ / ✦）がポップ！
      if (beat.emote) {
        var emX = beat.side === 'left' ? (w * 0.5 + koroX * unit) : (beat.side === 'right' ? (w * 0.5 + rx * unit) : w * 0.5);
        var emY = stageY - 76 - Math.abs(Math.sin(time * 6.5)) * 10;
        ctx.fillStyle = sp.col;
        ctx.font = '900 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(beat.emote, emX, emY);
      }
    }

    // 上部チャプター見出し＆進行ドット
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 226, 122, 0.9)';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.fillText(beat.title || '', w * 0.5, Math.max(38, h * 0.11));
    for (var di = 0; di < cs.total; di++) {
      ctx.fillStyle = di === cs.idx ? '#ffe27a' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(w * 0.5 + (di - (cs.total - 1) * 0.5) * 14, Math.max(54, h * 0.145), di === cs.idx ? 4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 下部ガラス会話ウィンドウ＋話者名プレート＋タイプライター表示
    var boxW = Math.min(w - 28, 460);
    var boxH = beat.showStats ? 156 : 132;
    var boxX = (w - boxW) * 0.5;
    var boxY = h - boxH - Math.max(24, h * 0.05);

    roundRect(ctx, boxX, boxY, boxW, boxH, 18);
    ctx.fillStyle = 'rgba(7, 15, 36, 0.88)';
    ctx.fill();
    ctx.strokeStyle = sp.col + 'aa';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 話者名プレート
    var plateW = 148, plateH = 26;
    var plateX = beat.side === 'right' ? (boxX + boxW - plateW - 14) : (boxX + 14);
    roundRect(ctx, plateX, boxY - 14, plateW, plateH, 13);
    ctx.fillStyle = 'rgba(10, 24, 52, 0.96)';
    ctx.fill();
    ctx.strokeStyle = sp.col;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = sp.col;
    ctx.font = '900 13px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(sp.name + ' · ' + sp.badge, plateX + plateW * 0.5, boxY + 4);

    // タイプライター文字送り（約28文字/秒）
    var fullLine = beat.line || '';
    var chars = Math.min(fullLine.length, Math.max(1, Math.floor((cs.t || 0) * 28) + 2));
    var visible = fullLine.slice(0, chars);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2faff';
    ctx.font = '700 15px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    var lines = wrapLines(ctx, visible, boxW - 36);
    for (var li = 0; li < lines.length; li++) {
      ctx.fillText(lines[li], boxX + 18, boxY + 42 + li * 24);
    }

    if (beat.showStats && saveData) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe27a';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillText('BEST ' + (saveData.highScore || 0).toLocaleString() + '  ·  VS ' + (saveData.vsWins || 0) + '勝  ·  TRIAL ' + (saveData.trialBest || 0).toLocaleString(), w * 0.5, boxY + boxH - 32);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText('TAP ▸', boxX + boxW - 16, boxY + boxH - 12);
    ctx.restore();
  }

  return {
    SAVE_KEY: SAVE_KEY,
    SPEAKERS: SPEAKERS,
    SCENES: SCENES,
    getSceneForStage: getSceneForStage,
    createSaveStore: createSaveStore,
    createCutscenePlayer: createCutscenePlayer,
    renderCutscene: renderCutscene
  };
}));
