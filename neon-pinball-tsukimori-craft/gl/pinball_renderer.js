(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function normalize(x, y, z) { var l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  function calcCamera(outW, outH, rs) {
    var aspect = outW / Math.max(1, outH);
    var sh = (rs && rs.camShake ? rs.camShake : 0) * 0.36;
    var time = (rs && rs.time) || 0;
    var czAmt = Math.max(0, Math.min(1, (rs && rs.chanceZoom) || 0));
    var fx = (rs && typeof rs.chanceFocusX === 'number') ? rs.chanceFocusX : -0.9;
    var fz = (rs && typeof rs.chanceFocusZ === 'number') ? rs.chanceFocusZ : -6.8;
    var camX = sh * Math.sin(time * 67.0) + fx * 0.38 * czAmt;
    var camY = 52.0 - 11.5 * czAmt;
    var camZ = 32.5 - 6.8 * czAmt + sh * Math.cos(time * 53.0);
    var tgtX = fx * 0.55 * czAmt;
    var tgtZ = -0.4 + (fz - (-0.4)) * 0.58 * czAmt;
    var fwd = normalize(tgtX - camX, -camY, tgtZ - camZ);
    var right = normalize.apply(null, cross(fwd, [0, 1, 0]));
    var up = normalize.apply(null, cross(right, fwd));
    var fov = Math.min(1.06, (0.48 * aspect) / 0.255) * (1.0 + 0.14 * czAmt);
    return { cx: camX, cy: camY, cz: camZ, fwd: fwd, right: right, up: up, fov: fov };
  }

  function createRenderer(canvas, Shaders) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var useHalf = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var scale = 0.78, outW = 640, outH = 480, contextLost = false;
    var dtSum = 0, dtCount = 0, drsCooldown = 0;
    var vao = null, tScene = null, tA = null, tB = null;
    var pS = null, pB = null, pBl = null, pC = null;
    var uS = null, uB = null, uBl = null, uC = null;
    var ballBuf = new Float32Array(6 * 4);
    var bumperBuf = new Float32Array(10 * 4);
    var bumperColBuf = new Float32Array(10 * 3);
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
        uCamPos: gl.getUniformLocation(pS, 'uCamPos'), uCamForward: gl.getUniformLocation(pS, 'uCamForward'),
        uCamRight: gl.getUniformLocation(pS, 'uCamRight'), uCamUp: gl.getUniformLocation(pS, 'uCamUp'),
        uSkyA: gl.getUniformLocation(pS, 'uSkyA'), uSkyB: gl.getUniformLocation(pS, 'uSkyB'),
        uMoonCol: gl.getUniformLocation(pS, 'uMoonCol'), uRailCol: gl.getUniformLocation(pS, 'uRailCol'),
        uBalls: gl.getUniformLocation(pS, 'uBalls[0]'), uBumpers: gl.getUniformLocation(pS, 'uBumpers[0]'),
        uBumperCols: gl.getUniformLocation(pS, 'uBumperCols[0]'), uFlippers: gl.getUniformLocation(pS, 'uFlippers[0]'),
        uSlingFlash: gl.getUniformLocation(pS, 'uSlingFlash'), uSavePost: gl.getUniformLocation(pS, 'uSavePost')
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

    initGL();
    if (canvas && canvas.addEventListener) {
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); contextLost = true; }, false);
      canvas.addEventListener('webglcontextrestored', function () { contextLost = false; initGL(); }, false);
    }

    function resize(w, h) {
      var dpr = Math.min(1.5, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      outW = Math.max(160, Math.round(w * dpr)); outH = Math.max(120, Math.round(h * dpr));
      canvas.width = outW; canvas.height = outH;
      rebuild();
    }

    function render(rs, dt) {
      var cam = calcCamera(outW, outH, rs);
      if (contextLost || !tScene) return cam;

      if (dt > 0 && dt < 0.25) {
        dtSum += dt; dtCount++; drsCooldown = Math.max(0, drsCooldown - dt);
        if (dtCount >= 24) {
          var avg = dtSum / dtCount; dtSum = 0; dtCount = 0;
          if (avg > 0.022 && scale > 0.56) { scale = Math.max(0.56, scale - 0.08); drsCooldown = 3.0; rebuild(); }
          else if (avg < 0.0145 && scale < 0.85 && drsCooldown <= 0) { scale = Math.min(0.85, scale + 0.04); drsCooldown = 3.0; rebuild(); }
        }
      }

      ballBuf.fill(0);
      for (var i = 0; i < Math.min(6, rs.balls.length); i++) {
        ballBuf[i * 4] = rs.balls[i].x; ballBuf[i * 4 + 1] = rs.balls[i].z;
        ballBuf[i * 4 + 2] = 1.0; ballBuf[i * 4 + 3] = rs.balls[i].elev || 0;
      }
      bumperBuf.fill(0); bumperColBuf.fill(0);
      for (var j = 0; j < Math.min(10, rs.bumpers.length); j++) {
        var bp = rs.bumpers[j];
        bumperBuf[j * 4] = bp.x; bumperBuf[j * 4 + 1] = bp.z; bumperBuf[j * 4 + 2] = bp.r; bumperBuf[j * 4 + 3] = bp.flash || 0;
        bumperColBuf[j * 3] = bp.col[0]; bumperColBuf[j * 3 + 1] = bp.col[1]; bumperColBuf[j * 3 + 2] = bp.col[2];
      }
      var fArr = [rs.flippers.left, rs.flippers.right, rs.flippers.upper];
      for (var k = 0; k < 3; k++) {
        flipperBuf[k * 4] = fArr[k].px; flipperBuf[k * 4 + 1] = fArr[k].pz;
        flipperBuf[k * 4 + 2] = fArr[k].ang; flipperBuf[k * 4 + 3] = fArr[k].len;
      }

      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tScene.fbo);
      gl.viewport(0, 0, tScene.w, tScene.h);
      gl.useProgram(pS);
      gl.uniform2f(uS.uResolution, tScene.w, tScene.h);
      gl.uniform1f(uS.uTime, rs.time || 0); gl.uniform1f(uS.uFov, cam.fov);
      gl.uniform1f(uS.uFever, rs.fever || 0); gl.uniform1f(uS.uFeverGauge, rs.feverGauge || 0);
      gl.uniform1f(uS.uPlunger, rs.plungerCharge || 0);
      gl.uniform3f(uS.uCamPos, cam.cx, cam.cy, cam.cz);
      gl.uniform3fv(uS.uCamForward, cam.fwd); gl.uniform3fv(uS.uCamRight, cam.right); gl.uniform3fv(uS.uCamUp, cam.up);
      var wd = rs.world || {};
      gl.uniform3fv(uS.uSkyA, wd.skyA || [0.03, 0.06, 0.16]);
      gl.uniform3fv(uS.uSkyB, wd.skyB || [0.09, 0.16, 0.35]);
      gl.uniform3fv(uS.uMoonCol, wd.moonCol || [1.0, 0.92, 0.68]);
      gl.uniform3fv(uS.uRailCol, wd.railCol || [0.36, 0.92, 1.0]);
      gl.uniform4fv(uS.uBalls, ballBuf); gl.uniform4fv(uS.uBumpers, bumperBuf);
      gl.uniform3fv(uS.uBumperCols, bumperColBuf); gl.uniform4fv(uS.uFlippers, flipperBuf);
      gl.uniform2f(uS.uSlingFlash, rs.slingshots[0] ? rs.slingshots[0].flash : 0, rs.slingshots[1] ? rs.slingshots[1].flash : 0);
      gl.uniform4f(uS.uSavePost, rs.savePost.x, rs.savePost.z, rs.savePost.active ? 1.0 : 0.0, rs.savePost.flash || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo); gl.viewport(0, 0, tA.w, tA.h);
      gl.useProgram(pB); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tScene.tex);
      gl.uniform1i(uB.uScene, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tB.fbo); gl.viewport(0, 0, tB.w, tB.h);
      gl.useProgram(pBl); gl.bindTexture(gl.TEXTURE_2D, tA.tex);
      gl.uniform1i(uBl.uTex, 0); gl.uniform2f(uBl.uDir, 1.0 / tA.w, 0.0); gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo); gl.viewport(0, 0, tA.w, tA.h);
      gl.bindTexture(gl.TEXTURE_2D, tB.tex); gl.uniform2f(uBl.uDir, 0.0, 1.0 / tA.h); gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, outW, outH);
      gl.useProgram(pC);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tScene.tex); gl.uniform1i(uC.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tA.tex); gl.uniform1i(uC.uBloom, 1);
      gl.uniform1f(uC.uFever, rs.fever || 0); gl.uniform1f(uC.uShockwave, rs.shockwave || 0); gl.uniform1f(uC.uSlowMo, rs.slowMo || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return cam;
    }

    return { resize: resize, render: render };
  }

  return { createRenderer: createRenderer, calcCamera: calcCamera };
}));
