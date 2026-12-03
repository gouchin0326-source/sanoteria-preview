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

      // 雑魚編隊（同時最大4機 → 外接球スキップで激軽）
      waveNum: 0,
      drones: [],

      // 1対1 巨神ボス
      boss: {
        active: false,
        rx: 0, ry: 1.5, dz: 38.0,
        hp: 24, maxHp: 24,
        telegraph: 0,       // 0..1 紅く収束する攻撃予兆（これがスイッチ！）
        vulnerable: 0,      // 0..1 蒼白く開いた弱点状態
        fireTimer: 2.0,
        hitFlash: 0
      },

      // 弾丸（自機光刃・敵光弾）
      shots: [],
      enemyShots: []
    };

    var uid = 1;

    function spawnDroneWave() {
      state.waveNum++;
      state.drones = [];
      var count = Math.min(4, 2 + Math.floor(state.waveNum * 0.7));
      for (var i = 0; i < count; i++) {
        var spread = count === 1 ? 0 : ((i / (count - 1)) - 0.5) * 11.0;
        state.drones.push({
          id: uid++,
          rx: spread,
          ry: 0.8 + Math.sin(i * 1.9 + state.waveNum) * 2.2,
          dz: 42.0 + i * 4.5,
          hp: state.stage.droneHp,
          maxHp: state.stage.droneHp,
          fireTimer: 1.1 + i * 0.45,
          hitFlash: 0,
          alive: true
        });
      }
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
      state.shots = [];
      state.enemyShots = [];
      state.boss.active = false;
      state.boss.hp = state.stage.bossHp;
      state.boss.maxHp = state.stage.bossHp;
      state.boss.telegraph = 0;
      state.boss.vulnerable = 0;
      state.boss.fireTimer = state.stage.fireRate;
      state.boss.hitFlash = 0;
      spawnDroneWave();
    }

    function firePlayerShot(isCharged, events) {
      if (state.phase === 'clear' || state.phase === 'defeat') return;
      if (!isCharged && state.fireCooldown > 0) return;
      state.fireCooldown = isCharged ? 0.25 : 0.14;

      var tx = state.rx, ty = state.ry, tz = 36.0;
      var locked = null;
      if (state.boss.active) {
        locked = state.boss;
      } else {
        var bestD = 999;
        for (var i = 0; i < state.drones.length; i++) {
          var d = state.drones[i];
          if (!d.alive) continue;
          var dist = Math.hypot(d.rx - state.rx, d.ry - state.ry);
          if (dist < bestD) { bestD = dist; locked = d; }
        }
      }
      if (locked) { tx = locked.rx; ty = locked.ry; tz = locked.dz; }

      var dmg = isCharged ? 6 : 1;
      var offsets = (!isCharged && state.overclockTimer > 0) ? [-1.4, 0, 1.4] : [0];
      for (var oi = 0; oi < offsets.length; oi++) {
        state.shots.push({
          rx: state.rx + offsets[oi], ry: state.ry - 0.3, dz: 2.0,
          tx: tx + offsets[oi] * 0.4, ty: ty, tz: tz,
          dmg: dmg,
          charged: !!isCharged,
          alive: true
        });
      }
      if (isCharged) {
        state.beamFlash = 1.0;
        state.shockwave = 0.75;
        events.push({ type: 'charge_blast' });
      } else {
        events.push({ type: 'shot' });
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

      // 1) 回避バレルロール（左右フリック / 空中左右スワイプ）
      if (input.swipeX && state.rollTimer <= 0.05) {
        state.rollDir = input.swipeX > 0 ? 1 : -1;
        state.rollTimer = 0.42;
        state.invuln = Math.max(state.invuln, 0.48);
        state.rx = clamp(state.rx + state.rollDir * 4.2, -9.5, 9.5);
        state.boost = Math.min(1, state.boost + 0.45);
        events.push({ type: 'barrel_roll', dir: state.rollDir });
      }

      // 2) シールド（パー静止 / 2本指ホールド）
      state.shieldActive = !!input.shield;

      // 3) 自由飛行＆照準移動
      var tx = clamp(input.steerX || 0, -1, 1) * 9.5;
      var ty = clamp(input.steerY || 0, -1, 1) * 4.6;
      var prevRx = state.rx;
      state.rx += (tx - state.rx) * Math.min(1, dt * (state.rollTimer > 0 ? 14.0 : 8.5));
      state.ry += (ty - state.ry) * Math.min(1, dt * 8.0);
      var vx = (state.rx - prevRx) / dt;

      var fwdSpd = state.stage.speed + state.boost * 16.0;
      state.boost = Math.max(0, state.boost - dt * 0.55);
      state.camZ += fwdSpd * dt;
      var vc = valleyCenter(state.camZ);
      state.camX = vc + state.rx;
      state.camY = clamp(6.6 + state.ry, 1.8, 13.0);

      var rollSpin = state.rollTimer > 0 ? state.rollDir * (1.0 - state.rollTimer / 0.42) * Math.PI * 2.0 : 0;
      var vcSlope = (valleyCenter(state.camZ + 4.0) - vc) / 4.0;
      state.yaw = Math.atan(vcSlope * 0.55 + (state.rx / 9.5) * 0.22);
      state.pitch = clamp((state.ry / 4.6) * 0.20 - 0.02, -0.26, 0.26);
      state.roll = clamp(-vx * 0.024, -0.38, 0.38) + rollSpin;

      // 4) 攻撃アクション（前払い / タップ / 銃ポーズ連射 / グー溜め→パー解放チャージレーザー）
      state.chargeLevel = clamp(input.charge || 0, 0, 1);
      if (input.burstFire) {
        firePlayerShot(true, events);
      } else if (input.fire || input.fingerGun) {
        firePlayerShot(false, events);
      }

      // 5) 雑魚ウェーブ進行 → 全滅で次ウェーブ → 最終ウェーブ後は1対1巨神ボス降臨！
      if (state.phase === 'waves') {
        var aliveCount = 0;
        for (var i = 0; i < state.drones.length; i++) {
          var dr = state.drones[i];
          if (!dr.alive) continue;
          aliveCount++;
          dr.hitFlash = Math.max(0, dr.hitFlash - dt * 5.0);
          dr.dz = Math.max(20.0, dr.dz - dt * 6.5);
          dr.rx += Math.sin(state.time * 1.9 + dr.id) * dt * 2.6;
          dr.ry += Math.cos(state.time * 1.5 + dr.id) * dt * 1.2;
          dr.fireTimer -= dt;
          if (dr.fireTimer <= 0) {
            dr.fireTimer = 2.4 + (dr.id % 3) * 0.4;
            spawnEnemyVolley(dr.rx, dr.ry, dr.dz, 'single', events);
          }
        }
        if (aliveCount === 0) {
          // 雑魚編隊を全滅させると黄金のパワーアップ結晶（3連光刃＋HP回復）が出現！
          if (!state.powerup.active) {
            state.powerup.active = true;
            state.powerup.rx = clamp(state.rx * 0.5, -5, 5);
            state.powerup.ry = 0.8;
            state.powerup.dz = 26.0;
          }
          if (state.waveNum < state.stage.waves) {
            spawnDroneWave();
            events.push({ type: 'next_wave', wave: state.waveNum });
          } else {
            // 1対1 巨神ボス降臨！！
            state.phase = 'boss';
            state.boss.active = true;
            state.boss.rx = 0; state.boss.ry = 1.6; state.boss.dz = 46.0;
            state.boss.hp = state.stage.bossHp;
            state.boss.maxHp = state.stage.bossHp;
            state.boss.fireTimer = state.stage.fireRate;
            state.shockwave = 0.85;
            events.push({ type: 'boss_appear', stage: state.stage });
          }
        }
      } else if (state.phase === 'boss' && state.boss.active) {
        var b = state.boss;
        b.hitFlash = Math.max(0, b.hitFlash - dt * 5.0);
        b.dz += (29.0 - b.dz) * Math.min(1, dt * 1.8);
        b.rx = Math.sin(state.time * (0.75 + state.stageIdx * 0.05)) * 6.2;
        b.ry = 1.2 + Math.cos(state.time * 0.9) * 2.0;

        b.fireTimer -= dt;
        // 攻撃0.75秒前から紅く収束（予兆スイッチ！）
        b.telegraph = b.fireTimer < 0.75 ? clamp(1.0 - b.fireTimer / 0.75, 0, 1) : 0;
        b.vulnerable = b.telegraph < 0.1 ? 1.0 : 0.25;
        if (b.fireTimer <= 0) {
          b.fireTimer = state.stage.fireRate;
          spawnEnemyVolley(b.rx, b.ry, b.dz, state.stage.pattern, events);
        }
      }

      // パワーアップ結晶の接近＆吸収（3連オーバークロック8秒＋HP1回復！）
      if (state.overclockTimer > 0) state.overclockTimer = Math.max(0, state.overclockTimer - dt);
      if (state.powerup.active) {
        state.powerup.dz -= 14.0 * dt;
        if (state.powerup.dz <= 3.0 && state.powerup.dz >= -2.0 && Math.hypot(state.powerup.rx - state.rx, state.powerup.ry - state.ry) < 3.6) {
          state.powerup.active = false;
          state.overclockTimer = 8.0;
          state.hp = Math.min(state.maxHp, state.hp + 1);
          state.beamFlash = 0.65;
          events.push({ type: 'powerup' });
        } else if (state.powerup.dz < -3.0) {
          state.powerup.active = false;
        }
      }

      // 6) 自機ショット更新＆命中判定
      for (var s = 0; s < state.shots.length; s++) {
        var sh = state.shots[s];
        if (!sh.alive) continue;
        sh.dz += (sh.charged ? 95.0 : 72.0) * dt;
        sh.rx += (sh.tx - sh.rx) * Math.min(1, dt * 9.0);
        sh.ry += (sh.ty - sh.ry) * Math.min(1, dt * 9.0);

        // 雑魚命中
        for (var di = 0; di < state.drones.length; di++) {
          var dr2 = state.drones[di];
          if (!dr2.alive) continue;
          if (Math.abs(sh.dz - dr2.dz) < 4.5 && Math.hypot(sh.rx - dr2.rx, sh.ry - dr2.ry) < (sh.charged ? 3.8 : 2.5)) {
            sh.alive = false;
            dr2.hp -= sh.dmg;
            dr2.hitFlash = 1.0;
            if (dr2.hp <= 0) {
              dr2.alive = false;
              state.combo++;
              state.score += 300 * state.combo;
              state.shockwave = Math.max(state.shockwave, 0.55);
              events.push({ type: 'drone_down', rx: dr2.rx, ry: dr2.ry });
            } else {
              events.push({ type: 'hit' });
            }
            break;
          }
        }

        // 巨神ボス命中
        if (sh.alive && state.boss.active) {
          var b2 = state.boss;
          if (Math.abs(sh.dz - b2.dz) < 5.5 && Math.hypot(sh.rx - b2.rx, sh.ry - b2.ry) < (sh.charged ? 5.2 : 3.8)) {
            sh.alive = false;
            var effDmg = b2.vulnerable > 0.5 ? sh.dmg : Math.max(1, Math.floor(sh.dmg * 0.6));
            b2.hp = Math.max(0, b2.hp - effDmg);
            b2.hitFlash = 1.0;
            state.score += 180 * effDmg;
            if (b2.hp <= 0) {
              b2.active = false;
              state.phase = 'clear';
              state.shockwave = 1.0;
              state.beamFlash = 1.0;
              state.score += 3000 * (state.stageIdx + 1);
              events.push({ type: 'boss_down', stage: state.stage, score: state.score });
            } else {
              events.push({ type: 'boss_hit', hpRatio: b2.hp / b2.maxHp });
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
              state.boost = Math.min(1, state.boost + 0.5);
              state.score += 400;
              events.push({ type: 'dodge' });
            } else if (state.shieldActive) {
              // パー静止シールドで敵弾を反射！
              state.score += 500;
              state.shockwave = 0.5;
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
          } else if (distP < 3.4 && es.dz <= 0.5) {
            // 紙一重ニアミス加速！
            state.boost = Math.min(1, state.boost + 0.25);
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
          var dvc = valleyCenter(state.camZ + d.dz);
          dronesOut.push({ x: dvc + d.rx, y: 6.6 + d.ry, z: state.camZ + d.dz, flash: d.hitFlash });
        }
      }
      var bossPos = null;
      if (state.boss.active) {
        var bvc = valleyCenter(state.camZ + state.boss.dz);
        bossPos = {
          x: bvc + state.boss.rx,
          y: 6.6 + state.boss.ry,
          z: state.camZ + state.boss.dz,
          hpRatio: state.boss.hp / Math.max(1, state.boss.maxHp),
          telegraph: state.boss.telegraph,
          flash: state.boss.hitFlash
        };
      }
      var shotsOut = [];
      for (var s = 0; s < Math.min(6, state.shots.length); s++) {
        var sh = state.shots[s];
        var svc = valleyCenter(state.camZ + sh.dz);
        shotsOut.push({ x: svc + sh.rx, y: 6.6 + sh.ry, z: state.camZ + sh.dz, kind: sh.charged ? 2.0 : 1.0 });
      }
      for (var e = 0; e < Math.min(5, state.enemyShots.length); e++) {
        var es = state.enemyShots[e];
        var evc = valleyCenter(state.camZ + es.dz);
        shotsOut.push({ x: evc + es.rx, y: 6.6 + es.ry, z: state.camZ + es.dz, kind: 3.0 });
      }
      if (state.powerup.active) {
        var pvc = valleyCenter(state.camZ + state.powerup.dz);
        shotsOut.push({ x: pvc + state.powerup.rx, y: 6.6 + state.powerup.ry, z: state.camZ + state.powerup.dz, kind: 4.0 });
      }
      return {
        time: state.time,
        x: state.camX, y: state.camY, z: state.camZ,
        yaw: state.yaw, pitch: state.pitch, roll: state.roll,
        fov: 1.18 - state.boost * 0.20,
        boost: state.boost,
        skyPhase: state.stage.skyPhase + state.skyClearAmt * 0.65,
        stormAmt: state.phase === 'boss' ? (1.0 - state.skyClearAmt) : 0.0,
        bossSym: state.stage.symmetry,
        bossColor: state.stage.color,
        boss: bossPos,
        drones: dronesOut,
        shots: shotsOut,
        shockwave: state.shockwave,
        beamFlash: state.beamFlash,
        damageFlash: state.damageFlash,
        shield: state.shieldActive ? 1.0 : 0.0,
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
