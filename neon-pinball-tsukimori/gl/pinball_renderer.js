(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function normalize(x, y, z) { var l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  function calcCamera(outW, outH, rs, smoothFocusZ) {
    var aspect = outW / Math.max(1, outH);
    var sh = (rs && rs.camShake ? rs.camShake : 0) * 0.36;
    var time = (rs && rs.time) || 0;
    var gravTilt = (rs && rs.gravTilt) || 0;
    var czAmt = Math.max(0, Math.min(1, (rs && rs.chanceZoom) || 0));
    var fx = (rs && typeof rs.chanceFocusX === 'number') ? rs.chanceFocusX : -0.9;
    var fz = (rs && typeof rs.chanceFocusZ === 'number') ? rs.chanceFocusZ : -6.8;
    // 100%固定カメラ（盤面最上部の月穴 z=-32 〜 下フリッパー z=15.2・中央バンパー z=16.5・下端 z=20.2 まで常に画面内！）
    // 例外：チャンスタイムのきわどい瞬間のみ一時ズームし、終了後は必ず元の固定位置へ復帰する
    var camX = sh * Math.sin(time * 67.0) + gravTilt * 0.55 + fx * 0.38 * czAmt;
    var camY = 52.0 - 11.5 * czAmt;
    var camZ = 32.5 - 6.8 * czAmt + sh * Math.cos(time * 53.0);
    var tgtX = fx * 0.55 * czAmt;
    var tgtZ = -0.4 + (fz - (-0.4)) * 0.58 * czAmt;
    var fwd = normalize(tgtX - camX, -camY, tgtZ - camZ);
    var right = normalize.apply(null, cross(fwd, [0, 1, 0]));
    var up = normalize.apply(null, cross(right, fwd));
    // 縦フィット(上穴〜下端)と横フィット(両壁・プランジャーレーン)の小さい方を採用し、全比率で絶対見切れない！
    var fovV = 1.06;
    var fovH = (0.48 * aspect) / 0.255;
    var fov = Math.min(fovV, fovH) * (1.0 + 0.14 * czAmt);
    return { cx: camX, cy: camY, cz: camZ, fwd: fwd, right: right, up: up, fov: fov };
  }

  function createRenderer(canvas, Shaders) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var useHalf = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var scale = 0.72, outW = 640, outH = 480;
    var smoothFocusZ = 2.0;
    var contextLost = false;
    var dtSum = 0, dtCount = 0, drsCooldown = 0;
    var vao = null, tScene = null, tA = null, tB = null;
    var pS = null, pB = null, pBl = null, pC = null;
    var uS = null, uB = null, uBl = null, uC = null;
    var ballBuf = new Float32Array(6 * 4);
    var bumperBuf = new Float32Array(10 * 4);
    var bumperColBuf = new Float32Array(10 * 3);
    var targetBuf = new Float32Array(6 * 4);
    var flipperBuf = new Float32Array(3 * 4);

    function compile(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { var l = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(l); }
      return s;
    }
    function link(vs, fs) {
      var v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
      var p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { var l = gl.getProgramInfoLog(p); gl.deleteProgram(p); throw new Error(l); }
      gl.deleteShader(v); gl.deleteShader(f); return p;
    }

    function initGL() {
      useHalf = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      vao = gl.createVertexArray();
      pS = link(Shaders.VERT, Shaders.FRAG_SCENE);
      pB = link(Shaders.VERT, Shaders.FRAG_BLOOM);
      pBl = link(Shaders.VERT, Shaders.FRAG_BLUR);
      pC = link(Shaders.VERT, Shaders.FRAG_COMP);
      uS = {
        uResolution: gl.getUniformLocation(pS, 'uResolution'), uTime: gl.getUniformLocation(pS, 'uTime'),
        uFov: gl.getUniformLocation(pS, 'uFov'), uFever: gl.getUniformLocation(pS, 'uFever'),
        uFeverGauge: gl.getUniformLocation(pS, 'uFeverGauge'), uPlunger: gl.getUniformLocation(pS, 'uPlunger'),
        uEclipse: gl.getUniformLocation(pS, 'uEclipse'), uPattern: gl.getUniformLocation(pS, 'uPattern'),
        uCoreMeta: gl.getUniformLocation(pS, 'uCoreMeta'), uModeMeta: gl.getUniformLocation(pS, 'uModeMeta'),
        uCamPos: gl.getUniformLocation(pS, 'uCamPos'), uCamForward: gl.getUniformLocation(pS, 'uCamForward'),
        uCamRight: gl.getUniformLocation(pS, 'uCamRight'), uCamUp: gl.getUniformLocation(pS, 'uCamUp'),
        uSkyA: gl.getUniformLocation(pS, 'uSkyA'), uSkyB: gl.getUniformLocation(pS, 'uSkyB'),
        uMoonCol: gl.getUniformLocation(pS, 'uMoonCol'), uRailCol: gl.getUniformLocation(pS, 'uRailCol'),
        uGlassCol: gl.getUniformLocation(pS, 'uGlassCol'),
        uBalls: gl.getUniformLocation(pS, 'uBalls[0]'), uBumpers: gl.getUniformLocation(pS, 'uBumpers[0]'),
        uBumperCols: gl.getUniformLocation(pS, 'uBumperCols[0]'), uTargets: gl.getUniformLocation(pS, 'uTargets[0]'),
        uFlippers: gl.getUniformLocation(pS, 'uFlippers[0]'), uSlingFlash: gl.getUniformLocation(pS, 'uSlingFlash'),
        uGimmicks: gl.getUniformLocation(pS, 'uGimmicks'), uSavePost: gl.getUniformLocation(pS, 'uSavePost')
      };
      uB = { uScene: gl.getUniformLocation(pB, 'uScene') };
      uBl = { uTex: gl.getUniformLocation(pBl, 'uTex'), uDir: gl.getUniformLocation(pBl, 'uDir') };
      uC = {
        uScene: gl.getUniformLocation(pC, 'uScene'), uBloom: gl.getUniformLocation(pC, 'uBloom'),
        uFever: gl.getUniformLocation(pC, 'uFever'), uShockwave: gl.getUniformLocation(pC, 'uShockwave'),
        uSlowMo: gl.getUniformLocation(pC, 'uSlowMo')
      };
      tScene = null; tA = null; tB = null;
      rebuild();
    }

    function mkT(w, h) {
      var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, useHalf ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, useHalf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && useHalf) {
        useHalf = false; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { fbo: fbo, tex: tex, w: w, h: h };
    }
    function freeT(t) { if (t && !contextLost) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } }
    function rebuild() {
      if (contextLost) return;
      var sw = Math.max(160, Math.round(outW * scale)), sh = Math.max(120, Math.round(outH * scale));
      if (tScene && tScene.w === sw && tScene.h === sh) return;
      freeT(tScene); freeT(tA); freeT(tB);
      tScene = mkT(sw, sh); tA = mkT(Math.max(80, sw >> 1), Math.max(60, sh >> 1)); tB = mkT(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
    }

    initGL();

    // Android WebView バックグラウンド復帰時のコンテキスト喪失・復元を完全保証！
    if (canvas && canvas.addEventListener) {
      canvas.addEventListener('webglcontextlost', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        contextLost = true;
        tScene = null; tA = null; tB = null;
      }, false);
      canvas.addEventListener('webglcontextrestored', function () {
        contextLost = false;
        try { initGL(); } catch (_) { contextLost = true; }
      }, false);
    }

    function resize(cssW, cssH, dpr) {
      var r = Math.min(dpr || 1, 2);
      outW = Math.max(240, Math.round(cssW * r)); outH = Math.max(200, Math.round(cssH * r));
      canvas.width = outW; canvas.height = outH; rebuild();
    }

    function computeCamera(rs, dt) {
      var tgtF = typeof rs.focusZ === 'number' ? rs.focusZ : 2.0;
      smoothFocusZ += (tgtF - smoothFocusZ) * Math.min(1, (dt || 0.016) * 4.5);
      return calcCamera(outW, outH, rs, smoothFocusZ);
    }

    function render(rs, dt) {
      var cam = computeCamera(rs, dt);
      if (contextLost || (gl.isContextLost && gl.isContextLost())) return cam;
      if (!tScene) rebuild();
      if (dt > 0.001 && dt < 0.2) {
        // ヒステリシス付きDRS：30コマ平均が20ms(60fpsの1.2倍)超で即1段下げ、上げ戻しは3秒クールダウン
        dtSum += dt; dtCount++;
        if (drsCooldown > 0) drsCooldown = Math.max(0, drsCooldown - dt);
        if (dtCount >= 30) {
          var avgMs = (dtSum / dtCount) * 1000;
          dtSum = 0; dtCount = 0;
          if (avgMs > 20.0 && scale > 0.50) {
            scale = Math.max(0.50, scale - 0.06);
            drsCooldown = 3.0;
            rebuild();
          } else if (avgMs < 15.2 && drsCooldown <= 0 && scale < 0.88) {
            scale = Math.min(0.88, scale + 0.04);
            drsCooldown = 3.0;
            rebuild();
          }
        }
      }

      ballBuf.fill(0); bumperBuf.fill(0); bumperColBuf.fill(0); targetBuf.fill(0); flipperBuf.fill(0);
      var bs = rs.balls || [];
      for (var i = 0; i < Math.min(6, bs.length); i++) {
        ballBuf[i * 4] = bs[i].x; ballBuf[i * 4 + 1] = bs[i].z; ballBuf[i * 4 + 2] = 1.0; ballBuf[i * 4 + 3] = bs[i].hue || 0;
      }
      var bmps = rs.bumpers || [];
      for (var b = 0; b < Math.min(10, bmps.length); b++) {
        bumperBuf[b * 4] = bmps[b].x; bumperBuf[b * 4 + 1] = bmps[b].z; bumperBuf[b * 4 + 2] = bmps[b].r; bumperBuf[b * 4 + 3] = bmps[b].flash || 0;
        bumperColBuf[b * 3] = bmps[b].col[0]; bumperColBuf[b * 3 + 1] = bmps[b].col[1]; bumperColBuf[b * 3 + 2] = bmps[b].col[2];
      }
      var tgs = rs.targets || [];
      for (var t = 0; t < Math.min(6, tgs.length); t++) {
        targetBuf[t * 4] = tgs[t].x; targetBuf[t * 4 + 1] = tgs[t].z; targetBuf[t * 4 + 2] = tgs[t].up ? 1.0 : 0.0; targetBuf[t * 4 + 3] = tgs[t].flash || 0;
      }
      var fl = rs.flippers;
      if (fl) {
        flipperBuf[0] = fl.left.px; flipperBuf[1] = fl.left.pz; flipperBuf[2] = fl.left.ang; flipperBuf[3] = fl.left.len;
        flipperBuf[4] = fl.right.px; flipperBuf[5] = fl.right.pz; flipperBuf[6] = fl.right.ang; flipperBuf[7] = fl.right.len;
        flipperBuf[8] = fl.upper.px; flipperBuf[9] = fl.upper.pz; flipperBuf[10] = fl.upper.ang; flipperBuf[11] = fl.upper.len;
      }

      var w = rs.world || { skyA: [0.02, 0.04, 0.14], skyB: [0.16, 0.08, 0.28], moonCol: [1, 0.9, 0.56], railCol: [0.18, 0.92, 1], glassCol: [0.016, 0.028, 0.068], eclipse: 0 };

      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tScene.fbo); gl.viewport(0, 0, tScene.w, tScene.h);
      gl.useProgram(pS);
      gl.uniform2f(uS.uResolution, tScene.w, tScene.h);
      gl.uniform1f(uS.uTime, rs.time || 0);
      gl.uniform1f(uS.uFov, cam.fov);
      gl.uniform1f(uS.uFever, rs.fever || 0);
      gl.uniform1f(uS.uFeverGauge, rs.feverGauge || 0);
      gl.uniform1f(uS.uPlunger, rs.plungerCharge || 0);
      gl.uniform1f(uS.uEclipse, w.eclipse || 0);
      gl.uniform1f(uS.uPattern, w.pattern || 0);
      var cm = rs.core || { hp: 3, maxHp: 3, flash: 0 };
      gl.uniform4f(uS.uCoreMeta, cm.hp, cm.maxHp, cm.flash || 0, 0);
      var mId = rs.mode === 'vs_duel' ? 1.0 : (rs.mode === 'orbit_well' ? 2.0 : (rs.mode === 'tower_break' ? 3.0 : (rs.mode === 'wind_storm' ? 4.0 : (rs.mode === 'laser_gate' ? 5.0 : 0.0))));
      var mY = 0, mZ = 0, mW = 0;
      if (mId === 1.0 && rs.vs) {
        mY = rs.vs.paddleX; mZ = rs.vs.paddleHalfW || 2.35; mW = Math.max(rs.vs.paddleFlash || 0, rs.vs.goalFlash || 0);
      } else if (mId === 3.0 && rs.bricks && rs.bricks.length) {
        var alv = 0; for (var bi3 = 0; bi3 < rs.bricks.length; bi3++) if (rs.bricks[bi3].alive) alv++;
        mY = alv / rs.bricks.length;
      } else if (mId === 4.0 && rs.wind) {
        mY = (rs.wind.force || 0) / 14.0;
      } else if (mId === 5.0 && rs.gate) {
        mY = rs.gate.ang || 0; mW = rs.gate.flash || 0;
      }
      gl.uniform4f(uS.uModeMeta, mId, mY, mZ, mW);
      gl.uniform3f(uS.uCamPos, cam.cx, cam.cy, cam.cz);
      gl.uniform3f(uS.uCamForward, cam.fwd[0], cam.fwd[1], cam.fwd[2]);
      gl.uniform3f(uS.uCamRight, cam.right[0], cam.right[1], cam.right[2]);
      gl.uniform3f(uS.uCamUp, cam.up[0], cam.up[1], cam.up[2]);
      gl.uniform3fv(uS.uSkyA, w.skyA); gl.uniform3fv(uS.uSkyB, w.skyB);
      gl.uniform3fv(uS.uMoonCol, w.moonCol); gl.uniform3fv(uS.uRailCol, w.railCol); gl.uniform3fv(uS.uGlassCol, w.glassCol);
      gl.uniform4fv(uS.uBalls, ballBuf); gl.uniform4fv(uS.uBumpers, bumperBuf); gl.uniform3fv(uS.uBumperCols, bumperColBuf);
      gl.uniform4fv(uS.uTargets, targetBuf); gl.uniform4fv(uS.uFlippers, flipperBuf);
      var sgs = rs.slingshots || [{ flash: 0 }, { flash: 0 }];
      var vx = rs.vortex || { flash: 0, spin: 0 };
      gl.uniform4f(uS.uSlingFlash, sgs[0].flash || 0, sgs[1].flash || 0, vx.flash || 0, vx.spin || 0);
      gl.uniform4f(uS.uGimmicks, rs.gravTilt || 0, rs.railFlash || 0, (rs.portalA && rs.portalA.flash) || 0, (rs.spinner && rs.spinner.flash) || 0);
      var sp = rs.savePost || { x: -0.9, z: 17.0, active: false, flash: 0 };
      gl.uniform4f(uS.uSavePost, sp.x, sp.z, sp.active ? 1.0 : 0.0, sp.flash || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo); gl.viewport(0, 0, tA.w, tA.h);
      gl.useProgram(pB); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tScene.tex);
      gl.uniform1i(uB.uScene, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(pBl); gl.uniform1i(uBl.uTex, 0);
      for (var p = 0; p < 2; p++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, tB.fbo); gl.bindTexture(gl.TEXTURE_2D, tA.tex);
        gl.uniform2f(uBl.uDir, (1.5 + p * 0.9) / tA.w, 0.0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo); gl.bindTexture(gl.TEXTURE_2D, tB.tex);
        gl.uniform2f(uBl.uDir, 0.0, (1.5 + p * 0.9) / tA.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, outW, outH);
      gl.useProgram(pC);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tScene.tex); gl.uniform1i(uC.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tA.tex); gl.uniform1i(uC.uBloom, 1);
      gl.uniform1f(uC.uFever, rs.fever || 0);
      gl.uniform1f(uC.uShockwave, rs.shockwave || 0);
      gl.uniform1f(uC.uSlowMo, rs.slowMo || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      return cam;
    }

    return { resize: resize, render: render, computeCamera: computeCamera };
  }

  return { createRenderer: createRenderer, calcCamera: calcCamera };
}));
