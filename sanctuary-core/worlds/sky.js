(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.NeonSanctuaryWorlds = root.NeonSanctuaryWorlds || {};
    root.NeonSanctuaryWorlds.sky = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ① SKY（飛翔の聖域）：84歩 Ridged5 連峰 × S字鏡面リバー × 雲海突破 × 4空サイクル
  return {
    id: 'sky',
    name: 'SKY',
    label: '飛翔の聖域',
    genres: 'フライト・超音速パズル・絶景旅',
    fragBody: [
      'float vc(float z){ return sin(z*0.022)*18.0 + sin(z*0.0095)*9.5; }',
      'float th(vec2 xz){ float d=abs(xz.x-vc(xz.y)); return -3.2 + smoothstep(5.5,34.0,d)*(ridged5(xz*0.019+vec2(1.4,0.6))*33.0 + fbm4(xz*0.085)*5.0); }',
      'vec3 tn(vec3 p, float t){ float e=max(0.18,t*0.0035); float h=th(p.xz); return normalize(vec3(h-th(p.xz+vec2(e,0)), e, h-th(p.xz+vec2(0,e)))); }',
      'vec3 skyCol(vec3 rd, vec3 zen, vec3 hor, vec3 sunC, vec3 sDir, float nt){',
      '  vec3 c = mix(hor, zen, spow(clamp(rd.y,0.0,1.0), 0.55));',
      '  float s = max(dot(rd, sDir), 0.0);',
      '  c += sunC * (spow(s, 7.0)*(0.42+0.25*uWarmth) + spow(s, 92.0)*1.8);',
      '  if(rd.y > 0.015){ float cl=fbm4(rd.xz/(rd.y+0.14)*1.1+vec2(0,uTime*0.045)); c=mix(c, mix(hor+0.18,sunC*1.2,spow(s,3.0)*0.6), smoothstep(0.42,0.82,cl)*smoothstep(0.015,0.22,rd.y)*(0.55-0.3*nt)); }',
      '  float au = clamp(nt + uWarmth*0.3, 0.0, 1.0);',
      '  if(au > 0.02 && rd.y > 0.02){ float w=sin(rd.x*4.8+uTime*0.4+fbm4(rd.xz*2.0)*3.0); c += mix(vec3(0.08,1.0,0.75),vec3(0.76,0.34,1.0),clamp(rd.y*2.0,0.0,1.0))*smoothstep(0.04,0.3,rd.y)*smoothstep(0.85,0.2,rd.y)*smoothstep(-0.1,0.85,w)*au*0.9; }',
      '  return c;',
      '}',
      'void main(){',
      '  vec2 uv = (gl_FragCoord.xy - 0.5*uResolution) / uResolution.y;',
      '  float z = uTime*(22.0 + uBoost*20.0);',
      '  vec3 ro = vec3(vc(z) + uLook.x*12.0, clamp(6.8 + uLook.y*10.5, 1.2, 19.5), z);',
      '  float roll = -uLook.x*0.34; float yaw = uLook.x*0.24; float pitch = uLook.y*0.22 - 0.03;',
      '  vec3 fwd = vec3(sin(yaw)*cos(pitch), sin(pitch), cos(yaw)*cos(pitch));',
      '  vec3 r0 = vec3(cos(yaw),0,-sin(yaw)), u0 = vec3(-sin(yaw)*sin(pitch),cos(pitch),-cos(yaw)*sin(pitch));',
      '  vec3 rt = r0*cos(roll)+u0*sin(roll), up = u0*cos(roll)-r0*sin(roll);',
      '  vec3 rd = normalize(fwd*(1.18 - uBoost*0.24) + rt*uv.x + up*uv.y);',
      '  float ph = mod(uPhase, 4.0);',
      '  float f0=clamp(1.0-abs(ph),0.0,1.0)+clamp(1.0-abs(ph-4.0),0.0,1.0), f1=clamp(1.0-abs(ph-1.0),0.0,1.0), f2=clamp(1.0-abs(ph-2.0),0.0,1.0), f3=clamp(1.0-abs(ph-3.0),0.0,1.0);',
      '  float is = 1.0/max(0.001,f0+f1+f2+f3); f0*=is; f1*=is; f2*=is; f3*=is;',
      '  vec3 zen=vec3(0.04,0.20,0.52)*f0+vec3(0.14,0.08,0.26)*f1+vec3(0.01,0.02,0.08)*f2+vec3(0.10,0.14,0.34)*f3;',
      '  vec3 hor=vec3(0.42,0.78,0.98)*f0+vec3(1.00,0.44,0.18)*f1+vec3(0.05,0.16,0.28)*f2+vec3(0.95,0.56,0.68)*f3;',
      '  vec3 sunC=vec3(1.0,0.96,0.86)*f0+vec3(1.0,0.76,0.34)*f1+vec3(0.45,0.94,1.0)*f2+vec3(1.0,0.82,0.74)*f3;',
      '  vec3 fogC=vec3(0.32,0.62,0.86)*f0+vec3(0.76,0.34,0.26)*f1+vec3(0.04,0.12,0.24)*f2+vec3(0.62,0.42,0.56)*f3;',
      '  vec3 sDir = normalize(vec3(0.22*cos(uTime*0.05), 0.18, 0.95));',
      '  float t=0.0, hit=0.0; for(int i=0;i<84;i++){ vec3 p=ro+rd*t; float d=p.y-th(p.xz); if(d<0.06+t*0.002){ hit=1.0; break; } t+=max(d*0.54,0.28+t*0.013); if(t>195.0) break; }',
      '  vec3 col = skyCol(rd, zen, hor, sunC, sDir, f2); float st = 195.0;',
      '  if(hit>0.5){ vec3 p=ro+rd*t, n=tn(p,t); float sn=smoothstep(13.0,24.0,p.y)*smoothstep(0.45,0.8,n.y); vec3 alb=mix(vec3(0.10,0.14,0.22),vec3(0.88,0.92,0.98),sn); vec3 lit=alb*(0.3+0.35*max(n.y,0.0)+max(dot(n,sDir),0.0)*sunC*1.25); col=mix(lit,fogC,1.0-exp(-t*0.0098)); st=t; }',
      '  if(rd.y<-0.002 && ro.y>-2.2){ float tw=(-2.2-ro.y)/rd.y; if(tw>0.0 && tw<st){ vec3 wp=ro+rd*tw; float rp=noise2(wp.xz*0.5+uTime*0.5)-0.5; vec3 wn=normalize(vec3(rp*0.06,1.0,rp*0.06)); vec3 rr=reflect(rd,wn); vec3 wc=mix(vec3(0.02,0.08,0.18), skyCol(rr,zen,hor,sunC,sDir,f2)*1.12, clamp(0.2+0.8*spow(1.0-max(dot(-rd,wn),0.0),4.0),0.0,1.0))+sunC*spow(max(dot(rr,sDir),0.0),90.0)*2.0; col=mix(wc,fogC,1.0-exp(-tw*0.0098)); } }',
      '  float cb = exp(-abs(ro.y-14.5)*0.3); if(cb>0.02) col=mix(col, hor+0.25, clamp(cb*0.65,0.0,0.78));',
      '  if(uPulse>0.01) col += sunC * exp(-abs(length(uv)-(1.0-uPulse)*0.9)*18.0) * uPulse * 0.9;',
      '  fragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  };
}));
