(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./stages.js'));
  else root.NeonSkyTitanCombat = factory(root.NeonSkyTitanStages);
}(typeof globalThis === 'object' ? globalThis : this, function (StagesMod) {
  'use strict';

  // NEON SKY: TITAN — 渓谷前進チェイス × 雑魚編隊 → 1対1巨神ボス決戦エンジン（純粋モジュール）
  // ・画面の96%が純粋なWebGL2世界、敵そのものがHP＆予兆スイッチ
  // ・回避（バレルロール）は無敵＋ニアミス加速、前払い/タップで光刃連射、グー→パー/長押し離しで極太チャージ閃光

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function valleyCenter(z) {
    return Math.sin(z * 0.022) * 16.0 + Math.sin(z * 0.0095) * 8.0;
  }

  function createCombat() {
    var state = {
      stageIdx: 0,
      stage: StagesMod.getStage(0),
      phase: 'waves',       // 'waves' | 'boss_intro' | 'boss' | 'clear' | 'defeat'
      time: 0,
      stageTime: 0,

      // プレイヤー機体（渓谷内の相対オフセット rx, ry と ワールド camX/Y/Z）
      rx: 0, ry: 0,
      camX: 0, camY: 6.2, camZ: 0,
      yaw: 0, pitch: 0, roll: 0,
      hp: 5, maxHp: 5,
      invuln: 0,
      rollTimer: 0,
      rollDir: 1,
      shieldActive: false,
      boost: 0,
      score: 0,
      combo: 0,
      fireCooldown: 0,
      chargeLevel: 0,
      overclockTimer: 0,    // パワーアップ（8秒間の3連光刃オーバークロック！）
      powerup: { active: false, rx: 0, ry: 0, dz: 0 },
      beamFlash: 0,
      shockwave: 0,
      damageFlash: 0,
      skyClearAmt: 0,       // ボス撃破で嵐の空が一気に晴れ渡る演出 (0..1)

      // 雑魚編隊（同時最大8機・4種フォーメーション → 外接球スキップで激軽＆大迫力！）
      waveNum: 0,
      drones: [],
      explosions: [],       // 3D HDR 爆発光球（最大4同時）

      // 1対1 巨神ボス（降臨と同時に360°全方位オービタル・アリーナ戦へシームレス移行！）
      arenaX: 0, arenaY: 8.0, arenaZ: 0,
      orbitAngle: Math.PI,
      orbitRadius: 28.0,
      orbitVel: 0,
      bossFacing: Math.PI,
      isFlanking: false,
      camShake: 0,
      boss: {
        active: false,
        rx: 0, ry: 1.5, dz: 38.0,
        hp: 24, maxHp: 24,
        telegraph: 0,       // 0..1 紅く収束する攻撃予兆（これがスイッチ！）
        vulnerable: 0,      // 0..1 蒼白く開いた弱点状態
        fireTimer: 2.0,
        hitFlash: 0,
        escortMask: 0       // HP70%/35%で護衛ドローン編隊を召喚！
      },

      // 弾丸（自機光刃・敵光弾）
      shots: [],
      enemyShots: []
    };

    var uid = 1;

    function toWorld(rx, ry, dz) {
      if (state.phase === 'boss') {
        var cy = Math.cos(state.yaw), sy = Math.sin(state.yaw);
        return {
          wx: state.camX + sy * dz + cy * rx,
          wy: clamp(6.6 + ry, 1.5, 16.0),
          wz: state.camZ + cy * dz - sy * rx
        };
      }
      var z = state.camZ + dz;
      return { wx: valleyCenter(z) + rx, wy: 6.6 + ry, wz: z };
    }

    function pushExplosion(rx, ry, dz, size) {
      var w = toWorld(rx, ry, dz);
      state.explosions.push({ x: w.wx, y: w.wy, z: w.wz, age: 0, dur: size > 1.5 ? 0.65 : 0.42, size: size || 1.0 });
      if (state.explosions.length > 4) state.explosions.shift();
    }

    function spawnDroneWave() {
      state.waveNum++;
      state.drones = [];
      var count = Math.min(8, 4 + state.waveNum + (state.stageIdx >= 3 ? 1 : 0));
      var form = (state.waveNum + state.stageIdx) % 4; // 0:V字編隊 1:螺旋スウォーム 2:挟撃ツイン 3:エース護衛陣
      for (var i = 0; i < count; i++) {
        var frac = count === 1 ? 0 : ((i / (count - 1)) - 0.5) * 2.0; // -1..1
        var rx = frac * 7.8;
        var ry = 0.6 + Math.sin(i * 1.7 + state.waveNum) * 2.4;
        var dz = 28.0 + Math.abs(frac) * 10.0 + i * 1.4;
        var isAce = (form === 3 && i === Math.floor(count / 2));
        if (form === 0) {
          // V字アロー編隊
          rx = frac * 8.2;
          ry = 1.6 - Math.abs(frac) * 2.2;
          dz = 24.0 + Math.abs(frac) * 14.0;
        } else if (form === 1) {
          // 螺旋スウォーム
          var a = (i / count) * Math.PI * 2.0;
          rx = Math.cos(a) * 6.8;
          ry = 0.9 + Math.sin(a) * 2.8;
          dz = 24.0 + i * 2.4;
        } else if (form === 2) {
          // 左右挟撃ツイン編隊
          var side = (i % 2 === 0) ? -1 : 1;
          rx = side * (4.2 + Math.floor(i / 2) * 1.7);
          ry = ((i % 3) - 1) * 1.9 + 0.5;
          dz = 23.0 + Math.floor(i / 2) * 4.5;
        }
        state.drones.push({
          id: uid++,
          rx: rx,
          ry: ry,
          dz: dz,
          baseRx: rx,
          baseRy: ry,
          hp: state.stage.droneHp + (isAce ? 2 : 0),
          maxHp: state.stage.droneHp + (isAce ? 2 : 0),
          ace: isAce,
          fireTimer: 0.95 + (i % 4) * 0.42,
          hitFlash: 0,
          alive: true
        });
      }
    }

    function spawnBossEscorts() {
      var count = 3;
      for (var i = 0; i < count; i++) {
        var side = i - 1;
        state.drones.push({
          id: uid++,
          rx: side * 6.8,
          ry: 1.4 + (i === 1 ? 1.8 : -0.6),
          dz: 26.0 + Math.abs(side) * 4.0,
          baseRx: side * 6.8,
          baseRy: 1.4,
          hp: Math.max(1, state.stage.droneHp - 1),
          maxHp: Math.max(1, state.stage.droneHp - 1),
          ace: i === 1,
          fireTimer: 1.2 + i * 0.5,
          hitFlash: 0,
          alive: true
        });
      }
      if (state.drones.length > 8) state.drones = state.drones.slice(-8);
    }

    function startStage(stageIdx) {
      state.stageIdx = clamp(stageIdx | 0, 0, StagesMod.COUNT - 1);
      state.stage = StagesMod.getStage(state.stageIdx);
      state.phase = 'waves';
      state.stageTime = 0;
      state.rx = 0; state.ry = 0;
      state.hp = state.maxHp;
      state.invuln = 0;
      state.rollTimer = 0;
      state.shieldActive = false;
      state.boost = 0;
      state.combo = 0;
      state.fireCooldown = 0;
      state.chargeLevel = 0;
      state.overclockTimer = 0;
      state.powerup.active = false;
      state.beamFlash = 0;
      state.shockwave = 0;
      state.damageFlash = 0;
      state.skyClearAmt = 0;
      state.waveNum = 0;
      state.explosions = [];
      state.shots = [];
      state.enemyShots = [];
      state.boss.active = false;
      state.boss.hp = state.stage.bossHp;
      state.boss.maxHp = state.stage.bossHp;
      state.boss.telegraph = 0;
      state.boss.vulnerable = 0;
      state.boss.fireTimer = state.stage.fireRate;
      state.boss.hitFlash = 0;
      state.boss.escortMask = 0;
      spawnDroneWave();
    }

    function findLockedTarget() {
      var best = null;
      var bestD = 999;
      for (var i = 0; i < state.drones.length; i++) {
        var d = state.drones[i];
        if (!d.alive) continue;
        var dist = Math.hypot(d.rx - state.rx, d.ry - state.ry) + d.dz * 0.08;
        if (dist < bestD) { bestD = dist; best = d; }
      }
      if (state.boss.active) {
        var bDist = Math.hypot(state.boss.rx - state.rx, state.boss.ry - state.ry);
        if (!best || bDist < bestD + 3.0) best = state.boss;
      }
      return best;
    }

    function firePlayerShot(isCharged, events) {
      if (state.phase === 'clear' || state.phase === 'defeat') return;
      if (!isCharged && state.fireCooldown > 0) return;
      state.fireCooldown = isCharged ? 0.24 : 0.13;

      var tx = state.rx, ty = state.ry, tz = 34.0;
      var locked = findLockedTarget();
      if (locked) { tx = locked.rx; ty = locked.ry; tz = locked.dz; }

      var dmg = isCharged ? 6 : 1;
      var offsets = (!isCharged && state.overclockTimer > 0) ? [-1.5, 0, 1.5] : [0];
      for (var oi = 0; oi < offsets.length; oi++) {
        state.shots.push({
          rx: state.rx + offsets[oi], ry: state.ry - 0.3, dz: 2.0,
          tx: tx + offsets[oi] * 0.35, ty: ty, tz: tz,
          dmg: dmg,
          charged: !!isCharged,
          alive: true
        });
      }
      var tw = toWorld(tx, ty, tz);
      if (isCharged) {
        state.beamFlash = 1.0;
        state.shockwave = 0.78;
        events.push({ type: 'charge_blast', wx: tw.wx, wy: tw.wy, wz: tw.wz });
      } else {
        events.push({ type: 'shot', wx: tw.wx, wy: tw.wy, wz: tw.wz, overclock: state.overclockTimer > 0 });
      }
    }

    function spawnEnemyVolley(srcX, srcY, srcDz, pattern, events) {
      var spd = 28.0 + state.stageIdx * 1.6;
      var mk = function (ox, oy) {
        state.enemyShots.push({
          rx: srcX + ox, ry: srcY + oy, dz: srcDz,
          vx: ((state.rx - (srcX + ox)) * 0.48),
          vy: ((state.ry - (srcY + oy)) * 0.48),
          vz: -spd,
          alive: true
        });
      };
      if (pattern === 'spread3') {
        mk(-2.6, 0); mk(0, 0); mk(2.6, 0);
      } else if (pattern === 'ring') {
        mk(-2.4, 1.4); mk(2.4, 1.4); mk(0, -1.6);
      } else if (pattern === 'sweeper') {
        mk(-3.0, 0.4); mk(3.0, -0.4);
      } else {
        mk(0, 0);
      }
      events.push({ type: 'enemy_fire' });
    }

    function step(dt, input) {
      dt = clamp(dt || 0.016, 0.001, 0.06);
      input = input || {};
      var events = [];
      state.time += dt;
      state.stageTime += dt;

      if (state.fireCooldown > 0) state.fireCooldown = Math.max(0, state.fireCooldown - dt);
      if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);
      if (state.rollTimer > 0) state.rollTimer = Math.max(0, state.rollTimer - dt);
      state.beamFlash = Math.max(0, state.beamFlash - dt * 2.4);
      state.shockwave = Math.max(0, state.shockwave - dt * 1.4);
      state.damageFlash = Math.max(0, state.damageFlash - dt * 2.8);
      state.camShake = Math.max(0, state.camShake - dt * 3.8);

      // ステージクリア後の朝焼け余韻
      if (state.phase === 'clear') {
        state.skyClearAmt = Math.min(1, state.skyClearAmt + dt * 0.85);
        state.camZ += 26.0 * dt;
        state.camX = valleyCenter(state.camZ);
        state.camY += (8.5 - state.camY) * Math.min(1, dt * 2.0);
        return events;
      }
      if (state.phase === 'defeat') {
        state.camZ += 12.0 * dt;
        state.camX = valleyCenter(state.camZ);
        return events;
      }

      // 1) 回避バレルロール／360°オービタルダッシュ（左右フリック / 空中左右スワイプ）
      if (input.swipeX && state.rollTimer <= 0.05) {
        state.rollDir = input.swipeX > 0 ? 1 : -1;
        state.rollTimer = 0.42;
        state.invuln = Math.max(state.invuln, 0.52);
        if (state.phase === 'boss') {
          // 360°全方位アリーナ：ボスの側面・背後へ一気に回り込む超音速オービタルダッシュ！
          state.orbitVel += state.rollDir * 4.8;
        } else {
          state.rx = clamp(state.rx + state.rollDir * 6.2, -13.5, 13.5);
        }
        state.boost = Math.min(1, state.boost + 0.72);
        events.push({ type: 'barrel_roll', dir: state.rollDir });
      }

      // 1.5) 手の前出し(depthZ)／マッハブースト加速！
      if ((input.boostPulse || (input.depthZ && input.depthZ > 0.35)) && state.boost < 0.78) {
        state.boost = 1.0;
        state.shockwave = Math.max(state.shockwave, 0.45);
        events.push({ type: 'mach_boost' });
      }

      // 2) シールド（パー静止 / 2本指ホールド）
      state.shieldActive = !!input.shield;

      // 3) 自由飛行＆照準移動（ウェーブ＝渓谷チェイス、ボス＝360°全方位オービタル空中戦！）
      var sxIn = clamp(input.steerX || 0, -1, 1);
      var syIn = clamp(input.steerY || 0, -1, 1);
      var ty = syIn * 5.8;
      state.ry += (ty - state.ry) * Math.min(1, dt * 10.5);
      var rollSpin = state.rollTimer > 0 ? state.rollDir * (1.0 - state.rollTimer / 0.42) * Math.PI * 2.0 : 0;

      if (state.phase === 'boss' && state.boss.active) {
        // 360°全方位バトル：巨神ボスの周囲を自由旋回しながら側面・背後(FLANK 2x)を狙う！
        state.orbitAngle += (sxIn * 2.15 + state.orbitVel) * dt;
        state.orbitVel *= Math.exp(-4.8 * dt);
        var tgtR = 27.5 - state.boost * 8.5;
        state.orbitRadius += (tgtR - state.orbitRadius) * Math.min(1, dt * 5.2);
        state.boost = Math.max(0, state.boost - dt * 0.52);

        state.camX = state.arenaX + Math.sin(state.orbitAngle) * state.orbitRadius;
        state.camZ = state.arenaZ + Math.cos(state.orbitAngle) * state.orbitRadius;
        state.camY = clamp(7.2 + state.ry, 1.8, 15.0);
        state.rx = 0;

        // ボスの向きをゆっくりプレイヤーへ追従させ、素早く回り込むと側面・背後クリティカル！
        var angDiff = Math.atan2(Math.sin(state.orbitAngle - state.bossFacing), Math.cos(state.orbitAngle - state.bossFacing));
        state.bossFacing += clamp(angDiff, -0.58 * dt, 0.58 * dt);
        state.isFlanking = Math.abs(angDiff) > 0.95;

        var bwx = state.arenaX + Math.sin(state.time * 0.72) * 3.4;
        var bwy = state.arenaY + Math.cos(state.time * 0.95) * 2.0;
        var bwz = state.arenaZ + Math.cos(state.time * 0.62) * 3.4;
        var dxB = bwx - state.camX, dyB = bwy - state.camY, dzB = bwz - state.camZ;
        var distHoriz = Math.max(4.0, Math.hypot(dxB, dzB));
        state.yaw = Math.atan2(dxB, dzB);
        state.pitch = clamp(Math.atan2(dyB, distHoriz), -0.40, 0.40);
        state.roll = clamp(-sxIn * 0.48 - state.orbitVel * 0.16, -0.62, 0.62) + rollSpin;
        state.boss.rx = 0;
        state.boss.ry = bwy - 6.6;
        state.boss.dz = distHoriz;
      } else {
        state.isFlanking = false;
        var tx = sxIn * 13.5;
        var prevRx = state.rx;
        state.rx += (tx - state.rx) * Math.min(1, dt * (state.rollTimer > 0 ? 15.0 : 10.5));
        var vx = (state.rx - prevRx) / dt;

        var fwdSpd = state.stage.speed + state.boost * 24.0;
        state.boost = Math.max(0, state.boost - dt * 0.52);
        state.camZ += fwdSpd * dt;
        var vc = valleyCenter(state.camZ);
        state.camX = vc + state.rx;
        state.camY = clamp(6.6 + state.ry, 1.5, 14.5);

        var vcSlope = (valleyCenter(state.camZ + 4.0) - vc) / 4.0;
        state.yaw = Math.atan(vcSlope * 0.58 + (state.rx / 13.5) * 0.44);
        state.pitch = clamp((state.ry / 5.8) * 0.34 - 0.02, -0.36, 0.36);
        state.roll = clamp(-vx * 0.036 - sxIn * 0.24, -0.62, 0.62) + rollSpin;
      }

      // 4) 攻撃アクション（前払い / タップ / 銃ポーズ連射 / グー溜め→パー解放チャージレーザー）
      state.chargeLevel = clamp(input.charge || 0, 0, 1);
      if (input.burstFire) {
        firePlayerShot(true, events);
      } else if (input.fire || input.fingerGun) {
        firePlayerShot(false, events);
      }

      // 3D HDR 爆発光球の進行
      for (var xi = state.explosions.length - 1; xi >= 0; xi--) {
        state.explosions[xi].age += dt;
        if (state.explosions[xi].age >= state.explosions[xi].dur) state.explosions.splice(xi, 1);
      }

      // 5) 雑魚ウェーブ進行 → 全滅で次ウェーブ → 最終ウェーブ後は360°全方位1対1巨神ボス降臨！
      var aliveCount = 0;
      for (var i = 0; i < state.drones.length; i++) {
        var dr = state.drones[i];
        if (!dr.alive) continue;
        aliveCount++;
        dr.hitFlash = Math.max(0, dr.hitFlash - dt * 5.0);
        dr.dz = Math.max(17.5, dr.dz - dt * 7.5);
        dr.rx += Math.sin(state.time * 2.3 + dr.id * 1.1) * dt * 3.4;
        dr.ry += Math.cos(state.time * 1.8 + dr.id * 0.9) * dt * 1.6;
        dr.rx = clamp(dr.rx, -9.8, 9.8);
        dr.ry = clamp(dr.ry, -2.5, 4.8);
        dr.fireTimer -= dt;
        if (dr.fireTimer <= 0) {
          dr.fireTimer = 2.1 + (dr.id % 3) * 0.45;
          spawnEnemyVolley(dr.rx, dr.ry, dr.dz, dr.ace ? 'sweeper' : 'single', events);
        }
      }

      if (state.phase === 'waves') {
        if (aliveCount === 0) {
          // 雑魚編隊を全滅させると黄金のパワーアップ結晶（3連光刃＋HP回復）が出現！
          if (!state.powerup.active) {
            state.powerup.active = true;
            state.powerup.rx = clamp(state.rx * 0.5, -5, 5);
            state.powerup.ry = 0.8;
            state.powerup.dz = 24.0;
          }
          if (state.waveNum < state.stage.waves) {
            spawnDroneWave();
            events.push({ type: 'next_wave', wave: state.waveNum });
          } else {
            // 360°全方位 1対1 巨神ボス降臨！！
            state.phase = 'boss';
            state.arenaZ = state.camZ + 30.0;
            state.arenaX = valleyCenter(state.arenaZ);
            state.arenaY = 8.0;
            state.orbitAngle = Math.PI;
            state.orbitRadius = 30.0;
            state.orbitVel = 0;
            state.bossFacing = Math.PI;
            state.isFlanking = false;
            state.boss.active = true;
            state.boss.rx = 0; state.boss.ry = 1.4; state.boss.dz = 30.0;
            state.boss.hp = state.stage.bossHp;
            state.boss.maxHp = state.stage.bossHp;
            state.boss.fireTimer = state.stage.fireRate;
            state.boss.escortMask = 0;
            state.shockwave = 0.9;
            state.camShake = 0.7;
            pushExplosion(0, 1.6, 30.0, 2.2);
            events.push({ type: 'boss_appear', stage: state.stage });
          }
        }
      } else if (state.phase === 'boss' && state.boss.active) {
        var b = state.boss;
        b.hitFlash = Math.max(0, b.hitFlash - dt * 5.0);

        var hpRatio = b.hp / Math.max(1, b.maxHp);
        if (hpRatio <= 0.70 && (b.escortMask & 1) === 0) {
          b.escortMask |= 1;
          spawnBossEscorts();
        } else if (hpRatio <= 0.35 && (b.escortMask & 2) === 0) {
          b.escortMask |= 2;
          spawnBossEscorts();
          if (!state.powerup.active) {
            state.powerup.active = true;
            state.powerup.rx = clamp(state.rx * 0.4, -4, 4);
            state.powerup.ry = 0.8;
            state.powerup.dz = 26.0;
          }
        }

        b.fireTimer -= dt;
        // 攻撃0.75秒前から紅く収束（予兆スイッチ！）
        b.telegraph = b.fireTimer < 0.75 ? clamp(1.0 - b.fireTimer / 0.75, 0, 1) : 0;
        b.vulnerable = (b.telegraph < 0.1 || state.isFlanking) ? 1.0 : 0.25;
        if (b.fireTimer <= 0) {
          b.fireTimer = state.stage.fireRate;
          spawnEnemyVolley(b.rx, b.ry, b.dz, state.stage.pattern, events);
        }
      }

      // パワーアップ結晶の接近＆吸収（3連オーバークロック8秒＋HP1回復！）
      if (state.overclockTimer > 0) state.overclockTimer = Math.max(0, state.overclockTimer - dt);
      if (state.powerup.active) {
        state.powerup.dz -= 14.0 * dt;
        if (state.powerup.dz <= 3.0 && state.powerup.dz >= -2.0 && Math.hypot(state.powerup.rx - state.rx, state.powerup.ry - state.ry) < 3.8) {
          state.powerup.active = false;
          state.overclockTimer = 8.0;
          state.hp = Math.min(state.maxHp, state.hp + 1);
          state.beamFlash = 0.72;
          state.shockwave = Math.max(state.shockwave, 0.55);
          events.push({ type: 'powerup' });
        } else if (state.powerup.dz < -3.0) {
          state.powerup.active = false;
        }
      }

      // 6) 自機ショット更新＆命中判定
      for (var s = 0; s < state.shots.length; s++) {
        var sh = state.shots[s];
        if (!sh.alive) continue;
        sh.dz += (sh.charged ? 98.0 : 76.0) * dt;
        sh.rx += (sh.tx - sh.rx) * Math.min(1, dt * 9.5);
        sh.ry += (sh.ty - sh.ry) * Math.min(1, dt * 9.5);

        // 雑魚命中
        for (var di = 0; di < state.drones.length; di++) {
          var dr2 = state.drones[di];
          if (!dr2.alive) continue;
          if (Math.abs(sh.dz - dr2.dz) < 4.8 && Math.hypot(sh.rx - dr2.rx, sh.ry - dr2.ry) < (sh.charged ? 4.2 : 2.7)) {
            sh.alive = false;
            dr2.hp -= sh.dmg;
            dr2.hitFlash = 1.0;
            var dw = toWorld(dr2.rx, dr2.ry, dr2.dz);
            if (dr2.hp <= 0) {
              dr2.alive = false;
              state.combo++;
              var pts = (dr2.ace ? 500 : 300) * state.combo;
              state.score += pts;
              state.shockwave = Math.max(state.shockwave, dr2.ace ? 0.68 : 0.48);
              state.camShake = Math.max(state.camShake, dr2.ace ? 0.55 : 0.32);
              pushExplosion(dr2.rx, dr2.ry, dr2.dz, dr2.ace ? 1.45 : 1.05);
              events.push({ type: 'drone_down', rx: dr2.rx, ry: dr2.ry, wx: dw.wx, wy: dw.wy, wz: dw.wz, combo: state.combo, pts: pts, ace: dr2.ace });
            } else {
              events.push({ type: 'hit', wx: dw.wx, wy: dw.wy, wz: dw.wz });
            }
            break;
          }
        }

        // 巨神ボス命中（360°側面・背後回り込みで FLANK 2x クリティカル！）
        if (sh.alive && state.boss.active) {
          var b2 = state.boss;
          if (Math.abs(sh.dz - b2.dz) < 5.8 && Math.hypot(sh.rx - b2.rx, sh.ry - b2.ry) < (sh.charged ? 5.5 : 4.2)) {
            sh.alive = false;
            var flankMult = state.isFlanking ? 2 : 1;
            var effDmg = (b2.vulnerable > 0.5 ? sh.dmg : Math.max(1, Math.floor(sh.dmg * 0.6))) * flankMult;
            b2.hp = Math.max(0, b2.hp - effDmg);
            b2.hitFlash = 1.0;
            state.score += 180 * effDmg;
            var bw = toWorld(b2.rx, b2.ry, b2.dz);
            if (b2.hp <= 0) {
              b2.active = false;
              state.drones = [];
              state.enemyShots = [];
              state.phase = 'clear';
              state.shockwave = 1.0;
              state.beamFlash = 1.0;
              state.camShake = 1.0;
              state.score += 3000 * (state.stageIdx + 1);
              pushExplosion(b2.rx, b2.ry, b2.dz, 2.8);
              events.push({ type: 'boss_down', stage: state.stage, score: state.score, wx: bw.wx, wy: bw.wy, wz: bw.wz });
            } else {
              if (sh.charged || state.isFlanking) {
                state.camShake = Math.max(state.camShake, sh.charged ? 0.55 : 0.28);
                if (sh.charged) pushExplosion(b2.rx, b2.ry, b2.dz - 2.0, 1.3);
              }
              events.push({ type: 'boss_hit', hpRatio: b2.hp / b2.maxHp, wx: bw.wx, wy: bw.wy, wz: bw.wz, critical: !!sh.charged, flank: state.isFlanking });
            }
          }
        }
        if (sh.dz > 62.0) sh.alive = false;
      }
      state.shots = state.shots.filter(function (x) { return x.alive; });

      // 7) 敵弾更新＆回避／シールド反射／被弾判定
      for (var e = 0; e < state.enemyShots.length; e++) {
        var es = state.enemyShots[e];
        if (!es.alive) continue;
        es.rx += es.vx * dt;
        es.ry += es.vy * dt;
        es.dz += es.vz * dt;
        if (es.dz <= 2.4 && es.dz >= -2.5) {
          var distP = Math.hypot(es.rx - state.rx, es.ry - state.ry);
          if (distP < 1.85) {
            es.alive = false;
            if (state.invuln > 0) {
              // バレルロール無敵回避！
              state.boost = Math.min(1, state.boost + 0.52);
              state.score += 400;
              events.push({ type: 'dodge' });
            } else if (state.shieldActive) {
              // パー静止シールドで敵弾を反射！
              state.score += 500;
              state.shockwave = 0.55;
              firePlayerShot(false, events);
              events.push({ type: 'parry' });
            } else {
              state.hp = Math.max(0, state.hp - 1);
              state.invuln = 1.1;
              state.combo = 0;
              state.damageFlash = 1.0;
              events.push({ type: 'player_hit', hp: state.hp });
              if (state.hp <= 0) {
                state.phase = 'defeat';
                events.push({ type: 'defeat', score: state.score });
              }
            }
          } else if (distP < 3.5 && es.dz <= 0.6 && !es.grazed) {
            // 紙一重ニアミス加速！
            es.grazed = true;
            state.boost = Math.min(1, state.boost + 0.30);
            state.score += 150;
            events.push({ type: 'graze' });
          }
        }
        if (es.dz < -4.0) es.alive = false;
      }
      state.enemyShots = state.enemyShots.filter(function (x) { return x.alive; });

      return events;
    }

    function getRenderState() {
      var vc = valleyCenter(state.camZ);
      var dronesOut = [];
      for (var i = 0; i < state.drones.length; i++) {
        var d = state.drones[i];
        if (d.alive) {
          var dw = toWorld(d.rx, d.ry, d.dz);
          dronesOut.push({ x: dw.wx, y: dw.wy, z: dw.wz, flash: d.hitFlash, ace: !!d.ace });
        }
      }
      var bossPos = null;
      if (state.boss.active) {
        var bw = toWorld(state.boss.rx, state.boss.ry, state.boss.dz);
        bossPos = {
          x: bw.wx,
          y: bw.wy,
          z: bw.wz,
          hpRatio: state.boss.hp / Math.max(1, state.boss.maxHp),
          telegraph: state.boss.telegraph,
          flash: state.boss.hitFlash
        };
      }
      var shotsOut = [];
      for (var s = 0; s < Math.min(10, state.shots.length); s++) {
        var sh = state.shots[s];
        var sw = toWorld(sh.rx, sh.ry, sh.dz);
        shotsOut.push({ x: sw.wx, y: sw.wy, z: sw.wz, kind: sh.charged ? 2.0 : 1.0 });
      }
      for (var e = 0; e < Math.min(5, state.enemyShots.length); e++) {
        var es = state.enemyShots[e];
        var ew = toWorld(es.rx, es.ry, es.dz);
        shotsOut.push({ x: ew.wx, y: ew.wy, z: ew.wz, kind: 3.0 });
      }
      if (state.powerup.active) {
        var pw = toWorld(state.powerup.rx, state.powerup.ry, state.powerup.dz);
        shotsOut.push({ x: pw.wx, y: pw.wy, z: pw.wz, kind: 4.0 });
      }
      var explOut = [];
      for (var x = 0; x < Math.min(4, state.explosions.length); x++) {
        var ex = state.explosions[x];
        explOut.push({ x: ex.x, y: ex.y, z: ex.z, p: clamp(ex.age / ex.dur, 0.01, 1.0), size: ex.size });
      }
      var locked = findLockedTarget();
      var lockedOut = null;
      if (locked) {
        var lw = toWorld(locked.rx, locked.ry, locked.dz);
        lockedOut = {
          x: lw.wx, y: lw.wy, z: lw.wz,
          isBoss: locked === state.boss,
          telegraph: locked === state.boss ? state.boss.telegraph : 0
        };
      }
      var shAmt = state.camShake * 0.025;
      var shYaw = shAmt * Math.sin(state.time * 73.0);
      var shPitch = shAmt * Math.cos(state.time * 61.0);
      return {
        time: state.time,
        x: state.camX, y: state.camY, z: state.camZ,
        yaw: state.yaw + shYaw, pitch: state.pitch + shPitch, roll: state.roll,
        fov: 1.18 - state.boost * 0.24,
        boost: state.boost,
        skyPhase: state.stage.skyPhase + state.skyClearAmt * 0.65,
        stormAmt: state.phase === 'boss' ? (1.0 - state.skyClearAmt) : 0.0,
        bossSym: state.stage.symmetry,
        bossColor: state.stage.color,
        boss: bossPos,
        drones: dronesOut,
        shots: shotsOut,
        explosions: explOut,
        lockedTarget: lockedOut,
        shockwave: state.shockwave,
        beamFlash: state.beamFlash,
        damageFlash: state.damageFlash,
        shield: state.shieldActive ? 1.0 : 0.0,
        overclock: state.overclockTimer > 0 ? 1.0 : 0.0,
        isOrbital: state.phase === 'boss' && state.boss.active,
        isFlanking: state.isFlanking,
        orbitAngle: state.orbitAngle,
        combo: state.combo,
        chargeLevel: state.chargeLevel,
        vc: vc
      };
    }

    startStage(0);

    return {
      state: state,
      startStage: startStage,
      step: step,
      getRenderState: getRenderState
    };
  }

  return { createCombat: createCombat, valleyCenter: valleyCenter };
}));
