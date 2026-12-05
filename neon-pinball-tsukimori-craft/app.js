(function () {
  'use strict';

  var glCanvas = document.getElementById('glCanvas');
  var fxCanvas = document.getElementById('fxCanvas');
  var camVideo = document.getElementById('camVideo');
  var scoreVal = document.getElementById('scoreVal');
  var bestVal = document.getElementById('bestVal');
  var ballDots = document.getElementById('ballDots');
  var themeTag = document.getElementById('themeTag');
  var titleMeta = document.getElementById('titleMeta');
  var banner = document.getElementById('banner');
  var bannerTitle = document.getElementById('bannerTitle');
  var bannerSub = document.getElementById('bannerSub');

  var btnPlay = document.getElementById('btnPlay');
  var btnShelf = document.getElementById('btnShelf');
  var btnSettings = document.getElementById('btnSettings');
  var btnMenu = document.getElementById('btnMenu');
  var btnFace = document.getElementById('btnFace');
  var btnAudio = document.getElementById('btnAudio');
  var btnShelfPrev = document.getElementById('btnShelfPrev');
  var btnShelfBack = document.getElementById('btnShelfBack');
  var btnShelfNext = document.getElementById('btnShelfNext');

  var settingsModal = document.getElementById('settingsModal');
  var setSound = document.getElementById('setSound');
  var setNod = document.getElementById('setNod');
  var setHaptics = document.getElementById('setHaptics');
  var setSens = document.getElementById('setSens');
  var setClear = document.getElementById('setClear');
  var setClose = document.getElementById('setClose');

  var saveMod = window.TsukimoriCraftSave;
  var saveStore = saveMod ? saveMod.createSaveStore() : null;
  var saveData = saveStore ? saveStore.load() : { highScore: 0, bestShards: 0, totalShards: 0, altarHits: 0, cabinetTheme: 0, items: {}, settings: { sound: true, nodFlip: true, haptics: true, sensitivity: 1.0 } };

  var pinball = window.TsukimoriCraftCore.createPinball(window.TsukimoriTableClockwork);
  var renderer = window.NeonPinballRenderer ? window.NeonPinballRenderer.createRenderer(glCanvas, window.NeonPinballShaders) : null;
  var fx = window.TsukimoriCraftFX ? window.TsukimoriCraftFX.createFX(fxCanvas) : null;
  var audio = window.TsukimoriCraftAudio.createAudio();
  var faceEngine = window.NeonFacePinball ? window.NeonFacePinball.createFaceEngine() : null;

  if (pinball.tableApi && typeof saveData.cabinetTheme === 'number') {
    pinball.tableApi.setCabinetTheme(saveData.cabinetTheme);
  }
  if (saveData.highScore > pinball.state.highScore) pinball.state.highScore = saveData.highScore;

  var screenMode = 'title'; // 'title' | 'play' | 'shelf'
  var shelfState = { open: false, idx: 0 };
  var bannerTimer = 0;

  var keys = { left: false, right: false, plunge: false };
  var activePointers = new Map();
  var pendingLaunch = false;
  var pendingNudgeX = 0;

  // カメラ顔操作（任意ON/OFF・端末内処理のみ・visibilitychange/pagehide即時停止）
  var faceCamActive = false;
  var camStream = null;
  var camSessionId = 0;
  var lumaCanvas = document.createElement('canvas');
  lumaCanvas.width = 48; lumaCanvas.height = 36;
  var lumaCtx = lumaCanvas.getContext('2d', { willReadFrequently: true });

  function persistSave() {
    if (pinball.state.highScore > saveData.highScore) saveData.highScore = pinball.state.highScore;
    if (pinball.state.table && pinball.state.table.shards > (saveData.bestShards || 0)) {
      saveData.bestShards = pinball.state.table.shards;
    }
    if (saveStore) saveData = saveStore.save(saveData);
  }

  function haptic(kind) {
    if (!navigator.vibrate || (saveData.settings && saveData.settings.haptics === false)) return;
    try { navigator.vibrate(kind === 'jackpot' ? [25, 25, 45] : 14); } catch (_) {}
  }

  function ensureAudio() {
    if (saveData.settings && saveData.settings.sound !== false && !audio.isEnabled()) {
      audio.enable();
      if (btnAudio) btnAudio.classList.add('on');
    }
  }

  function getThemeLabel() {
    var idx = pinball.state.table ? (pinball.state.table.cabinetTheme || 0) : 0;
    return window.TsukimoriCraftTableArt ? window.TsukimoriCraftTableArt.getTheme(idx).label : '月時計・真鍮';
  }

  function showBanner(title, sub, dur, clickable) {
    bannerTitle.textContent = title || '';
    bannerSub.textContent = sub || '';
    banner.classList.toggle('clickable', !!clickable);
    banner.classList.add('show');
    bannerTimer = dur > 0 ? dur : 0;
  }
  function hideBanner() { banner.classList.remove('show', 'clickable'); bannerTimer = 0; }

  function syncTitleMeta() {
    var col = saveMod ? saveMod.getCollectionStats(saveData) : { owned: 0, total: 12, rate: 0 };
    var parts = ['お宝 ' + col.owned + '/' + col.total + ' (' + col.rate + '%)'];
    if (saveData.bestShards > 0) parts.push('最高 ✦' + saveData.bestShards.toLocaleString());
    if (saveData.altarHits > 0) parts.push('祭壇 ' + saveData.altarHits + '回');
    titleMeta.textContent = parts.join('  ·  ');
  }

  function syncSettingsUI() {
    var s = saveData.settings || {};
    setSound.textContent = 'サウンド：' + (s.sound === false ? 'OFF' : 'ON');
    setNod.textContent = '顔うなずきフリップ：' + (s.nodFlip === false ? 'OFF' : 'ON');
    setHaptics.textContent = 'バイブ振動：' + (s.haptics === false ? 'OFF' : 'ON');
    var sens = s.sensitivity || 1.0;
    setSens.textContent = '顔感度：' + (sens < 0.9 ? '控えめ (0.75)' : (sens > 1.15 ? '高め (1.35)' : '標準 (1.0)'));
  }

  function syncHUD() {
    var tb = pinball.state.table;
    var shards = tb ? (tb.shards || 0) : 0;
    var altars = tb ? (tb.altarHits || 0) : 0;
    var col = saveMod ? saveMod.getCollectionStats(saveData) : { owned: 0, total: 12 };
    scoreVal.textContent = '✦ ' + shards.toLocaleString();
    bestVal.textContent = 'お宝 ' + col.owned + '/' + col.total + '  ·  祭壇 ' + altars + '回';
    var html = '';
    for (var i = 0; i < 3; i++) html += '<span class="dot' + (i < pinball.state.ballsLeft ? '' : ' off') + '"></span>';
    ballDots.innerHTML = html;
    themeTag.textContent = '筐体：' + getThemeLabel() + ' ▸';
  }

  function setScreenMode(mode) {
    screenMode = mode;
    shelfState.open = mode === 'shelf';
    document.body.classList.toggle('in-title', mode === 'title');
    document.body.classList.toggle('in-play', mode === 'play');
    document.body.classList.toggle('in-shelf', mode === 'shelf');
    if (mode !== 'play') hideBanner();
    syncTitleMeta();
  }

  function startPlay() {
    ensureAudio();
    pinball.resetGame();
    setScreenMode('play');
    syncHUD();
    hideBanner();
    // 1球目を即座に気持ちよく自動発射して「すぐ始まる！」体験にする
    pendingLaunch = true;
  }

  function stopFaceCam() {
    camSessionId++;
    faceCamActive = false;
    document.body.classList.remove('face-on');
    if (btnFace) btnFace.classList.remove('on');
    if (camStream) {
      camStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      camStream = null;
    }
    if (camVideo) camVideo.srcObject = null;
  }

  function startFaceCam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    var sid = ++camSessionId;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 160, height: 120 }, audio: false })
      .then(function (stream) {
        if (sid !== camSessionId) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        camStream = stream;
        camVideo.srcObject = stream;
        camVideo.play().catch(function () {});
        faceCamActive = true;
        document.body.classList.add('face-on');
        if (btnFace) btnFace.classList.add('on');
      }).catch(function () { stopFaceCam(); });
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden) stopFaceCam(); });
  window.addEventListener('pagehide', stopFaceCam);

  function captureLuma() {
    if (!camVideo || camVideo.readyState < 2 || !lumaCtx) return null;
    lumaCtx.drawImage(camVideo, 0, 0, 48, 36);
    var d = lumaCtx.getImageData(0, 0, 48, 36).data;
    var out = new Uint8Array(48 * 36);
    for (var i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return out;
  }

  // UIイベント
  btnPlay.addEventListener('click', startPlay);
  btnShelf.addEventListener('click', function () { ensureAudio(); setScreenMode('shelf'); });
  btnShelfPrev.addEventListener('click', function () { shelfState.idx = (shelfState.idx - 1 + 12) % 12; });
  btnShelfNext.addEventListener('click', function () { shelfState.idx = (shelfState.idx + 1) % 12; });
  btnShelfBack.addEventListener('click', function () { setScreenMode('title'); });
  btnSettings.addEventListener('click', function () { syncSettingsUI(); settingsModal.classList.add('open'); });
  setClose.addEventListener('click', function () { settingsModal.classList.remove('open'); });
  setSound.addEventListener('click', function () {
    saveData.settings.sound = saveData.settings.sound === false;
    if (saveData.settings.sound) { audio.enable(); btnAudio.classList.add('on'); }
    else { audio.disable(); btnAudio.classList.remove('on'); }
    persistSave(); syncSettingsUI();
  });
  setNod.addEventListener('click', function () { saveData.settings.nodFlip = saveData.settings.nodFlip === false; persistSave(); syncSettingsUI(); });
  setHaptics.addEventListener('click', function () { saveData.settings.haptics = saveData.settings.haptics === false; persistSave(); syncSettingsUI(); });
  setSens.addEventListener('click', function () {
    var c = saveData.settings.sensitivity || 1.0;
    saveData.settings.sensitivity = c < 0.9 ? 1.0 : (c > 1.15 ? 0.75 : 1.35);
    persistSave(); syncSettingsUI();
  });
  setClear.addEventListener('click', function () {
    if (saveStore) saveData = saveStore.clear();
    syncSettingsUI(); syncTitleMeta(); syncHUD();
  });

  btnMenu.addEventListener('click', function (e) { e.stopPropagation(); persistSave(); setScreenMode('title'); });
  btnAudio.addEventListener('click', function (e) {
    e.stopPropagation();
    if (audio.isEnabled()) { audio.disable(); btnAudio.classList.remove('on'); saveData.settings.sound = false; }
    else { audio.enable(); btnAudio.classList.add('on'); saveData.settings.sound = true; }
    persistSave();
  });
  btnFace.addEventListener('click', function (e) {
    e.stopPropagation();
    if (faceCamActive) stopFaceCam(); else startFaceCam();
  });
  themeTag.addEventListener('click', function (e) {
    e.stopPropagation();
    if (pinball.tableApi && pinball.tableApi.cycleCabinetTheme) {
      saveData.cabinetTheme = pinball.tableApi.cycleCabinetTheme();
      persistSave(); audio.playThemeShift(); haptic('bumper'); syncHUD();
      showBanner(getThemeLabel(), '', 0.65, false);
    }
  });
  banner.addEventListener('click', function () {
    if (banner.classList.contains('clickable') && pinball.state.gameOver) startPlay();
  });

  // ポインター＆キーボード入力（玉がレーン待機中はどこをタップしても発射！）
  function onPointerDown(e) {
    if (screenMode !== 'play' || e.target.closest('button,.settings-modal,.banner.clickable')) return;
    ensureAudio();
    var rect = glCanvas.getBoundingClientRect();
    var rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    var ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    var inLane = pinball.state.balls.some(function (b) { return b.inLane; });
    if (inLane) {
      if (rx > 0.72 && ry > 0.50) {
        activePointers.set(e.pointerId, { side: 'right', plunger: true });
      } else {
        pendingLaunch = true;
      }
      return;
    }
    activePointers.set(e.pointerId, { side: rx < 0.5 ? 'left' : 'right', plunger: false });
  }
  function onPointerUp(e) { activePointers.delete(e.pointerId); }
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  window.addEventListener('keydown', function (e) {
    if (screenMode === 'shelf' && e.key === 'Escape') { setScreenMode('title'); return; }
    if (screenMode !== 'play') return;
    ensureAudio();
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = true;
    if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') { keys.plunge = true; e.preventDefault(); }
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') pendingNudgeX = (Math.random() < 0.5 ? -1 : 1);
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D' || e.key === '/' || e.key === 'm' || e.key === 'M') keys.right = false;
    if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') keys.plunge = false;
  });

  function handleEvents(events) {
    if (!events || !events.length) return;
    var dirty = false;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'flipper_up') audio.playFlipper(ev.charged);
      else if (ev.type === 'launch') audio.playLaunch();
      else if (ev.type === 'bumper') { audio.playBumper(ev.combo); haptic('bumper'); dirty = true; }
      else if (ev.type === 'slingshot') { audio.playSlingshot(); haptic('bumper'); dirty = true; }
      else if (ev.type === 'perfect_flip') { audio.playCritical(); haptic('bumper'); dirty = true; }
      else if (ev.type === 'post_save') { audio.playSafeBounce(); haptic('bumper'); dirty = true; }
      else if (ev.type === 'spinner_tick') { audio.playSpinner(); dirty = true; }
      else if (ev.type === 'cross_ramp') { audio.playRamp(); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'magnet_hold') { audio.playMagnetHold(); haptic('bumper'); }
      else if (ev.type === 'magnet_release') { audio.playMagnetRelease(); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'keyhole') { audio.playKeyhole(ev.opens); haptic('bumper'); dirty = true; }
      else if (ev.type === 'door_open') { audio.playDoorOpen(); haptic('bumper'); }
      else if (ev.type === 'door_bounce') { audio.playTarget(); haptic('bumper'); }
      else if (ev.type === 'drop_bank_clear' || ev.type === 'gauge_full') { audio.playAltarLit(); audio.playShardShower(true); haptic('jackpot'); dirty = true; }
      else if (ev.type === 'workshop_in' || ev.type === 'star_rail_in') { audio.playWorkshopIn(ev.starRail); haptic(ev.starRail ? 'jackpot' : 'bumper'); }
      else if (ev.type === 'heartbeat') { audio.playHeartbeat(ev.fast); haptic('bumper'); }
      else if (ev.type === 'altar_lit') {
        audio.playAltarLit(); audio.playShardShower(true);
        saveData.altarHits = (saveData.altarHits || 0) + 1;
        persistSave(); haptic('jackpot'); dirty = true;
      }
      else if (ev.type === 'near_miss') { audio.playSafeBounce(); dirty = true; }
      else if (ev.type === 'shelf_tick') { audio.playShelfTick(); }
      else if (ev.type === 'shelf_rim_wobble') { audio.playHeartbeat(true); haptic('bumper'); }
      else if (ev.type === 'chest_upgrade') { audio.playChestUpgrade(); haptic('jackpot'); }
      else if (ev.type === 'chest_open') {
        audio.playChestOpen(ev.grade); audio.playShardShower(ev.grade === 'gold');
        if (saveMod && saveMod.registerItems && ev.items) { saveMod.registerItems(saveData, ev.items); persistSave(); }
        haptic('jackpot'); dirty = true;
      }
      else if (ev.type === 'quest_step_clear' || ev.type === 'quest_complete') {
        audio.playAltarLit(); audio.playShardShower(true); haptic('jackpot'); dirty = true;
      }
      else if (ev.type === 'shard_burst') {
        if (!ev.big) audio.playShardShower(false);
        saveData.totalShards = (saveData.totalShards || 0) + (ev.shards || 0);
        dirty = true;
      }
      else if (ev.type === 'nudge') { audio.playNudge(); haptic('bumper'); }
      else if (ev.type === 'ball_lost') { audio.playBallLost(); dirty = true; }
      else if (ev.type === 'game_over') {
        audio.playBallLost(); dirty = true; persistSave();
        var tb = pinball.state.table;
        var sh = tb ? (tb.shards || 0) : 0;
        var al = tb ? (tb.altarHits || 0) : 0;
        var col = saveMod ? saveMod.getCollectionStats(saveData) : { owned: 0, total: 12 };
        var rank = sh >= 1500 ? '★★★ RANK S' : (sh >= 600 ? '★★☆ RANK A' : (sh >= 200 ? '★☆☆ RANK B' : 'RANK C'));
        showBanner('✦ ' + sh.toLocaleString() + ' 星のかけら', rank + '  ·  祭壇 ' + al + '回  ·  お宝 ' + col.owned + '/' + col.total + '  ·  ↻ タップでもういちど', 0, true);
      }
    }
    if (dirty) syncHUD();
  }

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    if (renderer) renderer.resize(w, h);
    if (fx) fx.resize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();
  syncTitleMeta();
  syncHUD();

  var lastTs = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) hideBanner(); }

    var evs = [];
    if (screenMode === 'play') {
      var leftOn = keys.left, rightOn = keys.right, plungeOn = keys.plunge;
      activePointers.forEach(function (pt) {
        if (pt.plunger) plungeOn = true;
        else if (pt.side === 'left') leftOn = true;
        else rightOn = true;
      });
      var faceTilt = 0, moonCharge = 0, faceLeft = false, faceRight = false;
      if (faceCamActive && faceEngine) {
        var frame = captureLuma();
        if (frame) {
          var fo = faceEngine.step(frame, camVideo, dt, now);
          var sens = (saveData.settings && saveData.settings.sensitivity) || 1.0;
          faceTilt = Math.max(-1, Math.min(1, (fo.tilt || 0) * sens));
          moonCharge = fo.moonCharge || 0;
          if (faceTilt < -0.14) faceLeft = true;
          if (faceTilt >  0.14) faceRight = true;
          if (fo.nodFlip && (!saveData.settings || saveData.settings.nodFlip !== false)) {
            if (faceTilt < -0.08) faceLeft = true; else if (faceTilt > 0.08) faceRight = true; else { faceLeft = true; faceRight = true; }
          }
          if (fo.longBlink && pinball.state.balls.some(function (b) { return b.inLane; })) pendingLaunch = true;
        }
      }
      evs = pinball.step(dt, {
        left: leftOn || faceLeft, right: rightOn || faceRight,
        plungerHold: plungeOn, launchPulse: pendingLaunch, nudgeX: pendingNudgeX,
        gravTilt: faceCamActive ? faceTilt : 0, moonCharge: faceCamActive ? moonCharge : 0
      });
      pendingLaunch = false; pendingNudgeX = 0;
      handleEvents(evs);
      var tbLoop = pinball.state.table;
      var chanceOn = !!(tbLoop && tbLoop.chanceTime && tbLoop.chanceTime.active);
      if (tbLoop && tbLoop.treasureShelf && tbLoop.treasureShelf.active && bannerTimer > 0) hideBanner();
      audio.setState(pinball.state.feverTimer > 0, pinball.state.gameOver, pinball.state.combo, chanceOn);
    } else {
      pinball.state.time += dt;
      audio.setState(false, true, 0, false);
    }

    var rs = pinball.getRenderState();
    var cam = renderer ? renderer.render(rs, dt) : null;
    if (fx) {
      if (evs.length) fx.spawnFromEvents(evs, cam);
      fx.render(rs, cam, dt, saveData, shelfState);
    }
  }
  requestAnimationFrame(loop);
})();
