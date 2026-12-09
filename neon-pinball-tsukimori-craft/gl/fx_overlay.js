(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./table_art_clockwork.js'), require('../core/save_collection.js'));
  else root.TsukimoriCraftFX = factory(root.TsukimoriCraftTableArt, root.TsukimoriCraftSave);
}(typeof globalThis === 'object' ? globalThis : this, function (TableArt, SaveMod) {
  'use strict';

  function createFX(canvas) {
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    var w = 640, h = 480, dpr = 1;
    var particles = [], rings = [], pops = [];
    var shardShower = TableArt && TableArt.createShardShower ? TableArt.createShardShower() : null;
    var screenFlash = 0;

    function resize(nw, nh) {
      w = Math.max(1, nw); h = Math.max(1, nh);
      dpr = Math.min(2.5, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      var maxPx = 1600000;
      if (w * h * dpr * dpr > maxPx) dpr = Math.max(0.5, Math.sqrt(maxPx / (w * h)));
      if (canvas) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    }

    function projectTable(tx, ty, tz, cam) {
      if (!cam) return null;
      var dx = tx - cam.cx, dy = ty - cam.cy, dz = tz - cam.cz;
      var cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
      if (cz <= 0.2) return null;
      var cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
      var cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
      var scale = (h * cam.fov) / cz;
      return { x: w * 0.5 + (cx / cz) * h * cam.fov, y: h * 0.5 - (cy / cz) * h * cam.fov, s: scale };
    }

    function spawnBurst(x, y, count, col, spd, life) {
      var n = Math.min(18, Math.max(3, Math.round(count * 0.42)));
      var s = spd * 0.58;
      var l = Math.min(0.36, life * 0.65);
      for (var i = 0; i < n; i++) {
        if (particles.length > 90) particles.shift();
        var a = Math.random() * Math.PI * 2, v = (0.35 + Math.random() * 0.75) * s;
        particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, maxLife: l * (0.7 + Math.random() * 0.4), col: col, r: 1.3 + Math.random() * 1.3 });
      }
    }
    function spawnRing(x, y, maxR, col, dur) {
      if (rings.length > 14) rings.shift();
      rings.push({ x: x, y: y, r: 8, maxR: Math.min(130, maxR * 0.72), col: col, life: 0, maxLife: Math.min(0.38, dur || 0.30) });
    }
    function spawnPop(x, y, text, col, big) {
      for (var k = pops.length - 1; k >= 0; k--) {
        if (pops[k].text === text && pops[k].life < 0.55) return;
      }
      if (pops.length > 10) pops.shift();
      pops.push({ x: x, y: y, text: text, col: col, big: !!big, life: 0, maxLife: big ? 1.35 : 0.90 });
    }

    function spawnFromEvents(events, cam) {
      if (!events || !events.length) return;
      for (var i = 0; i < events.length; i++) {
        var ev = events[i];
        var pt = (typeof ev.x === 'number' && typeof ev.z === 'number') ? projectTable(ev.x, 0.5, ev.z, cam) : null;
        var sx = pt ? pt.x : w * 0.5, sy = pt ? pt.y : h * 0.42;

        if (ev.type === 'bumper') {
          var c = ev.combo || 1;
          spawnBurst(sx, sy, c >= 3 ? 22 : 16, c >= 5 ? '#ffe85c' : '#7cf7ff', c >= 3 ? 290 : 240, 0.40);
          spawnBurst(sx, sy, 10, '#fff7cc', 340, 0.24);
          spawnRing(sx, sy, c >= 3 ? 96 : 74, c >= 5 ? '#ff78c8' : '#ffe570', 0.32);
          if (c >= 3 && (c === 3 || c === 5 || c % 4 === 0)) {
            spawnPop(sx, sy - 18, c >= 5 ? ('🔥 ' + c + ' COMBO!!') : ('⚡ ' + c + ' HIT!'), c >= 5 ? '#ffe85c' : '#8cf8ff', c >= 5);
          }
        } else if (ev.type === 'slingshot') {
          spawnBurst(sx, sy, 18, '#7af4ff', 250, 0.36); spawnBurst(sx, sy, 8, '#fff4c2', 320, 0.22); spawnRing(sx, sy, 84, '#7af4ff', 0.32);
        } else if (ev.type === 'post_save') {
          spawnBurst(sx, sy, 26, '#7af4ff', 300, 0.46); spawnBurst(sx, sy, 14, '#ffe875', 360, 0.30);
          spawnRing(sx, sy, 130, '#7af4ff', 0.42); spawnRing(sx, sy, 88, '#ffe875', 0.30);
          spawnPop(sx, sy - 22, '🛡 センターガード!! (残×' + ev.shield + ')', '#9ff6ff', true);
          screenFlash = Math.max(screenFlash, 0.36);
        } else if (ev.type === 'side_kickback') {
          spawnBurst(sx, sy, 32, '#ffe052', 360, 0.54); spawnBurst(sx, sy, 16, '#7cf7ff', 320, 0.38);
          spawnRing(sx, sy, 145, '#ffe875', 0.46);
          spawnPop(ev.side === 'left' ? Math.max(88, sx + 48) : Math.min(w - 88, sx - 48), sy - 26, '🛡 サイド救済キックバック!!', '#fff080', true);
          screenFlash = Math.max(screenFlash, 0.48);
        } else if (ev.type === 'close_save') {
          spawnBurst(sx, sy, 34, '#ff9052', 360, 0.54); spawnBurst(sx, sy, 18, '#fff490', 400, 0.34);
          spawnRing(sx, sy, 150, '#ff8844', 0.46);
          spawnPop(w * 0.5, sy - 34, '🔥 CLOSE SAVE!! +5,000 🔥', '#fff278', true);
          screenFlash = Math.max(screenFlash, 0.52);
        } else if (ev.type === 'chrono_snipe') {
          spawnBurst(sx, sy, 46, '#64f6ff', 420, 0.65); spawnBurst(sx, sy, 26, '#ffe85c', 480, 0.44);
          spawnRing(sx, sy, 195, '#64f6ff', 0.54); spawnRing(sx, sy, 130, '#ffe85c', 0.38);
          spawnPop(w * 0.5, h * 0.28, '🎯 CHRONO SNIPE!! 貫通メテオ弾!!', '#fff480', true);
          screenFlash = Math.max(screenFlash, 0.68);
        } else if (ev.type === 'prism_split') {
          spawnBurst(sx, sy, 38, '#e688ff', 340, 0.56); spawnRing(sx, sy, 165, '#80f4ff', 0.48);
          spawnPop(sx, sy - 22, '🔮 分身プリズム分裂!!', '#f0b8ff', true);
          screenFlash = Math.max(screenFlash, 0.42);
        } else if (ev.type === 'gravity_boost') {
          spawnRing(sx, sy, 120, '#b878ff', 0.40);
          spawnPop(sx, sy - 16, '🌀 重力加速 +1,500', '#d8a8ff', false);
        } else if (ev.type === 'perfect_flip') {
          spawnBurst(sx, sy, 22, '#ffe570', 280, 0.44); spawnPop(sx, sy - 18, '✦ ジャスト返し!!', '#ffe875', false);
        } else if (ev.type === 'sonar_ping') {
          spawnRing(sx, sy, 165, '#38f0e8', 0.55); spawnRing(sx, sy, 105, '#80fffa', 0.38);
          spawnBurst(sx, sy, 20, '#44f4ea', 240, 0.44);
          spawnPop(w * 0.5, h * 0.30, '🌊 深海ソナー探知!! ターゲット点灯!!', '#7cf8ff', true);
        } else if (ev.type === 'hydro_lift') {
          spawnBurst(sx, sy, 26, '#64f6ff', 320, 0.50); spawnRing(sx, sy, 125, '#40e8ff', 0.42);
          spawnPop(sx, sy - 20, '🫧 水流ジェット上昇!!', '#8cfaff', false);
        } else if (ev.type === 'donden_warp') {
          spawnBurst(sx, sy, 34, '#ff78b8', 340, 0.56); spawnRing(sx, sy, 160, '#ff98cc', 0.48);
          spawnPop(w * 0.5, h * 0.30, '🌸 どんでん返しワープ!! 🌸', '#ffb4dc', true);
          screenFlash = Math.max(screenFlash, 0.48);
        } else if (ev.type === 'shuriken_spin') {
          spawnBurst(sx, sy, 16, '#ffd268', 260, 0.34); spawnRing(sx, sy, 85, '#ff88b8', 0.28);
          spawnPop(sx, sy - 16, '✦ 手裏剣スピン ×' + (ev.spins || 1), '#ffd880', false);
        } else if (ev.type === 'taiko_hit') {
          spawnBurst(sx, sy, 28, '#ff6852', 320, 0.46); spawnRing(sx, sy, 145, '#ffe568', 0.42);
          spawnPop(sx, sy - 22, '🥁 太鼓轟音アタック!!', '#ffe878', true);
        } else if (ev.type === 'sky_updraft') {
          spawnBurst(sx, sy, 26, '#80e8ff', 330, 0.48); spawnRing(sx, sy, 130, '#ffe875', 0.42);
          spawnPop(sx, sy - 20, '🌪 天空の上昇気流!!', '#9ff6ff', false);
        } else if (ev.type === 'astrolabe_orbit') {
          spawnBurst(sx, sy, 34, '#ffe868', 350, 0.56); spawnRing(sx, sy, 165, '#88d8ff', 0.50);
          spawnPop(w * 0.5, h * 0.30, '✨ 星時計オービット ×' + (ev.count || 1) + '!! ✨', '#fff288', true);
          screenFlash = Math.max(screenFlash, 0.46);
        } else if (ev.type === 'cannon_fire') {
          spawnBurst(sx, sy, 36, '#ffe85c', 380, 0.56); spawnRing(sx, sy, 155, '#ff8844', 0.44);
          spawnPop(sx, sy - 22, '💥 必殺キャノン発射!!', '#fff078', true);
          screenFlash = Math.max(screenFlash, 0.52);
        } else if (ev.type === 'gate_break') {
          spawnBurst(sx, sy, 48, '#ffe85c', 400, 0.72); spawnRing(sx, sy, 200, '#ff7890', 0.62);
          spawnPop(w * 0.5, h * 0.26, '⚡ 門扉撃破!! BOSS 出現!! ⚡', '#fff480', true);
          screenFlash = Math.max(screenFlash, 0.75);
        } else if (ev.type === 'boss_hit') {
          spawnBurst(sx, sy, 24, '#ff7868', 300, 0.42); spawnRing(sx, sy, 115, '#ffe568', 0.36);
          spawnPop(sx, sy - 18, '⚔ BOSS HIT! 残HP ' + ev.hp, '#ffd878', false);
        } else if (ev.type === 'boss_defeat') {
          spawnBurst(w * 0.5, h * 0.38, 76, '#ffe85c', 460, 0.96); spawnRing(w * 0.5, h * 0.38, 280, '#7af4ff', 0.84);
          spawnPop(w * 0.5, h * 0.22, '👑 BOSS 撃破!! +' + (ev.pts || 250000).toLocaleString() + '!! 👑', '#fff690', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.38, 60, 1.28);
        } else if (ev.type === 'skill_shot') {
          spawnBurst(sx, sy, 44, '#ffe85c', 360, 0.68); spawnRing(sx, sy, 190, '#ffe85c', 0.55);
          spawnPop(w * 0.5, h * 0.28, '✦ SKILL SHOT!! +5,000 & ×' + (ev.mult || 2) + ' ✦', '#fff480', true);
          screenFlash = Math.max(screenFlash, 0.72);
        } else if (ev.type === 'rollover_clear') {
          spawnBurst(sx, sy, 30, '#7cf7ff', 300, 0.52);
          spawnPop(w * 0.5, h * 0.32, '✦ 3連ロールオーバー達成！倍率 ×' + (ev.mult || 2) + ' ✦', '#9ff6ff', true);
        } else if (ev.type === 'clock_advance') {
          spawnBurst(sx, sy, 12, '#ffe570', 180, 0.34);
          spawnPop(sx, sy - 14, '🕒 月時計 ' + ev.hour + '時!', '#ffe885', false);
        } else if (ev.type === 'midnight_rush') {
          spawnBurst(w * 0.5, h * 0.45, 90, '#ffe85c', 480, 1.1); spawnRing(w * 0.5, h * 0.45, 340, '#ffe85c', 0.95);
          spawnPop(w * 0.5, h * 0.23, '👑 12時到達!! 真夜中のからくり大解放!! 👑', '#fff690', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.42, 75, 1.35);
        } else if (ev.type === 'captive_strike') {
          spawnBurst(sx, sy, 36, '#ffe566', 340, 0.58); spawnRing(sx, sy, 150, '#ff6896', 0.48);
          spawnPop(w * 0.5, h * 0.34, '✦ 黄金玉ストライク!! +3,000 & 時計+2時 ✦', '#fff080', true);
          screenFlash = Math.max(screenFlash, 0.58);
        } else if (ev.type === 'captive_hit' || ev.type === 'post_bounce') {
          spawnBurst(sx, sy, 10, '#fff4c2', 240, 0.24);
        } else if (ev.type === 'orrery_spin') {
          spawnBurst(sx, sy, 18, '#ffe570', 240, 0.38); spawnRing(sx, sy, 90, '#7cf7ff', 0.34);
          spawnPop(sx, sy - 16, '✦ 天球儀スピン!!', '#ffe885', false);
        } else if (ev.type === 'jewel_hit') {
          spawnBurst(sx, sy, 14, '#ff78c8', 240, 0.32); spawnRing(sx, sy, 52, '#ffe570', 0.26);
        } else if (ev.type === 'jewel_complete') {
          spawnBurst(w * 0.5, h * 0.46, 56, '#ff80d0', 380, 0.78); spawnRing(w * 0.5, h * 0.46, 220, '#ffe85c', 0.65);
          spawnPop(w * 0.5, h * 0.30, '💎 ジュエル6連コンプリート!! +250✦ 💎', '#fff490', true);
          screenFlash = Math.max(screenFlash, 0.75);
        } else if (ev.type === 'tilt_warn') {
          spawnPop(w * 0.5, h * 0.36, ev.locked ? '⚠ TILT! 揺らし一時ロック' : '⚠ 揺らし注意 (TILT警告)', '#ff7890', !!ev.locked);
        } else if (ev.type === 'nudge') {
          spawnPop(w * 0.5, h * 0.42, '✦ 台揺らし!', '#9fe8ff', false);
        } else if (ev.type === 'spinner_hit') {
          spawnBurst(sx, sy, 14, '#7cf7ff', 220, 0.34); spawnPop(sx, sy - 14, '✦ 星車輪 回転!!', '#9fe8ff', false);
        } else if (ev.type === 'cross_ramp') {
          spawnBurst(sx, sy, 32, '#7af4ff', 320, 0.58); spawnRing(sx, sy, 145, '#7af4ff', 0.48);
          spawnPop(w * 0.5, h * 0.32, '✦ クロスランプ突入 → 流れ星レール!! ✦', '#9ff6ff', true);
          screenFlash = Math.max(screenFlash, 0.55);
        } else if (ev.type === 'magnet_hold') {
          spawnRing(sx, sy, 120, '#7af4ff', 0.48); spawnPop(sx, sy - 18, '✦ 月光磁石 HOLD!!', '#9fe8ff', false);
        } else if (ev.type === 'magnet_release') {
          spawnBurst(sx, sy, 34, '#ffe570', 340, 0.58); spawnRing(sx, sy, 165, '#ffe570', 0.52);
          spawnPop(w * 0.5, h * 0.30, '✦ 狙い撃ち解放!! 月の扉OPEN!! ✦', '#ffe875', true);
        } else if (ev.type === 'kickback_save') {
          spawnBurst(sx, sy, 36, '#ffe052', 360, 0.58); spawnRing(sx, sy, 150, '#ffe875', 0.48);
          spawnPop(Math.max(92, sx + 38), sy - 24, '🛡 サイド救済生還!!', '#fff080', true);
          screenFlash = Math.max(screenFlash, 0.55);
        } else if (ev.type === 'orbit_loop') {
          spawnBurst(sx, sy, 22, '#5ef2ff', 280, 0.45);
          spawnPop(sx, sy - 16, '✦ オービット ×' + (ev.mult || 1) + ' ✦', '#8cf8ff', false);
        } else if (ev.type === 'ball_locked') {
          spawnBurst(sx, sy, 30, '#d28aff', 320, 0.55); spawnRing(sx, sy, 140, '#e0a8ff', 0.48);
          spawnPop(w * 0.5, h * 0.32, '✦ ロック ' + ev.count + '/2 完了！あと1球でラッシュ!! ✦', '#e6b8ff', true);
        } else if (ev.type === 'multiball_rush' || ev.type === 'multiball_start') {
          spawnBurst(w * 0.5, h * 0.38, 72, '#ffe85c', 440, 0.95); spawnRing(w * 0.5, h * 0.38, 280, '#d28aff', 0.85);
          spawnPop(w * 0.5, h * 0.25, '✦ マルチボール大解放!! ✦', '#fff480', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.40, 48, 1.25);
        } else if (ev.type === 'gauge_full') {
          spawnBurst(sx, sy, 28, '#ffe570', 300, 0.52); spawnPop(w * 0.5, h * 0.34, '✦ ゲージ満タン！磁石帯電＆扉2回!! ✦', '#ffe875', true);
        } else if (ev.type === 'keyhole') {
          spawnBurst(sx, sy, 22, '#ffe052', 260, 0.45); spawnRing(sx, sy, 95, ev.opens >= 2 ? '#ff7ab8' : '#ffe052', 0.42);
          spawnPop(sx, sy - 16, ev.opens >= 2 ? '✦ ★2鍵穴！扉2回開放!! ✦' : '✦ 月の扉OPEN! ✦', '#ffe875', ev.opens >= 2);
        } else if (ev.type === 'door_open') {
          spawnRing(sx, sy, 130, ev.boosted ? '#7af4ff' : '#ffe468', 0.48);
        } else if (ev.type === 'door_bounce') {
          spawnBurst(sx, sy, 10, '#ffe896', 170, 0.28);
        } else if (ev.type === 'drop_bank_clear') {
          spawnBurst(sx, sy, 36, '#ffe052', 320, 0.62); spawnRing(sx, sy, 150, '#ffe875', 0.52);
          spawnPop(w * 0.5, h * 0.34, '✦ 3連撃破！流れ星レール＆磁石帯電!! ✦', '#ffe875', true);
          screenFlash = Math.max(screenFlash, 0.7);
        } else if (ev.type === 'workshop_in') {
          spawnBurst(sx, sy, 24, '#66f4ff', 260, 0.48); spawnRing(sx, sy, 110, '#66f4ff', 0.42);
          if (!ev.quest) spawnPop(w * 0.5, h * 0.36, '月の工房へ！シーソーを渡れ！', '#8cf8ff', false);
        } else if (ev.type === 'star_rail_in') {
          spawnBurst(sx, sy, 42, '#ffe85c', 360, 0.68); spawnRing(sx, sy, 185, '#ffe85c', 0.58);
          spawnPop(w * 0.5, h * 0.32, '✦ 流れ星レール突入!! ✦', '#fff078', true);
          screenFlash = Math.max(screenFlash, 0.78);
        } else if (ev.type === 'chance_start') {
          spawnRing(sx, sy, 160, '#ff78b8', 0.52); spawnPop(w * 0.5, h * 0.30, '✦ チャンスタイム!! ✦', '#ffe868', true);
        } else if (ev.type === 'altar_lit') {
          spawnBurst(sx, sy, 68, '#ffe85c', 440, 0.92); spawnBurst(sx, sy, 44, '#70f4ff', 380, 0.85);
          spawnRing(sx, sy, 280, '#ffe85c', 0.82);
          spawnPop(w * 0.5, h * 0.21, '✦ 祭壇点灯！ムーンクエスト発動!! ✦', '#fff480', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.42, 42, 1.2);
        } else if (ev.type === 'near_miss') {
          spawnBurst(sx, sy, 18, '#7af4ff', 200, 0.38);
          spawnPop(sx, sy - 14, 'ナイストライ！ +' + (ev.shards || 35) + '✦ 次回扉延長!', '#a8f0ff', false);
        } else if (ev.type === 'chest_upgrade') {
          spawnBurst(w * 0.5, h * 0.40, 52, '#ffe85c', 400, 0.82); spawnRing(w * 0.5, h * 0.40, 240, '#ffe85c', 0.72);
          spawnPop(w * 0.5, h * 0.21, '✦ 宝箱が昇格!! ✦', '#fff480', true); screenFlash = 0.9;
        } else if (ev.type === 'chest_open') {
          spawnBurst(w * 0.5, h * 0.42, 64, '#ffe458', 430, 0.90);
          spawnRing(w * 0.5, h * 0.42, 260, ev.grade === 'gold' ? '#ffe052' : '#7af4ff', 0.78);
          var lead = ev.items && ev.items[0] ? (ev.items[0].icon + ' ' + ev.items[0].name + ' GET!') : 'お宝 GET!';
          spawnPop(w * 0.5, h * 0.21, '✦ ' + lead + ' ✦', '#fff280', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.44, ev.grade === 'gold' ? 55 : 28, 1.15);
        } else if (ev.type === 'quest_step_clear') {
          spawnBurst(sx, sy, 42, '#ffe85c', 360, 0.68); spawnRing(sx, sy, 190, '#ffe85c', 0.55);
          spawnPop(w * 0.5, h * 0.32, 'クエスト STEP ' + ev.step + '/' + ev.maxSteps + ' 達成! +' + ev.pay + '✦', '#fff078', true);
          screenFlash = Math.max(screenFlash, 0.72);
          if (shardShower) shardShower.spawn(sx, sy, 32, 1.08);
        } else if (ev.type === 'quest_complete') {
          spawnBurst(w * 0.5, h * 0.38, 80, '#ffe85c', 480, 1.05); spawnRing(w * 0.5, h * 0.38, 320, '#7af4ff', 0.92);
          spawnPop(w * 0.5, h * 0.24, '👑 ムーンクエスト達成!! +' + ev.relicShards + '✦ 👑', '#fff690', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.35, 80, 1.35);
        } else if (ev.type === 'shard_burst') {
          if (shardShower) shardShower.spawn(sx, sy, ev.big ? 24 : 8, ev.big ? 1.05 : 0.78);
        }
      }
    }

    var dangerGlow = 0;

    function render(rs, cam, dt, saveData, shelfState) {
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var projFn = function (tx, ty, tz) { return projectTable(tx, ty, tz, cam); };

      if (TableArt && TableArt.renderBoard) TableArt.renderBoard(ctx, rs, projFn, w, h);

      // ★[C12/F-16] 2〜4号台固有の物理ガイドレール（V字ファネル・天守返し・飛空艇翼レール）を真鍮＆発光エッジで描画
      if (rs && rs.extraGuides && rs.extraGuides.length) {
        ctx.save();
        ctx.lineCap = 'round';
        for (var egi = 0; egi < rs.extraGuides.length; egi++) {
          var eg = rs.extraGuides[egi];
          var pa = projFn(eg.ax, 0.45, eg.az);
          var pb = projFn(eg.bx, 0.45, eg.bz);
          if (!pa || !pb) continue;
          ctx.strokeStyle = 'rgba(8, 12, 24, 0.78)';
          ctx.lineWidth = 7.5;
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
          ctx.strokeStyle = eg.col || '#ffe575';
          ctx.lineWidth = 3.2;
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
          ctx.fillStyle = '#fff8dc';
          ctx.beginPath(); ctx.arc(pa.x, pa.y, 3.0, 0, Math.PI * 2); ctx.arc(pb.x, pb.y, 3.0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // ★[C15/F-19] 重力ブラックホール（Synergy Build）＆メテオ球オーラ＆時止め狙撃（CHRONO AIM）レーザー予測線！
      if (rs && rs.synergyBuilds && rs.synergyBuilds.gravity_well) {
        var gp = projFn(-0.9, 0.25, -3.5);
        if (gp) {
          var gt = (rs.time || 0) * 3.8;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var gRad = Math.max(22, gp.s * 3.2);
          var gGr = ctx.createRadialGradient(gp.x, gp.y, 4, gp.x, gp.y, gRad);
          gGr.addColorStop(0, 'rgba(20, 6, 42, 0.92)');
          gGr.addColorStop(0.45, 'rgba(156, 76, 255, 0.48)');
          gGr.addColorStop(1, 'rgba(92, 232, 255, 0)');
          ctx.fillStyle = gGr;
          ctx.beginPath(); ctx.arc(gp.x, gp.y, gRad, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(216, 152, 255, 0.78)';
          ctx.lineWidth = 2.2;
          for (var sp = 0; sp < 3; sp++) {
            var a0 = gt + sp * 2.094;
            ctx.beginPath(); ctx.arc(gp.x, gp.y, gRad * (0.38 + sp * 0.2), a0, a0 + 1.45); ctx.stroke();
          }
          ctx.restore();
        }
      }
      if (rs && rs.balls && rs.balls.length) {
        var isMeteorCore = !!(rs.synergyBuilds && rs.synergyBuilds.meteor_core);
        for (var mbi = 0; mbi < rs.balls.length; mbi++) {
          var mb = rs.balls[mbi];
          if (isMeteorCore || (mb.meteorTimer || 0) > 0) {
            var mp = projFn(mb.x, 0.55, mb.z);
            if (mp) {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              var mr = Math.max(12, mp.s * 1.35);
              var mGr = ctx.createRadialGradient(mp.x, mp.y, 2, mp.x, mp.y, mr);
              mGr.addColorStop(0, 'rgba(255, 248, 180, 0.92)');
              mGr.addColorStop(0.5, 'rgba(255, 132, 48, 0.58)');
              mGr.addColorStop(1, 'rgba(255, 64, 32, 0)');
              ctx.fillStyle = mGr;
              ctx.beginPath(); ctx.arc(mp.x, mp.y, mr, 0, Math.PI * 2); ctx.fill();
              ctx.restore();
            }
          }
        }
      }
      if (rs && rs.chronoAim && rs.chronoAim.active) {
        var ca = rs.chronoAim;
        var p0 = projFn(ca.x, 0.65, ca.z);
        var p1 = projFn(ca.x + Math.cos(ca.angle) * 24.0, 0.65, ca.z + Math.sin(ca.angle) * 24.0);
        if (p0 && p1) {
          ctx.save();
          // Bullet-time cyan vignette
          var bv = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          bv.addColorStop(0, 'rgba(0,0,0,0)');
          bv.addColorStop(1, 'rgba(32, 188, 255, 0.30)');
          ctx.fillStyle = bv;
          ctx.fillRect(0, 0, w, h);
          // Glowing laser sightline
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(100, 246, 255, 0.45)';
          ctx.lineWidth = 8;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          ctx.setLineDash([10, 6]);
          ctx.strokeStyle = '#fff490';
          ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
          ctx.setLineDash([]);
          // Rotating clockwork targeting reticle around ball
          ctx.strokeStyle = '#64f6ff';
          ctx.lineWidth = 2.4;
          var rRet = Math.max(22, p0.s * 2.1);
          ctx.beginPath(); ctx.arc(p0.x, p0.y, rRet, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#fff490';
          ctx.font = '900 13px -apple-system, "Hiragino Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🎯 離してメテオ狙撃!!', w * 0.5, Math.max(96, p0.y - 54));
          ctx.restore();
        }
      }

      // ★[C10/F-14] ① 落下ドキドキ演出：玉がドレイン圏(z>11.5)へ速く落ちる瞬間、画面下端に鼓動する警告グロー！
      var inDanger = false;
      if (rs && rs.balls && !rs.gameOver) {
        for (var bi = 0; bi < rs.balls.length; bi++) {
          var bl = rs.balls[bi];
          if (!bl.inLane && !bl.holdByTable && bl.z > 11.5 && bl.z < 18.2 && (bl.vz || 0) > 5.0) {
            inDanger = true; break;
          }
        }
      }
      dangerGlow = inDanger ? Math.min(1, dangerGlow + dt * 7.5) : Math.max(0, dangerGlow - dt * 4.5);
      if (dangerGlow > 0.02) {
        var pulse = 0.65 + 0.35 * Math.sin((rs && rs.time ? rs.time : 0) * 18.0);
        var dgA = dangerGlow * pulse * 0.34;
        var dgGrad = ctx.createLinearGradient(0, h * 0.70, 0, h);
        dgGrad.addColorStop(0, 'rgba(255, 62, 72, 0)');
        dgGrad.addColorStop(1, 'rgba(255, 58, 72, ' + dgA.toFixed(3) + ')');
        ctx.fillStyle = dgGrad;
        ctx.fillRect(0, h * 0.70, w, h * 0.30);
      }

      // パーティクル＆リング
      ctx.globalCompositeOperation = 'lighter';
      for (var ri = rings.length - 1; ri >= 0; ri--) {
        var rg = rings[ri]; rg.life += dt;
        if (rg.life >= rg.maxLife) { rings.splice(ri, 1); continue; }
        var rp = rg.life / rg.maxLife;
        ctx.globalAlpha = 1 - rp; ctx.strokeStyle = rg.col; ctx.lineWidth = 3 * (1 - rp) + 1;
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r + (rg.maxR - rg.r) * rp, 0, Math.PI * 2); ctx.stroke();
      }
      for (var pi = particles.length - 1; pi >= 0; pi--) {
        var pt = particles[pi]; pt.life += dt;
        if (pt.life >= pt.maxLife) { particles.splice(pi, 1); continue; }
        pt.vy += 240 * dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
        ctx.globalAlpha = 1 - pt.life / pt.maxLife; ctx.fillStyle = pt.col;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (screenFlash > 0.01) {
        ctx.fillStyle = 'rgba(255, 244, 180, ' + (screenFlash * 0.24).toFixed(3) + ')';
        ctx.fillRect(0, 0, w, h);
        screenFlash = Math.max(0, screenFlash - dt * 2.4);
      }

      // ポップアップテキスト
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var po = pops.length - 1; po >= 0; po--) {
        var pp = pops[po]; pp.life += dt;
        if (pp.life >= pp.maxLife) { pops.splice(po, 1); continue; }
        var pr = pp.life / pp.maxLife;
        ctx.save();
        ctx.globalAlpha = pr > 0.72 ? Math.max(0, (1 - pr) / 0.28) : 1;
        ctx.font = (pp.big ? '900 16px' : '800 12.5px') + ' -apple-system, "Hiragino Sans", system-ui, sans-serif';
        ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(4, 10, 26, 0.88)';
        ctx.strokeText(pp.text, pp.x, pp.y - pr * 28);
        ctx.fillStyle = pp.col;
        ctx.fillText(pp.text, pp.x, pp.y - pr * 28);
        ctx.restore();
      }

      if (shardShower) shardShower.stepAndDraw(ctx, dt, w, h);

      // お宝コレクション棚画面
      if (shelfState && shelfState.open && SaveMod && SaveMod.renderCollectionShelf) {
        SaveMod.renderCollectionShelf(ctx, w, h, shelfState, rs.time || 0, saveData);
      }

      ctx.restore();
    }

    return { resize: resize, spawnFromEvents: spawnFromEvents, render: render };
  }

  return { createFX: createFX };
}));
