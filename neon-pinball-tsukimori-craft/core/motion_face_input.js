(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriMotionFaceInput = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ★[C18/F-21] 最小モーション顔操作＆スマホ傾き操作（画像・映像・音声の保存／送信は完全ゼロ）
  // - カメラは audio:false のみ。フレームは極小オフスクリーン(48x36)上で2つの数値(dx,dy)へ即変換し保存しない。
  // - 傾き(DeviceOrientation)も現在フレームの角度のみメモリ内で処理し一切記録しない。

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function analyzeFrameRgba(rgba, w, h) {
    // 画面中央域(x:14%..86%, y:10%..90%)の肌色＋明度重心から顔のわずかな横・縦シフトを算出
    var x0 = Math.floor(w * 0.14), x1 = Math.ceil(w * 0.86);
    var y0 = Math.floor(h * 0.10), y1 = Math.ceil(h * 0.90);
    var sumW = 0, sumX = 0, sumY = 0;
    var skinW = 0, skinX = 0, skinY = 0;
    for (var y = y0; y < y1; y++) {
      var row = y * w;
      for (var x = x0; x < x1; x++) {
        var idx = (row + x) * 4;
        var r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
        var luma = (r * 0.299 + g * 0.587 + b * 0.114);
        // 肌色クラスタ（屋内の暖色〜昼白色照明を広くカバー）
        var isSkin = (r > 60 && g > 32 && b > 18 && r > g * 1.06 && r > b * 1.18 && (r - Math.min(g, b)) > 14);
        if (isSkin) {
          var sw = 0.6 + (luma / 255) * 0.8;
          skinW += sw;
          skinX += x * sw;
          skinY += y * sw;
        }
        if (luma > 38) {
          var lw = (luma - 30) / 225;
          sumW += lw;
          sumX += x * lw;
          sumY += y * lw;
        }
      }
    }
    var useSkin = skinW >= 18;
    var tw = useSkin ? skinW : sumW;
    if (tw < 4) return null;
    var cx = ((useSkin ? skinX : sumX) / tw) / Math.max(1, w - 1) * 2 - 1;
    var cy = ((useSkin ? skinY : sumY) / tw) / Math.max(1, h - 1) * 2 - 1;
    // フロントカメラ鏡像補正：自分の顔を左へ向ける/傾けると負(-)、右で正(+)
    return { x: -cx, y: cy, skin: useSkin };
  }

  function createMotionFaceController() {
    var faceEnabled = false;
    var tiltEnabled = false;
    var faceReady = false;
    var tiltReady = false;

    // 顔トラッキング状態（すべて一時RAM変数のみ・保存ゼロ）
    var stream = null;
    var video = null;
    var scratchCanvas = null;
    var scratchCtx = null;
    var FW = 48, FH = 36;
    var faceBaseX = 0, faceBaseY = 0, faceCalCount = 0;
    var faceX = 0, faceY = 0;
    var faceLeft = false, faceRight = false;
    var lastFaceSampleTs = 0;

    // 傾き状態（すべて一時RAM変数のみ・保存ゼロ）
    var tiltBaseG = null, tiltBaseB = null;
    var prevGamma = null;
    var tiltX = 0, tiltY = 0;
    var tiltLeft = false, tiltRight = false;
    var pendingNudgeX = 0;
    var lastNudgeTs = 0;
    var orientHandler = null;

    // スムージング済み3Dパララックス視点(-1..+1)
    var viewX = 0, viewY = 0;

    function recalibrate() {
      faceCalCount = 0;
      faceBaseX = 0;
      faceBaseY = 0;
      faceLeft = false;
      faceRight = false;
      tiltBaseG = null;
      tiltBaseB = null;
      prevGamma = null;
      tiltLeft = false;
      tiltRight = false;
    }

    function applyFacePos(pos) {
      if (!pos) return;
      if (faceCalCount < 8) {
        faceCalCount++;
        faceBaseX += (pos.x - faceBaseX) / faceCalCount;
        faceBaseY += (pos.y - faceBaseY) / faceCalCount;
        faceX = 0; faceY = 0;
        faceReady = true;
        return;
      }
      var rawDx = pos.x - faceBaseX;
      var rawDy = pos.y - faceBaseY;
      // 最小限の顔の動き（±4〜7°相当）で反応する高感度ゲイン＋ヒステリシス
      var nx = clamp(rawDx * 6.2, -1, 1);
      var ny = clamp(rawDy * 5.2, -1, 1);
      faceX += (nx - faceX) * 0.38;
      faceY += (ny - faceY) * 0.34;
      // デッドゾーン内は極めて緩やかに自然姿勢ドリフト補正
      if (Math.abs(faceX) < 0.16 && Math.abs(faceY) < 0.16) {
        faceBaseX += rawDx * 0.004;
        faceBaseY += rawDy * 0.004;
      }
      // ヒステリシス付きフリッパー判定（誤爆ゼロ＆パシッと反応）
      if (faceLeft) { if (faceX > -0.18) faceLeft = false; }
      else { if (faceX < -0.25) faceLeft = true; }
      if (faceRight) { if (faceX < 0.18) faceRight = false; }
      else { if (faceX > 0.25) faceRight = true; }
      faceReady = true;
    }

    function applyOrientation(gamma, beta, nowMs) {
      if (typeof gamma !== 'number' || !isFinite(gamma)) return;
      var b = (typeof beta === 'number' && isFinite(beta)) ? beta : 45;
      if (tiltBaseG === null) {
        tiltBaseG = clamp(gamma, -20, 20);
        tiltBaseB = clamp(b, -10, 85);
        prevGamma = gamma;
        tiltReady = true;
        return;
      }
      var dg = gamma - tiltBaseG;
      var db = b - tiltBaseB;
      var tNow = typeof nowMs === 'number' ? nowMs : Date.now();
      // 素早い横クイッで物理ナッジ（台揺らし）
      if (prevGamma !== null && (tNow - lastNudgeTs) > 850) {
        var stepG = gamma - prevGamma;
        if (Math.abs(stepG) > 12.5) {
          pendingNudgeX = stepG > 0 ? 1 : -1;
          lastNudgeTs = tNow;
        }
      }
      prevGamma = gamma;
      // デッドゾーン ±3.5°、±7.5°で片手フリッパー即反応（画面を見ながら最小角度で打てる）
      var nx = clamp(dg / 14.0, -1, 1);
      var ny = clamp(db / 20.0, -1, 1);
      tiltX += (nx - tiltX) * 0.42;
      tiltY += (ny - tiltY) * 0.34;
      if (tiltLeft) { if (dg > -4.2) tiltLeft = false; }
      else { if (dg < -7.2) tiltLeft = true; }
      if (tiltRight) { if (dg < 4.2) tiltRight = false; }
      else { if (dg > 7.2) tiltRight = true; }
      tiltReady = true;
    }

    function enableFace() {
      if (faceEnabled) return Promise.resolve({ ok: true });
      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return Promise.resolve({ ok: false, reason: 'unsupported' });
      }
      // ★音声(audio)は絶対OFF。低解像度映像のみメモリ取得し保存しない。
      return navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 160 }, height: { ideal: 120 }, frameRate: { ideal: 24, max: 30 } },
        audio: false
      }).then(function (s) {
        stream = s;
        if (typeof document !== 'undefined') {
          video = document.createElement('video');
          video.muted = true;
          video.autoplay = true;
          video.playsInline = true;
          video.setAttribute('playsinline', '');
          video.setAttribute('muted', '');
          video.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0.001;pointer-events:none';
          if (document.body && document.body.appendChild) document.body.appendChild(video);
          video.srcObject = stream;
          if (video.play) video.play().catch(function () {});
          scratchCanvas = document.createElement('canvas');
          scratchCanvas.width = FW;
          scratchCanvas.height = FH;
          scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
        }
        faceEnabled = true;
        faceReady = false;
        faceCalCount = 0;
        faceBaseX = 0; faceBaseY = 0;
        faceX = 0; faceY = 0;
        faceLeft = false; faceRight = false;
        return { ok: true };
      }).catch(function (err) {
        disableFace();
        return { ok: false, reason: (err && err.name) || 'denied' };
      });
    }

    function disableFace() {
      faceEnabled = false;
      faceReady = false;
      faceX = 0; faceY = 0;
      faceLeft = false; faceRight = false;
      if (stream) {
        try {
          var tracks = stream.getTracks ? stream.getTracks() : [];
          for (var i = 0; i < tracks.length; i++) tracks[i].stop();
        } catch (_) {}
        stream = null;
      }
      if (video) {
        try { video.srcObject = null; } catch (_) {}
        try { if (video.parentNode) video.parentNode.removeChild(video); } catch (_) {}
        video = null;
      }
      if (scratchCtx) {
        try { scratchCtx.clearRect(0, 0, FW, FH); } catch (_) {}
        scratchCtx = null;
      }
      scratchCanvas = null;
    }

    function enableTilt() {
      if (tiltEnabled) return Promise.resolve({ ok: true });
      if (typeof window === 'undefined' || typeof window.DeviceOrientationEvent === 'undefined') {
        return Promise.resolve({ ok: false, reason: 'unsupported' });
      }
      var attach = function () {
        orientHandler = function (ev) {
          applyOrientation(ev.gamma, ev.beta, Date.now());
        };
        window.addEventListener('deviceorientation', orientHandler, true);
        tiltEnabled = true;
        tiltReady = false;
        tiltBaseG = null; tiltBaseB = null; prevGamma = null;
        tiltX = 0; tiltY = 0; tiltLeft = false; tiltRight = false;
        return { ok: true };
      };
      if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        return window.DeviceOrientationEvent.requestPermission().then(function (st) {
          if (st === 'granted') return attach();
          return { ok: false, reason: 'denied' };
        }).catch(function () { return { ok: false, reason: 'denied' }; });
      }
      return Promise.resolve(attach());
    }

    function disableTilt() {
      tiltEnabled = false;
      tiltReady = false;
      tiltX = 0; tiltY = 0;
      tiltLeft = false; tiltRight = false;
      tiltBaseG = null; tiltBaseB = null; prevGamma = null;
      if (orientHandler && typeof window !== 'undefined') {
        window.removeEventListener('deviceorientation', orientHandler, true);
      }
      orientHandler = null;
    }

    function sample(nowMs) {
      var tNow = typeof nowMs === 'number' ? nowMs : (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (faceEnabled && video && scratchCtx && video.readyState >= 2 && (tNow - lastFaceSampleTs) >= 34) {
        lastFaceSampleTs = tNow;
        try {
          scratchCtx.drawImage(video, 0, 0, FW, FH);
          var imgData = scratchCtx.getImageData(0, 0, FW, FH);
          var pos = analyzeFrameRgba(imgData.data, FW, FH);
          // フレーム解析後すぐクリア（メモリ残留ゼロ）
          scratchCtx.clearRect(0, 0, FW, FH);
          if (pos) applyFacePos(pos);
        } catch (_) {}
      }
      var targetVX = clamp((faceEnabled ? faceX : 0) * 0.85 + (tiltEnabled ? tiltX : 0) * 0.85, -1, 1);
      var targetVY = clamp((faceEnabled ? faceY : 0) * 0.70 + (tiltEnabled ? tiltY : 0) * 0.70, -1, 1);
      viewX += (targetVX - viewX) * 0.22;
      viewY += (targetVY - viewY) * 0.22;
      if (Math.abs(viewX) < 0.002) viewX = 0;
      if (Math.abs(viewY) < 0.002) viewY = 0;

      var nudgeOut = pendingNudgeX;
      pendingNudgeX = 0;
      return {
        left: (faceEnabled && faceLeft) || (tiltEnabled && tiltLeft),
        right: (faceEnabled && faceRight) || (tiltEnabled && tiltRight),
        nudgeX: nudgeOut,
        viewX: viewX,
        viewY: viewY,
        faceEnabled: faceEnabled,
        tiltEnabled: tiltEnabled,
        faceReady: faceReady,
        tiltReady: tiltReady
      };
    }

    return {
      enableFace: enableFace,
      disableFace: disableFace,
      enableTilt: enableTilt,
      disableTilt: disableTilt,
      recalibrate: recalibrate,
      sample: sample,
      isFaceEnabled: function () { return faceEnabled; },
      isTiltEnabled: function () { return tiltEnabled; },
      // テスト用ピュア関数フック
      _analyzeFrameRgba: analyzeFrameRgba,
      _applyFacePos: applyFacePos,
      _applyOrientation: applyOrientation
    };
  }

  return {
    createMotionFaceController: createMotionFaceController,
    analyzeFrameRgba: analyzeFrameRgba
  };
}));
