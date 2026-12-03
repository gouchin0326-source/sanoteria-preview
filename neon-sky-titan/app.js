(function () {
  'use strict';

  var canvas = document.getElementById('gl');
  var fxCanvas = document.getElementById('fx');
  var camVideo = document.getElementById('camVideo');
  var camCanvas = document.getElementById('camCanvas');
  var camCtx = camCanvas.getContext('2d', { willReadFrequently: true });
  var stLabel = document.getElementById('stLabel');
  var hpDots = document.getElementById('hpDots');
  var btnHand = document.getElementById('btnHand');
  var btnAudio = document.getElementById('btnAudio');
  var banner = document.getElementById('banner');
  var banTitle = document.getElementById('banTitle');
  var banSub = document.getElementById('banSub');

  var renderer = null;
  try { renderer = window.NeonSkyTitanRenderer.createRenderer(canvas, window.NeonSkyTitanShaders); } catch (_) { renderer = null; }
  var fx = window.NeonSkyTitanFX ? window.NeonSkyTitanFX.createFX(fxCanvas) : null;
  var combat = window.NeonSkyTitanCombat.createCombat();
  var audio = window.NeonSkyTitanAudio.createAudio();
  var spatial = window.NeonSpatialInput.createSpatialInput({ modality: 'touch', sensitivity: 1.0 });
  spatial.bindDOM(canvas);

  var mediaStream = null;
  var handCamActive = false;
  var lumBuf = new Uint8Array(128 * 80);
  var bannerTimer = 0;
  var prevHold = 0;
  var autoFireAcc = 0;
  var pointerActive = false;
  var lastTapMs = 0;
  var pendingBoost = false;

  function showBanner(title, sub, sec, interactive) {
    banTitle.textContent = title;
    banSub.textContent = sub || '';
    banner.classList.add('show');
    banner.classList.toggle('interactive', !!interactive);
    bannerTimer = interactive ? -1 : (sec || 2.0);
  }

  function hideBanner() {
    banner.classList.remove('show', 'interactive');
    bannerTimer = 0;
  }

  function syncMinimalHUD() {
    var st = combat.state;
    stLabel.textContent = 'STAGE ' + String(st.stage.id).padStart(2, '0') + ' · ' + st.stage.name;
    var html = '';
    for (var i = 0; i < st.maxHp; i++) html += '<span class="dot' + (i < st.hp ? '' : ' off') + '"></span>';
    hpDots.innerHTML = html;
  }

  function resize() {
    var w = window.innerWidth || 640, h = window.innerHeight || 480, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer) renderer.resize(w, h, dpr);
    if (fx) fx.resize(w, h, dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function stopCamera() {
    handCamActive = false;
    btnHand.classList.remove('on');
    spatial.setModality('touch');
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      mediaStream = null;
    }
    camVideo.srcObject = null;
  }

  function captureLuma() {
    if (!handCamActive || camVideo.readyState < 2) return null;
    camCtx.drawImage(camVideo, 0, 0, 128, 80);
    var d = camCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, j = 0; i < lumBuf.length; i++, j += 4) {
      lumBuf[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    }
    return { w: 128, h: 80, lum: lumBuf };
  }

  btnHand.addEventListener('click', async function (e) {
    e.stopPropagation();
    if (handCamActive) { stopCamera(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });
      camVideo.srcObject = mediaStream;
      await camVideo.play();
      handCamActive = true;
      btnHand.classList.add('on');
      spatial.resetAll();
      spatial.setModality('hand');
      showBanner('HAND LINK', '左右払い360°ダッシュ · 手を前へマッハ加速 · グー→パー極太閃光', 2.4, false);
    } catch (_) {
      stopCamera();
    }
  });

  btnAudio.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.isEnabled()) { audio.disable(); btnAudio.classList.remove('on'); }
    else { audio.enable(); btnAudio.classList.add('on'); }
  });

  // ステージクリア／リトライ時は画面タップで即次ステージへ
  banner.addEventListener('click', function () {
    if (combat.state.phase === 'clear') {
      var next = (combat.state.stageIdx + 1) % window.NeonSkyTitanStages.COUNT;
      combat.startStage(next);
      hideBanner();
      syncMinimalHUD();
      showBanner('STAGE ' + String(combat.state.stage.id).padStart(2, '0'), combat.state.stage.sub, 1.8, false);
    } else if (combat.state.phase === 'defeat') {
      combat.startStage(combat.state.stageIdx);
      hideBanner();
      syncMinimalHUD();
    }
  });

  canvas.addEventListener('pointerdown', function () {
    pointerActive = true;
    var now = performance.now();
    if (now - lastTapMs < 270) pendingBoost = true;
    lastTapMs = now;
    if (!audio.isEnabled()) { audio.enable(); btnAudio.classList.add('on'); }
  });
  window.addEventListener('pointerup', function () { pointerActive = false; });
  window.addEventListener('pointercancel', function () { pointerActive = false; });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopCamera(); audio.disable(); btnAudio.classList.remove('on'); }
  });
  window.addEventListener('pagehide', function () { stopCamera(); audio.disable(); });

  syncMinimalHUD();
  showBanner('STAGE 01', combat.state.stage.sub, 2.0, false);

  function handleEvents(evs) {
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (ev.type === 'shot') audio.playShot();
      else if (ev.type === 'charge_blast') { audio.playChargeBlast(); spatial.haptic('chain'); }
      else if (ev.type === 'drone_down') { audio.playDroneDown(); spatial.haptic('prism'); }
      else if (ev.type === 'barrel_roll' || ev.type === 'mach_boost') { audio.playRoll(); spatial.haptic('roll'); }
      else if (ev.type === 'parry' || ev.type === 'graze' || ev.type === 'dodge') { audio.playPowerup(); spatial.haptic('prism'); }
      else if (ev.type === 'powerup') { audio.playPowerup(); showBanner('OVERCLOCK', '3連光刃＋HP回復', 1.5, false); syncMinimalHUD(); }
      else if (ev.type === 'boss_appear') { audio.playBossAppear(); showBanner(ev.stage.name, '360° 全方位決戦 — 左右に回り込み背後2倍撃破！', 2.4, false); }
      else if (ev.type === 'player_hit') { audio.playHit(); spatial.haptic('shatter'); syncMinimalHUD(); }
      else if (ev.type === 'boss_down') {
        audio.playBossDown(); spatial.haptic('shatter');
        showBanner('CLEAR', 'タップで次の巨神へ (STAGE ' + String(((combat.state.stageIdx + 1) % 12) + 1).padStart(2, '0') + ')', 0, true);
      } else if (ev.type === 'defeat') {
        showBanner('RETRY', 'タップでもう一度挑む', 0, true);
      }
    }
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

    var frame = handCamActive ? captureLuma() : null;
    var inp = spatial.step(dt, { frame: frame, videoEl: camVideo, nowMs: now });

    // タッチ長押し→離しでチャージレーザー解放、ドラッグ中は快適にオート連射も補助
    var releaseCharge = prevHold >= 0.72 && inp.holdCharge < 0.1;
    prevHold = inp.holdCharge;
    autoFireAcc += dt;
    var autoFire = (pointerActive || handCamActive) && autoFireAcc >= 0.28;
    if (autoFire) autoFireAcc = 0;
    var boostPulse = pendingBoost || (inp.pushPulse && !pointerActive);
    pendingBoost = false;

    var evs = combat.step(dt, {
      steerX: inp.steerX,
      steerY: inp.steerY,
      swipeX: inp.swipeX,
      depthZ: inp.depthZ || 0,
      boostPulse: boostPulse,
      fire: inp.actionPulse || inp.pushPulse || autoFire,
      burstFire: inp.burstPulse || releaseCharge,
      fingerGun: inp.provider === 'mp_hand21' && inp.actionPulse,
      charge: inp.holdCharge,
      shield: inp.palmStop || inp.pinch > 0.35
    });
    handleEvents(evs);
    audio.updateBgm(combat.state.phase, combat.state.overclockTimer > 0, combat.state.stageIdx);

    var rs = combat.getRenderState();
    if (fx) fx.spawnFromEvents(evs, rs);
    if (renderer) renderer.render(rs, dt);
    if (fx) fx.render(rs, dt, {
      on: handCamActive,
      videoEl: camVideo,
      x: inp.steerX,
      y: inp.steerY,
      conf: inp.confidence,
      depthZ: inp.depthZ
    });
  }

  requestAnimationFrame(loop);
})();
