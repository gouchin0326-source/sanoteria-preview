// HEX AURA v4 (M2) — WebGL2-First Volumetric Aurora + 3D Extruded Crystal Hex-Prism Planet Renderer
// Features:
//  - WebGL2 (GLSL ES 3.00) Volumetric Cosmic Aurora + Dive Warp + Blast Bloom backdrop (WebGL1 & Canvas2D fallback)
//  - 3D Orbital Dust Halo + Translucent glowing inner Planet Energy Core + rotating equatorial orbit rings
//  - True 3D EXTRUDED hexagonal crystal prisms (6 depth-sorted beveled side walls + faceted top jewel)
//  - Physical height scales with Gem Level (Lv1 -> Lv2 -> Lv3 -> ★4 towering golden crystal spire!)
//  - Towering 3D pentagonal Sealed/Abyss Core spires with rotating aura halos & Dive speedlines
//  - GLSL ES 1.00/3.00 reserved-word safe & adaptive DPR for 60fps mobile performance
(function (root) {
  'use strict';

  const Quat = root.HexMath.Quat;

  function createNebulaGL(glCanvas) {
    const glOpts = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
    let gl = glCanvas.getContext('webgl2', glOpts);
    let backend = 'webgl2';
    if (!gl) {
      gl = glCanvas.getContext('webgl', glOpts);
      backend = 'webgl1';
    }
    if (!gl) return null;

    const isGL2 = backend === 'webgl2';

    const vsSrc = isGL2 ? [
      '#version 300 es',
      'in vec2 aPos;',
      'out vec2 vUv;',
      'void main() {',
      '  vUv = aPos * 0.5 + 0.5;',
      '  gl_Position = vec4(aPos, 0.0, 1.0);',
      '}'
    ].join('\n') : [
      'attribute vec2 aPos;',
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = aPos * 0.5 + 0.5;',
      '  gl_Position = vec4(aPos, 0.0, 1.0);',
      '}'
    ].join('\n');

    const fsBody = [
      'uniform float uTime;',
      'uniform float uHue;',
      'uniform float uFever;',
      'uniform float uDive;',
      'uniform float uBlast;',
      'uniform float uAuroraBoost;',
      'uniform vec2 uAspect;',
      'uniform vec2 uDrift;',
      'vec3 hsl2rgb(float h, float s, float l) {',
      '  vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);',
      '  return l + s * (k - 0.5) * (1.0 - abs(2.0 * l - 1.0));',
      '}',
      'void main() {',
      '  vec2 p = (vUv - 0.5) * uAspect;',
      '  float r = length(p);',
      '  vec2 q = p * (2.35 + uDive * 0.55) + uDrift * 0.35;',
      '  float w1 = sin(q.x * 1.9 + uTime * 0.25) * cos(q.y * 1.7 - uTime * 0.19);',
      '  float w2 = sin((q.x + q.y) * 2.8 - uTime * 0.31) * 0.5;',
      '  float w3 = cos((q.x - q.y) * 3.4 + uTime * 0.22) * 0.35;',
      '  float ribA = exp(-abs(p.y * 1.65 + w1 * 0.42 + w2 * 0.22) * 3.7);',
      '  float ribB = exp(-abs(p.x * 1.45 - p.y * 0.85 + w3 * 0.48) * 4.4);',
      '  float mist = max(0.0, 0.55 + 0.45 * (w1 + w2 + w3));',
      '  float hBase = mix(uHue / 360.0, 0.115, uFever);',
      '  vec3 cDeep = mix(vec3(0.012, 0.020, 0.058), vec3(0.008, 0.042, 0.052), uDive * 0.7);',
      '  vec3 cNeb = hsl2rgb(hBase, 0.66, 0.19);',
      '  vec3 cAur = hsl2rgb(fract(hBase + 0.14), 0.90, 0.50);',
      '  vec3 cAur2 = hsl2rgb(fract(hBase - 0.12), 0.84, 0.42);',
      '  vec3 cGold = vec3(0.99, 0.78, 0.28);',
      '  vec3 col = mix(cDeep, cNeb, clamp(1.0 - r * 0.78, 0.0, 1.0) * (0.45 + 0.55 * mist));',
      '  float boost = clamp(uAuroraBoost, 0.75, 1.45);',
      '  col += mix(cAur, cGold, uFever) * ribA * (0.22 + 0.24 * uFever) * boost;',
      '  col += mix(cAur2, cGold, uFever * 0.6) * ribB * 0.14 * boost;',
      '  float coreGlow = exp(-r * r * (3.2 - uBlast * 1.1)) * (0.09 + 0.26 * uBlast + 0.10 * uDive);',
      '  col += mix(cAur, vec3(0.45, 0.96, 0.84), uDive * 0.65) * coreGlow;',
      '  col *= clamp(1.16 - r * 0.50, 0.22, 1.0);',
      isGL2 ? '  fragColor = vec4(col, 1.0);' : '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n');

    const fsSrc = isGL2
      ? '#version 300 es\nprecision mediump float;\nin vec2 vUv;\nout vec4 fragColor;\n' + fsBody
      : 'precision mediump float;\nvarying vec2 vUv;\n' + fsBody;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null; }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'aPos');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uHue = gl.getUniformLocation(prog, 'uHue');
    const uFever = gl.getUniformLocation(prog, 'uFever');
    const uDive = gl.getUniformLocation(prog, 'uDive');
    const uBlast = gl.getUniformLocation(prog, 'uBlast');
    const uAuroraBoost = gl.getUniformLocation(prog, 'uAuroraBoost');
    const uAspect = gl.getUniformLocation(prog, 'uAspect');
    const uDrift = gl.getUniformLocation(prog, 'uDrift');
    let driftX = 0, driftY = 0, contextLost = false;
    glCanvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); contextLost = true; });
    glCanvas.addEventListener('webglcontextrestored', function () { contextLost = false; });

    return {
      backend: backend,
      isLost: function () { return contextLost || gl.isContextLost(); },
      resize: function (w, h, scale) {
        glCanvas.width = Math.max(1, Math.round(w * scale));
        glCanvas.height = Math.max(1, Math.round(h * scale));
        if (!contextLost && !gl.isContextLost()) gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      },
      render: function (nowSec, hue, feverMix, vx, vy, diveBlend, blastPower, auroraBoost) {
        if (contextLost || gl.isContextLost()) return false;
        driftX += vx * 0.55; driftY += vy * 0.55;
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1f(uTime, nowSec);
        gl.uniform1f(uHue, hue);
        gl.uniform1f(uFever, feverMix);
        if (uDive) gl.uniform1f(uDive, diveBlend || 0);
        if (uBlast) gl.uniform1f(uBlast, blastPower || 0);
        if (uAuroraBoost) gl.uniform1f(uAuroraBoost, auroraBoost || 1.0);
        const asp = glCanvas.width / Math.max(1, glCanvas.height);
        gl.uniform2f(uAspect, asp >= 1 ? asp : 1, asp >= 1 ? 1 : 1 / asp);
        gl.uniform2f(uDrift, driftX, driftY);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return true;
      }
    };
  }

  function createRenderer(glCanvas, stageCanvas, game) {
    const ctx = stageCanvas.getContext('2d');
    const nebula = createNebulaGL(glCanvas);

    const bgStars = Array.from({ length: 190 }, function () {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      return {
        dir: [r * Math.cos(th), u, r * Math.sin(th)],
        size: 0.6 + Math.random() * 1.7,
        tw: Math.random() * Math.PI * 2,
        col: Math.random() < 0.35 ? '#bae6fd' : Math.random() < 0.65 ? '#f5d0fe' : '#fef3c7'
      };
    });

    // M2: 36 lightweight 3D orbital crystal dust motes (zero per-frame allocations)
    const orbitalDust = Array.from({ length: 36 }, function (_, idx) {
      return {
        ang: (idx / 36) * Math.PI * 2,
        speed: 0.14 + (idx % 5) * 0.055,
        radius: 1.24 + (idx % 7) * 0.06,
        tilt: ((idx % 9) - 4) * 0.14,
        size: 1.1 + (idx % 3) * 0.65,
        phase: idx * 0.73
      };
    });

    const shards = [], shockwaves = [], arcs = [], antipodeBeams = [], floatTexts = [], magicRings = [];
    let W = 1, H = 1, DPR = 1, qualityScale = 1.0, frameTimes = [], lang = 'ja';

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2) * qualityScale;
      W = window.innerWidth; H = window.innerHeight;
      stageCanvas.width = Math.max(1, Math.round(W * DPR));
      stageCanvas.height = Math.max(1, Math.round(H * DPR));
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (nebula) nebula.resize(W, H, Math.min(0.65, DPR * 0.5));
    }
    window.addEventListener('resize', resize);
    resize();

    function getCameraParams() {
      const b = game.state.insideBlend;
      const zoomKick = 1 + (game.state.blastZoom || 0) * 0.055;
      // Outside camera at z = 3.12 gives dramatic 3D perspective & room for extruded crystal spires!
      const camZ = 3.12 * (1 - b);
      const fovScale = Math.min(W, H) * (1.04 * (1 - b) + 0.74 * b) * zoomKick;
      return { camZ: camZ, fovScale: fovScale, b: b };
    }

    function projectPoint(v, camZ, fovScale) {
      const dz = camZ - v[2];
      if (dz <= 0.08) return null;
      const s = fovScale / dz;
      return [W * 0.5 + v[0] * s, H * 0.5 - v[1] * s, dz, s];
    }

    function pickCellAtScreen(sx, sy) {
      const cam = getCameraParams();
      const m = Quat.toMat3(game.state.q);
      const hitRadius = Math.max(54, Math.min(86, Math.min(W, H) * 0.16));
      let bestId = -1, bestDist = 9999;
      for (let i = 0; i < game.cells.length; i++) {
        const c = game.cells[i];
        if (c.kind !== 'gem') continue;
        const vn = Quat.applyMat3(m, c.n);
        if ((cam.b < 0.5 ? vn[2] : -vn[2]) < 0.14) continue;
        const topR = getCellTopRadius(c, cam.b);
        const p = projectPoint([vn[0] * topR, vn[1] * topR, vn[2] * topR], cam.camZ, cam.fovScale);
        if (!p) continue;
        const d = Math.hypot(p[0] - sx, p[1] - sy);
        if (d < bestDist) { bestDist = d; bestId = c.id; }
      }
      return bestDist < hitRadius ? bestId : -1;
    }

    function getCellTopRadius(c, insideBlend) {
      const dir = insideBlend < 0.5 ? 1 : -1;
      if (c.kind === 'empty') return 0.96;
      if (c.kind === 'core') return 1.0 + dir * 0.145;
      if (c.kind === 'abyss') return 1.0 + dir * 0.055;
      // Physical 3D prism height scales dramatically with Gem Level + lift!
      const lvH = c.lv >= 4 ? 0.165 : (c.lv === 3 ? 0.125 : (c.lv === 2 ? 0.085 : 0.048));
      return 1.0 + dir * ((lvH * (0.45 + 0.55 * c.popAnim)) + c.lift * 0.045);
    }

    function spawnShards(cell, colObj, extra, gold) {
      const count = extra ? 4 : 2;
      const m = Quat.toMat3(game.state.q);
      const wn = Quat.applyMat3(m, cell.n);
      const dirOut = game.state.insideBlend > 0.5 ? -1 : 1;
      for (let i = 0; i < count; i++) {
        const sp = (extra ? 0.048 : 0.028) + Math.random() * 0.025;
        shards.push({
          pos: [wn[0] * 1.06, wn[1] * 1.06, wn[2] * 1.06],
          vel: [
            wn[0] * dirOut * sp + (Math.random() - 0.5) * 0.026,
            wn[1] * dirOut * sp + (Math.random() - 0.5) * 0.026,
            wn[2] * dirOut * sp + (Math.random() - 0.5) * 0.026
          ],
          rot: Math.random() * 6.283,
          vrot: (Math.random() - 0.5) * 0.28,
          size: 0.032 + Math.random() * 0.024,
          color: gold ? '#fef08a' : (i === 0 ? colObj.light : colObj.hex),
          life: 1.0,
          decay: 0.018 + Math.random() * 0.014
        });
      }
    }

    function ingestEvents(evList) {
      let bestMergeEv = null;
      for (let i = 0; i < evList.length; i++) {
        const ev = evList[i];
        if (ev.type === 'reset') {
          shards.length = 0; shockwaves.length = 0; arcs.length = 0; antipodeBeams.length = 0; floatTexts.length = 0; magicRings.length = 0;
        } else if (ev.type === 'merge') {
          const cc = game.COLORS[ev.color] || game.COLORS[1];
          arcs.push({ a: ev.from, b: ev.to, color: ev.lv >= 4 ? '#fef08a' : cc.light, life: 1.0, thick: ev.lv >= 3 });
          if (ev.lv >= 3) {
            shockwaves.push({ n: ev.to, radius: 0.04, maxRadius: ev.lv === 4 ? 0.85 : 0.46, color: '#fde047', life: 1.0, width: ev.lv === 4 ? 4.2 : 2.4 });
            if (!bestMergeEv || ev.lv > bestMergeEv.lv) bestMergeEv = ev;
          }
        } else if (ev.type === 'magnet') {
          arcs.push({ a: ev.from, b: ev.to, color: '#fde047', life: 1.0, thick: true });
        } else if (ev.type === 'telegraph') {
          const cc = game.COLORS[ev.color] || game.COLORS[1];
          arcs.push({ a: ev.from, b: ev.to, color: cc.light, life: 1.0, thick: true });
        } else if (ev.type === 'fever') {
          floatTexts.push({
            n: ev.n,
            text: lang === 'ja' ? 'AURORA FEVER!! 回すだけで粉砕!' : 'AURORA FEVER!! SPIN TO SMASH!',
            color: '#fde047', life: 1.7, maxLife: 1.7, big: true, offsetY: -18
          });
        } else if (ev.type === 'wave') {
          const colObj = game.COLORS[ev.color] || game.COLORS[1];
          const brokeCore = ev.brokenCores.length > 0;
          shockwaves.push({
            n: ev.centroid,
            radius: 0.05,
            maxRadius: ev.isSupernova ? 1.55 : (ev.powerLv >= 3 || brokeCore ? 1.12 : 0.65),
            color: ev.isSupernova || brokeCore ? '#fef08a' : colObj.light,
            life: 1.0,
            width: ev.isSupernova ? 6.0 : (ev.powerLv >= 3 ? 4.2 : 2.6)
          });
          if (ev.isSupernova || ev.powerLv >= 3 || brokeCore) {
            magicRings.push({ n: ev.centroid, angle: Math.random() * Math.PI, life: 1.0, color: '#fde68a' });
          }
          if (ev.antipodePair) {
            antipodeBeams.push({ a: game.cells[ev.antipodePair[0]].n, b: game.cells[ev.antipodePair[1]].n, life: 1.0, isNova: ev.isSupernova });
            floatTexts.push({
              n: ev.centroid,
              text: ev.isSuperPa
                ? (lang === 'ja' ? '✦ SUPER パー大解放!!' : '✦ SUPER BLAST!!')
                : (ev.isSupernova
                  ? (lang === 'ja' ? '⚔ 超新星スラッシュ!!' : '⚔ SUPERNOVA SLASH!!')
                  : (lang === 'ja' ? '⚡ 極軸共鳴・対蹠貫通!!' : '⚡ ANTIPODE RESONANCE!!')),
              color: ev.isSupernova ? '#fef08a' : '#7ef3ff', life: 1.55, maxLife: 1.55, big: true, offsetY: -34
            });
          }
          if (ev.diveCritHit) {
            floatTexts.push({
              n: ev.centroid,
              text: lang === 'ja' ? '✦ ダイブ貫通 CRIT ×1.5!' : '✦ DIVE CRIT ×1.5!',
              color: '#34d399', life: 1.4, maxLife: 1.4, big: true, offsetY: -54
            });
          }
          for (let j = 0; j < ev.clearedIds.length; j++) {
            spawnShards(game.cells[ev.clearedIds[j]], colObj, ev.isSupernova || ev.powerLv >= 3, ev.isSupernova);
            if (j > 0 && j < 14) arcs.push({ a: game.cells[ev.clearedIds[j - 1]].n, b: game.cells[ev.clearedIds[j]].n, color: colObj.light, life: 1.0 });
          }
          for (let j = 0; j < ev.brokenCores.length; j++) {
            const coreCell = game.cells[ev.brokenCores[j]];
            spawnShards(coreCell, colObj, true, true);
            floatTexts.push({
              n: coreCell.n,
              text: lang === 'ja' ? '★ コア解放!' : '★ CORE BROKEN!',
              color: '#f5d0fe', life: 1.35, maxLife: 1.35, big: true, offsetY: -18
            });
          }
          const lbl = ev.waveIndex > 1
            ? `${ev.waveIndex} CHAIN! +${ev.points}`
            : (ev.combo >= 3 ? `${ev.combo} COMBO +${ev.points}` : `+${ev.points}`);
          floatTexts.push({
            n: ev.centroid, text: lbl,
            color: ev.waveIndex >= 2 || ev.isSupernova ? '#fde047' : '#ffffff',
            life: 1.1, maxLife: 1.1, big: ev.waveIndex >= 2 || ev.powerLv >= 3, offsetY: 0
          });
          if (ev.timeBonus > 0) {
            floatTexts.push({ n: ev.centroid, text: `+${ev.timeBonus.toFixed(1)}s`, color: '#7ef3ff', life: 1.15, maxLife: 1.15, big: false, offsetY: 22 });
          }
        } else if (ev.type === 'coreShielded') {
          shockwaves.push({ n: ev.n, radius: 0.04, maxRadius: 0.36, color: '#67e8f9', life: 1.0, width: 3.0 });
          floatTexts.push({
            n: ev.n,
            text: lang === 'ja' ? '🛡 裏コア！内側にダイブ!' : '🛡 INNER CORE! DIVE IN!',
            color: '#67e8f9', life: 1.45, maxLife: 1.45, big: true, offsetY: -22
          });
        } else if (ev.type === 'auraRescue') {
          shockwaves.push({ n: ev.n, radius: 0.04, maxRadius: 0.42, color: '#fde047', life: 1.0, width: 3.0 });
          floatTexts.push({
            n: ev.n,
            text: lang === 'ja' ? '✦ オーラ共鳴チャージ!' : '✦ AURA SURGE!',
            color: '#fde047', life: 1.35, maxLife: 1.35, big: false, offsetY: -16
          });
        }
      }
      if (bestMergeEv) {
        floatTexts.push({
          n: bestMergeEv.to,
          text: bestMergeEv.lv === 4 ? (lang === 'ja' ? '★ 超新星 誕生!' : '★ SUPERNOVA!') : `Lv${bestMergeEv.lv} MERGE!`,
          color: '#fde047',
          life: 1.05, maxLife: 1.05, big: bestMergeEv.lv === 4, offsetY: -8
        });
      }
    }

    function drawStar(cx, cy, spikes, outerR, innerR, rot, color) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR, a = (i * Math.PI) / spikes;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.restore();
    }

    function drawMagicSigil(cx, cy, r, rot, color, alpha) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
      ctx.globalAlpha = Math.max(0, alpha); ctx.strokeStyle = color; ctx.lineWidth = 1.8;
      ctx.shadowColor = color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, 6.283); ctx.stroke();
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 + (k * Math.PI) / 3;
          const x = Math.cos(a) * r * 0.96, y = Math.sin(a) * r * 0.96;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.stroke();
      }
      ctx.restore();
    }

    // Draw the luminous 3D Planet Inner Energy Core & Fresnel Glass Shell (visible through empty hexes & rim!)
    function drawInnerPlanetCore(cam, feverMix, occupancy, nowMs) {
      if (cam.b > 0.85) return;
      const alphaScale = 1 - cam.b;
      const sphereR = cam.fovScale / Math.sqrt(Math.max(0.35, cam.camZ * cam.camZ - 0.94));
      const cx = W * 0.5, cy = H * 0.5;
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.004);

      ctx.save();
      ctx.globalAlpha = alphaScale;

      // 1) Outer atmospheric Fresnel glow halo
      const halo = ctx.createRadialGradient(cx, cy, sphereR * 0.80, cx, cy, sphereR * 1.32);
      halo.addColorStop(0, 'rgba(56,189,248,0)');
      halo.addColorStop(0.72, feverMix ? 'rgba(251,191,36,0.34)' : (occupancy > 0.80 ? 'rgba(244,63,94,0.30)' : 'rgba(56,189,248,0.20)'));
      halo.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, sphereR * 1.32, 0, 6.283); ctx.fill();

      // 2) Deep 3D shaded dark glass sphere body (3D off-center lighting makes it unmistakably spherical!)
      const bodyGrad = ctx.createRadialGradient(
        cx - sphereR * 0.32, cy - sphereR * 0.34, sphereR * 0.06,
        cx, cy, sphereR * 0.98
      );
      if (feverMix) {
        bodyGrad.addColorStop(0, 'rgba(92, 54, 18, 0.88)');
        bodyGrad.addColorStop(0.55, 'rgba(26, 16, 48, 0.94)');
        bodyGrad.addColorStop(0.88, 'rgba(10, 8, 26, 0.98)');
        bodyGrad.addColorStop(1, 'rgba(253, 224, 71, 0.55)');
      } else {
        bodyGrad.addColorStop(0, 'rgba(28, 56, 108, 0.82)');
        bodyGrad.addColorStop(0.50, 'rgba(10, 18, 44, 0.92)');
        bodyGrad.addColorStop(0.88, 'rgba(4, 7, 20, 0.97)');
        bodyGrad.addColorStop(1, 'rgba(56, 189, 248, 0.42)');
      }
      ctx.fillStyle = bodyGrad;
      ctx.beginPath(); ctx.arc(cx, cy, sphereR * 0.97, 0, 6.283); ctx.fill();

      // 3) Glowing Inner Reactor Core shining softly from the center of the crystal planet
      const coreR = sphereR * (0.34 + pulse * 0.04);
      const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coreR);
      coreGrad.addColorStop(0, feverMix ? 'rgba(254, 240, 138, 0.55)' : 'rgba(125, 211, 252, 0.36)');
      coreGrad.addColorStop(0.55, feverMix ? 'rgba(245, 158, 11, 0.16)' : 'rgba(99, 102, 241, 0.14)');
      coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath(); ctx.arc(cx, cy, coreR, 0, 6.283); ctx.fill();

      // 4) Crisp 3D rim light edge around planet silhouette (tinted per planet!)
      ctx.strokeStyle = feverMix ? 'rgba(253,224,71,0.58)' : (game.state.planetRingColor || 'rgba(125,211,252,0.34)');
      ctx.globalAlpha = alphaScale * (feverMix ? 0.65 : 0.42);
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(cx, cy, sphereR * 0.97, 0, 6.283); ctx.stroke();

      ctx.restore();
    }

    // Draw a subtle tilted 3D planetary orbital ring for strong depth parallax (color-coded per planet!)
    function drawOrbitalRing(cam, m, feverMix, frontHalf) {
      if (cam.b > 0.7) return;
      ctx.save();
      ctx.globalAlpha = (1 - cam.b) * (frontHalf ? 0.36 : 0.15);
      ctx.strokeStyle = feverMix ? '#fde047' : (game.state.planetRingColor || '#38bdf8');
      ctx.lineWidth = frontHalf ? 1.9 : 1.1;
      ctx.beginPath();
      let started = false;
      const steps = 64;
      const ringR = 1.32;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * 6.283185;
        const rx = Math.cos(a) * ringR;
        const ry = Math.sin(a) * ringR * 0.36;
        const rz = Math.sin(a) * ringR * 0.93;
        const v = Quat.applyMat3(m, [rx, ry, rz]);
        const isFront = v[2] >= 0;
        if (isFront !== frontHalf) { started = false; continue; }
        const pr = projectPoint(v, cam.camZ, cam.fovScale);
        if (!pr) { started = false; continue; }
        if (!started) { ctx.moveTo(pr[0], pr[1]); started = true; } else ctx.lineTo(pr[0], pr[1]);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Compute smooth spherical slide offset in local sphere space (ease-out cubic)
    function getSlideOffset(c) {
      if (!c.slideFrom || c.slideT >= 1) return null;
      const u = 1 - Math.pow(1 - c.slideT, 3);
      const ix = c.slideFrom[0] + (c.n[0] - c.slideFrom[0]) * u;
      const iy = c.slideFrom[1] + (c.n[1] - c.slideFrom[1]) * u;
      const iz = c.slideFrom[2] + (c.n[2] - c.slideFrom[2]) * u;
      const il = Math.hypot(ix, iy, iz) || 1;
      return [ix / il - c.n[0], iy / il - c.n[1], iz / il - c.n[2]];
    }

    // Draw a single 3D Extruded Hexagonal/Pentagonal Crystal Prism (base on sphere -> raised top jewel + lit side walls!)
    function drawExtrudedCrystal(c, vn, baseR, topR, cam, m, fillRgb, sideRgb, alpha, borderCol, borderW, isStarCore, isAbyss, pulse, nowMs, ndotl, spec, inAim) {
      const nPts = c.outerPts.length;
      const base2d = [];
      const top2d = [];
      const top3d = [];
      const slOff = getSlideOffset(c);
      for (let i = 0; i < nPts; i++) {
        let px = c.outerPts[i][0], py = c.outerPts[i][1], pz = c.outerPts[i][2];
        if (slOff) {
          px += slOff[0]; py += slOff[1]; pz += slOff[2];
          const pl = Math.hypot(px, py, pz) || 1;
          px /= pl; py /= pl; pz /= pl;
        }
        const vp = Quat.applyMat3(m, [px, py, pz]);
        const pb = projectPoint([vp[0] * baseR, vp[1] * baseR, vp[2] * baseR], cam.camZ, cam.fovScale);
        const pt = projectPoint([vp[0] * topR, vp[1] * topR, vp[2] * topR], cam.camZ, cam.fovScale);
        if (!pb || !pt) return null;
        base2d.push(pb);
        top2d.push(pt);
        top3d.push(vp);
      }

      // 1) Draw 3D Extruded Side Walls (beveled prism thickness — gives unmistakable real 3D depth!)
      if (Math.abs(topR - baseR) > 0.015) {
        const sideShadeBase = [0.68, 0.56, 0.44, 0.52, 0.74, 0.84];
        for (let i = 0; i < nPts; i++) {
          const j = (i + 1) % nPts;
          const b0 = base2d[i], b1 = base2d[j], t1 = top2d[j], t0 = top2d[i];
          // Screen-space cross product check so we only draw visible outward side faces
          const ex = b1[0] - b0[0], ey = b1[1] - b0[1];
          const hx = t0[0] - b0[0], hy = t0[1] - b0[1];
          const cross = ex * hy - ey * hx;
          if (cam.b < 0.5 && cross > 0) continue;
          const shade = sideShadeBase[i % sideShadeBase.length];
          ctx.beginPath();
          ctx.moveTo(b0[0], b0[1]);
          ctx.lineTo(b1[0], b1[1]);
          ctx.lineTo(t1[0], t1[1]);
          ctx.lineTo(t0[0], t0[1]);
          ctx.closePath();
          ctx.fillStyle = `rgba(${Math.round(sideRgb[0] * shade)},${Math.round(sideRgb[1] * shade)},${Math.round(sideRgb[2] * shade)},${(alpha * 0.96).toFixed(2)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(255,255,255,${(0.14 * alpha).toFixed(2)})`;
          ctx.lineWidth = 0.65;
          ctx.stroke();
        }
      }

      // 2) Draw Raised Top Crystal Face
      ctx.beginPath();
      ctx.moveTo(top2d[0][0], top2d[0][1]);
      for (let i = 1; i < nPts; i++) ctx.lineTo(top2d[i][0], top2d[i][1]);
      ctx.closePath();
      ctx.fillStyle = `rgba(${fillRgb[0]},${fillRgb[1]},${fillRgb[2]},${alpha.toFixed(3)})`;
      ctx.fill();

      // 3) Cut-Gem Crown Facets (inner table polygon + upper specular catchlight)
      if (!isAbyss) {
        const inner2d = [];
        const tableR = topR + (cam.b < 0.5 ? 0.012 : -0.012);
        for (let i = 0; i < c.innerPts.length; i++) {
          let px = c.innerPts[i][0], py = c.innerPts[i][1], pz = c.innerPts[i][2];
          if (slOff) {
            px += slOff[0]; py += slOff[1]; pz += slOff[2];
            const pl = Math.hypot(px, py, pz) || 1;
            px /= pl; py /= pl; pz /= pl;
          }
          const vp = Quat.applyMat3(m, [px, py, pz]);
          const pr = projectPoint([vp[0] * tableR, vp[1] * tableR, vp[2] * tableR], cam.camZ, cam.fovScale);
          if (pr) inner2d.push(pr);
        }
        if (inner2d.length === nPts) {
          // Bright top-left crown bevel facet for crisp 3D gem sparkle
          ctx.beginPath();
          ctx.moveTo(top2d[0][0], top2d[0][1]);
          ctx.lineTo(top2d[1][0], top2d[1][1]);
          ctx.lineTo(inner2d[1][0], inner2d[1][1]);
          ctx.lineTo(inner2d[0][0], inner2d[0][1]);
          ctx.closePath();
          ctx.fillStyle = `rgba(255,255,255,${(0.16 + spec * 0.45).toFixed(2)})`;
          ctx.fill();

          // Inner crystal table
          ctx.beginPath();
          ctx.moveTo(inner2d[0][0], inner2d[0][1]);
          for (let i = 1; i < nPts; i++) ctx.lineTo(inner2d[i][0], inner2d[i][1]);
          ctx.closePath();
          ctx.fillStyle = `rgba(255,255,255,${(0.11 + spec * 0.36 + (inAim ? 0.16 : 0)).toFixed(2)})`;
          ctx.fill();
        }
      }

      // 4) Crisp Neon Rim Border on top face
      ctx.beginPath();
      ctx.moveTo(top2d[0][0], top2d[0][1]);
      for (let i = 1; i < nPts; i++) ctx.lineTo(top2d[i][0], top2d[i][1]);
      ctx.closePath();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = borderW;
      ctx.stroke();

      return top2d;
    }

    function render(dt, nowMs) {
      frameTimes.push(dt);
      if (frameTimes.length >= 45) {
        let sum = 0; for (let i = 0; i < frameTimes.length; i++) sum += frameTimes[i];
        const avg = sum / frameTimes.length; frameTimes.length = 0;
        if (avg > 0.025 && qualityScale > 0.72) { qualityScale = Math.max(0.7, qualityScale - 0.12); resize(); }
      }

      const st = game.state;
      const cam = getCameraParams();
      const m = Quat.toMat3(st.q);
      const feverMix = st.feverTimer > 0 ? 1 : 0;

      if (nebula && nebula.render(nowMs * 0.001, st.nebulaHue, feverMix, st.velX, st.velY, st.insideBlend, st.blastLightPower, st.planetAuroraBoost)) {
        ctx.clearRect(0, 0, W, H);
      } else {
        const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
        grad.addColorStop(0, feverMix ? '#2c1840' : `hsla(${st.nebulaHue}, 58%, 14%, 1)`);
        grad.addColorStop(1, '#04060f');
        ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      }

      ctx.save();
      if (st.camShake > 0.01) ctx.translate((Math.random() - 0.5) * st.camShake * 8, (Math.random() - 0.5) * st.camShake * 8);

      // 1) Parallax 3D Starfield + M2 3D Orbital Crystal Dust Halo
      const starFov = Math.min(W, H) * 0.78;
      for (let i = 0; i < bgStars.length; i++) {
        const bs = bgStars[i], v = Quat.applyMat3(m, bs.dir);
        if (v[2] > -0.1) continue;
        const sc = starFov / (-v[2] + 0.15);
        ctx.globalAlpha = 0.28 + 0.44 * Math.sin(nowMs * 0.002 + bs.tw);
        ctx.fillStyle = bs.col;
        ctx.beginPath(); ctx.arc(W * 0.5 + v[0] * sc, H * 0.5 - v[1] * sc, bs.size, 0, 6.283); ctx.fill();
      }
      const dustCol = feverMix ? '#fef08a' : (st.planetCoreTint || '#7dd3fc');
      ctx.fillStyle = dustCol;
      const tSec = nowMs * 0.001;
      for (let i = 0; i < orbitalDust.length; i++) {
        const d = orbitalDust[i];
        const th = d.ang + tSec * d.speed;
        const dx = Math.cos(th) * d.radius;
        const dz0 = Math.sin(th) * d.radius;
        const dy = Math.sin(th * 1.5 + d.phase) * d.tilt;
        const wv = Quat.applyMat3(m, [dx, dy, dz0]);
        const pr = projectPoint(wv, cam.camZ, cam.fovScale);
        if (!pr) continue;
        const tw = 0.24 + 0.48 * (0.5 + 0.5 * Math.sin(tSec * 2.6 + d.phase));
        ctx.globalAlpha = tw * (cam.b < 0.5 ? 0.85 : 0.55);
        ctx.beginPath(); ctx.arc(pr[0], pr[1], d.size * (pr[3] / 360), 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 2) Back half of orbital ring + 3D Shaded Translucent Planet Body & Inner Glowing Core
      drawOrbitalRing(cam, m, feverMix, false);
      drawInnerPlanetCore(cam, feverMix, st.occupancy, nowMs);

      // 3) Sort & Render all 162 Extruded 3D Crystal Cells (back-to-front painter sort)
      const aimSet = new Set(st.aimGroup);
      const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.01);
      const chargeP = st.charging ? Math.min(1, st.chargeTime / 0.26) : 0;
      const blastW = Quat.applyMat3(m, st.blastLightPos);

      const list = [];
      for (let i = 0; i < game.cells.length; i++) {
        const c = game.cells[i], vn = Quat.applyMat3(m, c.n);
        const facing = cam.b < 0.5 ? vn[2] : -vn[2];
        // Slight horizon wrap (-0.16) when outside so extruded spires visibly poke out around the planet rim!
        if (cam.b >= 0.5 && facing < 0.02) continue;
        if (cam.b < 0.5 && facing < -0.16) continue;
        list.push({ c: c, vn: vn, facing: facing, depth: cam.camZ - vn[2] });
      }
      list.sort(function (a, b2) { return b2.depth - a.depth; });
      const lx = -0.45, ly = 0.62, lz = cam.b < 0.5 ? 0.64 : -0.64;

      for (let idx = 0; idx < list.length; idx++) {
        const item = list[idx], c = item.c, vn = item.vn, facing = item.facing;
        const inAim = aimSet.has(c.id);
        const rimFade = cam.b < 0.5 ? Math.max(0.25, Math.min(1, (facing + 0.18) * 2.8)) : 1.0;

        if (c.kind === 'empty') {
          if (facing < 0.02) continue;
          const pts2d = [];
          let ok = true;
          for (let i = 0; i < c.outerPts.length; i++) {
            const vp = Quat.applyMat3(m, c.outerPts[i]);
            const pr = projectPoint([vp[0] * 0.97, vp[1] * 0.97, vp[2] * 0.97], cam.camZ, cam.fovScale);
            if (!pr) { ok = false; break; }
            pts2d.push(pr);
          }
          if (!ok) continue;
          ctx.beginPath();
          ctx.moveTo(pts2d[0][0], pts2d[0][1]);
          for (let i = 1; i < pts2d.length; i++) ctx.lineTo(pts2d[i][0], pts2d[i][1]);
          ctx.closePath();
          ctx.fillStyle = c.isPent ? 'rgba(99,102,241,0.14)' : 'rgba(10,18,40,0.18)';
          ctx.strokeStyle = c.isPent ? 'rgba(196,181,253,0.28)' : `rgba(125,211,252,${(0.10 + facing * 0.14).toFixed(2)})`;
          ctx.lineWidth = 0.85;
          ctx.fill(); ctx.stroke();
          continue;
        }

        const baseR = 0.985;
        const topR = getCellTopRadius(c, cam.b);
        const ndotl = Math.max(0, vn[0] * lx + vn[1] * ly + vn[2] * lz);
        const spec = Math.pow(ndotl, 4.2) * 0.62;

        // A) Towering 3D Sealed / Abyss / Inner-Shell Core Spire
        if (c.kind === 'core') {
          const isShieldedOuter = c.innerOnly && cam.b < 0.5;
          const isExposedInner = c.innerOnly && cam.b >= 0.5;
          let coreRgb, sideRgb, borderCol;
          if (isShieldedOuter) {
            coreRgb = [56 + Math.round(pulse * 40), 182 + Math.round(pulse * 48), 238];
            sideRgb = [38, 74, 148];
            borderCol = '#67e8f9';
          } else if (isExposedInner) {
            coreRgb = [42 + Math.round(pulse * 50), 230, 155 + Math.round(pulse * 55)];
            sideRgb = [16, 132, 96];
            borderCol = '#fef08a';
          } else if (c.isAbyssCore) {
            coreRgb = [170 + Math.round(pulse * 65), 24, 115 + Math.round(pulse * 55)];
            sideRgb = [110, 12, 72];
            borderCol = '#fda4af';
          } else {
            coreRgb = [250, 210 + Math.round(pulse * 35), 90 + Math.round(pulse * 65)];
            sideRgb = [180, 115, 245];
            borderCol = '#ffffff';
          }
          const top2d = drawExtrudedCrystal(
            c, vn, baseR, topR + pulse * 0.015, cam, m,
            coreRgb, sideRgb, (isShieldedOuter ? 0.78 : 0.96) * rimFade,
            borderCol, isExposedInner ? 3.0 : 2.5,
            true, false, pulse, nowMs, ndotl, spec, false
          );
          if (top2d && facing > 0.06) {
            const c2 = projectPoint([vn[0] * (topR + 0.02), vn[1] * (topR + 0.02), vn[2] * (topR + 0.02)], cam.camZ, cam.fovScale);
            if (c2) {
              const rStar = Math.max(6, Math.hypot(top2d[0][0] - c2[0], top2d[0][1] - c2[1]) * 0.56);
              if (isShieldedOuter) {
                // Phase-shield ring signaling "Dive Inside to break!"
                ctx.save();
                ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 1.8; ctx.setLineDash([4, 3]);
                ctx.beginPath(); ctx.arc(c2[0], c2[1], rStar * 1.15, 0, 6.283); ctx.stroke();
                ctx.setLineDash([]);
                ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillStyle = '#082f49';
                ctx.fillText(lang === 'ja' ? '裏' : 'IN', c2[0], c2[1] + 0.5);
                ctx.restore();
              } else {
                drawStar(c2[0], c2[1], 5, rStar, rStar * 0.44, nowMs * 0.0028 + c.id, isExposedInner ? '#fef08a' : (c.isAbyssCore ? '#ffe4e6' : '#ffffff'));
                if (c.hp > 1 || isExposedInner) {
                  ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                  ctx.fillStyle = '#0f172a';
                  ctx.fillText(c.hp > 1 ? String(c.hp) : '×2', c2[0], c2[1] + 0.5);
                }
              }
            }
          }
          continue;
        }

        // B) Extruded Dark Abyss Block
        if (c.kind === 'abyss') {
          const abRgb = [36 + Math.round(pulse * 28), 10, 56 + Math.round(pulse * 36)];
          drawExtrudedCrystal(
            c, vn, baseR, topR, cam, m,
            abRgb, [18, 4, 30], 0.94 * rimFade,
            `rgba(251,113,133,${(0.55 + pulse * 0.4).toFixed(2)})`, 1.5,
            false, true, pulse, nowMs, ndotl, spec, false
          );
          continue;
        }

        // C) 3D Extruded Cut-Crystal Gem (height grows Lv1 -> Lv2 -> Lv3 -> ★4!)
        const col = game.COLORS[c.color] || game.COLORS[0];
        let blastGlow = 0;
        if (st.blastLightPower > 0.02) {
          const bd = Math.max(0, vn[0] * blastW[0] + vn[1] * blastW[1] + vn[2] * blastW[2]);
          blastGlow = Math.pow(bd, 3) * st.blastLightPower * 0.48;
        }
        const lvLift = (c.lv - 1) * 26 + (c.lv >= 4 ? pulse * 55 : 0);
        const boost = (inAim && st.aimCanBlast ? 38 + pulse * 24 : 0) + c.flash * 140 + c.magnetGlow * 95 + spec * 96 + blastGlow * 105 + lvLift + (feverMix ? 16 : 0);
        const baseRgb = c.lv >= 4 ? [253, 215, 75] : col.rgb255;
        const fillRgb = [
          Math.min(255, Math.round(baseRgb[0] + boost)),
          Math.min(255, Math.round(baseRgb[1] + boost)),
          Math.min(255, Math.round(baseRgb[2] + boost))
        ];
        const borderCol = c.lv >= 4
          ? '#ffffff'
          : (inAim && st.aimCanBlast
            ? (chargeP >= 1 ? '#fde047' : `rgba(255,255,255,${(0.82 + pulse * 0.18).toFixed(2)})`)
            : (c.lv >= 2 ? 'rgba(255,255,255,0.72)' : `rgba(255,255,255,${(0.22 + ndotl * 0.28).toFixed(2)})`));
        const borderW = c.lv >= 4 ? 2.8 : (inAim && st.aimCanBlast ? 2.4 : (c.lv >= 3 ? 2.0 : (c.lv === 2 ? 1.4 : 0.9)));

        const top2d = drawExtrudedCrystal(
          c, vn, baseR, topR, cam, m,
          fillRgb, baseRgb, (0.86 + ndotl * 0.14) * rimFade,
          borderCol, borderW, false, false, pulse, nowMs, ndotl, spec, inAim
        );

        if (top2d && (c.lv >= 2 || st.colorAssist) && facing > 0.12) {
          const slOff = getSlideOffset(c);
          let cx3 = c.n[0], cy3 = c.n[1], cz3 = c.n[2];
          if (slOff) {
            cx3 += slOff[0]; cy3 += slOff[1]; cz3 += slOff[2];
            const cl = Math.hypot(cx3, cy3, cz3) || 1;
            cx3 /= cl; cy3 /= cl; cz3 /= cl;
          }
          const cvn = Quat.applyMat3(m, [cx3, cy3, cz3]);
          const c2 = projectPoint([cvn[0] * (topR + 0.015), cvn[1] * (topR + 0.015), cvn[2] * (topR + 0.015)], cam.camZ, cam.fovScale);
          if (c2) {
            const sym = c.color === 0 ? '♦' : (c.color === 1 ? '●' : '▲');
            if (c.lv >= 4) {
              const rs = Math.max(7, Math.hypot(top2d[0][0] - c2[0], top2d[0][1] - c2[1]) * 0.62);
              drawStar(c2[0], c2[1], 6, rs, rs * 0.45, nowMs * 0.004, '#ffffff');
            } else if (c.lv >= 2) {
              ctx.font = c.lv === 3 ? '900 13px system-ui, sans-serif' : '800 11px system-ui, sans-serif';
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillStyle = c.lv === 3 ? '#fef08a' : '#ffffff';
              ctx.shadowColor = 'rgba(0,0,0,0.88)'; ctx.shadowBlur = 6;
              ctx.fillText(st.colorAssist ? (sym + c.lv) : (c.lv === 3 ? '★3' : '2'), c2[0], c2[1]);
              ctx.shadowBlur = 0;
            } else if (st.colorAssist) {
              ctx.font = '800 10px system-ui, sans-serif';
              ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
              ctx.fillStyle = 'rgba(255,255,255,0.92)';
              ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 4;
              ctx.fillText(sym, c2[0], c2[1]);
              ctx.shadowBlur = 0;
            }
          }
        }
      }

      // M1: Merge-Ready Shimmer Links (subtle pulsing lines showing adjacent same-color same-Lv pairs ready to fuse!)
      if (st.screen === 'playing' && st.mergePreviewPairs && st.mergePreviewPairs.length > 0) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = -(nowMs * 0.025);
        for (let i = 0; i < st.mergePreviewPairs.length; i++) {
          const pair = st.mergePreviewPairs[i];
          const a = game.cells[pair[0]], bCell = game.cells[pair[1]], lv = pair[2];
          if (!a || !bCell || a.kind !== 'gem' || bCell.kind !== 'gem') continue;
          const va = Quat.applyMat3(m, a.n), vb = Quat.applyMat3(m, bCell.n);
          const ra = getCellTopRadius(a, cam.b) + 0.018, rb = getCellTopRadius(bCell, cam.b) + 0.018;
          const pa = projectPoint([va[0] * ra, va[1] * ra, va[2] * ra], cam.camZ, cam.fovScale);
          const pb = projectPoint([vb[0] * rb, vb[1] * rb, vb[2] * rb], cam.camZ, cam.fovScale);
          if (!pa || !pb) continue;
          ctx.strokeStyle = lv >= 2 ? `rgba(253,224,71,${(0.42 + pulse * 0.35).toFixed(2)})` : `rgba(186,230,253,${(0.24 + pulse * 0.22).toFixed(2)})`;
          ctx.lineWidth = lv >= 2 ? 2.1 : 1.3;
          ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Draw glowing connection threads across the currently locked-on blastable cluster (instant visual clarity!)
      if (st.screen === 'playing' && st.aimCanBlast && st.aimGroup.length >= 2) {
        ctx.save();
        ctx.strokeStyle = chargeP >= 1 ? 'rgba(253,224,71,0.85)' : 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2.0;
        ctx.shadowColor = '#7ef3ff';
        ctx.shadowBlur = 10;
        const gSet = new Set(st.aimGroup);
        for (let i = 0; i < st.aimGroup.length; i++) {
          const a = game.cells[st.aimGroup[i]];
          const va = Quat.applyMat3(m, a.n);
          const ra = getCellTopRadius(a, cam.b) + 0.02;
          const pa = projectPoint([va[0] * ra, va[1] * ra, va[2] * ra], cam.camZ, cam.fovScale);
          if (!pa) continue;
          for (let j = 0; j < a.adj.length; j++) {
            const nbId = a.adj[j];
            if (nbId > a.id && gSet.has(nbId)) {
              const bCell = game.cells[nbId];
              const vb = Quat.applyMat3(m, bCell.n);
              const rb = getCellTopRadius(bCell, cam.b) + 0.02;
              const pb = projectPoint([vb[0] * rb, vb[1] * rb, vb[2] * rb], cam.camZ, cam.fovScale);
              if (pb) {
                ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
              }
            }
          }
        }
        ctx.restore();
      }

      // Front half of orbital ring (wraps in front of the 3D crystal sphere!)
      drawOrbitalRing(cam, m, feverMix, true);

      // 4) VFX Layers (Antipode Core Resonance Beam, Shockwaves, Magic Rings, Arcs, 3D Shards, Callouts)
      for (let i = antipodeBeams.length - 1; i >= 0; i--) {
        const bm = antipodeBeams[i];
        const pa = projectPoint(Quat.applyMat3(m, bm.a).map(function (x) { return x * 1.18; }), cam.camZ, cam.fovScale);
        const pb = projectPoint(Quat.applyMat3(m, bm.b).map(function (x) { return x * 1.18; }), cam.camZ, cam.fovScale);
        const pc = projectPoint([0, 0, 0], cam.camZ, cam.fovScale);
        if (pa && pb) {
          ctx.save(); ctx.globalAlpha = bm.life;
          ctx.strokeStyle = bm.isNova ? '#fef08a' : '#7ef3ff';
          ctx.shadowColor = bm.isNova ? '#f59e0b' : '#06b6d4';
          ctx.shadowBlur = 24;
          ctx.lineWidth = (bm.isNova ? 12 : 8.5) * bm.life;
          ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.6 * bm.life; ctx.stroke();
          if (pc) {
            ctx.fillStyle = bm.isNova ? '#fef08a' : '#a5f3fc';
            ctx.beginPath(); ctx.arc(pc[0], pc[1], (bm.isNova ? 24 : 16) * bm.life, 0, 6.283); ctx.fill();
          }
          ctx.restore();
        }
        bm.life -= dt * 1.45; if (bm.life <= 0) antipodeBeams.splice(i, 1);
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i], vn = Quat.applyMat3(m, sw.n);
        const ref = Math.abs(vn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        let ux = ref[1] * vn[2] - ref[2] * vn[1], uy = ref[2] * vn[0] - ref[0] * vn[2], uz = ref[0] * vn[1] - ref[1] * vn[0];
        const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
        const wx = vn[1] * uz - vn[2] * uy, wy = vn[2] * ux - vn[0] * uz, wz = vn[0] * uy - vn[1] * ux;
        const ca = Math.cos(sw.radius), sa = Math.sin(sw.radius);
        ctx.beginPath(); let started = false;
        for (let k = 0; k <= 30; k++) {
          const th = (k / 30) * 6.283, ct = Math.cos(th), sn = Math.sin(th);
          const pr = projectPoint([
            (vn[0] * ca + (ux * ct + wx * sn) * sa) * 1.12,
            (vn[1] * ca + (uy * ct + wy * sn) * sa) * 1.12,
            (vn[2] * ca + (uz * ct + wz * sn) * sa) * 1.12
          ], cam.camZ, cam.fovScale);
          if (!pr) { started = false; continue; }
          if (!started) { ctx.moveTo(pr[0], pr[1]); started = true; } else ctx.lineTo(pr[0], pr[1]);
        }
        ctx.strokeStyle = sw.color; ctx.globalAlpha = Math.max(0, sw.life * 0.88); ctx.lineWidth = sw.width * sw.life; ctx.stroke(); ctx.globalAlpha = 1;
        sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 7.2); sw.life -= dt * 1.85;
        if (sw.life <= 0) shockwaves.splice(i, 1);
      }

      for (let i = magicRings.length - 1; i >= 0; i--) {
        const mr = magicRings[i], vn = Quat.applyMat3(m, mr.n);
        const pr = projectPoint([vn[0] * 1.14, vn[1] * 1.14, vn[2] * 1.14], cam.camZ, cam.fovScale);
        if (pr) drawMagicSigil(pr[0], pr[1], Math.max(20, (1.35 - mr.life) * 150 * (pr[3] / 420)), mr.angle, mr.color, mr.life * 0.92);
        mr.angle += dt * 2.9; mr.life -= dt * 1.75; if (mr.life <= 0) magicRings.splice(i, 1);
      }

      for (let i = arcs.length - 1; i >= 0; i--) {
        const arc = arcs[i];
        const pa = projectPoint(Quat.applyMat3(m, arc.a).map(function (x) { return x * 1.12; }), cam.camZ, cam.fovScale);
        const pb = projectPoint(Quat.applyMat3(m, arc.b).map(function (x) { return x * 1.12; }), cam.camZ, cam.fovScale);
        if (pa && pb) {
          ctx.save(); ctx.globalAlpha = arc.life; ctx.strokeStyle = arc.color; ctx.lineWidth = arc.thick ? 3.2 : 2.0;
          ctx.shadowColor = arc.color; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.moveTo(pa[0], pa[1]);
          ctx.lineTo((pa[0] + pb[0]) * 0.5 + (Math.random() - 0.5) * 16, (pa[1] + pb[1]) * 0.5 + (Math.random() - 0.5) * 16);
          ctx.lineTo(pb[0], pb[1]); ctx.stroke(); ctx.restore();
        }
        arc.life -= dt * 4.2; if (arc.life <= 0) arcs.splice(i, 1);
      }

      for (let i = shards.length - 1; i >= 0; i--) {
        const sh = shards[i], pr = projectPoint(sh.pos, cam.camZ, cam.fovScale);
        if (pr) {
          const rad = Math.max(2, sh.size * pr[3]);
          ctx.save(); ctx.translate(pr[0], pr[1]); ctx.rotate(sh.rot); ctx.globalAlpha = Math.max(0, sh.life); ctx.fillStyle = sh.color;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; k === 0 ? ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.72) : ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad * 0.72); }
          ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore();
        }
        sh.pos[0] += sh.vel[0]; sh.pos[1] += sh.vel[1]; sh.pos[2] += sh.vel[2]; sh.rot += sh.vrot; sh.life -= sh.decay;
        if (sh.life <= 0) shards.splice(i, 1);
      }

      for (let i = floatTexts.length - 1; i >= 0; i--) {
        const ft = floatTexts[i], vn = Quat.applyMat3(m, ft.n);
        const pr = projectPoint([vn[0] * 1.18, vn[1] * 1.18, vn[2] * 1.18], cam.camZ, cam.fovScale);
        if (pr) {
          const p = 1 - ft.life / ft.maxLife;
          ctx.save(); ctx.globalAlpha = Math.min(1, ft.life * 2.2);
          ctx.font = ft.big ? '900 20px system-ui, sans-serif' : '700 14px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 10; ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, pr[0], pr[1] - p * 44 + (ft.offsetY || 0)); ctx.restore();
        }
        ft.life -= dt; if (ft.life <= 0) floatTexts.splice(i, 1);
      }

      ctx.restore();

      // 4.5) Dive Transition Crystal Warp Portal + M2 Radial Speedlines (when crossing Outside <-> Inside!)
      const midDive = Math.sin(cam.b * Math.PI);
      const portalAlpha = Math.max(midDive * 0.55, st.divePulse * 0.50);
      if (portalAlpha > 0.03) {
        const cx = W * 0.5, cy = H * 0.5;
        const maxR = Math.hypot(W, H) * 0.52;
        ctx.save();
        ctx.globalAlpha = portalAlpha;
        ctx.strokeStyle = st.inside ? '#34d399' : '#67e8f9';
        ctx.lineWidth = 2.4;
        for (let k = 0; k < 3; k++) {
          const rr = maxR * (0.28 + k * 0.24 + (1 - st.divePulse) * 0.14);
          ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 6.283); ctx.stroke();
        }
        ctx.lineWidth = 1.6;
        for (let s = 0; s < 16; s++) {
          const a = (s / 16) * 6.283 + nowMs * 0.0012;
          const r0 = maxR * (0.36 + (s % 3) * 0.08);
          const r1 = maxR * (0.78 + (s % 2) * 0.18);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
          ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5) Center Focus Lens Reticle + Fingertip Magnet Sigil + Combo Ring + Target Compass
      if (st.screen === 'playing') {
        const cx = W * 0.5, cy = H * 0.5;
        if (st.charging) {
          const vig = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(W, H) * 0.65);
          vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, `rgba(4,6,18,${(0.54 * chargeP).toFixed(2)})`);
          ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
          let sigX = cx, sigY = cy;
          if (st.chargeTargetId >= 0 && game.cells[st.chargeTargetId]) {
            const tc = game.cells[st.chargeTargetId];
            const tv = Quat.applyMat3(m, tc.n);
            const tr = getCellTopRadius(tc, cam.b) + 0.02;
            const tp = projectPoint([tv[0] * tr, tv[1] * tr, tv[2] * tr], cam.camZ, cam.fovScale);
            if (tp) { sigX = tp[0]; sigY = tp[1]; }
          }
          drawMagicSigil(sigX, sigY, 34 + chargeP * 34, nowMs * 0.0048, chargeP >= 1 ? '#fde047' : '#7ef3ff', 0.35 + chargeP * 0.65);
        }

        ctx.save(); ctx.translate(cx, cy);
        const ringR = st.aimCanBlast ? 22 + Math.sin(nowMs * 0.01) * 2.2 : 14;
        ctx.strokeStyle = feverMix ? '#fde047' : (chargeP >= 1 ? '#fde047' : (st.aimCanBlast ? 'rgba(255,255,255,0.94)' : 'rgba(186,230,253,0.45)'));
        ctx.lineWidth = st.aimCanBlast || feverMix ? 2.3 : 1.2;
        ctx.beginPath(); ctx.arc(0, 0, ringR, 0, 6.283); ctx.stroke();

        // Combo Countdown Arc
        if (st.combo > 0 && st.comboTimer > 0) {
          const cf = st.comboTimer / st.comboMaxTime;
          ctx.strokeStyle = st.combo >= 5 ? '#fde047' : '#f472b6';
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.arc(0, 0, ringR + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cf); ctx.stroke();
        }

        // Target Compass (Core / InnerCore / Abyss / Supernova)
        if (st.guideDir) {
          const gv = Quat.applyMat3(m, st.guideDir);
          if ((st.insideBlend < 0.5 ? gv[2] : -gv[2]) < 0.72) {
            const ang = Math.atan2(-gv[1], gv[0]);
            const colG = st.guideKind === 'innerCore' ? '#34d399' : (st.guideKind === 'abyss' ? '#fb7185' : '#fde047');
            ctx.fillStyle = colG; ctx.shadowColor = colG; ctx.shadowBlur = 10;
            ctx.beginPath(); ctx.arc(Math.cos(ang) * (ringR + 15), Math.sin(ang) * (ringR + 15), 4.2, 0, 6.283); ctx.fill();
            ctx.shadowBlur = 0;
          }
        }

        if (st.guideNeedDive && !st.aimCanBlast) {
          ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = st.inside ? '#7ef3ff' : '#34d399';
          ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 6;
          ctx.fillText(
            st.inside
              ? (lang === 'ja' ? '↑ 外側へ浮上して表コア破壊!' : '↑ SURFACE OUT FOR CORES!')
              : (lang === 'ja' ? '↓ 内側へダイブして裏コア破壊!' : '↓ DIVE INSIDE FOR INNER CORES!'),
            0, ringR + 24
          );
        } else if (st.aimCanBlast) {
          const lbl = st.aimPowerLv >= 4
            ? (lang === 'ja' ? '★ 超新星スラッシュ!' : '★ SUPERNOVA SLASH!')
            : (st.aimPowerLv >= 3
              ? (lang === 'ja' ? '⚡ Lv3 長押しで極軸共鳴!' : '⚡ Lv3 HOLD FOR ANTIPODE!')
              : (st.aimPowerLv >= 2
                ? (lang === 'ja' ? `Lv${st.aimPowerLv} タップで爆破!` : `Lv${st.aimPowerLv} TAP TO BLAST!`)
                : (lang === 'ja' ? `タップで爆破 ×${st.aimGroup.length}` : `TAP ×${st.aimGroup.length}`)));
          ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = st.aimPowerLv >= 3 || chargeP >= 1 ? '#fde047' : '#ffffff';
          ctx.shadowColor = 'rgba(0,0,0,0.88)'; ctx.shadowBlur = 6;
          ctx.fillText(lbl, 0, ringR + 24);
        }
        ctx.restore();
      }

      if (st.screenFlash > 0.01) {
        ctx.fillStyle = `rgba(${st.flashRgb[0]},${st.flashRgb[1]},${st.flashRgb[2]},${(st.screenFlash * 0.44).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    return {
      resize: resize,
      pickCellAtScreen: pickCellAtScreen,
      ingestEvents: ingestEvents,
      render: render,
      setLang: function (l) { lang = l; },
      hasWebGL: !!nebula,
      backend: nebula ? nebula.backend : 'canvas2d'
    };
  }

  root.HexRenderer = { createRenderer: createRenderer };
}(typeof globalThis === 'object' ? globalThis : this));
