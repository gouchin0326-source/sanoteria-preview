(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaWonderShaders = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // WebGL2 (#version 300 es) 92歩レイマーチング＋HDRマルチパスブルーム＋ACESフィルムトーンマップ
  // 5つの「不思議の国の絶景」をテクスチャ0・3Dモデル0・純GLSLで60fpsリアルタイム描画し、
  // ユーザーの微細な表情（uSmile / uCalm / uPulse / uBoost）に光・空・水面・ゲートがリアルタイム共鳴する。

  var VERT_FULLSCREEN = [
    '#version 300 es',
    'precision highp float;',
    'out vec2 vUv;',
    'void main() {',
    '  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);',
    '  vUv = pos * 0.5 + 0.5;',
    '  gl_Position = vec4(pos, 0.0, 1.0);',
    '}'
  ].join('\n');

  function buildSceneFrag(worldId) {
    var wid = Math.max(0, Math.min(4, Number(worldId) | 0));
    return `#version 300 es
#define WORLD_ID ${wid}
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uFov;
uniform float uSpeedNorm;
uniform float uBoost;
uniform float uSmile;
uniform float uPulse;
uniform vec4 uGates[6];
uniform float uGateState[6];

const float MAX_DIST = 225.0;

float spow(float x, float p) { return pow(max(x, 1e-4), p); }
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
const mat2 ROT2 = mat2(0.80, 0.60, -0.60, 0.80);
float fbm4(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise2(p); p = ROT2 * p * 2.03 + vec2(17.1, 31.7); a *= 0.5; }
  return v;
}
float fbm6(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 6; i++) { v += a * noise2(p); p = ROT2 * p * 2.02 + vec2(11.3, 23.9); a *= 0.5; }
  return v;
}
float ridged4(vec2 p) {
  float v = 0.0, a = 0.52, w = 1.0;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(noise2(p) * 2.0 - 1.0);
    n = n * n * w; w = clamp(n * 1.75, 0.0, 1.0);
    v += n * a; p = ROT2 * p * 2.07 + vec2(7.3, 19.1); a *= 0.5;
  }
  return v;
}
float ridged6(vec2 p) {
  float v = 0.0, a = 0.52, w = 1.0;
  for (int i = 0; i < 6; i++) {
    float n = 1.0 - abs(noise2(p) * 2.0 - 1.0);
    n = n * n * w; w = clamp(n * 1.75, 0.0, 1.0);
    v += n * a; p = ROT2 * p * 2.07 + vec2(7.3, 19.1); a *= 0.5;
  }
  return v;
}

vec3 waterNormal(vec2 xz, float t) {
  float eps = max(0.06, 0.002 * t);
  vec2 p1 = xz * 0.52 + vec2(uTime * 0.36, -uTime * 0.58);
  vec2 p2 = xz * 1.28 + vec2(-uTime * 0.52, uTime * 0.44);
  float w0 = noise2(p1) * 0.55 + noise2(p2) * 0.25;
  float wx = noise2(p1 + vec2(eps, 0.0)) * 0.55 + noise2(p2 + vec2(eps * 2.2, 0.0)) * 0.25;
  float wz = noise2(p1 + vec2(0.0, eps)) * 0.55 + noise2(p2 + vec2(0.0, eps * 2.2)) * 0.25;
  float amp = 0.14 / (1.0 + t * 0.015);
  return normalize(vec3((w0 - wx) * amp / eps, 1.0, (w0 - wz) * amp / eps));
}

float valleyCenter(float z) {
#if WORLD_ID == 0
  return sin(z * 0.021) * 19.0 + sin(z * 0.010) * 9.0;
#elif WORLD_ID == 1
  return sin(z * 0.020) * 18.0;
#elif WORLD_ID == 2
  return sin(z * 0.022) * 23.0 + cos(z * 0.009) * 10.0;
#elif WORLD_ID == 3
  return sin(z * 0.030) * 21.0 + sin(z * 0.014) * 9.0;
#else
  return sin(z * 0.025) * 20.0 + sin(z * 0.011) * 10.0;
#endif
}

vec3 getSunDir() {
#if WORLD_ID == 0
  return normalize(vec3(0.30, 0.20, 0.93));
#elif WORLD_ID == 1
  return normalize(vec3(0.22, 0.30, 0.92));
#elif WORLD_ID == 2
  return normalize(vec3(0.36, 0.48, 0.80));
#elif WORLD_ID == 3
  return normalize(vec3(-0.30, 0.15, 0.94));
#else
  return normalize(vec3(-0.20, 0.18, 0.96));
#endif
}

float mapTerrain(vec2 xz, bool highDetail, out float matTag) {
  matTag = 0.0;
  float vc = valleyCenter(xz.y);
  float d = abs(xz.x - vc);
#if WORLD_ID == 0
  // 0: 鏡湖と桜雲の不思議渓谷
  float hills = highDetail ? fbm6(xz * 0.025 + vec2(2.4, 7.8)) : fbm4(xz * 0.025 + vec2(2.4, 7.8));
  return max(0.0, smoothstep(7.5, 34.0, d) * (hills * 24.0 + ridged4(xz * 0.018 + vec2(6.1, 3.3)) * 18.0) + smoothstep(32.0, 90.0, d) * 14.0 - 0.2);
#elif WORLD_ID == 1
  // 1: オーロラの雲海と星屑の空
  vec2 drift = xz * 0.028 + vec2(uTime * 0.014, 0.0);
  float base = highDetail ? fbm6(drift) : fbm4(drift);
  return spow(base, 1.35) * 18.0 + smoothstep(14.0, 58.0, d) * (12.0 + base * 16.0);
#elif WORLD_ID == 2
  // 2: 珊瑚の月光ラグーン
  float n = highDetail ? fbm6(xz * 0.026 + vec2(5.2, 9.1)) : fbm4(xz * 0.026 + vec2(5.2, 9.1));
  return max(0.0, smoothstep(0.42, 0.85, n) * 24.0 * smoothstep(11.0, 26.0, d) + ridged4(xz * 0.019 + vec2(1.2, 6.4)) * 26.0 * smoothstep(22.0, 58.0, d) - 1.2);
#elif WORLD_ID == 3
  // 3: 黄金の夕焼け渓谷と懐中時計
  float walls = smoothstep(7.2, 26.0, d);
  float rawH = walls * (14.0 + fbm4(xz * 0.024 + vec2(8.2, 4.7)) * 28.0 + (highDetail ? fbm6(xz * 0.09) : noise2(xz * 0.09)) * 3.8);
  return max(0.0, rawH + sin(rawH * 1.15) * 0.62 - 0.3);
#else
  // 4: 氷晶の星宮フィヨルド
  if (d < 11.5) {
    vec2 iceCell = floor(xz / 14.0), iceF = fract(xz / 14.0) - 0.5;
    float r = hash21(iceCell + vec2(3.7, 8.9));
    if (r > 0.72 && abs(iceCell.x * 14.0 + 7.0 - vc) > 3.6) {
      float berg = smoothstep(0.32, 0.04, length(iceF)) * (2.8 + (r - 0.72) * 18.0);
      if (berg > 0.05) { matTag = 1.0; return berg; }
    }
  }
  float cliffs = (highDetail ? ridged6(xz * 0.024 + vec2(11.4, 2.7)) : ridged4(xz * 0.024 + vec2(11.4, 2.7))) * 38.0 + 11.0;
  return max(0.0, smoothstep(10.5, 25.0, d) * cliffs + smoothstep(28.0, 80.0, d) * 16.0 - 0.25);
#endif
}

vec3 calcNormal(vec3 p, float t) {
  float eps = max(0.04, 0.0018 * t), m;
  return normalize(vec3(
    mapTerrain(p.xz - vec2(eps, 0.0), true, m) - mapTerrain(p.xz + vec2(eps, 0.0), true, m),
    2.0 * eps,
    mapTerrain(p.xz - vec2(0.0, eps), true, m) - mapTerrain(p.xz + vec2(0.0, eps), true, m)
  ));
}

vec3 renderSky(vec3 rd) {
  vec3 sunDir = getSunDir();
  float sunAmt = max(dot(rd, sunDir), 0.0), elev = clamp(rd.y, 0.0, 1.0);
  vec3 col = vec3(0.0);
#if WORLD_ID == 0
  // 桜雲＆黄金の夕空＋遠景の雪山シルエット
  col = mix(mix(vec3(1.10, 0.72, 0.70), vec3(0.54, 0.48, 0.76), smoothstep(0.0, 0.26, elev)), vec3(0.09, 0.18, 0.48), smoothstep(0.22, 0.78, elev));
  col += vec3(1.22, 0.72, 0.56) * spow(sunAmt, 5.0) * (0.58 + uSmile * 0.35) + vec3(2.4, 2.0, 1.55) * smoothstep(0.9985, 0.9996, sunAmt);
  if (rd.y > 0.025) {
    float c = smoothstep(0.46, 0.82, fbm4(rd.xz / (rd.y + 0.17) * 1.45 + vec2(uTime * 0.008, 0.0)));
    col = mix(col, mix(vec3(0.98, 0.78, 0.86), vec3(1.28, 0.92, 0.75), spow(sunAmt, 2.0) + uSmile * 0.25), c * 0.54 * smoothstep(0.025, 0.2, rd.y));
  }
  if (rd.z > 0.25) {
    float fx = (rd.x / max(rd.z, 0.25)) + 0.05;
    float peakH = min(0.175, 0.208 * exp(-abs(fx) * 3.1) - 0.012);
    if (rd.y > -0.02 && rd.y < peakH) {
      float snowLine = peakH - 0.052 + noise2(vec2(fx * 28.0, rd.y * 28.0)) * 0.012;
      float isSnow = smoothstep(snowLine - 0.008, snowLine + 0.008, rd.y);
      float sideLit = smoothstep(-0.18, 0.18, fx);
      col = mix(vec3(0.98, 0.78, 0.82), mix(mix(vec3(0.24, 0.26, 0.46), vec3(0.48, 0.36, 0.52), sideLit), mix(vec3(0.78, 0.84, 0.98), vec3(1.25, 0.96, 0.90), sideLit), isSnow), smoothstep(0.0, 0.075, rd.y) * 0.86);
    }
  }
#elif WORLD_ID == 1
  // 揺らめくオーロラカーテン＆満天の星（ほほえみでバラ色に温まる）
  col = mix(vec3(0.04, 0.13, 0.26), vec3(0.006, 0.012, 0.045), smoothstep(0.0, 0.55, elev));
  if (rd.y > 0.02) {
    vec2 auv = rd.xz / (rd.y + 0.26);
    float c1 = exp(-abs(sin(auv.x * 1.4 + uTime * 0.35 + fbm4(auv * 0.65 + uTime * 0.06) * 4.5)) * 4.2) * smoothstep(0.03, 0.24, rd.y) * smoothstep(0.88, 0.28, rd.y);
    float c2 = exp(-abs(sin(auv.x * 2.1 - uTime * 0.28 + fbm4(auv * 0.9 - uTime * 0.05) * 4.0)) * 5.0) * smoothstep(0.05, 0.32, rd.y) * smoothstep(0.92, 0.35, rd.y);
    vec3 au1 = mix(vec3(0.06, 1.05, 0.72), vec3(1.15, 0.48, 0.82), uSmile * 0.65);
    vec3 au2 = mix(vec3(0.75, 0.22, 1.18), vec3(1.25, 0.86, 0.42), uSmile * 0.55);
    col += mix(au1, vec3(0.14, 0.65, 1.25), elev * 1.3) * c1 * (0.95 + uSmile * 0.35) + mix(au2, vec3(0.18, 0.95, 1.15), elev) * c2 * 0.72;
  }
  col += vec3(0.95, 0.98, 1.2) * smoothstep(0.9984, 0.9996, sunAmt) * 2.4 + vec3(0.22, 0.48, 0.96) * spow(sunAmt, 16.0) * 0.45;
  if (rd.y > 0.06) {
    float s = hash21(floor(rd.xz / (rd.y + 0.35) * 140.0));
    col += vec3(0.82, 0.92, 1.18) * smoothstep(0.9935, 0.9992, s) * smoothstep(0.06, 0.32, rd.y) * (0.65 + 0.35 * sin(uTime * 3.2 + s * 60.0)) * 2.4;
  }
#elif WORLD_ID == 2
  // 澄みわたる南国珊瑚礁の青い空と白雲
  col = mix(mix(vec3(0.74, 0.93, 1.04), vec3(0.22, 0.60, 0.96), smoothstep(0.0, 0.28, elev)), vec3(0.05, 0.28, 0.78), smoothstep(0.24, 0.80, elev));
  col += vec3(1.15, 1.08, 0.90) * spow(sunAmt, 12.0) * (0.45 + uSmile * 0.25) + vec3(2.8, 2.6, 2.2) * smoothstep(0.9986, 0.9997, sunAmt);
  if (rd.y > 0.025) {
    float c = smoothstep(0.44, 0.78, fbm4(rd.xz / (rd.y + 0.16) * 1.35 + vec2(uTime * 0.008, -uTime * 0.01)));
    col = mix(col, mix(vec3(0.86, 0.92, 0.99), vec3(1.26, 1.22, 1.16), spow(sunAmt, 2.0) * 0.6 + 0.4), c * 0.78 * smoothstep(0.025, 0.18, rd.y));
  }
#elif WORLD_ID == 3
  // 黄金と紅紫のマジックアワー
  col = mix(mix(vec3(1.18, 0.50, 0.20), vec3(0.48, 0.24, 0.40), smoothstep(0.0, 0.28, elev)), vec3(0.07, 0.09, 0.26), smoothstep(0.22, 0.76, elev));
  col += vec3(1.25, 0.48, 0.16) * spow(sunAmt, 5.0) * (0.85 + uSmile * 0.3) + vec3(1.85, 1.1, 0.55) * spow(sunAmt, 48.0) * 1.6 + vec3(3.0, 2.2, 1.3) * smoothstep(0.9982, 0.9995, sunAmt);
  if (rd.y > 0.02) {
    float c = smoothstep(0.46, 0.80, fbm4(rd.xz / (rd.y + 0.16) * 1.4 + vec2(-uTime * 0.012, uTime * 0.008)));
    col = mix(col, mix(vec3(0.44, 0.22, 0.34), vec3(1.45, 0.68, 0.28), spow(sunAmt, 2.0)), c * 0.65 * smoothstep(0.02, 0.18, rd.y));
  }
#else
  // 氷晶フィヨルドの澄んだ銀青トワイライト＆星空
  col = mix(mix(vec3(0.82, 0.90, 0.98), vec3(0.26, 0.44, 0.66), smoothstep(0.0, 0.28, elev)), vec3(0.06, 0.14, 0.32), smoothstep(0.22, 0.75, elev));
  col += vec3(1.05, 0.95, 0.84) * spow(sunAmt, 9.0) * (0.55 + uSmile * 0.28) + vec3(2.2, 2.05, 1.85) * smoothstep(0.9985, 0.9996, sunAmt);
  if (rd.y > 0.02) {
    float c = smoothstep(0.45, 0.82, fbm4(rd.xz / (rd.y + 0.2) * 1.5 + vec2(uTime * 0.007, 0.0)));
    col = mix(col, vec3(0.78, 0.86, 0.96), c * 0.55 * smoothstep(0.02, 0.2, rd.y));
  }
#endif
  return col;
}

vec3 shadeWorld(vec3 p, vec3 n, vec3 rd, float matTag, float t) {
  vec3 sunDir = getSunDir();
  float vc = valleyCenter(p.z), d = abs(p.x - vc);
#if WORLD_ID == 0
  if (p.y < 0.32) {
    vec3 wn = waterNormal(p.xz * 1.1, t);
    float fresnel = clamp(0.14 + 0.86 * spow(1.0 - max(dot(-rd, wn), 0.0), 4.0), 0.0, 1.0);
    return mix(vec3(0.08, 0.24, 0.34), renderSky(reflect(rd, wn)), fresnel * 0.90) + vec3(1.95, 1.4, 1.2) * spow(max(dot(reflect(rd, wn), sunDir), 0.0), 95.0) * 1.5;
  }
  float tn = fbm4(p.xz * 0.32);
  float sc = smoothstep(0.50 - uSmile * 0.08, 0.72, fbm4(p.xz * 0.095 + vec2(12.3, 4.1))) * smoothstep(18.0, 2.0, p.y) * smoothstep(0.50, 0.78, n.y);
  vec3 albedo = mix(
    mix(mix(vec3(0.28, 0.26, 0.28), mix(vec3(0.08, 0.22, 0.14), vec3(0.18, 0.36, 0.20), tn), smoothstep(0.45, 0.72, n.y)),
        mix(vec3(0.98, 0.68, 0.80), vec3(1.08, 0.84, 0.90), tn), sc * 0.95),
    vec3(0.92, 0.94, 1.0), smoothstep(0.68, 0.86, n.y + (p.y - 22.0) * 0.03) * 0.65
  );
  vec3 col = albedo * (vec3(1.48, 1.14, 0.98) * max(dot(n, sunDir), 0.0) + vec3(0.42, 0.44, 0.68) * clamp(0.5 + 0.5 * n.y, 0.0, 1.0) * 0.65);
  return mix(col, vec3(1.0, 0.86, 0.90), smoothstep(6.5, 0.6, p.y) * smoothstep(0.35, 0.75, fbm4(p.xz * 0.05 + uTime * 0.03)) * 0.50);
#elif WORLD_ID == 1
  vec3 col = mix(vec3(0.06, 0.10, 0.24), vec3(0.64, 0.80, 1.0), clamp(dot(n, sunDir) * 0.55 + 0.45, 0.0, 1.0));
  vec3 tint = mix(vec3(0.08, 0.88, 0.70), vec3(0.92, 0.34, 0.86), 0.5 + 0.5 * sin(p.x * 0.04 + p.z * 0.02 + uTime * 0.7) + uSmile * 0.35);
  col += tint * (0.28 + 0.35 * n.y) * 0.58;
  return col + vec3(0.70, 0.94, 1.35) * (spow(max(dot(rd, sunDir), 0.0), 5.0) * 0.55 + spow(1.0 - max(dot(-rd, n), 0.0), 2.8) * 0.42);
#elif WORLD_ID == 2
  if (p.y < 0.22) {
    vec3 wn = waterNormal(p.xz * 1.15, t);
    float reefNoise = fbm4(p.xz * 0.032 + vec2(4.0, 2.0));
    float shallow = clamp(smoothstep(7.0, 20.0, d) * 0.75 + smoothstep(0.45, 0.78, reefNoise) * 0.55, 0.0, 1.0);
    vec3 col = mix(mix(vec3(0.01, 0.16, 0.42), vec3(0.04, 0.74, 0.70), shallow), renderSky(reflect(rd, wn)), clamp(0.06 + 0.94 * spow(1.0 - max(dot(-rd, wn), 0.0), 4.2), 0.0, 1.0) * 0.78) + vec3(2.2, 2.0, 1.65) * spow(max(dot(reflect(rd, wn), sunDir), 0.0), 140.0) * 1.7;
    return mix(col, vec3(0.95, 0.99, 1.0), smoothstep(0.68, 0.76, reefNoise) * smoothstep(0.84, 0.75, reefNoise) * smoothstep(0.45, 0.85, noise2(p.xz * 1.2 + uTime * 0.4)) * 0.65);
  }
  float tex = fbm4(p.xz * 0.5);
  vec3 albedo = mix(mix(mix(vec3(0.06, 0.30, 0.12), vec3(0.16, 0.48, 0.17), tex), mix(vec3(0.24, 0.22, 0.20), vec3(0.38, 0.34, 0.30), tex), smoothstep(0.72, 0.45, n.y)), vec3(0.96, 0.90, 0.74), smoothstep(2.4, 0.4, p.y) * smoothstep(0.55, 0.85, n.y));
  return albedo * (vec3(1.55, 1.48, 1.32) * max(dot(n, sunDir), 0.0) + vec3(0.25, 0.48, 0.78) * clamp(0.5 + 0.5 * n.y, 0.0, 1.0) * 0.65);
#elif WORLD_ID == 3
  if (p.y < 0.38) {
    vec3 wn = waterNormal(p.xz * 1.1, t);
    return mix(vec3(0.12, 0.08, 0.10), renderSky(reflect(rd, wn)), clamp(0.14 + 0.86 * spow(1.0 - max(dot(-rd, wn), 0.0), 4.0), 0.0, 1.0)) + vec3(2.0, 1.15, 0.48) * spow(max(dot(reflect(rd, wn), sunDir), 0.0), 90.0) * 1.8;
  }
  float grain = fbm4(p.xz * 0.35 + vec2(0.0, p.y * 0.2));
  vec3 albedo = mix(mix(vec3(0.68, 0.28, 0.16), vec3(0.86, 0.49, 0.26), sin(p.y * 1.85 + grain * 2.2) * 0.5 + 0.5), vec3(0.42, 0.15, 0.13), smoothstep(0.7, 0.95, grain) * 0.55);
  return albedo * (vec3(1.65, 0.88, 0.44) * max(dot(n, sunDir), 0.0) + vec3(0.28, 0.22, 0.44) * clamp(0.5 + 0.5 * n.y, 0.0, 1.0) * 0.6) + vec3(1.4, 1.05, 0.35) * smoothstep(0.55, 0.0, abs(d - 8.2)) * smoothstep(4.5, 0.5, p.y) * (0.55 + uSmile * 0.6);
#else
  if (p.y < 0.22 && matTag < 0.5) {
    vec3 wn = normalize(mix(vec3(0.0, 1.0, 0.0), waterNormal(p.xz * 0.75, t), 0.42));
    return mix(vec3(0.02, 0.09, 0.16), renderSky(reflect(rd, wn)), clamp(0.14 + 0.86 * spow(1.0 - max(dot(-rd, wn), 0.0), 4.0), 0.0, 1.0) * 0.92) + vec3(1.6, 1.55, 1.45) * spow(max(dot(reflect(rd, wn), sunDir), 0.0), 120.0) * 1.4;
  }
  if (matTag > 0.5) {
    return mix(vec3(0.28, 0.72, 0.95), vec3(0.95, 0.98, 1.06), max(dot(n, sunDir), 0.0) * 0.7 + 0.25) + vec3(0.45, 0.92, 1.2) * spow(1.0 - max(dot(-rd, n), 0.0), 2.5) * (0.5 + uPulse * 0.8);
  }
  float detail = fbm4(p.xz * 0.42);
  vec3 albedo = mix(mix(mix(vec3(0.09, 0.11, 0.15), vec3(0.20, 0.22, 0.27), detail), vec3(0.12, 0.24, 0.16), smoothstep(14.0, 3.0, p.y) * smoothstep(0.55, 0.78, n.y)), vec3(0.90, 0.95, 1.02), smoothstep(0.62, 0.84, n.y + (p.y - 16.0) * 0.018));
  return albedo * (vec3(1.32, 1.26, 1.18) * max(dot(n, sunDir), 0.0) + vec3(0.30, 0.44, 0.64) * clamp(0.5 + 0.5 * n.y, 0.0, 1.0) * 0.72);
#endif
}

vec3 applyAtmosphere(vec3 col, vec3 rd, float t) {
  float sunAmt = max(dot(rd, getSunDir()), 0.0);
#if WORLD_ID == 0
  float f = 1.0 - exp(-spow(t * 0.0062, 1.35)); vec3 fc = mix(vec3(0.86, 0.70, 0.78), vec3(1.12, 0.82, 0.72), spow(sunAmt, 3.5));
#elif WORLD_ID == 1
  float f = 1.0 - exp(-spow(t * 0.0065, 1.35)); vec3 fc = mix(vec3(0.05, 0.14, 0.28), vec3(0.18, 0.42, 0.56), spow(sunAmt, 3.0));
#elif WORLD_ID == 2
  float f = 1.0 - exp(-spow(t * 0.0046, 1.35)); vec3 fc = mix(vec3(0.56, 0.84, 0.98), vec3(0.92, 0.96, 1.0), spow(sunAmt, 4.0));
#elif WORLD_ID == 3
  float f = 1.0 - exp(-spow(t * 0.0065, 1.35)); vec3 fc = mix(vec3(0.66, 0.35, 0.32), vec3(1.24, 0.65, 0.30), spow(sunAmt, 3.5));
#else
  float f = 1.0 - exp(-spow(t * 0.0058, 1.35)); vec3 fc = mix(vec3(0.62, 0.74, 0.88), vec3(0.92, 0.94, 0.96), spow(sunAmt, 3.5));
#endif
  return mix(col, fc, clamp(f, 0.0, 0.97));
}

// 不思議の国の黄金ポケットウォッチ・光の輪ゲート（ほほえみやまばたきで黄金に花開く）
vec3 renderWonderPortals(vec3 ro, vec3 rd, float maxT) {
  vec3 glowAccum = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 g = uGates[i];
    if (g.w <= 0.1) continue;
    if (abs(rd.z) > 0.0005) {
      float tPlane = (g.z - ro.z) / rd.z;
      if (tPlane > 0.4 && tPlane < maxT) {
        vec2 rel = (ro + rd * tPlane).xy - g.xy;
        float r = length(rel), ang = atan(rel.y, rel.x), ringDist = abs(r - g.w), distFade = exp(-tPlane * 0.0072);
        float dirSign = (((i % 2) == 0) ? 1.0 : -1.0) * (1.0 - uPulse * 2.0);
        float seg = 0.72 + 0.28 * smoothstep(-0.2, 0.3, sin(ang * 12.0 + uTime * 2.2 * dirSign));
        float passed = uGateState[i];
        vec3 colA = mix(vec3(1.75, 0.58, 0.95), vec3(2.2, 1.75, 0.68), uSmile);
        vec3 colB = mix(vec3(0.18, 1.35, 1.85), vec3(2.1, 0.78, 1.15), uSmile);
        vec3 finalCol = mix(mix(colA, colB, 0.5 + 0.5 * sin(ang * 2.0 - uTime * 1.8 + float(i))), vec3(2.5, 2.1, 1.0), passed);
        float ticks = smoothstep(0.94, 0.995, abs(cos(ang * 6.0))) * exp(-abs(r - g.w * 0.86) * 3.8);
        glowAccum += finalCol * (exp(-ringDist * 4.2) * seg * 2.1 + exp(-ringDist * 0.85) * 0.52 * (0.9 + passed * 1.4 + uPulse * 0.9) + smoothstep(g.w, g.w * 0.1, r) * 0.06 + ticks * 1.4) * distFade;
      }
    }
  }
  return glowAccum;
}

// 桜吹雪・星くず・光の粒子ストリーム
vec3 renderLightDust(vec3 ro, vec3 rd) {
  float intensity = clamp(0.45 + uSpeedNorm * 0.65 + uBoost * 0.75 + uSmile * 0.55, 0.0, 1.6);
  vec3 accum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    float layer = float(i) + 1.0;
    float t = layer * 5.2 + fract(-ro.z * 0.18 + layer * 0.27) * 5.2;
    vec3 p = ro + rd * t;
    vec3 cell = floor(p / vec3(4.5, 4.5, 9.0)), f = fract(p / vec3(4.5, 4.5, 9.0)) - 0.5;
    float rnd = hash21(cell.xy + cell.z * 19.3);
    if (rnd > 0.70) {
      float streak = exp(-length(f.xy - (hash22(cell.xy + cell.z * 7.1) - 0.5) * 0.55) * 22.0) * smoothstep(0.5, 0.1, abs(f.z));
      vec3 col = mix(vec3(1.85, 0.98, 1.25), vec3(2.3, 1.9, 0.85), step(0.84, rnd));
      accum += col * streak * intensity * (0.45 / layer);
    }
  }
  return accum;
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  ndc.x *= uResolution.x / max(uResolution.y, 1.0);
  float tanHalfFov = tan(radians(uFov) * 0.5);
  vec3 rd = normalize(uCamForward + ndc.x * tanHalfFov * uCamRight + ndc.y * tanHalfFov * uCamUp);
  vec3 ro = uCamPos;

  float t = 0.25, hitT = -1.0, hitMat = 0.0, prevT = t;
  for (int i = 0; i < 92; i++) {
    vec3 p = ro + rd * t;
    float mTag = 0.0;
    float diff = p.y - mapTerrain(p.xz, false, mTag);
    if (diff < 0.03) {
      float lo = prevT, hi = t;
      for (int b = 0; b < 4; b++) {
        float mid = 0.5 * (lo + hi), mm;
        vec3 mp = ro + rd * mid;
        if (mp.y - mapTerrain(mp.xz, true, mm) < 0.0) { hi = mid; hitMat = mm; } else { lo = mid; }
      }
      hitT = 0.5 * (lo + hi);
      break;
    }
    prevT = t;
    float dt = max(0.08, diff * 0.42 + t * 0.014);
    if (rd.y > 0.22 && p.y > 62.0) break;
    t += dt;
    if (t > MAX_DIST) break;
  }

  vec3 color;
  float sceneDepth = MAX_DIST;
  if (hitT > 0.0) {
    sceneDepth = hitT;
    vec3 hitP = ro + rd * hitT;
    color = applyAtmosphere(shadeWorld(hitP, calcNormal(hitP, hitT), rd, hitMat, hitT), rd, hitT);
  } else {
    color = renderSky(rd);
  }
  color += renderWonderPortals(ro, rd, sceneDepth) + renderLightDust(ro, rd);
  fragColor = vec4(max(color, vec3(0.0)), 1.0);
}`;
  }

  var FRAG_BLOOM_EXTRACT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform float uThreshold;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  fragColor = vec4(c * smoothstep(uThreshold * 0.7, uThreshold * 1.45, dot(c, vec3(0.2126, 0.7152, 0.0722))), 1.0);
}`;

  var FRAG_BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec2 o1 = uDir * 1.3846153846, o2 = uDir * 3.2307692308;
  fragColor = vec4(
    texture(uTex, vUv).rgb * 0.227027 +
    (texture(uTex, vUv + o1).rgb + texture(uTex, vUv - o1).rgb) * 0.3162162162 +
    (texture(uTex, vUv + o2).rgb + texture(uTex, vUv - o2).rgb) * 0.0702702703,
    1.0
  );
}`;

  var FRAG_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomStrength;
