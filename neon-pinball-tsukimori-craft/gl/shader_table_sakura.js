(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriShaderSakura = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // [C04] 3号台『夜桜からくり城 月影天守』専用 3D PBR 彫刻チャンク
  // 共通シェーダー土台へ動的注入：金箔どんでん返し障子・回転金手裏剣・朱赤3連提灯・3連鎧武者障壁・3D巨大和太鼓ボス・花火大筒
  var MID_UPPER_GIMMICKS = [
    '    // [Table 3] 右壁：金箔「どんでん返し」からくり障子（ワープ隠し通路）',
    '    if(pApprox.x > 6.2 && pApprox.y > -6.0 && pApprox.y < 0.0){',
    '      float dGlow = 0.35 + 0.30 * sin(uTime * 5.0) + uMechF.y * 1.4;',
    '      if(hit3DBar(ro, rd, vec2(8.75, -5.2), vec2(8.75, -1.2), 0.34, 0.08, 1.55, bestT, hN, hP, eT)){',
    '        float lat = smoothstep(0.65, 0.90, eT);',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.95, 0.78, 0.36), vec3(0.72, 0.12, 0.14), lat); gMet=mix(0.88, 0.35, lat); gRgh=0.14;',
    '        gEm=vec3(1.10, 0.65, 0.25) * dGlow * 0.45; gMul=1.0;',
    '      }',
    '    }',
    '',
    '    // [Table 3] 左レーン：巨大金箔手裏剣スピナー（超高速回転！）',
    '    if(abs(pApprox.x + 7.8) < 2.6 && abs(pApprox.y + 2.6) < 2.6){',
    '      vec2 shC = vec2(-7.8, -2.6);',
    '      vec2 sh1 = vec2(cos(uMechF.z), sin(uMechF.z)) * 1.35;',
    '      vec2 sh2 = vec2(-sh1.y, sh1.x);',
    '      if(hit3DBar(ro, rd, shC - sh1, shC + sh1, 0.20, 0.38, 0.78, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.18; gMet=0.99; gRgh=0.07; gEm=vec3(0.45,0.28,0.08); gMul=1.0; }',
    '      if(hit3DBar(ro, rd, shC - sh2, shC + sh2, 0.20, 0.38, 0.78, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.18; gMet=0.99; gRgh=0.07; gEm=vec3(0.45,0.28,0.08); gMul=1.0; }',
    '      if(hit3DCyl(ro, rd, shC, 0.38, 0.0, 0.96, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.88,0.12,0.20); gMet=0.45; gRgh=0.10; gEm=vec3(1.0,0.35,0.55)*0.45; gMul=1.0; }',
    '    }',
    '',
    '    // [Table 3] 上部：朱赤鳥居ロールオーバー仕切り4本＆3連朱赤提灯',
    '    if(pApprox.y < -23.5){',
    '      for(int rg = 0; rg < 4; rg++){',
    '        float gx = -4.35 + float(rg) * 2.30;',
    '        if(hit3DBar(ro, rd, vec2(gx, -29.3), vec2(gx, -26.4), 0.18, 0.0, 0.96, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.82,0.12,0.14); gMet=0.35; gRgh=0.16; gEm=vec3(0.35,0.06,0.08); gMul=1.0; }',
    '      }',
    '      for(int li = 0; li < 3; li++){',
    '        float lBit = mod(floor(uMechF.w / pow(2.0, float(li))), 2.0);',
    '        vec2 lPos = vec2(-3.2 + float(li) * 2.30, -24.8);',
    '        if(hit3DCyl(ro, rd, lPos, 0.48, 0.35, 1.32, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.95,0.18,0.20); gMet=0.18; gRgh=0.18; gEm=vec3(1.30,0.28,0.24)*(0.38+lBit*1.15); gMul=1.0; }',
    '      }',
    '    }'
  ].join('\n');

  var SCULPTED_GIMMICKS = [
    '    // [Table 3] ① 3D彫刻『3連からくり鎧武者障壁』（朱赤漆×金箔兜柱がHP3→2→1で1体ずつ撃破！）',
    '    if(uActionA.x > 0.5 && abs(pApprox.x - PLAY_CX) < 3.8 && abs(pApprox.y + 12.6) < 2.2){',
    '      for(int gi = 0; gi < 3; gi++){',
    '        if(float(gi) >= uActionA.x - 0.1) continue;',
    '        vec2 gPos = vec2(PLAY_CX + float(gi - 1) * 1.58, -12.6);',
    '        if(length(pApprox - gPos) > 1.35) continue;',
    '        if(hit3DCyl(ro, rd, gPos, 0.52, 0.0, 0.72, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.10,0.06,0.08); gMet=0.85; gRgh=0.14; gEm=vec3(0.16,0.06,0.08); gMul=1.0; }',
    '        if(hit3DCyl(ro, rd, gPos, 0.38, 0.68, 1.65, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.84,0.12,0.16); gMet=0.45; gRgh=0.14; gEm=vec3(1.10,0.22,0.26)*0.32 + vec3(1.2)*uActionA.y; gMul=1.0; }',
    '        if(hit3DCyl(ro, rd, gPos, 0.28, 1.60, 2.02, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.22; gMet=0.99; gRgh=0.07; gEm=vec3(1.25,0.88,0.32)*(0.55+uActionA.y*1.4); gMul=1.0; }',
    '      }',
    '    }',
    '',
    '    // [Table 3] ② 3D彫刻『巨大和太鼓ボス』（黒漆胴×金箔鋲×3連回転朱赤バチ装甲）',
    '    if(uActionA.z >= 0.0 && abs(pApprox.x - PLAY_CX) < 4.5 && abs(pApprox.y + 10.2) < 4.2){',
    '      vec2 bCtr = vec2(PLAY_CX, -10.2);',
    '      if(hit3DCyl(ro, rd, bCtr, 1.60, 0.0, 0.55, bestT, hN, hP)){',
    '        float rDist = length(hP.xz - bCtr); float rTrim = smoothstep(1.22, 1.54, rDist);',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.95,0.86,0.72), vec3(0.76,0.10,0.14), rTrim); gMet=mix(0.15,0.85,rTrim); gRgh=0.16; gEm=vec3(1.15,0.48,0.62)*(0.26+0.24*sin(uTime*9.0)) + vec3(1.3)*uActionB.w; gMul=1.0;',
    '      }',
    '      for(int si = 0; si < 3; si++){',
    '        float sa = uActionA.w + float(si) * 2.094395;',
    '        vec2 sPos = bCtr + vec2(cos(sa), sin(sa)) * 2.06;',
    '        if(length(pApprox - sPos) > 1.5) continue;',
    '        vec2 sTan = vec2(-sin(sa), cos(sa)) * 0.66;',
    '        if(hit3DBar(ro, rd, sPos - sTan, sPos + sTan, 0.24, 0.24, 1.58, bestT, hN, hP, eT)){',
    '          float sTrim = smoothstep(0.55, 0.90, eT);',
    '          hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.84,0.12,0.18), BRASS*1.18, sTrim); gMet=mix(0.45,0.98,sTrim); gRgh=0.11; gEm=mix(vec3(1.15,0.38,0.58)*0.36, vec3(1.25,0.90,0.34)*0.48, sTrim) + vec3(1.3)*uActionB.w; gMul=1.0;',
    '        }',
    '      }',
    '    }',
    '',
    '    // [Table 3] ③ 3D彫刻『夜桜花火大筒』（黒漆×金箔帯の回転大筒＋桜ピンク発光砲口）',
    '    if(uActionB.x > 0.5 && abs(pApprox.x - PLAY_CX) < 4.5 && abs(pApprox.y + 4.2) < 4.5){',
    '      vec2 cCtr = vec2(PLAY_CX, -4.2); vec2 cDir = vec2(cos(uActionB.y), sin(uActionB.y));',
    '      if(hit3DCyl(ro, rd, cCtr, 1.24, 0.0, 0.58, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.12,0.06,0.08); gMet=0.88; gRgh=0.12; gEm=vec3(0.45,0.18,0.28); gMul=1.0; }',
    '      if(hit3DBar(ro, rd, cCtr, cCtr + cDir * 2.46, 0.30, 0.62, 1.28, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.76,0.10,0.16), BRASS*1.18, smoothstep(0.55,0.90,eT)); gMet=0.92; gRgh=0.10; gEm=vec3(0.48,0.22,0.32); gMul=1.0; }',
    '      if(hit3DCyl(ro, rd, cCtr + cDir * 2.50, 0.38, 0.58, 1.34, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(1.0,0.62,0.82); gMet=0.35; gRgh=0.06; gEm=vec3(1.35,0.58,0.88)*(0.7+0.3*sin(uTime*16.0)); gMul=1.0; }',
    '    }'
  ].join('\n');

  return {
    tableId: 'sakura_castle',
    MID_UPPER_GIMMICKS: MID_UPPER_GIMMICKS,
    SCULPTED_GIMMICKS: SCULPTED_GIMMICKS
  };
}));
