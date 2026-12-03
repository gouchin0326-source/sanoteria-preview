(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyStream2Renderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ゼロ・ゴミ設計の WebGL2 HDR マルチパスブルームレンダラー（自動解像度スケール 0.48〜0.88）
  function createRenderer(canvas, Shaders) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var useHalf = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var scale = 0.70;
    var fps = 60;
    var tuneAcc = 0;
    var outW = 640, outH = 480;
    var vao = gl.createVertexArray();
    var tScene = null, tBloomA = null, tBloomB = null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        var log = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error('Shader compile: ' + log);
      }
      return sh;
    }

    function link(vsSrc, fsSrc) {
      var vs = compile(gl.VERTEX_SHADER, vsSrc);
      var fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      var p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        var log = gl.getProgramInfoLog(p);
        gl.deleteProgram(p);
        throw new Error('Program link: ' + log);
      }
      gl.deleteShader(vs); gl.deleteShader(fs);
      return p;
    }

    var pScene = link(Shaders.VERT_FULLSCREEN, Shaders.FRAG_SCENE);
    var pBloom = link(Shaders.VERT_FULLSCREEN, Shaders.FRAG_BLOOM);
    var pBlur = link(Shaders.VERT_FULLSCREEN, Shaders.FRAG_BLUR);
    var pComp = link(Shaders.VERT_FULLSCREEN, Shaders.FRAG_COMPOSITE);

    var uS = {
      uResolution: gl.getUniformLocation(pScene, 'uResolution'),
      uTime: gl.getUniformLocation(pScene, 'uTime'),
      uCamPos: gl.getUniformLocation(pScene, 'uCamPos'),
      uCamForward: gl.getUniformLocation(pScene, 'uCamForward'),
      uCamRight: gl.getUniformLocation(pScene, 'uCamRight'),
      uCamUp: gl.getUniformLocation(pScene, 'uCamUp'),
      uFov: gl.getUniformLocation(pScene, 'uFov'),
      uSpeedNorm: gl.getUniformLocation(pScene, 'uSpeedNorm'),
      uBoost: gl.getUniformLocation(pScene, 'uBoost'),
      uWarmth: gl.getUniformLocation(pScene, 'uWarmth'),
      uPhase: gl.getUniformLocation(pScene, 'uPhase')
    };
    var uB = { uScene: gl.getUniformLocation(pBloom, 'uScene') };
    var uBl = { uTex: gl.getUniformLocation(pBlur, 'uTex'), uDir: gl.getUniformLocation(pBlur, 'uDir') };
    var uC = {
      uScene: gl.getUniformLocation(pComp, 'uScene'),
      uBloom: gl.getUniformLocation(pComp, 'uBloom'),
      uSpeedNorm: gl.getUniformLocation(pComp, 'uSpeedNorm'),
      uBoost: gl.getUniformLocation(pComp, 'uBoost')
    };

    function mkTarget(w, h) {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, useHalf ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, useHalf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && useHalf) {
        useHalf = false;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { fbo: fbo, tex: tex, w: w, h: h };
    }

    function freeT(t) { if (t) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } }

    function rebuild() {
      var sw = Math.max(160, Math.round(outW * scale));
      var sh = Math.max(120, Math.round(outH * scale));
      if (tScene && tScene.w === sw && tScene.h === sh) return;
      freeT(tScene); freeT(tBloomA); freeT(tBloomB);
      tScene = mkTarget(sw, sh);
      tBloomA = mkTarget(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
      tBloomB = mkTarget(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
    }

    function resize(cssW, cssH, dpr) {
      var r = Math.min(dpr || 1, 2);
      outW = Math.max(240, Math.round(cssW * r));
      outH = Math.max(200, Math.round(cssH * r));
      canvas.width = outW; canvas.height = outH;
      rebuild();
    }

    function render(st, dt) {
      if (!tScene) rebuild();
      if (dt > 0.001 && dt < 0.2) {
        fps = fps * 0.92 + (1 / dt) * 0.08;
        tuneAcc += dt;
        if (tuneAcc > 1.2) {
          tuneAcc = 0;
          if (fps < 44 && scale > 0.48) { scale = Math.max(0.48, scale - 0.06); rebuild(); }
          else if (fps > 57 && scale < 0.88) { scale = Math.min(0.88, scale + 0.04); rebuild(); }
        }
      }

      var yaw = st.yaw || 0, pitch = st.pitch || 0, roll = st.roll || 0;
      var cy = Math.cos(yaw), sy = Math.sin(yaw);
      var cp = Math.cos(pitch), sp = Math.sin(pitch);
      var fx = sy * cp, fy = sp, fz = cy * cp;
      var rx0 = cy, ry0 = 0, rz0 = -sy;
      var ux0 = -sy * sp, uy0 = cp, uz0 = -cy * sp;
      var cr = Math.cos(roll), sr = Math.sin(roll);
      var rx = rx0 * cr + ux0 * sr, ry = ry0 * cr + uy0 * sr, rz = rz0 * cr + uz0 * sr;
      var ux = ux0 * cr - rx0 * sr, uy = uy0 * cr - ry0 * sr, uz = uz0 * cr - rz0 * sr;

      gl.bindVertexArray(vao);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tScene.fbo);
      gl.viewport(0, 0, tScene.w, tScene.h);
      gl.useProgram(pScene);
      gl.uniform2f(uS.uResolution, tScene.w, tScene.h);
      gl.uniform1f(uS.uTime, st.time || 0);
      gl.uniform3f(uS.uCamPos, st.x || 0, st.y || 5.0, st.z || 0);
      gl.uniform3f(uS.uCamForward, fx, fy, fz);
      gl.uniform3f(uS.uCamRight, rx, ry, rz);
      gl.uniform3f(uS.uCamUp, ux, uy, uz);
      gl.uniform1f(uS.uFov, st.fov || 1.18);
      gl.uniform1f(uS.uSpeedNorm, st.speedNorm || 0.35);
      gl.uniform1f(uS.uBoost, st.boost || 0);
      gl.uniform1f(uS.uWarmth, st.warmth || 0);
      gl.uniform1f(uS.uPhase, st.phase || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tBloomA.fbo);
      gl.viewport(0, 0, tBloomA.w, tBloomA.h);
      gl.useProgram(pBloom);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tScene.tex);
      gl.uniform1i(uB.uScene, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(pBlur);
      gl.uniform1i(uBl.uTex, 0);
      for (var i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, tBloomB.fbo);
        gl.bindTexture(gl.TEXTURE_2D, tBloomA.tex);
        gl.uniform2f(uBl.uDir, (1.5 + i * 0.9) / tBloomA.w, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, tBloomA.fbo);
        gl.bindTexture(gl.TEXTURE_2D, tBloomB.tex);
        gl.uniform2f(uBl.uDir, 0.0, (1.5 + i * 0.9) / tBloomA.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, outW, outH);
      gl.useProgram(pComp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tScene.tex);
      gl.uniform1i(uC.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tBloomA.tex);
      gl.uniform1i(uC.uBloom, 1);
      gl.uniform1f(uC.uSpeedNorm, st.speedNorm || 0.35);
      gl.uniform1f(uC.uBoost, st.boost || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return {
      resize: resize,
      render: render,
      getStats: function () { return { fps: Math.round(fps), scale: Number(scale.toFixed(2)), hdr: useHalf }; }
    };
  }

  return { createRenderer: createRenderer };
}));
