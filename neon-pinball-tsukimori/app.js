(function () {
  'use strict';

  var canvas = document.getElementById('gl');
  var fxCanvas = document.getElementById('fx');
  var camVideo = document.getElementById('camVideo');
  var camCanvas = document.getElementById('camCanvas');
  var camCtx = camCanvas.getContext('2d', { willReadFrequently: true });
  var scoreVal = document.getElementById('scoreVal');
  var bestVal = document.getElementById('bestVal');
  var trialVal = document.getElementById('trialVal');
  var ballDots = document.getElementById('ballDots');
  var worldTag = document.getElementById('worldTag');
  var btnStyle = document.getElementById('btnStyle');
  var btnMenu = document.getElementById('btnMenu');
  var btnFace = document.getElementById('btnFace');
  var btnAudio = document.getElementById('btnAudio');
  var banner = document.getElementById('banner');
  var banTitle = document.getElementById('banTitle');
  var banSub = document.getElementById('banSub');
  var camNotice = document.getElementById('camNotice');
  var camAgree = document.getElementById('camAgree');
  var camCancel = document.getElementById('camCancel');

  var titleOverlay = document.getElementById('titleOverlay');
  var titleMeta = document.getElementById('titleMeta');
  var btnPlayMain = document.getElementById('btnPlayMain');
  var btnContinue = document.getElementById('btnContinue');
  var btnStory = document.getElementById('btnStory');
  var btnVs = document.getElementById('btnVs');
  var btnTrial = document.getElementById('btnTrial');
  var btnZukan = document.getElementById('btnZukan');
  var btnSettings = document.getElementById('btnSettings');
  var btnSkip = document.getElementById('btnSkip');
  var btnZukanPrev = document.getElementById('btnZukanPrev');
  var btnZukanStyle = document.getElementById('btnZukanStyle');
  var btnZukanBack = document.getElementById('btnZukanBack');
  var btnZukanNext = document.getElementById('btnZukanNext');
  var settingsModal = document.getElementById('settingsModal');
  var setStyle = document.getElementById('setStyle');
  var setStyleVal = document.getElementById('setStyleVal');
  var setSound = document.getElementById('setSound');
  var setSoundVal = document.getElementById('setSoundVal');
  var setNod = document.getElementById('setNod');
  var setNodVal = document.getElementById('setNodVal');
  var setHaptics = document.getElementById('setHaptics');
  var setHapticsVal = document.getElementById('setHapticsVal');
  var setSens = document.getElementById('setSens');
  var setSensVal = document.getElementById('setSensVal');
  var setReset = document.getElementById('setReset');
  var setClose = document.getElementById('setClose');

  var renderer = null;
  try { renderer = window.NeonPinballRenderer.createRenderer(canvas, window.NeonPinballShaders); } catch (_) { renderer = null; }
  var fx = window.NeonPinballFX ? window.NeonPinballFX.createFX(fxCanvas) : null;
  var pinball = window.NeonPinballPhysics.createPinball();
  var audio = window.NeonPinballAudio.createAudio();
  var faceEngine = window.NeonPinballFace.createFacePinball({});
  var storyMod = window.NeonTsukimoriStory;
  var saveStore = storyMod ? storyMod.createSaveStore() : null;
  var saveData = saveStore ? saveStore.load() : { storyStage: 0, clearedCount: 0, highScore: 0, trialBest: 0, vsWins: 0, perfectFlips: 0, endingSeen: false, settings: { sound: true, nodFlip: true, haptics: true, sensitivity: 1.0 } };
  var cutscene = storyMod ? storyMod.createCutscenePlayer(function (sp) { if (audio.playVoice) audio.playVoice(sp); }) : null;

  var VS_WORLDS = [1, 2, 10, 18];
  var screenMode = 'title'; // 'title' | 'cutscene' | 'play' | 'zukan'
  var gameMode = 'story';   // 'story' | 'vs' | 'trial'
  var zukanState = { open: false, idx: 0, talkTimer: 0, quoteIdx: 0 };
  var vsIdx = 0;
  var trialTimer = 0;
  var resetConfirm = false;

  var mediaStream = null;
  var faceCamActive = false;
  var camSessionId = 0; // Codex PR #70 対策：古い非同期Promiseの競合・誤停止を完全防止
  var faceRadarAge = 0;
  var lumBuf = new Uint8Array(128 * 80);
  var bannerTimer = 0;
  var blinkFlash = 0;

  var activePointers = new Map();
  var keys = { left: false, right: false, plunge: false };
  var pendingLaunch = false;
  var pendingNudgeX = 0;

  if (saveData.highScore > pinball.state.highScore) pinball.state.highScore = saveData.highScore;

  function persistSave() {
    if (pinball.state.highScore > saveData.highScore) saveData.highScore = pinball.state.highScore;
    if (saveStore) saveData = saveStore.save(saveData);
    syncTitleMeta();
  }

  function haptic(kind) {
    if (saveData.settings && saveData.settings.haptics === false) return;
    if (window.NeonNativeHaptics && typeof window.NeonNativeHaptics.trigger === 'function') {
      try { window.NeonNativeHaptics.trigger(kind); return; } catch (_) {}
    }
    if (navigator && typeof navigator.vibrate === 'function') {
      var pat = kind === 'jackpot' ? [20, 16, 40] : (kind === 'bumper' ? 12 : 8);
      try { navigator.vibrate(pat); } catch (_) {}
    }
  }

  function ensureAudioFromSetting() {
    if (saveData.settings && saveData.settings.sound !== false && !audio.isEnabled()) {
      audio.enable();
      btnAudio.classList.add('on');
    }
  }

  function showBanner(title, sub, sec, interactive) {
    banTitle.textContent = title;
    banSub.textContent = sub || '';
    banner.classList.add('show');
    banner.classList.toggle('interactive', !!interactive);
    bannerTimer = interactive ? -1 : (sec || 1.8);
  }
  function hideBanner() { banner.classList.remove('show', 'interactive'); bannerTimer = 0; }

  function setScreenMode(mode) {
    screenMode = mode;
    zukanState.open = mode === 'zukan';
    document.body.classList.toggle('in-title', mode === 'title');
    document.body.classList.toggle('in-cutscene', mode === 'cutscene');
    document.body.classList.toggle('in-zukan', mode === 'zukan');
    if (titleOverlay) titleOverlay.classList.toggle('hidden', mode !== 'title');
    if (mode === 'title') {
      activePointers.clear();
      keys.left = keys.right = keys.plunge = false;
      hideBanner();
      syncTitleMeta();
    }
  }

  function syncTitleMeta() {
    if (!btnContinue || !titleMeta) return;
    var hasCont = saveStore ? saveStore.hasContinue(saveData) : false;
    btnContinue.classList.toggle('hidden', !hasCont);
    if (hasCont) {
      var parts = ['STAGE ' + ((saveData.storyStage % 24) + 1) + '/24'];
      if (saveData.highScore > 0) parts.push('★ ' + saveData.highScore.toLocaleString());
      if (saveData.vsWins > 0) parts.push('VS ' + saveData.vsWins + '勝');
      if (saveData.trialBest > 0) parts.push('TRIAL ' + saveData.trialBest.toLocaleString());
      titleMeta.textContent = parts.join('  ·  ');
    } else {
      titleMeta.textContent = '';
    }
  }

  function syncSettingsUI() {
    var s = saveData.settings || {};
    var ks = (s.koroStyle === 'a' || s.koroStyle === 'b' || s.koroStyle === '3d') ? s.koroStyle : '3d';
    if (window.NeonTsukimoriPortraits && window.NeonTsukimoriPortraits.setKoroStyle) {
      window.NeonTsukimoriPortraits.setKoroStyle(ks);
    }
    if (btnStyle) btnStyle.textContent = ks === '3d' ? 'コロ3D' : (ks === 'b' ? 'コロB' : 'コロA');
    if (setStyleVal) setStyleVal.textContent = ks === '3d' ? '3D (高精細ベイク)' : (ks === 'b' ? 'B (アニメRPG)' : 'A (3D立体絵)');
    if (setSoundVal) setSoundVal.textContent = s.sound !== false ? 'ON' : 'OFF';
    if (setNodVal) setNodVal.textContent = s.nodFlip !== false ? 'ON' : 'OFF';
    if (setHapticsVal) setHapticsVal.textContent = s.haptics !== false ? 'ON' : 'OFF';
    if (setSensVal) {
      var v = s.sensitivity || 1.0;
      setSensVal.textContent = v < 0.9 ? '低' : (v > 1.15 ? '高' : '中');
    }
    if (setReset) setReset.textContent = resetConfirm ? '本当にもう一度タップで初期化' : 'セーブデータ初期化';
  }

  function toggleKoroStyle() {
    var cur = saveData.settings.koroStyle || '3d';
    saveData.settings.koroStyle = cur === '3d' ? 'a' : (cur === 'a' ? 'b' : '3d');
    persistSave();
    syncSettingsUI();
    if (audio.playTarget) audio.playTarget();
    haptic('bumper');
  }

  function formatTrialTime(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var mm = String(Math.floor(s / 60)).padStart(2, '0');
    var ss = String(s % 60).padStart(2, '0');
    return mm + ':' + ss;
  }

  function getCabinetLabel() {
    var mg = pinball.state.moonGate;
    var idx = mg ? (mg.cabinetTheme || 0) : 0;
    if (window.TsukimoriCabinetArt && window.TsukimoriCabinetArt.getTheme) {
      return window.TsukimoriCabinetArt.getTheme(idx).label;
    }
    return ['月時計・真鍮', '星祭りの金時計', 'からくり魔法陣'][idx % 3];
  }

  function syncHUD() {
    var st = pinball.state;
    var mg = st.moonGate;
    if (mg && mg.enabled && gameMode !== 'trial') {
      scoreVal.textContent = '✦ ' + (mg.shards || 0).toLocaleString();
      if (bestVal) {
        var colInfo = (storyMod && storyMod.getCollectionStats) ? storyMod.getCollectionStats(saveData) : { owned: 0, total: 12 };
        bestVal.textContent = 'お宝 ' + colInfo.owned + '/' + colInfo.total + '  ·  祭壇 ' + (mg.altarHits || 0) + '回';
      }
    } else {
      scoreVal.textContent = String(st.score).padStart(6, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      if (bestVal) {
        if (gameMode === 'trial') bestVal.textContent = saveData.trialBest > 0 ? ('TRIAL ★ ' + saveData.trialBest.toLocaleString()) : '90s TRIAL';
        else if (gameMode === 'vs') bestVal.textContent = 'VS ' + (saveData.vsWins || 0) + '勝';
        else bestVal.textContent = st.highScore > 0 ? ('★ ' + st.highScore.toLocaleString()) : '';
      }
    }
    if (trialVal) {
      trialVal.classList.toggle('show', gameMode === 'trial');
      if (gameMode === 'trial') trialVal.textContent = formatTrialTime(trialTimer);
    }
    if (gameMode === 'trial') {
      ballDots.innerHTML = '';
    } else {
      var html = '';
      for (var i = 0; i < 3; i++) html += '<span class="dot' + (i < st.ballsLeft ? '' : ' off') + '"></span>';
      ballDots.innerHTML = html;
    }
    worldTag.textContent = (mg && mg.enabled) ? ('筐体：' + getCabinetLabel() + ' ▸') : (st.world.name + ' ▸');
  }

  function startMode(mode, stageOverride) {
    gameMode = mode;
    ensureAudioFromSetting();
    pinball.resetGame();
    if (saveData.highScore > pinball.state.highScore) pinball.state.highScore = saveData.highScore;

    if (mode === 'grand') {
      pinball.setWorld(0);
      setScreenMode('play');
      syncHUD();
      showBanner('TSUKIMORI MOON GATE', '星の鍵穴 → 月の扉OPEN → 祭壇点灯でお宝GET！', 1.6, false);
    } else if (mode === 'story') {
      var stg = typeof stageOverride === 'number' ? stageOverride : 0;
      pinball.setWorld(stg);
      saveData.storyStage = pinball.state.worldIdx;
      persistSave();
      var sceneKey = (typeof stageOverride !== 'number' && storyMod) ? storyMod.getSceneForStage(stg) : null;
      if (sceneKey && cutscene) {
        setScreenMode('cutscene');
        cutscene.start(sceneKey, function () {
          setScreenMode('play');
          syncHUD();
          showBanner('TSUKIMORI MOON GATE', '星の鍵穴 → 月の扉OPEN → 祭壇点灯でお宝GET！', 1.4, false);
        });
      } else {
        setScreenMode('play');
        syncHUD();
        showBanner(pinball.state.world.name, 'STAGE ' + (pinball.state.worldIdx + 1) + ' / 24', 1.2, false);
      }
    } else if (mode === 'vs') {
      vsIdx = 0;
      pinball.setWorld(VS_WORLDS[vsIdx]);
      setScreenMode('play');
      syncHUD();
      showBanner('VS DUEL', pinball.state.world.name, 1.2, false);
    } else if (mode === 'trial') {
      trialTimer = 90.0;
      pinball.setWorld(0);
      setScreenMode('play');
      syncHUD();
      showBanner('90s TRIAL', 'SCORE ATTACK', 1.2, false);
    }
  }

  function finishTrial() {
    pinball.state.gameOver = true;
    var sc = pinball.state.score;
    var isBest = sc > (saveData.trialBest || 0);
    if (isBest) saveData.trialBest = sc;
    persistSave();
    audio.playJackpot();
    haptic('jackpot');
    syncHUD();
    showBanner((isBest ? '★ ' : '') + sc.toLocaleString(), 'TIME UP · ↻', 0, true);
  }

  function resize() {
    var w = window.innerWidth || 640, h = window.innerHeight || 480, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer) renderer.resize(w, h, dpr);
    if (fx) fx.resize(w, h, dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function stopTracks(stream) {
    if (stream) stream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
  }

  function stopCamera() {
    camSessionId++;
    faceCamActive = false;
    faceRadarAge = 0;
    blinkFlash = 0;
    btnFace.classList.remove('on');
    if (camNotice) camNotice.classList.remove('show');
    faceEngine.reset();
    stopTracks(mediaStream);
    mediaStream = null;
    camVideo.srcObject = null;
  }

  async function startCameraSafe() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    var mySession = ++camSessionId;
    if (camNotice) camNotice.classList.remove('show');
    var stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });
      if (mySession !== camSessionId || document.hidden) { stopTracks(stream); return; }
      stopTracks(mediaStream);
      mediaStream = stream;
      camVideo.srcObject = stream;
      await camVideo.play();
      if (mySession !== camSessionId || document.hidden) { stopTracks(stream); if (mediaStream === stream) { mediaStream = null; camVideo.srcObject = null; } return; }
      faceCamActive = true;
      faceRadarAge = 0;
      blinkFlash = 0;
      faceEngine.reset();
      btnFace.classList.add('on');
      ensureAudioFromSetting();
    } catch (_) {
      stopTracks(stream);
      if (mySession === camSessionId) stopCamera();
    }
  }

  function captureLuma() {
    if (!faceCamActive || camVideo.readyState < 2) return null;
    camCtx.drawImage(camVideo, 0, 0, 128, 80);
    var d = camCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, j = 0; i < lumBuf.length; i++, j += 4) {
      lumBuf[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    }
    return { w: 128, h: 80, lum: lumBuf };
  }

  // Title Menu & Settings Events
  if (btnPlayMain) btnPlayMain.addEventListener('click', function () { startMode('grand'); });
  if (btnContinue) btnContinue.addEventListener('click', function () { startMode('story', saveData.storyStage || 0); });
  if (btnStory) btnStory.addEventListener('click', function () { startMode('story'); });
  if (btnVs) btnVs.addEventListener('click', function () { startMode('vs'); });
  if (btnTrial) btnTrial.addEventListener('click', function () { startMode('trial'); });
  if (btnZukan) btnZukan.addEventListener('click', function () {
    ensureAudioFromSetting();
    zukanState.talkTimer = 0;
    setScreenMode('zukan');
  });
  if (btnSkip) btnSkip.addEventListener('click', function (e) {
    e.stopPropagation();
    if (cutscene && cutscene.isPlaying()) cutscene.skip();
  });
  if (btnZukanPrev) btnZukanPrev.addEventListener('click', function () {
    zukanState.idx = (zukanState.idx - 1 + 6) % 6;
    zukanState.talkTimer = 0;
    if (audio.playTarget) audio.playTarget();
  });
  if (btnZukanNext) btnZukanNext.addEventListener('click', function () {
    zukanState.idx = (zukanState.idx + 1) % 6;
    zukanState.talkTimer = 0;
    if (audio.playTarget) audio.playTarget();
  });
  if (btnStyle) btnStyle.addEventListener('click', function (e) { e.stopPropagation(); toggleKoroStyle(); });
  if (btnZukanStyle) btnZukanStyle.addEventListener('click', function () {
    zukanState.idx = 0;
    zukanState.talkTimer = 1.8;
    toggleKoroStyle();
  });
  if (btnZukanBack) btnZukanBack.addEventListener('click', function () { setScreenMode('title'); });
  if (btnSettings) btnSettings.addEventListener('click', function () {
    resetConfirm = false;
    syncSettingsUI();
    settingsModal.classList.add('show');
  });
  if (setStyle) setStyle.addEventListener('click', function () { toggleKoroStyle(); });
  if (setClose) setClose.addEventListener('click', function () { settingsModal.classList.remove('show'); });
  if (setSound) setSound.addEventListener('click', function () {
    saveData.settings.sound = saveData.settings.sound === false ? true : false;
    if (saveData.settings.sound) { audio.enable(); btnAudio.classList.add('on'); }
    else { audio.disable(); btnAudio.classList.remove('on'); }
    persistSave(); syncSettingsUI();
  });
  if (setNod) setNod.addEventListener('click', function () {
    saveData.settings.nodFlip = saveData.settings.nodFlip === false ? true : false;
    persistSave(); syncSettingsUI();
  });
  if (setHaptics) setHaptics.addEventListener('click', function () {
    saveData.settings.haptics = saveData.settings.haptics === false ? true : false;
    persistSave(); syncSettingsUI();
  });
  if (setSens) setSens.addEventListener('click', function () {
    var cur = saveData.settings.sensitivity || 1.0;
    saveData.settings.sensitivity = cur < 0.9 ? 1.0 : (cur > 1.15 ? 0.75 : 1.35);
    persistSave(); syncSettingsUI();
  });
  if (setReset) setReset.addEventListener('click', function () {
    if (!resetConfirm) { resetConfirm = true; syncSettingsUI(); return; }
    resetConfirm = false;
    if (saveStore) saveData = saveStore.clear();
    pinball.state.highScore = 0;
    syncSettingsUI(); syncTitleMeta(); syncHUD();
  });

  if (btnMenu) btnMenu.addEventListener('click', function (e) {
    e.stopPropagation();
    if (gameMode === 'story') saveData.storyStage = pinball.state.worldIdx;
    persistSave();
    if (cutscene && cutscene.isPlaying()) cutscene.skip();
    setScreenMode('title');
  });

  // 1タップで3種の精巧な筐体デザイン（月時計・真鍮／星祭りの金時計／からくり魔法陣）をライブ切替！
  worldTag.addEventListener('click', function (e) {
    e.stopPropagation();
    ensureAudioFromSetting();
    var mg = pinball.state.moonGate;
    if (mg && mg.enabled && pinball.cycleCabinetTheme) {
      pinball.cycleCabinetTheme();
      audio.playWorldShift();
      haptic('bumper');
      syncHUD();
      showBanner(getCabinetLabel(), '', 0.65, false);
      return;
    }
    if (gameMode === 'vs') {
      vsIdx = (vsIdx + 1) % VS_WORLDS.length;
      pinball.setWorld(VS_WORLDS[vsIdx]);
    } else {
      pinball.nextWorld();
      if (gameMode === 'story') { saveData.storyStage = pinball.state.worldIdx; persistSave(); }
    }
    audio.playWorldShift();
    haptic('bumper');
    syncHUD();
    showBanner(pinball.state.world.name, '', 0.9, false);
  });

  btnFace.addEventListener('click', function (e) {
    e.stopPropagation();
    if (faceCamActive) { stopCamera(); return; }
    if (camNotice) camNotice.classList.add('show');
    else startCameraSafe();
  });
  if (camAgree) camAgree.addEventListener('click', function (e) { e.stopPropagation(); startCameraSafe(); });
  if (camCancel) camCancel.addEventListener('click', function (e) { e.stopPropagation(); camNotice.classList.remove('show'); });

  btnAudio.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.isEnabled()) {
      audio.disable(); btnAudio.classList.remove('on');
      saveData.settings.sound = false;
    } else {
      audio.enable(); btnAudio.classList.add('on');
      saveData.settings.sound = true;
    }
    persistSave(); syncSettingsUI();
  });

  banner.addEventListener('click', function () {
    if (screenMode === 'play' && pinball.state.gameOver) {
      startMode(gameMode, gameMode === 'story' ? pinball.state.worldIdx : undefined);
    }
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (screenMode === 'title') return;
    if (screenMode === 'cutscene' && cutscene) {
      if (cutscene.tapAdvance) cutscene.tapAdvance(); else cutscene.advance();
      return;
    }
    if (screenMode === 'zukan') {
      ensureAudioFromSetting();
      zukanState.talkTimer = 2.6;
      zukanState.quoteIdx = (zukanState.quoteIdx || 0) + 1;
      var zItem = storyMod && storyMod.ZUKAN_CAST ? storyMod.ZUKAN_CAST[zukanState.idx % storyMod.ZUKAN_CAST.length] : null;
      if (zItem && audio.playVoice) { audio.playVoice(zItem.id); setTimeout(function () { audio.playVoice(zItem.id); }, 90); }
      haptic('bumper');
      return;
    }
    ensureAudioFromSetting();
    if (pinball.state.gameOver) {
      startMode(gameMode, gameMode === 'story' ? pinball.state.worldIdx : undefined);
      return;
    }
    var vw = window.innerWidth || 640, vh = window.innerHeight || 480;
    var isPlungerZone = pinball.state.balls.some(function (b) { return b.inLane; }) && (e.clientX > vw * 0.72 && e.clientY > vh * 0.55);
    activePointers.set(e.pointerId, {
      x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY,
      downMs: performance.now(), side: e.clientX < vw * 0.5 ? 'left' : 'right', plunger: isPlungerZone
    });
  });

  window.addEventListener('pointermove', function (e) {
    var pt = activePointers.get(e.pointerId);
    if (pt) { pt.x = e.clientX; pt.y = e.clientY; }
  });

  function onPointerEnd(e) {
    var pt = activePointers.get(e.pointerId);
    if (!pt) return;
    activePointers.delete(e.pointerId);
    if (screenMode !== 'play') return;
    var dtMs = performance.now() - pt.downMs;
    var dx = e.clientX - pt.startX, dy = e.clientY - pt.startY;
    if (pinball.state.balls.some(function (b) { return b.inLane; }) && dtMs < 240 && Math.hypot(dx, dy) < 28) {
      pendingLaunch = true;
    } else if (dtMs < 240 && dy < -55) {
      pendingNudgeX = dx > 20 ? 1 : (dx < -20 ? -1 : 0.4);
    }
  }
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);

  window.addEventListener('keydown', function (e) {
    if (screenMode === 'cutscene' && cutscene && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault(); if (cutscene.tapAdvance) cutscene.tapAdvance(); else cutscene.advance(); return;
    }
    if (screenMode === 'zukan' && e.key === 'Escape') { setScreenMode('title'); return; }
    if (screenMode !== 'play') return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = true;
    if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); keys.plunge = true; }
    if (e.key === 'w' || e.key === 'W') { pinball.nextWorld(); syncHUD(); }
    if (e.key === 'r' || e.key === 'R') { startMode(gameMode, gameMode === 'story' ? pinball.state.worldIdx : undefined); }
    if (e.key === 'Escape') { persistSave(); setScreenMode('title'); }
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = false;
    if (e.key === ' ' || e.key === 'ArrowDown') keys.plunge = false;
  });

  // 画面非表示で必ず完全停止（復帰だけでは絶対に自動再開しない）
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { persistSave(); stopCamera(); audio.disable(); btnAudio.classList.remove('on'); }
  });
  window.addEventListener('pagehide', function () { persistSave(); stopCamera(); audio.disable(); });

  syncSettingsUI();
  syncTitleMeta();
  syncHUD();
  setScreenMode('title');

  function handleEvents(evs) {
    var hudDirty = false;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (ev.type === 'flipper_up') audio.playFlipper(ev.charged);
      else if (ev.type === 'perfect_flip') {
        if (audio.playCritical) audio.playCritical();
        haptic('jackpot'); hudDirty = true;
        saveData.perfectFlips = (saveData.perfectFlips || 0) + 1;
        persistSave();
      }
      else if (ev.type === 'launch') { audio.playLaunch(); haptic('bumper'); }
      else if (ev.type === 'bumper') { audio.playBumper(ev.combo); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'slingshot') { audio.playSlingshot(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'target' || ev.type === 'core_hit' || ev.type === 'brick_break') { audio.playTarget(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'vs_block') { audio.playSlingshot(); haptic('bumper'); }
      else if (ev.type === 'vs_goal') { audio.playJackpot(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'vs_concede') { audio.playBallLost(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'vs_victory') {
        audio.playMultiball(); haptic('jackpot'); hudDirty = true;
        saveData.vsWins = (saveData.vsWins || 0) + 1;
        persistSave();
        if (gameMode === 'vs') {
          vsIdx = (vsIdx + 1) % VS_WORLDS.length;
          pinball.setWorld(VS_WORLDS[vsIdx]);
          showBanner('VS VICTORY!', pinball.state.world.name, 1.4, false);
        }
      }
      else if (ev.type === 'tower_collapse') { audio.playMultiball(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'vortex_in' || ev.type === 'warp_portal') { audio.playVortex(); haptic('bumper'); }
      else if (ev.type === 'rollover') { if (audio.playRollover) audio.playRollover(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'rollover_clear') { audio.playJackpot(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'post_save') { if (audio.playSafeBounce) audio.playSafeBounce(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'keyhole') { if (audio.playKeyhole) audio.playKeyhole(ev.opens); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'door_open') { if (audio.playDoorOpen) audio.playDoorOpen(); haptic('bumper'); }
      else if (ev.type === 'door_bounce') { audio.playTarget(); haptic('bumper'); }
      else if (ev.type === 'drop_bank_clear') { audio.playJackpot(); if (audio.playShardShower) audio.playShardShower(true); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'workshop_in' || ev.type === 'star_rail_in') { if (audio.playWorkshopIn) audio.playWorkshopIn(ev.starRail); haptic(ev.starRail ? 'jackpot' : 'bumper'); }
      else if (ev.type === 'heartbeat') { if (audio.playHeartbeat) audio.playHeartbeat(ev.fast); haptic('bumper'); }
      else if (ev.type === 'altar_lit') {
        if (audio.playAltarLit) audio.playAltarLit();
        if (audio.playShardShower) audio.playShardShower(true);
        saveData.altarHits = (saveData.altarHits || 0) + 1;
        persistSave();
        haptic('jackpot'); hudDirty = true;
      }
      else if (ev.type === 'near_miss') { if (audio.playSafeBounce) audio.playSafeBounce(); hudDirty = true; }
      else if (ev.type === 'shelf_tick') { if (audio.playShelfTick) audio.playShelfTick(); }
      else if (ev.type === 'shelf_rim_wobble') { if (audio.playHeartbeat) audio.playHeartbeat(true); haptic('bumper'); }
      else if (ev.type === 'chest_upgrade') { if (audio.playChestUpgrade) audio.playChestUpgrade(); haptic('jackpot'); }
      else if (ev.type === 'chest_open') {
        if (audio.playChestOpen) audio.playChestOpen(ev.grade);
        if (audio.playShardShower) audio.playShardShower(ev.grade === 'gold');
        if (storyMod && storyMod.registerItems && ev.items) {
          storyMod.registerItems(saveData, ev.items);
          persistSave();
        }
        haptic('jackpot'); hudDirty = true;
      }
      else if (ev.type === 'quest_step_clear') { audio.playJackpot(); if (audio.playShardShower) audio.playShardShower(true); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'quest_complete') { if (audio.playAltarLit) audio.playAltarLit(); if (audio.playShardShower) audio.playShardShower(true); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'shard_burst') {
        if (audio.playShardShower && !ev.big) audio.playShardShower(false);
        saveData.totalShards = (saveData.totalShards || 0) + (ev.shards || 0);
        hudDirty = true;
      }
      else if (ev.type === 'luno_ring') { if (audio.playLunoRing) audio.playLunoRing(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'yakumo_weak') { audio.playJackpot(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'hyper_rail' || ev.type === 'gate_boost' || ev.type === 'sky_ramp') { audio.playLaunch(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'spin_tick') { audio.playTarget(); hudDirty = true; }
      else if (ev.type === 'mochi_grab' || ev.type === 'rabbit_ability') { audio.playMochi(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'rabbit_bounce' || ev.type === 'rabbit_catch') { audio.playRabbitBounce(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'rabbit_throw') { audio.playLaunch(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'ult_start') { if (audio.playUltStart) audio.playUltStart(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'ult_fire') { if (audio.playUltFire) audio.playUltFire(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'ult_guard_reflect') { if (audio.playGuardReflect) audio.playGuardReflect(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'moon_counter' || ev.type === 'table_grow' || ev.type === 'lunar_break') { audio.playJackpot(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'clutch_slow') { haptic('bumper'); }
      else if (ev.type === 'world_shift') {
        audio.playWorldShift(); hudDirty = true;
        if (gameMode === 'story') {
          var prevStage = saveData.storyStage || 0;
          saveData.clearedCount = Math.max(saveData.clearedCount || 0, prevStage + 1);
          saveData.storyStage = pinball.state.worldIdx;
          if (prevStage === 23 && pinball.state.worldIdx === 0 && cutscene) {
            saveData.endingSeen = true;
            persistSave();
            setScreenMode('cutscene');
            cutscene.start('ending', function () { setScreenMode('title'); });
          } else {
            // プレイ中のテンポを絶対に切らない！途中イベントで強制中断せず盤面内で爽快に次世界へ移行
            persistSave();
            showBanner('STAGE CLEAR!  →  ' + ev.world.name, 'STAGE ' + (pinball.state.worldIdx + 1) + ' / 24', 1.35, false);
          }
        } else {
          showBanner(ev.world.name, '', 0.9, false);
        }
      }
      else if (ev.type === 'jackpot' || ev.type === 'bank_clear') { audio.playJackpot(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'multiball') { audio.playMultiball(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'nudge') { audio.playNudge(); haptic('bumper'); }
      else if (ev.type === 'ball_lost') {
        audio.playBallLost(); hudDirty = true;
        if (gameMode === 'trial' && trialTimer > 0) {
          pinball.state.ballsLeft = 3;
          pinball.state.gameOver = false;
        }
      }
      else if (ev.type === 'game_over') {
        if (gameMode === 'trial' && trialTimer > 0) {
          pinball.state.ballsLeft = 3;
          pinball.state.gameOver = false;
          pinball.state.balls = [{ x: 10.62, z: 16.5, vx: 0, vz: 0, inLane: true, stuckT: 0, lastX: 10.62, lastZ: 16.5, rampT: 0, elev: 0 }];
        } else {
          audio.playBallLost();
          hudDirty = true;
          persistSave();
          var sc = ev.score || 0;
          var mg = pinball.state.moonGate;
          var shards = mg ? (mg.shards || 0) : 0;
          var altarHits = mg ? (mg.altarHits || 0) : 0;
          var colStat = (storyMod && storyMod.getCollectionStats) ? storyMod.getCollectionStats(saveData) : { owned: 0, total: 12 };
          var rank = (shards >= 1500 || sc >= 80000) ? '★★★ RANK S' : ((shards >= 600 || sc >= 30000) ? '★★☆ RANK A' : ((shards >= 200 || sc >= 10000) ? '★☆☆ RANK B' : 'RANK C'));
          var titleTxt = (mg && mg.enabled) ? ('✦ ' + shards.toLocaleString() + ' 星のかけら') : ('SCORE ' + sc.toLocaleString());
          var detail = rank + '  ·  祭壇 ' + altarHits + '回  ·  お宝 ' + colStat.owned + '/' + colStat.total + '  ·  ↻ タップでもういちど';
          showBanner(titleTxt, detail, 0, true);
        }
      }
    }
    if (hudDirty) syncHUD();
  }

  var lastTs = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) hideBanner();
    }

    if (screenMode === 'cutscene' && cutscene) {
      cutscene.step(dt);
    }

    var leftOn = false, rightOn = false, plungerHold = false;
    var faceTilt = 0, moonCharge = 0, eyeHold = 0;
    var faceLeft = false, faceRight = false;
    var evs = [];

    if (screenMode === 'play') {
      leftOn = keys.left; rightOn = keys.right; plungerHold = keys.plunge;
      activePointers.forEach(function (pt) {
        if (pt.plunger) plungerHold = true;
        else if (pt.side === 'left') leftOn = true;
        else rightOn = true;
      });

      if (blinkFlash > 0) blinkFlash = Math.max(0, blinkFlash - dt * 3.5);
      if (faceCamActive) {
        faceRadarAge += dt;
        var frame = captureLuma();
        if (frame) {
          var fo = faceEngine.step(frame, camVideo, dt, now);
          var sens = (saveData.settings && saveData.settings.sensitivity) || 1.0;
          faceTilt = Math.max(-1, Math.min(1, (fo.tilt || 0) * sens));
          moonCharge = fo.moonCharge || 0;
          eyeHold = fo.eyeHold || 0;
          if (faceTilt < -0.14) faceLeft = true;
          if (faceTilt >  0.14) faceRight = true;
          if (fo.nodFlip && (!saveData.settings || saveData.settings.nodFlip !== false)) {
            if (faceTilt < -0.08) faceLeft = true;
            else if (faceTilt > 0.08) faceRight = true;
            else { faceLeft = true; faceRight = true; }
          }
          if (fo.longBlink && pinball.state.balls.some(function (b) { return b.inLane; })) {
            pendingLaunch = true;
            blinkFlash = 1.0;
          }
        }
      }

      if (gameMode === 'trial' && !pinball.state.gameOver) {
        var prevSec = Math.ceil(trialTimer);
        trialTimer = Math.max(0, trialTimer - dt);
        if (Math.ceil(trialTimer) !== prevSec && trialVal) trialVal.textContent = formatTrialTime(trialTimer);
        if (trialTimer <= 0) finishTrial();
      }

      evs = pinball.step(dt, {
        left: leftOn || faceLeft,
        right: rightOn || faceRight,
        plungerHold: plungerHold,
        launchPulse: pendingLaunch,
        nudgeX: pendingNudgeX,
        gravTilt: faceCamActive ? faceTilt : 0,
        moonCharge: faceCamActive ? moonCharge : 0
      });
      pendingLaunch = false;
      pendingNudgeX = 0;

      handleEvents(evs);
      var mgLoop = pinball.state.moonGate;
      var chanceOn = !!(mgLoop && mgLoop.chanceTime && mgLoop.chanceTime.active);
      if (mgLoop && mgLoop.treasureShelf && mgLoop.treasureShelf.active && bannerTimer > 0) {
        bannerTimer = 0;
        hideBanner();
      }
      audio.setState(pinball.state.feverTimer > 0, pinball.state.gameOver, pinball.state.world.bgmRoot, pinball.state.combo, pinball.state.world.isBoss, chanceOn);
    } else {
      // タイトル画面・カットシーン・ずかん中も時間を滑らかに進行！
      pinball.state.time += dt;
      if (zukanState.talkTimer > 0) zukanState.talkTimer = Math.max(0, zukanState.talkTimer - dt);
      audio.setState(false, true, pinball.state.world.bgmRoot, 0, false, false);
    }

    var rs = pinball.getRenderState();
    var cam = renderer ? renderer.render(rs, dt) : null;
    if (fx) {
      if (evs.length) fx.spawnFromEvents(evs, cam);
      var radarAlpha = faceRadarAge < 4.0 ? 1.0 : Math.max(0, 1.0 - (faceRadarAge - 4.0) * 0.8);
      var csState = (screenMode === 'cutscene' && cutscene) ? cutscene.getState() : null;
      fx.render(rs, cam, dt, {
        on: screenMode === 'play' && faceCamActive,
        videoEl: camVideo,
        tilt: faceTilt,
        left: faceLeft,
        right: faceRight,
        blinkFlash: blinkFlash,
        eyeHold: eyeHold,
        radarAlpha: radarAlpha
      }, csState, saveData, zukanState);
    }
  }

  requestAnimationFrame(loop);
})();
