(function () {
  'use strict';

  var FaceMod = window.MiraiaFaceMuscle;
  var HybridFaceMod = window.NeonHybridFace;
  var HybridHandMod = window.NeonHybridHand;
  var SpatialMod = window.NeonSpatialInput;
  var AudioMod = window.MiraiaWonderAudio;
  var MemMod = window.MiraiaMemoryJar;
  var LupiMod = window.MiraiaLupiGuide;
  var ShadersMod = window.MiraiaWonderShaders;
  var GlMod = window.MiraiaGlRenderer;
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
  // 共通ハイブリッド顔エンジン（APK同梱MediaPipe 52表情があれば自動昇格・なければ0モデル10軸顔筋）
  var faceEngine = HybridFaceMod ? HybridFaceMod.createHybrid(SENS_PRESETS.video) : FaceMod.createEngine(SENS_PRESETS.video);
  // APK同梱MediaPipe Hands 21関節が注入された場合のみ同時手ジェスチャー（グー溜め・パー開花・押し出し・指くるくる）を自動連動
  var handEngine = HybridHandMod ? HybridHandMod.createHybridHand({}) : null;
  var spatialHub = SpatialMod ? SpatialMod.createSpatialInput({ modality: 'touch' }) : null;

  var glCanvas = document.getElementById('glCanvas');
  var hudCanvas = document.getElementById('hudCanvas');
  var hudCtx = hudCanvas.getContext('2d');
  var hiddenCam = document.getElementById('hiddenCam');
  if (spatialHub) spatialHub.bindDOM(glCanvas);

  var glRenderer = null;
  try {
    glRenderer = GlMod.createRenderer(glCanvas, ShadersMod);
  } catch (_) {
    glRenderer = null;
  }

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

  var btnQuickWorld = document.getElementById('btnQuickWorld');
  var btnToggleGlide = document.getElementById('btnToggleGlide');
  var worldFps = document.getElementById('worldFps');
  var worldWhisper = document.getElementById('worldWhisper');
  var worldGuideDrawer = document.getElementById('worldGuideDrawer');
  var btnRezeroFace = document.getElementById('btnRezeroFace');
  var touchPills = document.getElementById('touchPills');
  var liveLupiToast = document.getElementById('liveLupiToast');

  var retDropBadge = document.getElementById('retDropBadge');
  var retLupiLine = document.getElementById('retLupiLine');
  var retWarmth = document.getElementById('retWarmth');
  var retPassed = document.getElementById('retPassed');
  var retResonance = document.getElementById('retResonance');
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

  // Phases: 'opening' | 'scanning' | 'world' | 'returning' | 'keepsake'
  var phase = 'opening';
  var phaseTimer = 0;
  var selectedWorld = WorldsMod.WORLDS[0];
  var beforeWarmth = 0.25;
  var viewBounds = { w: 375, h: 667 };
  var whisperTimer = null;
  var lupiToastTimer = null;
  var wipeConfirmTimer = null;

  // Ephemeral offscreen 128x80 luminance capture (raw video never shown or persisted)
  var camStream = null;
  var camActive = false;
  var pendingAutoLock = false;
  var capCanvas = document.createElement('canvas');
  capCanvas.width = 128;
  capCanvas.height = 80;
  var capCtx = capCanvas.getContext('2d', { willReadFrequently: true });
  var lumBuf = new Uint8Array(128 * 80);

  var liveFace = {
    dx: 0, dy: 0, dz: 0, roll: 0,
    smile: 0, browUp: 0, frown: 0, jawOpen: 0,
    blinkL: 0, blinkR: 0, eyesClosed: false,
    blinkPulse: false, winkL: false, winkR: false,
    warmth: 0.25, calm: 0.55, wonder: 0.2
  };
  var pointer = { active: false, x: 0, y: 0, holdTime: 0 };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function resizeAll() {
    var w = Math.max(320, window.innerWidth || 375);
    var h = Math.max(320, window.innerHeight || 667);
    viewBounds.w = w; viewBounds.h = h;
    if (glRenderer) glRenderer.resize(w, h);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    hudCanvas.width = Math.round(w * dpr);
    hudCanvas.height = Math.round(h * dpr);
    hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  function sayLiveLupi(msg) {
    liveLupiToast.textContent = msg;
    liveLupiToast.classList.remove('hidden');
    if (lupiToastTimer) clearTimeout(lupiToastTimer);
    lupiToastTimer = setTimeout(function () {
      liveLupiToast.classList.add('hidden');
    }, 3600);
  }

  function showOpeningNotice(msg) {
    openingNotice.textContent = msg;
    openingNotice.classList.toggle('hidden', !msg);
  }

  async function startCamera() {
    showOpeningNotice('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showOpeningNotice('このブラウザはカメラ非対応のため、指でそっと楽しむモードで開けます。');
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
      showOpeningNotice('カメラ許可がないため、指でそっと楽しむモードで絶景の旅へ出発できます。');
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
    viewTransition.classList.toggle('hidden', name !== 'scanning' && name !== 'returning');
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
    transKicker.textContent = camActive ? '✨ ルピがあなたの表情を感じています…' : '✨ 不思議の扉をひらいています…';
    transText.textContent = camActive
      ? '動画を見るように、そのまま楽にしていてね。今の気分にぴったりの絶景へ連れていくよ。'
      : '1分間、美しい空と音をゆったり味わおうね。';
    scanAuraFill.style.width = '12%';
    audio.playLupiChirp('gentle', 3);
  }

  function beginWorld(worldObj) {
    selectedWorld = worldObj;
    runner.initWorld(worldObj, 60);
    phase = 'world';
    phaseTimer = 0;
    setView('world');
    btnQuickWorld.textContent = worldObj.icon + ' ' + worldObj.title + ' ↻';
    btnToggleGlide.textContent = runner.isAutoGlide() ? '✈️ オート' : '🧭 自由';
    worldWhisper.textContent = camActive ? worldObj.gestureHint : '指でそっとなぞって旋回 · 下のボタンでほほえみ/まばたき';
    worldWhisper.classList.remove('faded');
    worldGuideDrawer.classList.add('hidden');
    btnRezeroFace.classList.toggle('hidden', !camActive);
    touchPills.classList.toggle('hidden', camActive);

    audio.playWarpHole();
    sayLiveLupi(worldObj.lupiHint);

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
    var rec = memory.recordJourney(sum.world, beforeWarmth, liveFace.warmth, sum.blooms + sum.passed, sum.ripples);

    retDropBadge.textContent = sum.world.icon + ' 『' + sum.world.title + '』の光のしずく' + (rec.isFirstDiscovery ? '（初発見！）' : '');
    retLupiLine.textContent = rec.lupiLine;
    retWarmth.textContent = '+' + rec.warmthGainPct + '%';
    retPassed.textContent = String(sum.passed);
    retResonance.textContent = String(sum.blooms + sum.ripples + sum.bubbles);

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
      item.innerHTML =
        '<span class="book-ico">' + w.icon + '</span>' +
        '<span class="book-meta"><strong>' + w.title + (disc ? '（訪問 ' + disc.visits + '回）' : '') + '</strong><small>' + w.desc + '</small></span>' +
        '<span class="book-go">飛ぶ ▶</span>';
      item.addEventListener('click', function () {
        modalBook.classList.add('hidden');
        audio.init();
        beginWorld(w);
      });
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

  btnQuickWorld.addEventListener('click', function () {
    var nextIdx = (selectedWorld.idx + 1) % WorldsMod.WORLDS.length;
    beginWorld(WorldsMod.WORLDS[nextIdx]);
  });

  btnToggleGlide.addEventListener('click', function () {
    var next = !runner.isAutoGlide();
    runner.setAutoGlide(next);
    btnToggleGlide.textContent = next ? '✈️ オート' : '🧭 自由';
    sayLiveLupi(next ? 'オート滑空！動画を見るように眺めるだけでいいよ' : '自由飛行！わずかな顔の傾きで空を旋回できるよ');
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
      sayLiveLupi('今の顔を正面基準にリセットしたよ！');
    }
  });
  document.getElementById('btnWorldExit').addEventListener('click', enterOpening);

  touchPills.addEventListener('click', function (e) {
    var b = e.target.closest('.touch-pill');
    if (!b || phase !== 'world') return;
    audio.init();
    var g = b.getAttribute('data-gesture');
    if (g === 'smile') { liveFace.smile = 0.85; liveFace.warmth = Math.min(1, liveFace.warmth + 0.14); sayLiveLupi('わあ、今のほほえみで空が温かく光ったよ！'); }
    if (g === 'breath') { runner.triggerBoost(audio); sayLiveLupi('ふわっと超音速ワープ！'); }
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
  glCanvas.addEventListener('pointerdown', function (e) {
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

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      audio.silence();
      if (camActive) stopCamera();
    }
  });
  window.addEventListener('pagehide', function () { audio.silence(); stopCamera(); });
  window.addEventListener('resize', resizeAll);

  // Main 60fps loop
  var lastTime = performance.now();
  function frame(now) {
    var dt = clamp((now - lastTime) / 1000, 0.001, 0.06);
    lastTime = now;

    if (glRenderer) {
      glRenderer.updateAutoScale(dt, viewBounds.w, viewBounds.h);
      if (!worldFps.classList.contains('hidden')) {
        var stGl = glRenderer.getStats();
        worldFps.textContent = stGl.fps + 'fps · ' + stGl.scale.toFixed(2) + 'x';
      }
    }

    if (camActive && captureLuminance()) {
      var fObj = { w: 128, h: 80, lum: lumBuf };
      if (pendingAutoLock) {
        faceEngine.lock(fObj);
        pendingAutoLock = false;
      }
      var out = HybridFaceMod ? faceEngine.step(fObj, hiddenCam, now) : faceEngine.step(fObj, now);
      if (out.locked && !out.lost) {
        liveFace = out;
      } else {
        liveFace.blinkPulse = false; liveFace.winkL = false; liveFace.winkR = false;
      }
      // ネイティブ MediaPipe Hands 21関節が注入されている場合のみ、顔滑空＋手魔法を同時連動（0モデル時は干渉ゼロ）
      if (handEngine && window.NeonLocalHandAdapter) {
        var ho = handEngine.step(null, hiddenCam, now);
        if (ho && ho.active) {
          if (ho.charge > 0.2) liveFace.warmth = Math.min(1, liveFace.warmth + ho.charge * dt * 0.45);
          if ((ho.burstPulse || ho.pushPulse) && phase === 'world') {
            runner.onGentleGesture('smile', liveFace, viewBounds, audio);
            if (spatialHub) spatialHub.haptic('chain');
          }
          if (ho.spinDir !== 0 && phase === 'world') {
            runner.onGentleGesture('blink', liveFace, viewBounds, audio);
          }
        }
      }
    } else {
      liveFace.blinkPulse = false; liveFace.winkL = false; liveFace.winkR = false;
      var spOut = spatialHub ? spatialHub.step(dt, { nowMs: now }) : null;
      var tx = pointer.active ? pointer.x : Math.sin(now * 0.0005) * 0.14;
      var ty = pointer.active ? pointer.y : Math.cos(now * 0.0004) * 0.1;
      liveFace.dx += (tx - liveFace.dx) * Math.min(1, dt * 6);
      liveFace.dy += (ty - liveFace.dy) * Math.min(1, dt * 6);
      liveFace.roll += (tx * 0.7 - liveFace.roll) * Math.min(1, dt * 5);
      if (spOut) {
        liveFace.dz = spOut.pinch * 0.7;
        if (spOut.swipeX !== 0 && phase === 'world') {
          liveFace.winkL = spOut.swipeX < 0;
          liveFace.winkR = spOut.swipeX > 0;
          runner.onGentleGesture('blink', liveFace, viewBounds, audio);
        }
      }
      if (pointer.active) {
        pointer.holdTime += dt;
        if (pointer.holdTime > 0.55) {
          liveFace.smile = Math.min(1, liveFace.smile + dt * 1.4);
          liveFace.warmth = Math.min(1, liveFace.warmth + dt * 0.25);
        }
      } else {
        liveFace.smile = Math.max(0, liveFace.smile - dt * 0.8);
      }
    }

    var tSec = now * 0.001;
    lupi.update(dt, liveFace, tSec);

    var isPreview = phase !== 'world';
    var done = runner.update(dt, liveFace, viewBounds, audio, isPreview);

    // 1. Render cinema-grade WebGL2 HDR raymarched Wonderland scenery (live even behind the mirror!)
    if (glRenderer) {
      glRenderer.render(runner.getGlState());
      hudCtx.clearRect(0, 0, viewBounds.w, viewBounds.h);
    } else {
      runner.renderFallback2D(hudCtx, viewBounds);
    }

    // 2. Render Lupi & subtle 3px timeline on transparent HUD overlay
    var accId = memory.getState().equippedAccessory || 'none';
    if (phase === 'opening' || phase === 'keepsake' || phase === 'scanning' || phase === 'returning') {
      lupi.render(hudCtx, viewBounds.w * 0.5, viewBounds.h * 0.35, Math.min(viewBounds.w, viewBounds.h) < 420 ? 0.92 : 1.12, tSec, liveFace, accId);
    } else if (phase === 'world') {
      runner.renderHudTimeline(hudCtx, viewBounds);
      // Mini Lupi riding gently in bottom-right corner reacting to your expressions!
      lupi.render(hudCtx, viewBounds.w - 44, viewBounds.h - 54, 0.34, tSec, liveFace, accId);
    }

    if (phase === 'scanning') {
      phaseTimer += dt;
      scanAuraFill.style.width = Math.min(100, (phaseTimer / 2.4) * 100).toFixed(1) + '%';
      if (phaseTimer >= 2.4) {
        var chosen = selectedWorld || WorldsMod.pickWorldForMood(liveFace, memory.getState().discovered);
        beforeWarmth = liveFace.warmth;
        beginWorld(chosen);
      }
    } else if (phase === 'world' && done) {
      beginReturn();
    } else if (phase === 'returning') {
      phaseTimer += dt;
      scanAuraFill.style.width = Math.min(100, (phaseTimer / 1.4) * 100).toFixed(1) + '%';
      if (phaseTimer >= 1.4) showKeepsake();
    }

    requestAnimationFrame(frame);
  }

  applySettings();
  resizeAll();
  enterOpening();
  requestAnimationFrame(frame);
})();
