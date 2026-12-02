(function () {
  'use strict';

  var EngineAPI = window.NeonKotobaEngine;
  var SpaceAPI = window.NeonSpace3D;
  var FaceAPI = window.FaceMicroTracker;
  var STORAGE_KEY = 'sanoteria_neon_kotoba_v1';
  var byId = function (id) { return document.getElementById(id); };

  function loadSaved() {
    try {
      var raw = window.localStorage && window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) { return {}; }
  }

  function saveLocal(data) {
    try {
      if (window.localStorage) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  var engine = EngineAPI.createEngine(loadSaved());
  var canvas = byId('space-canvas');
  var space = SpaceAPI.createSpace(canvas, EngineAPI.ROWS);
  var inputMode = 'flick'; // 'flick' | 'sweep' | 'gaze-demo' | 'face-cam'
  var audioCtx = null;
  var hardTtsReady = false;

  (function probeHardBridge() {
    var B = window.HardBridge;
    if (!B || typeof B.hello !== 'function' || typeof B.call !== 'function') return;
    Promise.resolve().then(function () { return B.hello(); }).then(function (hello) {
      var parts = hello && hello.caps && hello.caps.parts || {};
      var off = hello && hello.caps && hello.caps.off || [];
      if (!parts.tts || off.indexOf('tts') >= 0) return;
      return B.call('tts.has', {});
    }).then(function (res) {
      if (res && res.ja === true) hardTtsReady = true;
    }).catch(function () {});
  }());

  function playTone(kind) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var now = audioCtx.currentTime;
      var freqs = kind === 'tick' ? [740] : (kind === 'alert' ? [659.25, 880] : [523.25, 659.25, 783.99]);
      var dur = kind === 'tick' ? 0.05 : 0.22;
      freqs.forEach(function (f, i) {
        var o = audioCtx.createOscillator();
        var g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, now + i * 0.045);
        g.gain.setValueAtTime(0.0001, now + i * 0.045);
        g.gain.exponentialRampToValueAtTime(kind === 'tick' ? 0.06 : 0.13, now + i * 0.045 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.045 + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now + i * 0.045); o.stop(now + i * 0.045 + dur + 0.02);
      });
    } catch (_) {}
  }

  function speakText(text) {
    if (!text) return;
    if (hardTtsReady && window.HardBridge && typeof window.HardBridge.call === 'function') {
      window.HardBridge.call('tts.stop', {}).catch(function () {}).then(function () {
        return window.HardBridge.call('tts.say', { t: text, rate: 0.98, pitch: 1.0 });
      }).catch(function () {});
      return;
    }
    if (window.speechSynthesis && typeof SpeechSynthesisUtterance === 'function') {
      try {
        speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'ja-JP'; u.rate = 0.98;
        speechSynthesis.speak(u);
      } catch (_) {}
    }
  }

  function stopSpeech() {
    if (hardTtsReady && window.HardBridge && typeof window.HardBridge.call === 'function') {
      window.HardBridge.call('tts.stop', {}).catch(function () {});
    }
    if (window.speechSynthesis) {
      try { speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function syncSpace() {
    var tokens = engine.getTokens();
    var followups = engine.getFollowups();
    var bufDisp = engine.getBufferDisplay();
    var bufPill = byId('buffer-pill');
    bufPill.textContent = bufDisp;
    bufPill.classList.toggle('hidden', !bufDisp);

    var hint = byId('space-hint');

    if (followups.length > 0 && tokens.length === 0) {
      hint.textContent = '⚡ 金色の2語連鎖：手前のカードを1タップで自然な文が完成します';
      var chainItems = followups.slice(0, 6).map(function (f) {
        return { kind: 'chain', id: 'ch_' + f.index + '_' + f.label, label: f.label, sub: f.preview, tone: 'chain', data: f.index };
      });
      space.setCandidates(chainItems, true);
      return;
    }

    var cands = engine.predict({ limit: 6 });
    var exactText = engine.getExactText();
    var items = [];
    if (exactText && !cands.some(function (c) { return c.label === exactText; })) {
      items.push({ kind: 'custom', id: 'custom_' + exactText, label: '「' + exactText + '」', sub: '発話＋次回2手記憶', tone: 'calm', data: exactText });
    }
    cands.slice(0, 6 - items.length).forEach(function (entry) {
      items.push({
        kind: 'cand',
        id: entry.id,
        label: entry.label,
        sub: tokens.length === 0 ? '1タップ発話' : (entry.custom ? '記憶語' : entry.speak),
        tone: entry.tone,
        data: entry.id
      });
    });

    hint.textContent = tokens.length === 0
      ? '手前：1タップ即発話 ／ 中層3Dリング：タップで2手予測・ドラッグで1文字1フリック'
      : ('⚡ 奥から手前へ飛来中（いま ' + tokens.length + ' 手）— 当てはまる言葉を1タップ');
    space.setCandidates(items, false);
  }

  function showSpoken(res, node) {
    if (!res) return;
    byId('output-bar').classList.toggle('tone-alert', res.tone === 'alert');
    byId('spoken-text').textContent = res.speak;
    var extra = res.learnedCustom ? ' ＋ 個人辞書に記憶（次回は2手で飛来！）' : '';
    var saved = res.savedSteps > 0 ? ('（従来の50音より約' + res.savedSteps + '手短縮）') : '';
    byId('speed-badge').textContent = '⚡ ' + res.steps + '手で発話 ' + saved + extra;
    byId('btn-replay').disabled = false;
    byId('btn-big').disabled = false;
    byId('btn-undo').classList.remove('hidden');
    space.triggerWarp(node, res.tone === 'alert' ? '#ff6b6b' : '#2de1a0');
    playTone(res.tone === 'alert' ? 'alert' : 'ok');
    speakText(res.speak);
    saveLocal(engine.exportAll());
    syncSpace();
  }

  function activateNode(node) {
    if (!node) return;
    if (node.kind === 'row') {
      engine.pushRow(node.id);
      space.pulseRow(node.id);
      playTone('tick');
      syncSpace();
    } else if (node.kind === 'cand') {
      showSpoken(engine.selectWord(node.data), node);
    } else if (node.kind === 'chain') {
      showSpoken(engine.selectFollowup(node.data), node);
    } else if (node.kind === 'custom') {
      showSpoken(engine.speakCustom(node.data), node);
    }
  }

  // ポインタ操作（3Dヒットテスト＋1フリックサテライト＋1筆3Dレーザー＋背景3D視点移動）
  var activeDrag = null; // { mode: 'flick'|'sweep'|'orbit', node, startX, startY, dirIdx, sweptKeys }
  function canvasCoords(ev) {
    var r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top, rect: r };
  }

  function calcFlickDir(dx, dy) {
    if (Math.hypot(dx, dy) < 26) return 0;
    if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 1 : 3;
    return dy < 0 ? 2 : 4;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    ev.preventDefault();
    var p = canvasCoords(ev);
    var hit = space.hitTest(p.x, p.y);
    if (!hit) {
      activeDrag = { mode: 'orbit', startX: ev.clientX, startY: ev.clientY };
      return;
    }
    if (hit.kind !== 'row' || inputMode === 'gaze-demo' || inputMode === 'face-cam') {
      activateNode(hit);
      return;
    }
    if (inputMode === 'sweep') {
      activeDrag = { mode: 'sweep', sweptKeys: [hit.id] };
      engine.pushRow(hit.id);
      space.pulseRow(hit.id);
      space.setSweepState(activeDrag.sweptKeys, { sx: p.x, sy: p.y });
      playTone('tick');
      syncSpace();
      return;
    }
    activeDrag = { mode: 'flick', node: hit, startX: p.x, startY: p.y, dirIdx: 0 };
  });

  var lastDemoPos = null;
  window.addEventListener('pointermove', function (ev) {
    lastDemoPos = { x: ev.clientX, y: ev.clientY };
    var p = canvasCoords(ev);
    var nx = (ev.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    var ny = (ev.clientY / Math.max(1, window.innerHeight)) * 2 - 1;

    if (inputMode !== 'face-cam') {
      space.setCameraLook(nx, ny);
    }
    if (inputMode === 'gaze-demo') {
      updateGazeScreen(ev.clientX, ev.clientY, performance.now(), false);
    }

    if (!activeDrag) {
      var h = space.hitTest(p.x, p.y);
      space.setHoverNode(h);
      return;
    }

    if (activeDrag.mode === 'orbit') {
      space.setCameraLook(nx * 1.4, ny * 1.4);
      return;
    }

    if (activeDrag.mode === 'sweep') {
      var sh = space.hitTest(p.x, p.y);
      if (sh && sh.kind === 'row' && activeDrag.sweptKeys.indexOf(sh.id) < 0) {
        activeDrag.sweptKeys.push(sh.id);
        engine.pushRow(sh.id);
        space.pulseRow(sh.id);
        playTone('tick');
        syncSpace();
      }
      space.setSweepState(activeDrag.sweptKeys, { sx: p.x, sy: p.y });
      return;
    }

    if (activeDrag.mode === 'flick') {
      var dx = p.x - activeDrag.startX;
      var dy = p.y - activeDrag.startY;
      var dir = calcFlickDir(dx, dy);
      activeDrag.dirIdx = dir;
      if (dir !== 0 || Math.hypot(dx, dy) > 14) {
        space.setFlickOrb(activeDrag.node.id, dir);
      }
    }
  });

  function finishDrag() {
    if (!activeDrag) return;
    var d = activeDrag;
    activeDrag = null;
    if (d.mode === 'sweep') {
      window.setTimeout(function () { space.setSweepState([], null); }, 280);
    } else if (d.mode === 'flick') {
      space.setFlickOrb(null, 0);
      if (d.dirIdx === 0) {
        engine.pushRow(d.node.id);
        space.pulseRow(d.node.id);
      } else {
        engine.pushExact(d.node.row.flicks[d.dirIdx]);
        space.pulseRow(d.node.id);
      }
      playTone('tick');
      syncSpace();
    }
  }
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', finishDrag);

  // 顔カーソル／顔デモの滞留＆長まばたき確定（3Dノード＋下部DOMボタン両対応）
  var reticle = byId('reticle');
  var retRing = byId('ret-ring');
  var gazeKey = null;
  var gazeTarget3D = null;
  var gazeTargetDom = null;
  var gazeStartAt = 0;
  var gazeCooldownUntil = 0;
  var DWELL_MS = 620;
  var RING_CIRC = 113.1;

  function clearGaze() {
    if (gazeTargetDom) gazeTargetDom.classList.remove('gaze-hover');
    gazeTargetDom = null;
    gazeTarget3D = null;
    gazeKey = null;
    space.setHoverNode(null);
    retRing.style.strokeDashoffset = String(RING_CIRC);
  }

  function updateGazeScreen(sx, sy, now, instantFire) {
    reticle.classList.remove('hidden');
    reticle.style.left = sx + 'px';
    reticle.style.top = sy + 'px';

    var rect = canvas.getBoundingClientRect();
    var node3D = (sx >= rect.left && sx <= rect.right && sy >= rect.top && sy <= rect.bottom)
      ? space.hitTest(sx - rect.left, sy - rect.top) : null;
    var domEl = null;
    if (!node3D) {
      var raw = document.elementFromPoint(sx, sy);
      domEl = raw && raw.closest ? raw.closest('[data-gaze-dom="1"]') : null;
    }

    var nextKey = node3D ? ('3d:' + node3D.kind + ':' + node3D.id) : (domEl ? ('dom:' + domEl.id) : null);
    if (nextKey !== gazeKey) {
      if (gazeTargetDom) gazeTargetDom.classList.remove('gaze-hover');
      gazeKey = nextKey;
      gazeTarget3D = node3D;
      gazeTargetDom = domEl;
      gazeStartAt = now;
      space.setHoverNode(node3D);
      if (domEl) domEl.classList.add('gaze-hover');
    }

    if (!gazeKey || now < gazeCooldownUntil) {
      retRing.style.strokeDashoffset = String(RING_CIRC);
      return;
    }

    var fire = instantFire;
    if (!fire) {
      var prog = Math.max(0, Math.min(1, (now - gazeStartAt) / DWELL_MS));
      retRing.style.strokeDashoffset = String((1 - prog) * RING_CIRC);
      if (prog >= 1) fire = true;
    }
    if (fire) {
      gazeCooldownUntil = now + 560;
      gazeStartAt = now + 560;
      retRing.style.strokeDashoffset = String(RING_CIRC);
      if (gazeTarget3D) activateNode(gazeTarget3D);
      else if (gazeTargetDom) gazeTargetDom.click();
    }
  }

  // 0.1px 顔カメラ追跡（任意ON・離脱時即停止）
  var camStream = null;
  var faceTracker = null;
  var workCanvas = null;
  var workCtx = null;
  var lumBuf = null;
  var needLock = false;

  function stopCamera() {
    if (camStream) {
      camStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      camStream = null;
    }
    var vid = byId('cam-video');
    if (vid) vid.srcObject = null;
    byId('face-hud').classList.add('hidden');
    reticle.classList.add('hidden');
    clearGaze();
  }

  function openCameraWithFallback() {
    var md = navigator.mediaDevices;
    var tries = [
      { video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } }, audio: false },
      { video: { facingMode: 'user' }, audio: false },
      { video: true, audio: false }
    ];
    var idx = 0;
    function nextTry(lastErr) {
      if (idx >= tries.length) return Promise.reject(lastErr || new Error('Camera unavailable'));
      var c = tries[idx++];
      return md.getUserMedia(c).catch(function (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) throw err;
        return nextTry(err);
      });
    }
    return nextTry(null);
  }

  function diagnoseCamError(err) {
    var inFrame = false;
    try { inFrame = window.self !== window.top; } catch (_) { inFrame = true; }
    var name = (err && err.name) || '';
    if (!window.isSecureContext && location.protocol !== 'file:') {
      return 'HTTPS または localhost で開くと実カメラが使えます（現在: ' + location.protocol + '）。';
    }
    if (inFrame && (!navigator.mediaDevices || name === 'NotAllowedError' || name === 'SecurityError')) {
      return 'チャット内プレビュー枠の制限でカメラがブロックされています。HTMLを保存してChrome/Edgeで直接開くと実カメラが動きます。';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'カメラが見つかりませんでした。カメラ接続を確認してください。';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'カメラが他のアプリで使用中です。他アプリを閉じて再試行してください。';
    }
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'ブラウザでカメラ許可が拒否されています。アドレスバーの鍵マークからカメラを許可してください。';
    }
    return 'カメラ起動に失敗しました（' + (name || '制限') + '）。Chrome/Edgeで直接開くか「3D顔デモ」をお試しください。';
  }

  function startFaceCamera() {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || !FaceAPI) {
      byId('face-hud').classList.remove('hidden');
      byId('face-status').textContent = diagnoseCamError({ name: 'SecurityError' });
      return;
    }
    stopCamera();
    byId('face-hud').classList.remove('hidden');
    byId('face-status').textContent = 'カメラ起動中…（許可ダイアログが出たら「許可」を押してください）';

    openCameraWithFallback()
      .then(function (stream) {
        if (inputMode !== 'face-cam') { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        camStream = stream;
        var vid = byId('cam-video');
        vid.srcObject = stream;
        var waitReady = vid.readyState >= 1 ? Promise.resolve() : new Promise(function (resolve) {
          var done = function () { vid.removeEventListener('loadedmetadata', done); resolve(); };
          vid.addEventListener('loadedmetadata', done);
          window.setTimeout(done, 1200);
        });
        return waitReady.then(function () { return vid.play(); }).then(function () {
          faceTracker = FaceAPI.createTracker({ reachPxX: 4.5, reachPxY: 3.5, holdMs: 320 });
          workCanvas = document.createElement('canvas');
          workCanvas.width = 128; workCanvas.height = 80;
          workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
          lumBuf = new Uint8Array(128 * 80);
          needLock = true;
          byId('face-status').textContent = '3D顔追跡中：顔を左右(X)・上下(Y)・前後(Z)へ動かすと空間を飛び回れます！';
        });
      })
      .catch(function (err) {
        byId('face-status').textContent = diagnoseCamError(err);
      });
  }

  var demoZ = 0;

  function drawCamOverlay(out) {
    var ov = byId('cam-overlay');
    if (!ov) return;
    var octx = ov.getContext('2d');
    octx.clearRect(0, 0, 128, 80);
    if (!out || !out.zones || out.lost) return;
    var m = out.zones.main;
    octx.strokeStyle = out.dz > 0.15 ? '#2de1a0' : (out.dz < -0.15 ? '#fbbf24' : '#38bdf8');
    octx.lineWidth = 2;
    octx.strokeRect(m.x - m.w * 0.5, m.y - m.h * 0.5, m.w, m.h);
    octx.fillStyle = '#2de1a0';
    octx.fillRect(out.zones.eyeL.x - 2, out.zones.eyeL.y - 1.5, 4, 3);
    octx.fillRect(out.zones.eyeR.x - 2, out.zones.eyeR.y - 1.5, 4, 3);
  }

  function stepFaceCamera(now) {
    if (!camStream || inputMode !== 'face-cam' || !faceTracker) return;
    var vid = byId('cam-video');
    if (vid.readyState < 2) return;
    workCtx.drawImage(vid, 0, 0, 128, 80);
    var img = workCtx.getImageData(0, 0, 128, 80).data;
    for (var i = 0, p = 0; i < lumBuf.length; i++, p += 4) {
      lumBuf[i] = (img[p] * 77 + img[p + 1] * 150 + img[p + 2] * 29) >> 8;
    }
    var frame = { w: 128, h: 80, lum: lumBuf };
    var out = needLock ? (needLock = false, faceTracker.lock(frame)) : faceTracker.step(frame, now);
    byId('blink-fill').style.width = Math.round((out.blinkGauge || 0) * 100) + '%';
    var xr = byId('xyz-readout');
    if (xr) xr.textContent = 'Z: ' + (out.scaleZ || 1).toFixed(2) + '×';
    drawCamOverlay(out);
    if (!out.lost) {
      var gx = Math.max(12, Math.min(window.innerWidth - 12, (0.5 - out.dx * 0.48) * window.innerWidth));
      var gy = Math.max(12, Math.min(window.innerHeight - 12, (0.5 + out.dy * 0.48) * window.innerHeight));
      // 本物の3軸カメラ視点：左右(X)＋上下(Y)＋顔の前後(Z)で立体空間へ潜り込む／引く
      space.setCameraLook(-out.dx * 1.15, out.dy * 1.15, out.dz || 0, true);
      updateGazeScreen(gx, gy, now, out.switchEvent === 'blink' || out.switchEvent === 'mouth');
    } else {
      space.setCameraLook(0, 0, 0, true);
    }
  }

  function setMode(next) {
    if (inputMode === 'face-cam' && next !== 'face-cam') stopCamera();
    inputMode = next;
    ['flick', 'sweep', 'gaze-demo', 'face-cam'].forEach(function (m) {
      var el = byId('mode-' + m);
      el.classList.toggle('active', m === next);
      el.setAttribute('aria-pressed', String(m === next));
    });
    byId('demo-z-hud').classList.toggle('hidden', next !== 'gaze-demo');
    clearGaze();
    if (next !== 'gaze-demo' && next !== 'face-cam') {
      reticle.classList.add('hidden');
      demoZ = 0;
      var sl = byId('demo-z-slider');
      if (sl) sl.value = '0';
      space.setCameraLook(0, 0, 0, false);
    }
    if (next === 'gaze-demo') space.setCameraLook(0, 0, demoZ, true);
    if (next === 'face-cam') startFaceCamera();
  }

  var zSlider = byId('demo-z-slider');
  if (zSlider) {
    zSlider.addEventListener('input', function () {
      demoZ = Number(zSlider.value) / 100;
      if (lastDemoPos) {
        var nx = (lastDemoPos.x / Math.max(1, window.innerWidth)) * 2 - 1;
        var ny = (lastDemoPos.y / Math.max(1, window.innerHeight)) * 2 - 1;
        space.setCameraLook(nx, ny, demoZ, true);
      } else {
        space.setCameraLook(0, 0, demoZ, true);
      }
    });
  }
  canvas.addEventListener('wheel', function (ev) {
    if (inputMode === 'face-cam') return;
    ev.preventDefault();
    demoZ = Math.max(-1, Math.min(1, demoZ + (ev.deltaY < 0 ? 0.14 : -0.14)));
    if (zSlider) zSlider.value = String(Math.round(demoZ * 100));
    var nx = lastDemoPos ? (lastDemoPos.x / Math.max(1, window.innerWidth)) * 2 - 1 : 0;
    var ny = lastDemoPos ? (lastDemoPos.y / Math.max(1, window.innerHeight)) * 2 - 1 : 0;
    space.setCameraLook(nx, ny, demoZ, true);
  }, { passive: false });

  // 60fps メイン3Dレンダリングループ
  var lastFrameT = performance.now();
  function loop(now) {
    var dt = (now - lastFrameT) / 1000;
    lastFrameT = now;
    if (inputMode === 'face-cam') stepFaceCamera(now);
    else if (inputMode === 'gaze-demo' && lastDemoPos) updateGazeScreen(lastDemoPos.x, lastDemoPos.y, now, false);
    space.stepAndRender(dt);
    window.requestAnimationFrame(loop);
  }

  // ボタン配線
  byId('mode-flick').addEventListener('click', function () { setMode('flick'); });
  byId('mode-sweep').addEventListener('click', function () { setMode('sweep'); });
  byId('mode-gaze-demo').addEventListener('click', function () { setMode('gaze-demo'); });
  byId('mode-face-cam').addEventListener('click', function () { setMode('face-cam'); });
  byId('btn-face-lock').addEventListener('click', function () { needLock = true; });
  byId('btn-face-stop').addEventListener('click', function () { setMode('flick'); });

  byId('btn-mod').addEventListener('click', function () { if (engine.cycleLastModifier()) { playTone('tick'); syncSpace(); } });
  byId('btn-bs').addEventListener('click', function () { if (engine.backspace()) { playTone('tick'); syncSpace(); } });
  byId('btn-clear').addEventListener('click', function () { engine.clearInput(); playTone('tick'); syncSpace(); });
  byId('btn-undo').addEventListener('click', function () {
    engine.undoLastLearn(); saveLocal(engine.exportAll());
    byId('btn-undo').classList.add('hidden');
    byId('speed-badge').textContent = '直前の学習を取り消しました（間違いは覚えません）';
    syncSpace();
  });
  byId('btn-replay').addEventListener('click', function () { var s = engine.getLastSpoken(); if (s) { playTone(s.tone === 'alert' ? 'alert' : 'ok'); speakText(s.speak); } });
  byId('btn-big').addEventListener('click', function () { var s = engine.getLastSpoken(); if (!s) return; byId('big-text').textContent = s.speak; byId('big-modal').classList.remove('hidden'); });
  byId('big-speak').addEventListener('click', function () { var s = engine.getLastSpoken(); if (s) speakText(s.speak); });
  byId('big-close').addEventListener('click', function () { byId('big-modal').classList.add('hidden'); });

  byId('btn-settings').addEventListener('click', function () { byId('settings-modal').classList.remove('hidden'); });
  byId('btn-settings-close').addEventListener('click', function () { byId('settings-modal').classList.add('hidden'); });
  byId('btn-export').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(engine.exportAll(), null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'neon_kotoba_3d_backup.json'; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    byId('io-msg').textContent = '辞書と学習を書き出しました。';
  });
  byId('file-import').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        if (engine.importAll(JSON.parse(String(rd.result || '')))) {
          saveLocal(engine.exportAll()); byId('io-msg').textContent = '読み込みました。'; syncSpace();
        } else byId('io-msg').textContent = '形式が合いませんでした。';
      } catch (_) { byId('io-msg').textContent = '読み込みに失敗しました。'; }
    };
    rd.readAsText(f); e.target.value = '';
  });
  byId('btn-reset-mem').addEventListener('click', function () {
    engine.clearMemory(); saveLocal(engine.exportAll());
    byId('btn-undo').classList.add('hidden');
    byId('io-msg').textContent = '学習と記憶語をすべて消去しました。';
    syncSpace();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopSpeech(); stopCamera(); if (inputMode === 'face-cam') setMode('flick'); }
  });
  window.addEventListener('pagehide', function () { stopSpeech(); stopCamera(); });
  window.addEventListener('resize', function () { space.resize(); });

  space.resize();
  space.setNebulaWords(engine.allEntries().slice(10, 28));
  syncSpace();
  window.requestAnimationFrame(loop);
}());
