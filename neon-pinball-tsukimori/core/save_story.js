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
      totalShards: 0,
      altarHits: 0,
      items: {},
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
      if (!st) return Object.assign(base, mem, { items: Object.assign({}, mem.items || {}), settings: Object.assign(base.settings, mem.settings || {}) });
      try {
        var raw = st.getItem(SAVE_KEY);
        if (!raw) return base;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return base;
        mem = Object.assign(base, parsed, {
          items: Object.assign({}, parsed.items || {}),
          settings: Object.assign(base.settings, parsed.settings || {})
        });
        return mem;
      } catch (_) {
        return base;
      }
    }
    function save(data) {
      var base = defaultSave();
      mem = Object.assign(base, data || {}, {
        items: Object.assign({}, (data && data.items) || {}),
        settings: Object.assign(base.settings, (data && data.settings) || {})
      });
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
      return !!(d.storyStage > 0 || d.clearedCount > 0 || d.highScore > 0 || (d.totalShards || 0) > 0);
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
      { dur: 6.0, bg: 'clock', castRight: 'pin', speaker: 'pin', side: 'right', emote: '!', mood: 'surprised', gesture: 'wave', title: 'PROLOGUE · 止まった月時計', line: 'コロ、見て……！ 夜空の『月時計』が止まって、24の月輪が砕け散っちゃったんだ。このままじゃ、二度と朝が来ないよ！' },
      { dur: 6.2, bg: 'clock', castRight: 'pin', speaker: 'koro', side: 'left', emote: '✦', mood: 'determined', gesture: 'cheer', title: 'PROLOGUE · 師匠のゴーグル', line: '大丈夫ピン。師匠が遺してくれたこの真鍮ゴーグルと銀玉がある。壊れた時計は、整備士のぼくが絶対にもう一回まわしてみせる！' },
      { dur: 6.2, bg: 'clock', castRight: 'pin', speaker: 'pin', side: 'right', emote: '?', mood: 'serious', gesture: 'wave', title: 'PROLOGUE · 封印の仕組み', line: 'でも相手は日食の王ヤクモだよ？ 盤面の『月の封印』を解いて、最上部の『月穴』へ銀玉をロックしないと、本当の光は目覚めないんだ……！' },
      { dur: 6.4, bg: 'clock', castRight: 'luno', speaker: 'luno', side: 'right', emote: '♪', mood: 'smug', gesture: 'spread', title: 'RIVAL · 月鳥ルノの挑発', line: 'ふん、見習い整備士に月時計の修理だと？ どうせ最初の門番すら抜けんだろう。……だが本気なら、俺より先に上段の『月穴』を撃ち抜いてみせろ！' },
      { dur: 6.0, bg: 'clock', castRight: 'luno', speaker: 'koro', side: 'left', emote: '!', mood: 'excited', gesture: 'cheer', title: 'STAGE 1 · 出発', line: '望むところだよルノ！ フリッパーの先端で上の穴を狙って、2回ロックでフィーバーを起こしてみせる。いくぞっ！' }
    ],
    ch0_vs: [
      { dur: 6.2, bg: 'gate', castRight: 'tobari', speaker: 'tobari', side: 'right', emote: '!', mood: 'serious', gesture: 'guard', title: 'CHAPTER I · 黒曜の石門', line: '止まれ、小さき整備士よ。時が止まった夜には老いも別れもない。……なぜお前は、わざわざ歯車を動かそうとする？' },
      { dur: 6.2, bg: 'gate', castRight: 'tobari', speaker: 'koro', side: 'left', emote: '!', mood: 'determined', gesture: 'cheer', title: 'CHAPTER I · 整備士の誓い', line: '止まったままじゃ、明日また笑いたい人にも会えないよ！ 怖くても、前に進める夜空の方がずっと綺麗だから！' },
      { dur: 6.0, bg: 'gate', castRight: 'tobari', speaker: 'tobari', side: 'right', emote: '✦', mood: 'serious', gesture: 'guard', title: 'VS DUEL · 覚悟の試練', line: '……面白い。ならばその言葉、銀玉に乗せてみせろ。黒曜の門番トバリの守りを抜く5ゴール、受けて立とう！' }
    ],
    ch1: [
      { dur: 6.4, bg: 'ice', castRight: 'komari', speaker: 'komari', side: 'right', emote: '♪', mood: 'tease', gesture: 'giggle', title: 'CHAPTER II · 氷風の書庫', line: 'ふふっ、よくトバリを抜けたね。でもね……光っていつか消えちゃうでしょ？ だから私が氷の風で全部凍らせて、永遠に守ってあげてるの。' },
      { dur: 6.2, bg: 'ice', castRight: 'komari', speaker: 'koro', side: 'left', emote: '?', mood: 'surprised', gesture: 'cheer', title: 'CHAPTER II · 凍った想い', line: '守るために凍らせた……？ でもコマリ、閉じ込めた光は誰のことも照らせないよ。君自身だって、少し寂しそうに見えるんだ。' },
      { dur: 6.2, bg: 'ice', castRight: 'luno', speaker: 'luno', side: 'right', emote: '!', mood: 'serious', gesture: 'spread', title: 'CHAPTER II · 追い風の秘訣', line: '感傷に浸るなコロ！ あいつの氷風は真っ向から逆らうから流される。翼を広げて風に乗れば、逆に上段の穴へ一気に届くぞ！' },
      { dur: 5.8, bg: 'ice', castRight: 'komari', speaker: 'koro', side: 'left', emote: '✦', mood: 'happy', gesture: 'cheer', title: 'CHAPTER II · 氷を溶かす一打', line: 'ルノ、ありがとう！ コマリの風ごと味方にして、冷たい空をあたためてみせるよ！' }
    ],
    ch2: [
      { dur: 6.4, bg: 'eclipse', castRight: 'yakumo', speaker: 'yakumo', side: 'right', emote: '!', mood: 'menace', gesture: 'summon', title: 'FINAL CHAPTER · 日食の玉座', line: 'ついに辿り着いたか。……満ちては欠け、いずれ消えゆく儚い光に縋る愚か者よ。二度と失わぬよう、俺が永久の闇で抱きしめてやったのだ。' },
      { dur: 6.2, bg: 'eclipse', castRight: 'pin', speaker: 'pin', side: 'right', emote: '✦', mood: 'surprised', gesture: 'wave', title: 'FINAL CHAPTER · 冠の隙間', line: 'ヤクモの心が揺らいでる……！ コロ、あの3つの冠が割れた瞬間、真ん中に光る核が現れるよ。そこが唯一の弱点だ！' },
      { dur: 6.4, bg: 'eclipse', castRight: 'yakumo', speaker: 'koro', side: 'left', emote: '!', mood: 'determined', gesture: 'cheer', title: 'FINAL BATTLE · 最後の歯車', line: '欠けるからこそ、また満ちる夜が嬉しいんだよヤクモ！ ピン、ルノ、トバリ、コマリ……みんなの光を乗せて、止まった夜空を撃ち抜くっ！' }
    ],
    ending: [
      { dur: 6.2, bg: 'dawn', castRight: 'yakumo', speaker: 'yakumo', side: 'right', emote: '✦', mood: 'calm', gesture: 'calm', title: 'EPILOGUE · 動き出す鐘', line: '……そうか。欠けてもまた、誰かが光を繋いでくれるのなら……。見事だ、小さき整備士よ。24の月輪は、再びひとつの満月へ還った。' },
      { dur: 6.0, bg: 'dawn', castRight: 'luno', speaker: 'luno', side: 'right', emote: '♪', mood: 'happy', gesture: 'spread', title: 'EPILOGUE · 好敵手', line: 'ちぇっ、一番手柄は持っていかれたな。……まあ、今日だけはお前を一人前の整備士と認めてやる。次の勝負は負けねえぞ、コロ！' },
      { dur: 6.2, bg: 'dawn', castRight: 'ensemble', speaker: 'all', side: 'both', emote: '✦', mood: 'happy', gesture: 'cheer', title: 'GRAND ENDING · 満月の夜明け', line: 'ゴーン――月時計の鐘が鳴り響く。トバリもコマリも笑顔で見上げる夜空に、優しい銀色の光が満ちあふれた！' },
      { dur: 7.5, bg: 'dawn', castRight: 'ensemble', speaker: 'koro', side: 'both', emote: '♪', mood: 'happy', gesture: 'cheer', title: 'THANK YOU FOR PLAYING', line: 'TSUKIMORI PINBALL — 銀玉と翼の冒険は、いつでもここから『つづきから』。', showStats: true }
    ]
  };

  function getSceneForStage(stageIdx) {
    if (stageIdx === 0) return 'prologue';
    if (stageIdx === 4) return 'ch0_vs';
    if (stageIdx === 10) return 'ch1';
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
      var shown = Math.floor(elapsed * 28) + 2;
      if (shown < fullLen) {
        elapsed = fullLen / 28 + 0.1;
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
      var shown = Math.min(fullLen, Math.floor(elapsed * 28) + 2);
      if (shown > lastChar) {
        if (onVoice && shown % 2 === 0) {
          var ch = beat.line[shown - 1];
          if (ch && ch !== ' ' && ch !== '、' && ch !== '。' && ch !== '・' && ch !== '…') onVoice(beat.speaker);
        }
        lastChar = shown;
      }
      // 商業ノベル同様に勝手にスキップされず読みやすいゆとり（自動送りは長めの12秒）
      if (elapsed >= Math.max(beat.dur || 6.0, 10.5)) {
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

  // ===== 商業JRPG風・月時計シアター（章別ロケーション美術＋左右スポットライト＋二重金枠ノベルUI） =====
  function renderCutscene(ctx, w, h, cs, _RabbitMod, time, saveData) {
    if (!ctx || !cs || !cs.beat) return;
    var beat = cs.beat;
    var sp = SPEAKERS[beat.speaker] || SPEAKERS.koro;
    var bgKind = beat.bg || (cs.key === 'ending' ? 'dawn' : 'clock');
    var isEnd = bgKind === 'dawn';
    var leftTalk = beat.side === 'left' || beat.side === 'both';
    var rightTalk = beat.side === 'right' || beat.side === 'both';
    var fullLine = beat.line || '';
    var chars = Math.min(fullLine.length, Math.max(1, Math.floor((cs.t || 0) * 28) + 2));
    var typing = chars < fullLine.length;

    var shakeAmt = (beat.emote === '!' && (cs.t || 0) < 0.28) ? (1 - (cs.t || 0) / 0.28) * 6.5 : 0;
    ctx.save();
    if (shakeAmt > 0.2) ctx.translate(Math.sin(time * 95) * shakeAmt, Math.cos(time * 82) * shakeAmt * 0.7);

    // 1) 章別のドラマチックな空グラデーション（時計塔＝深藍／氷書庫＝氷碧／日食＝深紅紫／夜明け＝暁金藍）
    var sky = ctx.createLinearGradient(0, 0, 0, h);
    if (bgKind === 'eclipse') {
      sky.addColorStop(0, '#120518'); sky.addColorStop(0.45, '#340d28'); sky.addColorStop(0.75, '#160822'); sky.addColorStop(1, '#07030e');
    } else if (bgKind === 'ice') {
      sky.addColorStop(0, '#041224'); sky.addColorStop(0.48, '#0f3056'); sky.addColorStop(0.75, '#091f3d'); sky.addColorStop(1, '#030b1a');
    } else if (bgKind === 'dawn') {
      sky.addColorStop(0, '#0c1c4e'); sky.addColorStop(0.46, '#263e7c'); sky.addColorStop(0.72, '#5c4b74'); sky.addColorStop(1, '#121830');
    } else {
      sky.addColorStop(0, '#04091e'); sky.addColorStop(0.46, '#102252'); sky.addColorStop(0.74, '#091536'); sky.addColorStop(1, '#030714');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(-12, -12, w + 24, h + 24);

    // 2) 満天の星＋天の川オーロラ帯
    var neb = ctx.createLinearGradient(0, h * 0.08, w, h * 0.45);
    neb.addColorStop(0, 'rgba(90, 210, 255, 0)');
    neb.addColorStop(0.5, bgKind === 'eclipse' ? 'rgba(255, 84, 120, 0.14)' : 'rgba(110, 224, 255, 0.13)');
    neb.addColorStop(1, 'rgba(255, 224, 120, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, h * 0.05, w, h * 0.44);

    for (var si = 0; si < 38; si++) {
      var sx = ((si * 137.5) % 100) / 100 * w;
      var sy = ((si * 73.1) % 54) / 100 * h;
      var sa = 0.22 + 0.68 * Math.abs(Math.sin(time * (1.1 + (si % 5) * 0.35) + si));
      ctx.fillStyle = si % 4 === 0 ? 'rgba(255, 232, 148, ' + sa.toFixed(2) + ')' : 'rgba(195, 240, 255, ' + sa.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, (si % 5 === 0) ? 2.2 : 1.2, 0, Math.PI * 2); ctx.fill();
    }

    // 3) 巨大な天球時計＆月（章ごとに満月／日食輪が変化！）
    var mx = w * 0.5, my = h * 0.25;
    var moonR = Math.min(w, h) * (isEnd ? 0.19 : 0.14);
    var halo = ctx.createRadialGradient(mx, my, moonR * 0.5, mx, my, moonR * 2.8);
    halo.addColorStop(0, bgKind === 'eclipse' ? 'rgba(255, 86, 110, 0.45)' : 'rgba(160, 228, 255, 0.36)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, moonR * 2.8, 0, Math.PI * 2); ctx.fill();

    // 回転する黄金のアストロラーベ（天体時計輪）
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(time * (bgKind === 'clock' ? 0.04 : 0.14));
    ctx.strokeStyle = bgKind === 'eclipse' ? 'rgba(255, 118, 128, 0.34)' : 'rgba(255, 228, 132, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, moonR * 1.48, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([5, 7]);
    ctx.beginPath(); ctx.arc(0, 0, moonR * 1.72, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    for (var tk = 0; tk < 12; tk++) {
      var ta = tk * Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ta) * moonR * 1.38, Math.sin(ta) * moonR * 1.38);
      ctx.lineTo(Math.cos(ta) * moonR * 1.56, Math.sin(ta) * moonR * 1.56);
      ctx.stroke();
    }
    ctx.restore();

    if (bgKind === 'eclipse') {
      ctx.fillStyle = '#120514';
      ctx.strokeStyle = '#ff7280'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(mx, my, moonR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      var moonGrad = ctx.createRadialGradient(mx - moonR * 0.28, my - moonR * 0.28, moonR * 0.1, mx, my, moonR);
      moonGrad.addColorStop(0, '#fffef4'); moonGrad.addColorStop(0.72, '#ffe99e'); moonGrad.addColorStop(1, '#dfa844');
      ctx.fillStyle = moonGrad; ctx.beginPath(); ctx.arc(mx, my, moonR, 0, Math.PI * 2); ctx.fill();
    }

    // 4) 遠景の山並み・尖塔シルエット＆鏡面水面の月光反射
    var horY = h * 0.56;
    ctx.fillStyle = bgKind === 'eclipse' ? 'rgba(22, 6, 26, 0.85)' : 'rgba(7, 15, 38, 0.84)';
    ctx.beginPath();
    ctx.moveTo(0, horY + 12);
    ctx.lineTo(w * 0.14, horY - 28); ctx.lineTo(w * 0.28, horY - 8);
    ctx.lineTo(w * 0.42, horY - 42); ctx.lineTo(w * 0.50, horY - 72); ctx.lineTo(w * 0.58, horY - 42);
    ctx.lineTo(w * 0.74, horY - 12); ctx.lineTo(w * 0.88, horY - 32); ctx.lineTo(w, horY + 8);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();

    // 湖面のきらめき
    for (var wi = 0; wi < 7; wi++) {
      var wy = horY + 12 + wi * 11;
      var ww = (56 - wi * 6) + Math.sin(time * 2.8 + wi) * 12;
      ctx.fillStyle = bgKind === 'eclipse'
        ? 'rgba(255, 118, 128, ' + (0.24 - wi * 0.025).toFixed(2) + ')'
        : 'rgba(255, 234, 154, ' + (0.25 - wi * 0.025).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(mx + Math.sin(time * 2 + wi) * 6, wy, Math.max(10, ww), 2.1, 0, 0, Math.PI * 2); ctx.fill();
    }

    // 5) キャラ連動パーティクル（白い羽根／雪結晶／紅い火の粉／黄金ホタル）
    var pKind = beat.castRight || beat.speaker;
    for (var pi = 0; pi < 16; pi++) {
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
        ctx.strokeStyle = 'rgba(195, 246, 255, 0.68)'; ctx.lineWidth = 1.4;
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

    // 6) 左右の立ち絵＋アクティブ話者スポットライト（話し手が大きく前へ、聞き手は落ち着いて対比！）
    var sc = Math.max(0.76, Math.min(1.28, Math.min(w, h) / 400));
    var charY = h * 0.49;
    var leftX = w * (w < 460 ? 0.26 : 0.30);
    var rightX = w * (w < 460 ? 0.74 : 0.70);

    var spotX = beat.side === 'left' ? leftX : (beat.side === 'right' ? rightX : w * 0.5);
    var spot = ctx.createRadialGradient(spotX, charY - 20, 14, spotX, charY, Math.min(w * 0.46, 230));
    spot.addColorStop(0, sp.col + '34'); spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.beginPath(); ctx.arc(spotX, charY, Math.min(w * 0.46, 230), 0, Math.PI * 2); ctx.fill();

    // 聞き手を奥に、話し手を手前に描く（Z順制御）
    function drawLeftChar() {
      ctx.save();
      ctx.globalAlpha = leftTalk ? 1.0 : 0.44;
      drawPortrait(ctx, 'koro', leftX, charY + (leftTalk ? 0 : 10), sc * (leftTalk ? 1.12 : 0.90), time, leftTalk, typing, beat.mood, beat.gesture);
      ctx.restore();
    }
    function drawRightChar() {
      var rKey = beat.castRight || 'pin';
      ctx.save();
      ctx.globalAlpha = rightTalk ? 1.0 : 0.44;
      if (rKey === 'ensemble') {
        drawPortrait(ctx, 'pin', w * 0.50, charY - 26 * sc, sc * 0.78, time, true, typing, 'happy', 'wave');
        drawPortrait(ctx, 'luno', rightX - 18 * sc, charY + 4, sc * 0.94, time, true, typing, 'happy', 'spread');
        drawPortrait(ctx, 'komari', Math.min(w - 46, rightX + 46 * sc), charY + 12, sc * 0.82, time, true, typing, 'happy', 'giggle');
      } else {
        drawPortrait(ctx, rKey, rightX, charY + (rightTalk ? 0 : 10), sc * (rightTalk ? 1.12 : 0.90), time, rightTalk, typing, beat.mood, beat.gesture);
      }
      ctx.restore();
    }
    if (leftTalk && !rightTalk) { drawRightChar(); drawLeftChar(); }
    else { drawLeftChar(); drawRightChar(); }

    // JRPG感情吹き出しバッジ（！ / ？ / ♪ / ✦）
    if (beat.emote) {
      var emX = beat.side === 'left' ? (leftX + 54 * sc) : (beat.side === 'right' ? (rightX - 54 * sc) : w * 0.5);
      var emY = charY - 96 * sc - Math.abs(Math.sin(time * 6.5)) * 8;
      ctx.save();
      ctx.fillStyle = 'rgba(10, 22, 54, 0.92)';
      ctx.strokeStyle = sp.col; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.arc(emX, emY, 17 * sc, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = sp.col;
      ctx.font = '900 ' + Math.round(18 * sc) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(beat.emote, emX, emY + 1);
      ctx.restore();
    }

    // 7) 上部シネマ帯＋チャプターリボン＆進行インジケーター
    var topBarG = ctx.createLinearGradient(0, 0, 0, 74);
    topBarG.addColorStop(0, 'rgba(3, 6, 18, 0.88)'); topBarG.addColorStop(1, 'rgba(3, 6, 18, 0)');
    ctx.fillStyle = topBarG; ctx.fillRect(0, 0, w, 74);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe588';
    ctx.font = '900 12px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText('✦  ' + (beat.title || '') + '  ✦', w * 0.5, Math.max(30, h * 0.06));
    for (var di = 0; di < cs.total; di++) {
      ctx.fillStyle = di === cs.idx ? '#ffe588' : 'rgba(255,255,255,0.26)';
      ctx.beginPath();
      ctx.arc(w * 0.5 + (di - (cs.total - 1) * 0.5) * 14, Math.max(46, h * 0.095), di === cs.idx ? 4.2 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8) 商業JRPG風・二重アンティーク金枠ノベルウィンドウ＋紋章ネームプレート！
    var boxW = Math.min(w - 24, 520);
    var boxH = beat.showStats ? 168 : 144;
    var boxX = (w - boxW) * 0.5;
    var boxY = h - boxH - Math.max(18, h * 0.038);

    var boxBg = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);
    boxBg.addColorStop(0, 'rgba(11, 22, 54, 0.96)');
    boxBg.addColorStop(1, 'rgba(5, 10, 28, 0.98)');
    roundRect(ctx, boxX, boxY, boxW, boxH, 16);
    ctx.fillStyle = boxBg; ctx.fill();
    ctx.strokeStyle = '#e8c468'; ctx.lineWidth = 2.0; ctx.stroke();
    roundRect(ctx, boxX + 5, boxY + 5, boxW - 10, boxH - 10, 12);
    ctx.strokeStyle = 'rgba(130, 224, 255, 0.30)'; ctx.lineWidth = 1.0; ctx.stroke();

    // 4隅の黄金ひし形装飾
    ctx.fillStyle = '#ffe588';
    var corners = [[boxX + 10, boxY + 10], [boxX + boxW - 10, boxY + 10], [boxX + 10, boxY + boxH - 10], [boxX + boxW - 10, boxY + boxH - 10]];
    for (var ci2 = 0; ci2 < corners.length; ci2++) {
      ctx.save(); ctx.translate(corners[ci2][0], corners[ci2][1]); ctx.rotate(Math.PI * 0.25);
      ctx.fillRect(-2.5, -2.5, 5, 5); ctx.restore();
    }

    // 話者ネームプレート（キャラカラー帯付き）
    var plateW = 186, plateH = 30;
    var plateX = beat.side === 'right' ? (boxX + boxW - plateW - 16) : (boxX + 16);
    roundRect(ctx, plateX, boxY - 16, plateW, plateH, 15);
    ctx.fillStyle = '#0c1c44'; ctx.fill();
    ctx.strokeStyle = sp.col; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.fillStyle = sp.col;
    ctx.beginPath(); ctx.arc(plateX + 16, boxY - 1, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff9e6';
    ctx.font = '900 13px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(sp.name + '  ·  ' + sp.badge, plateX + 27, boxY + 4);

    // 本文タイプライター（見やすい行間＋ドロップシャドウ）
    var visible = fullLine.slice(0, chars);
    ctx.textAlign = 'left';
    ctx.font = '700 15px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    var lines = wrapLines(ctx, visible, boxW - 44);
    for (var li = 0; li < lines.length; li++) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillText(lines[li], boxX + 23, boxY + 44 + li * 25);
      ctx.fillStyle = '#f6fbff';
      ctx.fillText(lines[li], boxX + 22, boxY + 43 + li * 25);
    }

    if (beat.showStats && saveData) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe588';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillText('BEST ' + (saveData.highScore || 0).toLocaleString() + '  ·  VS ' + (saveData.vsWins || 0) + '勝  ·  TRIAL ' + (saveData.trialBest || 0).toLocaleString(), w * 0.5, boxY + boxH - 32);
    }

    // 跳ねる黄金カーソル ◆
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe588';
    ctx.font = '900 12px system-ui, sans-serif';
    var bobCur = typing ? 0 : Math.sin(time * 7) * 2.5;
    ctx.fillText(typing ? 'TAP 全文' : '◆ つぎへ', boxX + boxW - 18, boxY + boxH - 14 + bobCur);
    ctx.restore();
  }

  // ===== 月図鑑（6キャラ鑑賞＋タップで喋る＋実績バッジ） =====
  var ZUKAN_CAST = [
    { id: 'koro',   desc: '師匠の真鍮ゴーグルを受け継ぐ整備士モモンガ。8コマとことこ歩き＆銀玉お返しシュートが自慢！', quotes: ['止まった月時計、ぼくの銀玉と翼でもう一回まわしてみせるよ！', '上段の『月穴』に2回ロックするとマルチボールフィーバーだ！'] },
    { id: 'pin',    desc: 'ランタンを揺らして狙い目を照らす灯火ホタル。困ったときの頼れる案内役。', quotes: ['フリッパーの間のセンターバンパーが3回守ってくれるから安心して狙って！', '上段のM・O・Nランプを全部点けると倍率アップ＆シールド全回復だよ！'] },
    { id: 'luno',   desc: '三日月冠を戴く誇り高き月鳥ライバル。かつて時計塔を守っていた実力者。', quotes: ['ふん、俺の三日月リングをくぐれるなら一人前と認めてやる。', '右上のミステリー穴に左フリッパー先端で狙い撃て！'] },
    { id: 'tobari', desc: '月の聖域を守る黒曜石の門番。時を止めることで誰も傷つかない夜を守ろうとしていた。', quotes: ['前に進む覚悟があるなら、我がパドルを5ゴール貫いてみよ。', 'お主の一打、確かに未来へ響いている。'] },
    { id: 'komari', desc: '光が消える寂しさから空を凍らせていた氷風の精霊。風に乗れば強力な味方に！', quotes: ['ふふっ、私の氷風に逆らわず翼で乗れるかな？', '……あたたかい銀玉、なんだか悪くないかもね♪'] },
    { id: 'yakumo', desc: '満月を失う悲しみを恐れて日食を起こした月王。3つに割れた冠の奥に光る核が弱点！', quotes: ['欠けてもなお光を繋ぐというのか……見せてみよ。', '24の月輪が揃うとき、夜空の時計は再び動き出す。'] }
  ];

  // ===== レアアイテム図鑑（コモン / レア / スーパーレア / 月の秘宝） =====
  var TREASURE_ITEMS = [
    { id: 'rabbit_bell',    name: '月うさぎの鈴',     rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '🔔' },
    { id: 'stardust_jar',   name: '星くずの小瓶',     rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '✦' },
    { id: 'brass_gear',     name: '真鍮の歯車',       rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '⚙' },
    { id: 'crescent_mark',  name: '三日月のしおり',   rarity: 'common', label: 'コモン',       col: '#9fe2ff', icon: '☽' },
    { id: 'meteor_feather', name: '流れ星の羽根',     rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '🪶' },
    { id: 'silver_watch',   name: '銀色の懐中時計',   rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '⏱' },
    { id: 'firefly_lamp',   name: 'ホタルのランタン', rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '🏮' },
    { id: 'moon_compass',   name: '月光のコンパス',   rarity: 'rare',   label: 'レア',         col: '#7affc8', icon: '🧭' },
    { id: 'star_orrery',    name: '星詠みの天球儀',   rarity: 'sr',     label: 'スーパーレア', col: '#ffd866', icon: '🪐' },
    { id: 'ice_crystal',    name: '氷風の結晶',       rarity: 'sr',     label: 'スーパーレア', col: '#ffd866', icon: '❄' },
    { id: 'gold_quill',     name: '黄金の羽根ペン',   rarity: 'sr',     label: 'スーパーレア', col: '#ffd866', icon: '✒' },
    { id: 'master_goggles', name: '師匠のゴーグル',   rarity: 'relic',  label: '月の秘宝',     col: '#ff82c8', icon: '🥽' }
  ];

  function getItemById(id) {
    for (var i = 0; i < TREASURE_ITEMS.length; i++) if (TREASURE_ITEMS[i].id === id) return TREASURE_ITEMS[i];
    return TREASURE_ITEMS[0];
  }

  function registerItems(saveData, itemList) {
    if (!saveData) return [];
    if (!saveData.items || typeof saveData.items !== 'object') saveData.items = {};
    var newlyAdded = [];
    var arr = itemList || [];
    for (var i = 0; i < arr.length; i++) {
      var id = typeof arr[i] === 'string' ? arr[i] : (arr[i] && arr[i].id);
      if (!id) continue;
      var prev = saveData.items[id] || 0;
      saveData.items[id] = prev + 1;
      if (prev === 0) newlyAdded.push(id);
    }
    return newlyAdded;
  }

  function getCollectionStats(saveData) {
    var ownedMap = (saveData && saveData.items) || {};
    var owned = 0;
    var relicCount = 0;
    for (var i = 0; i < TREASURE_ITEMS.length; i++) {
      var it = TREASURE_ITEMS[i];
      if ((ownedMap[it.id] || 0) > 0) {
        owned++;
        if (it.rarity === 'relic') relicCount++;
      }
    }
    var total = TREASURE_ITEMS.length;
    return { owned: owned, total: total, rate: Math.round((owned / Math.max(1, total)) * 100), relicCount: relicCount };
  }

  function getBadges(saveData) {
    var d = saveData || defaultSave();
    var col = getCollectionStats(d);
    return [
      { id: 'first',   label: '初クリア',   ok: (d.clearedCount || 0) >= 1 },
      { id: 'vs',      label: 'VS初勝利',   ok: (d.vsWins || 0) >= 1 },
      { id: 'crit',    label: 'ジャスト5回', ok: (d.perfectFlips || 0) >= 5 },
      { id: 'trial',   label: 'TRIAL 5000', ok: (d.trialBest || 0) >= 5000 },
      { id: 'worlds',  label: 'お宝4種収集', ok: col.owned >= 4 || (d.clearedCount || 0) >= 12 },
      { id: 'ending',  label: '月の秘宝獲得', ok: col.relicCount >= 1 || !!d.endingSeen }
    ];
  }

  function renderZukan(ctx, w, h, zukanState, time, saveData) {
    if (!ctx || !zukanState) return;
    var idx = ((zukanState.idx || 0) % ZUKAN_CAST.length + ZUKAN_CAST.length) % ZUKAN_CAST.length;
    var item = ZUKAN_CAST[idx];
    var sp = SPEAKERS[item.id] || SPEAKERS.koro;
    var talkTimer = zukanState.talkTimer || 0;
    var talking = talkTimer > 0;
    var colStats = getCollectionStats(saveData);
    var ownedMap = (saveData && saveData.items) || {};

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
    var sc = Math.max(0.9, Math.min(1.38, Math.min(w, h) / 370));
    var cy = h * 0.31;
    var spG = ctx.createRadialGradient(w * 0.5, cy, 12, w * 0.5, cy, 145 * sc);
    spG.addColorStop(0, sp.col + '42'); spG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spG; ctx.beginPath(); ctx.arc(w * 0.5, cy, 145 * sc, 0, Math.PI * 2); ctx.fill();

    // キャラを大きく中央描画
    var koroPoseSeq = ['walk', 0, 14, 2, 3, 'spin'];
    var koroPoseLabels = ['8コマとことこ歩き!', '正面', '背面・三日月尻尾', 'ズサーッ!', 'お返し!!', '360°必殺スピン'];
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
    ctx.fillText(zHint, w * 0.5, Math.max(32, h * 0.065));

    // プロフィール＆セリフ＋お宝コレクション収集率カード
    var boxW = Math.min(w - 28, 460), boxH = 228;
    var boxX = (w - boxW) * 0.5, boxY = h - boxH - Math.max(78, h * 0.115);
    roundRect(ctx, boxX, boxY, boxW, boxH, 18);
    ctx.fillStyle = 'rgba(8, 16, 40, 0.94)'; ctx.fill();
    ctx.strokeStyle = sp.col; ctx.lineWidth = 1.6; ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = sp.col;
    ctx.font = '900 16px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(sp.name + '  —  ' + sp.badge, w * 0.5, boxY + 24);

    var textShow = talking ? ('「' + item.quotes[(zukanState.quoteIdx || 0) % item.quotes.length] + '」') : item.desc;
    ctx.fillStyle = talking ? '#ffe999' : '#e6f6ff';
    ctx.font = '700 12px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    var lines = wrapLines(ctx, textShow, boxW - 32);
    for (var li = 0; li < Math.min(2, lines.length); li++) ctx.fillText(lines[li], w * 0.5, boxY + 46 + li * 18);

    // お宝コレクション収集率バー＆12種ドット
    var colY = boxY + 86;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe588';
    ctx.font = '900 11px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText('✦ 月のお宝コレクション  ' + colStats.owned + ' / ' + colStats.total + ' (' + colStats.rate + '%)', boxX + 14, colY);
    var slotW = (boxW - 28 - 11 * 4) / 12;
    for (var ti = 0; ti < TREASURE_ITEMS.length; ti++) {
      var tr = TREASURE_ITEMS[ti];
      var hasIt = (ownedMap[tr.id] || 0) > 0;
      var tx = boxX + 14 + ti * (slotW + 4);
      var ty = colY + 8;
      roundRect(ctx, tx, ty, slotW, 24, 6);
      ctx.fillStyle = hasIt ? (tr.col + '36') : 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = hasIt ? tr.col : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = hasIt ? 1.4 : 0.9;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = hasIt ? '#ffffff' : 'rgba(255,255,255,0.28)';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillText(hasIt ? tr.icon : '?', tx + slotW * 0.5, ty + 16);
    }
    // 最新の所持アイテム名またはヒント
    var latestName = '宝箱を開けてレアなお宝を集めよう！';
    for (var ln = TREASURE_ITEMS.length - 1; ln >= 0; ln--) {
      if ((ownedMap[TREASURE_ITEMS[ln].id] || 0) > 0) {
        latestName = '獲得済み最高ランク：' + TREASURE_ITEMS[ln].icon + ' ' + TREASURE_ITEMS[ln].name + ' [' + TREASURE_ITEMS[ln].label + ']';
        break;
      }
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bfe8ff';
    ctx.font = '700 10.5px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(latestName, w * 0.5, colY + 46);

    // 実績バッジ6種
    var badges = getBadges(saveData);
    var bw = (boxW - 36) / 3;
    for (var bi = 0; bi < badges.length; bi++) {
      var bx = boxX + 12 + (bi % 3) * (bw + 6);
      var by = boxY + 158 + Math.floor(bi / 3) * 30;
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
    TREASURE_ITEMS: TREASURE_ITEMS,
    getItemById: getItemById,
    registerItems: registerItems,
    getCollectionStats: getCollectionStats,
    getBadges: getBadges,
    getSceneForStage: getSceneForStage,
    createSaveStore: createSaveStore,
    createCutscenePlayer: createCutscenePlayer,
    renderCutscene: renderCutscene,
    renderZukan: renderZukan
  };
}));
