(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballRenderer = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function normalize(x, y, z) { var l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  var THEME_PALETTES = [
    // 0: 月時計・真鍮（マホガニー木目 × 磨き真鍮 × 濃紺漆 × シアン）
    { a: [0.03, 0.06, 0.16], b: [0.09, 0.16, 0.35], acc: [0.36, 0.94, 1.0], frame: [0.24, 0.085, 0.038], metal: [0.95, 0.76, 0.34] },
    // 1: 星祭りの金時計（鏡面黒漆 × 純金ゴールド × 星空藍漆 × ローズピンク）
    { a: [0.04, 0.06, 0.20], b: [0.13, 0.18, 0.42], acc: [1.0, 0.42, 0.74], frame: [0.045, 0.045, 0.065], metal: [1.0, 0.84, 0.26] },
    // 2: からくり魔法陣（白緑大理石 × エメラルド銅 × 深紅紫漆 × ミント）
    { a: [0.08, 0.035, 0.06], b: [0.16, 0.08, 0.12], acc: [0.36, 1.0, 0.76], frame: [0.76, 0.82, 0.78], metal: [0.72, 0.88, 0.68] },
    // 3: 純金・月蝕ロイヤル（全12種コンプ解放：純金鍛造フレーム × 深紅ルビー × 漆黒）
    { a: [0.08, 0.02, 0.03], b: [0.18, 0.05, 0.06], acc: [1.0, 0.32, 0.24], frame: [0.68, 0.50, 0.16], metal: [1.0, 0.88, 0.36] }
  ];

  function calcCamera(outW, outH, rs) {
    var aspect = outW / Math.max(1, outH);
    var isPortrait = aspect < 0.72;
    var sh = (rs && rs.camShake ? rs.camShake : 0) * 0.36;
    var time = (rs && rs.time) || 0;
    var czAmt = Math.max(0, Math.min(1, (rs && rs.chanceZoom) || 0));
    var fx = (rs && typeof rs.chanceFocusX === 'number') ? rs.chanceFocusX : -0.9;
    var fz = (rs && typeof rs.chanceFocusZ === 'number') ? rs.chanceFocusZ : -6.8;
    var camMode = (rs && rs.camMode) || 0;
    if (camMode === 3) {
      // ★[C16/F-20] タイトル画面用・リアルタイム3Dシネマティック周回カメラ（開いた瞬間に「おおーっ！」と感じる光と真鍮の立体ショーケース）
      var a = time * 0.34;
      var cx3 = Math.sin(a) * 11.5;
      var cy3 = 26.5 + Math.sin(time * 0.55) * 2.2;
      var cz3 = 18.5 + Math.cos(a) * 4.5;
      var tx3 = Math.sin(a * 0.7) * 1.4;
      var tz3 = -7.2 + Math.cos(a * 0.6) * 1.8;
      var f3 = normalize(tx3 - cx3, -cy3, tz3 - cz3);
      var r3 = normalize.apply(null, cross(f3, [0, 1, 0]));
      var u3 = normalize.apply(null, cross(r3, f3));
      var fov3 = isPortrait ? Math.min(1.02, (0.58 * aspect) / 0.255) : 1.05;
      return { cx: cx3, cy: cy3, cz: cz3, fwd: f3, right: r3, up: u3, fov: fov3 };
    }
    var dynX = 0, dynZ = 0;
    if (camMode === 1 && rs && rs.balls && rs.balls.length) {
      dynX = Math.max(-4.5, Math.min(4.5, rs.balls[0].x * 0.28));
      dynZ = Math.max(-5.5, Math.min(4.5, rs.balls[0].z * 0.22));
    } else if (isPortrait && rs && rs.balls && rs.balls.length && !rs.balls[0].inLane) {
      // ★[C10/F-14] スマホ大画面スマートパン：上段バンパー帯で少しだけ上へ寄り、下段フリッパーは常時画面内に完全固定！
      var bz = rs.balls[0].z || 0;
      if (bz < -10.0) dynZ = Math.max(-1.6, (bz + 10.0) * 0.10);
    }
    var lowY = camMode === 2 ? -9.5 : 0;
    var lowZ = camMode === 2 ? 7.2 : 0;
    // ★[C10/F-14] 縦スマホ大画面フレーミング：見下ろし角を少し立てて歪みを抑え、盤面横96%・縦79%まで拡大＆下段フリッパー常時完全表示！
    var baseY = isPortrait ? 51.5 : 45.2;
    var baseZ = isPortrait ? 20.5 : 29.2;
    var baseTgtZ = isPortrait ? -3.6 : -1.4;
    var vx = (rs && typeof rs.viewX === 'number') ? Math.max(-1, Math.min(1, rs.viewX)) : 0;
    var vy = (rs && typeof rs.viewY === 'number') ? Math.max(-1, Math.min(1, rs.viewY)) : 0;
    var camX = sh * Math.sin(time * 67.0) + fx * 0.38 * czAmt + dynX * 0.65 + vx * 3.8;
    var camY = baseY - 10.0 * czAmt + lowY - (camMode === 1 ? 3.5 : 0);
    var camZ = baseZ - 6.0 * czAmt + sh * Math.cos(time * 53.0) + lowZ + dynZ * 0.50 + vy * 2.2;
    var tgtX = fx * 0.55 * czAmt + dynX * 0.5 + vx * 1.1;
    var tgtZ = baseTgtZ + (fz - baseTgtZ) * 0.58 * czAmt + dynZ * 0.65 - (camMode === 2 ? 2.5 : 0) + vy * 0.6;
    var fwd = normalize(tgtX - camX, -camY, tgtZ - camZ);
    var right = normalize.apply(null, cross(fwd, [0, 1, 0]));
    var up = normalize.apply(null, cross(right, fwd));
    var baseFov = isPortrait ? Math.min(0.95, (0.53 * aspect) / 0.255) : Math.min(1.08, (0.52 * aspect) / 0.255);
    var fov = baseFov * (1.0 + 0.14 * czAmt + (camMode === 2 ? 0.08 : 0));
    return { cx: camX, cy: camY, cz: camZ, fwd: fwd, right: right, up: up, fov: fov };
  }

  function createRenderer(canvas, Shaders, opts) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'default', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var o = opts || {};
    var rendererStr = '';
    try {
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      rendererStr = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    } catch (_) {}
    var isSoftware = /swiftshader|llvmpipe|software|basic render|mesa offscreen|vmware|virtualbox|warp/i.test(rendererStr);
    var isDesktopIntegrated = !isSoftware && /intel|hd graphics|uhd|iris/i.test(rendererStr);
    var useHalf = !isSoftware && !isDesktopIntegrated && Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var scale = isSoftware ? 0.85 : 1.0, outW = 640, outH = 480, lastW = 640, lastH = 480, contextLost = false;
    var ecoQuality = isSoftware || isDesktopIntegrated;
    var activePalettes = (Array.isArray(o.palettes) && o.palettes.length) ? o.palettes : THEME_PALETTES;
    var activeTableChunk = o.tableChunk || null;
    var pfAssetUrl = o.pfUrl || './assets/playfield_art.webp';
    var bbAssetUrl = o.bbUrl || './assets/backbox_art.webp';
    var dtSum = 0, dtCount = 0, drsCooldown = 2.5, slowStreak = 0, lastRenderTs = 0, drawnFrames = 0;
    var vao = null, tScene = null, tA = null, tB = null;
    var texPf = null, texBb = null, texLoaded = [0, 0];
    var pS = null, pB = null, pBl = null, pC = null;
    var uS = null, uB = null, uBl = null, uC = null;
    var ballBuf = new Float32Array(6 * 4);
    var ballVelBuf = new Float32Array(6 * 2);
    var bumperBuf = new Float32Array(6 * 4);
    var bumperColBuf = new Float32Array(6 * 3);
    var flipperBuf = new Float32Array(3 * 4);
    var kParallel = gl.getExtension('KHR_parallel_shader_compile');
    var pendingInit = null;
    var pendingSwap = null;
    var pendingSwapKey = null;
    var programCache = Object.create(null);
    var texCache = Object.create(null);
    var shadersReady = false;

    function startLink(vs, fs) {
      var v = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(v, vs); gl.compileShader(v);
      var f = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(f, fs); gl.compileShader(f);
      var p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
      return { p: p, v: v, f: f, done: false };
    }
    function finishLink(job) {
      if (job.done) return job.p;
      if (kParallel && !gl.getProgramParameter(job.p, kParallel.COMPLETION_STATUS_KHR)) return null;
      job.done = true;
      var ok = gl.getProgramParameter(job.p, gl.LINK_STATUS);
      if (!ok) {
        var pl = gl.getProgramInfoLog(job.p) || gl.getShaderInfoLog(job.f) || gl.getShaderInfoLog(job.v) || 'link failed';
        gl.deleteShader(job.v); gl.deleteShader(job.f); gl.deleteProgram(job.p);
        throw new Error(pl);
      }
      gl.deleteShader(job.v); gl.deleteShader(job.f);
      return job.p;
    }
    function bindSceneUniforms(prog) {
      return {
        uResolution: gl.getUniformLocation(prog, 'uResolution'), uTime: gl.getUniformLocation(prog, 'uTime'),
        uFov: gl.getUniformLocation(prog, 'uFov'), uFever: gl.getUniformLocation(prog, 'uFever'),
        uFeverGauge: gl.getUniformLocation(prog, 'uFeverGauge'), uPlunger: gl.getUniformLocation(prog, 'uPlunger'),
        uCamPos: gl.getUniformLocation(prog, 'uCamPos'), uCamForward: gl.getUniformLocation(prog, 'uCamForward'),
        uCamRight: gl.getUniformLocation(prog, 'uCamRight'), uCamUp: gl.getUniformLocation(prog, 'uCamUp'),
        uThemeColA: gl.getUniformLocation(prog, 'uThemeColA'), uThemeColB: gl.getUniformLocation(prog, 'uThemeColB'),
        uAccentCol: gl.getUniformLocation(prog, 'uAccentCol'), uFrameCol: gl.getUniformLocation(prog, 'uFrameCol'),
        uMetalCol: gl.getUniformLocation(prog, 'uMetalCol'), uThemeId: gl.getUniformLocation(prog, 'uThemeId'),
        uBallSkin: gl.getUniformLocation(prog, 'uBallSkin'),
        uBalls: gl.getUniformLocation(prog, 'uBalls[0]'), uBallVel: gl.getUniformLocation(prog, 'uBallVel[0]'),
        uBumpers: gl.getUniformLocation(prog, 'uBumpers[0]'),
        uBumperCols: gl.getUniformLocation(prog, 'uBumperCols[0]'), uFlippers: gl.getUniformLocation(prog, 'uFlippers[0]'),
        uSlingFlash: gl.getUniformLocation(prog, 'uSlingFlash'), uSavePost: gl.getUniformLocation(prog, 'uSavePost'),
        uMechA: gl.getUniformLocation(prog, 'uMechA'), uMechB: gl.getUniformLocation(prog, 'uMechB'),
        uMechC: gl.getUniformLocation(prog, 'uMechC'), uMechD: gl.getUniformLocation(prog, 'uMechD'),
        uMechE: gl.getUniformLocation(prog, 'uMechE'), uMechF: gl.getUniformLocation(prog, 'uMechF'),
        uActionA: gl.getUniformLocation(prog, 'uActionA'), uActionB: gl.getUniformLocation(prog, 'uActionB'),
        uPlayfieldTex: gl.getUniformLocation(prog, 'uPlayfieldTex'),
        uBackboxTex: gl.getUniformLocation(prog, 'uBackboxTex'),
        uHasTex: gl.getUniformLocation(prog, 'uHasTex')
      };
    }

    function getCachedTex(url, idx) {
      if (texCache[url]) {
        texLoaded[idx] = texCache[url].loaded;
        return texCache[url].tex;
      }
      var entry = { tex: null, loaded: 0 };
      var tex = gl.createTexture();
      entry.tex = tex;
      texCache[url] = entry;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 18, 38, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (typeof Image !== 'undefined') {
        var img = new Image();
        img.decoding = 'async';
        img.onload = function () {
          if (contextLost || texCache[url] !== entry) return;
          gl.activeTexture(idx === 0 ? gl.TEXTURE2 : gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          entry.loaded = 1;
          if ((idx === 0 && pfAssetUrl === url) || (idx === 1 && bbAssetUrl === url)) texLoaded[idx] = 1;
        };
        img.onerror = function () {
          entry.loaded = 1;
          if ((idx === 0 && pfAssetUrl === url) || (idx === 1 && bbAssetUrl === url)) texLoaded[idx] = 1;
        };
        img.src = url;
      }
      return tex;
    }

    function mkT(w, h) {
      var tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, useHalf ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, useHalf ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && useHalf) {
        useHalf = false;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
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

    function shaderKeyFor(chunk) {
      return (chunk ? String(chunk).slice(0, 64) + ':' + String(chunk).length : 'default') + '|' + (ecoQuality ? 'eco' : 'hi');
    }

    function pollReady() {
      if (contextLost) return false;
      if (pendingInit) {
        try {
          var jS = finishLink(pendingInit.s);
          var jB = finishLink(pendingInit.b);
          var jBl = finishLink(pendingInit.bl);
          var jC = finishLink(pendingInit.c);
          if (jS && jB && jBl && jC) {
            pS = jS; pB = jB; pBl = jBl; pC = jC;
            uS = bindSceneUniforms(pS);
            programCache[pendingInit.key] = { prog: pS, uS: uS };
            uB = { uScene: gl.getUniformLocation(pB, 'uScene') };
            uBl = { uTex: gl.getUniformLocation(pBl, 'uTex'), uDir: gl.getUniformLocation(pBl, 'uDir') };
            uC = {
              uScene: gl.getUniformLocation(pC, 'uScene'), uBloom: gl.getUniformLocation(pC, 'uBloom'),
              uTexel: gl.getUniformLocation(pC, 'uTexel'),
              uFever: gl.getUniformLocation(pC, 'uFever'), uShockwave: gl.getUniformLocation(pC, 'uShockwave'),
              uSlowMo: gl.getUniformLocation(pC, 'uSlowMo')
            };
            pendingInit = null;
            shadersReady = true;
          }
        } catch (e) {
          console.warn('Shader init failed:', e);
          pendingInit = null;
        }
      }
      if (pendingSwap) {
        try {
          var nextP = finishLink(pendingSwap);
          if (nextP) {
            pS = nextP;
            uS = bindSceneUniforms(pS);
            if (pendingSwapKey) programCache[pendingSwapKey] = { prog: pS, uS: uS };
            pendingSwap = null;
            pendingSwapKey = null;
            shadersReady = true;
          }
        } catch (e) {
          console.warn('setTableShader failed:', e);
          pendingSwap = null;
          pendingSwapKey = null;
          shadersReady = !!pS;
        }
      }
      return shadersReady;
    }

    function initGL() {
      programCache = Object.create(null);
      texCache = Object.create(null);
      useHalf = !isSoftware && Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      vao = gl.createVertexArray();
      shadersReady = false;
      var initKey = shaderKeyFor(activeTableChunk);
      var sceneSrc = (activeTableChunk && Shaders.buildSceneShader) ? Shaders.buildSceneShader(activeTableChunk, ecoQuality) : Shaders.FRAG_SCENE;
      pendingInit = {
        key: initKey,
        s: startLink(Shaders.VERT, sceneSrc),
        b: startLink(Shaders.VERT, Shaders.FRAG_BLOOM),
        bl: startLink(Shaders.VERT, Shaders.FRAG_BLUR),
        c: startLink(Shaders.VERT, Shaders.FRAG_COMP)
      };
      texLoaded = [0, 0];
      texPf = getCachedTex(pfAssetUrl, 0);
      texBb = getCachedTex(bbAssetUrl, 1);
      tScene = null; tA = null; tB = null;
      rebuild();
      if (!kParallel) pollReady();
    }

    initGL();
    if (canvas && canvas.addEventListener) {
      canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); contextLost = true; }, false);
      canvas.addEventListener('webglcontextrestored', function () {
        contextLost = false;
        ecoQuality = true;
        scale = 0.85;
        initGL();
        resize(lastW, lastH);
      }, false);
    }

    function resize(w, h) {
      lastW = w; lastH = h;
      var isLandscape = w > h;
      var maxDpr = isSoftware ? 1.25 : (ecoQuality ? 1.85 : (isLandscape ? 2.0 : 2.5));
      var dpr = Math.min(maxDpr, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      var rw = Math.max(160, Math.round(w * dpr));
      var rh = Math.max(120, Math.round(h * dpr));
      var maxPx = isSoftware ? 480000 : (ecoQuality ? 1150000 : 1800000);
      if (rw * rh > maxPx) {
        var k = Math.sqrt(maxPx / (rw * rh));
        rw = Math.max(160, Math.round(rw * k));
        rh = Math.max(120, Math.round(rh * k));
      }
      outW = rw; outH = rh;
      // ★同一サイズ時の canvas.width 再代入は WebGL バッファを真っ黒にクリアしてしまうため必ず差分チェック！
      if (canvas.width !== outW || canvas.height !== outH) {
        canvas.width = outW;
        canvas.height = outH;
      }
      rebuild();
    }

    function render(rs, dt) {
      var cam = calcCamera(outW, outH, rs);
      if (contextLost || !tScene || !pollReady() || !pS) return cam;

      var nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      var realDt = lastRenderTs > 0 ? Math.max(0.001, (nowMs - lastRenderTs) / 1000) : dt;
      lastRenderTs = nowMs;
      if (realDt > 0 && realDt < 1.5) {
        drsCooldown = Math.max(0, drsCooldown - Math.min(realDt, 0.1));
        if (drsCooldown <= 0 && realDt > 0.055) {
          slowStreak++;
          if (slowStreak >= 6) {
            slowStreak = 0;
            if (!ecoQuality) {
              ecoQuality = true;
              drsCooldown = 5.0;
              resize(lastW, lastH);
            } else if (scale > 0.90) {
              scale = Math.max(0.90, scale - 0.05);
              drsCooldown = 5.0;
              rebuild();
            }
          }
        } else {
          slowStreak = 0;
        }
        dtSum += Math.min(realDt, 0.1); dtCount++;
        if (dtCount >= 24) {
          var avg = dtSum / dtCount; dtSum = 0; dtCount = 0;
          if (drsCooldown <= 0 && avg > 0.032 && scale > 0.90) { scale = Math.max(0.90, scale - 0.04); drsCooldown = 4.0; rebuild(); }
          else if (avg < 0.0155 && scale < 1.0 && drsCooldown <= 0) { scale = Math.min(1.0, scale + 0.04); drsCooldown = 4.0; rebuild(); }
        }
      }

      ballBuf.fill(0); ballVelBuf.fill(0);
      for (var i = 0; i < Math.min(6, rs.balls.length); i++) {
        ballBuf[i * 4] = rs.balls[i].x; ballBuf[i * 4 + 1] = rs.balls[i].z;
        ballBuf[i * 4 + 2] = 1.0; ballBuf[i * 4 + 3] = rs.balls[i].elev || 0;
        ballVelBuf[i * 2] = rs.balls[i].vx || 0; ballVelBuf[i * 2 + 1] = rs.balls[i].vz || 0;
      }
      bumperBuf.fill(0); bumperColBuf.fill(0);
      for (var j = 0; j < Math.min(6, rs.bumpers.length); j++) {
        var bp = rs.bumpers[j];
        bumperBuf[j * 4] = bp.x; bumperBuf[j * 4 + 1] = bp.z; bumperBuf[j * 4 + 2] = bp.r; bumperBuf[j * 4 + 3] = bp.flash || 0;
        bumperColBuf[j * 3] = bp.col[0]; bumperColBuf[j * 3 + 1] = bp.col[1]; bumperColBuf[j * 3 + 2] = bp.col[2];
      }
      var fArr = [rs.flippers.left, rs.flippers.right, rs.flippers.upper];
      for (var k = 0; k < 3; k++) {
        flipperBuf[k * 4] = fArr[k].px; flipperBuf[k * 4 + 1] = fArr[k].pz;
        flipperBuf[k * 4 + 2] = fArr[k].ang; flipperBuf[k * 4 + 3] = fArr[k].len;
      }

      var tb = rs.table || {};
      var pals = activePalettes && activePalettes.length ? activePalettes : THEME_PALETTES;
      var themeIdx = ((tb.cabinetTheme || 0) % pals.length + pals.length) % pals.length;
      var pal = pals[themeIdx];
      var ws = tb.workshop || {};
      var ct = tb.chanceTime || {};
      var dropMask = 0;
      if (tb.dropTargets) {
        for (var d = 0; d < tb.dropTargets.length; d++) if (tb.dropTargets[d].down) dropMask += (1 << d);
      }
      var magState = (tb.magnet && tb.magnet.holdTimer > 0) ? 2.0 : ((tb.magnet && tb.magnet.armed) ? 1.0 : 0.0);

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
      gl.uniform3fv(uS.uThemeColA, pal.a); gl.uniform3fv(uS.uThemeColB, pal.b); gl.uniform3fv(uS.uAccentCol, pal.acc);
      gl.uniform3fv(uS.uFrameCol, pal.frame); gl.uniform3fv(uS.uMetalCol, pal.metal); gl.uniform1f(uS.uThemeId, themeIdx);
      gl.uniform1f(uS.uBallSkin, rs.ballSkin || 0);
      gl.uniform4fv(uS.uBalls, ballBuf); gl.uniform2fv(uS.uBallVel, ballVelBuf);
      gl.uniform4fv(uS.uBumpers, bumperBuf);
      gl.uniform3fv(uS.uBumperCols, bumperColBuf); gl.uniform4fv(uS.uFlippers, flipperBuf);
      gl.uniform2f(uS.uSlingFlash, rs.slingshots[0] ? rs.slingshots[0].flash : 0, rs.slingshots[1] ? rs.slingshots[1].flash : 0);
      gl.uniform4f(uS.uSavePost, rs.savePost.x, rs.savePost.z, rs.savePost.active ? 1.0 : 0.0, rs.savePost.flash || 0);
      gl.uniform4f(uS.uMechA, tb.doors ? tb.doors.angle : 0, ws.seesawAngle || 0, ws.gearAngle || 0, tb.spinner ? tb.spinner.angle : 0);
      gl.uniform4f(uS.uMechB, ws.ballPos ? ws.ballPos.x : 0, ws.ballPos ? ws.ballPos.z : 0, (ws.phase && ws.phase !== 'idle' && ws.ballPos) ? 1.0 : 0.0, ws.altarNear ? 1.0 : 0.0);
      gl.uniform4f(uS.uMechC, dropMask, (tb.kickback && tb.kickback.lit) ? 1.0 : 0.0, (tb.lockHole && tb.lockHole.lit) ? 1.0 : 0.0, magState);
      gl.uniform4f(uS.uMechD, tb.crossRamp ? tb.crossRamp.flash : 0, (ct.spotlight && !(tb.treasureShelf && tb.treasureShelf.active)) ? ct.spotlight : 0, ct.focusX || -0.9, ct.focusZ || -6.8);
      gl.uniform4f(uS.uMechE, rs.clockHour || 0, typeof rs.giLevel === 'number' ? rs.giLevel : 1.0, rs.rolloverMask || 0, (rs.skillActive ? 1.0 : 0.0) + (rs.midnightActive ? 2.0 : 0.0) + (rs.wizardActive ? 4.0 : 0.0));
      gl.uniform4f(uS.uMechF, typeof rs.captiveZ === 'number' ? rs.captiveZ : 0.6, rs.captiveFlash || 0, rs.orreryAng || 0, rs.jewelMask || 0);
      var gt = tb.gate || {}; var bs = tb.boss || {}; var cn = tb.cannon || {}; var hu = tb.hurryUp || {};
      gl.uniform4f(uS.uActionA, gt.broken ? 0.0 : (gt.hp || 0), gt.flash || 0, bs.active ? (bs.hp / Math.max(1, bs.maxHp || 5)) : -1.0, bs.shieldAng || 0);
      gl.uniform4f(uS.uActionB, cn.active ? 1.0 : 0.0, cn.angle || -1.57, hu.active ? 1.0 : 0.0, bs.flash || 0);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texPf); gl.uniform1i(uS.uPlayfieldTex, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texBb); gl.uniform1i(uS.uBackboxTex, 3);
      gl.uniform2f(uS.uHasTex, texLoaded[0], texLoaded[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo); gl.viewport(0, 0, tA.w, tA.h);
      gl.useProgram(pB); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tScene.tex);
      gl.uniform1i(uB.uScene, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!ecoQuality) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, tB.fbo); gl.viewport(0, 0, tB.w, tB.h);
        gl.useProgram(pBl); gl.bindTexture(gl.TEXTURE_2D, tA.tex);
        gl.uniform1i(uBl.uTex, 0); gl.uniform2f(uBl.uDir, 1.0 / tA.w, 0.0); gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo); gl.viewport(0, 0, tA.w, tA.h);
        gl.bindTexture(gl.TEXTURE_2D, tB.tex); gl.uniform2f(uBl.uDir, 0.0, 1.0 / tA.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, outW, outH);
      gl.useProgram(pC);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tScene.tex); gl.uniform1i(uC.uScene, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tA.tex); gl.uniform1i(uC.uBloom, 1);
      gl.uniform2f(uC.uTexel, 1.0 / Math.max(1, tScene.w), 1.0 / Math.max(1, tScene.h));
      gl.uniform1f(uC.uFever, rs.fever || 0); gl.uniform1f(uC.uShockwave, rs.shockwave || 0); gl.uniform1f(uC.uSlowMo, rs.slowMo || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (texLoaded[0] === 1 && texLoaded[1] === 1) drawnFrames++;
      return cam;
    }

    function setQuality(eco) {
      ecoQuality = !!eco;
      scale = ecoQuality ? 0.92 : 1.0;
      drsCooldown = 3.0;
      resize(lastW, lastH);
    }

    function loadTableAssets(pfUrl, bbUrl) {
      pfAssetUrl = pfUrl || './assets/playfield_art.webp';
      bbAssetUrl = bbUrl || './assets/backbox_art.webp';
      if (contextLost) return;
      drawnFrames = 0;
      texLoaded = [0, 0];
      texPf = getCachedTex(pfAssetUrl, 0);
      texBb = getCachedTex(bbAssetUrl, 1);
    }

    function setThemePalettes(pals) {
      activePalettes = (Array.isArray(pals) && pals.length) ? pals : THEME_PALETTES;
    }

    function setTableShader(tableChunk) {
      if (contextLost || !Shaders || !Shaders.buildSceneShader) return false;
      activeTableChunk = tableChunk;
      drawnFrames = 0;
      drsCooldown = 2.5;
      var key = shaderKeyFor(tableChunk);
      if (pendingSwap && !pendingSwap.done) {
        try {
          if (pendingSwap.p) gl.deleteProgram(pendingSwap.p);
          if (pendingSwap.v) gl.deleteShader(pendingSwap.v);
          if (pendingSwap.f) gl.deleteShader(pendingSwap.f);
        } catch (_) {}
        pendingSwap = null;
        pendingSwapKey = null;
      }
      if (programCache[key]) {
        pS = programCache[key].prog;
        uS = programCache[key].uS;
        shadersReady = !pendingInit;
        return true;
      }
      var src = Shaders.buildSceneShader(tableChunk, ecoQuality);
      shadersReady = false;
      pendingSwapKey = key;
      pendingSwap = startLink(Shaders.VERT, src);
      if (!kParallel) pollReady();
      return true;
    }

    function getLoadProgress() {
      pollReady();
      var texP = (texLoaded[0] + texLoaded[1]) * 0.5;
      var shP = 1.0;
      if (pendingInit) {
        var doneC = (pendingInit.s.done ? 1 : 0) + (pendingInit.b.done ? 1 : 0) + (pendingInit.bl.done ? 1 : 0) + (pendingInit.c.done ? 1 : 0);
        shP = doneC * 0.25;
      } else if (pendingSwap) {
        shP = pendingSwap.done ? 1.0 : 0.0;
      }
      return Math.min(1.0, shP * 0.65 + texP * 0.35);
    }

    return {
      resize: resize, render: render,
      setQuality: setQuality,
      loadTableAssets: loadTableAssets,
      setThemePalettes: setThemePalettes,
      setTableShader: setTableShader,
      pollReady: pollReady,
      isReady: function () { return pollReady() && texLoaded[0] === 1 && texLoaded[1] === 1; },
      isArtReady: function () { return texLoaded[0] === 1 && texLoaded[1] === 1; },
      getDrawnFrames: function () { return drawnFrames; },
      resetDrawnFrames: function () { drawnFrames = 0; },
      getLoadProgress: getLoadProgress
    };
  }

  return { createRenderer: createRenderer, calcCamera: calcCamera };
}));
