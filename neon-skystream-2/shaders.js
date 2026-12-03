(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyStream2Shaders = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON SKY STREAM 2 — 最高峰 WebGL2 (#version 300 es) 92ステップ・レイマーチング＆雲海突破シェーダー
  // ・6オクターブ Ridged Multifractal 連峰 + S字蛇行渓谷 (valleyCenter)
  // ・2層波紋の Fresnel 鏡面リバー＋太陽光スペキュラ反射
  // ・ボリューメトリック雲海層（高度を上げて突き抜ける瞬間の光霧＆逆光Mie散乱）
  // ・ボタンゼロで自然に移ろう空の1分間サイクル（蒼穹 → 黄金夕焼け → 星海オーロラ → 黎明）
  // ・気流を可視化する3D光の粒ストリーム＋ほほえみ温もり(uWarmth)／接近ブースト(uBoost)連動

  var VERT_FULLSCREEN = [
    '#version 300 es',
    'precision highp float;',
    'out vec2 vUv;',
    'void main(){',
    '  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);',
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
    'uniform vec3 uCamPos;',
    'uniform vec3 uCamForward;',
    'uniform vec3 uCamRight;',
    'uniform vec3 uCamUp;',
    'uniform float uFov;',
    'uniform float uSpeedNorm;',
    'uniform float uBoost;',
    'uniform float uWarmth;',
    'uniform float uPhase;',      // 0..4 連続空サイクル (0:蒼穹, 1:黄金夕焼, 2:星海オーロラ, 3:黎明桜)

    'const float MAX_DIST = 215.0;',
    'const mat2 ROT2 = mat2(0.80, 0.60, -0.60, 0.80);',

    'float spow(float x, float p){ return pow(max(x, 1e-4), p); }',
    'float hash21(vec2 p){',
    '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
    '  p3 += dot(p3, p3.yzx + 33.33);',
    '  return fract((p3.x + p3.y) * p3.z);',
    '}',
    'float noise2(vec2 p){',
    '  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),',
    '             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    'float fbm4(vec2 p){',
    '  float v = 0.0, a = 0.5;',
    '  for(int i=0;i<4;i++){ v += a * noise2(p); p = ROT2 * p * 2.03 + vec2(17.1, 31.7); a *= 0.5; }',
    '  return v;',
    '}',
    'float ridged5(vec2 p){',
    '  float v = 0.0, a = 0.52, w = 1.0;',
    '  for(int i=0;i<5;i++){',
    '    float n = 1.0 - abs(noise2(p) * 2.0 - 1.0);',
    '    n = n * n * w;',
    '    w = clamp(n * 1.72, 0.0, 1.0);',
    '    v += n * a;',
    '    p = ROT2 * p * 2.06 + vec2(7.3, 19.1);',
    '    a *= 0.5;',
    '  }',
    '  return v;',
    '}',

    // S字にうねる壮大な渓谷センターライン
    'float valleyCenter(float z){',
    '  return sin(z * 0.022) * 18.0 + sin(z * 0.0095) * 9.5;',
    '}',

    'float terrainH(vec2 xz){',
    '  float vc = valleyCenter(xz.y);',
    '  float d = abs(xz.x - vc);',
    '  float canyon = smoothstep(5.5, 34.0, d);',
    '  float peaks = ridged5(xz * 0.019 + vec2(1.4, 0.6)) * 34.0;',
    '  float detail = fbm4(xz * 0.085) * 5.2;',
    '  return -3.2 + canyon * (peaks + detail) + smoothstep(22.0, 62.0, d) * 14.0;',
    '}',

    'vec3 calcNormal(vec3 p, float t){',
    '  float e = max(0.18, t * 0.0035);',
    '  float h = terrainH(p.xz);',
    '  return normalize(vec3(h - terrainH(p.xz + vec2(e, 0.0)), e, h - terrainH(p.xz + vec2(0.0, e))));',
    '}',

    'vec3 waterNormal(vec2 xz, float t){',
    '  float eps = max(0.06, 0.0022 * t);',
    '  vec2 p1 = xz * 0.48 + vec2(uTime * 0.42, -uTime * 0.70);',
    '  vec2 p2 = xz * 1.25 + vec2(-uTime * 0.62, uTime * 0.52);',
    '  float w0 = noise2(p1) * 0.58 + noise2(p2) * 0.24;',
    '  float wx = noise2(p1 + vec2(eps, 0.0)) * 0.58 + noise2(p2 + vec2(eps * 2.1, 0.0)) * 0.24;',
    '  float wz = noise2(p1 + vec2(0.0, eps)) * 0.58 + noise2(p2 + vec2(0.0, eps * 2.1)) * 0.24;',
    '  float amp = 0.14 / (1.0 + t * 0.015);',
    '  return normalize(vec3((w0 - wx) * amp / eps, 1.0, (w0 - wz) * amp / eps));',
    '}',

    // 4つの時間帯パレットを滑らかに補間（モードボタン不要の自然な1分間サイクル）
    'void getPalette(out vec3 zen, out vec3 hor, out vec3 sunCol, out vec3 fogCol, out float nightAmt, out vec3 sunDir){',
    '  float ph = mod(uPhase, 4.0);',
    '  float f0 = clamp(1.0 - abs(ph - 0.0), 0.0, 1.0) + clamp(1.0 - abs(ph - 4.0), 0.0, 1.0);',
    '  float f1 = clamp(1.0 - abs(ph - 1.0), 0.0, 1.0);',
    '  float f2 = clamp(1.0 - abs(ph - 2.0), 0.0, 1.0);',
    '  float f3 = clamp(1.0 - abs(ph - 3.0), 0.0, 1.0);',
    '  float invS = 1.0 / max(0.001, f0 + f1 + f2 + f3);',
    '  f0 *= invS; f1 *= invS; f2 *= invS; f3 *= invS;',

    '  // 0:蒼穹の絶景 / 1:黄金夕焼け / 2:星海オーロラ / 3:桜黎明',
    '  zen    = vec3(0.04, 0.20, 0.52)*f0 + vec3(0.14, 0.08, 0.26)*f1 + vec3(0.01, 0.02, 0.08)*f2 + vec3(0.10, 0.14, 0.34)*f3;',
    '  hor    = vec3(0.42, 0.78, 0.98)*f0 + vec3(1.00, 0.44, 0.18)*f1 + vec3(0.05, 0.16, 0.28)*f2 + vec3(0.95, 0.56, 0.68)*f3;',
    '  sunCol = vec3(1.00, 0.96, 0.86)*f0 + vec3(1.00, 0.76, 0.34)*f1 + vec3(0.45, 0.94, 1.00)*f2 + vec3(1.00, 0.82, 0.74)*f3;',
    '  fogCol = vec3(0.32, 0.62, 0.86)*f0 + vec3(0.76, 0.34, 0.26)*f1 + vec3(0.04, 0.12, 0.24)*f2 + vec3(0.62, 0.42, 0.56)*f3;',
    '  nightAmt = f2;',
    '  // ほほえみ(uWarmth)で空がほんのり温かく開花',
    '  hor = mix(hor, hor + vec3(0.22, 0.12, 0.16), uWarmth * 0.45);',
    '  float sunElev = 0.22*f0 + 0.11*f1 + 0.20*f2 + 0.14*f3;',
    '  sunDir = normalize(vec3(0.24 * cos(uTime * 0.05), sunElev, 0.95));',
    '}',

    'vec3 evalSky(vec3 rd, vec3 zen, vec3 hor, vec3 sunCol, float nightAmt, vec3 sunDir){',
    '  float up = clamp(rd.y, 0.0, 1.0);',
    '  vec3 col = mix(hor, zen, spow(up, 0.55));',
    '  float s = max(dot(rd, sunDir), 0.0);',
    '  col += sunCol * spow(s, 7.0) * (0.42 + 0.25 * uWarmth);',
    '  col += sunCol * spow(s, 96.0) * 1.9;',

    '  // 上空の立体雲海（Mie逆光散乱）',
    '  if(rd.y > 0.015){',
    '    vec2 cuv = rd.xz / (rd.y + 0.14) * 1.15 + vec2(0.0, uTime * 0.045);',
    '    float cl = fbm4(cuv);',
    '    float clMask = smoothstep(0.42, 0.82, cl) * smoothstep(0.015, 0.22, rd.y) * smoothstep(0.95, 0.25, rd.y);',
    '    vec3 clCol = mix(hor * 0.92 + vec3(0.18), sunCol * 1.25, spow(s, 3.0) * 0.65);',
    '    col = mix(col, clCol, clMask * (0.58 - 0.35 * nightAmt));',
    '  }',

    '  // 星海オーロラ（夜フェーズ＋ほほえみで優美に揺らめく）',
    '  float aurVis = clamp(nightAmt + uWarmth * 0.32, 0.0, 1.0);',
    '  if(aurVis > 0.02 && rd.y > 0.02){',
    '    float wave = sin(rd.x * 4.8 + uTime * 0.42 + fbm4(rd.xz * 2.0) * 3.0);',
    '    float curtain = smoothstep(0.04, 0.32, rd.y) * smoothstep(0.86, 0.20, rd.y) * smoothstep(-0.1, 0.88, wave);',
    '    vec3 aCol = mix(vec3(0.08, 1.00, 0.74), vec3(0.76, 0.34, 1.00), clamp(rd.y * 2.1, 0.0, 1.0));',
    '    col += aCol * curtain * aurVis * 0.95;',
    '    vec2 sCell = floor(rd.xy * 260.0 + rd.z * 71.0);',
    '    float st = spow(hash21(sCell), 20.0);',
    '    col += vec3(0.90, 0.96, 1.0) * st * nightAmt * smoothstep(0.06, 0.45, rd.y) * 2.1;',
    '  }',
    '  return col;',
    '}',

    // 3D気流ライトストリーム（翼の気流のように後ろへ流れる微光粒）
    'vec3 evalAirflowMotes(vec3 ro, vec3 rd, vec3 sunCol){',
    '  vec3 acc = vec3(0.0);',
    '  for(int i = 0; i < 3; i++){',
    '    float fi = float(i + 1);',
    '    vec3 p = rd * (8.0 * fi) + vec3(ro.x * 0.15, ro.y * 0.12, ro.z * 0.22);',
    '    vec2 cell = floor(p.xy * (1.2 + fi * 0.6) + vec2(0.0, floor(p.z * 0.35)));',
    '    vec2 f = fract(p.xy * (1.2 + fi * 0.6)) - 0.5;',
    '    vec2 off = vec2(hash21(cell + fi * 13.7), hash21(cell + fi * 41.3)) - 0.5;',
    '    float d = length(f - off * 0.65);',
    '    float glow = exp(-d * 13.0) * smoothstep(0.68, 0.99, hash21(cell + 9.2));',
    '    acc += mix(sunCol, vec3(0.55, 0.95, 1.0), 0.45) * glow * (0.28 + 0.65 * uBoost + 0.35 * uWarmth);',
    '  }',
    '  return acc;',
    '}',

    'void main(){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;',
    '  vec3 rd = normalize(uCamForward * uFov + uCamRight * uv.x + uCamUp * uv.y);',
    '  vec3 ro = uCamPos;',

    '  vec3 zen, hor, sunCol, fogCol, sunDir;',
    '  float nightAmt;',
    '  getPalette(zen, hor, sunCol, fogCol, nightAmt, sunDir);',

    '  // 92ステップ適応型レイマーチング',
    '  float t = 0.0;',
    '  float hit = 0.0;',
    '  for(int i = 0; i < 92; i++){',
    '    vec3 p = ro + rd * t;',
    '    float h = terrainH(p.xz);',
    '    float d = p.y - h;',
    '    if(d < 0.05 + t * 0.0018){ hit = 1.0; break; }',
    '    t += max(d * 0.52, 0.25 + t * 0.012);',
    '    if(t > MAX_DIST) break;',
    '  }',

    '  vec3 col = evalSky(rd, zen, hor, sunCol, nightAmt, sunDir);',
    '  float sceneT = MAX_DIST;',

    '  if(hit > 0.5){',
    '    vec3 p = ro + rd * t;',
    '    vec3 n = calcNormal(p, t);',
    '    float diff = max(dot(n, sunDir), 0.0);',
    '    float amb = 0.28 + 0.35 * max(n.y, 0.0);',
    '    float snow = smoothstep(13.0, 24.0, p.y) * smoothstep(0.45, 0.82, n.y);',
    '    vec3 rockCol = mix(vec3(0.08, 0.11, 0.18), vec3(0.24, 0.28, 0.34), clamp((p.y + 2.0) * 0.04, 0.0, 1.0));',
    '    vec3 albedo = mix(rockCol, vec3(0.86, 0.91, 0.98), snow);',
    '    // 夜フェーズだけ渓谷の尾根に繊細なネオン地層脈が灯る',
    '    float vein = smoothstep(0.90, 0.99, abs(sin(p.y * 1.15 + p.z * 0.05))) * nightAmt;',
    '    vec3 lit = albedo * (amb * (hor * 0.65 + 0.25) + diff * sunCol * 1.25);',
    '    lit += mix(vec3(0.10, 0.92, 1.0), vec3(1.0, 0.35, 0.82), 0.5 + 0.5 * sin(p.z * 0.04)) * vein * 0.85;',
    '    float fog = 1.0 - exp(-t * 0.0095);',
    '    col = mix(lit, fogCol, fog);',
    '    sceneT = t;',
    '  }',

    '  // 鏡面リバー（2層波紋 Fresnel 反射＋太陽光スペキュラ）',
    '  float wl = -2.2;',
    '  if(rd.y < -0.002 && ro.y > wl){',
    '    float tw = (wl - ro.y) / rd.y;',
    '    if(tw > 0.0 && tw < sceneT){',
    '      vec3 wp = ro + rd * tw;',
    '      vec3 wn = waterNormal(wp.xz, tw);',
    '      vec3 rrd = reflect(rd, wn);',
    '      vec3 refl = evalSky(rrd, zen, hor, sunCol, nightAmt, sunDir);',
    '      float fres = spow(1.0 - max(dot(-rd, wn), 0.0), 4.2);',
    '      float spec = spow(max(dot(rrd, sunDir), 0.0), 110.0);',
    '      vec3 deep = mix(vec3(0.02, 0.09, 0.18), vec3(0.01, 0.03, 0.09), nightAmt);',
    '      vec3 wcol = mix(deep, refl * 1.12, clamp(0.18 + 0.82 * fres, 0.0, 1.0)) + sunCol * spec * 2.2;',
    '      float fogW = 1.0 - exp(-tw * 0.0095);',
    '      col = mix(wcol, fogCol, fogW);',
    '      sceneT = tw;',
    '    }',
    '  }',

    '  // 雲海層（高度 y ≈ 14.5）を突き抜ける瞬間のボリューメトリック光霧！',
    '  float cloudAlt = 14.5;',
    '  float cloudBand = exp(-abs(ro.y - cloudAlt) * 0.28);',
    '  if(cloudBand > 0.02){',
    '    float mist = fbm4(uv * 2.4 + vec2(uTime * 0.22, -uTime * 0.16));',
    '    vec3 mistCol = mix(hor + vec3(0.25), sunCol * 1.15, 0.45);',
    '    col = mix(col, mistCol, clamp(cloudBand * (0.35 + 0.55 * mist), 0.0, 0.82));',
    '  }',

    '  col += evalAirflowMotes(ro, rd, sunCol);',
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
    '  fragColor = vec4(c * smoothstep(0.68, 1.32, l), 1.0);',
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
    'uniform float uSpeedNorm;',
    'uniform float uBoost;',
    'vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }',
    'void main(){',
    '  vec2 c = vUv - 0.5;',
    '  float d = length(c);',
    '  float ca = (0.0012 + 0.0045 * uSpeedNorm + 0.0055 * uBoost) * d;',
    '  vec3 scene;',
    '  scene.r = texture(uScene, vUv + c * ca).r;',
    '  scene.g = texture(uScene, vUv).g;',
    '  scene.b = texture(uScene, vUv - c * ca).b;',
    '  vec3 bloom = texture(uBloom, vUv).rgb;',
    '  vec3 col = scene + bloom * (0.92 + 0.38 * uBoost);',
    '  col = aces(col * 1.05);',
    '  col = pow(col, vec3(1.0 / 2.2));',
    '  col *= smoothstep(1.02, 0.36, d * (0.82 + 0.14 * uSpeedNorm));',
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
