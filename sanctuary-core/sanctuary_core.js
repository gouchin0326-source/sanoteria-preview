(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSanctuaryCore = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON SANCTUARY CORE — 全ジャンル共通・絶対に汚れない WebGL2 HDR 聖域エンジン（Read-Only 聖域）
  // 8本の神経契約 (Layer 1 Uniforms):
  //   uResolution(vec2), uTime(float), uLook(vec2), uBoost(float),
  //   uWarmth(float), uPhase(float), uPulse(float), uDepth(float)

  var VERT = [
    '#version 300 es',
    'precision highp float;',
    'out vec2 vUv;',
    'void main(){',
    '  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);',
    '  vUv = p * 0.5 + 0.5;',
    '  gl_Position = vec4(p, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG_HEADER = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'out vec4 fragColor;',
    'uniform vec2 uResolution;',
    'uniform float uTime;',
    'uniform vec2 uLook;',
    'uniform float uBoost;',
    'uniform float uWarmth;',
    'uniform float uPhase;',
    'uniform float uPulse;',
    'uniform float uDepth;',
    'const mat2 ROT2 = mat2(0.80, 0.60, -0.60, 0.80);',
    'float spow(float x, float p){ return pow(max(x, 1e-4), p); }',
    'float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
    'float noise2(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f); return mix(mix(hash21(i), hash21(i+vec2(1,0)), u.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), u.x), u.y); }',
    'float fbm4(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*noise2(p); p=ROT2*p*2.03+vec2(17.1,31.7); a*=0.5; } return v; }',
    'float ridged5(vec2 p){ float v=0.0, a=0.52, w=1.0; for(int i=0;i<5;i++){ float n=1.0-abs(noise2(p)*2.0-1.0); n=n*n*w; w=clamp(n*1.72,0.0,1.0); v+=n*a; p=ROT2*p*2.06+vec2(7.3,19.1); a*=0.5; } return v; }',
    'mat2 rot2(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }'
  ].join('\n');

  var FRAG_BLOOM = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uScene;',
    'void main(){ vec3 c = texture(uScene, vUv).rgb; float l = max(c.r, max(c.g, c.b)); fragColor = vec4(c * smoothstep(0.62, 1.28, l), 1.0); }'
  ].join('\n');

  var FRAG_BLUR = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uTex; uniform vec2 uDir;',
    'void main(){',
    '  vec3 s = texture(uTex, vUv).rgb * 0.227027;',
    '  s += (texture(uTex, vUv + uDir*1.384615).rgb + texture(uTex, vUv - uDir*1.384615).rgb) * 0.316216;',
    '  s += (texture(uTex, vUv + uDir*3.230769).rgb + texture(uTex, vUv - uDir*3.230769).rgb) * 0.070270;',
    '  fragColor = vec4(s, 1.0);',
    '}'
  ].join('\n');

  var FRAG_COMP = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uScene; uniform sampler2D uBloom;',
    'uniform float uBoost; uniform float uPulse;',
    'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }',
    'void main(){',
    '  vec2 c = vUv - 0.5; float d = length(c);',
    '  float ca = (0.001 + 0.0045 * uBoost + 0.006 * uPulse) * d;',
    '  vec3 sc = vec3(texture(uScene, vUv + c*ca).r, texture(uScene, vUv).g, texture(uScene, vUv - c*ca).b);',
    '  vec3 col = sc + texture(uBloom, vUv).rgb * (0.95 + 0.42 * uBoost + 0.45 * uPulse);',
    '  col = aces(col * 1.05);',
    '  col = pow(col, vec3(1.0 / 2.2));',
    '  col *= smoothstep(1.02, 0.36, d * 0.86);',
    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function buildWorldFrag(worldDef) {
    return FRAG_HEADER + '\n' + (worldDef && worldDef.fragBody ? worldDef.fragBody : 'void main(){ fragColor = vec4(0.05,0.1,0.2,1.0); }');
  }

  function mount(canvas) {
    var gl = canvas && canvas.getContext ? canvas.getContext('webgl2', {
      antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false
    }) : null;
    if (!gl) return null;

    var useHalf = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    var scale = 0.68, fps = 60, tuneAcc = 0, outW = 640, outH = 480;
    var vao = gl.createVertexArray();
    var tScene = null, tA = null, tB = null;
    var programCache = {};
    var activeEntry = null;

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        var log = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw new Error('Sanctuary shader error: ' + log);
      }
      return s;
    }

    function link(vs, fs) {
      var v = compile(gl.VERTEX_SHADER, vs);
      var f = compile(gl.FRAGMENT_SHADER, fs);
      var p = gl.createProgram();
      gl.attachShader(p, v); gl.attachShader(p, f);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        var log = gl.getProgramInfoLog(p);
        gl.deleteProgram(p);
        throw new Error('Sanctuary link error: ' + log);
      }
      gl.deleteShader(v); gl.deleteShader(f);
      return p;
    }

    var pBloom = link(VERT, FRAG_BLOOM);
    var pBlur = link(VERT, FRAG_BLUR);
    var pComp = link(VERT, FRAG_COMP);
    var uB = { uScene: gl.getUniformLocation(pBloom, 'uScene') };
    var uBl = { uTex: gl.getUniformLocation(pBlur, 'uTex'), uDir: gl.getUniformLocation(pBlur, 'uDir') };
    var uC = {
      uScene: gl.getUniformLocation(pComp, 'uScene'),
      uBloom: gl.getUniformLocation(pComp, 'uBloom'),
      uBoost: gl.getUniformLocation(pComp, 'uBoost'),
      uPulse: gl.getUniformLocation(pComp, 'uPulse')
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
      freeT(tScene); freeT(tA); freeT(tB);
      tScene = mkTarget(sw, sh);
      tA = mkTarget(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
      tB = mkTarget(Math.max(80, sw >> 1), Math.max(60, sh >> 1));
    }

    function setWorld(worldDef) {
      if (!worldDef || !worldDef.id) return;
      if (!programCache[worldDef.id]) {
        var prog = link(VERT, buildWorldFrag(worldDef));
        programCache[worldDef.id] = {
          prog: prog,
          u: {
            uResolution: gl.getUniformLocation(prog, 'uResolution'),
            uTime: gl.getUniformLocation(prog, 'uTime'),
            uLook: gl.getUniformLocation(prog, 'uLook'),
            uBoost: gl.getUniformLocation(prog, 'uBoost'),
            uWarmth: gl.getUniformLocation(prog, 'uWarmth'),
            uPhase: gl.getUniformLocation(prog, 'uPhase'),
            uPulse: gl.getUniformLocation(prog, 'uPulse'),
            uDepth: gl.getUniformLocation(prog, 'uDepth')
          }
        };
      }
      activeEntry = programCache[worldDef.id];
    }

    function resize(cssW, cssH, dpr) {
      var r = Math.min(dpr || 1, 2);
      outW = Math.max(240, Math.round(cssW * r));
      outH = Math.max(200, Math.round(cssH * r));
      canvas.width = outW; canvas.height = outH;
      rebuild();
    }

    function render(nerves, dt) {
      if (!activeEntry) return;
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

      var u = activeEntry.u;
      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tScene.fbo);
      gl.viewport(0, 0, tScene.w, tScene.h);
      gl.useProgram(activeEntry.prog);
      gl.uniform2f(u.uResolution, tScene.w, tScene.h);
      gl.uniform1f(u.uTime, nerves.time || 0);
      gl.uniform2f(u.uLook, nerves.lookX || 0, nerves.lookY || 0);
      gl.uniform1f(u.uBoost, nerves.boost || 0);
      gl.uniform1f(u.uWarmth, nerves.warmth || 0);
      gl.uniform1f(u.uPhase, nerves.phase || 0);
      gl.uniform1f(u.uPulse, nerves.pulse || 0);
      gl.uniform1f(u.uDepth, nerves.depth || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo);
      gl.viewport(0, 0, tA.w, tA.h);
      gl.useProgram(pBloom);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tScene.tex);
      gl.uniform1i(uB.uScene, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(pBlur);
      gl.uniform1i(uBl.uTex, 0);
      for (var i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, tB.fbo);
        gl.bindTexture(gl.TEXTURE_2D, tA.tex);
        gl.uniform2f(uBl.uDir, (1.5 + i * 0.9) / tA.w, 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, tA.fbo);
        gl.bindTexture(gl.TEXTURE_2D, tB.tex);
        gl.uniform2f(uBl.uDir, 0.0, (1.5 + i * 0.9) / tA.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, outW, outH);
      gl.useProgram(pComp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tScene.tex);
      gl.uniform1i(uC.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tA.tex);
      gl.uniform1i(uC.uBloom, 1);
      gl.uniform1f(uC.uBoost, nerves.boost || 0);
      gl.uniform1f(uC.uPulse, nerves.pulse || 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return {
      setWorld: setWorld,
      resize: resize,
      render: render,
      getStats: function () { return { fps: Math.round(fps), scale: Number(scale.toFixed(2)), hdr: useHalf }; }
    };
  }

  return {
    VERT: VERT,
    FRAG_HEADER: FRAG_HEADER,
    buildWorldFrag: buildWorldFrag,
    mount: mount
  };
}));
