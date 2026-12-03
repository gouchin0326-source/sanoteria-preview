(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyTitanShaders = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON SKY: TITAN — 最高峰 WebGL2 渓谷チェイス＋対称折り畳み巨神ボス＋雑魚編隊＋パワーアップ光結晶シェーダー
  // ・白いモヤ（cloudBand）を撤廃し、澄み切った大気散乱＋84歩 Ridged5 連峰＋Fresnel 鏡面リバー
  // ・巨神ボスは「外接球スキップ＋対称折り畳みSDF（2〜8翼）」で処理負荷ほぼ一定・60fps死守！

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
    'uniform float uTime;',
    'uniform vec3 uCamPos, uCamForward, uCamRight, uCamUp;',
    'uniform float uFov, uBoost, uSkyPhase, uStormAmt;',
    'uniform vec4 uBossPos;',      // xyz = pos, w = active(0/1)
    'uniform vec4 uBossMeta;',     // x = symmetry(2..8), y = hpRatio, z = telegraph, w = hitFlash
    'uniform vec3 uBossColor;',
    'uniform vec4 uDrones[4];',    // xyz = pos, w = active/flash (>0 active)
    'uniform vec4 uShots[12];',    // xyz = pos, w = kind (1=player, 2=charged, 3=enemy, 4=powerup)

    'const mat2 ROT2 = mat2(0.80, 0.60, -0.60, 0.80);',
    'float spow(float x, float p){ return pow(max(x, 1e-4), p); }',
    'float hash21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }',
    'float noise2(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*(3.0-2.0*f); return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x), u.y); }',
    'float fbm4(vec2 p){ float v=0.0,a=0.5; for(int i=0;i<4;i++){ v+=a*noise2(p); p=ROT2*p*2.03+vec2(17.1,31.7); a*=0.5; } return v; }',
    'float ridged5(vec2 p){ float v=0.0,a=0.52,w=1.0; for(int i=0;i<5;i++){ float n=1.0-abs(noise2(p)*2.0-1.0); n=n*n*w; w=clamp(n*1.72,0.0,1.0); v+=n*a; p=ROT2*p*2.06+vec2(7.3,19.1); a*=0.5; } return v; }',
    'mat2 rot2(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }',
    'float sdOct(vec3 p, float s){ p=abs(p); return (p.x+p.y+p.z-s)*0.57735; }',
    'float sdBox(vec3 p, vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0); }',

    'float valleyCenter(float z){ return sin(z*0.022)*16.0 + sin(z*0.0095)*8.0; }',
    'float terrainH(vec2 xz){',
    '  float d = abs(xz.x - valleyCenter(xz.y));',
    '  return -3.2 + smoothstep(6.0, 34.0, d) * (ridged5(xz*0.019+vec2(1.4,0.6))*33.0 + fbm4(xz*0.085)*4.8);',
    '}',
    'vec3 calcNormal(vec3 p, float t){ float e=max(0.18,t*0.0036); float h=terrainH(p.xz); return normalize(vec3(h-terrainH(p.xz+vec2(e,0)), e, h-terrainH(p.xz+vec2(0,e)))); }',

    'void getPalette(out vec3 zen, out vec3 hor, out vec3 sunC, out vec3 fogC, out float nt, out vec3 sDir){',
    '  float ph = mod(uSkyPhase, 4.0);',
    '  float f0=clamp(1.0-abs(ph),0.0,1.0)+clamp(1.0-abs(ph-4.0),0.0,1.0), f1=clamp(1.0-abs(ph-1.0),0.0,1.0), f2=clamp(1.0-abs(ph-2.0),0.0,1.0), f3=clamp(1.0-abs(ph-3.0),0.0,1.0);',
    '  float is = 1.0/max(0.001,f0+f1+f2+f3); f0*=is; f1*=is; f2*=is; f3*=is;',
    '  zen  = vec3(0.04,0.22,0.56)*f0 + vec3(0.14,0.08,0.28)*f1 + vec3(0.01,0.02,0.08)*f2 + vec3(0.12,0.14,0.36)*f3;',
    '  hor  = vec3(0.38,0.78,1.00)*f0 + vec3(1.00,0.44,0.18)*f1 + vec3(0.05,0.18,0.32)*f2 + vec3(0.96,0.56,0.70)*f3;',
    '  sunC = vec3(1.00,0.96,0.88)*f0 + vec3(1.00,0.78,0.34)*f1 + vec3(0.45,0.94,1.00)*f2 + vec3(1.00,0.84,0.74)*f3;',
    '  fogC = vec3(0.28,0.58,0.84)*f0 + vec3(0.70,0.32,0.26)*f1 + vec3(0.04,0.12,0.24)*f2 + vec3(0.56,0.38,0.54)*f3;',
    '  // ボス戦中は嵐の緊張感で空が少し深まり、撃破で一気に晴れ渡る！',
    '  zen = mix(zen, vec3(0.02, 0.03, 0.10), uStormAmt * 0.45);',
    '  hor = mix(hor, mix(hor, uBossColor * 0.55, 0.35), uStormAmt * 0.45);',
    '  nt = f2;',
    '  sDir = normalize(vec3(0.22*cos(uTime*0.04), 0.22, 0.95));',
    '}',

    'vec3 evalSky(vec3 rd, vec3 zen, vec3 hor, vec3 sunC, float nt, vec3 sDir){',
    '  vec3 c = mix(hor, zen, spow(clamp(rd.y, 0.0, 1.0), 0.52));',
    '  float s = max(dot(rd, sDir), 0.0);',
    '  c += sunC * (spow(s, 8.0)*0.38 + spow(s, 110.0)*1.9);',
    '  // 高空の澄んだ雲のみ（白いモヤは完全に撤廃！）',
    '  if(rd.y > 0.04){',
    '    float cl = fbm4(rd.xz / (rd.y + 0.16) * 1.05 + vec2(0.0, uTime*0.04));',
    '    c = mix(c, mix(hor+0.15, sunC*1.15, spow(s,3.0)*0.55), smoothstep(0.48,0.84,cl)*smoothstep(0.04,0.24,rd.y)*(0.45-0.25*nt));',
    '  }',
    '  if(nt > 0.05 && rd.y > 0.03){',
    '    float w = sin(rd.x*4.8 + uTime*0.4 + fbm4(rd.xz*2.0)*2.8);',
    '    c += mix(vec3(0.08,1.0,0.75), vec3(0.75,0.32,1.0), clamp(rd.y*2.0,0.0,1.0))*smoothstep(0.04,0.3,rd.y)*smoothstep(0.85,0.2,rd.y)*smoothstep(-0.1,0.85,w)*nt*0.9;',
    '  }',
    '  return c;',
    '}',

    // 対称折り畳みSDFによる荘厳な1対1巨神ボス（計算量は1パーツ分・60fps死守！）
    'float sdTitan(vec3 p, float sym){',
    '  vec3 q = p;',
    '  q.xz = rot2(uTime * 0.65) * q.xz;',
    '  float core = sdOct(q, 1.65 + 0.25 * sin(uTime * 5.0));',
    '  // 空間を sym 分割に折り畳んで光翼を生成（計算量1回分で最大8枚翼！）',
    '  vec3 w = p;',
    '  w.xy = rot2(uTime * 0.55) * w.xy;',
    '  float ang = atan(w.y, w.x);',
    '  float sector = 6.283185 / max(2.0, sym);',
    '  float a = mod(ang + sector * 0.5, sector) - sector * 0.5;',
    '  vec3 fw = vec3(cos(a)*length(w.xy), sin(a)*length(w.xy), w.z);',
    '  float wing = sdBox(fw - vec3(3.6, 0.0, 0.0), vec3(1.65, 0.28, 0.42));',
    '  return min(core, wing);',
    '}',

    'vec3 renderCombatEntities(vec3 ro, vec3 rd, float maxT){',
    '  vec3 acc = vec3(0.0);',

    '  // 1) 巨神ボス（外接球半径 6.4 で早期スキップ → 背景80%のピクセルは計算0回！）',
    '  if(uBossPos.w > 0.5){',
    '    vec3 oc = uBossPos.xyz - ro;',
    '    float proj = dot(oc, rd);',
    '    if(proj > 2.0 && proj < maxT + 8.0){',
    '      float d2 = dot(oc, oc) - proj*proj;',
    '      float hp = uBossMeta.y, tele = uBossMeta.z, fl = uBossMeta.w;',
    '      vec3 coreCol = mix(uBossColor, vec3(1.0, 0.14, 0.24), tele);',
    '      // 弱点＆予兆ハロー（これがそのままスイッチ＆HP表示！）',
    '      acc += coreCol * exp(-sqrt(max(0.0, d2)) * 0.42) * (0.95 + tele * 1.4 + fl * 1.8);',
    '      if(d2 < 41.0){',
    '        float tB = max(1.0, proj - 6.4);',
    '        for(int s = 0; s < 16; s++){',
    '          vec3 q = ro + rd * tB - uBossPos.xyz;',
    '          float d = sdTitan(q, uBossMeta.x);',
    '          if(d < 0.06){',
    '            float isCore = step(length(q), 2.1);',
    '            vec3 matC = mix(vec3(0.18, 0.24, 0.36) + uBossColor*0.45, coreCol * 1.8, isCore);',
    '            matC += vec3(1.6) * fl;',
    '            acc += matC;',
    '            break;',
    '          }',
    '          tB += max(d * 0.85, 0.12);',
    '          if(tB > proj + 6.4) break;',
    '        }',
    '      }',
    '      // ダイエジェティック HP光輪（ボスの周りを囲む光の円弧が残りHPを表す！）',
    '      vec3 gp = ro + rd * proj - uBossPos.xyz;',
    '      float rG = length(gp.xy);',
    '      float angG = (atan(gp.y, gp.x) + 3.14159) / 6.283185;',
    '      float arc = step(angG, hp) * exp(-abs(rG - 5.6) * 4.5);',
    '      acc += mix(vec3(1.0, 0.22, 0.35), vec3(0.15, 0.95, 1.0), hp) * arc * 1.8;',
    '    }',
    '  }',

    '  // 2) 雑魚ドローン編隊（最大4機・外接球スキップで激軽）',
    '  for(int i = 0; i < 4; i++){',
    '    if(uDrones[i].w <= 0.0) continue;',
    '    vec3 oc = uDrones[i].xyz - ro;',
    '    float proj = dot(oc, rd);',
    '    if(proj > 1.5 && proj < maxT + 4.0){',
    '      float dLine = length(ro + rd * proj - uDrones[i].xyz);',
    '      float fl = max(0.0, uDrones[i].w - 1.0);',
    '      acc += mix(vec3(1.0, 0.32, 0.68), vec3(1.8), fl) * exp(-dLine * 1.15) * 1.5;',
    '      if(dLine < 1.8){',
    '        vec3 q = ro + rd * proj - uDrones[i].xyz;',
    '        q.xz = rot2(uTime * 3.0 + float(i)) * q.xz;',
    '        if(sdOct(q, 1.05) < 0.15) acc += vec3(1.2, 0.55, 0.88) + vec3(1.2) * fl;',
    '      }',
    '    }',
    '  }',

    '  // 3) 光刃ショット・極太チャージ・敵弾・黄金パワーアップ結晶',
    '  for(int i = 0; i < 12; i++){',
    '    float k = uShots[i].w;',
    '    if(k < 0.5) continue;',
    '    vec3 oc = uShots[i].xyz - ro;',
    '    float proj = dot(oc, rd);',
    '    if(proj > 0.6 && proj < maxT + 4.0){',
    '      float dL = length(ro + rd * proj - uShots[i].xyz);',
    '      if(k < 1.5) acc += vec3(0.12, 0.96, 1.0) * exp(-dL * 2.2) * 2.2;',
    '      else if(k < 2.5) acc += vec3(0.45, 0.98, 1.0) * exp(-dL * 0.95) * 3.2;',
    '      else if(k < 3.5) acc += vec3(1.0, 0.22, 0.28) * exp(-dL * 1.65) * 2.5;',
    '      else acc += vec3(1.0, 0.86, 0.24) * exp(-dL * 1.25) * 2.8;',
    '    }',
    '  }',
    '  return acc;',
    '}',

    'void main(){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;',
    '  vec3 rd = normalize(uCamForward * uFov + uCamRight * uv.x + uCamUp * uv.y);',
    '  vec3 ro = uCamPos;',

    '  vec3 zen, hor, sunC, fogC, sDir; float nt;',
    '  getPalette(zen, hor, sunC, fogC, nt, sDir);',

    '  float t = 0.0, hit = 0.0;',
    '  for(int i = 0; i < 84; i++){',
    '    vec3 p = ro + rd * t;',
    '    float d = p.y - terrainH(p.xz);',
    '    if(d < 0.06 + t * 0.002){ hit = 1.0; break; }',
    '    t += max(d * 0.54, 0.28 + t * 0.013);',
    '    if(t > 195.0) break;',
    '  }',

    '  vec3 col = evalSky(rd, zen, hor, sunC, nt, sDir);',
    '  float st = 195.0;',
    '  if(hit > 0.5){',
    '    vec3 p = ro + rd * t, n = calcNormal(p, t);',
    '    float sn = smoothstep(13.0, 24.0, p.y) * smoothstep(0.45, 0.8, n.y);',
    '    vec3 alb = mix(vec3(0.09, 0.13, 0.21), vec3(0.88, 0.92, 0.98), sn);',
    '    vec3 lit = alb * (0.28 + 0.35*max(n.y,0.0) + max(dot(n, sDir), 0.0)*sunC*1.25);',
    '    col = mix(lit, fogC, 1.0 - exp(-t * 0.0096));',
    '    st = t;',
    '  }',

    '  if(rd.y < -0.002 && ro.y > -2.2){',
    '    float tw = (-2.2 - ro.y) / rd.y;',
    '    if(tw > 0.0 && tw < st){',
    '      vec3 wp = ro + rd * tw;',
    '      float rp = noise2(wp.xz*0.5 + uTime*0.5) - 0.5;',
    '      vec3 wn = normalize(vec3(rp*0.06, 1.0, rp*0.06));',
    '      vec3 rr = reflect(rd, wn);',
    '      vec3 wc = mix(vec3(0.02,0.08,0.18), evalSky(rr,zen,hor,sunC,nt,sDir)*1.12, clamp(0.2+0.8*spow(1.0-max(dot(-rd,wn),0.0),4.0),0.0,1.0)) + sunC*spow(max(dot(rr,sDir),0.0),95.0)*2.0;',
    '      col = mix(wc, fogC, 1.0 - exp(-tw * 0.0096));',
    '      st = tw;',
    '    }',
    '  }',

    '  col += renderCombatEntities(ro, rd, st);',
    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var FRAG_BLOOM = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; out vec4 fragColor;',
    'uniform sampler2D uScene;',
    'void main(){ vec3 c = texture(uScene, vUv).rgb; float l = max(c.r, max(c.g, c.b)); fragColor = vec4(c * smoothstep(0.66, 1.30, l), 1.0); }'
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
    'uniform float uBoost, uShockwave, uBeamFlash, uDamageFlash, uShield;',
    'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }',
    'void main(){',
    '  vec2 c = vUv - 0.5; float d = length(c); vec2 uv = vUv;',
    '  float sw = 0.0;',
    '  if(uShockwave > 0.005){ sw = exp(-abs(d - (1.0-uShockwave)*0.9)*24.0)*uShockwave; uv += normalize(c+0.0001)*sw*0.03; }',
    '  float ca = (0.0014 + 0.005*uBoost + sw*0.016)*d;',
    '  vec3 sc = vec3(texture(uScene, uv+c*ca).r, texture(uScene, uv).g, texture(uScene, uv-c*ca).b);',
    '  vec3 col = sc + texture(uBloom, uv).rgb * (0.95 + 0.4*uBoost + 0.5*uBeamFlash + 0.6*sw);',
    '  col += vec3(0.45, 0.94, 1.0) * (sw*0.8 + uBeamFlash*0.25);',
    '  col += vec3(0.18, 0.85, 1.0) * smoothstep(0.35, 0.72, d) * uShield * 0.55;',
    '  col += vec3(1.0, 0.16, 0.22) * smoothstep(0.28, 0.72, d) * uDamageFlash * 0.75;',
    '  col = aces(col * 1.06);',
    '  col = pow(col, vec3(1.0 / 2.2));',
    '  col *= smoothstep(1.02, 0.36, d * 0.85);',
    '  fragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  return { VERT: VERT, FRAG_SCENE: FRAG_SCENE, FRAG_BLOOM: FRAG_BLOOM, FRAG_BLUR: FRAG_BLUR, FRAG_COMP: FRAG_COMP };
}));
