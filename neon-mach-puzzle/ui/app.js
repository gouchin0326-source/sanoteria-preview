(function () {
  'use strict';

  var glCanvas = document.getElementById('glCanvas');
  var hudCanvas = document.getElementById('hudCanvas');
  var hudCtx = hudCanvas.getContext('2d');
  var camVideo = document.getElementById('camVideo');
  var camCanvas = document.getElementById('camCanvas');
  var camCtx = camCanvas.getContext('2d', { willReadFrequently: true });

  var flightHud = document.getElementById('flightHud');
  var titleOverlay = document.getElementById('titleOverlay');
  var pauseOverlay = document.getElementById('pauseOverlay');
  var resultOverlay = document.getElementById('resultOverlay');
  var settingsOverlay = document.getElementById('settingsOverlay');
  var privacyOverlay = document.getElementById('privacyOverlay');

  var machVal = document.getElementById('machVal');
  var odBadge = document.getElementById('odBadge');
  var sectorName = document.getElementById('sectorName');
  var timerFill = document.getElementById('timerFill');
  var scoreVal = document.getElementById('scoreVal');
  var chainVal = document.getElementById('chainVal');
  var dockSlots = [document.getElementById('slot0'), document.getElementById('slot1'), document.getElementById('slot2')];
  var dockHint = document.getElementById('dockHint');
  var btnResonance = document.getElementById('btnResonance');
  var resSub = document.getElementById('resSub');
  var statusToast = document.getElementById('statusToast');
  var providerPill = document.getElementById('providerPill');

  var engine = window.NeonMachEngine.createEngine({ duration: 60.0 });
  var audio = window.NeonMachAudio.createAudio();
  var hybridFace = window.NeonHybridFace.createHybrid({});
  var renderer = null;
  try {
    renderer = window.NeonMachRenderer.createRenderer(glCanvas, window.NeonMachShaders);
  } catch (_) {
    renderer = null;
  }

  var saveData = window.NeonMachStorage.load();
  audio.setMuted(!saveData.soundOn);

  var selectedMode = 'ride60';
  var selectedWorld = saveData.selectedWorld || 0;
  var inputMode = 'touch'; // 'camera' | 'touch'
  var mediaStream = null;
  var cameraActive = false;
  var paused = false;
  var lumBuf = new Uint8Array(128 * 80);

  // タッチ／キーボード操作状態
  var touchSteerX = 0;
  var touchSteerY = 0;
  var pointerDown = false;
  var pointerStartX = 0;
  var pointerStartTime = 0;
  var queuedResonance = false;
  var keys = { left: false, right: false, up: false, down: false };
  var smileCooldown = 0;

  // 爽快感MAX HUD演出（クリスタル粉砕破片・音速フローティングテキスト）
  var shards = [];
  var popups = [];
  var toastTimer = 0;

  function showToast(msg, sec) {
    statusToast.textContent = msg;
    statusToast.classList.remove('hidden');
    toastTimer = sec || 2.2;
  }

  function spawnShatter(laneIdx, colorHex, count) {
    var w = hudCanvas.width;
    var h = hudCanvas.height;
    var cx = w * (0.28 + laneIdx * 0.22);
    var cy = h * 0.48;
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 160 + Math.random() * 520;
      shards.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 5 + Math.random() * 11,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 14,
        life: 0.55 + Math.random() * 0.35,
        maxLife: 0.9,
        color: colorHex
      });
    }
  }

  function spawnPopup(text, colorHex, big) {
    popups.push({
      text: text,
      color: colorHex || '#ffffff',
      big: !!big,
      life: 0.95,
      maxLife: 0.95,
      y: hudCanvas.height * 0.36
    });
  }

  function resize() {
    var w = window.innerWidth || 640;
    var h = window.innerHeight || 480;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer) renderer.resize(w, h, dpr);
    else {
      glCanvas.width = Math.round(w * dpr);
      glCanvas.height = Math.round(h * dpr);
    }
    hudCanvas.width = Math.round(w * dpr);
    hudCanvas.height = Math.round(h * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function refreshBestUI() {
    document.getElementById('bestScore').textContent = String(saveData.bestScore || 0);
    document.getElementById('bestMach').textContent = 'MACH ' + (saveData.bestMach || 1.05).toFixed(2);
    document.getElementById('bestChain').textContent = '×' + (saveData.bestChain || 0);
    document.getElementById('sensRange').value = String(saveData.sensitivity || 1.0);
    document.getElementById('sensVal').textContent = (saveData.sensitivity || 1.0).toFixed(1) + '×';
    document.getElementById('soundToggle').checked = !!saveData.soundOn;
    renderAuraList();
  }

  function renderAuraList() {
    var list = document.getElementById('auraList');
    list.innerHTML = '';
    var auras = window.NeonMachStorage.getUnlockedAuras(saveData);
    auras.forEach(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'aura-item' + (a.unlocked ? '' : ' locked') + (saveData.selectedAura === a.id ? ' active' : '');
      btn.innerHTML = '<strong style="color:' + a.color + '">' + a.name + '</strong><span>' + (a.unlocked ? '選択可能' : a.desc) + '</span>';
      btn.addEventListener('click', function () {
        if (!a.unlocked) return;
        saveData.selectedAura = a.id;
        window.NeonMachStorage.save(saveData);
        renderAuraList();
      });
      list.appendChild(btn);
    });
  }

  function stopCamera() {
    cameraActive = false;
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      mediaStream = null;
    }
    camVideo.srcObject = null;
  }

  function captureLuma() {
    if (!cameraActive || camVideo.readyState < 2) return null;
    camCtx.drawImage(camVideo, 0, 0, 128, 80);
    var data = camCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, j = 0; i < lumBuf.length; i++, j += 4) {
      lumBuf[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
    }
    return { w: 128, h: 80, lum: lumBuf };
  }

  async function startCamera() {
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('カメラ非対応のためタッチ操作で発進します', 2.8);
      inputMode = 'touch';
      providerPill.textContent = 'TOUCH';
      return false;
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });
      camVideo.srcObject = mediaStream;
      await camVideo.play();
      cameraActive = true;
      inputMode = 'camera';
      hybridFace.reset();
      setTimeout(function () {
        var f = captureLuma();
        if (f) hybridFace.lock(f);
      }, 220);
      providerPill.textContent = hybridFace.getProvider() === 'mediapipe' ? 'HYBRID · MP52' : 'FACE · MICRO10';
      showToast('顔センサー起動：わずかな傾きで3レーン滑空・瞬きで共鳴シフト！', 2.8);
      return true;
    } catch (_) {
      inputMode = 'touch';
      providerPill.textContent = 'TOUCH';
      showToast('カメラ未許可のためタッチ操作で発進します', 2.6);
      return false;
    }
  }

  async function startRide(useCam) {
    audio.ensure();
    paused = false;
    shards = [];
    popups = [];
    touchSteerX = 0;
    touchSteerY = 0;
    titleOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    flightHud.classList.remove('hidden');

    engine.reset(selectedMode, selectedWorld);
    if (useCam) {
      await startCamera();
    } else {
      stopCamera();
      inputMode = 'touch';
      providerPill.textContent = 'TOUCH';
      showToast('左右スライドで3レーン滑空・タップで共鳴シフト！', 2.4);
    }
  }

  function finishRide(summary) {
    saveData = window.NeonMachStorage.recordRun(summary);
    refreshBestUI();
    audio.updateWind(0, 0, false);
    flightHud.classList.add('hidden');
    document.getElementById('resGrade').textContent = summary.grade;
    document.getElementById('resScore').textContent = summary.score.toLocaleString();
    document.getElementById('resMach').textContent = 'MACH ' + summary.maxMach.toFixed(2);
    document.getElementById('resChain').textContent = '×' + summary.maxChain;
    document.getElementById('resGates').textContent = String(summary.gates);
    document.getElementById('resPrisms').textContent = String(summary.prisms);
    resultOverlay.classList.remove('hidden');
  }

  // UIボタン結線
  document.getElementById('modeRide60').addEventListener('click', function () {
    selectedMode = 'ride60';
    this.classList.add('active');
    document.getElementById('modeEndless').classList.remove('active');
    document.getElementById('worldPicker').classList.add('hidden');
  });

  document.getElementById('modeEndless').addEventListener('click', function () {
    selectedMode = 'endless';
    this.classList.add('active');
    document.getElementById('modeRide60').classList.remove('active');
    document.getElementById('worldPicker').classList.remove('hidden');
  });

  Array.prototype.forEach.call(document.querySelectorAll('.world-chip'), function (btn) {
    btn.addEventListener('click', function () {
      selectedWorld = parseInt(btn.getAttribute('data-world'), 10) || 0;
      saveData.selectedWorld = selectedWorld;
      window.NeonMachStorage.save(saveData);
      engine.setManualWorld(selectedWorld);
      Array.prototype.forEach.call(document.querySelectorAll('.world-chip'), function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
    });
  });

  document.getElementById('btnStartCam').addEventListener('click', function () { startRide(true); });
  document.getElementById('btnStartTouch').addEventListener('click', function () { startRide(false); });
  document.getElementById('btnRetry').addEventListener('click', function () { startRide(inputMode === 'camera'); });
  document.getElementById('btnResultTitle').addEventListener('click', function () {
    stopCamera();
    resultOverlay.classList.add('hidden');
    titleOverlay.classList.remove('hidden');
    engine.reset('attract', selectedWorld);
  });

  document.getElementById('btnPause').addEventListener('click', function () {
    paused = true;
    audio.updateWind(0, 0, false);
    pauseOverlay.classList.remove('hidden');
  });

  document.getElementById('btnResume').addEventListener('click', function () {
    paused = false;
    audio.ensure();
    pauseOverlay.classList.add('hidden');
  });

  document.getElementById('btnRecalibrate').addEventListener('click', function () {
    var f = captureLuma();
    if (f) {
      hybridFace.lock(f);
      showToast('現在の姿勢を正面基準にロックしました', 2.0);
    } else {
      touchSteerX = 0; touchSteerY = 0;
      showToast('センター位置をリセットしました', 1.8);
    }
    paused = false;
    pauseOverlay.classList.add('hidden');
  });

  document.getElementById('btnToggleInput').addEventListener('click', async function () {
    paused = false;
    pauseOverlay.classList.add('hidden');
    if (inputMode === 'camera') {
      stopCamera();
      inputMode = 'touch';
      providerPill.textContent = 'TOUCH';
      showToast('タッチ操作へ切り替えました', 2.0);
    } else {
      await startCamera();
    }
  });

  document.getElementById('btnQuitTitle').addEventListener('click', function () {
    paused = false;
    stopCamera();
    audio.updateWind(0, 0, false);
    pauseOverlay.classList.add('hidden');
    flightHud.classList.add('hidden');
    titleOverlay.classList.remove('hidden');
    engine.reset('attract', selectedWorld);
  });

  btnResonance.addEventListener('click', function (e) {
    e.stopPropagation();
    queuedResonance = true;
  });

  document.getElementById('btnOpenSettings').addEventListener('click', function () { settingsOverlay.classList.remove('hidden'); });
  document.getElementById('btnCloseSettings').addEventListener('click', function () { settingsOverlay.classList.add('hidden'); });
  document.getElementById('btnOpenPrivacy').addEventListener('click', function () { privacyOverlay.classList.remove('hidden'); });
  document.getElementById('btnClosePrivacy').addEventListener('click', function () { privacyOverlay.classList.add('hidden'); });

  document.getElementById('sensRange').addEventListener('input', function () {
    saveData.sensitivity = parseFloat(this.value) || 1.0;
    document.getElementById('sensVal').textContent = saveData.sensitivity.toFixed(1) + '×';
    window.NeonMachStorage.save(saveData);
  });

  document.getElementById('soundToggle').addEventListener('change', function () {
    saveData.soundOn = !!this.checked;
    audio.setMuted(!saveData.soundOn);
    window.NeonMachStorage.save(saveData);
  });

  document.getElementById('btnWipeData').addEventListener('click', function () {
    saveData = window.NeonMachStorage.wipe();
    refreshBestUI();
    showToast('ローカル記録を初期化しました', 2.0);
  });

  // ポインタ（タッチスライド＆クイックタップ共鳴）
  glCanvas.addEventListener('pointerdown', function (e) {
    if (!engine.state.running || paused) return;
    pointerDown = true;
    pointerStartX = e.clientX;
    pointerStartTime = performance.now();
    var normX = ((e.clientX / (window.innerWidth || 1)) - 0.5) * 2.2;
    touchSteerX = Math.max(-1, Math.min(1, normX));
  });

  window.addEventListener('pointermove', function (e) {
    if (!pointerDown || !engine.state.running || paused) return;
    var normX = ((e.clientX / (window.innerWidth || 1)) - 0.5) * 2.2;
    var normY = -((e.clientY / (window.innerHeight || 1)) - 0.5) * 1.4;
    touchSteerX = Math.max(-1, Math.min(1, normX));
    touchSteerY = Math.max(-1, Math.min(1, normY));
  });

  window.addEventListener('pointerup', function (e) {
    if (!pointerDown) return;
    pointerDown = false;
    var dtTap = performance.now() - pointerStartTime;
    var moved = Math.abs(e.clientX - pointerStartX);
    if (dtTap < 210 && moved < 18 && engine.state.running && !paused) {
      queuedResonance = true;
    }
  });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
    if (e.key === ' ') { e.preventDefault(); queuedResonance = true; }
  });

  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
  });

  // Google Play 必須ライフサイクル：バックグラウンド移行・離脱で即カメラ＆音声停止
  function emergencyCleanup() {
    stopCamera();
    audio.stopAll();
    if (engine.state.running && !paused) {
      paused = true;
      pauseOverlay.classList.remove('hidden');
    }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) emergencyCleanup(); });
  window.addEventListener('pagehide', emergencyCleanup);

  // WebGL2 非対応端末向け Canvas2D フォールバック
  function renderFallback2D(rs) {
    var ctx = glCanvas.getContext('2d');
    if (!ctx) return;
    var w = glCanvas.width, h = glCanvas.height;
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#040a1e');
    grad.addColorStop(0.55, '#0b2a4a');
    grad.addColorStop(1, '#030b18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    var cx = w * 0.5, cy = h * 0.48;
    ctx.strokeStyle = 'rgba(0,245,255,0.28)';
    ctx.lineWidth = 2;
    [-1, 0, 1].forEach(function (lane) {
      ctx.beginPath();
      ctx.moveTo(cx + lane * w * 0.05, cy);
      ctx.lineTo(cx + lane * w * 0.32 - rs.camX * 22, h);
      ctx.stroke();
    });
    rs.prisms.forEach(function (p) {
      var dz = Math.max(1, p.z - rs.camZ);
      var sc = (w * 0.65) / dz;
      var sx = cx + (p.x - rs.camX) * sc;
      var sy = cy + (1.5 - p.y) * sc + sc * 0.35;
      ctx.fillStyle = window.NeonMachEngine.COLOR_HEX[p.color] || '#00f5ff';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(4, sc * (p.kind === 'gate' ? 1.5 : 0.75)), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // HUDオーバーレイ（3レーン照準レティクル・クリスタル粉砕破片・音速ポップアップ）
  function renderHudFX(dt) {
    var w = hudCanvas.width, h = hudCanvas.height;
    hudCtx.clearRect(0, 0, w, h);
    var st = engine.state;

    // 飛行中：超ミニマル機体レティクル（自分の選択レーンとオーラ色が瞬時にわかる）
    if (st.running) {
      var auraObj = window.NeonMachStorage.AURAS.find(function (a) { return a.id === saveData.selectedAura; }) || window.NeonMachStorage.AURAS[0];
      var dockCol = st.dock.length > 0 ? window.NeonMachEngine.COLOR_HEX[st.dock[0]] : auraObj.color;
      var rx = w * (0.5 + (st.camX / 11.5) * 0.42);
      var ry = h * 0.68 - st.camRoll * 18;
      hudCtx.save();
      hudCtx.translate(rx, ry);
      hudCtx.rotate(st.camRoll * 0.9);
      hudCtx.strokeStyle = dockCol;
      hudCtx.lineWidth = 2.5;
      hudCtx.shadowColor = dockCol;
      hudCtx.shadowBlur = 14;
      hudCtx.beginPath();
      hudCtx.moveTo(-26, 8);
      hudCtx.lineTo(0, -10);
      hudCtx.lineTo(26, 8);
      hudCtx.stroke();
      hudCtx.beginPath();
      hudCtx.arc(0, 0, 5 + st.overdrive * 3, 0, Math.PI * 2);
      hudCtx.fillStyle = dockCol;
      hudCtx.fill();
      hudCtx.restore();
    }

    // 粉砕シャード描画
    for (var i = shards.length - 1; i >= 0; i--) {
      var s = shards[i];
      s.life -= dt;
      if (s.life <= 0) { shards.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 420 * dt;
      s.rot += s.vrot * dt;
      var a = Math.max(0, s.life / s.maxLife);
      hudCtx.save();
      hudCtx.globalAlpha = a;
      hudCtx.translate(s.x, s.y);
      hudCtx.rotate(s.rot);
      hudCtx.fillStyle = s.color;
      hudCtx.shadowColor = s.color;
      hudCtx.shadowBlur = 10;
      hudCtx.beginPath();
      hudCtx.moveTo(0, -s.size);
      hudCtx.lineTo(s.size * 0.6, 0);
      hudCtx.lineTo(0, s.size);
      hudCtx.lineTo(-s.size * 0.6, 0);
      hudCtx.closePath();
      hudCtx.fill();
      hudCtx.restore();
    }

    // フローティング爆発テキスト
    for (var j = popups.length - 1; j >= 0; j--) {
      var p = popups[j];
      p.life -= dt;
      if (p.life <= 0) { popups.splice(j, 1); continue; }
      p.y -= 65 * dt;
      var pa = Math.min(1, p.life / 0.35);
      hudCtx.save();
      hudCtx.globalAlpha = pa;
      hudCtx.font = (p.big ? '900 34px ' : '800 22px ') + 'system-ui, sans-serif';
      hudCtx.textAlign = 'center';
      hudCtx.fillStyle = p.color;
      hudCtx.shadowColor = p.color;
      hudCtx.shadowBlur = 18;
      hudCtx.fillText(p.text, w * 0.5, p.y);
      hudCtx.restore();
    }
  }

  function updateHudDOM() {
    var st = engine.state;
    machVal.textContent = st.mach.toFixed(2);
    odBadge.classList.toggle('hidden', st.overdrive < 0.35);
    var wInfo = window.NeonMachEngine.WORLDS[st.worldIdx];
    sectorName.textContent = wInfo.badge + ' ' + wInfo.name;
    var pct = st.mode === 'ride60' ? Math.max(0, (1 - st.elapsed / st.duration) * 100) : 100;
    timerFill.style.width = pct.toFixed(1) + '%';
    scoreVal.textContent = Math.round(st.score).toLocaleString();
    chainVal.textContent = 'CHAIN ×' + st.chainCount;

    for (var i = 0; i < 3; i++) {
      dockSlots[i].className = 'dock-slot' + (i < st.dock.length ? (' c' + st.dock[i]) : '');
    }
    if (st.dock.length === 2) {
      dockHint.textContent = 'あと1個「' + window.NeonMachEngine.COLOR_NAMES[st.dock[0]] + '」で音速爆発！';
    } else if (st.dock.length === 1) {
      dockHint.textContent = window.NeonMachEngine.COLOR_NAMES[st.dock[0]] + ' 連鎖チャージ中…';
    } else {
      dockHint.textContent = '同色3つで音速爆発！';
    }

    var ready = st.resonanceCharge >= 0.99;
    btnResonance.classList.toggle('ready', ready);
    resSub.textContent = ready ? (inputMode === 'camera' ? '瞬き / タップOK' : 'タップで共鳴！') : Math.round(st.resonanceCharge * 100) + '%';
  }

  function handleEvents(events) {
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var hex = window.NeonMachEngine.COLOR_HEX[ev.color] || '#00f5ff';
      if (ev.type === 'prism') {
        audio.playPrism(ev.slot, ev.color);
        spawnShatter(ev.lane, hex, 12);
      } else if (ev.type === 'chain') {
        audio.playChainBlast(ev.chain);
        spawnShatter(ev.lane, hex, 34);
        spawnPopup('MACH CHAIN ×' + ev.chain + '!', hex, true);
      } else if (ev.type === 'gate_shatter') {
        audio.playGateShatter(ev.chain);
        spawnShatter(ev.lane, hex, 48);
        spawnPopup('GATE SHATTER!! +' + ev.points, '#ffd038', true);
      } else if (ev.type === 'gate_damp') {
        audio.playGateDamp();
        spawnPopup('COLOR SHIFT', hex, false);
      } else if (ev.type === 'resonance') {
        audio.playResonanceWave();
        spawnPopup('RESONANCE WAVE! (' + ev.converted + ')', hex, false);
      } else if (ev.type === 'sector_shift') {
        audio.playSectorShift();
        showToast(ev.world.badge + ' ' + ev.world.name + ' 突入！', 2.4);
      } else if (ev.type === 'finish') {
        finishRide(ev.summary);
      }
    }
  }

  refreshBestUI();
  var lastTs = performance.now();

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) statusToast.classList.add('hidden');
    }
    if (smileCooldown > 0) smileCooldown -= dt;

    var steerX = touchSteerX;
    var steerY = touchSteerY;
    var resonance = queuedResonance;
    queuedResonance = false;

    if (keys.left) steerX = -0.85;
    else if (keys.right) steerX = 0.85;
    if (keys.up) steerY = 0.6;
    else if (keys.down) steerY = -0.6;

    if (inputMode === 'camera' && cameraActive && !paused && engine.state.running) {
      var frame = captureLuma();
      if (frame) {
        var face = hybridFace.step(frame, camVideo, now);
        var sens = saveData.sensitivity || 1.0;
        // わずかな顔の横移動＋ロール傾きの自然な融合（動画を見る姿勢のままで3レーンにスッと反応）
        steerX = Math.max(-1, Math.min(1, (face.dx * 1.45 + face.roll * 0.85) * sens));
        steerY = Math.max(-1, Math.min(1, face.dy * 1.1 * sens));
        if (face.blinkPulse || (face.smile > 0.72 && smileCooldown <= 0)) {
          resonance = true;
          smileCooldown = 1.6;
        }
        providerPill.textContent = face.provider === 'mediapipe' ? 'HYBRID · MP52' : 'FACE · MICRO10';
      }
    }

    if (!paused) {
      var events = engine.step(dt, { steerX: steerX, steerY: steerY, resonance: resonance });
      handleEvents(events);
      audio.updateWind(engine.state.speedNorm, engine.state.overdrive, engine.state.running);
    }

    var rs = engine.getRenderState();
    if (renderer) renderer.render(rs, dt);
    else renderFallback2D(rs);

    renderHudFX(dt);
    if (engine.state.running) updateHudDOM();
  }

  requestAnimationFrame(loop);
})();
