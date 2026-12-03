(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.NeonSanctuaryWorlds = root.NeonSanctuaryWorlds || {};
    root.NeonSanctuaryWorlds.mirror = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ② MIRROR（鏡の聖域）：桜雲・オーロラ・静水鏡面・星屑ボケ（MIRAIA・1分間体験・癒やし）
  return {
    id: 'mirror',
    name: 'MIRROR',
    label: '鏡の聖域',
    genres: 'MIRAIA・1分癒やし・ことば星海',
    fragBody: [
      'vec3 sky(vec3 rd){',
      '  float up = clamp(rd.y, 0.0, 1.0);',
      '  vec3 hor = mix(vec3(0.36,0.18,0.40), vec3(0.74,0.40,0.52), uWarmth);',
      '  vec3 col = mix(hor, vec3(0.03,0.04,0.15), spow(up, 0.56));',
      '  float w = sin(rd.x*4.2 + uTime*0.32 + fbm4(rd.xz*1.7+uTime*0.04)*2.8);',
      '  float veil = smoothstep(0.02,0.34,rd.y)*smoothstep(0.86,0.16,rd.y)*smoothstep(-0.18,0.85,w);',
      '  col += mix(vec3(1.0,0.54,0.80), vec3(0.45,0.88,1.0), clamp(rd.y*1.9,0.0,1.0)) * veil * (0.48+0.32*uWarmth);',
      '  vec3 mDir = normalize(vec3(0.10-uLook.x*0.08, 0.24-uLook.y*0.06, 0.96));',
      '  float m = max(dot(rd, mDir), 0.0);',
      '  col += vec3(1.0,0.84,0.78)*spow(m, 10.0)*0.55 + vec3(1.0,0.97,0.94)*spow(m, 120.0)*1.5;',
      '  vec2 sc = floor(rd.xy*220.0 + rd.z*53.0);',
      '  col += vec3(0.95,0.96,1.0)*spow(hash21(sc),22.0)*smoothstep(0.05,0.45,rd.y)*2.0;',
      '  return col;',
      '}',
      'void main(){',
      '  vec2 uv = (gl_FragCoord.xy - 0.5*uResolution) / uResolution.y;',
      '  float yaw = uLook.x*0.32, pitch = -0.05 + uLook.y*0.20;',
      '  vec3 fwd = vec3(sin(yaw)*cos(pitch), sin(pitch), cos(yaw)*cos(pitch));',
      '  vec3 rt = vec3(cos(yaw),0,-sin(yaw)), up = vec3(-sin(yaw)*sin(pitch),cos(pitch),-cos(yaw)*sin(pitch));',
      '  vec3 rd = normalize(fwd*(1.24 - uDepth*0.22 - uBoost*0.16) + rt*uv.x + up*uv.y);',
      '  vec3 ro = vec3(uLook.x*2.0, 1.65+uLook.y*0.4, uTime*(2.2+uBoost*5.0));',
      '  vec3 col = sky(rd);',
      '  if(rd.y < -0.003){',
      '    float tw = (-1.6 - ro.y)/rd.y;',
      '    if(tw > 0.0 && tw < 140.0){',
      '      vec3 wp = ro + rd*tw;',
      '      float rp = sin(wp.z*0.35 - uTime*1.6)*0.012 + (fbm4(wp.xz*0.16+uTime*0.1)-0.5)*0.025;',
      '      vec3 wn = normalize(vec3(rp, 1.0, rp*0.7));',
      '      float fr = spow(1.0-max(dot(-rd,wn),0.0), 3.6);',
      '      vec3 wc = mix(vec3(0.08,0.05,0.16), sky(reflect(rd,wn))*1.15, clamp(0.28+0.72*fr,0.0,1.0));',
      '      if(uPulse>0.01){ float rD=length(wp.xz-vec2(ro.x,ro.z+13.0)); wc += vec3(1.0,0.75,0.92)*exp(-abs(rD-(1.0-uPulse)*24.0)*1.3)*uPulse*1.8; }',
      '      col = mix(wc, sky(vec3(rd.x,0.04,rd.z)), 1.0-exp(-tw*0.012));',
      '    }',
      '  }',
      '  for(int l=0;l<3;l++){ float lf=float(l+1); vec2 p=uv*(2.5+lf*1.2)+vec2(uLook.x*0.35*lf, uTime*0.06*lf); vec2 cell=floor(p), f=fract(p)-0.5; vec2 rn=vec2(hash21(cell+lf*13.1),hash21(cell+lf*29.7))-0.5; float g=exp(-length(f-rn*0.6)*(8.5-lf))*smoothstep(0.48,0.98,hash21(cell+4.3)); col += mix(vec3(1.0,0.76,0.92),vec3(0.55,0.95,1.0),hash21(cell))*g*(0.3+0.25*uWarmth); }',
      '  fragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  };
}));
