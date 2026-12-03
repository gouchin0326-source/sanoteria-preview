(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballShaders = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON PINBALL: COSMOS MEGA — 巨大3ゾーン宇宙ガラス盤面シェーダー
  // ・全長52m級(z: -32..+20)：8基の立体クリスタルバンパー、3連フリッパー、6ドロップターゲット、
  //   双子ブラックホールポータル、高速スピナー、左ハイパー加速レール、顔連動セーブポスト＆重力流線を全描画！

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
    'uniform vec4 uBumpers[8];',    // x, z, r, flash
    'uniform vec3 uBumperCols[8];',
    'uniform vec4 uTargets[6];',    // x, z, up(0/1), flash
    'uniform vec4 uFlippers[3];',   // px, pz, ang, len (0:L, 1:R, 2:Upper)
    'uniform vec4 uSlingFlash;',    // x=slingL, y=slingR, z=vortexFlash, w=vortexSpin
    'uniform vec4 uGimmicks;',      // x=gravTilt, y=railFlash, z=portalAFlash, w=spinnerFlash
    'uniform vec4 uSavePost;',      // x=px, y=pz, z=active, w=flash

    'const mat2 ROT2 = mat2(0.80, 0.60, -0.60, 0.80);',
    'float hash21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }',
    'float noise2(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x), u.y); }',
    'float fbm3(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<3;i++){ v+=a*noise2(p); p=ROT2*p*2.05+vec2(13.7,29.1); a*=0.5; } return v; }',
    'vec3 hue2rgb(float h){ return clamp(abs(fract(h+vec3(0.0,0.667,0.333))*6.0-3.0)-1.0, 0.0, 1.0); }',
    'float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-5),0.0,1.0); return length(pa-ba*h); }',

    'vec3 evalCosmos(vec3 rd){',
    '  vec2 uv = rd.xz / (abs(rd.y) + 0.35);',
    '  float n1 = fbm3(uv * 0.42 + vec2(uTime * 0.015, -uTime * 0.01));',
    '  float n2 = fbm3(uv * 0.90 - vec2(uTime * 0.02, uTime * 0.014));',
    '  vec3 neb = vec3(0.014, 0.02, 0.068) + vec3(0.06, 0.14, 0.32) * smoothstep(0.32, 0.85, n1) + vec3(0.28, 0.06, 0.26) * smoothstep(0.45, 0.92, n2);',
    '  if(uFever > 0.05) neb += hue2rgb(uTime * 0.22 + n1 * 0.5) * 0.14 * uFever;',
    '  vec2 sc = floor(rd.xz * 260.0 + rd.y * 83.0);',
    '  float st = pow(max(hash21(sc), 1e-4), 24.0);',
    '  float tw = 0.65 + 0.35 * sin(uTime * 3.5 + hash21(sc + 7.1) * 6.28);',
    '  return neb + vec3(0.85, 0.94, 1.0) * st * tw * 1.4;',
    '}',

    'float tableMask(vec2 p){',
    '  float box = max(abs(p.x) - 11.85, max(p.y - 20.2, -p.y - 32.2));',
    '  if(p.y < -20.5){',
    '    float arch = length(vec2(p.x / 11.85, (p.y + 20.5) / 11.85)) - 1.0;',
    '    return max(arch * 11.85, p.y - 20.2);',
    '  }',
    '  return box;',
    '}',

    'void main(){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;',
    '  vec3 rd = normalize(uCamForward * uFov + uCamRight * uv.x + uCamUp * uv.y);',
    '  vec3 ro = uCamPos;',
    '  vec3 col = evalCosmos(rd);',
    '  float bestT = 1e5;',

    '  // 1) 巨大黒曜石ガラス盤面（y = 0）',
    '  if(rd.y < -0.001){',
    '    float tp = -ro.y / rd.y;',
    '    if(tp > 0.0 && tp < bestT){',
    '      vec3 hp = ro + rd * tp;',
    '      vec2 p = hp.xz;',
    '      float dTab = tableMask(p);',
    '      if(dTab < 0.60){',
    '        bestT = tp;',
    '        vec3 railCol = mix(vec3(0.14, 0.88, 1.0), hue2rgb(uTime * 0.4 + p.y * 0.035) * 1.4, uFever);',
    '        if(dTab > 0.0){',
    '          col = mix(col, railCol * 1.45, smoothstep(0.60, 0.0, dTab));',
    '        } else {',
    '          vec3 refl = evalCosmos(reflect(rd, vec3(0.0, 1.0, 0.0))) * 0.40;',
    '          // 顔の左右傾きで盤面の重力グリッドが流れる視覚フィードバック！',
    '          vec2 gp = p + vec2(-uTime * uGimmicks.x * 5.0, 0.0);',
    '          vec2 g = abs(fract(gp * 0.42 - 0.5) - 0.5) / 0.42;',
    '          float grid = exp(-min(g.x, g.y) * 16.0) * (0.20 + abs(uGimmicks.x) * 0.25);',
    '          vec3 glass = vec3(0.016, 0.026, 0.062) + refl + mix(railCol, vec3(1.0, 0.82, 0.22), abs(uGimmicks.x) * 0.7) * grid;',
    '          glass += railCol * exp(dTab * 3.5) * 1.35;',

    '          // プランジャーレーン仕切り壁（x = 9.75, z = -20.5..18.5）',
    '          float dLane = sdSeg(p, vec2(9.75, -20.5), vec2(9.75, 18.5));',
    '          glass += vec3(0.22, 0.85, 1.0) * exp(-dLane * 5.8) * 1.25;',

    '          // スプリング・プランジャー（右下レーン）',
    '          float plTop = 18.0 + uPlunger * 1.5;',
    '          float dPl = sdSeg(p, vec2(10.62, plTop), vec2(10.62, 19.9));',
    '          glass += mix(vec3(0.2, 0.9, 1.0), vec3(1.0, 0.45, 0.15), uPlunger) * exp(-dPl * 3.5) * (1.2 + uPlunger * 1.5);',

    '          // 左ハイパー加速レール（上向きシェブロン発光レーン！）',
    '          float dRail = sdSeg(p, vec2(-10.3, -18.0), vec2(-10.3, 1.0));',
    '          float chev = 0.45 + 0.55 * sin(p.y * 2.2 + uTime * 11.0);',
    '          glass += mix(vec3(0.15, 0.95, 1.0), vec3(1.0, 0.92, 0.3), uGimmicks.y) * exp(-dRail * 2.4) * (0.55 * chev + uGimmicks.y * 2.4);',

    '          // 高速コズミック・スピナーゲート (-8.6, -1.8)',
    '          float dSpin = sdSeg(p, vec2(-9.8, -1.8), vec2(-7.4, -1.8));',
    '          glass += mix(vec3(0.25, 0.96, 1.0), vec3(1.0, 0.88, 0.25), uGimmicks.w) * exp(-dSpin * 4.5) * (1.1 + uGimmicks.w * 2.2);',

    '          // インレーンガイド＆スリングショット',
    '          float dGL = sdSeg(p, vec2(-11.5, 11.8), vec2(-5.3, 15.2));',
    '          float dGR = sdSeg(p, vec2(9.75, 11.8), vec2(3.5, 15.2));',
    '          glass += railCol * (exp(-dGL * 5.8) + exp(-dGR * 5.8)) * 1.15;',
    '          float dSL = sdSeg(p, vec2(-9.2, 6.2), vec2(-5.8, 11.8));',
    '          float dSR = sdSeg(p, vec2(7.4, 6.2), vec2(4.0, 11.8));',
    '          glass += mix(vec3(1.0, 0.25, 0.72), vec3(2.2), uSlingFlash.x) * exp(-dSL * 4.0) * (1.2 + uSlingFlash.x * 2.0);',
    '          glass += mix(vec3(0.18, 0.95, 1.0), vec3(2.2), uSlingFlash.y) * exp(-dSR * 4.0) * (1.2 + uSlingFlash.y * 2.0);',

    '          // 中央FEVER進行光輪 (-0.9, 4.2)',
    '          vec2 fc = p - vec2(-0.9, 4.2);',
    '          float fr = length(fc);',
    '          float fang = (atan(fc.y, fc.x) + 3.14159) / 6.283185;',
    '          float fRing = exp(-abs(fr - 3.6) * 4.8);',
    '          float fFill = step(fang, max(uFeverGauge, uFever));',
    '          glass += mix(vec3(0.18, 0.92, 1.0), vec3(1.0, 0.82, 0.22), uFeverGauge + uFever) * fRing * (0.28 + 1.55 * fFill);',

    '          // 双子ブラックホール・ワープポータル（A: 中段右 6.4,-19.2 ／ B: 最上段シタデル -0.9,-26.8）',
    '          vec2 vc = p - vec2(-0.9, -26.8); float vr = length(vc); float va = atan(vc.y, vc.x);',
    '          float spB = 0.5 + 0.5 * sin(va * 4.0 + vr * 3.5 - uSlingFlash.w * 3.0);',
    '          glass = mix(glass, vec3(0.01, 0.0, 0.04), smoothstep(1.45, 0.2, vr));',
    '          glass += mix(vec3(0.75, 0.28, 1.0), vec3(1.0, 0.85, 0.25), spB) * (exp(-abs(vr - 1.48) * 4.0) * (1.7 + uSlingFlash.z * 2.5) + exp(-vr * 1.3) * spB);',

    '          vec2 pa = p - vec2(6.4, -19.2); float par = length(pa); float paa = atan(pa.y, pa.x);',
    '          float spA = 0.5 + 0.5 * sin(paa * 3.0 + par * 3.5 + uSlingFlash.w * 3.5);',
    '          glass = mix(glass, vec3(0.01, 0.0, 0.04), smoothstep(1.3, 0.2, par));',
    '          glass += mix(vec3(0.22, 0.92, 1.0), vec3(0.82, 0.35, 1.0), spA) * (exp(-abs(par - 1.32) * 4.2) * (1.5 + uGimmicks.z * 2.4) + exp(-par * 1.4) * spA);',

    '          // 顔上向き＆FEVER連動：黄金の中央セーブポスト (-0.9, 17.0)',
    '          if(uSavePost.z > 0.5){',
    '            float dP = length(p - uSavePost.xy);',
    '            glass += mix(vec3(1.0, 0.84, 0.22), vec3(2.4), uSavePost.w) * (exp(-abs(dP - 0.98) * 5.0) * 1.8 + exp(-dP * 1.8) * 1.2);',
    '          }',

    '          // 6ドロップターゲット',
    '          for(int t = 0; t < 6; t++){',
    '            float dT = length(p - uTargets[t].xy);',
    '            float up = uTargets[t].z, fl = uTargets[t].w;',
    '            glass += mix(vec3(0.18, 1.0, 0.58), vec3(2.2, 1.9, 0.8), fl) * exp(-dT * 2.5) * (0.20 + up * 1.45 + fl * 2.0);',
    '          }',

    '          // 8ポップバンパーからのガラス面照り返し',
    '          for(int b = 0; b < 8; b++){',
    '            float dB = length(p - uBumpers[b].xy) - uBumpers[b].z;',
    '            glass += uBumperCols[b] * exp(-max(dB, 0.0) * 1.3) * (0.52 + uBumpers[b].w * 1.8);',
    '          }',

    '          // 最大6球からのポイントライト反射',
    '          for(int i = 0; i < 6; i++){',
    '            if(uBalls[i].z < 0.5) continue;',
    '            vec3 bCol = mix(vec3(0.35, 0.95, 1.0), hue2rgb(uBalls[i].w + uTime * 0.2), 0.45 + 0.55 * uFever);',
    '            glass += bCol * exp(-length(p - uBalls[i].xy) * 1.25) * 0.95;',
    '          }',

    '          // 3連ネオン・フリッパー（下段左右＋中段右第3ミニフリッパー）',
    '          for(int f = 0; f < 3; f++){',
    '            vec2 fp = uFlippers[f].xy; float fa = uFlippers[f].z; float flen = uFlippers[f].w;',
    '            float dF = sdSeg(p, fp, fp + vec2(cos(fa), sin(fa)) * flen);',
    '            vec3 fBase = (f == 2) ? vec3(1.0, 0.78, 0.22) : vec3(0.20, 0.95, 1.0);',
    '            if(dF < 0.44){',
    '              glass = mix(glass, mix(fBase, vec3(0.98), smoothstep(0.44, 0.14, dF) * 0.75) * 1.48, smoothstep(0.44, 0.34, dF));',
    '            } else {',
    '              glass += fBase * exp(-(dF - 0.44) * 4.8) * 0.85;',
    '            }',
    '          }',
    '          col = glass;',
    '        }',
    '      }',
    '    }',
    '  }',

    '  // 2) 立体3Dクリスタル・ポップバンパー（8基）',
    '  for(int b = 0; b < 8; b++){',
    '    vec3 bc = vec3(uBumpers[b].x, 0.68, uBumpers[b].y);',
    '    float br = uBumpers[b].z;',
    '    vec3 oc = ro - bc;',
    '    float bh = dot(oc, rd);',
    '    float disc = bh * bh - (dot(oc, oc) - br * br);',
    '    if(disc > 0.0){',
    '      float tS = -bh - sqrt(disc);',
    '      if(tS > 0.0 && tS < bestT){',
    '        vec3 sp = ro + rd * tS;',
    '        if(sp.y >= 0.0){',
    '          bestT = tS;',
    '          vec3 n = normalize(sp - bc);',
    '          float fres = pow(1.0 - max(dot(-rd, n), 0.0), 3.0);',
    '          float ring = smoothstep(0.65, 0.85, abs(sin((sp.y * 4.0) + uTime * 3.0)));',
    '          col = uBumperCols[b] * (0.55 + 0.8 * max(n.y, 0.0) + fres * 1.8 + ring * 0.55) + vec3(2.2) * uBumpers[b].w;',
    '        }',
    '      }',
    '    }',
    '  }',

    '  // 3) 立体3Dクロームプラズマ球（最大6球同時）',
    '  for(int i = 0; i < 6; i++){',
    '    if(uBalls[i].z < 0.5) continue;',
    '    vec3 bc = vec3(uBalls[i].x, 0.64, uBalls[i].y);',
    '    vec3 oc = ro - bc;',
    '    float bh = dot(oc, rd);',
    '    float disc = bh * bh - (dot(oc, oc) - 0.64 * 0.64);',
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
