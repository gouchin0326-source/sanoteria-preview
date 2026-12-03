(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.NeonSanctuaryWorlds = root.NeonSanctuaryWorlds || {};
    root.NeonSanctuaryWorlds.tabletop = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ④ TABLETOP（結晶盤面の聖域）：黒曜石鏡面ボード × すりガラス枠 × 浮遊クリスタル球（3Dパズル・ボード）
  return {
    id: 'tabletop',
    name: 'TABLETOP',
    label: '結晶盤面の聖域',
    genres: '3Dパズル・ビー玉迷宮・ボードゲーム',
    fragBody: [
      'float sdBox(vec3 p, vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0); }',
      'float mapBoard(vec3 p, out float mat){',
      '  // 顔／指に合わせて傾く3D鏡面盤面',
      '  p.xy = rot2(uLook.x*0.24)*p.xy; p.yz = rot2(-uLook.y*0.22)*p.yz;',
      '  float slab = sdBox(p - vec3(0,-0.3,0), vec3(4.2, 0.22, 4.2)) - 0.08;',
      '  float rim = max(sdBox(p - vec3(0,0.12,0), vec3(4.35, 0.32, 4.35)), -sdBox(p - vec3(0,0.2,0), vec3(3.95, 0.5, 3.95))) - 0.04;',
      '  vec3 bp = vec3(uLook.x*2.4, 0.62 + uPulse*1.3 + sin(uTime*2.4)*0.08, -uLook.y*2.4);',
      '  float orb = length(p - bp) - 0.56;',
      '  float d = min(orb, min(slab, rim));',
      '  mat = (d == orb) ? 2.0 : (d == rim ? 1.0 : 0.0);',
      '  return d;',
      '}',
      'vec3 normBoard(vec3 p){ vec2 e=vec2(0.015,0.0); float m; return normalize(vec3(mapBoard(p+e.xyy,m)-mapBoard(p-e.xyy,m), mapBoard(p+e.yxy,m)-mapBoard(p-e.yxy,m), mapBoard(p+e.yyx,m)-mapBoard(p-e.yyx,m))); }',
      'void main(){',
      '  vec2 uv = (gl_FragCoord.xy - 0.5*uResolution) / uResolution.y;',
      '  vec3 ro = vec3(0.0, 7.2 - uDepth*1.6, 8.2 - uDepth*1.5);',
      '  vec3 fwd = normalize(vec3(0.0, -0.68, -0.73)); vec3 rt = vec3(1,0,0); vec3 up = cross(rt, fwd);',
      '  vec3 rd = normalize(fwd*1.25 + rt*uv.x + up*uv.y);',
      '  vec3 bg = mix(vec3(0.03,0.06,0.16), vec3(0.14,0.08,0.24), clamp(uv.y+0.5,0.0,1.0));',
      '  float t=0.0, mat=0.0, hit=0.0;',
      '  for(int i=0;i<68;i++){ float d=mapBoard(ro+rd*t, mat); if(d<0.01){ hit=1.0; break; } t+=d*0.82; if(t>26.0) break; }',
      '  vec3 col = bg;',
      '  if(hit>0.5){',
      '    vec3 p=ro+rd*t, n=normBoard(p), lDir=normalize(vec3(0.45,0.85,0.4));',
      '    float fr = spow(1.0-max(dot(-rd,n),0.0), 3.2);',
      '    float sp = spow(max(dot(reflect(rd,n), lDir), 0.0), 48.0);',
      '    if(mat < 0.5){',
      '      float gx = smoothstep(0.94,0.99,abs(sin(p.x*2.4))) + smoothstep(0.94,0.99,abs(sin(p.z*2.4)));',
      '      col = vec3(0.03,0.05,0.10) + vec3(0.12,0.88,1.0)*gx*0.35 + bg*fr*0.8 + vec3(0.8,0.95,1.0)*sp*0.6;',
      '    } else if(mat < 1.5){',
      '      col = vec3(0.24,0.46,0.68)*(0.4+0.6*max(dot(n,lDir),0.0)) + vec3(0.7,0.95,1.0)*fr*0.9;',
      '    } else {',
      '      vec3 tint = mix(vec3(0.15,0.92,1.0), vec3(1.0,0.72,0.32), uWarmth);',
      '      col = tint*0.4 + vec3(1.3,1.4,1.6)*fr*0.95 + vec3(1.8)*sp;',
      '    }',
      '  }',
      '  fragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  };
}));
