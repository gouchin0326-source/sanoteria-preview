(function () {
  'use strict';

  var glCanvas = document.getElementById('glCanvas');
  var camVideo = document.getElementById('camVideo');
  var camCanvas = document.getElementById('camCanvas');
  var camCtx = camCanvas.getContext('2d', { willReadFrequently: true });

  var tabPoetic = document.getElementById('tabPoetic');
  var tabDaily = document.getElementById('tabDaily');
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
  var a11yModal = document.getElementById('a11yModal');
  var privacyModal = document.getElementById('privacyModal');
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

  // 顔／空中手 6方向滞留状態（誤爆防止：外れたら即キャンセル）
  var hoverIdx = -1;
  var dwellAccMs = 0;
  var cooldownMs = 0;
  var longCloseSec = 0;

  // WebGL2 やわらか演出状態
  var modeMix = prefs.mode === 'daily' ? 1.0 : 0.0;
  var diveAnim = 0;
  var bloomPulse = 0;
  var lookX = 0, lookY = 0;
  var toastTimer = 0;

  function showToast(msg, sec) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    toastTimer = sec || 2.2;
  }

  function applyPrefsUI() {
    document.body.classList.remove('font-normal', 'font-large', 'font-xlarge');
    document.body.classList.add('font-' + (prefs.fontSize || 'normal'));
    document.body.classList.toggle('high-contrast', !!prefs.highContrast);
    audio.setChimeMuted(!prefs.chimeOn);
    document.getElementById('chkContrast').checked = !!prefs.highContrast;
    document.getElementById('chkChime').checked = !!prefs.chimeOn;

    Array.prototype.forEach.call(document.querySelectorAll('#segFont .seg-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-font') === prefs.fontSize);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segDwell .seg-btn'), function (b) {
      b.classList.toggle('active', Number(b.getAttribute('data-dwell')) === Number(prefs.dwellMs));
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segModality .seg-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-mod') === activeModality);
    });

    var labels = { touch: '👆 タッチ', face: '📷 顔カメラ', hand: '✋ 空中手' };
    btnInputToggle.textContent = labels[activeModality] || '👆 タッチ';
    coreHint.innerHTML = activeModality === 'touch'
      ? 'タップで<br>えらぶ'
      : (activeModality === 'face' ? '顔を向けて<br>そっと決定' : '手を向けて<br>パーで決定');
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
    tabPoetic.classList.toggle('active', st.mode === 'poetic');
    tabPoetic.setAttribute('aria-selected', st.mode === 'poetic' ? 'true' : 'false');
    tabDaily.classList.toggle('active', st.mode === 'daily');
    tabDaily.setAttribute('aria-selected', st.mode === 'daily' ? 'true' : 'false');

    breadcrumbEl.textContent = universe.getBreadcrumb();
    btnBack.classList.toggle('hidden', st.view === 'root');

    var text = universe.getDraftText();
    if (text) {
      draftTextEl.textContent = text;
      draftTextEl.classList.remove('placeholder');
      btnSaveMine.classList.remove('hidden');
    } else {
      draftTextEl.textContent = st.mode === 'poetic'
        ? 'ことばの星にふれて、そっと紡いでみましょう…'
        : '伝えたいことばを、6方向から選んでください…';
      draftTextEl.classList.add('placeholder');
      btnSaveMine.classList.add('hidden');
    }

    // 自由文字入力中の予測候補
    var preds = universe.getPredictions();
    predictBar.innerHTML = '';
    predictBar.classList.toggle('hidden', preds.length === 0);
    preds.forEach(function (w) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pred-chip';
      b.textContent = w;
      b.addEventListener('click', function () {
        var res = universe.applyPrediction(w);
        onSelectionEffect(res);
      });
      predictBar.appendChild(b);
    });

    // 6方向オーブ描画
    var orbs = universe.getOrbs();
    orbRing.innerHTML = '';
    orbs.forEach(function (orb, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'word-orb pos-' + idx;
      btn.setAttribute('data-idx', String(idx));
      btn.setAttribute('aria-label', (orb.icon ? orb.icon + ' ' : '') + orb.label);
      btn.style.borderColor = orb.color || 'rgba(210,225,255,0.3)';
      btn.innerHTML = (orb.icon ? '<span class="orb-icon">' + orb.icon + '</span>' : '')
        + '<span class="orb-label">' + orb.label + '</span>'
        + '<span class="orb-dwell-bar"></span>';
      btn.addEventListener('click', function () {
        var res = universe.selectOrb(orb);
        onSelectionEffect(res);
      });
      orbRing.appendChild(btn);
    });
  }

  function onSelectionEffect(res) {
    if (!res || res.action === 'none') return;
    hoverIdx = -1;
    dwellAccMs = 0;
    cooldownMs = 520;
    if (res.action === 'dive') {
      diveAnim = 1.0;
      audio.playDive(universe.state.historyStack.length);
    } else if (res.action === 'weave') {
      bloomPulse = 1.0;
      audio.playWeave(universe.state.tokens.length);
      spatial.haptic('prism');
    }
    // 重要：選択結果では絶対に自動読み上げを行わない（誤爆ゼロ構造）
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

    if (mod === 'face' || mod === 'hand') {
      if (!camActive) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          activeModality = 'touch';
          spatial.setModality('touch');
          applyPrefsUI();
          showToast('カメラ非対応のためタッチ操作を使用します', 2.4);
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
        showToast('顔カメラ起動：6方向へ顔を向けて選択（自動読み上げはOFF）', 2.8);
      } else {
        showToast('空中ハンド起動：手を向けて選択・左スワイプで戻る', 2.8);
      }
    } else {
      stopCamera();
      spatial.setModality('touch');
    }
    applyPrefsUI();
  }

  // イベント結線
  tabPoetic.addEventListener('click', function () {
    universe.setMode('poetic');
    prefs.mode = 'poetic';
    window.NeonWordUniverse.savePrefs(prefs);
    renderFieldUI();
  });

  tabDaily.addEventListener('click', function () {
    universe.setMode('daily');
    prefs.mode = 'daily';
    window.NeonWordUniverse.savePrefs(prefs);
    renderFieldUI();
  });

  btnInputToggle.addEventListener('click', function () {
    var next = activeModality === 'touch' ? 'face' : (activeModality === 'face' ? 'hand' : 'touch');
    setInputModality(next);
  });

  btnBack.addEventListener('click', function () {
    if (universe.goBack()) {
      audio.playUndo();
      renderFieldUI();
    }
  });

  document.getElementById('btnUndo').addEventListener('click', function () {
    if (universe.undoLast()) {
      audio.playUndo();
      renderFieldUI();
    } else if (universe.goBack()) {
      audio.playUndo();
      renderFieldUI();
    }
  });

  document.getElementById('btnClear').addEventListener('click', function () {
    universe.clearDraft();
    audio.playUndo();
    renderFieldUI();
    showToast('ことばをクリアしました', 1.6);
  });

  btnSaveMine.addEventListener('click', function () {
    if (universe.saveCurrentToMine()) {
      showToast('「⭐ わたしのことば」に保存しました', 2.0);
    } else {
      showToast('すでに登録済みか、30文字を超えています', 2.0);
    }
  });

  // 相手に見せる（特大表示＋180°反転＋1タップ即隠す）
  function openShowOverlay() {
    var text = universe.getDraftText().trim();
    if (!text) {
      showToast('まずことばを選んでください', 1.8);
      return;
    }
    showBigText.textContent = text;
    showCard.classList.remove('flipped');
    showOverlay.classList.remove('hidden');
    audio.playShow();
  }

  document.getElementById('btnShow').addEventListener('click', openShowOverlay);
  document.getElementById('btnFlip180').addEventListener('click', function () { showCard.classList.toggle('flipped'); });
  document.getElementById('btnCloseShow').addEventListener('click', function () { showOverlay.classList.add('hidden'); });
  showCard.addEventListener('click', function () { showOverlay.classList.add('hidden'); });

  // 明示操作時のみ発声する安全読み上げ
  function triggerExplicitSpeak() {
    var text = universe.getDraftText().trim();
    if (!text) { showToast('まずことばを選んでください', 1.8); return; }
    var ok = audio.speakExplicit(text, true);
    if (ok) showToast('🔊 読み上げました', 1.6);
    else showToast('このブラウザは音声読み上げに未対応です（「相手に見せる」をご活用ください）', 2.6);
  }
  document.getElementById('btnSpeak').addEventListener('click', triggerExplicitSpeak);
  document.getElementById('btnShowSpeak').addEventListener('click', triggerExplicitSpeak);

  // アクセシビリティ＆プライバシーモーダル
  document.getElementById('btnA11y').addEventListener('click', function () { applyPrefsUI(); a11yModal.classList.remove('hidden'); });
  document.getElementById('btnCloseA11y').addEventListener('click', function () { a11yModal.classList.add('hidden'); });
  document.getElementById('btnPrivacy').addEventListener('click', function () { privacyModal.classList.remove('hidden'); });
  document.getElementById('btnClosePrivacy').addEventListener('click', function () { privacyModal.classList.add('hidden'); });

  Array.prototype.forEach.call(document.querySelectorAll('#segModality .seg-btn'), function (b) {
    b.addEventListener('click', function () { setInputModality(b.getAttribute('data-mod')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#segFont .seg-btn'), function (b) {
    b.addEventListener('click', function () {
      prefs.fontSize = b.getAttribute('data-font');
      window.NeonWordUniverse.savePrefs(prefs);
      applyPrefsUI();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#segDwell .seg-btn'), function (b) {
    b.addEventListener('click', function () {
      prefs.dwellMs = Number(b.getAttribute('data-dwell'));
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
    showToast('現在の姿勢を正面基準に合わせました', 2.0);
  });
  document.getElementById('btnWipePrefs').addEventListener('click', function () {
    prefs = window.NeonWordUniverse.wipePrefs();
    universe = window.NeonWordUniverse.createUniverse();
    applyPrefsUI();
    renderFieldUI();
    showToast('設定とマイことばを初期化しました', 2.0);
  });

  // キーボード完全対応（1〜6キーで6方向オーブ選択、Backspace/Escで戻る、Enterで相手に見せる）
  window.addEventListener('keydown', function (e) {
    if (!a11yModal.classList.contains('hidden') || !privacyModal.classList.contains('hidden')) return;
    if (e.key >= '1' && e.key <= '6') {
      var orbs = universe.getOrbs();
      var idx = parseInt(e.key, 10) - 1;
      if (orbs[idx]) onSelectionEffect(universe.selectOrb(orbs[idx]));
    } else if (e.key === 'Escape') {
      if (!showOverlay.classList.contains('hidden')) showOverlay.classList.add('hidden');
      else if (universe.goBack()) { audio.playUndo(); renderFieldUI(); }
    } else if (e.key === 'Backspace') {
      if (universe.undoLast()) { audio.playUndo(); renderFieldUI(); }
    } else if (e.key === 'Enter' && showOverlay.classList.contains('hidden')) {
      openShowOverlay();
    }
  });

  // バックグラウンド移行・離脱で即座にカメラ・音声・表示を安全停止
  function emergencyStop() {
    stopCamera();
    audio.stopAll();
    showOverlay.classList.add('hidden');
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

    var modalsOpen = !showOverlay.classList.contains('hidden')
      || !a11yModal.classList.contains('hidden')
      || !privacyModal.classList.contains('hidden');

    if ((activeModality === 'face' || activeModality === 'hand') && camActive && !modalsOpen) {
      var frame = captureLuma();
      var inp = spatial.step(dt, { frame: frame, videoEl: camVideo, nowMs: now });
      lookX += (inp.steerX - lookX) * Math.min(1, dt * 8);
      lookY += (inp.steerY - lookY) * Math.min(1, dt * 8);

      // ガゼ（視線・手）のやわらかな光点表示
      gazeHalo.style.left = (50 + lookX * 38).toFixed(1) + '%';
      gazeHalo.style.top = (50 - lookY * 36).toFixed(1) + '%';

      // 左スワイプで「ひとつ戻る」
      if (inp.swipeX < 0 && cooldownMs <= 0) {
        if (universe.goBack()) {
          audio.playUndo();
          cooldownMs = 550;
          renderFieldUI();
        }
      }

      var orbs = universe.getOrbs();
      var hit = cooldownMs > 0 ? -1 : universe.hitRadialOrb(lookX, lookY, 0.25);
      if (hit >= orbs.length) hit = -1;

      if (hit !== hoverIdx) {
        hoverIdx = hit;
        dwellAccMs = 0;
      } else if (hit >= 0) {
        if (prefs.dwellMs > 0) dwellAccMs += dt * 1000;
        // 意図的な長め閉じ（0.6秒以上）のみ決定（普通の瞬き0.1〜0.25秒は100%無視！）
        if (activeModality === 'face' && inp.expression && inp.expression.eyesClosed) {
          longCloseSec += dt;
        } else {
          longCloseSec = 0;
        }
        var handConfirm = activeModality === 'hand' && (inp.burstPulse || inp.pushPulse);
        var dwellDone = prefs.dwellMs > 0 && dwellAccMs >= prefs.dwellMs;
        var longBlinkDone = longCloseSec >= 0.62;
        if (dwellDone || longBlinkDone || handConfirm) {
          longCloseSec = 0;
          onSelectionEffect(universe.selectOrb(orbs[hit]));
        }
      } else {
        longCloseSec = 0;
      }

      // 6オーブのハイライト＆充填バー更新
      var nodes = orbRing.querySelectorAll('.word-orb');
      var pct = (hoverIdx >= 0 && prefs.dwellMs > 0) ? Math.min(100, (dwellAccMs / prefs.dwellMs) * 100) : 0;
      for (var i = 0; i < nodes.length; i++) {
        var isHov = i === hoverIdx;
        nodes[i].classList.toggle('hovered', isHov);
        var bar = nodes[i].querySelector('.orb-dwell-bar');
        if (bar) bar.style.width = isHov ? pct.toFixed(1) + '%' : '0%';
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
