(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaGlRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // WebGL2 HDR レイマーチング＆マルチパスブルーム レンダラー（自動解像度スケール 0.46〜0.88 でスマホ60fps維持）
  function createRenderer(canvas, ShadersMod) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var extColorFloat = gl.getExtension('EXT_color_buffer_float');
    var extHalfFloat = gl.getExtension('EXT_color_buffer_half_float');
    var useHalfFloat = Boolean(extColorFloat || extHalfFloat);
    var renderScale = 0.68;
    var bloomStrength = 1.12;
    var fpsSmoothed = 60;
    var autoTuneTimer = 0;
    var outWidth = 640, outHeight = 480;
    var worldPrograms = [null, null, null, null, null];
    var vao = gl.createVertexArray();
    var sceneTarget = null, bloomA = null, bloomB = null;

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

    function link(vertSrc, fragSrc) {
      var vs = compile(gl.VERTEX_SHADER, vertSrc);
      var fs = compile(gl.FRAGMENT_SHADER, fragSrc);
      var prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        var log = gl.getProgramInfoLog(prog);
        gl.deleteProgram(prog);
        throw new Error('Program link failed: ' + log);
      }
      gl.deleteShader(vs); gl.deleteShader(fs);
      return prog;
    }

    var progBloom = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.FRAG_BLOOM_EXTRACT);
    var progBlur = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.FRAG_BLUR);
    var progComp = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.FRAG_COMPOSITE);

    var uBloom = { uScene: gl.getUniformLocation(progBloom, 'uScene'), uThreshold: gl.getUniformLocation(progBloom, 'uThreshold') };
    var uBlur = { uTex: gl.getUniformLocation(progBlur, 'uTex'), uDir: gl.getUniformLocation(progBlur, 'uDir') };
    var uComp = {
      uScene: gl.getUniformLocation(progComp, 'uScene'),
      uBloom: gl.getUniformLocation(progComp, 'uBloom'),
      uBloomStrength: gl.getUniformLocation(progComp, 'uBloomStrength'),
      uSpeedNorm: gl.getUniformLocation(progComp, 'uSpeedNorm'),
      uBoost: gl.getUniformLocation(progComp, 'uBoost'),
      uFlash: gl.getUniformLocation(progComp, 'uFlash'),
      uSmile: gl.getUniformLocation(progComp, 'uSmile'),
      uTime: gl.getUniformLocation(progComp, 'uTime')
    };

    function getWorldProgram(worldIdx) {
      var wid = Math.max(0, Math.min(4, worldIdx | 0));
      if (worldPrograms[wid]) return worldPrograms[wid];
      var prog = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.buildSceneFrag(wid));
      var entry = {
        prog: prog,
        u: {
          uResolution: gl.getUniformLocation(prog, 'uResolution'),
          uTime: gl.getUniformLocation(prog, 'uTime'),
          uCamPos: gl.getUniformLocation(prog, 'uCamPos'),
          uCamForward: gl.getUniformLocation(prog, 'uCamForward'),
          uCamRight: gl.getUniformLocation(prog, 'uCamRight'),
          uCamUp: gl.getUniformLocation(prog, 'uCamUp'),
          uFov: gl.getUniformLocation(prog, 'uFov'),
          uSpeedNorm: gl.getUniformLocation(prog, 'uSpeedNorm'),
          uBoost: gl.getUniformLocation(prog, 'uBoost'),
          uSmile: gl.getUniformLocation(prog, 'uSmile'),
          uPulse: gl.getUniformLocation(prog, 'uPulse'),
          uGates: gl.getUniformLocation(prog, 'uGates[0]'),
          uGateState: gl.getUniformLocation(prog, 'uGateState[0]')
        }
      };
      worldPrograms[wid] = entry;
      return entry;
    }

    function createTarget(w, h) {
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
      return { fbo: fbo, tex: tex, width: w, height: h };
    }

    function destroyTarget(t) {
      if (!t) return;
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.tex);
    }

    function resize(cssW, cssH) {
      var dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 1.65);
      outWidth = Math.max(320, Math.floor(cssW * dpr));
      outHeight = Math.max(200, Math.floor(cssH * dpr));
      canvas.width = outWidth;
      canvas.height = outHeight;
      var sw = Math.max(280, Math.floor(cssW * renderScale));
      var sh = Math.max(180, Math.floor(cssH * renderScale));
      var bw = Math.max(140, Math.floor(sw * 0.5));
      var bh = Math.max(90, Math.floor(sh * 0.5));
      destroyTarget(sceneTarget); destroyTarget(bloomA); destroyTarget(bloomB);
      sceneTarget = createTarget(sw, sh);
      bloomA = createTarget(bw, bh);
      bloomB = createTarget(bw, bh);
    }

    function updateAutoScale(dt, cssW, cssH) {
      if (dt <= 0.001 || dt > 0.5) return;
      fpsSmoothed = fpsSmoothed * 0.92 + (1.0 / dt) * 0.08;
      autoTuneTimer += dt;
      if (autoTuneTimer < 1.6) return;
      autoTuneTimer = 0;
      if (fpsSmoothed < 34 && renderScale > 0.48) {
        renderScale = Math.max(0.46, renderScale - 0.08);
        resize(cssW, cssH);
      } else if (fpsSmoothed > 54 && renderScale < 0.86) {
        renderScale = Math.min(0.86, renderScale + 0.05);
        resize(cssW, cssH);
      }
    }

    function render(state) {
      if (!sceneTarget) return;
      gl.bindVertexArray(vao);
      var wp = getWorldProgram(state.worldIdx), u = wp.u;

      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.fbo);
      gl.viewport(0, 0, sceneTarget.width, sceneTarget.height);
      gl.useProgram(wp.prog);
      gl.uniform2f(u.uResolution, sceneTarget.width, sceneTarget.height);
      gl.uniform1f(u.uTime, state.time);
      gl.uniform3f(u.uCamPos, state.pos.x, state.pos.y, state.pos.z);
      gl.uniform3f(u.uCamForward, state.forward.x, state.forward.y, state.forward.z);
      gl.uniform3f(u.uCamRight, state.right.x, state.right.y, state.right.z);
      gl.uniform3f(u.uCamUp, state.up.x, state.up.y, state.up.z);
      gl.uniform1f(u.uFov, state.fov);
      gl.uniform1f(u.uSpeedNorm, state.speedNorm);
      gl.uniform1f(u.uBoost, state.boost);
      gl.uniform1f(u.uSmile, state.smile);
      gl.uniform1f(u.uPulse, state.pulse);
      gl.uniform4fv(u.uGates, state.gateVecs);
      gl.uniform1fv(u.uGateState, state.gateStates);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Bloom extract
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
      gl.viewport(0, 0, bloomA.width, bloomA.height);
      gl.useProgram(progBloom);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex);
      gl.uniform1i(uBloom.uScene, 0);
      gl.uniform1f(uBloom.uThreshold, state.worldIdx === 1 ? 0.65 : 0.86);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 2-pass separable Gaussian blur
      gl.useProgram(progBlur);
      gl.uniform1i(uBlur.uTex, 0);
      var invW = 1.0 / bloomA.width, invH = 1.0 / bloomA.height;
      for (var pass = 0; pass < 2; pass++) {
        var s = pass === 0 ? 1.0 : 1.9;
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fbo);
        gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
        gl.uniform2f(uBlur.uDir, invW * s, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
        gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
        gl.uniform2f(uBlur.uDir, 0.0, invH * s);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // ACES Filmic Composite
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, outWidth, outHeight);
      gl.useProgram(progComp);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex); gl.uniform1i(uComp.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bloomA.tex); gl.uniform1i(uComp.uBloom, 1);
      gl.uniform1f(uComp.uBloomStrength, bloomStrength);
      gl.uniform1f(uComp.uSpeedNorm, state.speedNorm);
      gl.uniform1f(uComp.uBoost, state.boost);
      gl.uniform1f(uComp.uFlash, state.flash);
      gl.uniform1f(uComp.uSmile, state.smile);
      gl.uniform1f(uComp.uTime, state.time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    getWorldProgram(0);
    return {
      resize: resize,
      updateAutoScale: updateAutoScale,
      render: render,
      getStats: function () { return { fps: Math.round(fpsSmoothed), scale: renderScale }; }
    };
  }

  return { createRenderer: createRenderer };
}));
