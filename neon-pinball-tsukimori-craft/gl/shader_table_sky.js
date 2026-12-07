(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriShaderSky = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // [C08/F-12] 4号台『天空の星時計・飛行船 スカイ・アストロラーベ』専用 3D PBR 彫刻チャンク
  // 上昇気流ダクト羽根・中央回転アストロラーベ星環・3連雲海バリア・巨大天空飛空艇ボス『アルカディア号』・3Dスターキャノン
  var MID_UPPER_GIMMICKS = [
    '    // [Table 4] 右外周：上昇気流ジェット・ストリーム真鍮ダクト＆蒼金エアフロー',
    '    if(pApprox.x > 6.6 && pApprox.y > -16.5 && pApprox.y < 7.0){',
    '      float windGlow = 0.42 + 0.40 * sin(pApprox.y * 1.6 + uTime * 9.5) + uMechF.y * 0.95;',
    '      if(hit3DBar(ro, rd, vec2(8.75, -15.2), vec2(8.75, 5.8), 0.34, 0.10, 1.42, bestT, hN, hP, eT)){',
    '        float isRib = smoothstep(0.68, 0.92, eT);',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.42, 0.88, 1.0), BRASS*1.15, isRib); gMet=mix(0.32, 0.98, isRib); gRgh=0.08;',
    '        gEm=mix(vec3(0.36, 0.88, 1.18) * windGlow, vec3(0.24, 0.16, 0.04), isRib); gMul=1.0;',
    '      }',
    '      if(hit3DCyl(ro, rd, vec2(8.75, -15.2), 0.54, 0.0, 1.62, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.12; gMet=0.98; gRgh=0.10; gEm=vec3(0.18,0.28,0.34); gMul=1.0; }',
    '      if(hit3DCyl(ro, rd, vec2(8.75,   5.8), 0.54, 0.0, 1.62, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.12; gMet=0.98; gRgh=0.10; gEm=vec3(0.18,0.28,0.34); gMul=1.0; }',
    '    }',
    '',
    '    // [Table 4] 上部：天球儀ロールオーバー黄金仕切り4本',
    '    if(pApprox.y < -24.0){',
    '      for(int rg = 0; rg < 4; rg++){',
    '        float gx = -4.35 + float(rg) * 2.30;',
    '        if(hit3DBar(ro, rd, vec2(gx, -29.3), vec2(gx, -26.4), 0.18, 0.0, 0.96, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.14; gMet=0.99; gRgh=0.08; gEm=vec3(0.14,0.22,0.34); gMul=1.0; }',
    '      }',
    '    }'
  ].join('\n');

  var SCULPTED_GIMMICKS = [
    '    // [Table 4] 中央：回転黄金アストロラーベ星環（z=-4.8）',
    '    if(abs(pApprox.x - PLAY_CX) < 3.8 && abs(pApprox.y + 4.8) < 3.8){',
    '      vec2 aCtr = vec2(PLAY_CX, -4.8);',
    '      vec2 aDir = vec2(cos(uMechF.z), sin(uMechF.z)) * 1.95;',
    '      if(hit3DCyl(ro, rd, aCtr, 2.05, 0.0, 0.24, bestT, hN, hP)){',
    '        float ad = length(hP.xz - aCtr); float ringA = smoothstep(0.22, 0.0, abs(ad - 1.82)) + smoothstep(0.18, 0.0, abs(ad - 1.15));',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.06,0.14,0.32), BRASS*1.18, clamp(ringA,0.0,1.0)); gMet=mix(0.35,0.99,clamp(ringA,0.0,1.0)); gRgh=0.08; gEm=vec3(0.42,0.86,1.15)*0.26 + BRASS*ringA*0.32; gMul=1.0;',
    '      }',
    '      if(hit3DBar(ro, rd, aCtr - aDir, aCtr + aDir, 0.11, 0.24, 0.44, bestT, hN, hP, eT)){',
    '        hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.20; gMet=0.99; gRgh=0.06; gEm=vec3(0.95,0.80,0.32)*0.55; gMul=1.0;',
    '      }',
    '    }',
    '',
    '    // [Table 4] ① 3D彫刻『3連雲海バリア柱』（白銀＆蒼宝石の天空ゲート z=-12.6）',
    '    if(uActionA.x > 0.5 && abs(pApprox.x - PLAY_CX) < 3.8 && abs(pApprox.y + 12.6) < 2.2){',
    '      for(int gi = 0; gi < 3; gi++){',
    '        if(float(gi) >= uActionA.x - 0.1) continue;',
    '        vec2 gPos = vec2(PLAY_CX + float(gi - 1) * 1.58, -12.6);',
    '        if(length(pApprox - gPos) > 1.35) continue;',
    '        if(hit3DCyl(ro, rd, gPos, 0.50, 0.0, 0.72, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.12; gMet=0.98; gRgh=0.10; gEm=vec3(0.14,0.22,0.32)*(0.5+uActionA.y*1.4); gMul=1.0; }',
    '        if(hit3DCyl(ro, rd, gPos, 0.34, 0.68, 1.68, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.86,0.92,1.0); gMet=0.72; gRgh=0.10; gEm=vec3(0.44,0.88,1.18)*0.42 + vec3(1.2)*uActionA.y; gMul=1.0; }',
    '        if(hit3DCyl(ro, rd, gPos, 0.24, 1.64, 2.02, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.38,0.84,1.0); gMet=0.30; gRgh=0.05; gEm=vec3(0.45,0.96,1.25)*(0.7+uActionA.y*1.4); gMul=1.0; }',
    '      }',
    '    }',
    '',
    '    // [Table 4] ② 3D彫刻『巨大天空飛空艇ボス・アルカディア号』（真鍮船体＋回転3連プロペラ翼 z=-10.2）',
    '    if(uActionA.z >= 0.0 && abs(pApprox.x - PLAY_CX) < 4.5 && abs(pApprox.y + 10.2) < 4.2){',
    '      vec2 bCtr = vec2(PLAY_CX, -10.2);',
    '      if(hit3DCyl(ro, rd, bCtr, 1.54, 0.0, 0.50, bestT, hN, hP)){',
    '        float rDist = length(hP.xz - bCtr); float rTrim = smoothstep(1.18, 1.48, rDist);',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.08,0.20,0.44), BRASS*1.18, rTrim); gMet=mix(0.48,0.99,rTrim); gRgh=0.10; gEm=vec3(0.42,0.86,1.18)*(0.35+0.24*sin(uTime*7.0)) + vec3(1.25)*uActionB.w; gMul=1.0;',
    '      }',
    '      for(int si = 0; si < 3; si++){',
    '        float sa = uActionA.w + float(si) * 2.094395;',
    '        vec2 sPos = bCtr + vec2(cos(sa), sin(sa)) * 2.06;',
    '        if(length(pApprox - sPos) > 1.5) continue;',
    '        vec2 sTan = vec2(-sin(sa), cos(sa)) * 0.70;',
    '        if(hit3DBar(ro, rd, sPos - sTan, sPos + sTan, 0.22, 0.28, 1.58, bestT, hN, hP, eT)){',
    '          float sTrim = smoothstep(0.55, 0.90, eT);',
    '          hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.92,0.95,1.0), BRASS*1.18, sTrim); gMet=mix(0.65,0.99,sTrim); gRgh=0.09; gEm=mix(vec3(0.42,0.88,1.15)*0.40, vec3(1.10,0.86,0.34)*0.52, sTrim) + vec3(1.3)*uActionB.w; gMul=1.0;',
    '        }',
    '      }',
    '    }',
    '',
    '    // [Table 4] ③ 3D彫刻『ソーラー・スターキャノン』（黄金天球砲台 z=-4.2）',
    '    if(uActionB.x > 0.5 && abs(pApprox.x - PLAY_CX) < 4.5 && abs(pApprox.y + 4.2) < 4.5){',
    '      vec2 cCtr = vec2(PLAY_CX, -4.2); vec2 cDir = vec2(cos(uActionB.y), sin(uActionB.y));',
    '      if(hit3DCyl(ro, rd, cCtr, 1.24, 0.0, 0.58, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.16; gMet=0.99; gRgh=0.08; gEm=vec3(0.32,0.68,0.92); gMul=1.0; }',
    '      if(hit3DBar(ro, rd, cCtr, cCtr + cDir * 2.45, 0.28, 0.62, 1.28, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=mix(BRASS*1.16, CHROME, smoothstep(0.55,0.90,eT)); gMet=0.99; gRgh=0.07; gEm=vec3(0.38,0.82,1.12); gMul=1.0; }',
    '      if(hit3DCyl(ro, rd, cCtr + cDir * 2.50, 0.36, 0.58, 1.34, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.52,0.94,1.0); gMet=0.40; gRgh=0.05; gEm=vec3(0.60,1.08,1.32)*(0.7+0.3*sin(uTime*16.0)); gMul=1.0; }',
    '    }'
  ].join('\n');

  return {
    tableId: 'sky_astrolabe',
    MID_UPPER_GIMMICKS: MID_UPPER_GIMMICKS,
    SCULPTED_GIMMICKS: SCULPTED_GIMMICKS
  };
}));
