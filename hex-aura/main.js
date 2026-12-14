// HEX AURA v2 — Main Application Controller (UI, 8-Planet Progression, Combo/SuperPa, Lifecycle Stop)
(function () {
  'use strict';

  const I18N = {
    ja: {
      kicker: '360° SPHERICAL MERGE & CHAIN PUZZLE',
      subtitle: '球体を回して合体進化 → 遠近ダイブ＆HB融合操作で極軸共鳴！',
      questTitle: '惑星解放クエスト（全8惑星）',
      questDesc: '表・裏コア＆アビス核を撃破し ★★★ Sランク制覇！',
      arcadeTitle: 'スコアアタック（60秒）',
      arcadeDesc: '連続コンボ×8＆極軸共鳴でハイスコア勝負！',
      zenTitle: '禅モード（無限）',
      zenDesc: '時間無制限・HB／手／顔のカメラ練習にも',
      privacyBtn: 'プライバシー・安全性',
      privacyShort: 'プライバシー',
      viewOut: '外側',
      viewIn: '内側',
      immerse: '没入',
      inTouch: '触',
      inHb: 'HB',
      inHand: '手',
      inFace: '顔',
      inTilt: '傾き',
      gestureHint: '⇄ 回して合体 ／ ⤢ ピンチ・顔距離で内側ダイブ ／ ◎ 長押し磁力',
      selectStage: '解放する惑星を選択',
      settingsTitle: '設定',
      soundLabel: 'サウンド',
      sensLabel: '手・顔・傾き感度',
      recenterLabel: '手・顔の基準リセット',
      recenterBtn: '中央に戻す',
      colorAssistLabel: '色覚サポート（♦●▲）',
      langLabel: '言語 / Language',
      backTitle: 'タイトルへ',
      resume: '戻る',
      close: '閉じる',
      retry: 'もう1回',
      nextStage: '次の惑星へ',
      statCombo: '最大コンボ',
      statMerge: '合体進化',
      statAntipode: '極軸共鳴',
      hintSpin: '⇄ 球体を回して同じ色の宝石を合体進化させよう！',
      hintBlast: '◎ 光った塊をタップ・長押し磁力で爆破！',
      hintDive: '⤢ ピンチ／顔距離／「外側」ボタンで内側へダイブし裏コア破壊！',
      privacyTitle: 'プライバシー・安全設計',
      camConsentTitle: 'カメラ操作のご案内',
      camConsentBody: '「HB」「手」「顔」モードではフロントカメラ映像を端末内メモリ（96×72）で向き・距離の算出にのみ使用し、画像・動画・生体データは一切保存・外部送信しません。カメラなしでもタッチ＆ピンチで全モード遊べます。',
      camConsentCancel: 'タッチのまま',
      camConsentAllow: '許可して使う',
      privacyItems: [
        '完全オフライン動作：通信権限（INTERNET）を持たず、外部サーバーへ一切送信しません。',
        'カメラ映像の保存ゼロ：「HB」「手」「顔」モードを選択した時だけ映像を端末内メモリ（96×72）で即時解析し、画像や生体データは一切保存しません。',
        'マイク不使用：音声録音・マイク権限は一切要求しません。',
        '自動停止：アプリを閉じたり裏へ回すと、カメラと音声を即座に停止します。',
        'タッチ完全対応：カメラを使わなくてもピンチ操作とタッチだけで全モード遊べます。'
      ],
      status: {
        cam_unsupported: 'カメラ非対応（タッチ・ピンチで操作可）',
        cam_starting: 'カメラ起動中…',
        cam_denied: 'カメラ許可なし（タッチへ切替）',
        hb_ready: 'HB融合：顔で回転＆近づいて内側ダイブ ＋ タッチ同時操作！',
        hb_wait: 'HB融合：正面に顔を映してください（タッチ操作可）',
        hb_tracking: 'HB：外側（顔を近づけて内側ダイブ / タッチで磁力爆破）',
        hb_inside: 'HB：内側ダイブ中！（裏コア CRIT ×2 / 離れて浮上）',
        hand_ready: '手：回して合体 / 近づけてダイブ / パー爆破！',
        hand_wait: '手：カメラに手をかざしてください',
        hand_tracking: '手：追跡中（回して合体 / パー爆破）',
        hand_pa: '✋ パー検出！大爆破！',
        face_ready: '顔：傾けて合体 / 近づいてダイブ / 閉眼→開眼で解放',
        face_wait: '顔：正面に顔を映してください',
        face_tracking: '顔：追跡中（近づいてダイブ / 閉眼→開眼で解放）',
        face_charging: '😌 閉眼・磁力合体中…開いて解放！',
        face_unleash: '✨ 開眼・魔法解放！',
        tilt_ready: '傾き：傾けて転がし合体 / ピンチでダイブ / タップ爆破',
        touch_ready: ''
      }
    },
    en: {
      kicker: '360° SPHERICAL MERGE & CHAIN PUZZLE',
      subtitle: 'Spin to merge → Dive Outside ⇄ Inside & HB Hybrid Controls!',
      questTitle: 'Planet Liberation (8 Planets)',
      questDesc: 'Shatter Outer & Inner Cores for ★★★ S-Rank!',
      arcadeTitle: 'Arcade Score Attack (60s)',
      arcadeDesc: 'Chain ×8 Combo & Antipode Resonance!',
      zenTitle: 'Zen Endless',
      zenDesc: 'No timer — relax or calibrate HB / hand / face controls',
      privacyBtn: 'Privacy & Safety',
      privacyShort: 'Privacy',
      viewOut: 'Globe',
      viewIn: 'Inside',
      immerse: 'Zen',
      inTouch: 'Touch',
      inHb: 'HB',
      inHand: 'Hand',
      inFace: 'Face',
      inTilt: 'Tilt',
      gestureHint: '⇄ Spin to Merge / ⤢ Pinch or Lean to Dive / ◎ Hold Magnet',
      selectStage: 'Select Planet',
      settingsTitle: 'Settings',
      soundLabel: 'Sound',
      sensLabel: 'Sensor Sensitivity',
      recenterLabel: 'Recenter Hand / Face',
      recenterBtn: 'Recenter',
      colorAssistLabel: 'Color Symbols (♦●▲)',
      langLabel: 'Language',
      backTitle: 'Title',
      resume: 'Resume',
      close: 'Close',
      retry: 'Play Again',
      nextStage: 'Next Planet',
      statCombo: 'Max Combo',
      statMerge: 'Merges',
      statAntipode: 'Antipode',
      hintSpin: '⇄ Spin the sphere to slide & merge matching gems!',
      hintBlast: '◎ Tap glowing gems or hold for Fingertip Magnet!',
      hintDive: '⤢ Pinch, lean closer, or tap Globe to Dive Inside for Inner Cores!',
      privacyTitle: 'Privacy & Safety Guarantee',
      camConsentTitle: 'Optional Camera Control Notice',
      camConsentBody: 'HB, Hand, and Face modes analyze front-camera frames transiently in volatile memory (96×72) only for motion and distance. Zero images, videos, or biometric data are ever saved or transmitted. Every mode is 100% playable by touch & pinch without camera access.',
      camConsentCancel: 'Stay on Touch',
      camConsentAllow: 'Allow Camera',
      privacyItems: [
        '100% Offline: Zero INTERNET permission and zero external network requests.',
        'Zero Camera Storage: HB/Hand/Face modes analyze 96×72 frames strictly in volatile memory when opted in. Nothing is saved or uploaded.',
        'No Microphone: Audio recording is never requested.',
        'Instant Auto-Stop: Leaving or pausing the app immediately stops camera tracks and sound.',
        'Full Touch Support: Every mode (including Inside Dive via pinch) is 100% playable by touch without camera permission.'
      ],
      status: {
        cam_unsupported: 'Camera unavailable (Touch & Pinch active)',
        cam_starting: 'Starting camera…',
        cam_denied: 'Camera denied (Switched to Touch)',
        hb_ready: 'HB Hybrid: Face orbit & lean-in Dive + simultaneous Touch!',
        hb_wait: 'HB Hybrid: Center face in camera (Touch active)',
        hb_tracking: 'HB: Outside (Lean closer to Dive / Touch to Blast)',
        hb_inside: 'HB: Dived Inside! (Inner Core CRIT ×2 / Lean back to surface)',
        hand_ready: 'Hand: Spin to merge / Move closer to Dive / Open palm blast',
        hand_wait: 'Hand: Show hand to camera',
        hand_tracking: 'Hand active (Spin / Lean Dive / Open palm)',
        hand_pa: 'Open Palm! Magic Blast!',
        face_ready: 'Face: Tilt to merge / Lean to Dive / Close→Open eyes',
        face_wait: 'Face: Center face in camera',
        face_tracking: 'Face active (Lean to Dive / Close→Open eyes)',
        face_charging: 'Magnetic Charge… Open eyes!',
        face_unleash: 'Open-Eye Magic Unleashed!',
        tilt_ready: 'Tilt to roll & merge / Pinch to Dive / Tap to blast',
        touch_ready: ''
      }
    }
  };

  let lang = (navigator.language || 'ja').toLowerCase().startsWith('ja') ? 'ja' : 'en';
  const game = window.HexGame.createGame();
  const renderer = window.HexRenderer.createRenderer(
    document.getElementById('glBg'),
    document.getElementById('stage'),
    game
  );
  renderer.setLang(lang);

  const $ = function (id) { return document.getElementById(id); };
  const stageCanvas = $('stage');

  function vibrate(ms) {
    if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (_) {} }
  }

  function starsStr(n) {
    return '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
  }

  function syncViewButton() {
    const btn = $('btnView');
    const dict = I18N[lang];
    btn.textContent = game.state.inside ? dict.viewIn : dict.viewOut;
    btn.classList.toggle('dive-inside', game.state.inside);
  }

  function applyI18n() {
    const dict = I18N[lang];
    document.documentElement.lang = lang;
    renderer.setLang(lang);
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });
    syncViewButton();
    $('privacyList').innerHTML = dict.privacyItems.map(function (s) { return '<li>' + s + '</li>'; }).join('');
    buildStageGrid();
    updateQuestBanner();
  }

  function buildStageGrid() {
    const grid = $('stageGrid');
    grid.innerHTML = '';
    game.QUEST_STAGES.forEach(function (st, idx) {
      const earned = game.state.planetBestStars[idx] || 0;
      const btn = document.createElement('button');
      btn.className = 'stage-item glass';
      btn.innerHTML =
        '<div class="s-head"><span>PLANET ' + st.id + '</span><span class="s-stars">' + starsStr(earned) + '</span></div>' +
        '<div class="s-name">' + (lang === 'ja' ? st.jaTitle : st.enTitle) + '</div>' +
        '<div class="s-goal">' + (lang === 'ja' ? st.jaGoal : st.enGoal) + '</div>';
      btn.addEventListener('click', function () {
        $('questModal').classList.add('hidden');
        enterGame('quest', idx);
      });
      grid.appendChild(btn);
    });
  }

  function updateQuestBanner() {
    const banner = $('questBanner');
    if (game.state.screen !== 'playing' || game.state.mode !== 'quest') {
      banner.classList.add('hidden');
      return;
    }
    const st = game.QUEST_STAGES[game.state.questIndex];
    const title = lang === 'ja' ? st.jaTitle : st.enTitle;
    const rem = game.state.coresRemaining;
    const tot = game.state.coresTotal;
    const inRem = game.state.innerCoresRemaining;
    const inTag = inRem > 0 ? (lang === 'ja' ? ` (裏${inRem})` : ` (${inRem} IN)`) : '';
    banner.innerHTML = lang === 'ja'
      ? `P${st.id} ${title} <span>コア ${rem}/${tot}${inTag}</span>`
      : `P${st.id} ${title} <span>CORES ${rem}/${tot}${inTag}</span>`;
    banner.classList.remove('hidden');
  }

  function setStatus(show, key, confidence) {
    const box = $('camStatus');
    const txt = I18N[lang].status[key] || '';
    if (show && txt) {
      $('camStatusText').textContent = txt;
      const dot = box.querySelector('.cam-dot');
      if (dot && Number.isFinite(confidence)) {
        dot.style.background = confidence >= 0.65 ? '#34d399' : (confidence >= 0.30 ? '#fbbf24' : '#fb7185');
      }
      box.classList.remove('hidden');
    } else {
      box.classList.add('hidden');
    }
  }

  const sensors = window.HexSensors.createSensors($('camVideo'), $('camCanvas'), {
    onSteer: function (dx, dy) {
      game.state.velX += dx;
      game.state.velY += dy;
    },
    onDive: function (depth01) {
      if (game.state.screen !== 'playing') return;
      game.setDiveTarget(depth01);
    },
    onChargeStart: function () {
      if (game.state.screen !== 'playing') return;
      game.state.charging = true;
      game.state.chargeTime = 0;
      game.state.chargeReady = false;
      game.state.magnetPulled = false;
      game.state.chargeTargetId = game.state.aimCellId;
    },
    onChargeRelease: function (valid, charged) {
      game.state.charging = false;
      game.state.chargeTime = 0;
      const tid = game.state.chargeTargetId >= 0 ? game.state.chargeTargetId : game.state.aimCellId;
      game.state.chargeTargetId = -1;
      if (valid && tid >= 0) {
        game.triggerBlast(tid, charged, performance.now());
      }
    },
    onMagicBlast: function (charged) {
      if (game.state.screen !== 'playing') return;
      if (game.state.superPaCharge >= 100) {
        game.triggerSuperPa(performance.now());
      } else if (game.state.aimCellId >= 0) {
        game.performMagnetPull(game.state.aimCellId);
        game.triggerBlast(game.state.aimCellId, charged, performance.now());
      }
    },
    onStatus: function (show, key, confidence) {
      if (key === 'cam_denied' || key === 'cam_unsupported') selectInputButton('touch');
      setStatus(show, key, confidence);
    }
  });
  // Extension point: future offline local Face/Hand WASM providers can call HexInput.registerProvider(...)
  window.HexInput = sensors;

  function selectInputButton(mode) {
    document.querySelectorAll('.input-btn').forEach(function (b) {
      b.classList.toggle('pill-active', b.getAttribute('data-input') === mode);
    });
  }

  function enterGame(mode, questIdx) {
    clearPointerState();
    $('titleOverlay').classList.add('hidden');
    $('resultModal').classList.add('hidden');
    $('hudTop').classList.remove('hidden');
    $('hudBottom').classList.remove('hidden');
    $('gestureHint').classList.remove('hidden');
    $('uiTimerWrap').classList.toggle('hidden', mode === 'zen');
    setZenUI(false);
    game.startSession(mode, questIdx);
    syncViewButton();
    updateQuestBanner();
  }

  function returnToTitle() {
    clearPointerState();
    sensors.setMode('touch');
    selectInputButton('touch');
    $('settingsModal').classList.add('hidden');
    $('resultModal').classList.add('hidden');
    $('camConsentModal').classList.add('hidden');
    $('hudTop').classList.add('hidden');
    $('hudBottom').classList.add('hidden');
    $('questBanner').classList.add('hidden');
    $('comboPill').classList.add('hidden');
    $('btnZenRestore').classList.add('hidden');
    $('titleOverlay').classList.remove('hidden');
    buildStageGrid();
    game.state.screen = 'title';
  }

  function toggleView() {
    game.toggleDive();
    syncViewButton();
  }

  function setZenUI(on) {
    $('hudTop').classList.toggle('zen-hidden', on);
    $('hudBottom').classList.toggle('zen-hidden', on);
    $('btnZenRestore').classList.toggle('hidden', !on);
  }

  function showResult(reason) {
    clearPointerState();
    const st = game.state;
    const dict = I18N[lang];
    let heading = 'FINISH';
    if (st.mode === 'quest') {
      if (st.questWon) {
        heading = lang === 'ja' ? `PLANET ${st.questIndex + 1} 解放完了!` : `PLANET ${st.questIndex + 1} LIBERATED!`;
      } else {
        heading = reason === 'full'
          ? (lang === 'ja' ? '球面満杯 — GAME OVER' : 'SPHERE FULL')
          : (lang === 'ja' ? 'タイムアップ' : 'TIME UP');
      }
    }
    $('resHeading').textContent = heading;
    $('resStars').textContent = starsStr(st.resultStars);
    $('resRank').textContent = `RANK ${st.resultRank}`;
    $('resScore').textContent = st.score.toLocaleString();
    const nsEl = $('resNextStar');
    if (st.nextStarGap > 0 && st.resultStars > 0 && st.resultStars < 3) {
      const nextStars = '★'.repeat(st.resultStars + 1);
      nsEl.textContent = lang === 'ja'
        ? `あと ${st.nextStarGap.toLocaleString()} pt で ${nextStars}！`
        : `${st.nextStarGap.toLocaleString()} pts to ${nextStars}!`;
      nsEl.classList.remove('hidden');
    } else {
      nsEl.classList.add('hidden');
    }
    $('resCombo').textContent = String(st.maxCombo);
    $('resMerge').textContent = String(st.totalMerges);
    $('resAntipode').textContent = String(st.antipodeHits);
    const hasNext = st.mode === 'quest' && st.questWon && st.questIndex < game.QUEST_STAGES.length - 1;
    $('btnResRetry').textContent = hasNext ? dict.nextStage : dict.retry;
    $('resultModal').classList.remove('hidden');
    buildStageGrid();
  }

  // Smart-assist tap resolver: if tapped hex isn't blastable yet, snap to a blastable neighbor or center aim
  function resolveTapTarget(pickedId) {
    if (pickedId >= 0 && game.getBlastPreview(pickedId).canBlast) return pickedId;
    if (pickedId >= 0 && game.cells[pickedId]) {
      const adj = game.cells[pickedId].adj;
      for (let i = 0; i < adj.length; i++) {
        if (game.getBlastPreview(adj[i]).canBlast) return adj[i];
      }
    }
    if (game.state.aimCellId >= 0 && game.getBlastPreview(game.state.aimCellId).canBlast) {
      return game.state.aimCellId;
    }
    return pickedId >= 0 ? pickedId : game.state.aimCellId;
  }

  // Pointer, Touch & Pinch-to-Dive controls (M1: 1:1 Direct Analog Drag + Crisp Flick Release!)
  const activePointers = new Map();
  let dragging = false, pointerMoved = 0, lastPX = 0, lastPY = 0, downTime = 0;
  let flickVX = 0, flickVY = 0, lastMoveAt = 0;
  let pinchStartDist = 0, pinchStartDive = 0, isPinching = false;

  function clearPointerState() {
    activePointers.clear();
    dragging = false;
    isPinching = false;
    flickVX = 0;
    flickVY = 0;
    game.state.charging = false;
    game.state.chargeTime = 0;
    game.state.chargeTargetId = -1;
  }

  // Unlock Web Audio synchronously on first user gesture (required by Android WebView)
  window.addEventListener('pointerdown', function () { window.HexAudio.unlock(); }, { capture: true, passive: true });
  window.addEventListener('keydown', function () { window.HexAudio.unlock(); }, { capture: true, passive: true });

  stageCanvas.addEventListener('pointerdown', function (e) {
    if (game.state.screen !== 'playing') return;
    if (e.button === 2) { toggleView(); return; }
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { stageCanvas.setPointerCapture(e.pointerId); } catch (_) {}

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      pinchStartDive = game.state.diveTarget;
      isPinching = true;
      dragging = false;
      flickVX = 0; flickVY = 0;
      game.state.charging = false;
      game.state.chargeTime = 0;
      game.state.chargeTargetId = -1;
      return;
    }

    dragging = true; pointerMoved = 0; lastPX = e.clientX; lastPY = e.clientY;
    downTime = performance.now(); lastMoveAt = downTime;
    flickVX = 0; flickVY = 0;
    game.state.velX *= 0.2; game.state.velY *= 0.2;
    const picked = renderer.pickCellAtScreen(e.clientX, e.clientY);
    game.state.charging = true; game.state.chargeTime = 0; game.state.chargeReady = false; game.state.magnetPulled = false;
    game.state.chargeTargetId = picked >= 0 ? picked : game.state.aimCellId;
  });

  stageCanvas.addEventListener('pointermove', function (e) {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (isPinching && activePointers.size >= 2) {
      const pts = Array.from(activePointers.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const delta = (curDist - pinchStartDist) / 140;
      game.setDiveTarget(pinchStartDive + delta);
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastPX, dy = e.clientY - lastPY;
    lastPX = e.clientX; lastPY = e.clientY;
    pointerMoved += Math.hypot(dx, dy);
    if (pointerMoved > 14) {
      game.state.charging = false; game.state.chargeTime = 0; game.state.chargeTargetId = -1;
    }
    // 1:1 Direct Analog Drag follows finger precisely with zero lag!
    game.applyDirectDrag(dx * 0.0062, dy * 0.0062);
    flickVX = flickVX * 0.4 + dx * 0.0046;
    flickVY = flickVY * 0.4 + dy * 0.0046;
    lastMoveAt = performance.now();
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    if (isPinching) {
      if (activePointers.size < 2) {
        isPinching = false;
        game.setDiveTarget(game.state.diveTarget >= 0.5 ? 1 : 0);
      }
      return;
    }
    if (!dragging) return;
    dragging = false;
    const now = performance.now();
    const heldMs = now - downTime;
    const wasCharged = game.state.charging && game.state.chargeTime >= 0.25;
    const lockedTarget = game.state.chargeTargetId;
    game.state.charging = false; game.state.chargeTime = 0; game.state.chargeTargetId = -1;
    if (pointerMoved <= 16 && game.state.screen === 'playing') {
      const picked = lockedTarget >= 0 ? lockedTarget : renderer.pickCellAtScreen(e.clientX, e.clientY);
      const target = resolveTapTarget(picked);
      if (target >= 0) game.triggerBlast(target, wasCharged || heldMs >= 250, now);
    } else if (now - lastMoveAt < 85 && Math.hypot(flickVX, flickVY) > 0.004) {
      // Crisp flick inertia only when finger was actively moving at release!
      game.state.velX = flickVX;
      game.state.velY = flickVY;
    }
    flickVX = 0; flickVY = 0;
  }
  stageCanvas.addEventListener('pointerup', endPointer);
  stageCanvas.addEventListener('pointercancel', endPointer);
  stageCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // Mouse wheel Dive (scroll down/up smoothly dives Inside <-> Outside on desktop!)
  stageCanvas.addEventListener('wheel', function (e) {
    if (game.state.screen !== 'playing') return;
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.35 : -0.35;
    const next = Math.max(0, Math.min(1, game.state.diveTarget + step));
    game.setDiveTarget(next >= 0.56 ? 1 : (next <= 0.44 ? 0 : next));
  }, { passive: false });

  $('btnSuperPa').addEventListener('click', function () {
    if (game.state.superPaCharge >= 100) game.triggerSuperPa(performance.now());
  });

  window.addEventListener('keydown', function (e) {
    if (game.state.screen !== 'playing') return;
    if (e.code === 'ArrowLeft') game.state.velX -= 0.028;
    if (e.code === 'ArrowRight') game.state.velX += 0.028;
    if (e.code === 'ArrowUp') game.state.velY -= 0.028;
    if (e.code === 'ArrowDown') game.state.velY += 0.028;
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); toggleView(); }
    if (e.code === 'Enter' && !e.repeat) {
      game.state.charging = true; game.state.chargeTime = 0; game.state.chargeReady = false; game.state.magnetPulled = false;
      game.state.chargeTargetId = game.state.aimCellId;
    }
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'Enter' && game.state.charging) {
      const charged = game.state.chargeTime >= 0.24;
      const tid = game.state.chargeTargetId >= 0 ? game.state.chargeTargetId : game.state.aimCellId;
      game.state.charging = false; game.state.chargeTime = 0; game.state.chargeTargetId = -1;
      if (tid >= 0) game.triggerBlast(tid, charged, performance.now());
    }
  });

  // UI Wiring
  $('btnStartArcade').addEventListener('click', function () { enterGame('arcade'); });
  $('btnStartZen').addEventListener('click', function () { enterGame('zen'); });
  $('btnOpenQuest').addEventListener('click', function () { buildStageGrid(); $('questModal').classList.remove('hidden'); });
  $('btnCloseQuest').addEventListener('click', function () { $('questModal').classList.add('hidden'); });
  $('btnView').addEventListener('click', toggleView);
  $('btnZenUI').addEventListener('click', function () { setZenUI(true); });
  $('btnZenRestore').addEventListener('click', function () { setZenUI(false); });
  $('btnSettings').addEventListener('click', function () { clearPointerState(); $('settingsModal').classList.remove('hidden'); });
  $('btnCloseSettings').addEventListener('click', function () { $('settingsModal').classList.add('hidden'); });
  $('btnBackTitle').addEventListener('click', returnToTitle);
  $('btnResTitle').addEventListener('click', returnToTitle);
  $('btnResRetry').addEventListener('click', function () {
    const st = game.state;
    const nextIdx = (st.mode === 'quest' && st.questWon && st.questIndex < game.QUEST_STAGES.length - 1) ? st.questIndex + 1 : st.questIndex;
    enterGame(st.mode, nextIdx);
  });
  $('btnToggleSound').addEventListener('click', function (e) {
    e.currentTarget.textContent = window.HexAudio.toggle() ? 'ON' : 'OFF';
  });
  $('rngSens').addEventListener('input', function (e) { sensors.setSensitivity(parseFloat(e.target.value)); });
  $('btnRecenter').addEventListener('click', function () { sensors.recenter(); });
  $('btnColorAssist').addEventListener('click', function (e) {
    game.state.colorAssist = !game.state.colorAssist;
    e.currentTarget.textContent = game.state.colorAssist ? 'ON' : 'OFF';
    e.currentTarget.classList.toggle('pill-active', game.state.colorAssist);
  });

  let hasDivedOnce = false;
  let hasBlastedOnce = false;

  function updateOnboardingHint() {
    const el = $('gestureHint');
    const st = game.state;
    const dict = I18N[lang];
    if (st.screen !== 'playing') return;
    if (st.mode === 'quest' && st.guideNeedDive && !st.inside && !hasDivedOnce) {
      el.textContent = dict.hintDive;
      el.classList.remove('hidden');
    } else if (!hasBlastedOnce && st.totalMerges === 0) {
      el.textContent = dict.hintSpin;
      el.classList.remove('hidden');
    } else if (!hasBlastedOnce && st.totalMerges > 0) {
      el.textContent = dict.hintBlast;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  function toggleLang() { lang = lang === 'ja' ? 'en' : 'ja'; applyI18n(); }
  $('btnTitleLang').addEventListener('click', toggleLang);
  $('btnSettingsLang').addEventListener('click', toggleLang);

  function openPrivacy() { clearPointerState(); $('privacyModal').classList.remove('hidden'); }
  $('btnTitlePrivacy').addEventListener('click', openPrivacy);
  $('btnSettingsPrivacy').addEventListener('click', openPrivacy);
  $('btnClosePrivacy').addEventListener('click', function () { $('privacyModal').classList.add('hidden'); });

  // Prominent Camera Disclosure before first camera activation in this session (zero storage!)
  let camConsentAccepted = false;
  let pendingCamMode = null;

  function activateInputMode(m) {
    selectInputButton(m);
    sensors.setMode(m);
  }

  $('btnCamConsentAllow').addEventListener('click', function () {
    camConsentAccepted = true;
    $('camConsentModal').classList.add('hidden');
    if (pendingCamMode) {
      const modeToStart = pendingCamMode;
      pendingCamMode = null;
      activateInputMode(modeToStart);
    }
  });
  $('btnCamConsentCancel').addEventListener('click', function () {
    pendingCamMode = null;
    $('camConsentModal').classList.add('hidden');
    selectInputButton(sensors.mode || 'touch');
  });

  document.querySelectorAll('.input-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const m = btn.getAttribute('data-input');
      if ((m === 'hb' || m === 'hand' || m === 'face') && !camConsentAccepted) {
        clearPointerState();
        pendingCamMode = m;
        $('camConsentModal').classList.remove('hidden');
        return;
      }
      activateInputMode(m);
    });
  });

  function stopOnBackground() {
    clearPointerState();
    pendingCamMode = null;
    $('camConsentModal').classList.add('hidden');
    sensors.stopCamera();
    selectInputButton('touch');
    setStatus(false, 'touch_ready');
    window.HexAudio.suspend();
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopOnBackground(); });
  window.addEventListener('pagehide', stopOnBackground);

  // Main Loop
  let lastFrame = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;

    sensors.tick(now);
    if (game.state.screen === 'playing') {
      game.state.aimCellId = renderer.pickCellAtScreen(window.innerWidth * 0.5, window.innerHeight * 0.5);
    }
    game.step(dt, now);

    const evs = game.drainEvents();
    renderer.ingestEvents(evs);
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      if (ev.type === 'reset') {
        hasBlastedOnce = false;
        if (typeof ev.scaleIdx === 'number') window.HexAudio.setPlanetScale(ev.scaleIdx);
      } else if (ev.type === 'diveSwitch') {
        if (ev.inside) hasDivedOnce = true;
        syncViewButton();
        window.HexAudio.playDive(ev.inside);
        vibrate(14);
      } else if (ev.type === 'coreShielded') {
        window.HexAudio.playShieldDeflect();
        vibrate(10);
      } else if (ev.type === 'rollSummary') {
        if (ev.merges > 0) { window.HexAudio.playMerge(ev.bestLv); vibrate(ev.bestLv >= 3 ? 22 : 10); }
        else if (ev.moved > 0) window.HexAudio.playRoll();
      } else if (ev.type === 'chargeTick') window.HexAudio.playChargeTick(ev.p);
      else if (ev.type === 'chargeReady') { window.HexAudio.playChargeReady(); vibrate(16); }
      else if (ev.type === 'magnet') { window.HexAudio.playMagnetPull(); vibrate(12); }
      else if (ev.type === 'fever') { window.HexAudio.playFever(); vibrate([25, 35, 45]); }
      else if (ev.type === 'wave') {
        hasBlastedOnce = true;
        window.HexAudio.playBlast(ev.combo, ev.waveIndex - 1, ev.powerLv, ev.brokenCores.length > 0, ev.isSupernova);
        if (ev.antipodePair) window.HexAudio.playAntipode();
        vibrate(ev.isSupernova ? [40, 30, 55] : (ev.powerLv >= 3 || ev.brokenCores.length ? 26 : 14));
      } else if (ev.type === 'result') {
        if (ev.won) window.HexAudio.playVictory(game.state.resultStars);
        showResult(ev.reason);
      }
    }

    renderer.render(dt, now);

    if (game.state.screen === 'playing') {
      const st = game.state;
      $('uiScore').textContent = Math.round(st.displayScore).toLocaleString();
      $('btnView').style.setProperty('--dive-pct', Math.round(st.insideBlend * 100) + '%');
      updateOnboardingHint();
      if (st.mode !== 'zen') {
        const tEl = $('uiTimer');
        tEl.textContent = st.timeLeft.toFixed(1);
        tEl.className = 'stat-val ' + (st.timeLeft < 12 ? 'danger' : 'gold');
      }
      const sc = $('scoreCard');
      sc.classList.toggle('fever-glow', st.feverTimer > 0);
      sc.classList.toggle('danger-glow', st.occupancy >= 0.80 && st.feverTimer <= 0);

      const cp = $('comboPill');
      if (st.combo >= 2 && st.comboTimer > 0) {
        const mult = Math.min(8.0, 1 + (st.combo - 1) * 0.45).toFixed(1);
        cp.textContent = `${st.combo} COMBO ×${mult}`;
        cp.classList.remove('hidden');
      } else {
        cp.classList.add('hidden');
      }

      const spBtn = $('btnSuperPa');
      const spPct = Math.round(st.superPaCharge);
      const spReady = spPct >= 100;
      spBtn.classList.toggle('ready', spReady);
      spBtn.textContent = spReady ? (lang === 'ja' ? '✦ SUPER パー!!' : '✦ SUPER BLAST!!') : `SUPER ${spPct}%`;

      if (st.mode === 'quest') updateQuestBanner();
    }

    requestAnimationFrame(loop);
  }

  applyI18n();
  requestAnimationFrame(loop);
}());
