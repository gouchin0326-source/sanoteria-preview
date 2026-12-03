(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.NeonSanctuaryWorlds = root.NeonSanctuaryWorlds || {};
    root.NeonSanctuaryWorlds.arena = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ③ ARENA（箱庭空間の聖域）：光の気流ドーム × 浮遊クリスタル × 球状ショックウェーブ（自由飛行・空中ハンド・音ゲー）
  return {
    id: 'arena',
    name: 'ARENA',
    label: '箱庭空間の聖域',
    genres: '空間自由飛行・空中ハンド魔法・音ゲー',
    fragBody: [
      'float sdOct(vec3 p, float s){ p=abs(p); return (p.x+p.y+p.z-s)*0.57735; }',
      'float mapArena(vec3 p, out float mat){',
      '  // 境界ドーム（半径18の内側を自由に飛び回る）',
      '  float dome = 18.0 - length(p);',
      '  // 中央の浮遊結晶オーブ',
      '  vec3 q = p; q.xz = rot2(uTime*0.8 + uPhase)*q.xz; q.xy = rot2(uTime*0.5)*q.xy;',
      '  float core = sdOct(q, 1.6 + 0.35*uWarmth + 0.45*uPulse);',
      '  // 6つの衛星クリスタル',
      '  float sats = 1e5;',
      '  for(int i=0;i<6;i++){',
      '    float a = float(i)*1.0472 + uTime*(0.45 + 0.4*uBoost);',
      '    vec3 c = vec3(cos(a)*5.6, sin(a*2.0+uTime)*1.4, sin(a)*5.6);',
      '    vec3 sq = p - c; sq.xz = rot2(uTime*1.6+float(i))*sq.xz;',
      '    sats = min(sats, sdOct(sq, 0.72));',
      '  }',
      '  float d = min(dome, min(core, sats));',
      '  mat = (d == dome) ? 0.0 : (d == core ? 1.0 : 2.0);',
      '  return d;',
      '}',
      'vec3 normArena(vec3 p){ vec2 e=vec2(0.02,0.0); float m; return normalize(vec3(mapArena(p+e.xyy,m)-mapArena(p-e.xyy,m), mapArena(p+e.yxy,m)-mapArena(p-e.yxy,m), mapArena(p+e.yyx,m)-mapArena(p-e.yyx,m))); }',
      'void main(){',
      '  vec2 uv = (gl_FragCoord.xy - 0.5*uResolution) / uResolution.y;',
      '  float orbit = uTime*0.22 + uLook.x*1.35;',
      '  float elev = clamp(uLook.y*0.85, -0.65, 0.75);',
      '  float rad = 10.5 - uDepth*3.2 - uBoost*2.0;',
      '  vec3 ro = vec3(sin(orbit)*cos(elev), sin(elev), cos(orbit)*cos(elev)) * rad;',
      '  vec3 fwd = normalize(-ro); vec3 rt = normalize(cross(vec3(0,1,0), fwd)); vec3 up = cross(fwd, rt);',
      '  vec3 rd = normalize(fwd*(1.15 - uBoost*0.18) + rt*uv.x + up*uv.y);',
      '  float t=0.0, mat=0.0, hit=0.0;',
      '  for(int i=0;i<64;i++){ float d=mapArena(ro+rd*t, mat); if(d<0.015){ hit=1.0; break; } t+=d*0.85; if(t>34.0) break; }',
      '  vec3 col = vec3(0.02, 0.04, 0.11);',
      '  if(hit>0.5){',
      '    vec3 p = ro+rd*t, n = normArena(p);',
      '    float fr = spow(1.0-max(dot(-rd,n),0.0), 3.0);',
      '    if(mat < 0.5){',
      '      // 光の気流ドーム内壁（六角エネルギー格子＋球状ショックウェーブ）',
      '      float lat = smoothstep(0.92, 0.99, abs(sin(p.y*1.2)));',
      '      float lon = smoothstep(0.94, 0.99, abs(sin(atan(p.z,p.x)*9.0 + uTime*0.4)));',
      '      vec3 grid = mix(vec3(0.05,0.85,1.0), vec3(1.0,0.28,0.75), 0.5+0.5*sin(p.y*0.3+uTime));',
      '      col = vec3(0.02,0.05,0.14) + grid*(lat+lon)*0.55;',
      '      if(uPulse>0.01){ float sw=exp(-abs(abs(p.y)-(1.0-uPulse)*18.0)*1.2)*uPulse; col += vec3(0.5,0.95,1.0)*sw*2.2; }',
      '    } else {',
      '      vec3 cCol = (mat < 1.5) ? mix(vec3(0.10,0.95,1.0), vec3(1.0,0.75,0.28), uWarmth) : vec3(1.0,0.28,0.74);',
      '      col = cCol*(0.35 + 0.65*max(dot(n, normalize(vec3(0.4,0.8,0.5))), 0.0)) + vec3(1.4)*fr*0.8;',
      '    }',
      '  }',
      '  // 球状ショックウェーブ光輪',
      '  if(uPulse>0.01) col += vec3(0.45,0.95,1.0)*exp(-abs(length(uv)-(1.0-uPulse)*0.85)*20.0)*uPulse*1.3;',
      '  fragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  };
}));
