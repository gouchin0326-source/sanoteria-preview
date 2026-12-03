(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMachRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // WebGL2 HDR マルチパスブルーム＋自動解像度スケール(0.46〜0.88)レンダラー
  function createRenderer(canvas, ShadersMod) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var extColorFloat = gl.getExtension('EXT_color_buffer_float');
    var extHalfFloat = gl.getExtension('EXT_color_buffer_half_float');
    var useHalfFloat = Boolean(extColorFloat || extHalfFloat);
    var renderScale = 0.68;
    var fpsSmoothed = 60;
    var autoTuneTimer = 0;
    var outWidth = 640, outHeight = 480;
    var worldPrograms = [];
    for (var i = 0; i < ShadersMod.WORLD_COUNT; i++) worldPrograms.push(null);

    var vao = gl.createVertexArray();
    var sceneTarget = null, bloomA = null, bloomB = null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        var log = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error('Shader compile error: ' + log);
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
        throw new Error('Program link error: ' + log);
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
      uOverdrive: gl.getUniformLocation(progComp, 'uOverdrive'),
      uShockwave: gl.getUniformLocation(progComp, 'uShockwave'),
      uFlash: gl.getUniformLocation(progComp, 'uFlash'),
      uTime: gl.getUniformLocation(progComp, 'uTime')
    };

    function getWorldProgram(worldIdx) {
      var wid = Math.max(0, Math.min(ShadersMod.WORLD_COUNT - 1, worldIdx | 0));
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
          uMach: gl.getUniformLocation(prog, 'uMach'),
          uOverdrive: gl.getUniformLocation(prog, 'uOverdrive'),
          uWavePulse: gl.getUniformLocation(prog, 'uWavePulse'),
          uDockColor: gl.getUniformLocation(prog, 'uDockColor'),
          uPrisms: gl.getUniformLocation(prog, 'uPrisms[0]'),
          uPrismMeta: gl.getUniformLocation(prog, 'uPrismMeta[0]')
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

    function rebuildTargets() {
      var sw = Math.max(160, Math.round(outWidth * renderScale));
      var sh = Math.max(120, Math.round(outHeight * renderScale));
      var bw = Math.max(80, Math.round(sw * 0.5));
      var bh = Math.max(60, Math.round(sh * 0.5));
      if (sceneTarget && sceneTarget.width === sw && sceneTarget.height === sh) return;
      destroyTarget(sceneTarget); destroyTarget(bloomA); destroyTarget(bloomB);
      sceneTarget = createTarget(sw, sh);
      bloomA = createTarget(bw, bh);
      bloomB = createTarget(bw, bh);
    }

    function resize(cssW, cssH, dpr) {
      var ratio = Math.min(dpr || 1, 2);
      outWidth = Math.max(240, Math.round(cssW * ratio));
      outHeight = Math.max(200, Math.round(cssH * ratio));
      canvas.width = outWidth;
      canvas.height = outHeight;
      rebuildTargets();
    }

    var prismBuf = new Float32Array(12 * 4);
    var metaBuf = new Float32Array(12 * 4);

    function render(state, dt) {
      if (!sceneTarget) rebuildTargets();
      if (dt > 0.001 && dt < 0.25) {
        fpsSmoothed = fpsSmoothed * 0.92 + (1 / dt) * 0.08;
        autoTuneTimer += dt;
        if (autoTuneTimer > 1.2) {
          autoTuneTimer = 0;
          if (fpsSmoothed < 44 && renderScale > 0.46) {
            renderScale = Math.max(0.46, renderScale - 0.06);
            rebuildTargets();
          } else if (fpsSmoothed > 57 && renderScale < 0.86) {
            renderScale = Math.min(0.86, renderScale + 0.04);
            rebuildTargets();
          }
        }
      }

      var entry = getWorldProgram(state.worldIdx);
      var u = entry.u;

      // パズル実体バッファを転送
      prismBuf.fill(0);
      metaBuf.fill(0);
      var items = state.prisms || [];
      var count = Math.min(12, items.length);
      for (var i = 0; i < count; i++) {
        var it = items[i];
        var b = i * 4;
        prismBuf[b] = it.x;
        prismBuf[b + 1] = it.y;
        prismBuf[b + 2] = it.z;
        prismBuf[b + 3] = it.color;
        metaBuf[b] = it.scale || 1.15;
        metaBuf[b + 1] = it.kind === 'gate' ? 1.0 : 0.0;
        metaBuf[b + 2] = it.collected ? 0.0 : 1.0;
        metaBuf[b + 3] = it.highlight || 0.0;
      }

      // カメラ基底（ピッチ・ヨー・ロール銀行角）
      var yaw = state.camYaw || 0;
      var pitch = state.camPitch || 0;
      var roll = state.camRoll || 0;
      var cy = Math.cos(yaw), sy = Math.sin(yaw);
      var cp = Math.cos(pitch), sp = Math.sin(pitch);
      var fx = sy * cp, fy = sp, fz = cy * cp;
      var rx0 = cy, ry0 = 0, rz0 = -sy;
      var ux0 = -sy * sp, uy0 = cp, uz0 = -cy * sp;
      var cr = Math.cos(roll), sr = Math.sin(roll);
      var rx = rx0 * cr + ux0 * sr, ry = ry0 * cr + uy0 * sr, rz = rz0 * cr + uz0 * sr;
      var ux = ux0 * cr - rx0 * sr, uy = uy0 * cr - ry0 * sr, uz = uz0 * cr - rz0 * sr;

      gl.bindVertexArray(vao);

      // 1) HDR シーンレイマーチング
      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.fbo);
      gl.viewport(0, 0, sceneTarget.width, sceneTarget.height);
      gl.useProgram(entry.prog);
      gl.uniform2f(u.uResolution, sceneTarget.width, sceneTarget.height);
      gl.uniform1f(u.uTime, state.time || 0);
      gl.uniform3f(u.uCamPos, state.camX || 0, state.camY || 1.5, state.camZ || 0);
      gl.uniform3f(u.uCamForward, fx, fy, fz);
      gl.uniform3f(u.uCamRight, rx, ry, rz);
      gl.uniform3f(u.uCamUp, ux, uy, uz);
      gl.uniform1f(u.uFov, state.fov || 1.15);
      gl.uniform1f(u.uSpeedNorm, state.speedNorm || 0);
      gl.uniform1f(u.uMach, state.mach || 1.0);
      gl.uniform1f(u.uOverdrive, state.overdrive || 0);
      gl.uniform1f(u.uWavePulse, state.wavePulse || 0);
      gl.uniform1i(u.uDockColor, typeof state.dockColor === 'number' ? state.dockColor : -1);
      gl.uniform4fv(u.uPrisms, prismBuf);
      gl.uniform4fv(u.uPrismMeta, metaBuf);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 2) ブルーム抽出
      gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
      gl.viewport(0, 0, bloomA.width, bloomA.height);
      gl.useProgram(progBloom);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex);
      gl.uniform1i(uBloom.uScene, 0);
      gl.uniform1f(uBloom.uThreshold, 0.62);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 3) 分離ガウシアンブラー（2往復）
      gl.useProgram(progBlur);
      gl.uniform1i(uBlur.uTex, 0);
      for (var p = 0; p < 2; p++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fbo);
        gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
        gl.uniform2f(uBlur.uDir, (1.4 + p * 0.9) / bloomA.width, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fbo);
        gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
        gl.uniform2f(uBlur.uDir, 0.0, (1.4 + p * 0.9) / bloomA.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // 4) 衝撃波＆ACESフィルムコンポジット
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, outWidth, outHeight);
      gl.useProgram(progComp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex);
      gl.uniform1i(uComp.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
      gl.uniform1i(uComp.uBloom, 1);
      gl.uniform1f(uComp.uBloomStrength, 1.05);
      gl.uniform1f(uComp.uSpeedNorm, state.speedNorm || 0);
      gl.uniform1f(uComp.uOverdrive, state.overdrive || 0);
      gl.uniform1f(uComp.uShockwave, state.shockwave || 0);
      gl.uniform1f(uComp.uFlash, state.flash || 0);
      gl.uniform1f(uComp.uTime, state.time || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return {
      resize: resize,
      render: render,
      getStats: function () { return { fps: Math.round(fpsSmoothed), scale: Number(renderScale.toFixed(2)), hdr: useHalfFloat }; }
    };
  }

  return { createRenderer: createRenderer };
}));
