(function () {
  'use strict';

  var FaceAPI = window.FaceMicroTracker;
  var AudioAPI = window.NeonAudioSynth;
  var WorldsAPI = window.NeonSkyWorlds;
  var byId = function (id) { return document.getElementById(id); };

  var canvas = byId('stage');
  var ctx = canvas.getContext('2d');
  var audio = AudioAPI.createAudio();
  var worlds = WorldsAPI.createAllWorlds();
  var activeIdx = 0;
  var stealthMode = true;

  var bounds = { w: window.innerWidth, h: window.innerHeight };
  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    bounds.w = window.innerWidth;
    bounds.h = window.innerHeight;
    canvas.width = Math.floor(bounds.w * dpr);
    canvas.height = Math.floor(bounds.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // 統一3軸入力状態（カメラOFF時はドラッグ/マウス＋ホイール/Zスライダー、ON時は実3軸カメラ）
  var manual = { x: 0, y: 0, z: 0 };
  var face = { x: 0, y: 0, z: 0, blink: 0, source: 'manual' };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // ワールド切替
  function selectWorld(idx) {
    activeIdx = ((idx % worlds.length) + worlds.length) % worlds.length;
    var w = worlds[activeIdx];
    audio.silence();
    w.init(audio, bounds);
    audio.playWarp();

    var tabs = byId('genre-tabs').querySelectorAll('.genre-btn');
    tabs.forEach(function (btn, i) {
      btn.classList.toggle('active', i === activeIdx);
      btn.setAttribute('aria-pressed', String(i === activeIdx));
    });

    var chips = byId('ctrl-chips');
    chips.innerHTML = '';
    w.controls.forEach(function (txt) {
      var s = document.createElement('span');
      s.className = 'chip';
      s.textContent = txt;
      chips.appendChild(s);
    });
  }

  function buildTabs() {
    var nav = byId('genre-tabs');
    nav.innerHTML = '';
    worlds.forEach(function (w, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'genre-btn';
      b.style.setProperty('--accent', w.color);
      b.textContent = w.genre;
      b.addEventListener('click', function () {
        audio.init();
        selectWorld(i);
      });
      nav.appendChild(b);
    });
  }

  // 3段階 getUserMedia フォールバック付き実3軸カメラエンジン（肌色不要・照明不変）
  var camStream = null;
  var tracker = null;
  var workCanvas = null;
  var workCtx = null;
  var lumBuf = null;
  var needLock = false;

  function openCameraWithFallback() {
    var md = navigator.mediaDevices;
    var tries = [
      { video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } }, audio: false },
      { video: { facingMode: 'user' }, audio: false },
      { video: true, audio: false }
    ];
    var i = 0;
    function next(lastErr) {
      if (i >= tries.length) return Promise.reject(lastErr || new Error('Camera unavailable'));
      return md.getUserMedia(tries[i++]).catch(function (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) throw err;
        return next(err);
      });
    }
    return next(null);
  }

  function stopCamera() {
    if (camStream) {
      camStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      camStream = null;
    }
    var vid = byId('cam-video');
    if (vid) vid.srcObject = null;
    face.source = 'manual';
    byId('cam-hud').classList.add('hidden');
    byId('btn-cam').classList.remove('on');
    byId('btn-cam').textContent = '📷 3D顔カメラ';
  }

  function startCamera() {
    audio.init();
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || !FaceAPI) {
      byId('cam-hud').classList.remove('hidden');
      byId('cam-status').textContent = 'この環境ではカメラが使えません（HTTPS/Chrome/Safariでお試しください）。タッチ操作でそのまま遊べます。';
      return;
    }
    stopCamera();
    byId('cam-hud').classList.remove('hidden');
    byId('cam-status').textContent = 'カメラ起動中…（許可を押してください）';

    openCameraWithFallback().then(function (stream) {
      camStream = stream;
      var vid = byId('cam-video');
      vid.srcObject = stream;
      var waitReady = vid.readyState >= 1 ? Promise.resolve() : new Promise(function (resolve) {
        var done = function () { vid.removeEventListener('loadedmetadata', done); resolve(); };
        vid.addEventListener('loadedmetadata', done);
        window.setTimeout(done, 1200);
      });
      return waitReady.then(function () { return vid.play(); }).then(function () {
        tracker = FaceAPI.createTracker({ reachPxX: 4.5, reachPxY: 3.5, holdMs: 280 });
        workCanvas = document.createElement('canvas');
        workCanvas.width = 128; workCanvas.height = 80;
        workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
        lumBuf = new Uint8Array(128 * 80);
        needLock = true;
        face.source = 'camera';
        byId('btn-cam').classList.add('on');
        byId('btn-cam').textContent = '📷 3Dカメラ中';
        byId('cam-status').textContent = '実3軸(X/Y/Z)追跡中！顔をわずかに前後左右＋まばたきで操作できます';
      });
    }).catch(function (err) {
      var name = (err && err.name) || '制限';
      byId('cam-status').textContent = 'カメラ起動できませんでした（' + name + '）。タッチ＆スライダーでそのまま遊べます。';
    });
  }

  function drawOverlay(out) {
    var ov = byId('cam-overlay');
    if (!ov) return;
    var octx = ov.getContext('2d');
    octx.clearRect(0, 0, 128, 80);
    if (!out || !out.zones || out.lost) return;
    var m = out.zones.main;
    octx.strokeStyle = out.dz > 0.15 ? '#2de1a0' : (out.dz < -0.15 ? '#fbbf24' : '#38bdf8');
    octx.lineWidth = 2;
    octx.strokeRect(m.x - m.w * 0.5, m.y - m.h * 0.5, m.w, m.h);
  }

  function stepCamera(now) {
    if (!camStream || !tracker) return;
    var vid = byId('cam-video');
    if (vid.readyState < 2) return;
    workCtx.drawImage(vid, 0, 0, 128, 80);
    var img = workCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, p = 0; i < lumBuf.length; i++, p += 4) {
      lumBuf[i] = (img[p] * 77 + img[p + 1] * 150 + img[p + 2] * 29) >> 8;
    }
    var frame = { w: 128, h: 80, lum: lumBuf };
    var out = needLock ? (needLock = false, tracker.lock(frame)) : tracker.step(frame, now);
    drawOverlay(out);
    byId('blink-bar').style.width = Math.round((out.blinkGauge || 0) * 100) + '%';
    var gain = stealthMode ? 1.55 : 1.0;
    if (!out.lost) {
      face.x = clamp(-out.dx * gain, -1, 1);
      face.y = clamp(out.dy * gain, -1, 1);
      face.z = clamp((out.dz || 0) * (stealthMode ? 1.3 : 1.0), -1, 1);
      face.blink = out.blinkGauge || 0;
      byId('xyz-text').textContent = 'X:' + face.x.toFixed(1) + ' Y:' + face.y.toFixed(1) + ' Z:' + (out.scaleZ || 1).toFixed(2) + '×';
      if (out.switchEvent === 'blink' || out.switchEvent === 'mouth') {
        worlds[activeIdx].onPulse(face, bounds, audio);
      }
    }
  }

  // マウス・タッチ操作（カメラOFF時）
  var dragging = false;
  function setManualFromClient(cx, cy) {
    manual.x = clamp((cx / Math.max(1, bounds.w) - 0.5) * 2, -1, 1);
    manual.y = clamp((cy / Math.max(1, bounds.h) - 0.5) * 2, -1, 1);
  }
  canvas.addEventListener('pointerdown', function (ev) {
    audio.init();
    dragging = true;
    setManualFromClient(ev.clientX, ev.clientY);
    worlds[activeIdx].onPulse(face, bounds, audio);
  });
  window.addEventListener('pointermove', function (ev) {
    if (dragging || ev.pointerType === 'mouse') setManualFromClient(ev.clientX, ev.clientY);
  });
  window.addEventListener('pointerup', function () { dragging = false; });
  canvas.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    manual.z = clamp(manual.z + (ev.deltaY < 0 ? 0.15 : -0.15), -1, 1);
    byId('z-slider').value = String(Math.round(manual.z * 100));
  }, { passive: false });

  byId('z-slider').addEventListener('input', function (e) {
    manual.z = Number(e.target.value) / 100;
  });
  byId('btn-pulse').addEventListener('click', function () {
    audio.init();
    worlds[activeIdx].onPulse(face, bounds, audio);
  });
  byId('btn-cam').addEventListener('click', function () {
    if (camStream) stopCamera();
    else startCamera();
  });
  byId('btn-cam-stop').addEventListener('click', stopCamera);
  byId('btn-recal').addEventListener('click', function () { needLock = true; });
  byId('btn-stealth').addEventListener('click', function (e) {
    stealthMode = !stealthMode;
    e.currentTarget.classList.toggle('on', stealthMode);
    e.currentTarget.setAttribute('aria-pressed', String(stealthMode));
    e.currentTarget.textContent = stealthMode ? '🚆 電車ステルス' : '🏠 通常感度';
  });
  byId('btn-mute').addEventListener('click', function (e) {
    audio.init();
    audio.setMuted(!audio.isMuted());
    e.currentTarget.textContent = audio.isMuted() ? '🔇' : '🔊';
  });

  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' || e.key === 'b' || e.key === 'B') {
      audio.init();
      worlds[activeIdx].onPulse(face, bounds, audio);
    }
    if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
      audio.init();
      selectWorld(Number(e.key) - 1);
    }
  });

  // 裏へ回った時・離脱時はカメラも音も即停止（電池＆プライバシー保護）
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { audio.silence(); stopCamera(); }
  });
  window.addEventListener('pagehide', function () { audio.silence(); stopCamera(); });

  // 60fps メインループ
  var prevNow = performance.now();
  function frame(now) {
    window.requestAnimationFrame(frame);
    var dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
    prevNow = now;

    if (face.source === 'camera') {
      stepCamera(now);
    } else {
      var k = Math.min(1, dt * 10);
      face.x += (manual.x - face.x) * k;
      face.y += (manual.y - face.y) * k;
      face.z += (manual.z - face.z) * k;
      face.blink = 0;
    }

    var w = worlds[activeIdx];
    w.update(dt, face, bounds, audio);
    w.render(ctx, bounds, now / 1000, face);
    byId('world-stat').textContent = w.statusText();
  }

  buildTabs();
  selectWorld(0);
  window.requestAnimationFrame(frame);
}());
