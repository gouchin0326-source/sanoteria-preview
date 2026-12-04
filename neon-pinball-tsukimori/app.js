(function () {
  'use strict';

  var canvas = document.getElementById('gl');
  var fxCanvas = document.getElementById('fx');
  var camVideo = document.getElementById('camVideo');
  var camCanvas = document.getElementById('camCanvas');
  var camCtx = camCanvas.getContext('2d', { willReadFrequently: true });
  var scoreVal = document.getElementById('scoreVal');
  var ballDots = document.getElementById('ballDots');
  var worldTag = document.getElementById('worldTag');
  var btnFace = document.getElementById('btnFace');
  var btnAudio = document.getElementById('btnAudio');
  var banner = document.getElementById('banner');
  var banTitle = document.getElementById('banTitle');
  var banSub = document.getElementById('banSub');

  var renderer = null;
  try { renderer = window.NeonPinballRenderer.createRenderer(canvas, window.NeonPinballShaders); } catch (_) { renderer = null; }
  var fx = window.NeonPinballFX ? window.NeonPinballFX.createFX(fxCanvas) : null;
  var pinball = window.NeonPinballPhysics.createPinball();
  var audio = window.NeonPinballAudio.createAudio();
  var faceEngine = window.NeonPinballFace.createFacePinball({});

  var mediaStream = null;
  var faceCamActive = false;
  var lumBuf = new Uint8Array(128 * 80);
  var bannerTimer = 0;
  var blinkLatchL = 0, blinkLatchR = 0, blinkFlash = 0;

  var activePointers = new Map();
  var keys = { left: false, right: false, plunge: false };
  var pendingLaunch = false;
  var pendingNudgeX = 0;

  function haptic(kind) {
    if (window.NeonNativeHaptics && typeof window.NeonNativeHaptics.trigger === 'function') {
      try { window.NeonNativeHaptics.trigger(kind); return; } catch (_) {}
    }
    if (navigator && typeof navigator.vibrate === 'function') {
      var pat = kind === 'jackpot' ? [20, 16, 40] : (kind === 'bumper' ? 12 : 8);
      try { navigator.vibrate(pat); } catch (_) {}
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

  function syncHUD() {
    var st = pinball.state;
    scoreVal.textContent = String(st.score).padStart(6, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var html = '';
    for (var i = 0; i < 3; i++) html += '<span class="dot' + (i < st.ballsLeft ? '' : ' off') + '"></span>';
    ballDots.innerHTML = html;
    worldTag.textContent = st.world.name + ' ▸';
  }

  function resize() {
    var w = window.innerWidth || 640, h = window.innerHeight || 480, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer) renderer.resize(w, h, dpr);
    if (fx) fx.resize(w, h, dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function stopCamera() {
    faceCamActive = false;
    blinkLatchL = 0; blinkLatchR = 0; blinkFlash = 0;
    btnFace.classList.remove('on');
    faceEngine.reset();
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      mediaStream = null;
    }
    camVideo.srcObject = null;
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

  // 1タップで6つの月世界盤面をシームレス切替！
  worldTag.addEventListener('click', function (e) {
    e.stopPropagation();
    if (!audio.isEnabled()) { audio.enable(); btnAudio.classList.add('on'); }
    pinball.nextWorld();
    audio.playWorldShift();
    haptic('bumper');
    syncHUD();
    showBanner(pinball.state.world.name, pinball.state.world.sub, 1.5, false);
  });

  btnFace.addEventListener('click', async function (e) {
    e.stopPropagation();
    if (faceCamActive) { stopCamera(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });
      camVideo.srcObject = mediaStream;
      await camVideo.play();
      faceCamActive = true;
      blinkLatchL = 0; blinkLatchR = 0; blinkFlash = 0;
      faceEngine.reset();
      btnFace.classList.add('on');
      if (!audio.isEnabled()) { audio.enable(); btnAudio.classList.add('on'); }
      showBanner('FACE LINK', 'わずかな左右向き＆まばたきだけで操作', 2.0, false);
    } catch (_) {
      stopCamera();
    }
  });

  btnAudio.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.isEnabled()) { audio.disable(); btnAudio.classList.remove('on'); }
    else { audio.enable(); btnAudio.classList.add('on'); }
  });

  banner.addEventListener('click', function () {
    if (pinball.state.gameOver) {
      pinball.resetGame();
      hideBanner();
      syncHUD();
    }
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (!audio.isEnabled()) { audio.enable(); btnAudio.classList.add('on'); }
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
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = true;
    if (e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); keys.plunge = true; }
    if (e.key === 'w' || e.key === 'W') { pinball.nextWorld(); syncHUD(); }
    if (e.key === 'r' || e.key === 'R') { pinball.resetGame(); hideBanner(); syncHUD(); }
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = false;
    if (e.key === ' ' || e.key === 'ArrowDown') keys.plunge = false;
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopCamera(); audio.disable(); btnAudio.classList.remove('on'); }
  });
  window.addEventListener('pagehide', function () { stopCamera(); audio.disable(); });

  syncHUD();
  showBanner('満月神殿', 'TSUKIMORI PINBALL', 1.6, false);

  function handleEvents(evs) {
    var hudDirty = false;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (ev.type === 'flipper_up') audio.playFlipper(ev.charged);
      else if (ev.type === 'launch') { audio.playLaunch(); haptic('bumper'); }
      else if (ev.type === 'bumper') { audio.playBumper(ev.combo); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'slingshot') { audio.playSlingshot(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'target') { audio.playTarget(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'vortex_in' || ev.type === 'warp_portal') { audio.playVortex(); haptic('bumper'); }
      else if (ev.type === 'hyper_rail' || ev.type === 'post_save') { audio.playLaunch(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'spin_tick') { audio.playTarget(); hudDirty = true; }
      else if (ev.type === 'mochi_grab') { audio.playMochi(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'rabbit_bounce') { audio.playRabbitBounce(); haptic('bumper'); hudDirty = true; }
      else if (ev.type === 'moon_counter' || ev.type === 'table_grow') { audio.playJackpot(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'clutch_slow') { haptic('bumper'); }
      else if (ev.type === 'world_shift') { audio.playWorldShift(); hudDirty = true; showBanner(ev.world.name, ev.world.sub, 1.5, false); }
      else if (ev.type === 'jackpot' || ev.type === 'bank_clear') { audio.playJackpot(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'multiball') { audio.playMultiball(); haptic('jackpot'); hudDirty = true; }
      else if (ev.type === 'nudge') { audio.playNudge(); haptic('bumper'); }
      else if (ev.type === 'ball_lost') { audio.playBallLost(); hudDirty = true; }
      else if (ev.type === 'game_over') {
        audio.playBallLost();
        hudDirty = true;
        showBanner('GAME OVER', ev.score.toLocaleString() + ' — タップでもう一度', 0, true);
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

    var leftOn = keys.left, rightOn = keys.right, plungerHold = keys.plunge;
    activePointers.forEach(function (pt) {
      if (pt.plunger) plungerHold = true;
      else if (pt.side === 'left') leftOn = true;
      else rightOn = true;
    });

    // 電車対応の微細顔操作（わずかな左右向き＋自然な瞬きのみ！）
    if (blinkLatchL > 0) blinkLatchL = Math.max(0, blinkLatchL - dt);
    if (blinkLatchR > 0) blinkLatchR = Math.max(0, blinkLatchR - dt);
    if (blinkFlash > 0) blinkFlash = Math.max(0, blinkFlash - dt * 3.8);

    var faceTilt = 0, moonCharge = 0;
    var faceLeft = blinkLatchL > 0, faceRight = blinkLatchR > 0;
    if (faceCamActive) {
      var frame = captureLuma();
      if (frame) {
        var fo = faceEngine.step(frame, camVideo, dt, now);
        faceTilt = fo.tilt || 0;
        moonCharge = fo.moonCharge || 0;
        if (faceTilt < -0.12) faceLeft = true;
        if (faceTilt >  0.12) faceRight = true;
        if (fo.anyBlink) {
          blinkFlash = 1.0;
          if (pinball.state.balls.some(function (b) { return b.inLane; })) {
            pendingLaunch = true;
          } else if (fo.winkL) {
            blinkLatchL = 0.22; faceLeft = true;
          } else if (fo.winkR) {
            blinkLatchR = 0.22; faceRight = true;
          } else {
            blinkLatchL = 0.22; blinkLatchR = 0.22; faceLeft = true; faceRight = true;
          }
        }
      }
    }

    var evs = pinball.step(dt, {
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
    audio.setState(pinball.state.feverTimer > 0, pinball.state.gameOver, pinball.state.world.bgmRoot);

    var rs = pinball.getRenderState();
    var cam = renderer ? renderer.render(rs, dt) : null;
    if (fx) {
      fx.spawnFromEvents(evs, cam);
      fx.render(rs, cam, dt, {
        on: faceCamActive,
        videoEl: camVideo,
        tilt: faceTilt,
        left: faceLeft,
        right: faceRight,
        blinkFlash: blinkFlash
      });
    }
  }

  requestAnimationFrame(loop);
})();
