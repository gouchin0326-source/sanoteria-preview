(function () {
  'use strict';

  var StorageMod = window.NeonBeatStorage;
  var SynthMod = window.NeonBeatSynth;
  var FpsMod = window.NeonFpsScaler;
  var ModesMod = window.NeonBeatModes;
  var TrackerMod = window.FaceMicroTracker;

  var SENSITIVITY_PRESETS = {
    stealth: { reachPxX: 5.5, reachPxY: 4.2, reachZ: 0.13, deadzonePx: 0.35, holdMs: 360 },
    normal:  { reachPxX: 7.5, reachPxY: 5.5, reachZ: 0.16, deadzonePx: 0.45, holdMs: 420 },
    wide:    { reachPxX: 11.0, reachPxY: 8.0, reachZ: 0.22, deadzonePx: 0.55, holdMs: 480 }
  };

  var storage = StorageMod.createStorage();
  var synth = SynthMod.createSynth();
  var engine = ModesMod.createEngine();
  var scaler = FpsMod.createScaler({
    maxDpr: Math.min(2, window.devicePixelRatio || 1.5),
    minDpr: 0.65,
    initialDpr: Math.min(1.5, window.devicePixelRatio || 1.25)
  });
  var tracker = TrackerMod.createTracker(SENSITIVITY_PRESETS.stealth);

  var canvas = document.getElementById('beatCanvas');
  var ctx = canvas.getContext('2d', { alpha: false });

  var screenHome = document.getElementById('screenHome');
  var screenCalib = document.getElementById('screenCalib');
  var screenHud = document.getElementById('screenHud');
  var modalPause = document.getElementById('modalPause');
  var modalResult = document.getElementById('modalResult');
  var modalSettings = document.getElementById('modalSettings');

  var homeStars = document.getElementById('homeStars');
  var songGrid = document.getElementById('songGrid');
  var scaleRow = document.getElementById('scaleRow');
  var studioStat = document.getElementById('studioStat');
  var camBanner = document.getElementById('camBanner');
  var camStatusDot = document.getElementById('camStatusDot');
  var camStatusTitle = document.getElementById('camStatusTitle');
  var camStatusSub = document.getElementById('camStatusSub');
  var btnCamOpen = document.getElementById('btnCamOpen');
  var btnCamStop = document.getElementById('btnCamStop');
  var btnMute = document.getElementById('btnMute');

  var camVideo = document.getElementById('camVideo');
  var camOverlay = document.getElementById('camOverlay');
  var camOverlayCtx = camOverlay.getContext('2d');
  var calibLockBadge = document.getElementById('calibLockBadge');
  var calibError = document.getElementById('calibError');
  var meterX = document.getElementById('meterX');
  var meterY = document.getElementById('meterY');
  var meterZ = document.getElementById('meterZ');
  var meterSw = document.getElementById('meterSw');
  var valX = document.getElementById('valX');
  var valY = document.getElementById('valY');
  var valZ = document.getElementById('valZ');
  var valSw = document.getElementById('valSw');

  var hudModeLabel = document.getElementById('hudModeLabel');
  var hudScore = document.getElementById('hudScore');
  var hudCombo = document.getElementById('hudCombo');
  var hudFever = document.getElementById('hudFever');
  var hudOverdrive = document.getElementById('hudOverdrive');
  var hudTime = document.getElementById('hudTime');
  var hudAcc = document.getElementById('hudAcc');
  var hudFps = document.getElementById('hudFps');
  var hudTrackDot = document.getElementById('hudTrackDot');
  var hudInputHint = document.getElementById('hudInputHint');
  var btnHudRecenter = document.getElementById('btnHudRecenter');

  var pauseSubtitle = document.getElementById('pauseSubtitle');
  var btnPauseRecalib = document.getElementById('btnPauseRecalib');

  var resModeTitle = document.getElementById('resModeTitle');
  var resRank = document.getElementById('resRank');
  var resStars = document.getElementById('resStars');
  var resFullCombo = document.getElementById('resFullCombo');
  var resNewRecord = document.getElementById('resNewRecord');
  var resMainLabel = document.getElementById('resMainLabel');
  var resScore = document.getElementById('resScore');
  var resStats = document.getElementById('resStats');
  var resUnlockBanner = document.getElementById('resUnlockBanner');
  var resUnlockName = document.getElementById('resUnlockName');
  var btnResNext = document.getElementById('btnResNext');

  var segSensitivity = document.getElementById('segSensitivity');
  var chkInvertX = document.getElementById('chkInvertX');
  var chkInvertY = document.getElementById('chkInvertY');
  var rngVolume = document.getElementById('rngVolume');
  var valVolume = document.getElementById('valVolume');
  var themePicker = document.getElementById('themePicker');
  var chkShowFps = document.getElementById('chkShowFps');
  var btnWipeData = document.getElementById('btnWipeData');

  var appState = 'home'; // 'home' | 'playing' | 'paused' | 'result'
  var currentRun = { type: 'song', songIdx: 0 };
  var viewBounds = { w: 375, h: 667 };
  var wipeConfirmTimer = null;

  var camStream = null;
  var camActive = false;
  var capCanvas = document.createElement('canvas');
  capCanvas.width = 128;
  capCanvas.height = 80;
  var capCtx = capCanvas.getContext('2d', { willReadFrequently: true });
  var lumBuf = new Uint8Array(128 * 80);
  var pendingAutoLock = false;
  var lastTrackerOut = null;

  var face = { x: 0, y: 0, z: 0 };
  var pointer = { active: false, x: 0, y: 0, z: 0 };
  var keys = {};

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function resizeCanvas() {
    var dpr = scaler.getDpr();
    var w = Math.max(320, window.innerWidth || 375);
    var h = Math.max(320, window.innerHeight || 667);
    viewBounds.w = w;
    viewBounds.h = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function applySettings() {
    var s = storage.getSettings();
    synth.setVolume(s.volume);
    tracker.configure(SENSITIVITY_PRESETS[s.sensitivity] || SENSITIVITY_PRESETS.stealth);
    engine.setStudioScale(s.studioScale || 'penta');

    var themes = storage.unlockedThemes();
    var activeTheme = themes.find(function (t) { return t.id === s.theme && t.unlocked; }) || themes[0];
    document.documentElement.style.setProperty('--accent', activeTheme.accent);
    document.documentElement.style.setProperty('--glow', activeTheme.glow);
    engine.setTheme(activeTheme.accent, activeTheme.glow);

    hudFps.classList.toggle('hidden', !s.showFps);

    Array.prototype.forEach.call(scaleRow.querySelectorAll('.scale-chip'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-scale') === s.studioScale);
    });
    Array.prototype.forEach.call(segSensitivity.querySelectorAll('.seg-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-val') === s.sensitivity);
    });
    chkInvertX.checked = !!s.invertX;
    chkInvertY.checked = !!s.invertY;
    rngVolume.value = String(Math.round(s.volume * 100));
    valVolume.textContent = Math.round(s.volume * 100) + '%';
    chkShowFps.checked = !!s.showFps;
    renderThemePicker(themes, activeTheme.id);
  }

  function renderThemePicker(themes, activeId) {
    themePicker.innerHTML = '';
    themes.forEach(function (t) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-btn' + (t.id === activeId ? ' active' : '');
      btn.disabled = !t.unlocked;
      btn.innerHTML =
        '<span class="theme-swatch" style="background:linear-gradient(135deg,' + t.accent + ',' + t.glow + ')"></span>' +
        '<span><strong>' + t.name + '</strong><small>' + (t.unlocked ? (t.id === activeId ? '使用中' : '選択可能') : '★' + t.unlockStars + 'で解放') + '</small></span>';
      btn.addEventListener('click', function () {
        if (!t.unlocked) return;
        synth.init();
        synth.playUiClick();
        storage.updateSettings({ theme: t.id });
        applySettings();
      });
      themePicker.appendChild(btn);
    });
  }

  function renderHome() {
    var st = storage.getState();
    homeStars.textContent = String(storage.totalStars());
    studioStat.textContent = 'セッション ' + st.studioSessions + ' 回 · 顔/指の動きがそのまま和音と光になる';

    songGrid.innerHTML = '';
    ModesMod.SONGS.forEach(function (song, idx) {
      var rec = st.songs[song.id] || { bestScore: 0, bestStars: 0, bestAcc: 0, fullCombo: false };
      var starsHtml = '';
      for (var i = 1; i <= 3; i++) starsHtml += i <= rec.bestStars ? '★' : '<span class="off">★</span>';

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'song-card';
      card.setAttribute('role', 'listitem');
      card.style.setProperty('--song-accent', song.accent);
      card.innerHTML =
        '<div class="song-bpm"><strong>' + song.bpm + '</strong><span>BPM</span></div>' +
        '<div class="song-meta"><div class="song-title-row"><strong>' + song.title + '</strong><span class="diff-tag">' + song.diff + '</span></div><span>' + song.sub + '</span></div>' +
        '<div class="song-right"><div class="song-stars">' + starsHtml + '</div><span class="song-best">' +
        (rec.bestScore > 0 ? rec.bestScore.toLocaleString() + ' · ' + rec.bestAcc + '%' : 'PLAY ▶') + '</span>' +
        (rec.fullCombo ? '<span class="fc-mini">👑 FC</span>' : '') + '</div>';
      card.addEventListener('click', function () { startGame('song', idx); });
      songGrid.appendChild(card);
    });
    updateCamUi();
  }

  function updateCamUi() {
    var locked = !!(lastTrackerOut && lastTrackerOut.locked && !lastTrackerOut.lost);
    camBanner.classList.toggle('active', camActive);
    camStatusDot.className = 'status-dot' + (camActive ? (locked ? ' live' : ' warn') : '');
    btnCamStop.classList.toggle('hidden', !camActive);
    btnCamOpen.textContent = camActive ? '🎯 再調整' : '📷 3D顔カメラON';
    btnHudRecenter.classList.toggle('hidden', !camActive);
    btnPauseRecalib.classList.toggle('hidden', !camActive);

    if (camActive) {
      camStatusTitle.textContent = locked ? '3D顔カメラ稼働中（X / Y / Z 追尾）' : '3D顔カメラ起動中（正面ロック待機）';
      camStatusSub.textContent = '数ミリの顔移動で捕捉・前傾ZでOVERDRIVE×1.35・長瞬きでDROP';
      hudTrackDot.className = 'status-dot ' + (locked ? 'live' : 'warn');
      hudInputHint.textContent = locked ? '3D顔操作ON（前傾Z加速・長瞬きDROP）' : '顔を正面に映して「🎯正面」をタップ';
    } else {
      camStatusTitle.textContent = 'タッチ / マウス操作モード';
      camStatusSub.textContent = '3D顔カメラONで「数ミリの顔動き＋前傾Z加速＋瞬きDROP」操作';
      hudTrackDot.className = 'status-dot';
      hudInputHint.textContent = 'ドラッグで捕捉 / ホイール・EキーでZ加速';
    }
  }

  function showCalibError(msg) {
    calibError.textContent = msg;
    calibError.classList.toggle('hidden', !msg);
  }

  function describeCamError(err) {
    var name = (err && err.name) || '';
    if (!window.isSecureContext) return 'HTTPS環境ではないためカメラを起動できません。HTTPS URLで開くか、そのままタッチ/マウス操作で遊べます。';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') return 'カメラ権限が拒否されました。ブラウザ設定で許可するか、タッチ/マウス操作のまま全曲プレイできます。';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'フロントカメラが見つかりませんでした。タッチ/マウス操作で全曲そのままプレイできます。';
    return 'カメラを起動できませんでした（' + (name || '非対応環境') + '）。タッチ/マウス操作でそのままプレイできます。';
  }

  async function startCamera() {
    showCalibError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showCalibError('このブラウザはカメラAPIに対応していません。タッチ/マウス操作で全モード遊べます。');
      return false;
    }
    var attempts = [
      { video: { facingMode: { ideal: 'user' }, width: { ideal: 320 }, height: { ideal: 240 } }, audio: false },
      { video: { facingMode: 'user' }, audio: false },
      { video: true, audio: false }
    ];
    var stream = null, lastErr = null;
    for (var i = 0; i < attempts.length; i++) {
      try { stream = await navigator.mediaDevices.getUserMedia(attempts[i]); break; } catch (e) { lastErr = e; }
    }
    if (!stream) { showCalibError(describeCamError(lastErr)); return false; }
    stopCamera();
    camStream = stream;
    camVideo.srcObject = stream;
    try { await camVideo.play(); } catch (_) {}
    camActive = true;
    pendingAutoLock = true;
    tracker.reset();
    updateCamUi();
    return true;
  }

  function stopCamera() {
    if (camStream) {
      try { camStream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (_) {}
      camStream = null;
    }
    try { camVideo.srcObject = null; } catch (_) {}
    camActive = false;
    lastTrackerOut = null;
    updateCamUi();
  }

  function captureLuminance() {
    if (!camActive || camVideo.readyState < 2 || !camVideo.videoWidth) return false;
    capCtx.save();
    capCtx.translate(128, 0);
    capCtx.scale(-1, 1);
    capCtx.drawImage(camVideo, 0, 0, 128, 80);
    capCtx.restore();
    var img = capCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, p = 0; i < 10240; i++, p += 4) {
      lumBuf[i] = (img[p] * 77 + img[p + 1] * 150 + img[p + 2] * 29) >> 8;
    }
    return true;
  }

  function lockFaceCenter() {
    if (!captureLuminance()) return false;
    tracker.lock({ w: 128, h: 80, lum: lumBuf });
    pendingAutoLock = false;
    synth.init();
    synth.playUiClick();
    updateCamUi();
    return true;
  }

  function drawCalibrationOverlay(out) {
    camOverlayCtx.clearRect(0, 0, 256, 160);
    var sx = 2, sy = 2;
    if (!out || !out.locked || out.lost) {
      camOverlayCtx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      camOverlayCtx.lineWidth = 2;
      camOverlayCtx.setLineDash([6, 4]);
      camOverlayCtx.strokeRect(128 - 44, 72 - 36, 88, 72);
      camOverlayCtx.setLineDash([]);
      calibLockBadge.textContent = camActive ? (out && out.lost ? '見失い・正面へ戻してください' : '正面ロック待ち') : 'カメラ未起動';
      return;
    }
    var sc = out.scaleZ || 1;
    var mz = out.zones.main;
    camOverlayCtx.strokeStyle = '#2de1a0';
    camOverlayCtx.lineWidth = 2.5;
    camOverlayCtx.strokeRect((mz.x - mz.w * 0.5) * sx, (mz.y - mz.h * 0.5) * sy, mz.w * sx, mz.h * sy);

    camOverlayCtx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    camOverlayCtx.lineWidth = 1.4;
    [out.zones.eyeL, out.zones.eyeR, out.zones.mouth].forEach(function (z) {
      camOverlayCtx.strokeRect((z.x - z.w * 0.5) * sx, (z.y - z.h * 0.5) * sy, z.w * sx, z.h * sy);
    });

    camOverlayCtx.fillStyle = '#38bdf8';
    camOverlayCtx.beginPath();
    camOverlayCtx.arc(out.ax * sx, out.ay * sy, 4, 0, Math.PI * 2);
    camOverlayCtx.fill();
    calibLockBadge.textContent = 'LOCKED · Z ' + (sc * 100).toFixed(0) + '%';

    var swCharge = Math.max(out.blinkGauge || 0, out.mouthGauge || 0);
    meterX.style.width = ((out.dx * 0.5 + 0.5) * 100).toFixed(1) + '%';
    meterY.style.width = ((out.dy * 0.5 + 0.5) * 100).toFixed(1) + '%';
    meterZ.style.width = ((out.dz * 0.5 + 0.5) * 100).toFixed(1) + '%';
    meterSw.style.width = (clamp(swCharge, 0, 1) * 100).toFixed(1) + '%';
    valX.textContent = out.dx.toFixed(2);
    valY.textContent = out.dy.toFixed(2);
    valZ.textContent = out.dz.toFixed(2);
    valSw.textContent = Math.round(clamp(swCharge, 0, 1) * 100) + '%';
  }

  function startGame(type, songIdx) {
    synth.init();
    synth.playUiClick();
    currentRun = { type: type, songIdx: songIdx || 0 };
    appState = 'playing';

    screenHome.classList.add('hidden');
    screenCalib.classList.add('hidden');
    modalPause.classList.add('hidden');
    modalResult.classList.add('hidden');
    modalSettings.classList.add('hidden');
    screenHud.classList.remove('hidden');

    if (type === 'song') {
      engine.startSong(songIdx || 0);
      var s = ModesMod.SONGS[songIdx || 0];
      hudModeLabel.textContent = s.title + ' · ' + s.bpm + ' BPM';
    } else {
      engine.startStudio();
      hudModeLabel.textContent = 'FREE AIR SYNTH';
    }
    updateCamUi();
  }

  function pauseGame() {
    if (appState !== 'playing') return;
    appState = 'paused';
    synth.silence();
    pauseSubtitle.textContent = hudModeLabel.textContent + ' を一時停止中';
    modalPause.classList.remove('hidden');
  }

  function resumeGame() {
    if (appState !== 'paused') return;
    synth.init();
    synth.playUiClick();
    appState = 'playing';
    modalPause.classList.add('hidden');
  }

  function goHome() {
    synth.silence();
    appState = 'home';
    engine.startAttract();
    screenHud.classList.add('hidden');
    modalPause.classList.add('hidden');
    modalResult.classList.add('hidden');
    screenCalib.classList.add('hidden');
    screenHome.classList.remove('hidden');
    renderHome();
  }

  function showResult() {
    appState = 'result';
    screenHud.classList.add('hidden');
    modalResult.classList.remove('hidden');

    var prevUnlocked = storage.unlockedThemes().filter(function (t) { return t.unlocked; }).map(function (t) { return t.id; });
    var res = engine.getResult();
    var isNewRecord = false;

    if (res.mode === 'song') {
      var saved = storage.recordSongResult(res.song.id, res.score, res.stars, res.maxCombo, res.accuracyPct, res.fullCombo);
      isNewRecord = saved.isNewRecord;
      resModeTitle.textContent = res.song.title + ' · ' + res.song.bpm + ' BPM';
      resMainLabel.textContent = 'SCORE';
      resScore.textContent = res.score.toLocaleString();
      resFullCombo.classList.toggle('hidden', !res.fullCombo);
      resStats.innerHTML =
        '<div class="stat-chip"><span>ACCURACY</span><strong>' + res.accuracyPct + '%</strong></div>' +
        '<div class="stat-chip"><span>MAX COMBO</span><strong>' + res.maxCombo + '</strong></div>' +
        '<div class="stat-chip"><span>P / G / M</span><strong>' + res.perfect + '/' + res.great + '/' + res.miss + '</strong></div>';
      btnResNext.classList.toggle('hidden', res.song.num >= ModesMod.SONGS.length);
    } else {
      var sessions = storage.recordStudio();
      resModeTitle.textContent = 'FREE AIR SYNTH COMPLETE';
      resMainLabel.textContent = 'CHORD BLOOMS';
      resScore.textContent = String(res.blooms);
      resFullCombo.classList.add('hidden');
      resStats.innerHTML =
        '<div class="stat-chip"><span>TIME</span><strong>60s</strong></div>' +
        '<div class="stat-chip"><span>BLOOMS</span><strong>' + res.blooms + '</strong></div>' +
        '<div class="stat-chip"><span>SESSIONS</span><strong>' + sessions + '</strong></div>';
      btnResNext.classList.add('hidden');
    }

    resRank.textContent = res.rank;
    var starText = '';
    for (var i = 1; i <= 3; i++) starText += i <= res.stars ? '★' : '☆';
    resStars.textContent = starText;
    resNewRecord.classList.toggle('hidden', !isNewRecord);

    var newlyUnlocked = storage.unlockedThemes().filter(function (t) {
      return t.unlocked && prevUnlocked.indexOf(t.id) === -1;
    });
    if (newlyUnlocked.length > 0) {
      resUnlockName.textContent = newlyUnlocked.map(function (t) { return t.name; }).join(' / ');
      resUnlockBanner.classList.remove('hidden');
    } else {
      resUnlockBanner.classList.add('hidden');
    }

    synth.playFanfare(res.rank === 'LIVE' ? 'A' : res.rank);
    applySettings();
  }

  function triggerPulse() {
    if (appState !== 'playing') return;
    synth.init();
    engine.onPulse(face, viewBounds, synth);
  }

  function updateHud() {
    var h = engine.getHud();
    if (h.mode === 'studio') {
      hudScore.textContent = h.studioNote;
      hudCombo.classList.add('hidden');
      hudFever.classList.add('hidden');
      hudOverdrive.classList.add('hidden');
      hudAcc.textContent = 'BLOOM ' + h.studioBlooms;
    } else {
      hudScore.textContent = h.score.toLocaleString();
      hudCombo.textContent = 'COMBO ×' + h.combo;
      hudCombo.classList.toggle('hidden', h.combo < 2);
      hudFever.classList.toggle('hidden', !h.fever);
      hudOverdrive.classList.toggle('hidden', !h.overdrive);
      hudAcc.textContent = 'ACC ' + h.accuracyPct + '%';
    }
    hudTime.textContent = String(h.timeLeft);
    hudTime.classList.toggle('low', h.timeLeft <= 10);
  }

  // Wiring
  scaleRow.addEventListener('click', function (e) {
    var btn = e.target.closest('.scale-chip');
    if (!btn) return;
    synth.init();
    synth.playUiClick();
    storage.updateSettings({ studioScale: btn.getAttribute('data-scale') });
    applySettings();
  });

  document.getElementById('btnPlayStudio').addEventListener('click', function () { startGame('studio', 0); });

  btnCamOpen.addEventListener('click', async function () {
    synth.init();
    synth.playUiClick();
    screenCalib.classList.remove('hidden');
    if (!camActive) await startCamera();
  });
  btnCamStop.addEventListener('click', function () { synth.init(); synth.playUiClick(); stopCamera(); });
  document.getElementById('btnCalibClose').addEventListener('click', function () { screenCalib.classList.add('hidden'); });
  document.getElementById('btnLockCenter').addEventListener('click', function () { if (!camActive) { startCamera(); return; } lockFaceCenter(); });
  document.getElementById('btnCalibDone').addEventListener('click', function () {
    if (camActive && (!lastTrackerOut || !lastTrackerOut.locked)) lockFaceCenter();
    screenCalib.classList.add('hidden');
    updateCamUi();
  });

  btnMute.addEventListener('click', function () {
    synth.init();
    var next = !synth.isMuted();
    synth.setMuted(next);
    btnMute.textContent = next ? '🔇' : '🔊';
    if (!next) synth.playUiClick();
  });

  document.getElementById('btnSettings').addEventListener('click', function () {
    synth.init(); synth.playUiClick(); applySettings(); modalSettings.classList.remove('hidden');
  });
  document.getElementById('btnSettingsClose').addEventListener('click', function () { modalSettings.classList.add('hidden'); });

  document.getElementById('btnPause').addEventListener('click', pauseGame);
  document.getElementById('btnResume').addEventListener('click', resumeGame);
  document.getElementById('btnPauseRecalib').addEventListener('click', function () {
    modalPause.classList.add('hidden'); screenCalib.classList.remove('hidden');
  });
  document.getElementById('btnPauseRetry').addEventListener('click', function () { startGame(currentRun.type, currentRun.songIdx); });
  document.getElementById('btnPauseHome').addEventListener('click', goHome);

  btnResNext.addEventListener('click', function () {
    startGame('song', Math.min(ModesMod.SONGS.length - 1, currentRun.songIdx + 1));
  });
  document.getElementById('btnResRetry').addEventListener('click', function () { startGame(currentRun.type, currentRun.songIdx); });
  document.getElementById('btnResHome').addEventListener('click', goHome);
  document.getElementById('btnPulse').addEventListener('click', triggerPulse);
  btnHudRecenter.addEventListener('click', lockFaceCenter);

  segSensitivity.addEventListener('click', function (e) {
    var btn = e.target.closest('.seg-btn');
    if (!btn) return;
    synth.init(); synth.playUiClick();
    storage.updateSettings({ sensitivity: btn.getAttribute('data-val') });
    applySettings();
  });
  chkInvertX.addEventListener('change', function () { storage.updateSettings({ invertX: chkInvertX.checked }); });
  chkInvertY.addEventListener('change', function () { storage.updateSettings({ invertY: chkInvertY.checked }); });
  rngVolume.addEventListener('input', function () {
    storage.updateSettings({ volume: Number(rngVolume.value) / 100 });
    applySettings();
  });
  chkShowFps.addEventListener('change', function () {
    storage.updateSettings({ showFps: chkShowFps.checked });
    applySettings();
  });

  btnWipeData.addEventListener('click', function () {
    if (!wipeConfirmTimer) {
      btnWipeData.textContent = '⚠ 本当に初期化しますか？（もう1回タップ）';
      wipeConfirmTimer = setTimeout(function () {
        wipeConfirmTimer = null;
        btnWipeData.textContent = '🗑 ローカル記録をすべて初期化';
      }, 3500);
      return;
    }
    clearTimeout(wipeConfirmTimer);
    wipeConfirmTimer = null;
    storage.wipeAll();
    btnWipeData.textContent = '✓ 初期化しました';
    setTimeout(function () { btnWipeData.textContent = '🗑 ローカル記録をすべて初期化'; }, 1500);
    applySettings();
    renderHome();
  });

  // Touch / Mouse / Keyboard fallback
  function updatePointer(clientX, clientY) {
    pointer.x = clamp((clientX / Math.max(1, viewBounds.w) - 0.5) * 2.2, -1, 1);
    pointer.y = clamp((clientY / Math.max(1, viewBounds.h) - 0.5) * 2.2, -1, 1);
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (appState !== 'playing') return;
    synth.init();
    pointer.active = true;
    updatePointer(e.clientX, e.clientY);
  });
  window.addEventListener('pointermove', function (e) {
    if (!pointer.active || appState !== 'playing') return;
    updatePointer(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function () { pointer.active = false; });
  window.addEventListener('pointercancel', function () { pointer.active = false; });
  window.addEventListener('wheel', function (e) {
    if (appState !== 'playing' || camActive) return;
    pointer.z = clamp(pointer.z - Math.sign(e.deltaY) * 0.25, -1, 1);
  }, { passive: true });
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (appState === 'playing' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); triggerPulse(); }
    else if (appState === 'playing' && e.code === 'Escape') pauseGame();
    else if (appState === 'paused' && e.code === 'Escape') resumeGame();
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  // Lifecycle safety
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (appState === 'playing') pauseGame();
      synth.silence();
      if (camActive) stopCamera();
    }
  });
  window.addEventListener('pagehide', function () { synth.silence(); stopCamera(); });
  window.addEventListener('resize', resizeCanvas);

  var lastTime = performance.now();
  function frame(now) {
    var dt = clamp((now - lastTime) / 1000, 0.001, 0.06);
    lastTime = now;

    var scaled = scaler.tick(dt);
    if (scaled.changed) resizeCanvas();
    if (!hudFps.classList.contains('hidden')) {
      hudFps.textContent = scaled.fps + ' FPS · ' + scaled.dpr.toFixed(2) + 'x';
    }

    var st = storage.getSettings();
    var ix = st.invertX ? -1 : 1;
    var iy = st.invertY ? -1 : 1;

    if (camActive && captureLuminance()) {
      var frameObj = { w: 128, h: 80, lum: lumBuf };
      if (pendingAutoLock) {
        tracker.lock(frameObj);
        pendingAutoLock = false;
        updateCamUi();
      }
      var out = tracker.step(frameObj, now);
      lastTrackerOut = out;
      if (out.locked && !out.lost) {
        face.x = clamp(out.dx * ix, -1, 1);
        face.y = clamp(out.dy * iy, -1, 1);
        face.z = clamp(out.dz, -1, 1);
        if (out.switchEvent && appState === 'playing') triggerPulse();
      }
      if (!screenCalib.classList.contains('hidden')) drawCalibrationOverlay(out);
    } else {
      var kx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
      var ky = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
      var kz = (keys.KeyE || keys.ShiftLeft ? 1 : 0) - (keys.KeyQ ? 1 : 0);
      var tx = kx !== 0 ? kx : (pointer.active ? pointer.x : pointer.x * 0.96);
      var ty = ky !== 0 ? ky : (pointer.active ? pointer.y : pointer.y * 0.96);
      if (!pointer.active && kx === 0 && ky === 0) { pointer.x *= 0.92; pointer.y *= 0.92; }
      pointer.z *= 0.985;
      var tz = kz !== 0 ? kz : pointer.z;
      face.x += (tx * ix - face.x) * Math.min(1, dt * 12);
      face.y += (ty * iy - face.y) * Math.min(1, dt * 12);
      face.z += (tz - face.z) * Math.min(1, dt * 8);
      if (!screenCalib.classList.contains('hidden')) drawCalibrationOverlay(null);
    }

    if (appState !== 'paused') {
      var justFinished = engine.update(dt, face, viewBounds, synth);
      if (justFinished && appState === 'playing') showResult();
    }

    engine.render(ctx, viewBounds, now * 0.001, face);
    if (appState === 'playing') updateHud();
    requestAnimationFrame(frame);
  }

  applySettings();
  resizeCanvas();
  engine.startAttract();
  renderHome();
  requestAnimationFrame(frame);
})();
