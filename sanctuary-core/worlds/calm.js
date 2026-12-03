(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.NeonSanctuaryWorlds = root.NeonSanctuaryWorlds || {};
    root.NeonSanctuaryWorlds.calm = factory();
  }
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // ⑤ CALM（静寂の聖域）：極低刺激の深海・月光・呼吸リズム（TASUKE・アクセシビリティ・おやすみ）
  return {
    id: 'calm',
    name: 'CALM',
    label: '静寂の聖域',
    genres: 'TASUKE・ことば空間・読書・おやすみ',
    fragBody: [
      'void main(){',
      '  vec2 uv = (gl_FragCoord.xy - 0.5*uResolution) / uResolution.y;',
      '  float breath = 0.5 + 0.5*sin(uTime*0.75);',
      '  vec3 topC = vec3(0.015, 0.028, 0.075);',
      '  vec3 botC = mix(vec3(0.04, 0.11, 0.18), vec3(0.10, 0.08, 0.18), uWarmth);',
      '  vec3 col = mix(botC, topC, clamp(uv.y + 0.55, 0.0, 1.0));',
      '  // 穏やかな呼吸リング（目が疲れない極低刺激の光）',
      '  vec2 p = uv - uLook*0.18;',
      '  float r = length(p);',
      '  float halo = exp(-r*(2.2 - 0.35*breath)) * (0.28 + 0.14*breath);',
      '  float ring = exp(-abs(r - (0.24 + 0.07*breath))*14.0) * 0.24;',
      '  col += mix(vec3(0.32,0.72,0.88), vec3(0.88,0.68,0.82), uWarmth) * (halo + ring);',
      '  if(uPulse>0.01) col += vec3(0.65,0.92,1.0)*exp(-abs(r-(1.0-uPulse)*0.75)*16.0)*uPulse*0.55;',
      '  // ゆっくり漂う繊細な星粒',
      '  vec2 g = uv*3.2 + vec2(uLook.x*0.2, uTime*0.03); vec2 cell=floor(g), f=fract(g)-0.5;',
      '  vec2 rn = vec2(hash21(cell+11.3), hash21(cell+27.9))-0.5;',
      '  col += vec3(0.75,0.90,1.0)*exp(-length(f-rn*0.6)*12.0)*smoothstep(0.62,0.99,hash21(cell+5.1))*0.32;',
      '  fragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  };
}));
