(function () {
  'use strict';

  var HybridMod = window.NeonHybridFace;
  var StorageMod = window.NeonMarbleStorage;
  var AudioMod = window.NeonMarbleAudio;
  var ShadersMod = window.NeonMarbleShaders;
  var GlMod = window.NeonMarbleRenderer;
  var LevelsMod = window.NeonMarbleLevels;
  var PhysMod = window.NeonMarblePhysics;

  var SENS = {
    video:  { reachPxX: 4.5, reachPxY: 3.4, reachZ: 0.13 },
    gentle: { reachPxX: 6.8, reachPxY: 5.0, reachZ: 0.16 },
    wide:   { reachPxX: 9.8, reachPxY: 7.4, reachZ: 0.22 }
  };

  var storage = StorageMod.createStorage();
  var audio = AudioMod.createAudio();
  var face = HybridMod.createHybrid(SENS.video);
  var glCanvas = document.getElementById('glCanvas');
  var hiddenCam = document.getElementById('hiddenCam');

  var glRenderer = null;
  try { glRenderer = GlMod.createRenderer(glCanvas, ShadersMod); } catch (_) { glRenderer = null; }

  var screenHome = document.getElementById('screenHome');
  var screenHud = document.getElementById('screenHud');
  var modalClear = document.getElementById('modalClear');
  var modalSettings = document.getElementById('modalSettings');

  var homeStars = document.getElementById('homeStars');
  var levelGrid = document.getElementById('levelGrid');
  var camBanner = document.getElementById('camBanner');
  var camDot = document.getElementById('camDot');
  var camTitle = document.getElementById('camTitle');
  var camSub = document.getElementById('camSub');
  var btnCamToggle = document.getElementById('btnCamToggle');
  var btnMute = document.getElementById('btnMute');

  var hudLvTitle = document.getElementById('hudLvTitle');
  var hudStars = document.getElementById('hudStars');
  var hudTime = document.getElementById('hudTime');
  var hudFps = document.getElementById('hudFps');
  var hudDot = document.getElementById('hudDot');
  var hudHint = document.getElementById('hudHint');
  var btnRecenter = document.getElementById('btnRecenter');

  var clrTitle = document.getElementById('clrTitle');
  var clrStars = document.getElementById('clrStars');
  var clrBestBadge = document.getElementById('clrBestBadge');
  var clrTime = document.getElementById('clrTime');
  var clrStats = document.getElementById('clrStats');
  var clrUnlock = document.getElementById('clrUnlock');
  var clrUnlockName = document.getElementById('clrUnlockName');
  var btnClrNext = document.getElementById('btnClrNext');

  var segSens = document.getElementById('segSens');
  var chkInvX = document.getElementById('chkInvX');
  var chkInvY = document.getElementById('chkInvY');
  var rngVol = document.getElementById('rngVol');
  var valVol = document.getElementById('valVol');
  var marblePicker = document.getElementById('marblePicker');
  var chkFps = document.getElementById('chkFps');
  var btnWipe = document.getElementById('btnWipe');

  var appState = 'home'; // 'home' | 'playing' | 'cleared'
  var currentLvIdx = 0;
  var world = PhysMod.createWorld(LevelsMod.LEVELS[0]);
  var viewW = 375, viewH = 667;
  var wipeTimer = null;

  // Ephemeral camera capture
  var camStream = null, camActive = false, pendingAutoLock = false;
  var capCanvas = document.createElement('canvas');
  capCanvas.width = 128; capCanvas.height = 80;
  var capCtx = capCanvas.getContext('2d', { willReadFrequently: true });
  var lumBuf = new Uint8Array(128 * 80);

  var liveInput = HybridMod.emptyState('touch');
  var pointer = { active: false, x: 0, y: 0 };
  var keys = {};

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function resize() {
    viewW = Math.max(320, window.innerWidth || 375);
    viewH = Math.max(320, window.innerHeight || 667);
    if (glRenderer) glRenderer.resize(viewW, viewH);
  }

  function activeMarbleColor() {
    var s = storage.getSettings();
    var m = storage.unlockedMarbles().find(function (x) { return x.id === s.marble && x.unlocked; }) || storage.MARBLES[0];
    return m.col;
  }

  function applySettings() {
    var s = storage.getSettings();
    audio.setVolume(s.volume);
    face.configure(SENS[s.sensitivity] || SENS.video);
    hudFps.classList.toggle('hidden', !s.showFps);

    Array.prototype.forEach.call(segSens.querySelectorAll('.seg-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-val') === s.sensitivity);
    });
    chkInvX.checked = !!s.invertX;
    chkInvY.checked = !!s.invertY;
    rngVol.value = String(Math.round(s.volume * 100));
    valVol.textContent = Math.round(s.volume * 100) + '%';
    chkFps.checked = !!s.showFps;

    marblePicker.innerHTML = '';
    storage.unlockedMarbles().forEach(function (m) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'marble-btn' + (s.marble === m.id ? ' active' : '');
      btn.disabled = !m.unlocked;
      btn.innerHTML = '<strong>💎 ' + m.name + '</strong><small>' + (m.unlocked ? (s.marble === m.id ? '使用中' : '選択可能') : '★' + m.unlockStars + 'で解放') + '</small>';
      btn.addEventListener('click', function () {
        if (!m.unlocked) return;
        audio.init(); audio.playUiClick();
        storage.updateSettings({ marble: m.id });
        applySettings();
      });
      marblePicker.appendChild(btn);
    });
  }

  function renderHome() {
    var st = storage.getState();
    homeStars.textContent = String(storage.totalStars());
    levelGrid.innerHTML = '';
    LevelsMod.LEVELS.forEach(function (lv, idx) {
      var rec = st.levels[lv.id] || { bestTimeSec: 0, bestStars: 0 };
      var wMeta = LevelsMod.WORLDS[lv.worldIdx] || LevelsMod.WORLDS[0];
      var sHtml = '';
      for (var i = 1; i <= 3; i++) sHtml += i <= rec.bestStars ? '★' : '<span class="off">★</span>';
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'lv-card';
      card.setAttribute('role', 'listitem');
      card.style.setProperty('--lv-col', wMeta.accent);
      card.innerHTML =
        '<div class="lv-num">' + lv.num + '</div>' +
        '<div class="lv-meta"><strong>' + lv.title + '</strong><span>' + wMeta.name + ' · ' + lv.sub + '</span></div>' +
        '<div class="lv-right"><div class="lv-stars">' + sHtml + '</div><span class="lv-time">' +
        (rec.bestTimeSec > 0 ? rec.bestTimeSec.toFixed(1) + 's' : 'PLAY ▶') + '</span></div>';
      card.addEventListener('click', function () { startLevel(idx); });
      levelGrid.appendChild(card);
    });
    updateCamUi();
  }

  function updateCamUi() {
    camBanner.classList.toggle('active', camActive);
    camDot.className = 'status-dot' + (camActive ? ' live' : '');
    hudDot.className = 'status-dot' + (camActive ? ' live' : '');
    btnCamToggle.textContent = camActive ? 'カメラ停止' : '📷 顔微傾けON';
    btnRecenter.classList.toggle('hidden', !camActive);
    if (camActive) {
      camTitle.textContent = '顔微傾けON（' + (face.getProvider() === 'mediapipe' ? 'MediaPipe 52軸' : '0モデル微細追跡') + '）';
      camSub.textContent = 'スマホを持ったまま数ミリ首を傾けて転がす・まばたきでホップ';
      hudHint.textContent = '数ミリ首傾けで転がる · まばたきでホップ';
    } else {
      camTitle.textContent = 'タッチ / ドラッグ操作モード';
      camSub.textContent = '顔カメラONでスマホを持ったまま数ミリ首傾け＋まばたきホップ操作';
      hudHint.textContent = 'ドラッグで盤面傾斜 · タップ/Spaceでホップ';
    }
  }

  async function toggleCamera() {
    if (camActive) { stopCamera(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      camSub.textContent = 'このブラウザはカメラ非対応のためタッチ操作で遊べます';
      return;
    }
    var attempts = [
      { video: { facingMode: { ideal: 'user' }, width: { ideal: 320 }, height: { ideal: 240 } }, audio: false },
      { video: { facingMode: 'user' }, audio: false },
      { video: true, audio: false }
    ];
    var stream = null;
    for (var i = 0; i < attempts.length; i++) {
      try { stream = await navigator.mediaDevices.getUserMedia(attempts[i]); break; } catch (_) {}
    }
    if (!stream) {
      camSub.textContent = 'カメラ権限が拒否されたためタッチ操作のまま全ステージ遊べます';
      return;
    }
    camStream = stream;
    hiddenCam.srcObject = stream;
    try { await hiddenCam.play(); } catch (_) {}
    camActive = true;
    pendingAutoLock = true;
    face.reset();
    updateCamUi();
  }

  function stopCamera() {
    if (camStream) { try { camStream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (_) {} camStream = null; }
    try { hiddenCam.srcObject = null; } catch (_) {}
    camActive = false;
    updateCamUi();
  }

  function captureLuminance() {
    if (!camActive || hiddenCam.readyState < 2 || !hiddenCam.videoWidth) return false;
    capCtx.save(); capCtx.translate(128, 0); capCtx.scale(-1, 1);
    capCtx.drawImage(hiddenCam, 0, 0, 128, 80); capCtx.restore();
    var img = capCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, p = 0; i < 10240; i++, p += 4) lumBuf[i] = (img[p] * 77 + img[p + 1] * 150 + img[p + 2] * 29) >> 8;
    return true;
  }

  function startLevel(idx) {
    audio.init(); audio.playUiClick();
    currentLvIdx = clamp(idx || 0, 0, LevelsMod.LEVELS.length - 1);
    var lv = LevelsMod.LEVELS[currentLvIdx];
    world = PhysMod.createWorld(lv);
    appState = 'playing';
    screenHome.classList.add('hidden');
    modalClear.classList.add('hidden');
    modalSettings.classList.add('hidden');
    screenHud.classList.remove('hidden');
    hudLvTitle.textContent = 'STAGE ' + lv.num + ' · ' + lv.title;
    updateCamUi();
  }

  function showClear() {
    appState = 'cleared';
    screenHud.classList.add('hidden');
    modalClear.classList.remove('hidden');
    var res = world.getResult();
    var saved = storage.recordClear(res.level.id, res.timeSec, res.earnedStars);
    clrTitle.textContent = 'STAGE ' + res.level.num + ' · ' + res.level.title + ' CLEAR!';
    var sTxt = ''; for (var i = 1; i <= 3; i++) sTxt += i <= res.earnedStars ? '★' : '☆';
    clrStars.textContent = sTxt;
    clrBestBadge.classList.toggle('hidden', !saved.isNewBest);
    clrTime.textContent = res.timeSec.toFixed(1) + 's';
    clrStats.innerHTML =
      '<div class="stat-chip"><span>STARS</span><strong>' + res.starsGot + ' / 3</strong></div>' +
      '<div class="stat-chip"><span>PAR TIME</span><strong>' + res.level.parSec + 's</strong></div>' +
      '<div class="stat-chip"><span>FALLS</span><strong>' + res.falls + '</strong></div>';
    btnClrNext.classList.toggle('hidden', currentLvIdx >= LevelsMod.LEVELS.length - 1);
    if (saved.newlyUnlocked.length > 0) {
      clrUnlockName.textContent = saved.newlyUnlocked.map(function (m) { return m.name; }).join(' / ');
      clrUnlock.classList.remove('hidden');
    } else {
      clrUnlock.classList.add('hidden');
    }
    applySettings();
  }

  function goHome() {
    audio.silence();
    appState = 'home';
    screenHud.classList.add('hidden');
    modalClear.classList.add('hidden');
    screenHome.classList.remove('hidden');
    renderHome();
  }

  // Wiring
  btnCamToggle.addEventListener('click', function () { audio.init(); toggleCamera(); });
  btnMute.addEventListener('click', function () {
    audio.init(); var next = !audio.isMuted(); audio.setMuted(next); btnMute.textContent = next ? '🔇' : '🔊';
  });
  document.getElementById('btnSettings').addEventListener('click', function () { applySettings(); modalSettings.classList.remove('hidden'); });
  document.getElementById('btnCloseSettings').addEventListener('click', function () { modalSettings.classList.add('hidden'); });
  document.getElementById('btnHudRetry').addEventListener('click', function () { startLevel(currentLvIdx); });
  document.getElementById('btnHudHome').addEventListener('click', goHome);
  document.getElementById('btnHop').addEventListener('click', function () { audio.init(); world.triggerHop(audio); });
  btnRecenter.addEventListener('click', function () {
    if (camActive && captureLuminance()) { face.lock({ w: 128, h: 80, lum: lumBuf }); audio.playUiClick(); }
  });
  btnClrNext.addEventListener('click', function () { startLevel(currentLvIdx + 1); });
  document.getElementById('btnClrRetry').addEventListener('click', function () { startLevel(currentLvIdx); });
  document.getElementById('btnClrHome').addEventListener('click', goHome);

  segSens.addEventListener('click', function (e) {
    var b = e.target.closest('.seg-btn'); if (!b) return;
    storage.updateSettings({ sensitivity: b.getAttribute('data-val') }); applySettings();
  });
  chkInvX.addEventListener('change', function () { storage.updateSettings({ invertX: chkInvX.checked }); });
  chkInvY.addEventListener('change', function () { storage.updateSettings({ invertY: chkInvY.checked }); });
  rngVol.addEventListener('input', function () { storage.updateSettings({ volume: Number(rngVol.value) / 100 }); applySettings(); });
  chkFps.addEventListener('change', function () { storage.updateSettings({ showFps: chkFps.checked }); applySettings(); });
  btnWipe.addEventListener('click', function () {
    if (!wipeTimer) {
      btnWipe.textContent = '⚠ 本当に初期化しますか？（もう1回タップ）';
      wipeTimer = setTimeout(function () { wipeTimer = null; btnWipe.textContent = '🗑 ローカル記録をすべて初期化'; }, 3500);
      return;
    }
    clearTimeout(wipeTimer); wipeTimer = null; storage.wipeAll();
    btnWipe.textContent = '✓ 初期化しました';
    setTimeout(function () { btnWipe.textContent = '🗑 ローカル記録をすべて初期化'; }, 1500);
    applySettings(); renderHome();
  });

  // Pointer & Keyboard fallback
  function setPtr(cx, cy) {
    pointer.x = clamp((cx / Math.max(1, viewW) - 0.5) * 2.2, -1, 1);
    pointer.y = clamp((cy / Math.max(1, viewH) - 0.5) * 2.2, -1, 1);
  }
  glCanvas.addEventListener('pointerdown', function (e) { if (appState !== 'playing') return; audio.init(); pointer.active = true; setPtr(e.clientX, e.clientY); });
  window.addEventListener('pointermove', function (e) { if (!pointer.active || appState !== 'playing') return; setPtr(e.clientX, e.clientY); });
  window.addEventListener('pointerup', function () { pointer.active = false; });
  window.addEventListener('pointercancel', function () { pointer.active = false; });
  window.addEventListener('keydown', function (e) {
    keys[e.code] = true;
    if (appState === 'playing' && e.code === 'Space') { e.preventDefault(); world.triggerHop(audio); }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });

  document.addEventListener('visibilitychange', function () { if (document.hidden) { audio.silence(); if (camActive) stopCamera(); } });
  window.addEventListener('pagehide', function () { audio.silence(); stopCamera(); });
  window.addEventListener('resize', resize);

  var lastTime = performance.now();
  function frame(now) {
    var dt = clamp((now - lastTime) / 1000, 0.001, 0.05);
    lastTime = now;

    if (glRenderer) {
      glRenderer.updateAutoScale(dt, viewW, viewH);
      if (!hudFps.classList.contains('hidden')) {
        var gs = glRenderer.getStats();
        hudFps.textContent = gs.fps + 'fps · ' + gs.scale.toFixed(2) + 'x';
      }
    }

    var st = storage.getSettings();
    var ix = st.invertX ? -1 : 1, iy = st.invertY ? -1 : 1;

    if (camActive && captureLuminance()) {
      var fObj = { w: 128, h: 80, lum: lumBuf };
      if (pendingAutoLock) { face.lock(fObj); pendingAutoLock = false; updateCamUi(); }
      var out = face.step(fObj, hiddenCam, now);
      if (out.locked && !out.lost) {
        liveInput = Object.assign({}, out, { dx: out.dx * ix, dy: out.dy * iy, roll: out.roll * ix });
      } else {
        liveInput.blinkPulse = false;
      }
    } else {
      liveInput.blinkPulse = false;
      var kx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
      var ky = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
      var tx = appState === 'home' ? Math.sin(now * 0.0008) * 0.35 : (kx !== 0 ? kx : (pointer.active ? pointer.x : 0));
      var ty = appState === 'home' ? Math.cos(now * 0.0006) * 0.35 : (ky !== 0 ? ky : (pointer.active ? pointer.y : 0));
      liveInput.dx += (tx * ix - liveInput.dx) * Math.min(1, dt * 10);
      liveInput.dy += (ty * iy - liveInput.dy) * Math.min(1, dt * 10);
      liveInput.roll = liveInput.dx * 0.6;
    }

    if (appState === 'playing') {
      var ev = world.step(dt, liveInput, audio);
      var h = world.getHud();
      hudTime.textContent = h.timeSec.toFixed(1) + 's';
      var sTxt = ''; for (var s = 1; s <= 3; s++) sTxt += s <= h.starsGot ? '★' : '☆';
      hudStars.textContent = sTxt;
      if (ev.event === 'cleared') showClear();
    } else if (appState === 'home') {
      world.step(dt * 0.5, liveInput, null);
    }

    if (glRenderer) glRenderer.render(world.getGlState(activeMarbleColor()));
    requestAnimationFrame(frame);
  }

  applySettings();
  resize();
  renderHome();
  requestAnimationFrame(frame);
})();
