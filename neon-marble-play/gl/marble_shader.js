(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonMarbleShaders = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // WebGL2 (#version 300 es) 3D 鏡面マーブル迷宮 SDF レイマーチング＋HDRブルーム＋ACESフィルム
  // 盤面の傾き・鏡面反射・穴から透ける絶景空・発光ガラス壁・回転する星結晶・玉の着地影をすべて純GLSLで描画。

  var VERT_FULLSCREEN = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

  var FRAG_SCENE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform int uWorldIdx;
uniform vec4 uBall;        // x, y, z, r
uniform vec3 uBallCol;
uniform vec2 uGoal;        // x, z
uniform vec2 uTilt;        // tiltX, tiltZ
uniform int uWallCount;
uniform int uPitCount;
uniform int uBumperCount;
uniform vec4 uWalls[14];   // cx, cz, hw, hd
uniform vec4 uPits[8];     // cx, cz, r, active
uniform vec4 uStars[3];    // x, y, z, active
uniform vec4 uBumpers[4];  // cx, cz, r, active
uniform float uSmile;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm3(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) { v += a * noise2(p); p = m * p * 2.04 + vec2(9.2, 13.7); a *= 0.5; }
  return v;
}

mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

vec3 getAccent() {
  if (uWorldIdx == 0) return mix(vec3(1.55, 0.58, 0.86), vec3(1.9, 1.45, 0.55), uSmile * 0.5);
  if (uWorldIdx == 1) return mix(vec3(0.22, 1.55, 1.05), vec3(1.4, 0.65, 1.6), uSmile * 0.45);
  if (uWorldIdx == 2) return vec3(0.22, 1.35, 1.85);
  return vec3(1.85, 1.35, 0.35);
}

vec3 renderSky(vec3 rd) {
  float e = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec2 cuv = rd.xz / (abs(rd.y) + 0.35);
  float cloud = smoothstep(0.35, 0.85, fbm3(cuv * 1.15 + vec2(uTime * 0.04, -uTime * 0.03)));
  vec3 col;
  if (uWorldIdx == 0) {
    // サクラ鏡面庭園
    col = mix(vec3(0.14, 0.07, 0.24), vec3(0.75, 0.38, 0.56), smoothstep(0.15, 0.72, e));
    col = mix(col, vec3(1.15, 0.74, 0.78), cloud * 0.55);
  } else if (uWorldIdx == 1) {
    // オーロラ硝子迷宮
    col = mix(vec3(0.02, 0.05, 0.14), vec3(0.06, 0.16, 0.34), e);
    float au = exp(-abs(sin(cuv.x * 1.6 + uTime * 0.4 + cloud * 3.5)) * 3.8);
    col += mix(vec3(0.08, 1.15, 0.78), vec3(0.85, 0.28, 1.25), e) * au * 0.78;
  } else if (uWorldIdx == 2) {
    // 珊瑚の水面神殿
    col = mix(vec3(0.02, 0.14, 0.28), vec3(0.12, 0.62, 0.88), e);
    col = mix(col, vec3(0.62, 0.96, 1.05), cloud * 0.42);
  } else {
    // 黄金の時計盤
    col = mix(vec3(0.10, 0.06, 0.18), vec3(0.85, 0.44, 0.18), smoothstep(0.15, 0.75, e));
    col = mix(col, vec3(1.35, 0.92, 0.42), cloud * 0.48);
  }
  float st = hash21(floor(cuv * 55.0));
  col += vec3(0.95, 0.98, 1.2) * smoothstep(0.992, 0.999, st) * (0.6 + 0.4 * sin(uTime * 3.0 + st * 40.0));
  return col;
}

float sdRoundBox(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}