uniform float uSpeedNorm;
uniform float uBoost;
uniform float uFlash;
uniform float uSmile;
uniform float uTime;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 dir = vUv - vec2(0.5);
  float dist = length(dir);
  float blurAmt = clamp((uSpeedNorm - 0.35) * 0.015 + uBoost * 0.020, 0.0, 0.032) * dist;
  vec3 sceneCol = vec3(0.0);
  if (blurAmt > 0.0008) {
    for (int i = 0; i < 6; i++) sceneCol += texture(uScene, vUv - dir * blurAmt * (float(i) / 5.0)).rgb;
    sceneCol /= 6.0;
  } else {
    sceneCol = texture(uScene, vUv).rgb;
  }
  float ca = (0.001 + uBoost * 0.0045) * dist;
  if (ca > 0.0005) {
    sceneCol.r = mix(sceneCol.r, texture(uScene, vUv + dir * ca).r, 0.6);
    sceneCol.b = mix(sceneCol.b, texture(uScene, vUv - dir * ca).b, 0.6);
  }
  vec3 warmTint = mix(vec3(0.18, 0.62, 0.85), vec3(1.15, 0.78, 0.45), uSmile);
  vec3 col = sceneCol + texture(uBloom, vUv).rgb * (uBloomStrength + uBoost * 0.4 + uSmile * 0.32) + warmTint * uFlash * (0.24 + dist * 0.45);
  col = pow(max(aces(col * 1.12), vec3(1e-5)), vec3(1.0 / 2.2)) * mix(0.72, 1.0, 1.0 - smoothstep(0.48, 1.18, dist * (1.02 + uBoost * 0.16)));
  col += (fract(sin(dot(vUv * 800.0 + uTime * 17.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.010;
  fragColor = vec4(col, 1.0);
}`;

  return {
    VERT_FULLSCREEN: VERT_FULLSCREEN,
    buildSceneFrag: buildSceneFrag,
    FRAG_BLOOM_EXTRACT: FRAG_BLOOM_EXTRACT,
    FRAG_BLUR: FRAG_BLUR,
    FRAG_COMPOSITE: FRAG_COMPOSITE
  };
}));
