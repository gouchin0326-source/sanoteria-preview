(function () {
  'use strict';

  var glCanvas = document.getElementById('glCanvas');
  var camVideo = document.getElementById('camVideo');
  var camCanvas = document.getElementById('camCanvas');
  var camCtx = camCanvas.getContext('2d', { willReadFrequently: true });

  var tabDaily = document.getElementById('tabDaily');
  var tabPoetic = document.getElementById('tabPoetic');
  var btnInputToggle = document.getElementById('btnInputToggle');
  var btnBack = document.getElementById('btnBack');
  var breadcrumbEl = document.getElementById('breadcrumb');
  var draftTextEl = document.getElementById('draftText');
  var btnSaveMine = document.getElementById('btnSaveMine');
  var predictBar = document.getElementById('predictBar');
  var orbRing = document.getElementById('orbRing');
  var gazeHalo = document.getElementById('gazeHalo');
  var coreHint = document.getElementById('coreHint');

  var showOverlay = document.getElementById('showOverlay');
  var showCard = document.getElementById('showCard');
  var showBigText = document.getElementById('showBigText');

  var callOverlay = document.getElementById('callOverlay');
  var callCard = document.getElementById('callCard');
  var callStatus = document.getElementById('callStatus');
  var callBigText = document.getElementById('callBigText');
  var callPresetRow = document.getElementById('callPresetRow');

  var sleepOverlay = document.getElementById('sleepOverlay');
  var a11yModal = document.getElementById('a11yModal');
  var memoInput = document.getElementById('memoInput');
  var toastEl = document.getElementById('toast');

  var prefs = window.NeonWordUniverse.loadPrefs();
  var universe = window.NeonWordUniverse.createUniverse();
  var audio = window.NeonWordSoftAudio.createAudio();
  var spatial = window.NeonSpatialInput.createSpatialInput({ modality: 'touch', sensitivity: prefs.sensitivity || 1.0 });

  var renderer = null;
  try {
    renderer = window.NeonWordFieldRenderer.createRenderer(glCanvas, window.NeonWordFieldShaders);
  } catch (_) {
    renderer = null;
  }

  var activeModality = 'touch'; // 'touch' | 'face' | 'hand'
  var mediaStream = null;
  var camActive = false;
  var lumBuf = new Uint8Array(128 * 80);

  // 長めの瞬きクリック＆任意滞留の状態（普通の瞬き0.1〜0.35sは100%無視）
  var hoverIdx = -1;
  var dwellAccMs = 0;
  var blinkHoldMs = 0;
  var cooldownMs = 0;
  var sleepWakeBlinkMs = 0;

  var modeMix = prefs.mode === 'daily' ? 1.0 : 0.0;
  var diveAnim = 0;
  var bloomPulse = 0;
  var lookX = 0, lookY = 0;
  var toastTimer = 0;
  var selectedCallMsg = window.NeonWordUniverse.CALL_PRESETS[0];

  function showToast(msg, sec) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    toastTimer = sec || 2.2;
  }

  function applyPrefsUI() {
    document.body.classList.remove('font-normal', 'font-large', 'font-xlarge');
    document.body.classList.add('font-' + (prefs.fontSize || 'large'));
    document.body.classList.toggle('high-contrast', !!prefs.highContrast);
    audio.setChimeMuted(!prefs.chimeOn);
    document.getElementById('chkContrast').checked = !!prefs.highContrast;
    document.getElementById('chkChime').checked = !!prefs.chimeOn;

    Array.prototype.forEach.call(document.querySelectorAll('#segFont .seg-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-font') === prefs.fontSize);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segBlink .seg-btn'), function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-blink')) === Number(prefs.blinkClickMs || 650));
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segDwell .seg-btn'), function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-dwell')) === Number(prefs.dwellMs || 0));
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segModality .seg-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-mod') === activeModality);
    });

    var labels = { touch: 'タッチ', face: '顔カメラ', hand: '空中手' };
    btnInputToggle.textContent = labels[activeModality] || 'タッチ';
    coreHint.innerHTML = activeModality === 'touch'
      ? 'ふれて<br>えらぶ'
      : (activeModality === 'face' ? '顔を向けて<br>長めの瞬き' : '手を向けて<br>パーで決定');
  }

  function resize() {
    var w = window.innerWidth || 640;
    var h = window.innerHeight || 480;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (renderer) renderer.resize(w, h, dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function renderFieldUI() {
    var st = universe.state;
    tabDaily.classList.toggle('active', st.mode === 'daily');
    tabDaily.setAttribute('aria-selected', st.mode === 'daily' ? 'true' : 'false');
    tabPoetic.classList.toggle('active', st.mode === 'poetic');
    tabPoetic.setAttribute('aria-selected', st.mode === 'poetic' ? 'true' : 'false');

    breadcrumbEl.textContent = universe.getBreadcrumb();
    btnBack.classList.toggle('hidden', st.view === 'root');

    var text = universe.getDraftText();
    if (text) {
      draftTextEl.textContent = text;
      draftTextEl.classList.remove('placeholder');
      btnSaveMine.classList.remove('hidden');
    } else {
      draftTextEl.textContent = st.mode === 'daily'
        ? '伝えたいことばをえらんでください'
        : 'ことばにふれて、そっと紡いでみましょう';
      draftTextEl.classList.add('placeholder');
      btnSaveMine.classList.add('hidden');
    }

    var preds = universe.getPredictions();
    predictBar.innerHTML = '';
    predictBar.classList.toggle('hidden', preds.length === 0);
    preds.forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pred-chip';
      b.textContent = w;
      b.addEventListener('click', function () { onSelectionEffect(universe.applyPrediction(w)); });
      predictBar.appendChild(b);
    });

    // アイコンゼロの6方向オーブ描画
    var orbs = universe.getOrbs();
    orbRing.innerHTML = '';
    orbs.forEach(function (orb, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-orb pos-' + idx;
      btn.setAttribute('data-idx', String(idx));
      btn.setAttribute('aria-label', orb.label);
      btn.style.borderColor = orb.color || 'rgba(215,228,255,0.3)';
      btn.innerHTML = '<span class="orb-label">' + orb.label + '</span><span class="orb-dwell-bar"></span>';
      btn.addEventListener('click', function () { onSelectionEffect(universe.selectOrb(orb)); });
      orbRing.appendChild(btn);
    });
  }

  function renderCallPresets() {
    callPresetRow.innerHTML = '';
    window.NeonWordUniverse.CALL_PRESETS.forEach(function (msg) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'call-chip' + (msg === selectedCallMsg ? ' active' : '');
      b.textContent = msg;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        selectedCallMsg = msg;
        callBigText.textContent = msg;
        renderCallPresets();
      });
      callPresetRow.appendChild(b);
    });
  }

  function onSelectionEffect(res) {
    if (!res || res.action === 'none') return;
    hoverIdx = -1;
    dwellAccMs = 0;
    blinkHoldMs = 0;
    cooldownMs = 520;
    if (res.action === 'dive') {
      diveAnim = 1.0;
      audio.playDive(universe.state.historyStack.length);
    } else if (res.action === 'weave') {
      bloomPulse = 1.0;
      audio.playWeave(universe.state.tokens.length);
      spatial.haptic('prism');
    }
    // 重要：選択結果では絶対に自動読み上げを行わない
    renderFieldUI();
  }

  function stopCamera() {
    camActive = false;
    if (mediaStream) {
      mediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      mediaStream = null;
    }
    camVideo.srcObject = null;
    gazeHalo.classList.add('hidden');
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

  async function setInputModality(mod) {
    activeModality = mod;
    spatial.resetAll();
    hoverIdx = -1;
    dwellAccMs = 0;
    blinkHoldMs = 0;

    if (mod === 'face' || mod === 'hand') {
      if (!camActive) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          activeModality = 'touch';
          spatial.setModality('touch');
          applyPrefsUI();
          showToast('カメラ非対応のためタッチ操作を使います', 2.4);
          return;
        }
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
            audio: false
          });
          camVideo.srcObject = mediaStream;
          await camVideo.play();
          camActive = true;
        } catch (_) {
          activeModality = 'touch';
          spatial.setModality('touch');
          applyPrefsUI();
          showToast('カメラ未許可のためタッチ操作で動作します', 2.4);
          return;
        }
      }
      spatial.setModality(mod);
      gazeHalo.classList.remove('hidden');
      if (mod === 'face') {
        setTimeout(function () { var f = captureLuma(); if (f) spatial.lockFace(f); }, 220);
        showToast('顔カメラ開始：顔を向けて「長めの瞬き」でクリックできます', 2.8);
      } else {
        showToast('空中ハンド開始：手を向けてパーで決定・左振りで戻ります', 2.8);
      }
    } else {
      stopCamera();
      spatial.setModality('touch');
    }
    applyPrefsUI();
  }

  // 相手に見せる（特大表示）
  function openShowWithText(text) {
    if (!text || !String(text).trim()) {
      showToast('まずことばをえらんでください', 1.8);
      return;
    }
    showBigText.textContent = String(text).trim();
    showCard.classList.remove('flipped');
    showOverlay.classList.remove('hidden');
    audio.playShow();
  }

  // 呼び出しベル
  function openCallOverlay(autoRing) {
    var draft = universe.getDraftText().trim();
    selectedCallMsg = draft || window.NeonWordUniverse.CALL_PRESETS[0];
    callBigText.textContent = selectedCallMsg;
    renderCallPresets();
    callOverlay.classList.remove('hidden');
    if (autoRing) {
      audio.startCallBell();
      callCard.classList.add('ringing');
      callStatus.textContent = 'チャイムを鳴らしています（タップで停止）';
    } else {
      audio.stopCallBell();
      callCard.classList.remove('ringing');
      callStatus.textContent = '下の「チャイムを鳴らす」で隣の部屋へ知らせます';
    }
  }

  function closeCallOverlay() {
    audio.stopCallBell();
    callCard.classList.remove('ringing');
    callOverlay.classList.add('hidden');
  }

  // UI結線
  tabDaily.addEventListener('click', function () {
    universe.setMode('daily');
    prefs.mode = 'daily';
    window.NeonWordUniverse.savePrefs(prefs);
    renderFieldUI();
  });

  tabPoetic.addEventListener('click', function () {
    universe.setMode('poetic');
    prefs.mode = 'poetic';
    window.NeonWordUniverse.savePrefs(prefs);
    renderFieldUI();
  });

  btnInputToggle.addEventListener('click', function () {
    var next = activeModality === 'touch' ? 'face' : (activeModality === 'face' ? 'hand' : 'touch');
    setInputModality(next);
  });

  document.getElementById('btnCallOpen').addEventListener('click', function () { openCallOverlay(false); });
  document.getElementById('btnCallRing').addEventListener('click', function () {
    audio.startCallBell();
    callCard.classList.add('ringing');
    callStatus.textContent = 'チャイムを鳴らしています';
    spatial.haptic('shatter');
  });
  document.getElementById('btnCallStop').addEventListener('click', function () {
    audio.stopCallBell();
    callCard.classList.remove('ringing');
    callStatus.textContent = 'チャイムを止めました';
  });
  document.getElementById('btnCallClose').addEventListener('click', closeCallOverlay);

  // 常駐クイック返事（0.5秒で即答・特大表示、自動読み上げなし）
  Array.prototype.forEach.call(document.querySelectorAll('[data-quick]'), function (btn) {
    btn.addEventListener('click', function () {
      openShowWithText(btn.getAttribute('data-quick'));
    });
  });

  // おやすみ画面（目の休憩）
  document.getElementById('btnSleepDim').addEventListener('click', function () {
    sleepWakeBlinkMs = 0;
    sleepOverlay.classList.remove('hidden');
  });
  sleepOverlay.addEventListener('click', function () { sleepOverlay.classList.add('hidden'); });

  btnBack.addEventListener('click', function () {
    if (universe.goBack()) { audio.playUndo(); renderFieldUI(); }
  });

  document.getElementById('btnUndo').addEventListener('click', function () {
    if (universe.undoLast()) { audio.playUndo(); renderFieldUI(); }
    else if (universe.goBack()) { audio.playUndo(); renderFieldUI(); }
  });

  document.getElementById('btnClear').addEventListener('click', function () {
    universe.clearDraft();
    audio.playUndo();
    renderFieldUI();
    showToast('ことばを消しました', 1.6);
  });

  btnSaveMine.addEventListener('click', function () {
    if (universe.saveCurrentToMine()) showToast('「よく使う」に登録しました', 2.0);
    else showToast('すでに登録済みか、30文字を超えています', 2.0);
  });

  document.getElementById('btnShow').addEventListener('click', function () { openShowWithText(universe.getDraftText()); });
  document.getElementById('btnFlip180').addEventListener('click', function () { showCard.classList.toggle('flipped'); });
  document.getElementById('btnCloseShow').addEventListener('click', function () { showOverlay.classList.add('hidden'); });
  showCard.addEventListener('click', function () { showOverlay.classList.add('hidden'); });

  function triggerExplicitSpeak(textOverride) {
    var text = (typeof textOverride === 'string' ? textOverride : universe.getDraftText()).trim();
    if (!text) { showToast('まずことばをえらんでください', 1.8); return; }
    var ok = audio.speakExplicit(text, true);
    if (ok) showToast('声で読み上げました', 1.6);
    else showToast('読み上げ非対応のため「大きく見せる」をご利用ください', 2.4);
  }
  document.getElementById('btnSpeak').addEventListener('click', function () { triggerExplicitSpeak(); });
  document.getElementById('btnShowSpeak').addEventListener('click', function () { triggerExplicitSpeak(showBigText.textContent); });

  // せっていモーダル
  document.getElementById('btnA11y').addEventListener('click', function () { applyPrefsUI(); a11yModal.classList.remove('hidden'); });
  document.getElementById('btnCloseA11y').addEventListener('click', function () { a11yModal.classList.add('hidden'); });

  document.getElementById('btnMemoShow').addEventListener('click', function () {
    var txt = (memoInput.value || '').trim();
    if (!txt) return;
    memoInput.value = ''; // 使い捨て：履歴を残さない
    a11yModal.classList.add('hidden');
    openShowWithText(txt);
  });

  Array.prototype.forEach.call(document.querySelectorAll('#segModality .seg-btn'), function (b) {
    b.addEventListener('click', function () { setInputModality(b.getAttribute('data-mod')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#segBlink .seg-btn'), function (b) {
    b.addEventListener('click', function () {
      prefs.blinkClickMs = Number(b.getAttribute('data-blink')) || 650;
      window.NeonWordUniverse.savePrefs(prefs);
      applyPrefsUI();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#segDwell .seg-btn'), function (b) {
    b.addEventListener('click', function () {
      prefs.dwellMs = Number(b.getAttribute('data-dwell')) || 0;
      window.NeonWordUniverse.savePrefs(prefs);
      applyPrefsUI();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#segFont .seg-btn'), function (b) {
    b.addEventListener('click', function () {
      prefs.fontSize = b.getAttribute('data-font');
      window.NeonWordUniverse.savePrefs(prefs);
      applyPrefsUI();
    });
  });
  document.getElementById('chkContrast').addEventListener('change', function () {
    prefs.highContrast = !!this.checked;
    window.NeonWordUniverse.savePrefs(prefs);
    applyPrefsUI();
  });
  document.getElementById('chkChime').addEventListener('change', function () {
    prefs.chimeOn = !!this.checked;
    window.NeonWordUniverse.savePrefs(prefs);
    applyPrefsUI();
  });
  document.getElementById('btnRecalFace').addEventListener('click', function () {
    var f = captureLuma();
    if (f) spatial.lockFace(f);
    a11yModal.classList.add('hidden');
    showToast('顔の正面をいまの姿勢に合わせました', 2.0);
  });
  document.getElementById('btnWipePrefs').addEventListener('click', function () {
    prefs = window.NeonWordUniverse.wipePrefs();
    universe = window.NeonWordUniverse.createUniverse();
    applyPrefsUI();
    renderFieldUI();
    showToast('設定と登録ことばを初期化しました', 2.0);
  });

  window.addEventListener('keydown', function (e) {
    if (!a11yModal.classList.contains('hidden')) return;
    if (e.key >= '1' && e.key <= '6') {
      var orbs = universe.getOrbs();
      var idx = parseInt(e.key, 10) - 1;
      if (orbs[idx]) onSelectionEffect(universe.selectOrb(orbs[idx]));
    } else if (e.key === 'Escape') {
      if (!callOverlay.classList.contains('hidden')) closeCallOverlay();
      else if (!showOverlay.classList.contains('hidden')) showOverlay.classList.add('hidden');
      else if (!sleepOverlay.classList.contains('hidden')) sleepOverlay.classList.add('hidden');
      else if (universe.goBack()) { audio.playUndo(); renderFieldUI(); }
    } else if (e.key === 'Backspace') {
      if (universe.undoLast()) { audio.playUndo(); renderFieldUI(); }
    } else if (e.key === 'Enter' && showOverlay.classList.contains('hidden')) {
      openShowWithText(universe.getDraftText());
    }
  });

  function emergencyStop() {
    stopCamera();
    audio.stopAll();
    showOverlay.classList.add('hidden');
    callOverlay.classList.add('hidden');
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) emergencyStop(); });
  window.addEventListener('pagehide', emergencyStop);

  applyPrefsUI();
  renderFieldUI();

  var lastTs = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toastEl.classList.add('hidden');
    }
    if (cooldownMs > 0) cooldownMs = Math.max(0, cooldownMs - dt * 1000);

    var targetModeMix = universe.state.mode === 'daily' ? 1.0 : 0.0;
    modeMix += (targetModeMix - modeMix) * Math.min(1, dt * 3.0);
    diveAnim = Math.max(0, diveAnim - dt * 1.4);
    bloomPulse = Math.max(0, bloomPulse - dt * 1.3);

    var isSleep = !sleepOverlay.classList.contains('hidden');
    var modalsOpen = !showOverlay.classList.contains('hidden')
      || !callOverlay.classList.contains('hidden')
      || !a11yModal.classList.contains('hidden')
      || isSleep;

    if ((activeModality === 'face' || activeModality === 'hand') && camActive) {
      var frame = captureLuma();
      var inp = spatial.step(dt, { frame: frame, videoEl: camVideo, nowMs: now });

      // おやすみ画面中も長めの瞬きで静かに復帰できる
      if (isSleep) {
        if (inp.expression && inp.expression.eyesClosed) {
          sleepWakeBlinkMs += dt * 1000;
          if (sleepWakeBlinkMs >= (prefs.blinkClickMs || 650)) {
            sleepWakeBlinkMs = 0;
            sleepOverlay.classList.add('hidden');
          }
        } else {
          sleepWakeBlinkMs = 0;
        }
      } else if (!modalsOpen) {
        lookX += (inp.steerX - lookX) * Math.min(1, dt * 8);
        lookY += (inp.steerY - lookY) * Math.min(1, dt * 8);

        gazeHalo.style.left = (50 + lookX * 38).toFixed(1) + '%';
        gazeHalo.style.top = (50 - lookY * 36).toFixed(1) + '%';

        if (inp.swipeX < 0 && cooldownMs <= 0) {
          if (universe.goBack()) { audio.playUndo(); cooldownMs = 550; renderFieldUI(); }
        }

        var orbs = universe.getOrbs();
        var hit = cooldownMs > 0 ? -1 : universe.hitRadialOrb(lookX, lookY, 0.25);
        if (hit >= orbs.length) hit = -1;

        var blinkThresh = prefs.blinkClickMs || 650;
        if (hit !== hoverIdx) {
          hoverIdx = hit;
          dwellAccMs = 0;
          blinkHoldMs = 0;
        } else if (hit >= 0) {
          if (prefs.dwellMs > 0) dwellAccMs += dt * 1000;
          // 長めの瞬きクリック（普通の瞬き 100〜350ms は無視、途中で目を開ければ即キャンセル）
          if (activeModality === 'face' && inp.expression && inp.expression.eyesClosed) {
            blinkHoldMs += dt * 1000;
          } else {
            blinkHoldMs = 0;
          }
          var handConfirm = activeModality === 'hand' && (inp.burstPulse || inp.pushPulse);
          var dwellDone = prefs.dwellMs > 0 && dwellAccMs >= prefs.dwellMs;
          var blinkClickDone = blinkHoldMs >= blinkThresh;
          if (blinkClickDone || dwellDone || handConfirm) {
            blinkHoldMs = 0;
            onSelectionEffect(universe.selectOrb(orbs[hit]));
          }
        } else {
          blinkHoldMs = 0;
        }

        // 視覚ゲージ：長めの瞬き進行度 or 滞留進行度を分かりやすく表示
        var nodes = orbRing.querySelectorAll('.word-orb');
        var blinkPct = blinkThresh > 0 ? (blinkHoldMs / blinkThresh) * 100 : 0;
        var dwellPct = prefs.dwellMs > 0 ? (dwellAccMs / prefs.dwellMs) * 100 : 0;
        var pct = hoverIdx >= 0 ? Math.min(100, Math.max(blinkPct, dwellPct)) : 0;
        for (var i = 0; i < nodes.length; i++) {
          var isHov = i === hoverIdx;
          nodes[i].classList.toggle('hovered', isHov);
          var bar = nodes[i].querySelector('.orb-dwell-bar');
          if (bar) bar.style.width = isHov ? pct.toFixed(1) + '%' : '0%';
        }
      }
    } else {
      lookX += (Math.sin(now * 0.0004) * 0.14 - lookX) * Math.min(1, dt * 3);
      lookY += (Math.cos(now * 0.0003) * 0.08 - lookY) * Math.min(1, dt * 3);
    }

    if (renderer) {
      renderer.render({
        time: now * 0.001,
        lookX: lookX,
        lookY: lookY,
        dive: diveAnim,
        modeMix: modeMix,
        warmth: Math.min(1, universe.state.tokens.length * 0.28),
        bloomPulse: bloomPulse
      }, dt);
    }
  }

  requestAnimationFrame(loop);
})();