float sdOctahedron(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

// 盤面＋壁＋穴＋バンパー＋玉＋星結晶の統合SDF（返り値: x=距離, y=材質ID）
// matID: 1=鏡面ボード, 2=ガラス壁, 3=クリスタル玉, 4=星結晶, 5=バンパー
vec2 mapScene(vec3 p) {
  // 1. 鏡面ボード（[-4.4..4.4] x [-0.36..0] x [-6.2..6.2]）＋穴くり抜き
  float dBoard = sdRoundBox(p - vec3(0.0, -0.22, 0.0), vec3(4.52, 0.16, 6.32), 0.06);
  for (int i = 0; i < 8; i++) {
    if (i >= uPitCount) break;
    float dPit = length(p.xz - uPits[i].xy) - uPits[i].z;
    dBoard = max(dBoard, -dPit);
  }
  vec2 res = vec2(dBoard, 1.0);

  // 外周の低いクリスタル枠（4辺）
  float dRimX = sdRoundBox(vec3(abs(p.x) - 4.48, p.y - 0.24, p.z), vec3(0.08, 0.24, 6.34), 0.04);
  float dRimZ = sdRoundBox(vec3(p.x, p.y - 0.24, abs(p.z) - 6.28), vec3(4.52, 0.24, 0.08), 0.04);
  float dWalls = min(dRimX, dRimZ);

  // 2. ステージ内クリスタル壁（最大14本）
  for (int i = 0; i < 14; i++) {
    if (i >= uWallCount) break;
    vec4 w = uWalls[i];
    float dw = sdRoundBox(p - vec3(w.x, 0.34, w.y), vec3(w.z - 0.04, 0.32, w.w - 0.04), 0.06);
    dWalls = min(dWalls, dw);
  }
  if (dWalls < res.x) res = vec2(dWalls, 2.0);

  // 3. クリスタルバンパー
  float dBump = 1e5;
  for (int i = 0; i < 4; i++) {
    if (i >= uBumperCount) break;
    vec4 bm = uBumpers[i];
    vec3 q = p - vec3(bm.x, 0.42, bm.y);
    float dCyl = max(length(q.xz) - bm.z, abs(q.y) - 0.42) - 0.05;
    dBump = min(dBump, dCyl);
  }
  if (dBump < res.x) res = vec2(dBump, 5.0);

  // 4. 回転する黄金の星結晶
  float dStar = 1e5;
  for (int i = 0; i < 3; i++) {
    if (uStars[i].w < 0.5) continue;
    vec3 q = p - uStars[i].xyz;
    q.xz = rot2(uTime * 2.2 + float(i)) * q.xz;
    q.xy = rot2(uTime * 1.4) * q.xy;
    dStar = min(dStar, sdOctahedron(q, 0.42));
  }
  if (dStar < res.x) res = vec2(dStar, 4.0);

  // 5. 光のクリスタル玉
  float dBall = length(p - uBall.xyz) - uBall.w;
  if (dBall < res.x) res = vec2(dBall, 3.0);

  return res;
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(0.008, -0.008);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  ndc.x *= aspect;

  // 縦長スマホでも横長PCでも盤面全体が美しく収まるカメラ距離
  float camDist = aspect < 0.85 ? (15.2 / max(0.55, aspect * 1.12)) : 14.2;
  vec3 ro = vec3(0.0, camDist * 0.92, camDist * 0.48);
  vec3 ta = vec3(0.0, -0.1, 0.2);
  vec3 fwd = normalize(ta - ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd * 1.55 + ndc.x * right + ndc.y * up);

  // 顔の微細な傾き（uTilt）で盤面空間そのものが3D傾斜する！
  float angX = -uTilt.y * 0.17;
  float angZ =  uTilt.x * 0.17;
  ro.yz = rot2(angX) * ro.yz; rd.yz = rot2(angX) * rd.yz;
  ro.xy = rot2(angZ) * ro.xy; rd.xy = rot2(angZ) * rd.xy;

  vec3 accent = getAccent();
  vec3 sunDir = normalize(vec3(0.45, 0.82, 0.35));

  float t = 0.1, hitT = -1.0, hitMat = 0.0;
  for (int i = 0; i < 64; i++) {
    vec2 h = mapScene(ro + rd * t);
    if (h.x < 0.006) { hitT = t; hitMat = h.y; break; }
    t += h.x * 0.92;
    if (t > 45.0) break;
  }

  vec3 col;
  if (hitT < 0.0) {
    col = renderSky(rd);
  } else {
    vec3 p = ro + rd * hitT;
    vec3 n = calcNormal(p);
    vec3 refl = reflect(rd, n);
    float fres = pow(1.0 - max(dot(-rd, n), 0.0), 3.2);
    float diff = max(dot(n, sunDir), 0.0);
    float spec = pow(max(dot(refl, sunDir), 0.0), 48.0);

    if (hitMat < 1.5) {
      // 1. 鏡面オブシディアン＆ガラス盤面（空と玉がくっきり映り込む）
      vec3 skyRefl = renderSky(refl);
      vec2 g = abs(fract(p.xz * 0.5 + 0.5) - 0.5) / 0.5;
      float grid = smoothstep(0.95, 1.0, max(g.x, g.y));
      col = mix(vec3(0.03, 0.05, 0.11), skyRefl, 0.34 + fres * 0.52);
      col += accent * grid * 0.24;

      // 盤面上の玉のソフト影＋発光反射
      float dBallXZ = length(p.xz - uBall.xz);
      float heightFactor = clamp(1.0 - (uBall.y - uBall.w) * 0.22, 0.25, 1.0);
      col *= mix(1.0, 0.35, smoothstep(uBall.w * 1.55, 0.0, dBallXZ) * heightFactor);
      col += uBallCol * exp(-dBallXZ * 1.55) * 0.58 * heightFactor;

      // 穴のエッジ警告リング
      for (int i = 0; i < 8; i++) {
        if (i >= uPitCount) break;
        float dp = abs(length(p.xz - uPits[i].xy) - uPits[i].z);
        col += vec3(1.6, 0.28, 0.48) * exp(-dp * 12.0) * 0.85;
      }

      // 黄金ゴール渦ポータル
      float dg = length(p.xz - uGoal);
      float ang = atan(p.z - uGoal.y, p.x - uGoal.x);
      float vortex = smoothstep(0.95, 0.0, dg) * (0.55 + 0.45 * sin(dg * 14.0 - uTime * 6.0 + ang * 3.0));
      col += vec3(2.2, 1.85, 0.65) * (vortex + exp(-abs(dg - 0.68) * 14.0) * 1.6);

      // 星結晶の下の柔らかい光輪
      for (int i = 0; i < 3; i++) {
        if (uStars[i].w < 0.5) continue;
        col += vec3(1.8, 1.45, 0.45) * exp(-length(p.xz - uStars[i].xz) * 2.2) * 0.45;
      }
      col += vec3(1.0) * spec * 0.45;
    } else if (hitMat < 2.5) {
      // 2. 発光フロストガラス壁
      col = mix(vec3(0.08, 0.12, 0.24), renderSky(refl), 0.45 + fres * 0.45);
      col += accent * (0.35 + fres * 1.15) * (0.65 + 0.35 * smoothstep(0.1, 0.65, p.y));
      col += vec3(1.2) * spec * 0.8;
    } else if (hitMat < 3.5) {
      // 3. 鏡面クリスタル玉（主役！）
      col = mix(uBallCol * 0.45, renderSky(refl) * 1.15, 0.55 + fres * 0.45);
      col += uBallCol * (0.45 + fres * 1.45 + uSmile * 0.4);
      col += vec3(2.2) * pow(max(dot(refl, sunDir), 0.0), 72.0);
    } else if (hitMat < 4.5) {
      // 4. 黄金の星結晶
      col = vec3(2.4, 1.85, 0.45) * (0.75 + diff * 0.6 + fres * 1.1) + vec3(2.0) * spec;
    } else {
      // 5. 発光バンパー
      float pulse = 0.75 + 0.25 * sin(uTime * 5.0);
      col = mix(vec3(0.15, 0.08, 0.28), renderSky(refl), 0.4) + vec3(1.9, 0.35, 1.15) * (0.6 + fres * 1.3) * pulse + vec3(1.4) * spec;
    }
  }

  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  var FRAG_BLOOM_EXTRACT = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uScene; uniform float uThreshold;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  fragColor = vec4(c * smoothstep(uThreshold * 0.7, uThreshold * 1.45, dot(c, vec3(0.2126, 0.7152, 0.0722))), 1.0);
}`;

  var FRAG_BLUR = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uTex; uniform vec2 uDir;
void main() {
  vec2 o1 = uDir * 1.3846153846, o2 = uDir * 3.2307692308;
  fragColor = vec4(
    texture(uTex, vUv).rgb * 0.227027 +
    (texture(uTex, vUv + o1).rgb + texture(uTex, vUv - o1).rgb) * 0.3162162162 +
    (texture(uTex, vUv + o2).rgb + texture(uTex, vUv - o2).rgb) * 0.0702702703, 1.0
  );
}`;

  var FRAG_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uScene; uniform sampler2D uBloom;
uniform float uBloomStrength; uniform float uFlash; uniform float uSmile; uniform float uTime;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 d = vUv - vec2(0.5); float dist = length(d);
  vec3 col = texture(uScene, vUv).rgb + texture(uBloom, vUv).rgb * (uBloomStrength + uSmile * 0.28 + uFlash * 0.45);
  col += vec3(1.1, 0.85, 0.55) * uFlash * (0.16 + dist * 0.32);
  col = pow(max(aces(col * 1.10), vec3(1e-5)), vec3(1.0 / 2.2)) * mix(0.76, 1.0, 1.0 - smoothstep(0.52, 1.2, dist));
  col += (fract(sin(dot(vUv * 800.0 + uTime * 13.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.009;
  fragColor = vec4(col, 1.0);
}`;

  return {
    VERT_FULLSCREEN: VERT_FULLSCREEN,
    FRAG_SCENE: FRAG_SCENE,
    FRAG_BLOOM_EXTRACT: FRAG_BLOOM_EXTRACT,
    FRAG_BLUR: FRAG_BLUR,
    FRAG_COMPOSITE: FRAG_COMPOSITE
  };
}));
