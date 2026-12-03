(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyTitanRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function createRenderer(canvas, Shaders) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var useHalf = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var scale = 0.68, fps = 60, tuneAcc = 0, outW = 640, outH = 480;
    var vao = gl.createVertexArray();
    var tScene = null, tA = null, tB = null;
    var droneBuf = new Float32Array(8 * 4);
    var shotBuf = new Float32Array(16 * 4);
    var explBuf = new Float32Array(4 * 4);

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { var l = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(l); }
      return s;
    }
    function link(vs, fs) {
      var v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs);
      var p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { var l = gl.getProgramInfoLog(p); gl.deleteProgram(p); throw new Error(l); }
      gl.deleteShader(v); gl.deleteShader(f); return p;
    }

    var pS = link(Shaders.VERT, Shaders.FRAG_SCENE);
    var pB = link(Shaders.VERT, Shaders.FRAG_BLOOM);
    var pBl = link(Shaders.VERT, Shaders.FRAG_BLUR);
    var pC = link(Shaders.VERT, Shaders.FRAG_COMP);

    var uS = {
      uResolution: gl.getUniformLocation(pS, 'uResolution'), uTime: gl.getUniformLocation(pS, 'uTime'),
      uCamPos: gl.getUniformLocation(pS, 'uCamPos'), uCamForward: gl.getUniformLocation(pS, 'uCamForward'),
      uCamRight: gl.getUniformLocation(pS, 'uCamRight'), uCamUp: gl.getUniformLocation(pS, 'uCamUp'),
      uFov: gl.getUniformLocation(pS, 'uFov'), uBoost: gl.getUniformLocation(pS, 'uBoost'),
      uSkyPhase: gl.getUniformLocation(pS, 'uSkyPhase'), uStormAmt: gl.getUniformLocation(pS, 'uStormAmt'),
      uBossPos: gl.getUniformLocation(pS, 'uBossPos'), uBossMeta: gl.getUniformLocation(pS, 'uBossMeta'),
      uBossColor: gl.getUniformLocation(pS, 'uBossColor'),
      uDrones: gl.getUniformLocation(pS, 'uDrones[0]'), uShots: gl.getUniformLocation(pS, 'uShots[0]'),
      uExplosions: gl.getUniformLocation(pS, 'uExplosions[0]')
    };
    var uB = { uScene: gl.getUniformLocation(pB, 'uScene') };
    var uBl = { uTex: gl.getUniformLocation(pBl, 'uTex'), uDir: gl.getUniformLocation(pBl, 'uDir') };
    var uC = {
      uScene: gl.getUniformLocation(pC, 'uScene'), uBloom: gl.getUniformLocation(pC, 'uBloom'),
      uBoost: gl.getUniformLocation(pC, 'uBoost'), uShockwave: gl.getUniformLocation(pC, 'uShockwave'),
      uBeamFlash: gl.getUniformLocation(pC, 'uBeamFlash'), uDamageFlash: gl.getUniformLocation(pC, 'uDamageFlash'),
      uShield: gl.getUniformLocation(pC, 'uShield')
    };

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
    function freeT(t) { if (t) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); } }
    function rebuild() {
      var sw = Math.max(160, Math.round(outW * scale)), sh = Math.max(120, Math.round(outH * scale));
      if (tScene && tScene.w === sw && tScene.h === sh) return;
      freeT(tScene); freeT(tA); freeT(tB);
      tScene = mkT(sw, sh); tA = mkT(Math.max(80, sw >> 1), Math.max(60, sh >> 1)); tB = mkT(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
    }

    function resize(cssW, cssH, dpr) {
      var r = Math.min(dpr || 1, 2);
      outW = Math.max(240, Math.round(cssW * r)); outH = Math.max(200, Math.round(cssH * r));
      canvas.width = outW; canvas.height = outH; rebuild();
    }

    function render(rs, dt) {
      if (!tScene) rebuild();
      if (dt > 0.001 && dt < 0.2) {
        fps = fps * 0.92 + (1 / dt) * 0.08; tuneAcc += dt;
        if (tuneAcc > 1.2) {
          tuneAcc = 0;
          if (fps < 44 && scale > 0.48) { scale = Math.max(0.48, scale - 0.06); rebuild(); }
          else if (fps > 57 && scale < 0.88) { scale = Math.min(0.88, scale + 0.04); rebuild(); }
        }
      }

      droneBuf.fill(0); shotBuf.fill(0); explBuf.fill(0);
      var drs = rs.drones || [];
      for (var i = 0; i < Math.min(8, drs.length); i++) {
        droneBuf[i * 4] = drs[i].x; droneBuf[i * 4 + 1] = drs[i].y; droneBuf[i * 4 + 2] = drs[i].z;
        droneBuf[i * 4 + 3] = (drs[i].ace ? 11.0 : 1.0) + (drs[i].flash || 0);
      }
      var shs = rs.shots || [];
      for (var j = 0; j < Math.min(16, shs.length); j++) {
        shotBuf[j * 4] = shs[j].x; shotBuf[j * 4 + 1] = shs[j].y; shotBuf[j * 4 + 2] = shs[j].z; shotBuf[j * 4 + 3] = shs[j].kind;
      }
      var exs = rs.explosions || [];
      for (var k = 0; k < Math.min(4, exs.length); k++) {
        explBuf[k * 4] = exs[k].x; explBuf[k * 4 + 1] = exs[k].y; explBuf[k * 4 + 2] = exs[k].z; explBuf[k * 4 + 3] = exs[k].p;
      }

      var yaw = rs.yaw || 0, pitch = rs.pitch || 0, roll = rs.roll || 0;
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      var fx = sy * cp, fy = sp, fz = cy * cp;
      var rx0 = cy, ry0 = 0, rz0 = -sy, ux0 = -sy * sp, uy0 = cp, uz0 = -cy * sp;
      var cr = Math.cos(roll), sr = Math.sin(roll);

      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tScene.fbo); gl.viewport(0, 0, tScene.w, tScene.h);
      gl.useProgram(pS);
      gl.uniform2f(uS.uResolution, tScene.w, tScene.h); gl.uniform1f(uS.uTime, rs.time || 0);
      gl.uniform3f(uS.uCamPos, rs.x || 0, rs.y || 6, rs.z || 0);
      gl.uniform3f(uS.uCamForward, fx, fy, fz);
      gl.uniform3f(uS.uCamRight, rx0 * cr + ux0 * sr, ry0 * cr + uy0 * sr, rz0 * cr + uz0 * sr);
      gl.uniform3f(uS.uCamUp, ux0 * cr - rx0 * sr, uy0 * cr - ry0 * sr, uz0 * cr - rz0 * sr);
      gl.uniform1f(uS.uFov, rs.fov || 1.18); gl.uniform1f(uS.uBoost, rs.boost || 0);
      gl.uniform1f(uS.uSkyPhase, rs.skyPhase || 0); gl.uniform1f(uS.uStormAmt, rs.stormAmt || 0);
      if (rs.boss) {
        gl.uniform4f(uS.uBossPos, rs.boss.x, rs.boss.y, rs.boss.z, 1.0);
        gl.uniform4f(uS.uBossMeta, rs.bossSym || 4, rs.boss.hpRatio, rs.boss.telegraph, rs.boss.flash);
      } else {
        gl.uniform4f(uS.uBossPos, 0, 0, 0, 0);
        gl.uniform4f(uS.uBossMeta, 4, 1, 0, 0);
      }
      var bc = rs.bossColor || [0.15, 0.9, 1.0];
      gl.uniform3f(uS.uBossColor, bc[0], bc[1], bc[2]);
      gl.uniform4fv(uS.uDrones, droneBuf); gl.uniform4fv(uS.uShots, shotBuf); gl.uniform4fv(uS.uExplosions, explBuf);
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
      gl.uniform1f(uC.uBoost, rs.boost || 0); gl.uniform1f(uC.uShockwave, rs.shockwave || 0);
      gl.uniform1f(uC.uBeamFlash, rs.beamFlash || 0); gl.uniform1f(uC.uDamageFlash, rs.damageFlash || 0);
      gl.uniform1f(uC.uShield, rs.shield || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return { resize: resize, render: render, getStats: function () { return { fps: Math.round(fps), scale: Number(scale.toFixed(2)), hdr: useHalf }; } };
  }

  return { createRenderer: createRenderer };
}));
