(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballShaders = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON PINBALL: COSMOS — 聖域1(WORLD) WebGL2 HDR 3D宇宙ガラス・ピンボールテーブルシェーダー
  // ・深宇宙星雲＆星空の上に浮かぶ黒曜石ガラス盤面＋解析的3Dクロームプラズマ球(最大6球)＋立体ポップバンパー(5基)
  // ・白飛びゼロのブルーム閾値(1.12..1.98)で、バンパー発光・マルチボール・フィーバー虹色リムが宝石のように輝く！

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

  var FRAG_SCENE = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform vec2 uResolution;',
    'uniform float uTime, uFov, uFever, uFeverGauge, uPlunger;',
    'uniform vec3 uCamPos, uCamForward, uCamRight, uCamUp;',
    'uniform vec4 uBalls[6];',      // x, z, active(>0), hue
    'uniform vec4 uBumpers[5];',    // x, z, r, flash
    'uniform vec3 uBumperCols[5];',
    'uniform vec4 uTargets[4];',    // x, z, up(0/1), flash
    'uniform vec4 uFlippers[2];',   // px, pz, ang, len
    'uniform vec4 uSlingFlash;',    // x = leftFlash, y = rightFlash, z = vortexFlash, w = vortexSpin

    'const mat2 ROT2 = mat2(0.80, 0.60, -0.60, 0.80);',
    'float hash21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }',
    'float noise2(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x), u.y); }',
    'float fbm3(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<3;i++){ v+=a*noise2(p); p=ROT2*p*2.05+vec2(13.7,29.1); a*=0.5; } return v; }',
    'vec3 hue2rgb(float h){ return clamp(abs(fract(h+vec3(0.0,0.667,0.333))*6.0-3.0)-1.0, 0.0, 1.0); }',
    'float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-5),0.0,1.0); return length(pa-ba*h); }',

    'vec3 evalCosmos(vec3 rd){',
    '  vec2 uv = rd.xz / (abs(rd.y) + 0.35);',
    '  float n1 = fbm3(uv * 0.45 + vec2(uTime * 0.015, -uTime * 0.01));',
    '  float n2 = fbm3(uv * 0.95 - vec2(uTime * 0.02, uTime * 0.014));',
    '  vec3 neb = vec3(0.015, 0.02, 0.07) + vec3(0.06, 0.14, 0.32) * smoothstep(0.32, 0.85, n1) + vec3(0.28, 0.06, 0.26) * smoothstep(0.45, 0.92, n2);',
    '  if(uFever > 0.05) neb += hue2rgb(uTime * 0.22 + n1 * 0.5) * 0.14 * uFever;',
    '  vec2 sc = floor(rd.xz * 260.0 + rd.y * 83.0);',
    '  float st = pow(max(hash21(sc), 1e-4), 24.0);',
    '  float tw = 0.65 + 0.35 * sin(uTime * 3.5 + hash21(sc + 7.1) * 6.28);',
    '  return neb + vec3(0.85, 0.94, 1.0) * st * tw * 1.4;',
    '}',

    'float tableMask(vec2 p){',
    '  float box = max(abs(p.x) - 10.35, max(p.y - 18.2, -p.y - 18.2));',
    '  if(p.y < -8.0){',
    '    float arch = length(vec2(p.x / 10.35, (p.y + 8.0) / 10.35)) - 1.0;',
    '    return max(arch * 10.35, p.y - 18.2);',
    '  }',
    '  return box;',
    '}',

    'void main(){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;',
    '  vec3 rd = normalize(uCamForward * uFov + uCamRight * uv.x + uCamUp * uv.y);',
    '  vec3 ro = uCamPos;',
    '  vec3 col = evalCosmos(rd);',
    '  float bestT = 1e5;',

    '  // 1) 黒曜石ガラス・コズミックテーブル盤面（y = 0）',
    '  if(rd.y < -0.001){',
    '    float tp = -ro.y / rd.y;',
    '    if(tp > 0.0 && tp < bestT){',
    '      vec3 hp = ro + rd * tp;',
    '      vec2 p = hp.xz;',
    '      float dTab = tableMask(p);',
    '      if(dTab < 0.55){',
    '        bestT = tp;',
    '        // 外枠ネオンレール（フィーバー中は虹色オーバードライブ！）',
    '        vec3 railCol = mix(vec3(0.14, 0.88, 1.0), hue2rgb(uTime * 0.4 + p.y * 0.04) * 1.4, uFever);',
    '        if(dTab > 0.0){',
    '          col = mix(col, railCol * 1.45, smoothstep(0.55, 0.0, dTab));',
    '        } else {',
    '          // 深宇宙を透かす黒曜石ガラス＋繊細な星座グリッド',
    '          vec3 refl = evalCosmos(reflect(rd, vec3(0.0, 1.0, 0.0))) * 0.42;',
    '          vec2 g = abs(fract(p * 0.45 - 0.5) - 0.5) / 0.45;',
    '          float grid = exp(-min(g.x, g.y) * 16.0) * 0.22;',
    '          vec3 glass = vec3(0.018, 0.028, 0.065) + refl + railCol * grid;',

    '          // 外周インナートリム発光',
    '          glass += railCol * exp(dTab * 3.8) * 1.35;',

    '          // プランジャーレーン仕切り壁（x = 8.35, z = -8.2..16.5）',
    '          float dLane = sdSeg(p, vec2(8.35, -8.2), vec2(8.35, 16.5));',
    '          glass += vec3(0.22, 0.85, 1.0) * exp(-dLane * 6.0) * 1.25;',

    '          // スプリング・プランジャー（右レーン下部で発光圧縮！）',
    '          float plTop = 16.2 + uPlunger * 1.4;',
    '          float dPl = sdSeg(p, vec2(9.18, plTop), vec2(9.18, 17.9));',
    '          vec3 plCol = mix(vec3(0.2, 0.9, 1.0), vec3(1.0, 0.45, 0.15), uPlunger);',
    '          glass += plCol * exp(-dPl * 3.6) * (1.2 + uPlunger * 1.4);',

    '          // インレーンガイドレール',
    '          float dGL = sdSeg(p, vec2(-10.0, 10.4), vec2(-4.9, 13.6));',
    '          float dGR = sdSeg(p, vec2(8.35, 10.4), vec2(3.3, 13.6));',
    '          glass += railCol * (exp(-dGL * 6.0) + exp(-dGR * 6.0)) * 1.15;',

    '          // 2基のスリングショット（被弾時に電撃フラッシュ！）',
    '          float dSL = sdSeg(p, vec2(-8.1, 5.0), vec2(-5.2, 10.2));',
    '          float dSR = sdSeg(p, vec2(6.5, 5.0), vec2(3.6, 10.2));',
    '          glass += mix(vec3(1.0, 0.25, 0.72), vec3(2.2), uSlingFlash.x) * exp(-dSL * 4.2) * (1.2 + uSlingFlash.x * 2.0);',
    '          glass += mix(vec3(0.18, 0.95, 1.0), vec3(2.2), uSlingFlash.y) * exp(-dSR * 4.2) * (1.2 + uSlingFlash.y * 2.0);',

    '          // 中央ダイエジェティック FEVER 進行リング（盤面中央に埋め込まれた光輪！）',
    '          vec2 fc = p - vec2(-0.8, 2.2);',
    '          float fr = length(fc);',
    '          float fang = (atan(fc.y, fc.x) + 3.14159) / 6.283185;',
    '          float fRing = exp(-abs(fr - 3.2) * 5.2);',
    '          float fFill = step(fang, max(uFeverGauge, uFever));',
    '          vec3 fCol = mix(vec3(0.18, 0.92, 1.0), vec3(1.0, 0.82, 0.22), uFeverGauge + uFever);',
    '          glass += fCol * fRing * (0.28 + 1.55 * fFill);',

    '          // 中央上部ワープ・ブラックホール・ヴォルテックス (-0.8, -12.8)',
    '          vec2 vc = p - vec2(-0.8, -12.8);',
    '          float vr = length(vc);',
    '          float va = atan(vc.y, vc.x);',
    '          float spiral = 0.5 + 0.5 * sin(va * 4.0 + vr * 3.8 - uSlingFlash.w * 3.0);',
    '          float vRing = exp(-abs(vr - 1.35) * 4.2);',
    '          glass = mix(glass, vec3(0.01, 0.0, 0.04), smoothstep(1.3, 0.2, vr));',
    '          glass += mix(vec3(0.75, 0.28, 1.0), vec3(1.0, 0.85, 0.25), spiral) * (vRing * (1.6 + uSlingFlash.z * 2.4) + exp(-vr * 1.4) * spiral * 0.9);',

    '          // 4基のドロップターゲット（倒すと消灯、全消しでマルチボール！）',
    '          for(int t = 0; t < 4; t++){',
    '            float dT = length(p - uTargets[t].xy);',
    '            float up = uTargets[t].z;',
    '            float fl = uTargets[t].w;',
    '            vec3 tCol = mix(vec3(0.18, 1.0, 0.58), vec3(2.2, 1.9, 0.8), fl);',
    '            glass += tCol * exp(-dT * 2.6) * (0.22 + up * 1.45 + fl * 2.0);',
    '          }',

    '          // 5基のポップバンパーからのガラス面照り返し光',
    '          for(int b = 0; b < 5; b++){',
    '            float dB = length(p - uBumpers[b].xy) - uBumpers[b].z;',
    '            float fl = uBumpers[b].w;',
    '            glass += uBumperCols[b] * exp(-max(dB, 0.0) * 1.35) * (0.55 + fl * 1.8);',
    '          }',

    '          // 最大6球のボールからのガラス面ポイントライト反射！',
    '          for(int i = 0; i < 6; i++){',
    '            if(uBalls[i].z < 0.5) continue;',
    '            float dBall = length(p - uBalls[i].xy);',
    '            vec3 bCol = mix(vec3(0.35, 0.95, 1.0), hue2rgb(uBalls[i].w + uTime * 0.2), 0.45 + 0.55 * uFever);',
    '            glass += bCol * exp(-dBall * 1.3) * 0.95;',
    '          }',

    '          // 2基の3Dネオン・フリッパー',
    '          for(int f = 0; f < 2; f++){',
    '            vec2 fp = uFlippers[f].xy;',
    '            float fa = uFlippers[f].z;',
    '            float flen = uFlippers[f].w;',
    '            vec2 fe = fp + vec2(cos(fa), sin(fa)) * flen;',
    '            float dF = sdSeg(p, fp, fe);',
    '            if(dF < 0.44){',
    '              float bevel = smoothstep(0.44, 0.14, dF);',
    '              vec3 fMat = mix(vec3(0.22, 0.95, 1.0), vec3(0.95, 0.98, 1.0), bevel * 0.75);',
    '              glass = mix(glass, fMat * 1.45, smoothstep(0.44, 0.34, dF));',
    '            } else {',
    '              glass += vec3(0.18, 0.92, 1.0) * exp(-(dF - 0.44) * 5.0) * 0.85;',
    '            }',
    '          }',

    '          col = glass;',
    '        }',
    '      }',
    '    }',
    '  }',

    '  // 2) 立体3Dクリスタル・ポップバンパー（5基・盤面から高さ1.35に隆起！）',
    '  for(int b = 0; b < 5; b++){',
    '    vec3 bc = vec3(uBumpers[b].x, 0.65, uBumpers[b].y);',
    '    float br = uBumpers[b].z;',
    '    vec3 oc = ro - bc;',
    '    float bh = dot(oc, rd);',
    '    float c = dot(oc, oc) - br * br;',
    '    float disc = bh * bh - c;',
    '    if(disc > 0.0){',
    '      float tS = -bh - sqrt(disc);',
    '      if(tS > 0.0 && tS < bestT){',
    '        vec3 sp = ro + rd * tS;',
    '        if(sp.y >= 0.0){',
    '          bestT = tS;',
    '          vec3 n = normalize(sp - bc);',
    '          float fres = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);',
    '          float ring = smoothstep(0.65, 0.85, abs(sin((sp.y * 4.0) + uTime * 3.0)));',
    '          float fl = uBumpers[b].w;',
    '          vec3 bCol = uBumperCols[b];',
    '          col = bCol * (0.55 + 0.8 * max(n.y, 0.0) + fres * 1.8 + ring * 0.55) + vec3(2.2) * fl;',
    '        }',
    '      }',
    '    }',
    '  }',

    '  // 3) 立体3Dクロームプラズマ球（最大6球同時・解析レイ-球交差で激軽60fps＆HDR反射！）',
    '  for(int i = 0; i < 6; i++){',
    '    if(uBalls[i].z < 0.5) continue;',
    '    vec3 bc = vec3(uBalls[i].x, 0.62, uBalls[i].y);',
    '    vec3 oc = ro - bc;',
    '    float bh = dot(oc, rd);',
    '    float c = dot(oc, oc) - 0.62 * 0.62;',
    '    float disc = bh * bh - c;',
    '    if(disc > 0.0){',
    '      float tS = -bh - sqrt(disc);',
    '      if(tS > 0.0 && tS < bestT){',
    '        bestT = tS;',
    '        vec3 sp = ro + rd * tS;',
    '        vec3 n = normalize(sp - bc);',
    '        vec3 lDir = normalize(vec3(0.3, 0.9, 0.4));',
    '        float spec = pow(max(dot(reflect(-lDir, n), -rd), 0.0), 32.0);',
    '        float fres = pow(1.0 - max(dot(-rd, n), 0.0), 2.5);',
    '        vec3 tint = mix(vec3(0.55, 0.96, 1.0), hue2rgb(uBalls[i].w + uTime * 0.25), 0.35 + 0.65 * uFever);',
    '        col = vec3(0.18, 0.24, 0.35) + evalCosmos(reflect(rd, n)) * 1.1 + tint * (fres * 1.65 + 0.35) + vec3(2.6) * spec;',
    '      }',
    '    }',
    '  }',

    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var FRAG_BLOOM = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uScene;',
    'void main(){ vec3 c = texture(uScene, vUv).rgb; float l = max(c.r, max(c.g, c.b)); fragColor = vec4(c * smoothstep(1.12, 1.98, l), 1.0); }'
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
    'uniform float uFever, uShockwave;',
    'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }',
    'void main(){',
    '  vec2 c = vUv - 0.5; float d = length(c); vec2 uv = vUv;',
    '  float sw = 0.0;',
    '  if(uShockwave > 0.005){ sw = exp(-abs(d - (1.0 - uShockwave) * 0.85) * 22.0) * uShockwave; uv += normalize(c + 0.0001) * sw * 0.028; }',
    '  float ca = (0.0012 + uFever * 0.0028 + sw * 0.015) * d;',
    '  vec3 sc = vec3(texture(uScene, uv + c * ca).r, texture(uScene, uv).g, texture(uScene, uv - c * ca).b);',
    '  vec3 col = sc + texture(uBloom, uv).rgb * (0.85 + 0.28 * uFever + 0.55 * sw);',
    '  col += vec3(0.45, 0.92, 1.0) * sw * 0.55;',
    '  col = aces(col * 1.05);',
    '  col = pow(col, vec3(1.0 / 2.2));',
    '  col *= smoothstep(1.08, 0.38, d * 0.78);',
    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  return { VERT: VERT, FRAG_SCENE: FRAG_SCENE, FRAG_BLOOM: FRAG_BLOOM, FRAG_BLUR: FRAG_BLUR, FRAG_COMP: FRAG_COMP };
}));
