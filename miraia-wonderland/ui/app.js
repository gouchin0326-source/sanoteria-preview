(function () {
  'use strict';

  var FpsMod = window.NeonFpsScaler;
  var FaceMod = window.MiraiaFaceMuscle;
  var AudioMod = window.MiraiaWonderAudio;
  var MemMod = window.MiraiaMemoryJar;
  var LupiMod = window.MiraiaLupiGuide;
  var WorldsMod = window.MiraiaWonderWorlds;

  var SENS_PRESETS = {
    video:  { reachPxX: 4.8, reachPxY: 3.6, reachZ: 0.13 },
    gentle: { reachPxX: 6.8, reachPxY: 5.0, reachZ: 0.16 },
    wide:   { reachPxX: 9.8, reachPxY: 7.4, reachZ: 0.21 }
  };

  var memory = MemMod.createMemory();
  var audio = AudioMod.createAudio();
  var lupi = LupiMod.createLupi();
  var runner = WorldsMod.createRunner();
  var faceEngine = FaceMod.createEngine(SENS_PRESETS.video);
  var scaler = FpsMod.createScaler({
    maxDpr: Math.min(2, window.devicePixelRatio || 1.5),
    minDpr: 0.65,
    initialDpr: Math.min(1.5, window.devicePixelRatio || 1.25)
  });

  var canvas = document.getElementById('mirrorCanvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  var hiddenCam = document.getElementById('hiddenCam');

  var viewOpening = document.getElementById('viewOpening');
  var viewTransition = document.getElementById('viewTransition');
  var viewWorld = document.getElementById('viewWorld');
  var viewReturn = document.getElementById('viewReturn');

  var lupiOpeningText = document.getElementById('lupiOpeningText');
  var openingNotice = document.getElementById('openingNotice');
  var btnMute = document.getElementById('btnMute');

  var transKicker = document.getElementById('transKicker');
  var transText = document.getElementById('transText');
  var scanAuraFill = document.getElementById('scanAuraFill');

  var worldTag = document.getElementById('worldTag');
  var worldFps = document.getElementById('worldFps');
  var worldWhisper = document.getElementById('worldWhisper');
  var worldGuideDrawer = document.getElementById('worldGuideDrawer');
  var btnRezeroFace = document.getElementById('btnRezeroFace');
  var touchPills = document.getElementById('touchPills');

  var retDropBadge = document.getElementById('retDropBadge');
  var retLupiLine = document.getElementById('retLupiLine');
  var retWarmth = document.getElementById('retWarmth');
  var retRipples = document.getElementById('retRipples');
  var retBlooms = document.getElementById('retBlooms');
  var retAccessoryBanner = document.getElementById('retAccessoryBanner');
  var retAccessoryName = document.getElementById('retAccessoryName');

  var modalBook = document.getElementById('modalBook');
  var modalGuide = document.getElementById('modalGuide');
  var modalSettings = document.getElementById('modalSettings');
  var jarVisual = document.getElementById('jarVisual');
  var jarCountLabel = document.getElementById('jarCountLabel');
  var accessoryRow = document.getElementById('accessoryRow');
  var worldBookList = document.getElementById('worldBookList');

  var segSensitivity = document.getElementById('segSensitivity');
  var rngVolume = document.getElementById('rngVolume');
  var valVolume = document.getElementById('valVolume');
  var chkShowFps = document.getElementById('chkShowFps');
  var btnWipeAll = document.getElementById('btnWipeAll');

  // Phases: 'opening' | 'scanning' | 'warping' | 'world' | 'returning' | 'keepsake'
  var phase = 'opening';
  var phaseTimer = 0;
  var selectedWorld = WorldsMod.WORLDS[0];
  var beforeWarmth = 0.25;
  var viewBounds = { w: 375, h: 667 };
  var whisperTimer = null;
  var wipeConfirmTimer = null;

  // Offscreen luminance capture (video never displayed or saved)
  var camStream = null;
  var camActive = false;
  var pendingAutoLock = false;
  var capCanvas = document.createElement('canvas');
  capCanvas.width = 128;
  capCanvas.height = 80;
  var capCtx = capCanvas.getContext('2d', { willReadFrequently: true });
  var lumBuf = new Uint8Array(128 * 80);

  // Unified cozy face state (camera OR touch fallback)
  var liveFace = {
    dx: 0, dy: 0, dz: 0, roll: 0,
    smile: 0, browUp: 0, frown: 0, jawOpen: 0,
    blinkL: 0, blinkR: 0, eyesClosed: false,
    blinkPulse: false, winkL: false, winkR: false,
    warmth: 0.25, calm: 0.55, wonder: 0.2
  };
  var pointer = { active: false, x: 0, y: 0, holdTime: 0 };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function resizeCanvas() {
    var dpr = scaler.getDpr();
    var w = Math.max(320, window.innerWidth || 375);
    var h = Math.max(320, window.innerHeight || 667);
    viewBounds.w = w; viewBounds.h = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function applySettings() {
    var s = memory.getSettings();
    audio.setVolume(s.volume);
    faceEngine.configure(SENS_PRESETS[s.sensitivity] || SENS_PRESETS.video);
    worldFps.classList.toggle('hidden', !s.showFps);

    Array.prototype.forEach.call(segSensitivity.querySelectorAll('.seg-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-val') === s.sensitivity);
    });
    rngVolume.value = String(Math.round(s.volume * 100));
    valVolume.textContent = Math.round(s.volume * 100) + '%';
    chkShowFps.checked = !!s.showFps;
  }

  function showOpeningNotice(msg) {
    openingNotice.textContent = msg;
    openingNotice.classList.toggle('hidden', !msg);
  }

  async function startCamera() {
    showOpeningNotice('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showOpeningNotice('このブラウザはカメラ非対応のため、指でそっと楽しむモードで旅へ出発します。');
      return false;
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
      showOpeningNotice('カメラが許可されなかったか見つからないため、指でそっと楽しむモードで開けます。');
      return false;
    }
    stopCamera();
    camStream = stream;
    hiddenCam.srcObject = stream;
    try { await hiddenCam.play(); } catch (_) {}
    camActive = true;
    pendingAutoLock = true;
    faceEngine.reset();
    return true;
  }

  function stopCamera() {
    if (camStream) {
      try { camStream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (_) {}
      camStream = null;
    }
    try { hiddenCam.srcObject = null; } catch (_) {}
    camActive = false;
  }

  function captureLuminance() {
    if (!camActive || hiddenCam.readyState < 2 || !hiddenCam.videoWidth) return false;
    capCtx.save();
    capCtx.translate(128, 0);
    capCtx.scale(-1, 1);
    capCtx.drawImage(hiddenCam, 0, 0, 128, 80);
    capCtx.restore();
    var img = capCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, p = 0; i < 10240; i++, p += 4) {
      lumBuf[i] = (img[p] * 77 + img[p + 1] * 150 + img[p + 2] * 29) >> 8;
    }
    return true;
  }

  function setView(name) {
    viewOpening.classList.toggle('hidden', name !== 'opening');
    viewTransition.classList.toggle('hidden', name !== 'scanning' && name !== 'warping' && name !== 'returning');
    viewWorld.classList.toggle('hidden', name !== 'world');
    viewReturn.classList.toggle('hidden', name !== 'keepsake');
  }

  function enterOpening() {
    phase = 'opening';
    phaseTimer = 0;
    audio.silence();
    setView('opening');
    lupiOpeningText.textContent = memory.greetingLine();
  }

  function beginJourney(forcedWorld) {
    audio.init();
    selectedWorld = forcedWorld || null;
    phase = 'scanning';
    phaseTimer = 0;
    beforeWarmth = liveFace.warmth;
    setView('scanning');
    transKicker.textContent = camActive ? '✨ ルピがあなたの空気を感じています…' : '✨ 鏡の扉をひらいています…';
    transText.textContent = camActive
      ? '動画を見るように、そのまま楽にしていてね。今の顔にぴったりの扉を探すよ。'
      : '1分間、指先と音でゆったりお散歩しようね。';
    scanAuraFill.style.width = '10%';
    audio.playLupiChirp('gentle', 4);
  }

  function beginWorld(worldObj) {
    selectedWorld = worldObj;
    runner.initWorld(worldObj, 60);
    phase = 'world';
    phaseTimer = 0;
    setView('world');
    worldTag.textContent = worldObj.icon + ' ' + worldObj.title;
    worldWhisper.textContent = camActive ? worldObj.gestureHint : '指でそっとなぞってゆらぎ · 下のボタンでほほえみ/まばたき';
    worldWhisper.classList.remove('faded');
    worldGuideDrawer.classList.add('hidden');
    btnRezeroFace.classList.toggle('hidden', !camActive);
    touchPills.classList.toggle('hidden', camActive);

    if (whisperTimer) clearTimeout(whisperTimer);
    whisperTimer = setTimeout(function () {
      worldWhisper.classList.add('faded');
    }, 5500);
  }

  function beginReturn() {
    phase = 'returning';
    phaseTimer = 0;
    audio.silence();
    setView('returning');
    transKicker.textContent = '🐇 鏡の部屋へおかえりなさい';
    transText.textContent = '1分後の表情を、ほんの少しだけ見せてね…';
    scanAuraFill.style.width = '40%';
    audio.playLupiChirp('happy', 3);
  }

  function showKeepsake() {
    phase = 'keepsake';
    phaseTimer = 0;
    setView('keepsake');
    var sum = runner.getSummary();
    var rec = memory.recordJourney(sum.world, beforeWarmth, liveFace.warmth, sum.blooms, sum.ripples);

    retDropBadge.textContent = sum.world.icon + ' 『' + sum.world.title + '』の光のしずく' + (rec.isFirstDiscovery ? '（初発見！）' : '');
    retLupiLine.textContent = rec.lupiLine;
    retWarmth.textContent = '+' + rec.warmthGainPct + '%';
    retRipples.textContent = String(sum.ripples);
    retBlooms.textContent = String(sum.blooms + sum.butterflies);

    if (rec.newlyUnlocked.length > 0) {
      retAccessoryName.textContent = rec.newlyUnlocked.map(function (a) { return a.icon + ' ' + a.name; }).join(' / ');
      retAccessoryBanner.classList.remove('hidden');
    } else {
      retAccessoryBanner.classList.add('hidden');
    }
    audio.playJarDrop();
  }

  function renderBookModal() {
    var st = memory.getState();
    jarCountLabel.textContent = '光のしずく ' + st.drops.length + ' 粒（累計 ' + st.visits + ' 回の旅）';
    jarVisual.innerHTML = '';
    st.drops.forEach(function (d) {
      var orb = document.createElement('span');
      orb.className = 'jar-orb';
      orb.style.background = d.color;
      orb.style.color = d.color;
      jarVisual.appendChild(orb);
    });

    accessoryRow.innerHTML = '';
    memory.unlockedAccessories().forEach(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'acc-chip' + (st.equippedAccessory === a.id ? ' active' : '');
      btn.disabled = !a.unlocked;
      btn.textContent = a.unlocked ? (a.icon + ' ' + a.name) : ('🔒 しずく' + a.unlockDrops + '粒');
      btn.addEventListener('click', function () {
        if (!a.unlocked) return;
        audio.init(); audio.playLupiChirp('happy', 2);
        memory.equipAccessory(a.id);
        renderBookModal();
      });
      accessoryRow.appendChild(btn);
    });

    worldBookList.innerHTML = '';
    WorldsMod.WORLDS.forEach(function (w) {
      var disc = st.discovered[w.id];
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'book-item';
      item.disabled = !disc;
      if (disc) {
        item.innerHTML =
          '<span class="book-ico">' + w.icon + '</span>' +
          '<span class="book-meta"><strong>' + w.title + '</strong><small>' + w.desc + '（訪問 ' + disc.visits + '回）</small></span>' +
          '<span class="book-go">この扉へ ▶</span>';
        item.addEventListener('click', function () {
          modalBook.classList.add('hidden');
          beginJourney(w);
        });
      } else {
        item.innerHTML =
          '<span class="book-ico">❓</span>' +
          '<span class="book-meta"><strong>まだ見ぬ扉（' + w.moodTag + '）</strong><small>ちがう表情や気分の日に鏡をのぞくとひらくかも…</small></span>' +
          '<span class="book-go">未発見</span>';
      }
      worldBookList.appendChild(item);
    });
  }

  // Event Wiring
  document.getElementById('btnEnterCamera').addEventListener('click', async function () {
    audio.init();
    var ok = await startCamera();
    if (ok) beginJourney(null);
  });

  document.getElementById('btnEnterTouch').addEventListener('click', function () {
    stopCamera();
    beginJourney(null);
  });

  document.getElementById('btnOpenBook').addEventListener('click', function () {
    audio.init(); renderBookModal(); modalBook.classList.remove('hidden');
  });
  document.getElementById('btnCloseBook').addEventListener('click', function () { modalBook.classList.add('hidden'); });

  document.getElementById('btnOpenGuide').addEventListener('click', function () { modalGuide.classList.remove('hidden'); });
  document.getElementById('btnCloseGuide').addEventListener('click', function () { modalGuide.classList.add('hidden'); });
  document.getElementById('btnGuideOk').addEventListener('click', function () { modalGuide.classList.add('hidden'); });

  document.getElementById('btnOpenSettings').addEventListener('click', function () { applySettings(); modalSettings.classList.remove('hidden'); });
  document.getElementById('btnCloseSettings').addEventListener('click', function () { modalSettings.classList.add('hidden'); });

  btnMute.addEventListener('click', function () {
    audio.init();
    var next = !audio.isMuted();
    audio.setMuted(next);
    btnMute.textContent = next ? '🔇' : '🔊';
  });

  document.getElementById('btnWorldGuide').addEventListener('click', function () {
    worldGuideDrawer.classList.toggle('hidden');
  });
  document.getElementById('btnCloseWorldGuide').addEventListener('click', function () {
    worldGuideDrawer.classList.add('hidden');
  });
  btnRezeroFace.addEventListener('click', function () {
    if (camActive && captureLuminance()) {
      faceEngine.lock({ w: 128, h: 80, lum: lumBuf });
      worldGuideDrawer.classList.add('hidden');
      audio.playRipple(4);
    }
  });
  document.getElementById('btnWorldExit').addEventListener('click', enterOpening);

  touchPills.addEventListener('click', function (e) {
    var b = e.target.closest('.touch-pill');
    if (!b || phase !== 'world') return;
    audio.init();
    var g = b.getAttribute('data-gesture');
    if (g === 'smile') { liveFace.smile = 0.85; liveFace.warmth = Math.min(1, liveFace.warmth + 0.12); }
    runner.onGentleGesture(g, liveFace, viewBounds, audio);
  });

  document.getElementById('btnReturnAgain').addEventListener('click', function () { beginJourney(null); });
  document.getElementById('btnReturnBook').addEventListener('click', function () { renderBookModal(); modalBook.classList.remove('hidden'); });
  document.getElementById('btnReturnHome').addEventListener('click', enterOpening);

  segSensitivity.addEventListener('click', function (e) {
    var btn = e.target.closest('.seg-btn');
    if (!btn) return;
    memory.updateSettings({ sensitivity: btn.getAttribute('data-val') });
    applySettings();
  });
  rngVolume.addEventListener('input', function () {
    memory.updateSettings({ volume: Number(rngVolume.value) / 100 });
    applySettings();
  });
  chkShowFps.addEventListener('change', function () {
    memory.updateSettings({ showFps: chkShowFps.checked });
    applySettings();
  });

  btnWipeAll.addEventListener('click', function () {
    if (!wipeConfirmTimer) {
      btnWipeAll.textContent = '⚠ 本当にすべて初期化しますか？（もう1回タップ）';
      wipeConfirmTimer = setTimeout(function () {
        wipeConfirmTimer = null;
        btnWipeAll.textContent = '🗑 図鑑・標本瓶の記録をすべて初期化';
      }, 3500);
      return;
    }
    clearTimeout(wipeConfirmTimer); wipeConfirmTimer = null;
    memory.wipeAll();
    btnWipeAll.textContent = '✓ 初期化しました';
    setTimeout(function () { btnWipeAll.textContent = '🗑 図鑑・標本瓶の記録をすべて初期化'; }, 1500);
    applySettings();
    lupiOpeningText.textContent = memory.greetingLine();
  });

  // Gentle touch fallback on canvas
  function setPointerPos(clientX, clientY) {
    pointer.x = clamp((clientX / Math.max(1, viewBounds.w) - 0.5) * 2, -1, 1);
    pointer.y = clamp((clientY / Math.max(1, viewBounds.h) - 0.5) * 2, -1, 1);
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (camActive) return;
    audio.init();
    pointer.active = true; pointer.holdTime = 0;
    setPointerPos(e.clientX, e.clientY);
    if (phase === 'world') runner.onGentleGesture('blink', liveFace, viewBounds, audio);
  });
  window.addEventListener('pointermove', function (e) {
    if (!pointer.active || camActive) return;
    setPointerPos(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function () { pointer.active = false; pointer.holdTime = 0; });
  window.addEventListener('pointercancel', function () { pointer.active = false; pointer.holdTime = 0; });

  // Lifecycle safety: immediately release camera & silence audio on backgrounding
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      audio.silence();
      if (camActive) stopCamera();
    }
  });
  window.addEventListener('pagehide', function () { audio.silence(); stopCamera(); });
  window.addEventListener('resize', resizeCanvas);

  // Mirror room background renderer (for opening / scanning / returning / keepsake)
  function renderMirrorRoom(t) {
    var w = viewBounds.w, h = viewBounds.h, cx = w * 0.5, cy = h * 0.42;
    var bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, Math.max(w, h) * 0.82);
    bg.addColorStop(0, '#1c1846');
    bg.addColorStop(0.55, '#0c0f2c');
    bg.addColorStop(1, '#040612');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle mirror oval frame
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.24)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.min(w * 0.38, 165), Math.min(h * 0.28, 195), 0, 0, 6.28318);
    ctx.stroke();
    ctx.restore();

    var accId = memory.getState().equippedAccessory || 'none';
    lupi.render(ctx, cx, cy, Math.min(w, h) < 420 ? 0.96 : 1.15, t, liveFace, accId);
  }

  // Main 60fps loop
  var lastTime = performance.now();
  function frame(now) {
    var dt = clamp((now - lastTime) / 1000, 0.001, 0.06);
    lastTime = now;

    var scInfo = scaler.tick(dt);
    if (scInfo.changed) resizeCanvas();
    if (!worldFps.classList.contains('hidden')) {
      worldFps.textContent = scInfo.fps + 'fps · ' + scInfo.dpr.toFixed(2) + 'x';
    }

    // Update face muscle input
    if (camActive && captureLuminance()) {
      var fObj = { w: 128, h: 80, lum: lumBuf };
      if (pendingAutoLock) {
        faceEngine.lock(fObj);
        pendingAutoLock = false;
      }
      var out = faceEngine.step(fObj, now);
      if (out.locked && !out.lost) {
        liveFace = out;
      } else {
        liveFace.blinkPulse = false; liveFace.winkL = false; liveFace.winkR = false;
      }
    } else {
      liveFace.blinkPulse = false; liveFace.winkL = false; liveFace.winkR = false;
      var tx = pointer.active ? pointer.x : Math.sin(now * 0.0005) * 0.14;
      var ty = pointer.active ? pointer.y : Math.cos(now * 0.0004) * 0.1;
      liveFace.dx += (tx - liveFace.dx) * Math.min(1, dt * 6);
      liveFace.dy += (ty - liveFace.dy) * Math.min(1, dt * 6);
      liveFace.roll += (tx * 0.7 - liveFace.roll) * Math.min(1, dt * 5);
      if (pointer.active) {
        pointer.holdTime += dt;
        if (pointer.holdTime > 0.6) {
          liveFace.smile = Math.min(1, liveFace.smile + dt * 1.4);
          liveFace.warmth = Math.min(1, liveFace.warmth + dt * 0.25);
        }
      } else {
        liveFace.smile = Math.max(0, liveFace.smile - dt * 0.8);
      }
    }

    var tSec = now * 0.001;
    lupi.update(dt, liveFace, tSec);

    if (phase === 'opening' || phase === 'keepsake') {
      renderMirrorRoom(tSec);
    } else if (phase === 'scanning') {
      phaseTimer += dt;
      scanAuraFill.style.width = Math.min(100, (phaseTimer / 2.6) * 100).toFixed(1) + '%';
      renderMirrorRoom(tSec);
      if (phaseTimer >= 2.6) {
        var chosen = selectedWorld || WorldsMod.pickWorldForMood(liveFace, memory.getState().discovered);
        selectedWorld = chosen;
        beforeWarmth = liveFace.warmth;
        phase = 'warping';
        phaseTimer = 0;
        transKicker.textContent = chosen.icon + ' 扉がひらきました';
        transText.textContent = 'よし、今日は『' + chosen.title + '』へ落ちよう！';
        scanAuraFill.style.width = '100%';
        audio.playWarpHole();
      }
    } else if (phase === 'warping') {
      phaseTimer += dt;
      runner.renderWarp(ctx, viewBounds, clamp(phaseTimer / 1.7, 0, 1), selectedWorld.dropColor);
      if (phaseTimer >= 1.7) beginWorld(selectedWorld);
    } else if (phase === 'world') {
      var done = runner.update(dt, liveFace, viewBounds, audio);
      runner.render(ctx, viewBounds, tSec, liveFace);
      if (done) beginReturn();
    } else if (phase === 'returning') {
      phaseTimer += dt;
      scanAuraFill.style.width = Math.min(100, (phaseTimer / 1.5) * 100).toFixed(1) + '%';
      renderMirrorRoom(tSec);
      if (phaseTimer >= 1.5) showKeepsake();
    }

    requestAnimationFrame(frame);
  }

  applySettings();
  resizeCanvas();
  enterOpening();
  requestAnimationFrame(frame);
})();
