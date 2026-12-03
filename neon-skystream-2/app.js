(function () {
  'use strict';

  var canvas = document.getElementById('gl');
  var camVideo = document.getElementById('camVideo');
  var camCanvas = document.getElementById('camCanvas');
  var camCtx = camCanvas.getContext('2d', { willReadFrequently: true });
  var btnCam = document.getElementById('btnCam');
  var btnAudio = document.getElementById('btnAudio');
  var corner = document.getElementById('corner');

  var renderer = null;
  try {
    renderer = window.NeonSkyStream2Renderer.createRenderer(canvas, window.NeonSkyStream2Shaders);
  } catch (_) {
    renderer = null;
  }
  var audio = window.NeonSkyStream2Audio.createAudio();
  var face = window.NeonHybridFace.createHybrid({});

  var mediaStream = null;
  var camActive = false;
  var lumBuf = new Uint8Array(128 * 80);

  // 起動0.1秒でいきなり空の中（タイトル壁・説明文ゼロ）
  var camX = 0, camY = 5.4, camZ = 0;
  var steerX = 0, steerY = 0;
  var yaw = 0, pitch = -0.02, roll = 0;
  var boost = 0, warmth = 0.15;
  var pointerDown = false;
  var ptrX = 0, ptrY = 0;
  var phase = 0;

  function valleyCenter(z) {
    return Math.sin(z * 0.022) * 18.0 + Math.sin(z * 0.0095) * 9.5;
  }

  function resize() {
    var w = window.innerWidth || 640;
    var h = window.innerHeight || 480;
    if (renderer) renderer.resize(w, h, Math.min(window.devicePixelRatio || 1, 2));
  }
  window.addEventListener('resize', resize);
  resize();

  function stopCamera() {
    camActive = false;
    btnCam.classList.remove('on');
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      mediaStream = null;
    }
    camVideo.srcObject = null;
  }

  function captureLuma() {
    if (!camActive || camVideo.readyState < 2) return null;
    camCtx.drawImage(camVideo, 0, 0, 128, 80);
    var d = camCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, j = 0; i < lumBuf.length; i++, j += 4) {
      lumBuf[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    }
    return { w: 128, h: 80, lum: lumBuf };
  }

  btnCam.addEventListener('click', async function (e) {
    e.stopPropagation();
    if (camActive) { stopCamera(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });
      camVideo.srcObject = mediaStream;
      await camVideo.play();
      camActive = true;
      btnCam.classList.add('on');
      face.reset();
      setTimeout(function () { var f = captureLuma(); if (f) face.lock(f); }, 220);
    } catch (_) {
      stopCamera();
    }
  });

  btnAudio.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.isEnabled()) {
      audio.stop();
      btnAudio.classList.remove('on');
    } else if (audio.start()) {
      btnAudio.classList.add('on');
    }
  });

  // 指1本で空を自由にバンク＆上昇（雲海を突き抜けて星海オーロラへ！）
  canvas.addEventListener('pointerdown', function (e) {
    pointerDown = true;
    ptrX = ((e.clientX / (window.innerWidth || 1)) - 0.5) * 2.0;
    ptrY = -((e.clientY / (window.innerHeight || 1)) - 0.5) * 2.0;
    corner.classList.remove('lit');
  });
  window.addEventListener('pointermove', function (e) {
    if (!pointerDown) return;
    ptrX = Math.max(-1, Math.min(1, ((e.clientX / (window.innerWidth || 1)) - 0.5) * 2.0));
    ptrY = Math.max(-1, Math.min(1, -((e.clientY / (window.innerHeight || 1)) - 0.5) * 2.0));
  });
  window.addEventListener('pointerup', function () { pointerDown = false; });
  window.addEventListener('pointercancel', function () { pointerDown = false; });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopCamera(); audio.stop(); btnAudio.classList.remove('on'); }
  });
  window.addEventListener('pagehide', function () { stopCamera(); audio.stop(); });

  var lastTs = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    var tSec = now * 0.001;

    // 1分間で4つの空（蒼穹→黄金夕焼→星海オーロラ→桜黎明）をシームレスに一巡
    phase = (phase + dt * (4.0 / 64.0)) % 4.0;

    var inX = 0, inY = 0, targetBoost = 0, targetWarmth = 0.12;
    if (camActive) {
      var f = captureLuma();
      if (f) {
        var fo = face.step(f, camVideo, now);
        inX = Math.max(-1, Math.min(1, fo.dx * 1.45 + fo.roll * 0.75));
        inY = Math.max(-1, Math.min(1, fo.dy * 1.25));
        targetBoost = Math.max(0, Math.min(1, fo.dz * 1.4));
        targetWarmth = Math.max(0.12, Math.min(1, 0.12 + fo.smile * 0.88));
      }
    } else if (pointerDown) {
      inX = ptrX;
      inY = ptrY;
      targetBoost = Math.min(1, Math.hypot(ptrX, ptrY) * 0.65);
      targetWarmth = 0.25 + Math.max(0, ptrY) * 0.5;
    } else {
      // 完全オートグライド：見ているだけで渓谷から雲海を突き抜けて絶景を巡る
      inX = Math.sin(tSec * 0.32) * 0.35;
      inY = Math.sin(tSec * 0.19) * 0.52;
      targetBoost = 0.18 + 0.18 * Math.sin(tSec * 0.25);
    }

    steerX += (inX - steerX) * Math.min(1, dt * 4.5);
    steerY += (inY - steerY) * Math.min(1, dt * 3.8);
    boost += (targetBoost - boost) * Math.min(1, dt * 3.2);
    warmth += (targetWarmth - warmth) * Math.min(1, dt * 2.6);

    var speed = 22.0 + boost * 24.0;
    camZ += speed * dt;

    // S字渓谷に沿って自然に滑空しつつ、顔／指の傾きで自由に蛇行＆雲海(y=14.5)を突破！
    var vc = valleyCenter(camZ);
    var targetX = vc + steerX * 13.5;
    var targetY = 6.5 + steerY * 11.5; // -5..+18 → 鏡面リバーすれすれ〜雲海の上へ！
    targetY = Math.max(1.2, Math.min(20.5, targetY));

    var prevX = camX;
    camX += (targetX - camX) * Math.min(1, dt * 3.2);
    camY += (targetY - camY) * Math.min(1, dt * 2.8);

    var vx = (camX - prevX) / dt;
    var vcSlope = (valleyCenter(camZ + 4.0) - vc) / 4.0;
    yaw += (Math.atan(vcSlope * 0.55 + steerX * 0.28) - yaw) * Math.min(1, dt * 4.0);
    pitch += ((steerY * 0.24 - 0.03) - pitch) * Math.min(1, dt * 4.0);
    roll += (Math.max(-0.42, Math.min(0.42, -vx * 0.022 - steerX * 0.18)) - roll) * Math.min(1, dt * 5.0);

    var speedNorm = Math.min(1, (speed - 18.0) / 30.0);
    var cloudBand = Math.exp(-Math.abs(camY - 14.5) * 0.28);
    audio.update(speedNorm, boost, warmth, cloudBand);

    if (renderer) {
      renderer.render({
        time: tSec,
        x: camX, y: camY, z: camZ,
        yaw: yaw, pitch: pitch, roll: roll,
        fov: 1.20 - speedNorm * 0.22 - boost * 0.10,
        speedNorm: speedNorm,
        boost: boost,
        warmth: warmth,
        phase: phase
      }, dt);
    }
  }

  requestAnimationFrame(loop);
})();
