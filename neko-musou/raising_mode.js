// Neko Musou — Cat Raising Room Base Module (S02-Base, handoff-ready for Claude Code)
// Zero external network calls, zero localStorage/IndexedDB (in-session companion state).
// Provides:
//   - Favorite Cat Customization (coat, eyeColor, collarColor) synced to both Raising & Musou modes
//   - Finger-chase & Pounce reaction (cat tracks fingertip and leaps playfully at moving finger)
//   - Pinch-to-Feed treat physics (pinch/hold to pick up & dangle fish treat -> cat runs & nibbles)
//   - Gentle Petting reaction (stroke over cat -> purr, squint eyes, heart particles, bond XP)
//   - Idle Cat Behaviors (IDLE, GROOM, STRETCH, LOAF) — extensible by Claude Code in S02-A/B
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const COATS = [
    { id: 0, name: 'クリームぶさかわ', badge: 'クリーム' },
    { id: 1, name: 'ブルーグレーぶさかわ', badge: 'グレー' },
    { id: 2, name: '茶トラ無双', badge: '茶トラ' },
    { id: 3, name: 'ミケ姫', badge: 'ミケ' },
    { id: 4, name: 'くろねこ忍者', badge: 'くろ' }
  ];

  const EYE_COLORS = [
    { id: 'amber', name: 'こはく', rgb: [0.95, 0.62, 0.14] },
    { id: 'emerald', name: 'エメラルド', rgb: [0.22, 0.85, 0.48] },
    { id: 'sapphire', name: 'サファイア', rgb: [0.25, 0.62, 0.98] }
  ];

  const COLLAR_COLORS = [
    { id: 'red', name: '赤スカーフ', rgb: [0.92, 0.18, 0.22] },
    { id: 'gold', name: '金リボン', rgb: [0.96, 0.76, 0.18] },
    { id: 'sky', name: '青バンダナ', rgb: [0.22, 0.68, 0.96] }
  ];

  // Continuous Growth Proportions (same 3D rig & motions scale cleanly from Kitten -> Junior -> Adult!)
  const GROWTH_STAGES = [
    { id: 0, name: '子猫', badge: '🍼子猫', bodyScale: 0.72, headScale: 1.24, legScale: 0.78, voicePitch: 1.34 },
    { id: 1, name: '若猫', badge: '🐾若猫', bodyScale: 0.90, headScale: 1.08, legScale: 0.92, voicePitch: 1.12 },
    { id: 2, name: '成猫', badge: '⚔️成猫', bodyScale: 1.06, headScale: 1.00, legScale: 1.04, voicePitch: 0.94 }
  ];

  function createRaisingRoom() {
    const profile = {
      coatId: 0,
      eyeIdx: 0,
      collarIdx: 0,
      growthStage: 0, // Start as adorable Kitten -> fast 20-30s growth to Junior -> Adult!
      manualGrowth: false,
      bondLevel: 1,
      bondXp: 0,
      bondNext: 45,
      hunger: 75, // 0..100
      mood: 85,   // 0..100
      treatsFed: 0,
      petCount: 0,
      pounceCount: 0,
      ballCatchCount: 0,
      faceSniffCount: 0,
      slowBlinkCount: 0
    };

    const room = {
      active: false,
      behavior: 'IDLE', // 'IDLE' | 'CHASE_FINGER' | 'POUNCE' | 'PET_PURR' | 'EAT_TREAT' | 'BALL_CHASE' | 'BALL_CATCH' | 'GROOM' | 'STRETCH' | 'FACE_SNIFF' | 'SLOW_BLINK'
      behaviorTimer: 0,
      idleCycleTimer: 4.0,
      purrPulse: 0,
      squint: 0,       // 0..1 happy eye squint when petted or slow-blinking
      lickTimer: 0,    // >0 when cat leans up to camera lens & licks playfully!
      tongueOut: 0,    // 0..1 rhythmic pink tongue extension
      treat: { held: false, dropped: false, x: 0, y: 1.8, z: 1.5, vy: 0 },
      ball: { active: false, x: 0, y: 0.35, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, caughtTimer: 0 },
      laser: { active: false, x: 0, z: 1.6, cool: 0 },
      finger: { active: false, x: 0, y: 1.6, z: 1.8, vx: 0, vz: 0, prevX: 0, prevZ: 0, pinch: false, petSpeed: 0 },
      face: { active: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, blink: 0, smile: 0, ttl: 0, cool: 0 },
      statusText: '👆 なでなで・🧶玉投げ・🐟おやつ！顔を近づけるとカメラをのぞいて舐めるよ',
      hearts: [] // lightweight 2D/3D floating heart feedback queue
    };

    function getGrowthProps() {
      const idx = clamp(profile.growthStage, 0, GROWTH_STAGES.length - 1);
      return GROWTH_STAGES[idx];
    }

    function cycleGrowth() {
      profile.manualGrowth = true;
      profile.growthStage = (profile.growthStage + 1) % GROWTH_STAGES.length;
      const g = getGrowthProps();
      room.statusText = `${g.badge} モードに変更！（体格・声の高さが変化）`;
      return g;
    }

    function addBond(amount, label) {
      profile.bondXp += amount;
      profile.mood = clamp(profile.mood + amount * 0.6, 0, 100);
      while (profile.bondXp >= profile.bondNext) {
        profile.bondXp -= profile.bondNext;
        profile.bondLevel++;
        profile.bondNext = Math.round(profile.bondNext * 1.35);
        if (!profile.manualGrowth) {
          profile.growthStage = profile.bondLevel >= 4 ? 2 : (profile.bondLevel >= 2 ? 1 : 0);
        }
      }
      if (label) room.statusText = label;
    }

    // Bonus stats carried directly into Neko Musou battle mode!
    function getMusouBonus() {
      const lv = Math.max(0, profile.bondLevel - 1);
      return {
        atkMult: 1.0 + Math.min(0.45, lv * 0.08),
        speedMult: 1.0 + Math.min(0.28, lv * 0.05),
        bondLevel: profile.bondLevel
      };
    }

    function cycleCoat() {
      profile.coatId = (profile.coatId + 1) % COATS.length;
      return COATS[profile.coatId];
    }
    function cycleEye() {
      profile.eyeIdx = (profile.eyeIdx + 1) % EYE_COLORS.length;
      return EYE_COLORS[profile.eyeIdx];
    }
    function cycleCollar() {
      profile.collarIdx = (profile.collarIdx + 1) % COLLAR_COLORS.length;
      return COLLAR_COLORS[profile.collarIdx];
    }

    function setFaceState(f) {
      if (!f) { room.face.active = false; return; }
      room.face.active = true;
      room.face.x = clamp(f.x || 0, -1, 1);
      room.face.y = clamp(f.y || 0, -1, 1);
      room.face.z = clamp(f.z || 0, -1, 1);
      room.face.yaw = clamp(f.yaw || 0, -1, 1);
      room.face.pitch = clamp(f.pitch || 0, -1, 1);
      room.face.blink = clamp(f.blink || 0, 0, 1);
      room.face.smile = clamp(f.smile || 0, 0, 1);
      room.face.ttl = 0.65;
    }

    function triggerFaceApproachDemo() {
      setFaceState({ x: 0, y: 0, z: 0.72, yaw: 0, pitch: 0, blink: 0, smile: 0 });
      room.face.ttl = 2.4;
      room.face.cool = 0;
    }

    function throwBall(tx, tz) {
      const b = room.ball;
      b.active = true;
      b.x = 0; b.y = 1.65; b.z = 2.6;
      const destX = clamp(tx !== undefined ? tx : ((Math.random() - 0.5) * 7.6), -4.8, 4.8);
      const destZ = clamp(tz !== undefined ? tz : (-2.8 + Math.random() * 2.4), -3.8, 1.5);
      b.vx = (destX - b.x) * 1.45;
      b.vz = (destZ - b.z) * 1.45;
      b.vy = 4.8 + Math.random() * 1.6;
      b.caughtTimer = 0;
      room.statusText = '🧶 玉をポーン！猫が追いかけてキャッチするよ！';
    }

    function spawnTreat(x, z) {
      room.treat.held = true;
      room.treat.dropped = false;
      room.treat.x = clamp(x, -5.5, 5.5);
      room.treat.y = 2.1;
      room.treat.z = clamp(z, -4.5, 4.5);
      room.treat.vy = 0;
      room.statusText = '🐟 おやつをつまんだ！猫の近くに運んで離してね';
    }

    function dropTreat() {
      if (!room.treat.held) return;
      room.treat.held = false;
      room.treat.dropped = true;
      room.treat.vy = 0;
      room.statusText = '🐟 おやつをポトッ！猫が駆け寄るよ';
    }

    function update(dt, cat, hand, hooks) {
      const sDt = Math.min(dt, 0.05);
      profile.hunger = Math.max(15, profile.hunger - sDt * 0.35);
      if (room.face.ttl > 0) {
        room.face.ttl -= sDt;
        if (room.face.ttl <= 0) room.face.active = false;
      }
      if (room.face.cool > 0) room.face.cool -= sDt;
      if (room.lickTimer > 0) {
        room.lickTimer = Math.max(0, room.lickTimer - sDt);
        room.tongueOut = Math.max(0, Math.sin(performance.now() * 0.019));
      } else {
        room.tongueOut = lerp(room.tongueOut, 0, sDt * 12);
      }
      const happyEyes = (room.behavior === 'PET_PURR' || room.behavior === 'SLOW_BLINK');
      room.squint = lerp(room.squint, happyEyes ? 0.94 : 0.0, sDt * 8);

      // Yarn ball physics (bounces around sunlit room until cat catches it!)
      if (room.ball.active) {
        const b = room.ball;
        if (b.caughtTimer > 0) {
          b.caughtTimer -= sDt;
          // Cat holds ball proudly in front of paws
          const fxB = Math.sin(cat.yaw), fzB = Math.cos(cat.yaw);
          b.x = cat.x + fxB * 0.65; b.y = 0.32; b.z = cat.z + fzB * 0.65;
          if (b.caughtTimer <= 0) b.active = false;
        } else {
          b.vy -= 18 * sDt;
          b.x += b.vx * sDt; b.y += b.vy * sDt; b.z += b.vz * sDt;
          b.rot += Math.hypot(b.vx, b.vz) * sDt * 2.5;
          if (b.y < 0.32) { b.y = 0.32; b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * 0.62 : 0; b.vx *= 0.88; b.vz *= 0.88; }
          if (b.x < -5.2 || b.x > 5.2) { b.x = clamp(b.x, -5.2, 5.2); b.vx *= -0.72; }
          if (b.z < -3.8 || b.z > 3.2) { b.z = clamp(b.z, -3.8, 3.2); b.vz *= -0.72; }
        }
      }

      // Update finger world target from hand/pointer state
      const fx = clamp((hand.tipX !== undefined ? hand.tipX : hand.nx) * 6.0, -6.2, 6.2);
      const fz = clamp((hand.tipY !== undefined ? hand.tipY : hand.ny) * 4.5, -4.8, 4.8);
      room.finger.vx = (fx - room.finger.prevX) / Math.max(0.016, sDt);
      room.finger.vz = (fz - room.finger.prevZ) / Math.max(0.016, sDt);
      room.finger.prevX = fx; room.finger.prevZ = fz;
      room.finger.x = fx; room.finger.z = fz;
      room.finger.active = !!hand.locked;
      room.finger.pinch = !!hand.pinch;
      room.finger.petSpeed = hand.petSpeed || 0;

      // Pinch-to-Feed handling
      if (room.finger.active && room.finger.pinch) {
        if (!room.treat.held && !room.treat.dropped) {
          spawnTreat(fx, fz);
        } else if (room.treat.held) {
          room.treat.x = lerp(room.treat.x, fx, sDt * 18);
          room.treat.z = lerp(room.treat.z, fz, sDt * 18);
          room.treat.y = 1.9 + Math.sin(performance.now() * 0.008) * 0.12;
        }
      } else if (room.treat.held) {
        dropTreat();
      }

      // Priority 1: Dropped / Held Treat
      if (room.treat.dropped) {
        room.treat.vy -= 18 * sDt;
        room.treat.y += room.treat.vy * sDt;
        if (room.treat.y < 0.35) { room.treat.y = 0.35; room.treat.vy = 0; }
        const dxT = room.treat.x - cat.x, dzT = room.treat.z - cat.z;
        const dT = Math.hypot(dxT, dzT);
        if (dT > 1.15) {
          cat.tx = room.treat.x; cat.tz = room.treat.z;
          room.behavior = 'CHASE_FINGER';
        } else {
          room.treat.dropped = false;
          room.behavior = 'EAT_TREAT';
          room.behaviorTimer = 1.3;
          profile.hunger = clamp(profile.hunger + 26, 0, 100);
          profile.treatsFed++;
          addBond(22, '🐟 もぐもぐ！おいしそう！（なつきUP）');
          room.hearts.push({ x: cat.x, y: cat.y + 1.5, z: cat.z, life: 1.0 });
          if (hooks && hooks.onHappy) hooks.onHappy('eat');
        }
      } else if (room.treat.held) {
        cat.tx = clamp(room.treat.x * 0.88, -5.2, 5.2);
        cat.tz = clamp(room.treat.z * 0.88, -4.0, 4.0);
        room.behavior = 'CHASE_FINGER';
      } else if (room.ball.active && room.ball.caughtTimer <= 0) {
        // Priority 1B: Chase & Catch Yarn Ball!
        const b = room.ball;
        const dxB = b.x - cat.x, dzB = b.z - cat.z, dB = Math.hypot(dxB, dzB);
        if (dB > 1.05) {
          room.behavior = 'BALL_CHASE';
          cat.tx = b.x; cat.tz = b.z;
          if (dB < 2.6 && cat.y <= 0.82 && Math.random() < sDt * 4) cat.vy = 5.4;
        } else {
          b.caughtTimer = 1.35;
          b.vx = 0; b.vy = 0; b.vz = 0;
          room.behavior = 'BALL_CATCH';
          room.behaviorTimer = 1.35;
          cat.tx = 0; cat.tz = 1.6; // proudly bring ball back toward player!
          profile.ballCatchCount++;
          addBond(20, '🧶 玉をキャッチ！得意げに持ってきたよ！');
          room.hearts.push({ x: cat.x, y: cat.y + 1.5, z: cat.z, life: 1.1 });
          if (hooks && hooks.onHappy) hooks.onHappy('pounce');
        }
      } else if (room.face.active && (room.face.blink > 0.65 || room.face.smile > 0.60) && room.face.cool <= 0) {
        // Priority 2A: Multimodal Face Slow-Blink / Smile -> Cat returns affectionate slow-blink (^ ^) & purrs!
        room.behavior = 'SLOW_BLINK';
        room.behaviorTimer = 1.45;
        room.face.cool = 2.0;
        profile.slowBlinkCount++;
        cat.tx = clamp(room.face.x * 1.8, -2.5, 2.5);
        cat.tz = 2.1;
        addBond(18, '😊 ゆっくり瞬き返し（^ ^）ゴロゴロ♪');
        room.hearts.push({ x: cat.x, y: cat.y + 1.5, z: cat.z, life: 1.1 });
        if (hooks && hooks.onHappy) hooks.onHappy('purr');
      } else if (room.face.active && room.face.z > 0.35 && room.face.cool <= 0) {
        // Priority 2B: Face Approach -> Cat trots right up to camera lens, peeks in & licks the camera!
        room.behavior = 'FACE_SNIFF';
        room.behaviorTimer = 1.85;
        room.face.cool = 2.2;
        room.lickTimer = room.face.z > 0.52 ? 1.45 : 0.75;
        profile.faceSniffCount++;
        cat.tx = clamp(room.face.x * 1.6, -2.0, 2.0);
        cat.tz = 2.75; // right up to the camera lens!
        addBond(18, room.face.z > 0.52 ? '👅 カメラをのぞき込んでぺろぺろ舐めてる！' : '👀 カメラをのぞき込んでクンクンしてる！');
        room.hearts.push({ x: cat.x, y: cat.y + 1.4, z: cat.z, life: 1.1 });
        if (hooks && hooks.onHappy) hooks.onHappy('meow');
      } else if (room.behaviorTimer > 0) {
        room.behaviorTimer -= sDt;
        if (room.behavior !== 'FACE_SNIFF' && room.behavior !== 'SLOW_BLINK' && room.behavior !== 'BALL_CATCH') {
          cat.vx *= 0.85; cat.vz *= 0.85;
        }
        if (room.behaviorTimer <= 0) room.behavior = 'IDLE';
      } else if (room.laser.active) {
        // Priority 3: Interactive Red Laser Pointer Toy (follows finger/hand or darts playfully!)
        const lz = room.laser;
        if (lz.cool > 0) lz.cool = Math.max(0, lz.cool - sDt);
        if (room.finger.active) {
          lz.x = lerp(lz.x, fx, sDt * 18);
          lz.z = lerp(lz.z, fz, sDt * 18);
        } else {
          const tL = performance.now() * 0.0022;
          lz.x = clamp(Math.sin(tL * 1.7) * 3.4 + Math.cos(tL * 2.9) * 1.1, -4.5, 4.5);
          lz.z = clamp(Math.cos(tL * 1.3) * 2.2 + 0.8, -2.6, 3.0);
        }
        const dxL = lz.x - cat.x, dzL = lz.z - cat.z, dL = Math.hypot(dxL, dzL);
        cat.tx = lz.x; cat.tz = lz.z;
        if (dL < 1.15 && lz.cool <= 0) {
          lz.cool = 0.85;
          cat.vy = 6.4;
          room.behavior = 'POUNCE';
          room.behaviorTimer = 0.48;
          addBond(12, '🔴 レーザー光点に全力飛びつき!!（ごきげん＆なつきUP）');
          room.hearts.push({ x: cat.x, y: cat.y + 1.5, z: cat.z, life: 1.0 });
          if (hooks && hooks.onHappy) hooks.onHappy('pounce');
        } else {
          room.behavior = 'CHASE_FINGER';
          room.statusText = '🔴 赤いレーザー光点を夢中で追いかけ中！';
        }
      } else if (room.finger.active) {
        const dxF = fx - cat.x, dzF = fz - cat.z;
        const dF = Math.hypot(dxF, dzF);
        const fSp = Math.hypot(room.finger.vx, room.finger.vz);

        if (dF < 2.2 && fSp > 1.2 && fSp < 18) {
          room.behavior = 'PET_PURR';
          room.purrPulse += sDt * 12;
          cat.vx *= 0.78; cat.vz *= 0.78;
          if (Math.random() < sDt * 3.5) {
            profile.petCount++;
            addBond(8, '💕 ゴロゴロ…気持ちよさそう！');
            room.hearts.push({ x: cat.x + (Math.random() - 0.5) * 0.8, y: cat.y + 1.4, z: cat.z, life: 0.95 });
            if (hooks && hooks.onHappy) hooks.onHappy('purr');
          }
        } else if (dF >= 2.0 && fSp > 14 && cat.y <= 0.85) {
          room.behavior = 'POUNCE';
          room.behaviorTimer = 0.52;
          cat.tx = fx; cat.tz = fz;
          const inv = 1 / Math.max(0.1, dF);
          cat.vx = dxF * inv * 13.5;
          cat.vz = dzF * inv * 13.5;
          cat.vy = 6.8;
          profile.pounceCount++;
          addBond(12, '🐾 ピョン！指にじゃれついた！');
          if (hooks && hooks.onHappy) hooks.onHappy('pounce');
        } else {
          room.behavior = 'CHASE_FINGER';
          cat.tx = fx * 0.82;
          cat.tz = fz * 0.82;
        }
      } else {
        room.idleCycleTimer -= sDt;
        if (room.idleCycleTimer <= 0) {
          room.idleCycleTimer = 3.5 + Math.random() * 3.0;
          const roll = Math.random();
          if (roll < 0.45) {
            room.behavior = 'GROOM'; room.behaviorTimer = 1.8;
            room.statusText = '🐱 ペロペロ…毛づくろい中';
          } else if (roll < 0.80) {
            room.behavior = 'STRETCH'; room.behaviorTimer = 1.5;
            room.statusText = '🐱 うーんっと伸びをしてるよ';
          } else {
            room.behavior = 'IDLE';
            room.statusText = '👆 指をかざす・顔を近づけると反応するよ！';
          }
        }
      }

      // Physics step for cat inside cozy raising room
      if (room.behavior !== 'PET_PURR' && room.behavior !== 'EAT_TREAT' && room.behavior !== 'GROOM' && room.behavior !== 'STRETCH') {
        cat.vx += (cat.tx - cat.x) * 20 * sDt;
        cat.vz += (cat.tz - cat.z) * 20 * sDt;
      }
      const drag = Math.exp(-7.5 * sDt);
      cat.vx *= drag; cat.vz *= drag;
      cat.x = clamp(cat.x + cat.vx * sDt, -5.8, 5.8);
      cat.z = clamp(cat.z + cat.vz * sDt, -4.4, 4.4);
      cat.vy -= 22 * sDt;
      cat.y += cat.vy * sDt;
      if (cat.y < 0.76) { cat.y = 0.76; cat.vy = 0; }

      // Synchronize cat facing & head-tilt with hand/face orientation, or face player warmly!
      const hSp = Math.hypot(cat.vx, cat.vz);
      let targetYaw = 0;
      if (room.behavior === 'PET_PURR' || room.behavior === 'FACE_SNIFF' || room.behavior === 'SLOW_BLINK') targetYaw = 0;
      else if (hSp > 0.6) targetYaw = Math.atan2(cat.vx, cat.vz);
      else if (room.finger.active) targetYaw = Math.atan2(fx - cat.x, fz - cat.z);
      let diff = targetYaw - cat.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      cat.yaw += diff * Math.min(1, sDt * 18);

      const desiredRoll = room.behavior === 'FACE_SNIFF'
        ? Math.sin(performance.now() * 0.005) * 0.22
        : (room.finger.active ? clamp((hand.handRoll || 0) * 0.55, -0.38, 0.38) : (room.behavior === 'PET_PURR' ? Math.sin(room.purrPulse) * 0.14 : 0));
      cat.roll = lerp(cat.roll, desiredRoll, sDt * 12);
      cat.stride += (2.0 + hSp * 1.35) * sDt;
      cat.tailPhase += (room.behavior === 'PET_PURR' || room.behavior === 'SLOW_BLINK' ? 8.5 : 4.2 + hSp * 0.8) * sDt;
      cat.scarfPhase += (4.5 + hSp * 1.1) * sDt;
      cat.animState = room.behavior;

      for (let i = room.hearts.length - 1; i >= 0; i--) {
        const h = room.hearts[i];
        h.y += sDt * 1.4;
        h.life -= sDt;
        if (h.life <= 0) room.hearts.splice(i, 1);
      }
    }

    return {
      profile,
      room,
      COATS,
      EYE_COLORS,
      COLLAR_COLORS,
      GROWTH_STAGES,
      getGrowthProps,
      cycleGrowth,
      cycleCoat,
      cycleEye,
      cycleCollar,
      setFaceState,
      triggerFaceApproachDemo,
      throwBall,
      toggleLaser() {
        room.laser.active = !room.laser.active;
        room.statusText = room.laser.active ? '🔴 レーザーポインターON！赤い光点を追いかけ中！' : '🔴 レーザーOFF（なでなで・玉投げOK）';
        return room.laser.active;
      },
      spawnTreat,
      dropTreat,
      addBondXp: addBond,
      getMusouBonus,
      update
    };
  }

  global.NekoRaisingRoom = { create: createRaisingRoom };
})(window);
