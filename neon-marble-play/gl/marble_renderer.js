(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMarbleRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // WebGL2 HDR レイマーチング＆2パスブルーム レンダラー（自動スケール 0.50〜0.88 でスマホ60fps維持）
  function createRenderer(canvas, ShadersMod) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var useHalfFloat = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var renderScale = 0.72, fpsSmoothed = 60, autoTuneTimer = 0;
    var outWidth = 640, outHeight = 480;
    var vao = gl.createVertexArray();
    var sceneTarget = null, bloomA = null, bloomB = null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        var log = gl.getShaderInfoLog(sh); gl.deleteShader(sh);
        throw new Error('Shader compile failed: ' + log);
      }
      return sh;
    }
    function link(vsSrc, fsSrc) {
      var vs = compile(gl.VERTEX_SHADER, vsSrc), fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      var p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        var log = gl.getProgramInfoLog(p); gl.deleteProgram(p);
        throw new Error('Program link failed: ' + log);
      }
      gl.deleteShader(vs); gl.deleteShader(fs);
      return p;
    }

    var progScene = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.FRAG_SCENE);
    var progBloom = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.FRAG_BLOOM_EXTRACT);
    var progBlur = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.FRAG_BLUR);
    var progComp = link(ShadersMod.VERT_FULLSCREEN, ShadersMod.FRAG_COMPOSITE);

    var uS = {
      uResolution: gl.getUniformLocation(progScene, 'uResolution'),
      uTime: gl.getUniformLocation(progScene, 'uTime'),
      uWorldIdx: gl.getUniformLocation(progScene, 'uWorldIdx'),
      uBall: gl.getUniformLocation(progScene, 'uBall'),
      uBallCol: gl.getUniformLocation(progScene, 'uBallCol'),
      uGoal: gl.getUniformLocation(progScene, 'uGoal'),
      uTilt: gl.getUniformLocation(progScene, 'uTilt'),
      uWallCount: gl.getUniformLocation(progScene, 'uWallCount'),
      uPitCount: gl.getUniformLocation(progScene, 'uPitCount'),
      uBumperCount: gl.getUniformLocation(progScene, 'uBumperCount'),
      uWalls: gl.getUniformLocation(progScene, 'uWalls[0]'),
      uPits: gl.getUniformLocation(progScene, 'uPits[0]'),
      uStars: gl.getUniformLocation(progScene, 'uStars[0]'),
      uBumpers: gl.getUniformLocation(progScene, 'uBumpers[0]'),
      uSmile: gl.getUniformLocation(progScene, 'uSmile')
    };
    var uB = { uScene: gl.getUniformLocation(progBloom, 'uScene'), uThreshold: gl.getUniformLocation(progBloom, 'uThreshold') };
    var uBl = { uTex: gl.getUniformLocation(progBlur, 'uTex'), uDir: gl.getUniformLocation(progBlur, 'uDir') };
    var uC = {
      uScene: gl.getUniformLocation(progComp, 'uScene'),
      uBloom: gl.getUniformLocation(progComp, 'uBloom'),
      uBloomStrength: gl.getUniformLocation(progComp, 'uBloomStrength'),
      uFlash: gl.getUniformLocation(progComp, 'uFlash'),
      uSmile: gl.getUniformLocation(progComp, 'uSmile'),
      uTime: gl.getUniformLocation(progComp, 'uTime')
    };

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
    function destroyTarget(t) { if (t) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } }

    function resize(cssW, cssH) {
      var dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 1.65);
      outWidth = Math.max(320, Math.floor(cssW * dpr));
      outHeight = Math.max(200, Math.floor(cssH * dpr));
      canvas.width = outWidth; canvas.height = outHeight;
      var sw = Math.max(280, Math.floor(cssW * renderScale));
      var sh = Math.max(180, Math.floor(cssH * renderScale));
      destroyTarget(sceneTarget); destroyTarget(bloomA); destroyTarget(bloomB);
      sceneTarget = createTarget(sw, sh);
      bloomA = createTarget(Math.max(140, Math.floor(sw * 0.5)), Math.max(90, Math.floor(sh * 0.5)));
      bloomB = createTarget(bloomA.width, bloomA.height);
    }

    function updateAutoScale(dt, cssW, cssH) {
      if (dt <= 0.001 || dt > 0.5) return;
      fpsSmoothed = fpsSmoothed * 0.92 + (1.0 / dt) * 0.08;
      autoTuneTimer += dt;
      if (autoTuneTimer < 1.6) return;
      autoTuneTimer = 0;
      if (fpsSmoothed < 36 && renderScale > 0.50) { renderScale = Math.max(0.48, renderScale - 0.08); resize(cssW, cssH); }
      else if (fpsSmoothed > 54 && renderScale < 0.88) { renderScale = Math.min(0.88, renderScale + 0.05); resize(cssW, cssH); }
    }

    function render(st) {
      if (!sceneTarget) return;
      gl.bindVertexArray(vao);

      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.fbo);
      gl.viewport(0, 0, sceneTarget.width, sceneTarget.height);
      gl.useProgram(progScene);
      gl.uniform2f(uS.uResolution, sceneTarget.width, sceneTarget.height);
      gl.uniform1f(uS.uTime, st.time);
      gl.uniform1i(uS.uWorldIdx, st.worldIdx);
      gl.uniform4f(uS.uBall, st.ball[0], st.ball[1], st.ball[2], st.ball[3]);
      gl.uniform3f(uS.uBallCol, st.ballCol[0], st.ballCol[1], st.ballCol[2]);
      gl.uniform2f(uS.uGoal, st.goal[0], st.goal[1]);
      gl.uniform2f(uS.uTilt, st.tilt[0], st.tilt[1]);
      gl.uniform1i(uS.uWallCount, st.wallCount);
      gl.uniform1i(uS.uPitCount, st.pitCount);
      gl.uniform1i(uS.uBumperCount, st.bumperCount);
      gl.uniform4fv(uS.uWalls, st.wallVecs);
      gl.uniform4fv(uS.uPits, st.pitVecs);
      gl.uniform4fv(uS.uStars, st.starVecs);
      gl.uniform4fv(uS.uBumpers, st.bumperVecs);
      gl.uniform1f(uS.uSmile, st.smile);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
      gl.viewport(0, 0, bloomA.width, bloomA.height);
      gl.useProgram(progBloom);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex);
      gl.uniform1i(uB.uScene, 0); gl.uniform1f(uB.uThreshold, 0.85);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(progBlur); gl.uniform1i(uBl.uTex, 0);
      var invW = 1.0 / bloomA.width, invH = 1.0 / bloomA.height;
      for (var pass = 0; pass < 2; pass++) {
        var s = pass === 0 ? 1.0 : 1.9;
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fbo); gl.bindTexture(gl.TEXTURE_2D, bloomA.tex); gl.uniform2f(uBl.uDir, invW * s, 0.0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo); gl.bindTexture(gl.TEXTURE_2D, bloomB.tex); gl.uniform2f(uBl.uDir, 0.0, invH * s); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, outWidth, outHeight);
      gl.useProgram(progComp);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex); gl.uniform1i(uC.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bloomA.tex); gl.uniform1i(uC.uBloom, 1);
      gl.uniform1f(uC.uBloomStrength, 1.05);
      gl.uniform1f(uC.uFlash, st.flash);
      gl.uniform1f(uC.uSmile, st.smile);
      gl.uniform1f(uC.uTime, st.time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return {
      resize: resize,
      updateAutoScale: updateAutoScale,
      render: render,
      getStats: function () { return { fps: Math.round(fpsSmoothed), scale: renderScale }; }
    };
  }

  return { createRenderer: createRenderer };
}));
