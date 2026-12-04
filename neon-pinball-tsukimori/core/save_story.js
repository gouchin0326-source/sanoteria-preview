(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonTsukimoriStory = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // つきもり — 端末内オートセーブ（通信ゼロ・カメラ画像保存ゼロ）＆OP〜幕間〜エンディング演出モジュール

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

  // 最小限の詩的キャプション＋動くコードキャラによるOP・幕間・エンディング脚本（合計2KB未満！）
  var SCENES = {
    prologue: [
      { dur: 3.4, actor: 'koro_pin', title: 'PROLOGUE', line: '砕けた24の月光を追って、コロは夜空へ飛び立つ。', mood: 'happy' },
      { dur: 3.2, actor: 'koro_luno', title: 'RIVAL', line: '月鳥ルノが翼を広げ、銀玉の競演が始まる。', mood: 'glide' }
    ],
    ch1: [
      { dur: 3.2, actor: 'koro_komari', title: 'CHAPTER II', line: '氷の風と星々の軌道が、旅路を揺らす。', mood: 'flick' }
    ],
    ch2: [
      { dur: 3.2, actor: 'koro_yakumo', title: 'FINAL CHAPTER', line: '日食の冠・ヤクモが最上段で待ち受ける。', mood: 'kick' }
    ],
    ending: [
      { dur: 4.0, actor: 'ending_moon', title: 'MOON RESTORED', line: '24の月世界が再びひとつに輝き始めた。', mood: 'fever' },
      { dur: 5.0, actor: 'ending_fin', title: 'THANK YOU FOR PLAYING', line: 'TSUKIMORI PINBALL — 旅はいつでも、つづきから。', mood: 'proud' }
    ]
  };

  function getSceneForStage(stageIdx) {
    if (stageIdx === 0) return 'prologue';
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

  // カットシーン演出を2Dオーバーレイ上へ描画（コードキャラ＋星空の月光演出）
  function renderCutscene(ctx, w, h, cs, RabbitMod, time, saveData) {
    if (!ctx || !cs || !cs.beat) return;
    var beat = cs.beat;
    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 22, 0.72)';
    ctx.fillRect(0, 0, w, h);

    // 背景の満月＆星粒
    var mx = w * 0.5, my = h * 0.36;
    var isEnd = cs.key === 'ending';
    var mg = ctx.createRadialGradient(mx, my, 10, mx, my, isEnd ? 150 : 95);
    mg.addColorStop(0, isEnd ? 'rgba(255, 236, 150, 0.92)' : 'rgba(130, 225, 255, 0.55)');
    mg.addColorStop(0.55, isEnd ? 'rgba(255, 196, 72, 0.28)' : 'rgba(72, 140, 255, 0.16)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(mx, my, isEnd ? 150 : 95, 0, Math.PI * 2); ctx.fill();

    // 盤面のコードキャラをアップで登場させる！
    if (RabbitMod && RabbitMod.drawRabbit) {
      var mockProj = function (tx, ty, tz) {
        return { x: w * 0.5 + tx * 28, y: h * 0.42 - ty * 16 + tz * 6, s: 44 };
      };
      var demoKoro = {
        x: isEnd ? 0 : -1.6, z: 0, vx: Math.sin(time * 2) * 2.5, vz: 0,
        alt: 1.0 + Math.sin(time * 4) * 0.3, bank: Math.sin(time * 2) * 0.14,
        hop: isEnd ? Math.abs(Math.sin(time * 5)) * 0.5 : 0,
        runPhase: time * 10, mood: beat.mood || 'happy', gait: 'glide',
        rank: isEnd ? 2 : 1, ability: 'none', flickFlash: isEnd ? Math.abs(Math.sin(time * 3)) : 0
      };
      RabbitMod.drawRabbit(ctx, demoKoro, mockProj, time, isEnd ? 1 : 0, isEnd, { railCol: [0.35, 0.92, 1], moonCol: [1, 0.88, 0.48] });
      if (RabbitMod.drawCast) {
        var demoCast = {
          pin:    { phase: 'action', x: 1.8, z: -1.4, tx: 0.2, tz: -0.4 },
          luno:   { phase: beat.actor === 'koro_luno' || isEnd ? 'action' : 'idle', x: 2.2, z: -0.6, r: 1.5, flash: 0.4 },
          komari: { phase: 'action', x: 2.0, z: -0.8, dir: 1 },
          yakumo: { phase: 'action', open: true }
        };
        if (beat.actor === 'koro_yakumo' && RabbitMod.drawRivalBoss) {
          RabbitMod.drawRivalBoss(ctx, { active: true, isBoss: true, paddleX: 1.8, paddleZ: -0.5, goalFlash: 0 }, { pattern: 2 }, mockProj, time, demoCast);
        } else {
          RabbitMod.drawCast(ctx, demoCast, { mode: beat.actor === 'koro_komari' ? 'wind_storm' : 'citadel' }, mockProj, time);
        }
      }
    }

    // 詩的キャプション＋エンディング時は戦績カード
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe27a';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillText(beat.title, w * 0.5, h * 0.65);
    ctx.fillStyle = '#f0f8ff';
    ctx.font = '700 16px -apple-system, "Hiragino Sans", system-ui, sans-serif';
    ctx.fillText(beat.line, w * 0.5, h * 0.71);

    if (beat.actor === 'ending_fin' && saveData) {
      ctx.fillStyle = 'rgba(190, 240, 255, 0.86)';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('BEST ' + (saveData.highScore || 0).toLocaleString() + '  ·  VS WINS ' + (saveData.vsWins || 0) + '  ·  TRIAL ' + (saveData.trialBest || 0).toLocaleString(), w * 0.5, h * 0.78);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('TAP ▸', w * 0.5, h * 0.88);
    ctx.restore();
  }

  return {
    SAVE_KEY: SAVE_KEY,
    SCENES: SCENES,
    getSceneForStage: getSceneForStage,
    createSaveStore: createSaveStore,
    createCutscenePlayer: createCutscenePlayer,
    renderCutscene: renderCutscene
  };
}));
