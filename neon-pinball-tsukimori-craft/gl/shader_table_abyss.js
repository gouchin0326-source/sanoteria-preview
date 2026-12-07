(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TsukimoriShaderAbyss = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // [C03] 2号台『深海カラクリ潜水艦 アビス・ノーチラス』専用 3D PBR 彫刻チャンク
  // 共通シェーダー土台（pinball_shader.js）へ動的注入：水圧ガラスリフト管・3連クラーケン触手柱・深海クラーケンボス・ブロンズ魚雷発射管・ソナーリング
  var MID_UPPER_GIMMICKS = [
    '    // [Table 2] 左外周：深海水圧ガラス管リフト＆銅パイプバルブ（発光アクア水流）',
    '    if(pApprox.x < -7.4 && pApprox.y > -17.0 && pApprox.y < 7.5){',
    '      float liftPulse = 0.45 + 0.40 * sin(pApprox.y * 1.4 + uTime * 8.0) + uMechF.y * 0.9;',
    '      if(hit3DBar(ro, rd, vec2(-10.1, -15.8), vec2(-10.1, 6.2), 0.36, 0.12, 1.48, bestT, hN, hP, eT)){',
    '        float isCap = smoothstep(0.68, 0.92, eT);',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.16, 0.85, 0.96), BRASS*1.12, isCap); gMet=mix(0.28, 0.97, isCap); gRgh=0.08;',
    '        gEm=mix(vec3(0.18, 0.92, 1.12) * liftPulse, vec3(0.16, 0.10, 0.03), isCap); gMul=1.0;',
    '      }',
    '      if(hit3DCyl(ro, rd, vec2(-10.1, -15.8), 0.56, 0.0, 1.65, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.05; gMet=0.97; gRgh=0.12; gEm=vec3(0.10,0.22,0.24); gMul=1.0; }',
    '      if(hit3DCyl(ro, rd, vec2(-10.1,   6.2), 0.56, 0.0, 1.65, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.05; gMet=0.97; gRgh=0.12; gEm=vec3(0.10,0.22,0.24); gMul=1.0; }',
    '    }',
    '',
    '    // [Table 2] 上部：潜水艦艦橋ロールオーバー仕切り4本＆深海ソナービーコン柱',
    '    if(pApprox.y < -24.0){',
    '      for(int rg = 0; rg < 4; rg++){',
    '        float gx = -4.35 + float(rg) * 2.30;',
    '        if(hit3DBar(ro, rd, vec2(gx, -29.3), vec2(gx, -26.4), 0.18, 0.0, 0.92, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS; gMet=0.98; gRgh=0.10; gEm=vec3(0.06,0.18,0.22); gMul=1.0; }',
    '      }',
    '    }'
  ].join('\n');

  var SCULPTED_GIMMICKS = [
    '    // [Table 2] 右高架ブロンズ送気パイプ（潜水艦ワイヤーフォーム）',
    '    if(pApprox.x > 6.2 && pApprox.y > -20.0 && pApprox.y < 6.5){',
    '      if(hit3DCyl(ro, rd, vec2(8.35, -15.0), 0.26, 0.0, 2.32, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS; gMet=0.97; gRgh=0.14; gEm=vec3(0.0); gMul=1.0; }',
    '      if(hit3DCyl(ro, rd, vec2(8.35,   4.8), 0.26, 0.0, 2.32, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS; gMet=0.97; gRgh=0.14; gEm=vec3(0.0); gMul=1.0; }',
    '      if(hit3DBar(ro, rd, vec2(7.92, -15.0), vec2(7.92, 4.8), 0.14, 2.08, 2.32, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.08; gMet=0.99; gRgh=0.09; gEm=vec3(0.08,0.24,0.28); gMul=1.0; }',
    '      if(hit3DBar(ro, rd, vec2(8.78, -15.0), vec2(8.78, 4.8), 0.14, 2.08, 2.32, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.08; gMet=0.99; gRgh=0.09; gEm=vec3(0.08,0.24,0.28); gMul=1.0; }',
    '    }',
    '',
    '    // [Table 2] 中央ソナー・コンパス立体リング（回転アクア針つき z=-1.8）',
    '    if(abs(pApprox.x - PLAY_CX) < 3.6 && abs(pApprox.y + 1.8) < 3.6){',
    '      vec2 sCtr = vec2(PLAY_CX, -1.8);',
    '      vec2 sDir = vec2(cos(uMechF.z), sin(uMechF.z)) * 1.45;',
    '      if(hit3DCyl(ro, rd, sCtr, 1.55, 0.0, 0.22, bestT, hN, hP)){',
    '        float sd = length(hP.xz - sCtr); float ringS = smoothstep(0.18, 0.0, abs(sd - 1.32));',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.04,0.20,0.28), BRASS*1.12, ringS); gMet=mix(0.35,0.98,ringS); gRgh=0.10; gEm=vec3(0.16,0.92,0.96)*0.28; gMul=1.0;',
    '      }',
    '      if(hit3DBar(ro, rd, sCtr, sCtr + sDir, 0.12, 0.22, 0.44, bestT, hN, hP, eT)){',
    '        hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.32,0.98,1.0); gMet=0.55; gRgh=0.06; gEm=vec3(0.35,1.05,1.15)*0.95; gMul=1.0;',
    '      }',
    '    }',
    '',
    '    // [Table 2] ① 3D彫刻『クラーケン3連触手障壁』（HP3→2→1で紅蓮＆銅の触手柱が1本ずつ退散！）',
    '    if(uActionA.x > 0.5 && abs(pApprox.x - PLAY_CX) < 3.8 && abs(pApprox.y + 12.6) < 2.2){',
    '      for(int gi = 0; gi < 3; gi++){',
    '        if(float(gi) >= uActionA.x - 0.1) continue;',
    '        vec2 gPos = vec2(PLAY_CX + float(gi - 1) * 1.58, -12.6);',
    '        if(length(pApprox - gPos) > 1.35) continue;',
    '        if(hit3DCyl(ro, rd, gPos, 0.52, 0.0, 0.70, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.05; gMet=0.96; gRgh=0.12; gEm=vec3(0.18,0.06,0.10)*(0.5+uActionA.y*1.4); gMul=1.0; }',
    '        if(hit3DCyl(ro, rd, gPos, 0.36, 0.65, 1.72, bestT, hN, hP)){',
    '          vec2 gd = hP.xz - gPos; float ga = atan(gd.y, gd.x); float sucker = 0.78 + 0.25 * sin(ga * 5.0 + hP.y * 6.0);',
    '          hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.68, 0.10, 0.22) * sucker; gMet=0.35; gRgh=0.16; gEm=vec3(1.05, 0.20, 0.36) * 0.35 + vec3(1.2)*uActionA.y; gMul=1.0;',
    '        }',
    '        if(hit3DCyl(ro, rd, gPos, 0.24, 1.66, 2.02, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.30,0.96,0.95); gMet=0.25; gRgh=0.06; gEm=vec3(0.32,1.10,1.05)*(0.65+uActionA.y*1.4); gMul=1.0; }',
    '      }',
    '    }',
    '',
    '    // [Table 2] ② 3D彫刻『深海クラーケン・ボス』（銅ハッチ王座＋3連回転3D紅蓮触手アーマー）',
    '    if(uActionA.z >= 0.0 && abs(pApprox.x - PLAY_CX) < 4.5 && abs(pApprox.y + 10.2) < 4.2){',
    '      vec2 bCtr = vec2(PLAY_CX, -10.2);',
    '      if(hit3DCyl(ro, rd, bCtr, 1.56, 0.0, 0.46, bestT, hN, hP)){',
    '        float rDist = length(hP.xz - bCtr); float rTrim = smoothstep(1.20, 1.50, rDist);',
    '        hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.06,0.22,0.28), BRASS*1.12, rTrim); gMet=mix(0.45,0.98,rTrim); gRgh=0.12; gEm=vec3(0.22,0.92,0.98)*(0.32+0.22*sin(uTime*8.0)) + vec3(1.2)*uActionB.w; gMul=1.0;',
    '      }',
    '      for(int si = 0; si < 3; si++){',
    '        float sa = uActionA.w + float(si) * 2.094395;',
    '        vec2 sPos = bCtr + vec2(cos(sa), sin(sa)) * 2.04;',
    '        if(length(pApprox - sPos) > 1.5) continue;',
    '        vec2 sTan = vec2(-sin(sa), cos(sa)) * 0.65;',
    '        if(hit3DBar(ro, rd, sPos - sTan, sPos + sTan, 0.24, 0.22, 1.62, bestT, hN, hP, eT)){',
    '          float sTrim = smoothstep(0.55, 0.90, eT);',
    '          hasHit=true; gP=hP; gN=hN; gAlb=mix(vec3(0.62,0.08,0.20), BRASS*1.12, sTrim); gMet=mix(0.50,0.98,sTrim); gRgh=0.11; gEm=mix(vec3(1.05,0.20,0.38)*0.36, vec3(0.28,0.96,1.0)*0.48, sTrim) + vec3(1.3)*uActionB.w; gMul=1.0;',
    '        }',
    '      }',
    '    }',
    '',
    '    // [Table 2] ③ 3D彫刻『ブロンズ3連魚雷発射管』（回転3D魚雷チューブ＋発光アクアマズル）',
    '    if(uActionB.x > 0.5 && abs(pApprox.x - PLAY_CX) < 4.5 && abs(pApprox.y + 4.2) < 4.5){',
    '      vec2 cCtr = vec2(PLAY_CX, -4.2); vec2 cDir = vec2(cos(uActionB.y), sin(uActionB.y));',
    '      if(hit3DCyl(ro, rd, cCtr, 1.24, 0.0, 0.58, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=BRASS*1.10; gMet=0.98; gRgh=0.10; gEm=vec3(0.10,0.36,0.42); gMul=1.0; }',
    '      if(hit3DBar(ro, rd, cCtr, cCtr + cDir * 2.45, 0.30, 0.62, 1.28, bestT, hN, hP, eT)){ hasHit=true; gP=hP; gN=hN; gAlb=mix(BRASS*1.12, CHROME, smoothstep(0.55,0.90,eT)); gMet=0.99; gRgh=0.08; gEm=vec3(0.12,0.42,0.48); gMul=1.0; }',
    '      if(hit3DCyl(ro, rd, cCtr + cDir * 2.50, 0.38, 0.58, 1.34, bestT, hN, hP)){ hasHit=true; gP=hP; gN=hN; gAlb=vec3(0.28,0.98,1.0); gMet=0.45; gRgh=0.06; gEm=vec3(0.32,1.15,1.25)*(0.7+0.3*sin(uTime*16.0)); gMul=1.0; }',
    '    }'
  ].join('\n');

  return {
    tableId: 'abyss_nautilus',
    MID_UPPER_GIMMICKS: MID_UPPER_GIMMICKS,
    SCULPTED_GIMMICKS: SCULPTED_GIMMICKS
  };
}));
