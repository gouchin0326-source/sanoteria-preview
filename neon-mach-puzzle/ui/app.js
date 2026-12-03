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
  var saveData = window.NeonMachStorage.load();
  audio.setMuted(!saveData.soundOn);

  // 統一空間インプット・ハブ（顔 / 空中ハンド / リッチタッチ / ジャイロを1系統で処理）
  var spatial = window.NeonSpatialInput.createSpatialInput({
    modality: 'face',
    sensitivity: saveData.sensitivity || 1.0
  });
  spatial.bindDOM(glCanvas);

  var renderer = null;
  try {
    renderer = window.NeonMachRenderer.createRenderer(glCanvas, window.NeonMachShaders);
  } catch (_) {
    renderer = null;
  }

  var selectedMode = 'ride60';
  var selectedWorld = saveData.selectedWorld || 0;
  var selectedModality = 'face'; // 'face' | 'hand' | 'touch' | 'gyro'
  var mediaStream = null;
  var cameraActive = false;
  var paused = false;
  var lumBuf = new Uint8Array(128 * 80);

  var shards = [];
  var popups = [];
  var toastTimer = 0;

  var PROVIDER_LABELS = {
    mp_face52: 'FACE · MP52',
    face_micro10: 'FACE · MICRO10',
    mp_hand21: 'HAND · MP21',
    hand_micro0: 'HAND · AIR0',
    touch_rich: 'TOUCH · RICH',
    gyro_tilt: 'GYRO · TILT'
  };

  function showToast(msg, sec) {
    statusToast.textContent = msg;
    statusToast.classList.remove('hidden');
    toastTimer = sec || 2.4;
  }

  function spawnShatter(laneIdx, colorHex, count) {
    var w = hudCanvas.width, h = hudCanvas.height;
    var cx = w * (0.28 + laneIdx * 0.22);
    var cy = h * 0.48;
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 160 + Math.random() * 520;
      shards.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 60,
        size: 5 + Math.random() * 11,
        rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 14,
        life: 0.55 + Math.random() * 0.35, maxLife: 0.9,
        color: colorHex
      });
    }
  }

  function spawnPopup(text, colorHex, big) {
    popups.push({
      text: text, color: colorHex || '#ffffff', big: !!big,
      life: 0.95, maxLife: 0.95, y: hudCanvas.height * 0.36
    });
  }

  function resize() {
    var w = window.innerWidth || 640;
    var h = window.innerHeight || 480;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer) renderer.resize(w, h, dpr);
    else { glCanvas.width = Math.round(w * dpr); glCanvas.height = Math.round(h * dpr); }
    hudCanvas.width = Math.round(w * dpr);
    hudCanvas.height = Math.round(h * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function syncModalityButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-mod]'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-mod') === selectedModality);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pause-mod]'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-pause-mod') === selectedModality);
    });
  }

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

  async function ensureCamera() {
    if (cameraActive && mediaStream) return true;
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });
      camVideo.srcObject = mediaStream;
      await camVideo.play();
      cameraActive = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  async function activateModality(mod) {
    selectedModality = mod;
    syncModalityButtons();
    spatial.resetAll();

    if (mod === 'face' || mod === 'hand') {
      var ok = await ensureCamera();
      if (!ok) {
        selectedModality = 'touch';
        syncModalityButtons();
        spatial.setModality('touch');
        showToast('カメラ未許可のためリッチタッチで起動しました', 2.6);
        return;
      }
      spatial.setModality(mod);
      if (mod === 'face') {
        setTimeout(function () {
          var f = captureLuma();
          if (f) spatial.lockFace(f);
        }, 220);
        showToast('顔センサー：わずかな傾きで3レーン滑空・瞬きで共鳴シフト！', 2.8);
      } else {
        showToast('空中ハンド：手の動きで滑空・素早い振りでバレルロール！', 2.8);
      }
    } else if (mod === 'gyro') {
      stopCamera();
      var gOk = await spatial.enableGyro();
      if (!gOk) {
        selectedModality = 'touch';
        syncModalityButtons();
        spatial.setModality('touch');
        showToast('ジャイロ非対応のためリッチタッチへ切替ました', 2.5);
        return;
      }
      spatial.setModality('gyro');
      showToast('ジャイロ起動：端末の傾きで滑空・タップで共鳴シフト！', 2.6);
    } else {
      stopCamera();
      spatial.setModality('touch');
      showToast('リッチタッチ：スライド滑空・フリックでバレルロール・タップで共鳴！', 2.8);
    }
  }

  async function startRide() {
    audio.ensure();
    paused = false;
    shards = [];
    popups = [];
    titleOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    flightHud.classList.remove('hidden');

    engine.reset(selectedMode, selectedWorld);
    await activateModality(selectedModality);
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

  // モード・ワールド・操作方式ボタン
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

  Array.prototype.forEach.call(document.querySelectorAll('[data-mod]'), function (btn) {
    btn.addEventListener('click', function () {
      selectedModality = btn.getAttribute('data-mod');
      syncModalityButtons();
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-pause-mod]'), function (btn) {
    btn.addEventListener('click', async function () {
      var m = btn.getAttribute('data-pause-mod');
      paused = false;
      pauseOverlay.classList.add('hidden');
      await activateModality(m);
    });
  });

  document.getElementById('btnStartMain').addEventListener('click', startRide);
  document.getElementById('btnRetry').addEventListener('click', startRide);
  document.getElementById('btnResultTitle').addEventListener('click', function () {
    stopCamera();
    resultOverlay.classList.add('hidden');
    titleOverlay.classList.remove('hidden');
    engine.reset('attract', selectedWorld);
  });

  document.getElementById('btnPause').addEventListener('click', function () {
    paused = true;
    audio.updateWind(0, 0, false);
    syncModalityButtons();
    pauseOverlay.classList.remove('hidden');
  });

  document.getElementById('btnResume').addEventListener('click', function () {
    paused = false;
    audio.ensure();
    pauseOverlay.classList.add('hidden');
  });

  document.getElementById('btnRecalibrate').addEventListener('click', function () {
    if (selectedModality === 'face') {
      var f = captureLuma();
      if (f) spatial.lockFace(f);
      showToast('現在の姿勢を正面基準にロックしました', 2.0);
    } else if (selectedModality === 'gyro') {
      spatial.recalibrateGyro();
      showToast('現在の傾きをジャイロ基準にリセットしました', 2.0);
    } else {
      spatial.resetAll();
      showToast('操作センターをリセットしました', 1.8);
    }
    paused = false;
    pauseOverlay.classList.add('hidden');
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
    spatial.queueAction();
  });

  document.getElementById('btnOpenSettings').addEventListener('click', function () { settingsOverlay.classList.remove('hidden'); });
  document.getElementById('btnCloseSettings').addEventListener('click', function () { settingsOverlay.classList.add('hidden'); });
  document.getElementById('btnOpenPrivacy').addEventListener('click', function () { privacyOverlay.classList.remove('hidden'); });
  document.getElementById('btnClosePrivacy').addEventListener('click', function () { privacyOverlay.classList.add('hidden'); });

  document.getElementById('sensRange').addEventListener('input', function () {
    saveData.sensitivity = parseFloat(this.value) || 1.0;
    document.getElementById('sensVal').textContent = saveData.sensitivity.toFixed(1) + '×';
    spatial.setSensitivity(saveData.sensitivity);
    window.NeonMachStorage.save(saveData);
  });

  document.getElementById('soundToggle').addEventListener('change', function () {
    saveData.soundOn = !!this.checked;
    audio.setMuted(!saveData.soundOn);
    window.NeonMachStorage.save(saveData);
  });

  document.getElementById('btnWipeData').addEventListener('click', function () {
    saveData = window.NeonMachStorage.wipe();
    spatial.setSensitivity(saveData.sensitivity);
    refreshBestUI();
    showToast('ローカル記録を初期化しました', 2.0);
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

  function renderFallback2D(rs) {
    var ctx = glCanvas.getContext('2d');
    if (!ctx) return;
    var w = glCanvas.width, h = glCanvas.height;
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#040a1e'); grad.addColorStop(0.55, '#0b2a4a'); grad.addColorStop(1, '#030b18');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    var cx = w * 0.5, cy = h * 0.48;
    rs.prisms.forEach(function (p) {
      var dz = Math.max(1, p.z - rs.camZ);
      var sc = (w * 0.65) / dz;
      ctx.fillStyle = window.NeonMachEngine.COLOR_HEX[p.color] || '#00f5ff';
      ctx.beginPath();
      ctx.arc(cx + (p.x - rs.camX) * sc, cy + (1.5 - p.y) * sc + sc * 0.35, Math.max(4, sc * (p.kind === 'gate' ? 1.5 : 0.75)), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function renderHudFX(dt) {
    var w = hudCanvas.width, h = hudCanvas.height;
    hudCtx.clearRect(0, 0, w, h);
    var st = engine.state;

    if (st.running) {
      var auraObj = window.NeonMachStorage.AURAS.find(function (a) { return a.id === saveData.selectedAura; }) || window.NeonMachStorage.AURAS[0];
      var dockCol = st.dock.length > 0 ? window.NeonMachEngine.COLOR_HEX[st.dock[0]] : auraObj.color;
      var rx = w * (0.5 + (st.camX / 11.5) * 0.42);
      var ry = h * 0.68 - Math.sin(st.camRoll) * 16;
      hudCtx.save();
      hudCtx.translate(rx, ry);
      hudCtx.rotate(st.camRoll * 0.9);
      hudCtx.strokeStyle = dockCol;
      hudCtx.lineWidth = 2.5;
      hudCtx.shadowColor = dockCol;
      hudCtx.shadowBlur = 14;
      hudCtx.beginPath();
      hudCtx.moveTo(-26, 8); hudCtx.lineTo(0, -10); hudCtx.lineTo(26, 8);
      hudCtx.stroke();
      hudCtx.beginPath();
      hudCtx.arc(0, 0, 5 + st.overdrive * 3, 0, Math.PI * 2);
      hudCtx.fillStyle = dockCol;
      hudCtx.fill();
      hudCtx.restore();
    }

    for (var i = shards.length - 1; i >= 0; i--) {
      var s = shards[i];
      s.life -= dt;
      if (s.life <= 0) { shards.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt; s.rot += s.vrot * dt;
      hudCtx.save();
      hudCtx.globalAlpha = Math.max(0, s.life / s.maxLife);
      hudCtx.translate(s.x, s.y);
      hudCtx.rotate(s.rot);
      hudCtx.fillStyle = s.color;
      hudCtx.shadowColor = s.color;
      hudCtx.shadowBlur = 10;
      hudCtx.beginPath();
      hudCtx.moveTo(0, -s.size); hudCtx.lineTo(s.size * 0.6, 0); hudCtx.lineTo(0, s.size); hudCtx.lineTo(-s.size * 0.6, 0);
      hudCtx.closePath();
      hudCtx.fill();
      hudCtx.restore();
    }

    for (var j = popups.length - 1; j >= 0; j--) {
      var p = popups[j];
      p.life -= dt;
      if (p.life <= 0) { popups.splice(j, 1); continue; }
      p.y -= 65 * dt;
      hudCtx.save();
      hudCtx.globalAlpha = Math.min(1, p.life / 0.35);
      hudCtx.font = (p.big ? '900 32px ' : '800 21px ') + 'system-ui, sans-serif';
      hudCtx.textAlign = 'center';
      hudCtx.fillStyle = p.color;
      hudCtx.shadowColor = p.color;
      hudCtx.shadowBlur = 18;
      hudCtx.fillText(p.text, w * 0.5, p.y);
      hudCtx.restore();
    }
  }

  function updateHudDOM(inp) {
    var st = engine.state;
    machVal.textContent = st.mach.toFixed(2);
    odBadge.classList.toggle('hidden', st.overdrive < 0.35);
    var wInfo = window.NeonMachEngine.WORLDS[st.worldIdx];
    sectorName.textContent = wInfo.badge + ' ' + wInfo.name;
    var pct = st.mode === 'ride60' ? Math.max(0, (1 - st.elapsed / st.duration) * 100) : 100;
    timerFill.style.width = pct.toFixed(1) + '%';
    scoreVal.textContent = Math.round(st.score).toLocaleString();
    chainVal.textContent = 'CHAIN ×' + st.chainCount;
    providerPill.textContent = PROVIDER_LABELS[inp.provider] || inp.provider.toUpperCase();

    for (var i = 0; i < 3; i++) {
      dockSlots[i].className = 'dock-slot' + (i < st.dock.length ? (' c' + st.dock[i]) : '');
    }
    if (st.dock.length === 2) dockHint.textContent = 'あと1個「' + window.NeonMachEngine.COLOR_NAMES[st.dock[0]] + '」で音速爆発！';
    else if (st.dock.length === 1) dockHint.textContent = window.NeonMachEngine.COLOR_NAMES[st.dock[0]] + ' 連鎖チャージ中…';
    else dockHint.textContent = '同色3つで音速爆発！';

    var ready = st.resonanceCharge >= 0.99;
    btnResonance.classList.toggle('ready', ready);
    var hintByMod = selectedModality === 'face' ? '瞬き / タップOK' : (selectedModality === 'hand' ? 'パー / タップOK' : 'タップで共鳴！');
    resSub.textContent = ready ? hintByMod : Math.round(st.resonanceCharge * 100) + '%';
  }

  function handleEvents(events) {
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var hex = window.NeonMachEngine.COLOR_HEX[ev.color] || '#00f5ff';
      if (ev.type === 'prism') {
        audio.playPrism(ev.slot, ev.color);
        spatial.haptic('prism');
        spawnShatter(ev.lane, hex, 12);
      } else if (ev.type === 'chain') {
        audio.playChainBlast(ev.chain);
        spatial.haptic('chain');
        spawnShatter(ev.lane, hex, 34);
        spawnPopup('MACH CHAIN ×' + ev.chain + '!', hex, true);
      } else if (ev.type === 'gate_shatter') {
        audio.playGateShatter(ev.chain);
        spatial.haptic('shatter');
        spawnShatter(ev.lane, hex, 48);
        spawnPopup('GATE SHATTER!! +' + ev.points, '#ffd038', true);
      } else if (ev.type === 'gate_damp') {
        audio.playGateDamp();
        spawnPopup('COLOR SHIFT', hex, false);
      } else if (ev.type === 'resonance') {
        audio.playResonanceWave();
        spatial.haptic('resonance');
        spawnPopup('RESONANCE WAVE! (' + ev.converted + ')', hex, false);
      } else if (ev.type === 'barrel_roll') {
        audio.playBarrelRoll();
        spatial.haptic('roll');
        spawnPopup('SONIC ROLL!', '#00f5ff', false);
      } else if (ev.type === 'sector_shift') {
        audio.playSectorShift();
        showToast(ev.world.badge + ' ' + ev.world.name + ' 突入！', 2.4);
      } else if (ev.type === 'finish') {
        finishRide(ev.summary);
      }
    }
  }

  refreshBestUI();
  syncModalityButtons();
  var lastTs = performance.now();

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) statusToast.classList.add('hidden');
    }

    var inp = spatial.last();
    if (!paused) {
      var frame = (selectedModality === 'face' || selectedModality === 'hand') && cameraActive && engine.state.running
        ? captureLuma()
        : null;
      inp = spatial.step(dt, { frame: frame, videoEl: camVideo, nowMs: now });
      var events = engine.step(dt, {
        steerX: inp.steerX,
        steerY: inp.steerY,
        swipeX: inp.swipeX,
        swipeY: inp.swipeY,
        pinch: inp.pinch,
        holdCharge: inp.holdCharge,
        resonance: inp.actionPulse
      });
      handleEvents(events);
      audio.updateWind(engine.state.speedNorm, engine.state.overdrive, engine.state.running);
    }

    var rs = engine.getRenderState();
    if (renderer) renderer.render(rs, dt);
    else renderFallback2D(rs);

    renderHudFX(dt);
    if (engine.state.running) updateHudDOM(inp);
  }

  requestAnimationFrame(loop);
})();
