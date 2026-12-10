(function () {
  'use strict';

  var glCanvas = document.getElementById('glCanvas');
  var fxCanvas = document.getElementById('fxCanvas');
  var scoreVal = document.getElementById('scoreVal');
  var bestVal = document.getElementById('bestVal');
  var ballDots = document.getElementById('ballDots');
  var themeTag = document.getElementById('themeTag');
  var banner = document.getElementById('banner');
  var bannerTitle = document.getElementById('bannerTitle');
  var bannerSub = document.getElementById('bannerSub');

  var btnShelf = document.getElementById('btnShelf');
  var btnSettings = document.getElementById('btnSettings');
  var btnAudio = document.getElementById('btnAudio');
  var btnTrack = document.getElementById('btnTrack');
  var mascotCheer = document.getElementById('mascotCheer');
  var cheerText = document.getElementById('cheerText');
  var cheerTimer = 0;
  function showMascotCheer(msg, dur) {
    if (!mascotCheer || !cheerText) return;
    cheerText.textContent = msg;
    mascotCheer.classList.add('show');
    cheerTimer = dur || 1.8;
  }
  var btnShelfPrev = document.getElementById('btnShelfPrev');
  var btnShelfBack = document.getElementById('btnShelfBack');
  var btnShelfNext = document.getElementById('btnShelfNext');

  var btnArts = document.getElementById('btnArts');
  var settingsModal = document.getElementById('settingsModal');
  var gearBar = document.getElementById('gearBar');
  var gearChoices = document.getElementById('gearChoices');
  var missionBox = document.getElementById('missionBox');
  var dailyBox = document.getElementById('dailyBox');
  var hofBox = document.getElementById('hofBox');
  var missionToast = document.getElementById('missionToast');
  var setTableSwitch = document.getElementById('setTableSwitch');
  var setGameMode = document.getElementById('setGameMode');
  var setBallSpeed = document.getElementById('setBallSpeed');
  var setCamMode = document.getElementById('setCamMode');
  var setMoonArt = document.getElementById('setMoonArt');
  var setBallSkin = document.getElementById('setBallSkin');
  var setFaceCtrl = document.getElementById('setFaceCtrl');
  var setTiltCtrl = document.getElementById('setTiltCtrl');
  var setRecalibrate = document.getElementById('setRecalibrate');
  var btnLobbyFace = document.getElementById('btnLobbyFace');
  var btnLobbyTilt = document.getElementById('btnLobbyTilt');
  var motionFace = (window.TsukimoriMotionFaceInput && window.TsukimoriMotionFaceInput.createMotionFaceController)
    ? window.TsukimoriMotionFaceInput.createMotionFaceController() : null;
  var setOneHand = document.getElementById('setOneHand');
  var setQuality = document.getElementById('setQuality');
  var setSound = document.getElementById('setSound');
  var setHaptics = document.getElementById('setHaptics');
  var setRestart = document.getElementById('setRestart');
  var setClear = document.getElementById('setClear');
  var setClose = document.getElementById('setClose');
  var toastTimer = 0;
  var isPaused = false;
  var bgAudioWasOn = false;
  var selectedArtIdx = 0;
  var activeTableIdx = -1;
  var gameMode = 3; // 0:クラシック3球 / 1:2分ブリッツ / 2:ボスラッシュ / 3:🌟4世界連続突破ラン
  var blitzTimer = 120.0;
  var camMode = 0; // 0:全体固定 / 1:ダイナミック追従 / 2:ローアングル迫力
  var pendingTourCarry = null;
  var pendingTourWarp = false;
  var chronoHold = false;
  var MODE_NAMES = ['👑 クラシック（3球）', '⏱ 2分間ブリッツ（無限球）', '⚔ ボスラッシュ（即ボス戦）', '🌟 4世界突破ラン（連続ワープ＆ビルド）'];
  var MODE_NAMES_EN = ['👑 Classic (3 Balls)', '⏱ 2-Min Blitz (Unlimited)', '⚔ Boss Rush (Instant Boss)', '🌟 4-World Grand Tour (Warp & Builds)'];
  var CAM_NAMES = ['全体固定', 'ダイナミック追従', 'ローアングル迫力'];
  var TABLE_LIST = [
    {
      id: 'clockwork_workshop', label: '1号台 月時計の工房', enLabel: 'Table 01 · Clockwork Moon',
      desc: '12時間月時計・3段階城門・守護者ボス＆月光キャノン', enDesc: '12h Moon Clock · 3-Stage Gate · Guardian Boss & Moon Cannon',
      cheer: '⚙ 月時計の工房!', enCheer: '⚙ Clockwork Workshop!',
      modSrc: './game/tables/clockwork_workshop.js', modKey: 'TsukimoriTableClockwork',
      shaderSrc: './gl/shader_table_clockwork.js', shaderKey: 'TsukimoriShaderClockwork',
      pf: './assets/playfield_art.webp', bb: './assets/backbox_art.webp', track: 0, unlockSkin: null
    },
    {
      id: 'abyss_nautilus', label: '2号台 深海潜水艦 アビス・ノーチラス', enLabel: 'Table 02 · Abyss Nautilus',
      desc: '水圧ガラス管リフト・ソナー探査・3連魚雷＆クラーケン', enDesc: 'Hydro-Lift Tube · Sonar Ping · Torpedo Cannon & Kraken Boss',
      cheer: '⚓ 深海へ潜航!!', enCheer: '⚓ Dive into the Abyss!!',
      modSrc: './game/tables/abyss_nautilus.js', modKey: 'TsukimoriTableAbyss',
      shaderSrc: './gl/shader_table_abyss.js', shaderKey: 'TsukimoriShaderAbyss',
      pf: './assets/abyss_playfield.webp', bb: './assets/abyss_backbox.webp', track: 6, unlockSkin: 'aqua_orb'
    },
    {
      id: 'sakura_castle', label: '3号台 夜桜からくり城 月影天守', enLabel: 'Table 03 · Sakura Castle',
      desc: 'どんでん返しワープ・金手裏剣・3連提灯＆巨大和太鼓', enDesc: 'Secret Warp · Golden Shuriken · 3 Lanterns & Giant Taiko Boss',
      cheer: '🌸 夜桜天守へ!!', enCheer: '🌸 Sakura Keep Awaits!!',
      modSrc: './game/tables/sakura_castle.js', modKey: 'TsukimoriTableSakura',
      shaderSrc: './gl/shader_table_sakura.js', shaderKey: 'TsukimoriShaderSakura',
      pf: './assets/sakura_playfield.webp', bb: './assets/sakura_backbox.webp', track: 7, unlockSkin: 'sakura_crystal'
    },
    {
      id: 'sky_astrolabe', label: '4号台 天空の星時計 スカイ・アストロラーベ', enLabel: 'Table 04 · Sky Astrolabe',
      desc: '上昇気流・回転星環・3連星灯台＆飛空艇アルカディア号', enDesc: 'Updraft Tunnel · Astrolabe Ring · Star Cannon & Arcadia Boss',
      cheer: '✨ 天空へ出航!!', enCheer: '✨ Set Sail for the Stars!!',
      modSrc: './game/tables/sky_astrolabe.js', modKey: 'TsukimoriTableSky',
      shaderSrc: './gl/shader_table_sky.js', shaderKey: 'TsukimoriShaderSky',
      pf: './assets/sky_playfield.webp', bb: './assets/sky_backbox.webp', track: 8, unlockSkin: 'star_astrolabe'
    }
  ];

  var loadedScriptMap = {};
  function loadScriptOnce(src, done) {
    if (loadedScriptMap[src] === true) { done(); return; }
    if (Array.isArray(loadedScriptMap[src])) { loadedScriptMap[src].push(done); return; }
    loadedScriptMap[src] = [done];
    var s = document.createElement('script');
    s.src = src;
    s.async = true;
    var finish = function () {
      var q = loadedScriptMap[src];
      loadedScriptMap[src] = true;
      if (Array.isArray(q)) { for (var i = 0; i < q.length; i++) q[i](); }
    };
    s.onload = finish;
    s.onerror = finish;
    document.head.appendChild(s);
  }
  function loadTableScripts(tInfo, done) {
    var needMod = !window[tInfo.modKey];
    var needSh = !window[tInfo.shaderKey];
    var left = (needMod ? 1 : 0) + (needSh ? 1 : 0);
    if (left === 0) {
      tInfo.mod = window[tInfo.modKey];
      tInfo.shader = window[tInfo.shaderKey];
      done();
      return;
    }
    var onOne = function () {
      left--;
      if (left <= 0) {
        tInfo.mod = window[tInfo.modKey];
        tInfo.shader = window[tInfo.shaderKey];
        done();
      }
    };
    if (needMod) loadScriptOnce(tInfo.modSrc, onOne);
    if (needSh) loadScriptOnce(tInfo.shaderSrc, onOne);
  }

  function showMissionToast(msg, dur) {
    if (!missionToast) return;
    missionToast.textContent = msg;
    missionToast.classList.add('show');
    toastTimer = dur || 2.4;
  }

  var saveMod = window.TsukimoriCraftSave;
  var regMod = window.TsukimoriTableRegistry;
  var TABLE_ID = TABLE_LIST[0].id;
  var saveStore = saveMod ? saveMod.createSaveStore() : null;
  var saveData = saveStore ? saveStore.load() : { highScore: 0, bestShards: 0, totalShards: 0, altarHits: 0, cabinetTheme: 0, ballSkin: 0, unlockedSkins: { chrome: true, ceramic: true }, tables: {}, daily: { dateKey: '', done: {}, stamps: 0 }, hallOfFame: { plays: 0, maxCombo: 0, wizards: 0, liveCatches: 0 }, items: {}, settings: { sound: true, haptics: true, oneHandMode: false, ecoQuality: false, lang: 'ja' } };
  if (!saveData.settings) saveData.settings = {};
  var lang = saveData.settings.lang === 'en' ? 'en' : 'ja';
  var ballSpeedMode = saveData.settings.ballSpeed ? 1 : 0;
  var tracker = regMod ? regMod.createSessionTracker(TABLE_ID, saveData) : null;

  var pinball = null;
  var renderer = null;
  var rendererTableId = '';
  var fx = window.TsukimoriCraftFX ? window.TsukimoriCraftFX.createFX(fxCanvas) : null;
  var audio = window.TsukimoriCraftAudio.createAudio();

  function ensureRenderer(tInfo) {
    if (renderer) return renderer;
    try {
      if (window.NeonPinballRenderer) {
        var opts = tInfo ? {
          tableChunk: tInfo.shader || null,
          pfUrl: tInfo.pf,
          bbUrl: tInfo.bb,
          palettes: (tInfo.mod && tInfo.mod.PALETTES) ? tInfo.mod.PALETTES : null
        } : null;
        renderer = window.NeonPinballRenderer.createRenderer(glCanvas, window.NeonPinballShaders, opts);
        if (renderer) {
          rendererTableId = tInfo ? tInfo.id : TABLE_LIST[0].id;
          if (renderer.setQuality && saveData.settings && saveData.settings.ecoQuality) renderer.setQuality(true);
          renderer.resize(window.innerWidth, window.innerHeight);
        }
      }
    } catch (err) {
      renderer = null;
      if (typeof console !== 'undefined' && console.warn) console.warn('WebGL2 init fallback:', err);
    }
    return renderer;
  }

  // ★[C05/C06] 起動時はコア9本のみで即ロビー表示（各台の物理・3D彫刻JSは選択時に動的ロード）
  var screenMode = 'lobby';
  var lobbyTableIdx = 0;
  var shelfReturnMode = 'play';
  var shelfState = { open: false, idx: 0 };
  var bannerTimer = 0;
  var keys = { left: false, right: false, plunge: false };
  var activePointers = new Map();
  var pendingLaunch = false;
  var pendingNudgeX = 0;

  function persistSave() {
    if (pinball && pinball.state) {
      if (pinball.state.highScore > saveData.highScore) saveData.highScore = pinball.state.highScore;
      if (pinball.state.table && pinball.state.table.shards > (saveData.bestShards || 0)) saveData.bestShards = pinball.state.table.shards;
    }
    if (saveStore) saveData = saveStore.save(saveData);
  }
  function haptic(kind) {
    if (!navigator.vibrate || (saveData.settings && saveData.settings.haptics === false)) return;
    try { navigator.vibrate(kind === 'heavy' ? [30, 28, 56] : (kind === 'jackpot' ? [22, 22, 40] : 12)); } catch (_) {}
  }
  function ensureAudio() {
    if (saveData.settings && saveData.settings.sound !== false && !audio.isEnabled()) {
      audio.enable();
      if (btnAudio) btnAudio.classList.add('on');
    }
  }
  function getThemeLabel() {
    var idx = (pinball && pinball.state && pinball.state.table) ? (pinball.state.table.cabinetTheme || 0) : 0;
    return window.TsukimoriCraftTableArt ? window.TsukimoriCraftTableArt.getTheme(idx).label : '月時計・真鍮';
  }
  function showBanner(title, sub, dur, clickable) {
    bannerTitle.textContent = title || ''; bannerSub.textContent = sub || '';
    banner.classList.toggle('clickable', !!clickable); banner.classList.add('show');
    bannerTimer = dur > 0 ? dur : 0;
  }
  function hideBanner() { banner.classList.remove('show', 'clickable'); bannerTimer = 0; }
  function starsStr(n) { return (n >= 1 ? '★' : '☆') + (n >= 2 ? '★' : '☆') + (n >= 3 ? '★' : '☆'); }

  function syncArtsButton() {
    if (!btnArts) return;
    var pct = pinball ? Math.floor(pinball.state.artsCharge || 0) : 0;
    btnArts.textContent = pct >= 100 ? '⚡MAX' : ('⚡' + pct + '%');
    btnArts.classList.toggle('on', pct >= 100);
  }

  // ★v13.0 ゲームを一切止めない「ノンストップ・タップ選択ギアバー」
  function openGearSelect() {
    if (!pinball || !gearBar || !gearChoices || !regMod || !regMod.rollGearChoices) return;
    var picks = regMod.rollGearChoices(pinball.state.gears);
    pinball.state.ballSaveTimer = Math.max(pinball.state.ballSaveTimer || 0, 6.0);
    gearChoices.innerHTML = '';
    for (var gi = 0; gi < picks.length; gi++) {
      (function (gItem) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill on';
        btn.style.flex = '1';
        btn.style.minHeight = '48px';
        btn.style.padding = '4px 6px';
        btn.style.borderRadius = '12px';
        btn.style.fontSize = '11px';
        btn.style.lineHeight = '1.2';
        btn.textContent = gItem.icon + ' ' + gItem.name;
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (pinball.addGearMod) pinball.addGearMod(gItem.id);
          gearBar.style.display = 'none';
          if (audio.playGearPick) audio.playGearPick(); else audio.playSkillShot();
          haptic('jackpot');
          showMascotCheer(lang === 'en' ? '⚙ Upgraded!!' : '⚙ 強化完了!!', 2.0);
          showMissionToast('⚙ ' + gItem.icon + ' ' + gItem.name + '（' + gItem.desc + '）', 2.6);
        });
        gearChoices.appendChild(btn);
      })(picks[gi]);
    }
    gearBar.style.display = 'flex';
  }

  function syncTitleMeta() {}
  function syncSettingsUI() {
    var s = saveData.settings || {};
    var isEn = lang === 'en';
    var curT = TABLE_LIST[activeTableIdx >= 0 ? activeTableIdx : lobbyTableIdx] || TABLE_LIST[0];
    setSound.textContent = (isEn ? 'Sound: ' : 'サウンド：') + (s.sound === false ? 'OFF' : 'ON');
    setHaptics.textContent = (isEn ? 'Haptics: ' : 'バイブ振動：') + (s.haptics === false ? 'OFF' : 'ON');
    if (setOneHand) setOneHand.textContent = (isEn ? 'One-Hand Mode: ' : '片手快適モード：') + (s.oneHandMode ? 'ON' : 'OFF');
    var fOn = !!(motionFace && motionFace.isFaceEnabled());
    var tOn = !!(motionFace && motionFace.isTiltEnabled());
    if (setFaceCtrl) setFaceCtrl.textContent = (isEn ? '🙂 Face Control (Micro-Motion): ' : '🙂 顔操作（最小モーション）：') + (fOn ? 'ON' : 'OFF');
    if (setTiltCtrl) setTiltCtrl.textContent = (isEn ? '📱 Phone Tilt Control: ' : '📱 スマホ傾き操作：') + (tOn ? 'ON' : 'OFF');
    if (btnLobbyFace) {
      btnLobbyFace.textContent = (isEn ? '🙂 Face:' : '🙂 顔操作:') + (fOn ? 'ON' : 'OFF');
      btnLobbyFace.classList.toggle('selected', fOn);
    }
    if (btnLobbyTilt) {
      btnLobbyTilt.textContent = (isEn ? '📱 Tilt:' : '📱 傾き操作:') + (tOn ? 'ON' : 'OFF');
      btnLobbyTilt.classList.toggle('selected', tOn);
    }
    if (setQuality) setQuality.textContent = (isEn ? 'Quality: ' : '画質：') + (s.ecoQuality ? (isEn ? '🔋 Eco Fast' : '🔋 軽量エコ（省電力）') : (isEn ? '✨ Ultra PBR' : '✨ 最高品質'));
    if (setTableSwitch) setTableSwitch.textContent = '🏛 ' + (isEn ? 'Table: ' + curT.enLabel + ' ⇄' : 'プレイ台：' + curT.label + ' ⇄ 切替');
    if (setGameMode) setGameMode.textContent = (isEn ? 'Mode: ' + MODE_NAMES_EN[gameMode] : 'モード：' + MODE_NAMES[gameMode]);
    if (setBallSpeed) setBallSpeed.textContent = (isEn ? 'Ball Speed: ' : '玉の速さ：') + (ballSpeedMode === 1 ? (isEn ? '⚡ High Speed' : '⚡ ハイスピード') : (isEn ? '⚪ Normal' : '⚪ 通常'));
    if (setCamMode) setCamMode.textContent = (isEn ? 'Camera: ' : 'カメラ視点：') + CAM_NAMES[camMode];
    if (setMoonArt && regMod && regMod.MOON_ARTS) {
      var ma = regMod.MOON_ARTS[selectedArtIdx] || regMod.MOON_ARTS[0];
      setMoonArt.textContent = (isEn ? 'Moon Art: ' : '必殺スキル：') + ma.icon + ' ' + ma.name;
    }
    if (setBallSkin && regMod) {
      var curSk = regMod.BALL_SKINS[saveData.ballSkin || 0] || regMod.BALL_SKINS[0];
      var unl = 0;
      for (var si = 0; si < regMod.BALL_SKINS.length; si++) if (regMod.isSkinUnlocked(saveData, si)) unl++;
      setBallSkin.textContent = (isEn ? 'Ball: ' : 'ボール：') + curSk.icon + ' ' + (isEn && curSk.enName ? curSk.enName : curSk.name) + ' (' + unl + '/' + regMod.BALL_SKINS.length + ')';
    }
    if (tracker) {
      var sum = tracker.getSummary();
      if (missionBox) {
        var mh = '<div class="mission-head"><span>✦ ' + (isEn ? 'Missions' : '工房ミッション') + ' (' + sum.done + '/' + sum.total + ')</span><span>' + starsStr(sum.stars) + '</span></div>';
        for (var mi = 0; mi < sum.missions.length; mi++) {
          var m = sum.missions[mi];
          mh += '<div class="mission-item' + (m.done ? ' done' : '') + '"><span>' + (m.done ? '✓ ' : '○ ') + m.icon + ' ' + m.title + '</span><span>+' + m.reward + '✦</span></div>';
        }
        missionBox.innerHTML = mh;
      }
      if (dailyBox && sum.daily) {
        var dh = '<div class="mission-head"><span>📅 ' + (isEn ? 'Daily' : 'デイリーお題') + ' (' + sum.daily.done + '/' + sum.daily.total + ')</span><span>👑×' + sum.daily.stamps + '</span></div>';
        for (var di = 0; di < sum.daily.items.length; di++) {
          var dm = sum.daily.items[di];
          dh += '<div class="mission-item' + (dm.done ? ' done' : '') + '"><span>' + (dm.done ? '✓ ' : '○ ') + dm.icon + ' ' + dm.title + '</span><span>+' + dm.reward + '✦</span></div>';
        }
        dailyBox.innerHTML = dh;
      }
      if (hofBox && sum.hallOfFame) {
        var hf = sum.hallOfFame;
        hofBox.innerHTML = '<div class="mission-head"><span>🏛 ' + (isEn ? 'Hall of Fame' : '工房殿堂レコード') + '</span><span>' + (hf.bestTitle || '⚙ 見習い職人') + '</span></div>' +
          '<div class="mission-item"><span>BEST ✦' + (saveData.bestShards || 0).toLocaleString() + '</span><span>MAX COMBO ' + (hf.maxCombo || 0) + '</span></div>' +
          '<div class="mission-item"><span>WIZARD ' + (hf.wizards || 0) + ' · CATCH ' + (hf.liveCatches || 0) + '</span><span>PLAYS ' + (hf.plays || 0) + '</span></div>';
      }
    }
  }
  function syncHUD() {
    if (!pinball) return;
    var tb = pinball.state.table;
    var pts = pinball.state.score || 0;
    var shards = tb ? (tb.shards || 0) : 0;
    var col = saveMod ? saveMod.getCollectionStats(saveData) : { owned: 0, total: 12 };
    var stars = tracker ? tracker.getSummary().stars : 0;
    scoreVal.textContent = pts.toLocaleString();
    var modeTag = (ballSpeedMode === 1 ? '⚡FAST · ' : '') + (gameMode === 1 ? ('⏱ ' + Math.ceil(blitzTimer) + 's · ') : (gameMode === 2 ? '⚔ BOSS · ' : ''));
    bestVal.textContent = modeTag + '✦' + shards.toLocaleString() + ' · ' + starsStr(stars) + ' · ' + (lang === 'en' ? 'Relics ' : 'お宝 ') + col.owned + '/' + col.total;
    var maxDots = Math.max(3, pinball.state.ballsLeft);
    var html = '';
    for (var i = 0; i < maxDots; i++) html += '<span class="dot' + (i < pinball.state.ballsLeft ? '' : ' off') + '"></span>';
    ballDots.innerHTML = html;
    syncArtsButton();
  }
  var btnLang = document.getElementById('btnLang');
  var btnLobby = document.getElementById('btnLobby');
  var btnLobbySpeed = document.getElementById('btnLobbySpeed');
  var btnLobbyPlay = document.getElementById('btnLobbyPlay');
  var btnLobbyShelf = document.getElementById('btnLobbyShelf');
  var btnLobbySettings = document.getElementById('btnLobbySettings');
  var lobbyTableCards = document.querySelectorAll('#modeLobby .table-card');
  var lobbyModeBtns = document.querySelectorAll('#modeLobby .mode-btn');

  function toggleBallSpeed() {
    ballSpeedMode = ballSpeedMode === 1 ? 0 : 1;
    if (!saveData.settings) saveData.settings = {};
    saveData.settings.ballSpeed = ballSpeedMode;
    persistSave();
    if (pinball && pinball.setBallSpeedMode) pinball.setBallSpeedMode(ballSpeedMode);
    if (audio.playUiClick) audio.playUiClick();
    syncLobbyUI();
    syncSettingsUI();
    syncHUD();
  }
  if (btnLobbySpeed) btnLobbySpeed.addEventListener('click', toggleBallSpeed);
  if (setBallSpeed) {
    setBallSpeed.addEventListener('click', function () {
      toggleBallSpeed();
      showMissionToast(ballSpeedMode === 1 ? (lang === 'en' ? '⚡ Ball Speed: High Speed!' : '⚡ 玉の速さ：ハイスピード！') : (lang === 'en' ? '⚪ Ball Speed: Normal' : '⚪ 玉の速さ：通常'), 1.8);
    });
  }

  function masteryRank(stars, bestShards, isEn) {
    if (stars >= 3 || bestShards >= 1500) return isEn ? 'Legend' : '伝説';
    if (stars >= 2 || bestShards >= 600) return isEn ? 'Master' : '巨匠';
    if (stars >= 1 || bestShards >= 150) return isEn ? 'Artisan' : '職人';
    return isEn ? 'Novice' : '見習い';
  }

  function applyLangUI() {
    var isEn = lang === 'en';
    if (btnLang) btnLang.textContent = isEn ? '🌐 日本語' : '🌐 EN';
    var elSub = document.getElementById('lobbySub');
    if (elSub) elSub.textContent = isEn ? 'SWIPE WORLD · PULL TO LAUNCH · v22' : '左右スワイプで世界切替 · 引張り発射 · v22';
    var mt = isEn ? ['👑 Classic', '⏱ 2-Min', '⚔ Boss', '🌟 4-World'] : ['👑 クラシック', '⏱ 2分挑戦', '⚔ ボス連戦', '🌟 4世界突破'];
    var ms = isEn ? ['3 Balls', 'Timed', 'Instant', 'Warp & Build'] : ['王道3球', '無限球', '開幕ボス', '連続ワープ＆強化'];
    for (var m = 0; m < 4; m++) {
      var tEl = document.getElementById('modeTitle' + m);
      var sEl = document.getElementById('modeSub' + m);
      if (tEl) tEl.textContent = mt[m];
      if (sEl) sEl.textContent = ms[m];
    }
    if (btnLobbySpeed) {
      btnLobbySpeed.textContent = ballSpeedMode === 1 ? (isEn ? '⚡ FAST' : '⚡ 玉速:高速') : (isEn ? '⚪ NORM' : '⚪ 玉速:通常');
      btnLobbySpeed.style.borderColor = ballSpeedMode === 1 ? '#ffe57f' : 'rgba(232,192,104,.46)';
      btnLobbySpeed.style.background = ballSpeedMode === 1 ? 'rgba(66,44,14,.86)' : 'rgba(12,16,32,.82)';
    }
  }

  var STAGE_BADGES_JA = ['WORLD 01 / 04 · 真鍮からくり', 'WORLD 02 / 04 · 深海スチーム', 'WORLD 03 / 04 · 蒔絵からくり', 'WORLD 04 / 04 · 天空スチーム'];
  var STAGE_BADGES_EN = ['WORLD 01 / 04 · CLOCKWORK', 'WORLD 02 / 04 · ABYSSAL', 'WORLD 03 / 04 · SAKURA KEEP', 'WORLD 04 / 04 · CELESTIAL'];

  function syncLobbyUI() {
    var isEn = lang === 'en';
    applyLangUI();
    for (var i = 0; i < lobbyTableCards.length; i++) {
      var ti = parseInt(lobbyTableCards[i].getAttribute('data-table'), 10) || 0;
      lobbyTableCards[i].classList.toggle('selected', ti === lobbyTableIdx);
    }
    var cur = TABLE_LIST[lobbyTableIdx] || TABLE_LIST[0];
    var heroBg = document.getElementById('lobbyHeroBg');
    if (heroBg && cur && heroBg.getAttribute('data-src') !== cur.pf) {
      heroBg.setAttribute('data-src', cur.pf);
      heroBg.src = cur.pf;
    }
    var sBadge = document.getElementById('stageBadge');
    var sTitle = document.getElementById('stageTitle');
    var sDesc = document.getElementById('stageDesc');
    var sStat = document.getElementById('stageStat');
    if (sBadge) sBadge.textContent = isEn ? STAGE_BADGES_EN[lobbyTableIdx] : STAGE_BADGES_JA[lobbyTableIdx];
    if (sTitle && cur) sTitle.textContent = isEn ? cur.enLabel.replace(/^Table \d+\s*·\s*/, '') : cur.label.replace(/^\d+号台\s*/, '');
    if (sDesc && cur) sDesc.textContent = isEn ? cur.enDesc : cur.desc;
    if (sStat && cur) {
      var rec = (saveData.tables && saveData.tables[cur.id]) || null;
      var st = rec ? (rec.stars || 0) : 0;
      var bs = rec ? (rec.bestShards || 0) : (lobbyTableIdx === 0 ? (saveData.bestShards || 0) : 0);
      sStat.textContent = starsStr(st) + ' · ' + masteryRank(st, bs, isEn) + ' · BEST ✦' + bs.toLocaleString();
    }
    for (var m = 0; m < lobbyModeBtns.length; m++) {
      var mi = parseInt(lobbyModeBtns[m].getAttribute('data-mode'), 10) || 0;
      lobbyModeBtns[m].classList.toggle('selected', mi === gameMode);
    }
    var pTxt = document.getElementById('plungerTxt');
    if (pTxt && cur) {
      pTxt.textContent = isEn ? '▼ PULL / TAP TO LAUNCH!! ▶' : '▼ 引張り / タップで発射!! ▶';
    }
  }

  if (btnLang) {
    btnLang.addEventListener('click', function () {
      lang = lang === 'en' ? 'ja' : 'en';
      if (!saveData.settings) saveData.settings = {};
      saveData.settings.lang = lang;
      persistSave();
      if (audio.playUiClick) audio.playUiClick();
      syncLobbyUI();
      syncSettingsUI();
      syncHUD();
    });
  }

  function setScreenMode(mode) {
    screenMode = mode; shelfState.open = mode === 'shelf';
    document.body.classList.toggle('in-play', mode === 'play');
    document.body.classList.toggle('in-shelf', mode === 'shelf');
    document.body.classList.toggle('in-lobby', mode === 'lobby');
    if (mode !== 'play') hideBanner();
    if (mode === 'lobby') {
      isPaused = false;
      chronoHold = false;
      activePointers.clear();
      if (activeTableIdx >= 0) lobbyTableIdx = activeTableIdx;
      syncLobbyUI();
    }
  }
  function startPlay() {
    if (!pinball) return;
    if (pinball.setBallSpeedMode) pinball.setBallSpeedMode(ballSpeedMode);
    ensureAudio(); pinball.resetGame();
    if (pendingTourCarry && pinball.applyTourCarryOver) {
      pinball.applyTourCarryOver(pendingTourCarry);
      pendingTourCarry = null;
    }
    if (tracker) tracker.resetSession();
    blitzTimer = 120.0;
    if (gameMode === 2 && pinball.state.table && pinball.state.table.gate && pinball.state.table.boss) {
      pinball.state.table.gate.broken = true; pinball.state.table.gate.hp = 0;
      pinball.state.table.boss.active = true; pinball.state.table.boss.hp = 5;
    }
    isPaused = false; settingsModal.classList.remove('open');
    if (gearBar) gearBar.style.display = 'none';
    if (motionFace) motionFace.recalibrate();
    setScreenMode('play'); resize(); syncHUD(); hideBanner();
    var th = document.getElementById('touchHint');
    if (th && !window.__tsukimoriHintDismissed) {
      th.textContent = lang === 'en' ? '◀ LEFT  |  BOTH: ⏱CHRONO AIM  |  RIGHT ▶' : '◀ 左 ｜ 両押し:⏱時止め狙撃 ｜ 右 ▶';
      th.style.opacity = '1';
      setTimeout(function () { if (th) th.style.opacity = '0'; }, 4500);
    }
    pendingLaunch = true;
  }

  var prefetchedUrls = {};
  function prefetchTableArt(idx) {
    var tInfo = TABLE_LIST[idx];
    if (!tInfo || typeof Image === 'undefined') return;
    if (tInfo.pf && !prefetchedUrls[tInfo.pf]) {
      prefetchedUrls[tInfo.pf] = true;
      var im = new Image();
      im.decoding = 'async';
      try { im.fetchPriority = 'low'; } catch (_) {}
      im.src = tInfo.pf;
    }
  }

  var loadingOverlay = document.getElementById('loadingOverlay');
  var loadBarFill = document.getElementById('loadBarFill');
  var loadPctEl = document.getElementById('loadPct');
  var loadSubEl = loadingOverlay ? loadingOverlay.querySelector('.load-sub') : null;
  var mascotWalker = document.getElementById('mascotWalker');
  var loadingActive = false;
  var scriptsReadyForLoad = false;
  var loadStart = 0;
  var loadDisplayPct = 0;
  var pendingPlayDone = null;

  function setLoadingVisual(pct) {
    var p = Math.max(0, Math.min(100, Math.round(pct)));
    if (loadBarFill) loadBarFill.style.width = p + '%';
    if (loadPctEl) loadPctEl.textContent = p + '%';
    if (mascotWalker) mascotWalker.style.left = Math.max(8, Math.min(94, p)) + '%';
  }

  function beginTableLoading(label, onReady) {
    loadingActive = true;
    scriptsReadyForLoad = false;
    loadStart = performance.now();
    loadDisplayPct = 8;
    pendingPlayDone = onReady;
    if (loadSubEl) loadSubEl.textContent = lang === 'en' ? ('Preparing ' + label + '...') : (label + ' を準備中...');
    setLoadingVisual(8);
    if (loadingOverlay) loadingOverlay.classList.remove('done');
  }

  function finishTableLoading() {
    loadingActive = false;
    scriptsReadyForLoad = false;
    setLoadingVisual(100);
    var cb = pendingPlayDone;
    pendingPlayDone = null;
    if (cb) cb();
    requestAnimationFrame(function () {
      if (loadingOverlay && !loadingActive) loadingOverlay.classList.add('done');
    });
  }

  function switchTable(idx) {
    activeTableIdx = ((idx | 0) % TABLE_LIST.length + TABLE_LIST.length) % TABLE_LIST.length;
    lobbyTableIdx = activeTableIdx;
    var tInfo = TABLE_LIST[activeTableIdx];
    TABLE_ID = tInfo.id;
    var dispLabel = lang === 'en' ? tInfo.enLabel : tInfo.label;

    var completeSwitch = function () {
      if (tInfo.unlockSkin && saveData.unlockedSkins && !saveData.unlockedSkins[tInfo.unlockSkin]) {
        saveData.unlockedSkins[tInfo.unlockSkin] = true;
        persistSave();
        showMissionToast(lang === 'en' ? ('✦ New Ball Skin Unlocked!') : ('✦ 台専用ボールスキン解放!!'), 2.8);
      }
      if (audio.setTrack) audio.setTrack(tInfo.track);
      startPlay();
      syncSettingsUI();
      showBanner('🏛 ' + dispLabel, lang === 'en' ? MODE_NAMES_EN[gameMode] : MODE_NAMES[gameMode], 1.2, false);
      showMascotCheer(lang === 'en' ? tInfo.enCheer : tInfo.cheer, 1.8);
    };

    var bootAfterScripts = function () {
      pinball = window.TsukimoriCraftCore.createPinball(tInfo.mod);
      if (pinball.tableApi && typeof saveData.cabinetTheme === 'number') pinball.tableApi.setCabinetTheme(saveData.cabinetTheme);
      if (pinball.setBallSkin && typeof saveData.ballSkin === 'number') pinball.setBallSkin(saveData.ballSkin);
      if (saveData.highScore > pinball.state.highScore) pinball.state.highScore = saveData.highScore;
      if (regMod) tracker = regMod.createSessionTracker(TABLE_ID, saveData);
      ensureRenderer(tInfo);
      if (renderer) {
        renderer.resize(window.innerWidth, window.innerHeight);
        if (rendererTableId !== tInfo.id) {
          if (renderer.setTableShader && tInfo.shader) renderer.setTableShader(tInfo.shader);
          if (renderer.setThemePalettes && tInfo.mod && tInfo.mod.PALETTES) renderer.setThemePalettes(tInfo.mod.PALETTES);
          else if (renderer.setThemePalettes && window.NeonPinballRenderer) renderer.setThemePalettes(null);
          if (renderer.loadTableAssets) renderer.loadTableAssets(tInfo.pf, tInfo.bb);
          rendererTableId = tInfo.id;
        }
        if (renderer.resetDrawnFrames) renderer.resetDrawnFrames();
      }
      scriptsReadyForLoad = true;
    };

    // ★必ずローディング画面でスクリプト・シェーダー・絵画・初回3D描画2フレームを完了してからゲーム開始（真っ黒スタート完全防止）
    beginTableLoading(dispLabel, completeSwitch);
    loadTableScripts(tInfo, function () {
      requestAnimationFrame(bootAfterScripts);
    });
  }

  // ★[C11/F-15] ロビー待機中のバックグラウンド先読み＆シェーダー事前コンパイル（プレイ押下を0ms級に！）
  var prewarmTimer = null;
  function prewarmTable(idx) {
    var tInfo = TABLE_LIST[idx];
    if (!tInfo || loadingActive || screenMode !== 'lobby') return;
    prefetchTableArt(idx);
    loadTableScripts(tInfo, function () {
      if (loadingActive || screenMode !== 'lobby') return;
      if (lobbyTableIdx !== idx) return;
      // PC(横画面)のANGLE/D3D11は同期シェーダーコンパイルでロビーが一瞬固まるため、スクリプト＆画像先読みのみに留める
      var isDesktopWide = (typeof window !== 'undefined' && window.innerWidth > window.innerHeight && window.innerWidth >= 820);
      if (isDesktopWide) return;
      ensureRenderer(tInfo);
      if (renderer && rendererTableId !== tInfo.id) {
        if (renderer.setTableShader && tInfo.shader) renderer.setTableShader(tInfo.shader);
        if (renderer.setThemePalettes && tInfo.mod && tInfo.mod.PALETTES) renderer.setThemePalettes(tInfo.mod.PALETTES);
        else if (renderer.setThemePalettes && window.NeonPinballRenderer) renderer.setThemePalettes(null);
        if (renderer.loadTableAssets) renderer.loadTableAssets(tInfo.pf, tInfo.bb);
        rendererTableId = tInfo.id;
      }
      if (renderer && renderer.pollReady) renderer.pollReady();
    });
  }
  function schedulePrewarm(idx, delayMs) {
    if (prewarmTimer) clearTimeout(prewarmTimer);
    prewarmTimer = setTimeout(function () { prewarmTable(idx); }, delayMs);
  }

  function selectLobbyTable(nextIdx) {
    lobbyTableIdx = ((nextIdx | 0) % TABLE_LIST.length + TABLE_LIST.length) % TABLE_LIST.length;
    if (audio.playUiClick) audio.playUiClick();
    syncLobbyUI();
    schedulePrewarm(lobbyTableIdx, 180);
  }
  for (var lc = 0; lc < lobbyTableCards.length; lc++) {
    lobbyTableCards[lc].addEventListener('click', function () {
      selectLobbyTable(parseInt(this.getAttribute('data-table'), 10) || 0);
    });
  }
  var btnStagePrev = document.getElementById('btnStagePrev');
  var btnStageNext = document.getElementById('btnStageNext');
  var lobbySwipeZone = document.getElementById('lobbySwipeZone');
  if (btnStagePrev) btnStagePrev.addEventListener('click', function () { selectLobbyTable(lobbyTableIdx - 1); });
  if (btnStageNext) btnStageNext.addEventListener('click', function () { selectLobbyTable(lobbyTableIdx + 1); });
  if (lobbySwipeZone) {
    var swX = null;
    lobbySwipeZone.addEventListener('pointerdown', function (e) { swX = e.clientX; });
    lobbySwipeZone.addEventListener('pointerup', function (e) {
      if (swX === null) return;
      var dx = e.clientX - swX; swX = null;
      if (Math.abs(dx) > 42) selectLobbyTable(lobbyTableIdx + (dx < 0 ? 1 : -1));
    });
  }
  for (var lm = 0; lm < lobbyModeBtns.length; lm++) {
    lobbyModeBtns[lm].addEventListener('click', function () {
      gameMode = parseInt(this.getAttribute('data-mode'), 10) || 0;
      if (audio.playUiClick) audio.playUiClick();
      syncLobbyUI();
      syncSettingsUI();
    });
  }
  if (btnLobbyPlay) {
    var plStartY = null, plDragged = false, lastLaunchTs = 0;
    var plFill = document.getElementById('plungerFill');
    var launchFromLobby = function () {
      var nowTs = performance.now();
      if (loadingActive || screenMode !== 'lobby' || (nowTs - lastLaunchTs) < 400) return;
      lastLaunchTs = nowTs;
      ensureAudio();
      if (audio.playLaunch) audio.playLaunch();
      else if (audio.playUiClick) audio.playUiClick();
      if (window.history && window.history.pushState) {
        try { window.history.pushState({ tsukimori: 'play' }, ''); } catch (_) {}
      }
      pendingTourCarry = null; pendingTourWarp = false;
      switchTable(lobbyTableIdx);
    };
    btnLobbyPlay.addEventListener('pointerdown', function (e) {
      plStartY = e.clientY; plDragged = false;
      if (plFill) plFill.style.width = '18%';
    });
    btnLobbyPlay.addEventListener('pointermove', function (e) {
      if (plStartY === null) return;
      var dy = Math.max(0, e.clientY - plStartY);
      if (dy > 10) {
        plDragged = true;
        var pct = Math.min(100, Math.round((dy / 64) * 100));
        if (plFill) plFill.style.width = pct + '%';
        btnLobbyPlay.style.transform = 'translateY(' + Math.min(14, dy * 0.22).toFixed(1) + 'px)';
      }
    });
    var endPlunge = function () {
      if (plStartY === null) return;
      var wasDrag = plDragged;
      plStartY = null; plDragged = false;
      btnLobbyPlay.style.transform = '';
      if (plFill) plFill.style.width = '0%';
      if (wasDrag) launchFromLobby();
    };
    btnLobbyPlay.addEventListener('pointerup', endPlunge);
    btnLobbyPlay.addEventListener('pointercancel', endPlunge);
    btnLobbyPlay.addEventListener('click', function () { launchFromLobby(); });
  }
  var btnChrono = document.getElementById('btnChrono');
  if (btnChrono) {
    btnChrono.addEventListener('pointerdown', function (e) { e.stopPropagation(); ensureAudio(); chronoHold = true; });
    btnChrono.addEventListener('pointerup', function (e) { e.stopPropagation(); chronoHold = false; });
    btnChrono.addEventListener('pointercancel', function () { chronoHold = false; });
    btnChrono.addEventListener('pointerleave', function () { chronoHold = false; });
  }
  var synergyModal = document.getElementById('synergyModal');
  var synBtns = document.querySelectorAll('.synergy-card-btn[data-syn]');
  var SYNERGY_PICKS = [
    { id: 'prism_split', icon: '🔮', name: '分身プリズム', enName: 'Prism Split', desc: '4打ごとに自動マルチボール分裂' },
    { id: 'gravity_well', icon: '🌀', name: '重力ブラックホール', enName: 'Gravity Well', desc: '中央重力渦で超加速＆+1,500' },
    { id: 'meteor_core', icon: '☄', name: '一撃メテオ', enName: 'Meteor Core', desc: '常時炎上・反発+22%・スコア1.5倍' }
  ];
  function applySynergyPick(buildId, isWorldWarp) {
    if (gearBar) gearBar.style.display = 'none';
    if (synergyModal) synergyModal.classList.remove('open');
    if (pinball && pinball.addSynergyBuild) pinball.addSynergyBuild(buildId);
    if (audio.playAltarLit) audio.playAltarLit();
    haptic('jackpot');
    if (isWorldWarp && pinball) {
      pendingTourWarp = false;
      pendingTourCarry = {
        score: pinball.state.score,
        ballsLeft: Math.min(5, (pinball.state.ballsLeft || 3) + 1),
        multiplier: Math.min(8, (pinball.state.multiplier || 1) * 2),
        synergyBuilds: Object.assign({}, pinball.state.synergyBuilds)
      };
      switchTable(activeTableIdx + 1);
    } else {
      showMascotCheer('🔥 ビルド覚醒!!', 2.0);
    }
  }
  function openSynergyChoice(isWorldWarp) {
    // ★時間を一切止めないノンストップ・パワーアップ選択バー（フリッパー操作を邪魔せず即タップ選択！）
    if (!pinball || !gearBar || !gearChoices) return;
    pendingTourWarp = !!isWorldWarp;
    pinball.state.ballSaveTimer = Math.max(pinball.state.ballSaveTimer || 0, 7.0);
    gearChoices.innerHTML = '';
    for (var si = 0; si < SYNERGY_PICKS.length; si++) {
      (function (item) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pill on';
        btn.style.flex = '1';
        btn.style.minHeight = '48px';
        btn.style.padding = '4px 6px';
        btn.style.borderRadius = '12px';
        btn.style.fontSize = '11px';
        btn.style.lineHeight = '1.2';
        btn.textContent = item.icon + ' ' + (lang === 'en' ? item.enName : item.name);
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          applySynergyPick(item.id, pendingTourWarp);
          showMissionToast(item.icon + ' ' + item.name + '（' + item.desc + '）', 2.6);
        });
        gearChoices.appendChild(btn);
      })(SYNERGY_PICKS[si]);
    }
    gearBar.style.display = 'flex';
  }
  for (var sb = 0; sb < synBtns.length; sb++) {
    synBtns[sb].addEventListener('click', function () {
      applySynergyPick(this.getAttribute('data-syn'), pendingTourWarp);
    });
  }
  schedulePrewarm(lobbyTableIdx, 320);

  // ★[C11/F-15] Android戻るボタン対応（設定閉じる → プレイ中ならロビーへ戻る）
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('popstate', function () {
      if (settingsModal && settingsModal.classList.contains('open')) {
        settingsModal.classList.remove('open');
        isPaused = false;
      } else if (screenMode === 'shelf') {
        setScreenMode(shelfReturnMode || 'lobby');
      } else if (screenMode === 'play') {
        setScreenMode('lobby');
      }
    });
  }
  // ★[C11/C17] オフライン完結 Service Worker（新版配信時はロビーで即1回自動更新）
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    var hadSwCtrl = !!navigator.serviceWorker.controller;
    var swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadSwCtrl && !swReloaded && screenMode === 'lobby') {
        swReloaded = true;
        location.reload();
      }
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    });
  }

  if (btnLobby) {
    btnLobby.addEventListener('click', function (e) {
      e.stopPropagation();
      if (audio.playUiClick) audio.playUiClick();
      setScreenMode('lobby');
    });
  }
  if (btnLobbyShelf) {
    btnLobbyShelf.addEventListener('click', function () {
      ensureAudio();
      shelfReturnMode = 'lobby';
      setScreenMode('shelf');
    });
  }
  if (btnLobbySettings) {
    btnLobbySettings.addEventListener('click', function () {
      syncSettingsUI();
      settingsModal.classList.add('open');
    });
  }
  syncLobbyUI();

  if (setTableSwitch) {
    setTableSwitch.addEventListener('click', function () {
      if (audio.playUiClick) audio.playUiClick();
      switchTable(activeTableIdx + 1);
    });
  }
  if (setGameMode) {
    setGameMode.addEventListener('click', function () {
      gameMode = (gameMode + 1) % MODE_NAMES.length;
      if (audio.playUiClick) audio.playUiClick();
      syncSettingsUI();
      startPlay();
      showMissionToast('🎮 モード切替：' + MODE_NAMES[gameMode], 2.2);
    });
  }
  if (setCamMode) {
    setCamMode.addEventListener('click', function () {
      camMode = (camMode + 1) % 3;
      if (audio.playUiClick) audio.playUiClick();
      syncSettingsUI();
      showMissionToast('🎥 カメラ視点：' + CAM_NAMES[camMode], 1.8);
    });
  }
  function toggleFaceCtrl() {
    if (!motionFace) return;
    if (audio.playUiClick) audio.playUiClick();
    if (motionFace.isFaceEnabled()) {
      motionFace.disableFace();
      syncSettingsUI();
      showMissionToast(lang === 'en' ? '🙂 Face Control: OFF (Camera Released)' : '🙂 顔操作：OFF（カメラ即解放）', 1.8);
      return;
    }
    motionFace.enableFace().then(function (res) {
      syncSettingsUI();
      if (res && res.ok) {
        showMissionToast(lang === 'en' ? '🙂 Face Control ON (Zero Storage · Tiny Head Tilt)' : '🙂 顔操作 ON（保存ゼロ・わずかな顔の向きで反応）', 2.4);
      } else {
        showMissionToast(lang === 'en' ? 'Camera permission needed for Face Control' : '顔操作を使うにはカメラ許可が必要です', 2.4);
      }
    });
  }
  function toggleTiltCtrl() {
    if (!motionFace) return;
    if (audio.playUiClick) audio.playUiClick();
    if (motionFace.isTiltEnabled()) {
      motionFace.disableTilt();
      syncSettingsUI();
      showMissionToast(lang === 'en' ? '📱 Phone Tilt: OFF' : '📱 スマホ傾き操作：OFF', 1.8);
      return;
    }
    motionFace.enableTilt().then(function (res) {
      syncSettingsUI();
      if (res && res.ok) {
        showMissionToast(lang === 'en' ? '📱 Phone Tilt ON (Flippers + 3D Peek + Nudge)' : '📱 スマホ傾き操作 ON（傾きフリッパー＆3D覗き込み）', 2.4);
      } else {
        showMissionToast(lang === 'en' ? 'Motion sensor unavailable or denied' : '傾きセンサーが利用できないか未許可です', 2.4);
      }
    });
  }
  if (setFaceCtrl) setFaceCtrl.addEventListener('click', toggleFaceCtrl);
  if (btnLobbyFace) btnLobbyFace.addEventListener('click', toggleFaceCtrl);
  if (setTiltCtrl) setTiltCtrl.addEventListener('click', toggleTiltCtrl);
  if (btnLobbyTilt) btnLobbyTilt.addEventListener('click', toggleTiltCtrl);
  if (setRecalibrate) {
    setRecalibrate.addEventListener('click', function () {
      if (motionFace) motionFace.recalibrate();
      if (audio.playUiClick) audio.playUiClick();
      showMissionToast(lang === 'en' ? '🎯 Neutral pose calibrated!' : '🎯 今の姿勢を0点にリセットしました！', 1.8);
    });
  }
  window.addEventListener('pagehide', function () {
    if (motionFace) { motionFace.disableFace(); motionFace.disableTilt(); }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && motionFace && motionFace.isFaceEnabled()) {
      motionFace.disableFace();
      syncSettingsUI();
    }
  });
  if (btnArts) {
    btnArts.addEventListener('click', function (e) {
      e.stopPropagation();
      if (screenMode !== 'play' || isPaused) return;
      ensureAudio();
      var aEvs = [];
      if (pinball.triggerMoonArt && pinball.triggerMoonArt(selectedArtIdx, aEvs)) {
        handleEvents(aEvs);
        syncArtsButton();
      } else {
        showMissionToast('⚡ ムーンアーツ充電中 (' + Math.floor(pinball.state.artsCharge || 0) + '%)', 1.2);
      }
    });
  }
  if (setMoonArt && regMod && regMod.MOON_ARTS) {
    setMoonArt.addEventListener('click', function () {
      selectedArtIdx = (selectedArtIdx + 1) % regMod.MOON_ARTS.length;
      if (audio.playUiClick) audio.playUiClick();
      syncSettingsUI();
      var ma = regMod.MOON_ARTS[selectedArtIdx];
      showMissionToast('⚡ 必殺変更：' + ma.icon + ' ' + ma.name, 1.8);
    });
  }
  btnShelf.addEventListener('click', function (e) { e.stopPropagation(); ensureAudio(); shelfReturnMode = 'play'; setScreenMode('shelf'); });
  btnShelfPrev.addEventListener('click', function () { shelfState.idx = (shelfState.idx - 1 + 12) % 12; });
  btnShelfNext.addEventListener('click', function () { shelfState.idx = (shelfState.idx + 1) % 12; });
  btnShelfBack.addEventListener('click', function () { setScreenMode(shelfReturnMode); });
  btnSettings.addEventListener('click', function (e) {
    e.stopPropagation();
    isPaused = true;
    activePointers.clear();
    syncSettingsUI();
    settingsModal.classList.add('open');
  });
  setClose.addEventListener('click', function () { isPaused = false; settingsModal.classList.remove('open'); });
  var setTransfer = document.getElementById('setTransfer');
  var resultModal = document.getElementById('resultModal');
  var btnResReplay = document.getElementById('btnResReplay');
  var btnResLobby = document.getElementById('btnResLobby');
  if (btnResReplay) btnResReplay.addEventListener('click', function () { if (resultModal) resultModal.classList.remove('open'); startPlay(); });
  if (btnResLobby) btnResLobby.addEventListener('click', function () { if (resultModal) resultModal.classList.remove('open'); setScreenMode('lobby'); });
  if (setTransfer) {
    setTransfer.addEventListener('click', function () {
      try {
        var code = 'TSK1:' + btoa(unescape(encodeURIComponent(JSON.stringify(saveData))));
        var msg = lang === 'en'
          ? 'Save Transfer Code (copy to backup, or paste a code to restore):'
          : 'セーブ引継ぎコード（このままコピーして保存／別端末のコードを貼り付けてOKで復元）:';
        var input = window.prompt(msg, code);
        if (input && input !== code && input.indexOf('TSK1:') === 0) {
          var parsed = JSON.parse(decodeURIComponent(escape(atob(input.slice(5).trim()))));
          if (parsed && typeof parsed === 'object') {
            saveData = Object.assign(saveData, parsed);
            persistSave(); syncLobbyUI(); syncSettingsUI(); syncHUD();
            showMissionToast(lang === 'en' ? '💾 Save restored!' : '💾 セーブデータを復元しました！', 2.4);
          }
        }
      } catch (_) {
        showMissionToast(lang === 'en' ? '⚠ Invalid transfer code' : '⚠ 引継ぎコードの形式が正しくありません', 2.2);
      }
    });
  }
  if (setRestart) setRestart.addEventListener('click', function () { if (resultModal) resultModal.classList.remove('open'); startPlay(); showMissionToast('↻ 新しいゲームを開始しました', 1.6); });
  if (setOneHand) {
    setOneHand.addEventListener('click', function () {
      saveData.settings.oneHandMode = !saveData.settings.oneHandMode;
      if (audio.playUiClick) audio.playUiClick();
      persistSave(); syncSettingsUI();
      showMissionToast(saveData.settings.oneHandMode ? '👍 片手快適モード ON' : '片手快適モード OFF', 1.6);
    });
  }
  if (setQuality) {
    setQuality.addEventListener('click', function () {
      saveData.settings.ecoQuality = !saveData.settings.ecoQuality;
      if (renderer && renderer.setQuality) renderer.setQuality(saveData.settings.ecoQuality);
      if (audio.playUiClick) audio.playUiClick();
      persistSave(); syncSettingsUI();
      showMissionToast(saveData.settings.ecoQuality ? '🔋 軽量エコ画質（省電力・60fps安定）' : '✨ 最高品質3D描画モード', 1.8);
    });
  }
  // ★v16.0 アプリ品質：バックグラウンド遷移時の自動ポーズ＆BGM即時ミュート
  function handleBackgroundPause() {
    activePointers.clear();
    keys.left = false; keys.right = false; keys.plunge = false;
    if (audio.isEnabled()) { bgAudioWasOn = true; audio.disable(); }
    if (screenMode === 'play' && !pinball.state.gameOver) isPaused = true;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) handleBackgroundPause();
    else {
      if (bgAudioWasOn && saveData.settings && saveData.settings.sound !== false) { audio.enable(); bgAudioWasOn = false; }
      if (!settingsModal.classList.contains('open')) isPaused = false;
    }
  });
  window.addEventListener('pagehide', handleBackgroundPause);
  if (setBallSkin && regMod) {
    setBallSkin.addEventListener('click', function () {
      var cur = saveData.ballSkin || 0;
      for (var step = 1; step <= regMod.BALL_SKINS.length; step++) {
        var nxt = (cur + step) % regMod.BALL_SKINS.length;
        if (regMod.isSkinUnlocked(saveData, nxt)) {
          saveData.ballSkin = pinball.setBallSkin ? pinball.setBallSkin(nxt) : nxt;
          persistSave(); audio.playThemeShift(); haptic('bumper'); syncSettingsUI();
          var sk = regMod.BALL_SKINS[nxt];
          showMissionToast(sk.icon + ' ボール変更：' + sk.name, 1.8);
          break;
        }
      }
    });
  }
  setSound.addEventListener('click', function () {
    saveData.settings.sound = saveData.settings.sound === false;
    if (saveData.settings.sound) { audio.enable(); btnAudio.classList.add('on'); }
    else { audio.disable(); btnAudio.classList.remove('on'); }
    persistSave(); syncSettingsUI();
  });
  setHaptics.addEventListener('click', function () { saveData.settings.haptics = saveData.settings.haptics === false; persistSave(); syncSettingsUI(); });
  setClear.addEventListener('click', function () {
    if (saveStore) saveData = saveStore.clear();
    if (regMod) tracker = regMod.createSessionTracker(TABLE_ID, saveData);
    if (pinball.setBallSkin) pinball.setBallSkin(0);
    syncSettingsUI(); syncHUD();
  });
  btnAudio.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.isEnabled()) { audio.disable(); btnAudio.classList.remove('on'); saveData.settings.sound = false; }
    else { audio.enable(); btnAudio.classList.add('on'); saveData.settings.sound = true; }
    persistSave();
  });
  if (btnTrack) {
    btnTrack.addEventListener('click', function (e) {
      e.stopPropagation();
      ensureAudio();
      if (audio.cycleTrack) {
        var name = audio.cycleTrack();
        showBanner(name, 'オリジナル・クラシック音源', 1.4, false);
        showMascotCheer('♫ 曲チェンジ!', 1.5);
      }
    });
  }
  themeTag.addEventListener('click', function (e) {
    e.stopPropagation();
    if (pinball.tableApi && pinball.tableApi.setCabinetTheme) {
      var stats = saveMod ? saveMod.getCollectionStats(saveData) : { owned: 0, total: 12 };
      var maxThemes = stats.owned >= stats.total ? 4 : 3;
      var curIdx = pinball.state.table ? (pinball.state.table.cabinetTheme || 0) : 0;
      var nextIdx = (curIdx + 1) % maxThemes;
      saveData.cabinetTheme = pinball.tableApi.setCabinetTheme(nextIdx);
      persistSave(); audio.playThemeShift(); haptic('bumper'); syncHUD();
      showBanner(getThemeLabel(), maxThemes === 4 && nextIdx === 3 ? '👑 コンプ特典キャビネット 👑' : '', 0.9, false);
    }
  });
  banner.addEventListener('click', function () { if (banner.classList.contains('clickable') && pinball.state.gameOver) startPlay(); });

  function tryFireCannon() {
    var tbC = pinball.state.table;
    if (tbC && tbC.cannon && tbC.cannon.active && pinball.tableApi && pinball.tableApi.fireCannon) {
      var cEvs = [];
      if (pinball.tableApi.fireCannon(cEvs)) { handleEvents(cEvs); return true; }
    }
    return false;
  }

  function onPointerDown(e) {
    if (screenMode !== 'play' || isPaused || e.target.closest('button,.settings-modal,.banner.clickable')) return;
    if (!window.__tsukimoriHintDismissed) {
      window.__tsukimoriHintDismissed = true;
      var th = document.getElementById('touchHint');
      if (th) th.style.opacity = '0';
    }
    ensureAudio();
    if (tryFireCannon()) return;
    var rect = glCanvas.getBoundingClientRect();
    var rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    var ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    if (pinball.state.balls.some(function (b) { return b.inLane; })) {
      if (rx > 0.72 && ry > 0.50) activePointers.set(e.pointerId, { side: 'right', plunger: true });
      else pendingLaunch = true;
      return;
    }
    // ⑧ スマホ直感ナッジ：プレイ中に画面上端(0..24%)をタップすると左/右へ台揺らし！
    if (ry < 0.24) {
      pendingNudgeX = rx < 0.5 ? -1 : 1;
      return;
    }
    // ★v10.0 片手快適モード（親指が画面下部で左/右フリッパーを押し分けやすいスプリット）
    var splitX = (saveData.settings && saveData.settings.oneHandMode) ? 0.56 : 0.5;
    activePointers.set(e.pointerId, { side: rx < splitX ? 'left' : 'right', plunger: false });
  }
  function onPointerUp(e) { activePointers.delete(e.pointerId); }
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  window.addEventListener('keydown', function (e) {
    if (screenMode === 'shelf' && e.key === 'Escape') { setScreenMode('play'); return; }
    if (screenMode !== 'play' || isPaused) return;
    ensureAudio();
    if (tryFireCannon()) { e.preventDefault(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = true;
    if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') { keys.plunge = true; e.preventDefault(); }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') pendingNudgeX = (Math.random() < 0.5 ? -1 : 1);
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = false;
    if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') keys.plunge = false;
  });

  function handleEvents(events) {
    if (!events || !events.length) return;
    var dirty = false;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'flipper_up') audio.playFlipper(ev.charged);
      else if (ev.type === 'launch') audio.playLaunch();
      else if (ev.type === 'bumper') { audio.playBumper(ev.combo); haptic('bumper'); dirty = true; }
      else if (ev.type === 'slingshot') { audio.playSlingshot(); haptic('bumper'); dirty = true; }
      else if (ev.type === 'perfect_flip') { audio.playCritical(); if (audio.playMascotChime) audio.playMascotChime('happy'); haptic('bumper'); showMascotCheer('✦ ナイス返し!!', 1.4); dirty = true; }
      else if (ev.type === 'live_catch') {
        if (audio.playLiveCatch) audio.playLiveCatch();
        if (audio.playMascotChime) audio.playMascotChime('happy');
        haptic('bumper'); showMascotCheer('🧤 うまいっ!!', 1.6);
        showMissionToast('🧤 LIVE CATCH!! 精密キャッチ +450', 1.8); dirty = true;
      }
      else if (ev.type === 'last_ball_save') {
        audio.playAltarLit(); if (audio.playMascotChime) audio.playMascotChime('panic');
        haptic('jackpot'); showMascotCheer('✦ ギリギリセーフ!!', 2.4);
        showMissionToast('✦ LAST BALL 守護バリア発動!! 奇跡の救済!!', 2.6); dirty = true;
      }
      else if (ev.type === 'ball_bonus') {
        if (audio.playBonusTick) { audio.playBonusTick(2); setTimeout(function () { audio.playBonusTick(5); }, 90); setTimeout(function () { audio.playBonusTick(8); }, 180); }
        showBanner('✦ BALL BONUS +' + ev.total.toLocaleString() + ' ✦', '基本 ' + ev.base + ' × ' + ev.mult + '倍 ＋ 祭壇 +' + ev.altarBonus, 1.5, false);
        dirty = true;
      }
      else if (ev.type === 'close_save') {
        audio.playCritical(); audio.playSafeBounce();
        if (audio.playMascotChime) audio.playMascotChime('happy');
        haptic('jackpot'); showMascotCheer('🔥 ナイスセーブ!!', 1.8);
        dirty = true;
      }
      else if (ev.type === 'post_save' || ev.type === 'kickback_save' || ev.type === 'side_kickback') {
        audio.playSafeBounce(); haptic('jackpot');
        if (ev.type === 'side_kickback' || ev.type === 'post_save') showMascotCheer('🛡 セーフ!!', 1.4);
        dirty = true;
      }
      else if (ev.type === 'orbit_loop') { audio.playRamp(); haptic('bumper'); dirty = true; }
      else if (ev.type === 'lock_enter' || ev.type === 'ball_locked') { audio.playMagnetHold(); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'multiball_rush') { audio.playAltarLit(); audio.playShardShower(true); haptic('jackpot'); showMascotCheer('✦ マルチボール!!', 2.4); dirty = true; }
      else if (ev.type === 'spinner_tick') { audio.playSpinner(); dirty = true; }
      else if (ev.type === 'cross_ramp') { audio.playRamp(); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'magnet_hold') { audio.playMagnetHold(); haptic('bumper'); }
      else if (ev.type === 'magnet_release') { audio.playMagnetRelease(); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'keyhole') { audio.playKeyhole(ev.opens); haptic('bumper'); dirty = true; }
      else if (ev.type === 'door_open') { audio.playDoorOpen(); haptic('bumper'); }
      else if (ev.type === 'door_bounce') { audio.playTarget(pinball.state.combo); haptic('bumper'); }
      else if (ev.type === 'drop_bank_clear' || ev.type === 'gauge_full') { audio.playAltarLit(); audio.playShardShower(true); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'workshop_in' || ev.type === 'star_rail_in') { audio.playWorkshopIn(ev.starRail); haptic(ev.starRail ? 'jackpot' : 'bumper'); }
      else if (ev.type === 'heartbeat') { audio.playHeartbeat(ev.fast); haptic('bumper'); }
      else if (ev.type === 'altar_lit') {
        audio.playAltarLit(); audio.playShardShower(true);
        saveData.altarHits = (saveData.altarHits || 0) + 1;
        persistSave(); haptic('jackpot'); showMascotCheer('✦ 祭壇点灯!!', 2.2); dirty = true;
      }
      else if (ev.type === 'near_miss') { audio.playSafeBounce(); dirty = true; }
      else if (ev.type === 'shelf_tick') { audio.playShelfTick(); }
      else if (ev.type === 'shelf_rim_wobble') { audio.playHeartbeat(true); haptic('bumper'); }
      else if (ev.type === 'chest_upgrade') { audio.playChestUpgrade(); haptic('jackpot'); showMascotCheer('👑 昇格!!', 2.2); }
      else if (ev.type === 'chest_open') {
        audio.playChestOpen(ev.grade); audio.playShardShower(ev.grade === 'gold');
        if (saveMod && saveMod.registerItems && ev.items) { saveMod.registerItems(saveData, ev.items); persistSave(); }
        haptic('jackpot'); showMascotCheer(ev.grade === 'gold' ? '👑 GOLD!!' : '✦ お宝GET!', 2.4); dirty = true;
      }
      else if (ev.type === 'quest_step_clear' || ev.type === 'quest_complete') {
        audio.playAltarLit(); audio.playShardShower(true); haptic('jackpot'); dirty = true;
      }
      else if (ev.type === 'shard_burst') {
        if (!ev.big) audio.playShardShower(false);
        saveData.totalShards = (saveData.totalShards || 0) + (ev.shards || 0);
        dirty = true;
      }
      else if (ev.type === 'nudge' || ev.type === 'tilt_warn') {
        audio.playNudge(ev.type === 'tilt_warn'); haptic(ev.locked ? 'jackpot' : 'bumper');
        if (ev.type === 'tilt_warn') {
          if (audio.playMascotChime) audio.playMascotChime('panic');
          showMascotCheer(ev.locked ? '💦 TILT!!' : '💦 あわわっ!', 1.5);
          showMissionToast(ev.locked ? '⚠ TILT!! 揺らしすぎ注意!' : '⚠ TILT WARNING! (これ以上は危険)', 1.5);
        } else {
          showMissionToast('⇄ NUDGE! 台揺らし', 0.9);
        }
      }
      else if (ev.type === 'clock_advance') { audio.playClockTick(); dirty = true; }
      else if (ev.type === 'skill_shot') { audio.playSkillShot(); if (audio.playMascotChime) audio.playMascotChime('happy'); haptic('jackpot'); showMascotCheer('🎯 SKILL SHOT!', 2.0); dirty = true; }
      else if (ev.type === 'rollover_hit') { audio.playTarget(pinball.state.combo); dirty = true; }
      else if (ev.type === 'rollover_clear') { audio.playSkillShot(); haptic('bumper'); dirty = true; }
      else if (ev.type === 'midnight_rush') { audio.playMidnightChime(); audio.playShardShower(true); haptic('jackpot'); showMascotCheer('🌑 皆既月食!!', 3.0); dirty = true; }
      else if (ev.type === 'wizard_mode') {
        audio.playMidnightChime(); audio.playAltarLit(); audio.playShardShower(true);
        if (audio.playMascotChime) audio.playMascotChime('fanfare');
        haptic('jackpot'); showMascotCheer('👑 いけいけー!!', 3.4);
        showMissionToast('👑 ウィザードモード発動!! 25秒3倍無敵!!', 3.2);
        dirty = true;
      }
      else if (ev.type === 'extra_ball') {
        audio.playAltarLit(); audio.playSkillShot(); haptic('jackpot');
        showMascotCheer('✦ +1 BALL!!', 2.4);
        showMissionToast('✦ EXTRA BALL 獲得!! (残球 ' + ev.ballsLeft + ')', 2.8);
        dirty = true;
      }
      else if (ev.type === 'captive_strike' || ev.type === 'jewel_complete') { audio.playSkillShot(); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'captive_hit' || ev.type === 'post_bounce') { audio.playBumper(3); }
      else if (ev.type === 'orrery_spin') { audio.playSpinner(); haptic('bumper'); dirty = true; }
      else if (ev.type === 'jewel_hit') { audio.playTarget(pinball.state.combo); haptic('bumper'); dirty = true; }
      else if (ev.type === 'gate_hit') {
        if (audio.playGateHit) audio.playGateHit(); else audio.playDoorOpen();
        haptic('bumper');
        showMissionToast('⚔ 城門ダメージ!! 残り装甲 ' + ev.hp + '/' + ev.maxHp, 1.3); dirty = true;
      }
      else if (ev.type === 'gate_break') {
        if (audio.playGateBreak) audio.playGateBreak(); else audio.playAltarLit();
        audio.playMidnightChime(); haptic('heavy');
        showMascotCheer('⚔ ボス出現!!', 2.6);
        showMissionToast('👑 城門破壊!! 守護者ボス LV.' + ev.bossLevel + ' 出現!!', 2.8);
        setTimeout(function () { if (screenMode === 'play' && pinball && !pinball.state.gameOver) openSynergyChoice(false); }, 650);
        dirty = true;
      }
      else if (ev.type === 'boss_hit') {
        if (audio.playBossHit) audio.playBossHit(); else audio.playCritical();
        haptic('jackpot');
        showMissionToast('💥 ボス直撃!! +50,000 (残HP ' + ev.hp + '/' + ev.maxHp + ')', 1.5); dirty = true;
      }
      else if (ev.type === 'boss_defeat') {
        if (audio.playBossDefeat) audio.playBossDefeat(); else audio.playAltarLit();
        audio.playShardShower(true);
        if (audio.playMascotChime) audio.playMascotChime('fanfare');
        haptic('heavy'); showMascotCheer('👑 ボス撃破!!', 3.2);
        if (gameMode === 3) {
          showBanner('✨ WORLD BREAKTHROUGH!! ✨', '+' + (ev.pts || 250000).toLocaleString() + ' PTS · 強化ビルドを選んで次の世界へワープ！', 1.8, false);
          setTimeout(function () { if (screenMode === 'play' && pinball && !pinball.state.gameOver) openSynergyChoice(true); }, 750);
        } else {
          showBanner('👑 GUARDIAN LV.' + ev.level + ' 撃破!! 👑', '+' + (ev.pts || 250000).toLocaleString() + ' PTS · GOLD秘宝＆ギア強化選択!!', 2.0, false);
          setTimeout(function () { if (screenMode === 'play' && !pinball.state.gameOver) openGearSelect(); }, 650);
        }
        dirty = true;
      }
      else if (ev.type === 'chrono_snipe') {
        audio.playCritical(); if (audio.playLaunch) audio.playLaunch();
        haptic('heavy'); showMascotCheer('🎯 メテオ狙撃!!', 1.8);
        dirty = true;
      }
      else if (ev.type === 'prism_split') {
        audio.playSkillShot(); haptic('jackpot');
        showMascotCheer('🔮 分身分裂!!', 1.6);
        dirty = true;
      }
      else if (ev.type === 'gravity_boost') {
        audio.playRamp(); haptic('bumper'); dirty = true;
      }
      else if (ev.type === 'element_awaken') {
        audio.playSkillShot(); haptic('jackpot');
        var elNames = ['', '🔥 灼熱メテオ球（ボス・城門2倍!!）', '⚡ 雷鳴サンダー球（稲妻連鎖!!）', '❄ 氷結クロノス球（超精密スナイプ!!）'];
        showMissionToast(elNames[ev.element] || '✦ 属性覚醒!!', 2.4);
        showMascotCheer(ev.element === 1 ? '🔥 燃えろ!!' : (ev.element === 2 ? '⚡ ビリビリ!!' : '❄ クール!!'), 2.0);
        dirty = true;
      }
      else if (ev.type === 'moon_art') {
        if (audio.playMoonArt) audio.playMoonArt(ev.kind); else audio.playAltarLit();
        audio.playShardShower(true);
        if (audio.playMascotChime) audio.playMascotChime('fanfare');
        haptic('jackpot');
        var maNames = ['✦ 分身スプリット発動!!', '⏳ クロノス・スロー発動!!', '🧲 月光マグネット発動!!'];
        showMissionToast(maNames[ev.kind] || '⚡ 必殺発動!!', 2.6);
        showMascotCheer('⚡ 必殺技!!', 2.2);
        dirty = true;
      }
      else if (ev.type === 'cannon_load') {
        if (audio.playCannonLoad) audio.playCannonLoad(); else audio.playMagnetHold();
        haptic('jackpot');
        showMascotCheer('🎯 キャノン発射!', 2.2);
        showMissionToast('🎯 月光キャノン装填!! タイミングよくタップ発射!!', 2.6); dirty = true;
      }
      else if (ev.type === 'cannon_fire') {
        if (audio.playCannonFire) audio.playCannonFire(); else audio.playLaunch();
        haptic('jackpot');
        showMissionToast('💥 キャノン発射!! +25,000', 1.4); dirty = true;
      }
      else if (ev.type === 'hurry_up_start') {
        if (audio.playHurryUp) audio.playHurryUp(false); else audio.playSkillShot();
        haptic('bumper');
        showMissionToast('🔥 HURRY UP! ' + ev.value + '✦ 上部中央を急いで撃て!!', 2.4); dirty = true;
      }
      else if (ev.type === 'hurry_up_hit') {
        if (audio.playHurryUp) audio.playHurryUp(true); else audio.playAltarLit();
        audio.playShardShower(true);
        if (audio.playMascotChime) audio.playMascotChime('fanfare');
        haptic('jackpot'); showMascotCheer('🔥 一撃GET!!', 2.4);
        showBanner('🔥 HURRY UP! 撃破!! 🔥', '+' + (ev.pts || 100000).toLocaleString() + ' PTS · +' + ev.value + '✦', 1.8, false);
        dirty = true;
      }
      else if (ev.type === 'sonar_ping') {
        if (audio.playSonarPing) audio.playSonarPing();
        haptic('bumper'); showMascotCheer('📡 SONAR PING!!', 2.0);
        showMissionToast('📡 ソナー探知!! 沈没船トレジャー出現!!', 2.2); dirty = true;
      }
      else if (ev.type === 'hydro_lift') {
        if (audio.playHydroLift) audio.playHydroLift();
        haptic('bumper'); showMascotCheer('🌊 水圧リフト!!', 1.8);
        showMissionToast('🌊 深海水圧リフト急上昇!! +85✦', 1.8); dirty = true;
      }
      else if (ev.type === 'donden_warp') {
        if (audio.playKarakuriFlip) audio.playKarakuriFlip();
        haptic('jackpot'); showMascotCheer('🌸 どんでん返し!!', 2.0);
        showMissionToast('🌸 隠し通路ワープ奇襲!! +28,000', 2.0); dirty = true;
      }
      else if (ev.type === 'shuriken_spin') {
        audio.playSpinner(); haptic('bumper');
        showMissionToast('🌀 金箔手裏剣スピン!! COMBO +2', 1.4); dirty = true;
      }
      else if (ev.type === 'taiko_hit') {
        if (audio.playTaikoDrum) audio.playTaikoDrum();
        haptic('heavy');
      }
      else if (ev.type === 'sky_updraft') {
        if (audio.playWindUpdraft) audio.playWindUpdraft();
        haptic('bumper'); showMascotCheer(lang === 'en' ? '✨ Updraft Boost!!' : '✨ 上昇気流!!', 1.8);
        showMissionToast(lang === 'en' ? '✨ Sky Updraft Boost! +18,000' : '✨ 天空上昇気流ジェット!! +18,000', 1.6); dirty = true;
      }
      else if (ev.type === 'astrolabe_orbit') {
        if (audio.playStarChime) audio.playStarChime();
        haptic('bumper');
        showMissionToast((lang === 'en' ? '🌟 Astrolabe Orbit ' : '🌟 星環オービット ') + ev.count + '/3', 1.5); dirty = true;
      }
      else if (ev.type === 'side_kickback') {
        if (audio.playSafeBounce) audio.playSafeBounce();
        haptic('jackpot');
        var sideTxt = ev.side === 'right' ? (lang === 'en' ? 'RIGHT' : '右') : (lang === 'en' ? 'LEFT' : '左');
        showMascotCheer(lang === 'en' ? ('🛡 ' + sideTxt + ' KICKBACK!!') : ('🛡 ' + sideTxt + 'サイド救済!!'), 1.8);
        showMissionToast(lang === 'en' ? ('🛡 ' + sideTxt + ' Outlane Kickback Save! (1x/ball)') : ('🛡 ' + sideTxt + 'サイドバンパー救済!!（各球1回）'), 1.8);
        dirty = true;
      }
      else if (ev.type === 'ball_lost') {
        audio.playBallLost(); dirty = true;
        if (pinball.state.ballsLeft === 1) showMascotCheer('✦ ラスト1球!!', 2.0);
      }
      else if (ev.type === 'game_over') {
        audio.playBallLost(); dirty = true;
        var tb = pinball.state.table;
        var ptsEnd = pinball.state.score || 0;
        var sh = tb ? (tb.shards || 0) : 0;
        var al = tb ? (tb.altarHits || 0) : 0;
        var isNewBest = ptsEnd > 0 && ptsEnd >= (saveData.highScore || 0);
        var playTitle = tracker && tracker.recordFinish ? tracker.recordFinish(sh, pinball.state.maxCombo || 0, al) : '⚙ 工房の見習い職人';
        persistSave();
        var col = saveMod ? saveMod.getCollectionStats(saveData) : { owned: 0, total: 12 };
        var mSum = tracker ? tracker.getSummary() : { done: 0, total: 6, stars: 0 };
        var rank = ptsEnd >= 500000 ? '★★★ RANK S' : (ptsEnd >= 200000 ? '★★☆ RANK A' : (ptsEnd >= 60000 ? '★☆☆ RANK B' : 'RANK C'));
        showBanner((isNewBest ? '👑 NEW BEST! ' : '') + ptsEnd.toLocaleString() + ' PTS', playTitle + '  ·  ' + rank, 1.4, false);
        if (resultModal) {
          var rB = document.getElementById('resBadge'), rS = document.getElementById('resScore'), rR = document.getElementById('resRank');
          var rC = document.getElementById('resCombo'), rSh = document.getElementById('resShards'), rRel = document.getElementById('resRelics');
          if (rB) rB.textContent = isNewBest ? (lang === 'en' ? '👑 NEW HIGH SCORE!!' : '👑 ハイスコア更新!!') : (lang === 'en' ? 'GAME RESULT' : 'プレイ結果');
          if (rS) rS.textContent = ptsEnd.toLocaleString() + ' PTS';
          if (rR) rR.textContent = rank + ' · ' + playTitle;
          if (rC) rC.textContent = String(pinball.state.maxCombo || 0);
          if (rSh) rSh.textContent = '✦ ' + sh.toLocaleString();
          if (rRel) rRel.textContent = col.owned + '/' + col.total;
          if (btnResReplay) btnResReplay.textContent = lang === 'en' ? '▶ PLAY AGAIN!' : '▶ もう1回プレイ！';
          if (btnResLobby) btnResLobby.textContent = lang === 'en' ? '🏛 CHOOSE ANOTHER TABLE' : '🏛 別の台・モードを選ぶ';
          setTimeout(function () { if (pinball && pinball.state.gameOver && screenMode === 'play') resultModal.classList.add('open'); }, 550);
        }
        if (isNewBest && audio.playMascotChime) audio.playMascotChime('fanfare');
        showMascotCheer(isNewBest ? '👑 ばんざーい!!' : '✦ おつかれさま!', 3.2);
      }

      // ★v10.0 標準イベントバス購読（ミッション・デイリー・マスタリー★・エクストラボール・ボールスキン解放）
      if (tracker && ev.type !== 'game_over') {
        var curShards = pinball.state.table ? (pinball.state.table.shards || 0) : 0;
        var curOwned = saveMod ? saveMod.getCollectionStats(saveData).owned : 0;
        var res = tracker.onEvent(ev, curShards, curOwned);
        if (res.missionClears && res.missionClears.length) {
          for (var mc = 0; mc < res.missionClears.length; mc++) {
            var mi = res.missionClears[mc].mission;
            if (pinball.tableApi && pinball.tableApi.addBonusShards) pinball.tableApi.addBonusShards(mi.reward);
            audio.playSkillShot(); haptic('jackpot');
            showMissionToast('✦ MISSION CLEAR! ' + mi.icon + ' ' + mi.title + ' (+' + mi.reward + '✦)', 2.8);
          }
          persistSave(); dirty = true;
        }
        if (res.dailyClears && res.dailyClears.length) {
          for (var dc = 0; dc < res.dailyClears.length; dc++) {
            var dm = res.dailyClears[dc];
            if (pinball.tableApi && pinball.tableApi.addBonusShards) pinball.tableApi.addBonusShards(dm.reward);
            audio.playSkillShot(); haptic('jackpot');
            showMissionToast('📅 デイリー達成!! ' + dm.icon + ' ' + dm.title + ' (+' + dm.reward + '✦)', 2.8);
          }
          persistSave(); dirty = true;
        }
        if (res.extraBall && pinball.grantExtraBall && ev.type !== 'extra_ball') {
          var ebEvs = [];
          if (pinball.grantExtraBall(ebEvs)) {
            audio.playAltarLit(); audio.playSkillShot(); haptic('jackpot');
            showMascotCheer('✦ +1 BALL!!', 2.4);
            showMissionToast('✦ EXTRA BALL 獲得!! (残球 ' + pinball.state.ballsLeft + ')', 2.8);
            dirty = true;
          }
        }
        if (res.skinUnlocks && res.skinUnlocks.length) {
          var skNew = res.skinUnlocks[0];
          persistSave();
          showMissionToast('✦ ボールスキン解放!! ' + skNew.icon + ' ' + skNew.name, 3.0);
          showMascotCheer('✦ 新ボール解放!', 2.6);
        }
      }
    }
    if (dirty) syncHUD();
  }

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    if (renderer) renderer.resize(w, h);
    if (fx) fx.resize(w, h);
  }
  window.addEventListener('resize', resize);
  resize(); syncTitleMeta(); syncHUD();

  if (loadingOverlay) loadingOverlay.classList.add('done');
  var lastTs = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (loadingActive) {
      var el = Math.max(0, now - loadStart);
      var realP = (scriptsReadyForLoad && renderer && renderer.getLoadProgress) ? renderer.getLoadProgress() : 0.15;
      var gpuReady = !!(scriptsReadyForLoad && (!renderer || (renderer.isReady && renderer.isReady())));
      var drawn = (renderer && renderer.getDrawnFrames) ? renderer.getDrawnFrames() : 2;
      if (gpuReady && renderer && pinball && drawn < 2) {
        // ★ローディング画面の裏で実機GPUの初回3D描画＆パイプライン構築を2フレーム完了させてからゲーム開始！
        var warmRs = pinball.getRenderState();
        warmRs.camMode = camMode;
        warmRs.viewX = 0; warmRs.viewY = 0;
        var warmCam = renderer.render(warmRs, 0.016);
        if (fx) fx.render(warmRs, warmCam, 0.016, saveData, shelfState);
        drawn = renderer.getDrawnFrames ? renderer.getDrawnFrames() : 2;
      }
      var allDone = gpuReady && (!renderer || drawn >= 2) && el >= 320;
      if (allDone || (scriptsReadyForLoad && el >= 12000)) {
        finishTableLoading();
        if (renderer && pinball) {
          var liveRs = pinball.getRenderState();
          liveRs.camMode = camMode; liveRs.viewX = 0; liveRs.viewY = 0;
          var liveCam = renderer.render(liveRs, 0.016);
          if (fx) fx.render(liveRs, liveCam, 0.016, saveData, shelfState);
        }
      } else {
        var stagePct = !scriptsReadyForLoad ? 22 : (!gpuReady ? (24 + Math.round(realP * 58)) : (84 + Math.min(14, drawn * 7)));
        if (loadSubEl) {
          if (!scriptsReadyForLoad) loadSubEl.textContent = lang === 'en' ? 'Loading table...' : 'テーブルデータ読込中...';
          else if (!gpuReady) loadSubEl.textContent = lang === 'en' ? 'Compiling 3D Shaders & Art...' : '3Dシェーダー＆絵画を準備中...';
          else loadSubEl.textContent = lang === 'en' ? 'Rendering 3D Cabinet...' : '3Dピンボール台を描画中...';
        }
        if (stagePct > loadDisplayPct) loadDisplayPct = Math.min(98, loadDisplayPct + Math.max(2, (stagePct - loadDisplayPct) * 0.35));
        setLoadingVisual(loadDisplayPct);
      }
      lastTs = now;
      return;
    }
    if (screenMode === 'lobby') {
      document.body.classList.remove('lobby-3d-live');
      if (renderer && renderer.pollReady) renderer.pollReady();
      lastTs = now;
      return;
    }
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (bannerTimer > 0 && !isPaused) { bannerTimer -= dt; if (bannerTimer <= 0) hideBanner(); }
    if (cheerTimer > 0) { cheerTimer -= dt; if (cheerTimer <= 0 && mascotCheer) mascotCheer.classList.remove('show'); }
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0 && missionToast) missionToast.classList.remove('show'); }

    if (!pinball) {
      if (fx && screenMode === 'shelf') fx.render({ time: now * 0.001 }, null, dt, saveData, shelfState);
      return;
    }

    var mf = motionFace ? motionFace.sample(now) : null;
    var evs = [];
    if (screenMode === 'play' && !isPaused) {
      var leftOn = keys.left || !!(mf && mf.left), rightOn = keys.right || !!(mf && mf.right), plungeOn = keys.plunge;
      activePointers.forEach(function (pt) {
        if (pt.plunger) plungeOn = true;
        else if (pt.side === 'left') leftOn = true;
        else rightOn = true;
      });
      var nudgeIn = pendingNudgeX || (mf ? mf.nudgeX : 0);
      evs = pinball.step(dt, { left: leftOn, right: rightOn, plungerHold: plungeOn, launchPulse: pendingLaunch, nudgeX: nudgeIn, chronoHold: chronoHold });
      if (btnChrono) {
        var cEn = Math.floor(pinball.state.chronoEnergy || 0);
        btnChrono.classList.toggle('on', cEn >= 18);
        btnChrono.textContent = (pinball.state.chronoAim && pinball.state.chronoAim.active) ? '🎯' : ('⏱' + cEn + '%');
      }
      pendingLaunch = false; pendingNudgeX = 0;
      if (gameMode === 1 && !pinball.state.gameOver) {
        pinball.state.ballSaveTimer = 2.0;
        var prevSec = Math.ceil(blitzTimer);
        blitzTimer = Math.max(0, blitzTimer - dt);
        if (Math.ceil(blitzTimer) !== prevSec) syncHUD();
        if (blitzTimer <= 0) {
          pinball.state.ballSaveTimer = 0;
          pinball.state.gameOver = true;
          evs.push({ type: 'game_over', score: pinball.state.score });
        }
      } else if (gameMode === 2 && !pinball.state.gameOver && pinball.state.table && pinball.state.table.boss && !pinball.state.table.boss.active) {
        pinball.state.table.gate.broken = true; pinball.state.table.gate.hp = 0;
        pinball.state.table.boss.active = true;
        pinball.state.table.boss.maxHp = 5 + (pinball.state.table.boss.level - 1) * 2;
        pinball.state.table.boss.hp = pinball.state.table.boss.maxHp;
      }
      handleEvents(evs);
      var tbLoop = pinball.state.table;
      var chanceOn = !!(tbLoop && tbLoop.chanceTime && tbLoop.chanceTime.active);
      var wizardOn = !!(tbLoop && tbLoop.wizard && tbLoop.wizard.active);
      var bossOn = !!(tbLoop && tbLoop.boss && tbLoop.boss.active);
      if (tbLoop && tbLoop.treasureShelf && tbLoop.treasureShelf.active && bannerTimer > 0) hideBanner();
      audio.setState(pinball.state.feverTimer > 0, pinball.state.gameOver, pinball.state.combo, chanceOn, wizardOn, bossOn);
    } else {
      if (!isPaused) pinball.state.time += dt;
      audio.setState(false, true, 0, false, false, false);
    }

    var rs = pinball.getRenderState();
    rs.camMode = camMode;
    rs.viewX = mf ? mf.viewX : 0;
    rs.viewY = mf ? mf.viewY : 0;
    if (audio.setBallSpeed) audio.setBallSpeed(screenMode === 'play' && !isPaused ? (rs.maxBallSpeed || 0) : 0);
    var cam = renderer ? renderer.render(rs, dt) : null;
    if (fx) {
      if (evs.length) fx.spawnFromEvents(evs, cam);
      fx.render(rs, cam, dt, saveData, shelfState);
    }
  }
  requestAnimationFrame(loop);
})();
