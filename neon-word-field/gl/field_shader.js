(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonWordFieldShaders = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // MIRAIA系のやわらかな WebGL2 (#version 300 es) HDR 鏡面星海シェーダー
  // 言葉を選ぶたびに空間がやさしく呼吸し、奥行き(Z)へダイブする没入ワードフィールド

  var VERT_FULLSCREEN = [
    '#version 300 es',
    'precision highp float;',
    'const vec2 POS[3] = vec2[3](vec2(-1.0,-1.0), vec2(3.0,-1.0), vec2(-1.0,3.0));',
    'out vec2 vUv;',
    'void main(){',
    '  vec2 p = POS[gl_VertexID];',
    '  vUv = p * 0.5 + 0.5;',
    '  gl_Position = vec4(p, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG_SCENE = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'out vec4 fragColor;',
    'uniform vec2 uResolution;',
    'uniform float uTime;',
    'uniform vec2 uLook;',        // 顔・指のやわらかな視線 (-1..+1)
    'uniform float uDive;',      // 奥行きダイブ量 (0..1)
    'uniform float uModeMix;',   // 0.0=星海(桜×藍), 1.0=つたえる(月光ラグーン)
    'uniform float uWarmth;',    // 言葉が紡がれるほど温まる (0..1)
    'uniform float uBloomPulse;',// 言葉確定時のやわらかな光波 (0..1)

    'float hash21(vec2 p){',
    '  p = fract(p * vec2(127.1, 311.7));',
    '  p += dot(p, p + 34.23);',
    '  return fract(p.x * p.y);',
    '}',
    'float noise2(vec2 p){',
    '  vec2 i = floor(p), f = fract(p);',
    '  vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),',
    '             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    'const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);',
    'float fbm3(vec2 p){',
    '  float v = 0.0, a = 0.5;',
    '  for(int i=0;i<3;i++){ v += a * noise2(p); p = ROT * p * 2.02 + 11.4; a *= 0.5; }',
    '  return v;',
    '}',

    'vec3 skyColor(vec3 rd){',
    '  float up = clamp(rd.y, 0.0, 1.0);',
    '  // 0: 桜星海（藍×桃×金）/ 1: 月光ラグーン（深青×ミント×白銀）',
    '  vec3 hor0 = mix(vec3(0.32, 0.16, 0.36), vec3(0.55, 0.30, 0.42), uWarmth);',
    '  vec3 zen0 = vec3(0.03, 0.04, 0.14);',
    '  vec3 hor1 = vec3(0.08, 0.28, 0.40);',
    '  vec3 zen1 = vec3(0.02, 0.05, 0.13);',
    '  vec3 col = mix(mix(hor0, zen0, pow(up, 0.58)), mix(hor1, zen1, pow(up, 0.58)), uModeMix);',

    '  // やわらかなオーロラ・雲海ヴェール',
    '  float wave = sin(rd.x * 3.8 + uTime * 0.28 + fbm3(rd.xz * 1.6 + uTime * 0.05) * 2.8);',
    '  float veil = smoothstep(0.02, 0.34, rd.y) * smoothstep(0.85, 0.16, rd.y) * smoothstep(-0.2, 0.85, wave);',
    '  vec3 aur0 = mix(vec3(1.0, 0.54, 0.78), vec3(0.52, 0.82, 1.0), clamp(rd.y * 1.9, 0.0, 1.0));',
    '  vec3 aur1 = mix(vec3(0.24, 0.92, 0.82), vec3(0.45, 0.72, 1.0), clamp(rd.y * 1.9, 0.0, 1.0));',
    '  col += mix(aur0, aur1, uModeMix) * veil * (0.42 + 0.25 * uWarmth);',

    '  // 柔らかな月／光の核',
    '  vec3 moonDir = normalize(vec3(0.12 - uLook.x * 0.08, 0.26 - uLook.y * 0.06, 0.95));',
    '  float m = max(dot(rd, moonDir), 0.0);',
    '  col += mix(vec3(1.0, 0.82, 0.72), vec3(0.74, 0.96, 1.0), uModeMix) * pow(m, 12.0) * 0.55;',
    '  col += vec3(1.0, 0.97, 0.94) * pow(m, 140.0) * 1.4;',

    '  // 繊細な星空',
    '  vec2 starUv = floor(rd.xy * 210.0 + rd.z * 51.0);',
    '  float st = pow(hash21(starUv), 22.0);',
    '  float tw = 0.65 + 0.35 * sin(uTime * 2.4 + hash21(starUv + 7.1) * 20.0);',
    '  col += vec3(0.92, 0.96, 1.0) * st * tw * smoothstep(0.05, 0.45, rd.y) * 1.8;',
    '  return col;',
    '}',

    'void main(){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;',
    '  float yaw = uLook.x * 0.26;',
    '  float pitch = -0.04 + uLook.y * 0.16;',
    '  float cy = cos(yaw), sy = sin(yaw);',
    '  float cp = cos(pitch), sp = sin(pitch);',
    '  vec3 fwd = vec3(sy * cp, sp, cy * cp);',
    '  vec3 right = vec3(cy, 0.0, -sy);',
    '  vec3 up = vec3(-sy * sp, cp, -cy * sp);',
    '  float fov = 1.25 - uDive * 0.26;',
    '  vec3 rd = normalize(fwd * fov + right * uv.x + up * uv.y);',
    '  vec3 ro = vec3(uLook.x * 1.8, 1.55 + uLook.y * 0.35, uTime * 2.4 + uDive * 9.0);',

    '  vec3 col = skyColor(rd);',

    '  // 穏やかな鏡面湖（Fresnel反射＋言葉の光の波紋）',
    '  if(rd.y < -0.004){',
    '    float tw = (-1.6 - ro.y) / rd.y;',
    '    if(tw > 0.0 && tw < 140.0){',
    '      vec3 wp = ro + rd * tw;',
    '      float rip = sin(wp.z * 0.35 - uTime * 1.6) * 0.014 + (fbm3(wp.xz * 0.16 + uTime * 0.12) - 0.5) * 0.028;',
    '      vec3 wn = normalize(vec3(rip, 1.0, rip * 0.7));',
    '      vec3 rcol = skyColor(reflect(rd, wn));',
    '      float fres = pow(max(0.0, 1.0 - max(dot(-rd, wn), 0.0)), 3.6);',
    '      vec3 tint = mix(vec3(0.09, 0.06, 0.16), vec3(0.04, 0.12, 0.20), uModeMix);',
    '      vec3 wcol = mix(tint, rcol * 1.12, clamp(0.28 + 0.72 * fres, 0.0, 1.0));',
    '      // 言葉確定時の静かな光の輪',
    '      if(uBloomPulse > 0.01){',
    '        float rDist = length(wp.xz - vec2(ro.x, ro.z + 14.0));',
    '        float ring = exp(-abs(rDist - (1.0 - uBloomPulse) * 26.0) * 1.2) * uBloomPulse;',
    '        wcol += mix(vec3(1.0, 0.72, 0.88), vec3(0.45, 0.96, 1.0), uModeMix) * ring * 1.4;',
    '      }',
    '      float fog = 1.0 - exp(-tw * 0.012);',
    '      col = mix(wcol, skyColor(vec3(rd.x, 0.04, rd.z)), fog);',
    '    }',
    '  }',

    '  // 奥行きを漂う柔らかな光のボケ粒子（3層パララックス）',
    '  for(int l = 0; l < 3; l++){',
    '    float lf = float(l + 1);',
    '    vec2 puv = uv * (2.6 + lf * 1.3) + vec2(uLook.x * 0.35 * lf, uTime * 0.06 * lf + uDive * 0.9 * lf);',
    '    vec2 cell = floor(puv);',
    '    vec2 f = fract(puv) - 0.5;',
    '    vec2 rnd = vec2(hash21(cell + lf * 13.1), hash21(cell + lf * 29.7)) - 0.5;',
    '    float d = length(f - rnd * 0.62);',
    '    float glow = exp(-d * (8.5 - lf * 1.2)) * smoothstep(0.45, 0.98, hash21(cell + 4.3));',
    '    vec3 pCol = mix(vec3(1.0, 0.78, 0.92), vec3(0.55, 0.95, 1.0), fract(hash21(cell) + uModeMix * 0.5));',
    '    col += pCol * glow * (0.28 + 0.18 * uWarmth);',
    '  }',

    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var FRAG_BLOOM = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'out vec4 fragColor;',
    'uniform sampler2D uScene;',
    'void main(){',
    '  vec3 c = texture(uScene, vUv).rgb;',
    '  float l = max(c.r, max(c.g, c.b));',
    '  fragColor = vec4(c * smoothstep(0.55, 1.15, l), 1.0);',
    '}'
  ].join('\n');

  var FRAG_BLUR = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'out vec4 fragColor;',
    'uniform sampler2D uTex;',
    'uniform vec2 uDir;',
    'void main(){',
    '  vec3 s = texture(uTex, vUv).rgb * 0.227027;',
    '  s += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;',
    '  s += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;',
    '  s += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;',
    '  s += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;',
    '  fragColor = vec4(s, 1.0);',
    '}'
  ].join('\n');

  var FRAG_COMPOSITE = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'out vec4 fragColor;',
    'uniform sampler2D uScene;',
    'uniform sampler2D uBloom;',
    'uniform float uBloomPulse;',
    'vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }',
    'void main(){',
    '  vec3 col = texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb * (0.95 + 0.45 * uBloomPulse);',
    '  col = aces(col * 1.06);',
    '  col = pow(col, vec3(1.0 / 2.2));',
    '  float dist = length(vUv - 0.5);',
    '  col *= smoothstep(0.98, 0.38, dist * 0.88);',
    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  return {
    VERT_FULLSCREEN: VERT_FULLSCREEN,
    FRAG_SCENE: FRAG_SCENE,
    FRAG_BLOOM: FRAG_BLOOM,
    FRAG_BLUR: FRAG_BLUR,
    FRAG_COMPOSITE: FRAG_COMPOSITE
  };
}));
