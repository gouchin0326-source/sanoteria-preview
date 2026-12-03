(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonWordFieldRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function createRenderer(canvas, Shaders) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var useHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var scale = 0.66;
    var fpsSmooth = 60;
    var tuneAcc = 0;
    var outW = 640, outH = 480;
    var vao = gl.createVertexArray();
    var sceneT = null, bloomA = null, bloomB = null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        var log = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error('Shader compile failed: ' + log);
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
        throw new Error('Program link failed: ' + log);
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
      uLook: gl.getUniformLocation(pScene, 'uLook'),
      uDive: gl.getUniformLocation(pScene, 'uDive'),
      uModeMix: gl.getUniformLocation(pScene, 'uModeMix'),
      uWarmth: gl.getUniformLocation(pScene, 'uWarmth'),
      uBloomPulse: gl.getUniformLocation(pScene, 'uBloomPulse')
    };
    var uB = { uScene: gl.getUniformLocation(pBloom, 'uScene') };
    var uBl = { uTex: gl.getUniformLocation(pBlur, 'uTex'), uDir: gl.getUniformLocation(pBlur, 'uDir') };
    var uC = {
      uScene: gl.getUniformLocation(pComp, 'uScene'),
      uBloom: gl.getUniformLocation(pComp, 'uBloom'),
      uBloomPulse: gl.getUniformLocation(pComp, 'uBloomPulse')
    };

    function mkTarget(w, h) {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, useHalfFloat ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, useHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && useHalfFloat) {
        useHalfFloat = false;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { fbo: fbo, tex: tex, w: w, h: h };
    }

    function freeT(t) { if (t) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } }

    function rebuild() {
      var sw = Math.max(160, Math.round(outW * scale));
      var sh = Math.max(120, Math.round(outH * scale));
      if (sceneT && sceneT.w === sw && sceneT.h === sh) return;
      freeT(sceneT); freeT(bloomA); freeT(bloomB);
      sceneT = mkTarget(sw, sh);
      bloomA = mkTarget(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
      bloomB = mkTarget(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
    }

    function resize(cssW, cssH, dpr) {
      var r = Math.min(dpr || 1, 2);
      outW = Math.max(240, Math.round(cssW * r));
      outH = Math.max(200, Math.round(cssH * r));
      canvas.width = outW; canvas.height = outH;
      rebuild();
    }

    function render(st, dt) {
      if (!sceneT) rebuild();
      if (dt > 0.001 && dt < 0.2) {
        fpsSmooth = fpsSmooth * 0.92 + (1 / dt) * 0.08;
        tuneAcc += dt;
        if (tuneAcc > 1.4) {
          tuneAcc = 0;
          if (fpsSmooth < 44 && scale > 0.46) { scale = Math.max(0.46, scale - 0.06); rebuild(); }
          else if (fpsSmooth > 57 && scale < 0.84) { scale = Math.min(0.84, scale + 0.04); rebuild(); }
        }
      }

      gl.bindVertexArray(vao);

      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneT.fbo);
      gl.viewport(0, 0, sceneT.w, sceneT.h);
      gl.useProgram(pScene);
      gl.uniform2f(uS.uResolution, sceneT.w, sceneT.h);
      gl.uniform1f(uS.uTime, st.time || 0);
      gl.uniform2f(uS.uLook, st.lookX || 0, st.lookY || 0);
      gl.uniform1f(uS.uDive, st.dive || 0);
      gl.uniform1f(uS.uModeMix, st.modeMix || 0);
      gl.uniform1f(uS.uWarmth, st.warmth || 0);
      gl.uniform1f(uS.uBloomPulse, st.bloomPulse || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
      gl.viewport(0, 0, bloomA.w, bloomA.h);
      gl.useProgram(pBloom);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
      gl.uniform1i(uB.uScene, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(pBlur);
      gl.uniform1i(uBl.uTex, 0);
      for (var i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fbo);
        gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
        gl.uniform2f(uBl.uDir, (1.5 + i * 0.9) / bloomA.w, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
        gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
        gl.uniform2f(uBl.uDir, 0.0, (1.5 + i * 0.9) / bloomA.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, outW, outH);
      gl.useProgram(pComp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
      gl.uniform1i(uC.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
      gl.uniform1i(uC.uBloom, 1);
      gl.uniform1f(uC.uBloomPulse, st.bloomPulse || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return {
      resize: resize,
      render: render,
      getStats: function () { return { fps: Math.round(fpsSmooth), scale: Number(scale.toFixed(2)), hdr: useHalfFloat }; }
    };
  }

  return { createRenderer: createRenderer };
}));
