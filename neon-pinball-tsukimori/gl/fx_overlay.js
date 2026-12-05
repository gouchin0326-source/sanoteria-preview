(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rabbit_mascot.js'), require('./cabinet_art.js'));
  else root.NeonPinballFX = factory(root.NeonRabbitMascot, root.TsukimoriCabinetArt);
}(typeof globalThis === 'object' ? globalThis : this, function (RabbitMod, CabinetMod) {
  'use strict';

  function createFX(canvas) {
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    var w = 640, h = 480, dpr = 1;
    var particles = [], rings = [], arcs = [], pops = [], trails = {};
    var shardShower = CabinetMod && CabinetMod.createShardShower ? CabinetMod.createShardShower() : null;
    var lastBumperPos = null;
    var screenFlash = 0;

    function resize(cssW, cssH, ratio) {
      dpr = Math.min(ratio || 1, 2);
      w = Math.max(240, Math.round(cssW));
      h = Math.max(200, Math.round(cssH));
      if (canvas) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    }

    function projectTable(tx, ty, tz, cam) {
      if (!cam) return { x: w * 0.5, y: h * 0.5, s: 24 };
      var dx = tx - cam.cx, dy = ty - cam.cy, dz = tz - cam.cz;
      var z = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
      if (z <= 0.5) return null;
      var x = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
      var y = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
      var s = (cam.fov / z) * h;
      return { x: w * 0.5 + x * s, y: h * 0.5 - y * s, s: s };
    }

    function rgbStr(col) {
      if (typeof col === 'string') return col;
      return 'rgb(' + Math.round(col[0] * 255) + ',' + Math.round(col[1] * 255) + ',' + Math.round(col[2] * 255) + ')';
    }

    function spawnBurst(sx, sy, count, col, spd, life) {
      for (var i = 0; i < count; i++) {
        var a = Math.random() * Math.PI * 2, v = (0.28 + Math.random() * 0.9) * spd;
        particles.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, dur: (0.45 + Math.random() * 0.55) * (life || 0.52), col: col, size: 1.8 + Math.random() * 2.8 });
      }
      if (particles.length > 260) particles.splice(0, particles.length - 260);
    }
    function spawnRing(sx, sy, maxR, col, dur) {
      rings.push({ x: sx, y: sy, age: 0, dur: dur || 0.42, maxR: maxR, col: col });
      if (rings.length > 20) rings.shift();
    }
    function spawnPop(sx, sy, text, col, big) {
      pops.push({ x: sx, y: sy, text: text, col: col || '#7af6ff', age: 0, dur: big ? 1.1 : 0.78, big: !!big });
      if (pops.length > 14) pops.shift();
    }

    function spawnFromEvents(evs, cam) {
      if (!ctx || !evs || !evs.length) return;
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i];
        var p = (typeof ev.x === 'number') ? projectTable(ev.x, 0.8, ev.z, cam) : null;
        var sx = p ? p.x : w * 0.5, sy = p ? p.y : h * 0.48;

        if (ev.type === 'bumper') {
          var bc = rgbStr(ev.col || [0.2, 0.95, 1.0]);
          spawnBurst(sx, sy, 18, bc, 260, 0.44);
          spawnRing(sx, sy, 78, bc, 0.34);
          if (ev.combo >= 2 && lastBumperPos) arcs.push({ x0: lastBumperPos.x, y0: lastBumperPos.y, x1: sx, y1: sy, age: 0, dur: 0.22, col: bc });
          lastBumperPos = { x: sx, y: sy };
        } else if (ev.type === 'slingshot') {
          spawnBurst(sx, sy, 14, '#ff52b8', 220, 0.38);
          spawnRing(sx, sy, 62, '#58f4ff', 0.30);
        } else if (ev.type === 'target') {
          spawnBurst(sx, sy, 22, '#38ff9c', 280, 0.48);
          spawnRing(sx, sy, 86, '#38ff9c', 0.38);
          var cp = projectTable(-0.9, 0.8, -26.8, cam);
          if (cp) arcs.push({ x0: sx, y0: sy, x1: cp.x, y1: cp.y, age: 0, dur: 0.28, col: '#48ffa8' });
        } else if (ev.type === 'vortex_in') {
          spawnRing(sx, sy, 105, '#c864ff', 0.42);
        } else if (ev.type === 'flipper_up') {
          var fp = projectTable(ev.side === 'left' ? -5.3 : 3.5, 0.5, 15.2, cam);
          if (fp) spawnRing(fp.x, fp.y, ev.charged ? 72 : 44, ev.charged ? '#ffe052' : '#62f8ff', 0.24);
        } else if (ev.type === 'moon_counter') {
          spawnBurst(sx, sy, 30, '#ffe052', 340, 0.52);
          spawnRing(sx, sy, 140, '#ffe052', 0.44);
        } else if (ev.type === 'mochi_grab' || ev.type === 'rabbit_ability') {
          spawnBurst(sx, sy, 26, '#ffe878', 300, 0.52);
          spawnRing(sx, sy, 125, '#7af8ff', 0.42);
        } else if (ev.type === 'rabbit_bounce') {
          spawnBurst(sx, sy, ev.giant ? 30 : 18, ev.giant ? '#ffe052' : '#68f4ff', ev.giant ? 320 : 240, 0.44);
          spawnRing(sx, sy, ev.giant ? 128 : 84, ev.giant ? '#ffe052' : '#68f4ff', 0.34);
        } else if (ev.type === 'core_hit') {
          spawnBurst(sx, sy, 28, '#ffe052', 320, 0.52);
          spawnRing(sx, sy, 130, '#ffe052', 0.42);
        } else if (ev.type === 'lunar_break' || ev.type === 'vs_victory' || ev.type === 'tower_collapse') {
          screenFlash = 0.65;
          spawnBurst(w * 0.5, h * 0.36, 75, '#ffe052', 460, 0.92);
          spawnBurst(w * 0.5, h * 0.36, 48, '#64f8ff', 380, 0.84);
          spawnRing(w * 0.5, h * 0.36, 280, '#ffe052', 0.85);
          spawnPop(w * 0.5, h * 0.36, '+' + ev.pts.toLocaleString(), '#ffe052', true);
        } else if (ev.type === 'perfect_flip') {
          screenFlash = Math.max(screenFlash, 0.32);
          spawnBurst(sx, sy, 28, '#ffe26a', 340, 0.48);
          spawnRing(sx, sy, 128, '#ffe26a', 0.38);
          spawnPop(sx, sy - 14, '★ CRITICAL', '#ffe26a', true);
        } else if (ev.type === 'ult_start') {
          screenFlash = 0.85;
          spawnBurst(w * 0.5, h * 0.52, 65, '#ffe26a', 420, 0.85);
          spawnRing(w * 0.5, h * 0.52, 260, '#7ef8ff', 0.75);
          spawnPop(w * 0.5, h * 0.40, '✦ MOON OVERDRIVE ✦', '#ffe878', true);
        } else if (ev.type === 'ult_fire') {
          screenFlash = 1.0;
          spawnBurst(w * 0.5, h * 0.48, 95, '#ffe878', 520, 0.95);
          spawnBurst(w * 0.5, h * 0.48, 60, '#6cf6ff', 440, 0.85);
          spawnRing(w * 0.5, h * 0.48, 320, '#ffe878', 0.88);
          spawnPop(w * 0.5, h * 0.34, '★ 5s MOON GUARD ★', '#7ef8ff', true);
        } else if (ev.type === 'ult_guard_reflect') {
          spawnBurst(sx, sy, 24, '#ffe878', 320, 0.44);
          spawnRing(sx, sy, 115, '#6cf6ff', 0.36);
          spawnPop(sx, sy - 12, 'GUARD!', '#ffe878', false);
        } else if (ev.type === 'rabbit_catch') {
          spawnBurst(sx, sy, 16, '#e8fbff', 210, 0.34);
          spawnRing(sx, sy, 68, '#7ef8ff', 0.28);
        } else if (ev.type === 'rabbit_throw') {
          screenFlash = Math.max(screenFlash, 0.28);
          spawnBurst(sx, sy, 32, '#ffe878', 360, 0.50);
          spawnRing(sx, sy, 138, '#ffe878', 0.42);
          spawnPop(sx, sy - 16, 'お返し!!', '#ffe878', true);
        } else if (ev.type === 'table_grow') {
          spawnRing(sx, sy, 155, '#ffe052', 0.55);
        } else if (ev.type === 'hyper_rail' || ev.type === 'gate_boost' || ev.type === 'luno_ring') {
          spawnBurst(sx, sy, 26, '#7ddcfa', 340, 0.50);
          spawnRing(sx, sy, 125, '#ffe052', 0.42);
        } else if (ev.type === 'yakumo_weak') {
          spawnBurst(sx, sy, 40, '#ffc777', 400, 0.65);
          spawnRing(sx, sy, 170, '#fff0a6', 0.55);
          spawnPop(sx, sy - 16, '+' + ev.pts.toLocaleString(), '#ffc777', true);
        } else if (ev.type === 'spin_tick') {
          spawnBurst(sx, sy, 5, '#58f4ff', 140, 0.22);
        } else if (ev.type === 'warp_portal') {
          var tp = projectTable(ev.tx, 0.8, ev.tz, cam);
          spawnRing(sx, sy, 110, '#62f8ff', 0.42);
          spawnPop(sx, sy - 14, '★ MYSTERY WARP!', '#e69aff', true);
          if (tp) {
            arcs.push({ x0: sx, y0: sy, x1: tp.x, y1: tp.y, age: 0, dur: 0.34, col: '#d870ff' });
            spawnRing(tp.x, tp.y, 130, '#d870ff', 0.46);
          }
        } else if (ev.type === 'vortex_in') {
          spawnBurst(sx, sy, 32, '#ffe878', 320, 0.52);
          spawnRing(sx, sy, 145, '#7ef8ff', 0.48);
          spawnPop(sx, sy - 16, '★ BALL LOCK ' + (ev.nextLock || 1) + '/2!', '#ffe878', true);
        } else if (ev.type === 'rollover') {
          spawnBurst(sx, sy, 14, '#7ef8ff', 210, 0.34);
          spawnRing(sx, sy, 62, '#ffe878', 0.30);
          spawnPop(sx, sy - 10, ev.label || '★', '#7ef8ff', false);
        } else if (ev.type === 'rollover_clear') {
          screenFlash = Math.max(screenFlash, 0.38);
          spawnBurst(sx, sy, 48, '#ffe878', 410, 0.65);
          spawnRing(sx, sy, 190, '#7ef8ff', 0.56);
          spawnPop(sx, sy - 16, 'MOON ×' + (ev.mult || 2) + ' & SHIELD MAX!', '#ffe878', true);
        } else if (ev.type === 'post_save') {
          spawnBurst(sx, sy, 26, '#7ef8ff', 310, 0.44);
          spawnRing(sx, sy, 105, '#ffe052', 0.38);
          spawnPop(sx, sy - 14, 'SAFE BOUNCE!', '#7ef8ff', false);
        } else if (ev.type === 'bank_clear' || ev.type === 'jackpot') {
          screenFlash = Math.max(screenFlash, ev.superJp ? 0.55 : 0.32);
          spawnBurst(sx, sy, ev.superJp ? 64 : 44, '#ffe052', 430, 0.78);
          spawnRing(sx, sy, ev.superJp ? 235 : 195, '#ffe052', 0.64);
          spawnPop(sx, sy - 18, (ev.superJp ? '★ SUPER JACKPOT +' : 'JACKPOT +') + ev.pts.toLocaleString(), '#ffe052', true);
        } else if (ev.type === 'multiball') {
          screenFlash = Math.max(screenFlash, 0.65);
          spawnBurst(w * 0.5, h * 0.42, 68, '#5ef8ff', 450, 0.90);
          spawnBurst(w * 0.5, h * 0.42, 48, '#ff6ec7', 390, 0.84);
          spawnRing(w * 0.5, h * 0.42, 260, '#ffe052', 0.78);
          spawnPop(w * 0.5, h * 0.30, '★ MULTIBALL FEVER!! ★', '#ffe878', true);
        } else if (ev.type === 'launch') {
          spawnBurst(sx, sy, 16, '#58f4ff', 240, 0.36);
          spawnRing(sx, sy, 74, '#58f4ff', 0.32);
        } else if (ev.type === 'flipper_hit') {
          spawnBurst(sx, sy, 8, '#88faff', 175, 0.25);
        } else if (ev.type === 'ball_saved') {
          spawnRing(w * 0.5, h * 0.62, 125, '#62f8ff', 0.45);
        } else if (ev.type === 'vs_block') {
          spawnBurst(sx, sy, 16, '#ff5c8a', 240, 0.34);
          spawnRing(sx, sy, 70, '#ffe052', 0.28);
        } else if (ev.type === 'vs_goal') {
          spawnBurst(sx, sy, 38, '#62f8ff', 380, 0.68);
          spawnRing(sx, sy, 175, '#ffe052', 0.55);
          spawnPop(w * 0.5, h * 0.32, ev.p + ' - ' + ev.m, '#ffe052', true);
        } else if (ev.type === 'vs_concede') {
          spawnRing(w * 0.5, h * 0.72, 115, '#ff4f7a', 0.46);
          spawnPop(w * 0.5, h * 0.66, ev.p + ' - ' + ev.m, '#ff7aa0', false);
        } else if (ev.type === 'brick_break') {
          var rowCols = ['#62f8ff', '#ff78d8', '#ffe052'];
          var kc = rowCols[(ev.row || 0) % 3];
          spawnBurst(sx, sy, 20, kc, 280, 0.45);
          spawnRing(sx, sy, 72, kc, 0.32);
        } else if (ev.type === 'keyhole') {
          spawnBurst(sx, sy, 22, '#ffe052', 260, 0.45);
          spawnRing(sx, sy, 95, ev.opens >= 2 ? '#ff7ab8' : '#ffe052', 0.42);
          spawnPop(sx, sy - 16, ev.opens >= 2 ? '✦ ★2鍵穴！扉2回開放!! ✦' : '✦ 月の扉OPEN! ✦', '#ffe875', ev.opens >= 2);
        } else if (ev.type === 'door_open') {
          spawnRing(sx, sy, 130, ev.boosted ? '#7af4ff' : '#ffe468', 0.48);
        } else if (ev.type === 'door_bounce') {
          spawnBurst(sx, sy, 10, '#ffe896', 170, 0.28);
        } else if (ev.type === 'drop_bank_clear') {
          spawnBurst(sx, sy, 36, '#ffe052', 320, 0.62);
          spawnRing(sx, sy, 150, '#ffe875', 0.52);
          spawnPop(w * 0.5, h * 0.34, '✦ 3連撃破！流れ星レール＆扉2回!! ✦', '#ffe875', true);
          screenFlash = Math.max(screenFlash, 0.72);
        } else if (ev.type === 'workshop_in') {
          spawnBurst(sx, sy, 24, '#66f4ff', 260, 0.48);
          spawnRing(sx, sy, 110, '#66f4ff', 0.42);
          if (!ev.quest) spawnPop(w * 0.5, h * 0.36, '月の工房へ！シーソーを渡れ！', '#8cf8ff', false);
        } else if (ev.type === 'star_rail_in') {
          spawnBurst(sx, sy, 42, '#ffe85c', 360, 0.68);
          spawnRing(sx, sy, 185, '#ffe85c', 0.58);
          spawnPop(w * 0.5, h * 0.32, '✦ 流れ星レール突入!! ✦', '#fff078', true);
          screenFlash = Math.max(screenFlash, 0.78);
        } else if (ev.type === 'chance_start') {
          spawnRing(sx, sy, 160, '#ff78b8', 0.52);
          spawnPop(w * 0.5, h * 0.30, '✦ チャンスタイム!! ✦', '#ffe868', true);
        } else if (ev.type === 'altar_lit') {
          spawnBurst(sx, sy, 68, '#ffe85c', 440, 0.92);
          spawnBurst(sx, sy, 44, '#70f4ff', 380, 0.85);
          spawnRing(sx, sy, 280, '#ffe85c', 0.82);
          spawnPop(w * 0.5, h * 0.22, '✦ 祭壇点灯！ムーンクエスト発動!! ✦', '#fff480', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.42, 42, 1.2);
        } else if (ev.type === 'near_miss') {
          spawnBurst(sx, sy, 18, '#7af4ff', 200, 0.38);
          spawnPop(sx, sy - 14, 'ナイストライ！ +' + (ev.shards || 35) + '✦ 次回扉延長!', '#a8f0ff', false);
        } else if (ev.type === 'chest_upgrade') {
          spawnBurst(w * 0.5, h * 0.40, 52, '#ffe85c', 400, 0.82);
          spawnRing(w * 0.5, h * 0.40, 240, '#ffe85c', 0.72);
          spawnPop(w * 0.5, h * 0.22, '✦ 宝箱が昇格!! ✦', '#fff480', true);
          screenFlash = 0.9;
        } else if (ev.type === 'chest_open') {
          spawnBurst(w * 0.5, h * 0.42, 64, '#ffe458', 430, 0.90);
          spawnRing(w * 0.5, h * 0.42, 260, ev.grade === 'gold' ? '#ffe052' : '#7af4ff', 0.78);
          var lead = ev.items && ev.items[0] ? (ev.items[0].icon + ' ' + ev.items[0].name + ' GET!') : 'お宝 GET!';
          spawnPop(w * 0.5, h * 0.22, '✦ ' + lead + ' ✦', '#fff280', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.44, ev.grade === 'gold' ? 55 : 28, 1.15);
        } else if (ev.type === 'quest_step_clear') {
          spawnBurst(sx, sy, 42, '#ffe85c', 360, 0.68);
          spawnRing(sx, sy, 190, '#ffe85c', 0.55);
          spawnPop(w * 0.5, h * 0.32, 'クエスト STEP ' + ev.step + '/' + ev.maxSteps + ' 達成! +' + ev.pay + '✦', '#fff078', true);
          screenFlash = Math.max(screenFlash, 0.72);
          if (shardShower) shardShower.spawn(sx, sy, 32, 1.08);
        } else if (ev.type === 'quest_complete') {
          spawnBurst(w * 0.5, h * 0.38, 80, '#ffe85c', 480, 1.05);
          spawnRing(w * 0.5, h * 0.38, 320, '#7af4ff', 0.92);
          spawnPop(w * 0.5, h * 0.24, '👑 ムーンクエスト達成!! +' + ev.relicShards + '✦ 👑', '#fff690', true);
          screenFlash = 1.0;
          if (shardShower) shardShower.spawn(w * 0.5, h * 0.35, 80, 1.35);
        } else if (ev.type === 'shard_burst') {
          if (shardShower) shardShower.spawn(sx, sy, ev.big ? 24 : 8, ev.big ? 1.05 : 0.78);
        }
      }
    }

    function render(rs, cam, dt, faceVis, cutsceneState, saveData, zukanState) {
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      var projFn = function (tx, ty, tz) { return projectTable(tx, ty, tz, cam); };
      var nowT = rs.time || 0;

      // 0) 精巧な月の扉・月の工房筐体盤面（真鍮歯車・流れ星電飾・星の鍵穴・月の扉・物理シーソー・回転歯車・3段宝箱棚・チャンスタイム）
      if (CabinetMod && CabinetMod.renderBoard) {
        CabinetMod.renderBoard(ctx, rs, projFn, w, h);
      }

      // 0a) 非月の扉モード時のみ旧ガイドを表示
      var isMg = !!(rs.moonGate && rs.moonGate.enabled);
      if (!isMg && rs.rollovers && rs.rollovers.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (var rli = 0; rli < rs.rollovers.length; rli++) {
          var ro = rs.rollovers[rli];
          var rp = projFn(ro.x, 0.3, ro.z);
          if (!rp) continue;
          var rRad = Math.max(8, rp.s * 0.92);
          ctx.fillStyle = ro.lit ? 'rgba(255, 232, 110, 0.92)' : 'rgba(18, 42, 86, 0.72)';
          ctx.strokeStyle = ro.lit ? '#ffffff' : 'rgba(110, 224, 255, 0.65)';
          ctx.lineWidth = ro.lit ? 2.4 : 1.5;
          ctx.beginPath(); ctx.arc(rp.x, rp.y, rRad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = ro.lit ? '#102040' : '#9eeeff';
          ctx.font = '900 ' + Math.round(rRad * 1.15) + 'px system-ui, sans-serif';
          ctx.fillText(ro.label, rp.x, rp.y + 0.5);
        }
        ctx.restore();
      }
      if (!isMg && rs.vortex) {
        var vp = projFn(rs.vortex.x, 0.4, rs.vortex.z);
        if (vp) {
          var vr = Math.max(14, vp.s * 1.65);
          var pulse = 0.65 + 0.35 * Math.sin(nowT * 6.5);
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = rs.feverTimer > 0 ? '#ffe878' : ('rgba(110, 244, 255, ' + (0.65 + pulse * 0.35).toFixed(2) + ')');
          ctx.lineWidth = 3.0;
          ctx.beginPath(); ctx.arc(vp.x, vp.y, vr, 0, Math.PI * 2); ctx.stroke();
          var arrY = vp.y + vr + 10 + Math.sin(nowT * 8) * 3.5;
          ctx.fillStyle = rs.feverTimer > 0 ? '#ffe878' : '#7ef8ff';
          ctx.font = '900 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          var lockTxt = rs.feverTimer > 0 ? '▲ SUPER JACKPOT!' : ('▲ LOCK ' + ((rs.vortexLocks || 0) % 2) + '/2');
          ctx.fillText(lockTxt, vp.x, arrY);
          ctx.restore();
        }
      }
      if (!isMg && rs.portalA) {
        var pp = projFn(rs.portalA.x, 0.4, rs.portalA.z);
        if (pp) {
          var pr = Math.max(11, pp.s * 1.38);
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = 'rgba(224, 130, 255, ' + (0.6 + 0.4 * Math.sin(nowT * 5.5 + 1.2)).toFixed(2) + ')';
          ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(pp.x, pp.y, pr, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#eeb2ff';
          ctx.font = '900 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('★ MYSTERY', pp.x, pp.y + pr + 11);
          ctx.restore();
        }
      }
      // フリッパー間の「安心センターバンパー」（3段シールド表示で落ちない安心感を視覚化！）
      if (rs.savePost) {
        var spP = projFn(rs.savePost.x, 0.45, rs.savePost.z);
        if (spP) {
          var sr = Math.max(10, spP.s * 1.15);
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          if (rs.savePost.active) {
            var shN = rs.savePost.shield || 0;
            var sCol = shN >= 3 ? '#68f8ff' : (shN === 2 ? '#ffe878' : '#ff8a78');
            var gP = ctx.createRadialGradient(spP.x, spP.y, 2, spP.x, spP.y, sr * 1.6);
            gP.addColorStop(0, '#ffffff'); gP.addColorStop(0.45, sCol); gP.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = gP;
            ctx.beginPath(); ctx.arc(spP.x, spP.y, sr * 1.6, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = sCol; ctx.lineWidth = 2.4;
            for (var siP = 0; siP < Math.max(1, shN); siP++) {
              ctx.beginPath();
              ctx.arc(spP.x, spP.y, sr * (0.78 + siP * 0.24), nowT * 2 + siP * 2.1, nowT * 2 + siP * 2.1 + 1.6);
              ctx.stroke();
            }
          } else {
            ctx.strokeStyle = 'rgba(130, 180, 220, 0.35)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 4]);
            ctx.beginPath(); ctx.arc(spP.x, spP.y, sr * 0.9, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }
      }

      // 0) モード別3Dギミック描画（対戦パドル＆ゴール門／重力井戸＆公転軌道／月塔12クリスタル）
      if (rs.mode === 'vs_duel' && rs.vs) {
        var vs = rs.vs;
        var gL = projFn(-5.4, 0.55, -28.4), gR = projFn(3.6, 0.55, -28.4);
        if (gL && gR) {
          ctx.strokeStyle = vs.goalFlash > 0.05 ? '#ffe052' : '#ff4d88';
          ctx.lineWidth = 5.5 + vs.goalFlash * 5.0;
          ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(gL.x, gL.y); ctx.lineTo(gR.x, gR.y); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.moveTo(gL.x, gL.y); ctx.lineTo(gR.x, gR.y); ctx.stroke();
        }
        var pL = projFn(vs.paddleX - vs.paddleHalfW, 0.65, vs.paddleZ);
        var pR = projFn(vs.paddleX + vs.paddleHalfW, 0.65, vs.paddleZ);
        if (pL && pR) {
          ctx.lineCap = 'round';
          ctx.strokeStyle = vs.paddleFlash > 0.05 ? '#ffe878' : (vs.isBoss ? '#ff2a55' : '#ff3d7f');
          ctx.lineWidth = 11.0 + vs.paddleFlash * 4.0;
          ctx.globalAlpha = 0.92;
          ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pR.x, pR.y); ctx.stroke();
          ctx.strokeStyle = '#fff4c8'; ctx.lineWidth = 3.5;
          ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pR.x, pR.y); ctx.stroke();
          ctx.lineCap = 'butt';
          // 月の門番エンブレム（目線が動き、ゴールされると >< 顔で悔しがる！）
          var pmx = (pL.x + pR.x) * 0.5, pmy = (pL.y + pR.y) * 0.5 - 10;
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 0.96;
          ctx.fillStyle = vs.isBoss ? '#2c0816' : '#0b1e36';
          ctx.strokeStyle = vs.isBoss ? '#ffe052' : '#7ef8ff';
          ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.arc(pmx, pmy, vs.isBoss ? 11.5 : 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          if (vs.isBoss) {
            ctx.fillStyle = '#ffe052';
            ctx.beginPath();
            ctx.moveTo(pmx - 7, pmy - 9); ctx.lineTo(pmx - 4, pmy - 16); ctx.lineTo(pmx, pmy - 11);
            ctx.lineTo(pmx + 4, pmy - 16); ctx.lineTo(pmx + 7, pmy - 9); ctx.closePath(); ctx.fill();
          }
          ctx.strokeStyle = vs.isBoss ? '#ff6278' : '#7ef8ff';
          ctx.fillStyle = vs.isBoss ? '#ffe052' : '#7ef8ff';
          ctx.lineWidth = 1.8;
          if (vs.goalFlash > 0.05) {
            ctx.beginPath();
            ctx.moveTo(pmx - 5, pmy - 2); ctx.lineTo(pmx - 2, pmy + 1); ctx.lineTo(pmx - 5, pmy + 3);
            ctx.moveTo(pmx + 5, pmy - 2); ctx.lineTo(pmx + 2, pmy + 1); ctx.lineTo(pmx + 5, pmy + 3);
            ctx.stroke();
          } else {
            ctx.beginPath(); ctx.arc(pmx - 3.6, pmy - 0.5, 1.8, 0, Math.PI * 2); ctx.arc(pmx + 3.6, pmy - 0.5, 1.8, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }
        // 左右レール上のダイエジェティック5点先取スコアオーブ（左=自分シアン、右=月門番クリムゾン）
        for (var gi = 0; gi < 5; gi++) {
          var gz = -18.0 + gi * 4.2;
          var lpOrb = projFn(-10.1, 0.7, gz);
          var rpOrb = projFn(8.4, 0.7, gz);
          if (lpOrb) {
            var pLit = gi < vs.playerGoals;
            ctx.globalAlpha = pLit ? 0.95 : 0.25;
            ctx.fillStyle = pLit ? '#62f8ff' : '#3a6a82';
            ctx.beginPath(); ctx.arc(lpOrb.x, lpOrb.y, pLit ? 5.6 : 3.2, 0, Math.PI * 2); ctx.fill();
          }
          if (rpOrb) {
            var mLit = gi < vs.moonGoals;
            ctx.globalAlpha = mLit ? 0.95 : 0.25;
            ctx.fillStyle = mLit ? '#ff4d88' : '#7a344c';
            ctx.beginPath(); ctx.arc(rpOrb.x, rpOrb.y, mLit ? 5.6 : 3.2, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      } else if (rs.mode === 'orbit_well') {
        // 中央重力井戸の渦リング＋公転衛星の軌道リング
        var gw = projFn(-0.9, 0.35, -11.5);
        if (gw) {
          for (var or = 0; or < 3; or++) {
            var phase = (nowT * 0.9 + or * 0.33) % 1.0;
            var rad = (1.0 - phase) * 58 + 10;
            ctx.globalAlpha = phase * (1.0 - phase) * 1.6;
            ctx.strokeStyle = or % 2 === 0 ? '#68f8ff' : '#c46cff';
            ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.ellipse(gw.x, gw.y, rad, rad * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
          }
          // 衛星バンパーの公転軌道点線
          ctx.globalAlpha = 0.32;
          ctx.strokeStyle = '#8ef8ff'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (var oa = 0; oa <= 24; oa++) {
            var ang = (oa / 24) * Math.PI * 2;
            var op = projFn(-0.9 + Math.cos(ang) * 4.5, 0.4, -11.5 + Math.sin(ang) * 4.5);
            if (!op) continue;
            if (oa === 0) ctx.moveTo(op.x, op.y); else ctx.lineTo(op.x, op.y);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      } else if (rs.mode === 'tower_break' && rs.bricks && rs.bricks.length) {
        // 12連クリスタルブロック（3Dパース投影）
        var bCols = ['#52f4ff', '#ff6ed4', '#ffe052'];
        for (var bi2 = 0; bi2 < rs.bricks.length; bi2++) {
          var bk = rs.bricks[bi2];
          if (!bk.alive) continue;
          var c0 = projFn(bk.x - bk.hw, 0.72, bk.z - bk.hh);
          var c1 = projFn(bk.x + bk.hw, 0.72, bk.z - bk.hh);
          var c2 = projFn(bk.x + bk.hw, 0.72, bk.z + bk.hh);
          var c3 = projFn(bk.x - bk.hw, 0.72, bk.z + bk.hh);
          if (!c0 || !c1 || !c2 || !c3) continue;
          var colB = bCols[bk.row % 3];
          ctx.beginPath();
          ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y);
          ctx.closePath();
          ctx.globalAlpha = 0.36; ctx.fillStyle = colB; ctx.fill();
          ctx.globalAlpha = 0.92; ctx.strokeStyle = colB; ctx.lineWidth = 2.4; ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (rs.mode === 'wind_storm' && rs.wind) {
        // 旋風テーブル：風向に合わせて盤面を横切る光の風帯
        var wf = rs.wind.force || 0;
        var wdir = wf >= 0 ? 1 : -1;
        ctx.strokeStyle = '#7ef4ff';
        ctx.lineWidth = 2.0;
        for (var wi = 0; wi < 6; wi++) {
          var wz = -22.0 + wi * 5.8;
          var wx0 = ((nowT * 14.0 * wdir + wi * 3.7) % 18.0 + 18.0) % 18.0 - 9.8;
          var p0 = projFn(wx0, 0.7, wz), p1 = projFn(wx0 + wdir * 3.4, 0.7, wz);
          if (!p0 || !p1) continue;
          ctx.globalAlpha = 0.22 + Math.min(0.55, Math.abs(wf) * 0.04);
          ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (rs.mode === 'laser_gate' && rs.gate) {
        // 回転バリア門：回転する双子光刃＋中央の黄金ブーストゲート
        var gt = rs.gate;
        var gc = Math.cos(gt.ang), gs = Math.sin(gt.ang);
        var b1a = projFn(gt.x + gc * 2.4, 0.7, gt.z + gs * 2.4);
        var b1b = projFn(gt.x + gc * 6.0, 0.7, gt.z + gs * 6.0);
        var b2a = projFn(gt.x - gc * 2.4, 0.7, gt.z - gs * 2.4);
        var b2b = projFn(gt.x - gc * 6.0, 0.7, gt.z - gs * 6.0);
        var gMid = projFn(gt.x, 0.65, gt.z);
        ctx.lineCap = 'round';
        if (b1a && b1b) {
          ctx.strokeStyle = '#62f8ff'; ctx.lineWidth = 6.5; ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(b1a.x, b1a.y); ctx.lineTo(b1b.x, b1b.y); ctx.stroke();
        }
        if (b2a && b2b) {
          ctx.strokeStyle = '#62f8ff'; ctx.lineWidth = 6.5; ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(b2a.x, b2a.y); ctx.lineTo(b2b.x, b2b.y); ctx.stroke();
        }
        if (gMid) {
          ctx.strokeStyle = gt.flash > 0.05 ? '#ffffff' : '#ffe052';
          ctx.lineWidth = 2.6 + gt.flash * 2.4; ctx.globalAlpha = 0.88;
          ctx.beginPath(); ctx.arc(gMid.x, gMid.y, 18 + gt.flash * 8, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.lineCap = 'butt';
        ctx.globalAlpha = 1;
      }

      // 1) 2階建て透明スカイランプ（上空を横切る立体交差レール！）
      ctx.strokeStyle = 'rgba(110, 238, 255, 0.28)';
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      for (var ri = 0; ri <= 16; ri++) {
        var rt = ri / 16, u1 = 1 - rt;
        var rxR = u1 * u1 * (-9.6) + 2 * u1 * rt * (-0.5) + rt * rt * 7.8;
        var rzR = u1 * u1 * (-17.5) + 2 * u1 * rt * (-27.8) + rt * rt * (-7.2);
        var ryR = 0.5 + Math.sin(rt * Math.PI) * 3.4;
        var rp = projFn(rxR, ryR, rzR);
        if (!rp) continue;
        if (ri === 0) ctx.moveTo(rp.x, rp.y); else ctx.lineTo(rp.x, rp.y);
      }
      ctx.stroke();

      // 1.2) 伸縮するコイルバネ式プランジャー（右レーン下端）
      var plTopZ = 18.0 + (rs.plungerCharge || 0) * 1.5;
      var plA = projFn(10.62, 0.55, plTopZ), plB = projFn(10.62, 0.55, 19.9);
      if (plA && plB) {
        ctx.strokeStyle = (rs.plungerCharge || 0) > 0.1 ? '#ffe052' : '#7ef4ff';
        ctx.lineWidth = 2.2; ctx.globalAlpha = 0.85;
        ctx.beginPath();
        for (var ci = 0; ci <= 6; ci++) {
          var cf = ci / 6;
          var cx = plA.x + (plB.x - plA.x) * cf + ((ci % 2 === 0 ? -1 : 1) * (ci > 0 && ci < 6 ? 5 : 0));
          var cy = plA.y + (plB.y - plA.y) * cf;
          if (ci === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 1.5) 最大6球の速度連動オーラトレイル（シアン→黄金→虹色）＆スカイランプ飛行中の立体影！
      var balls = rs.balls || [];
      for (var bi = 0; bi < balls.length; bi++) {
        var elev = balls[bi].elev || 0;
        var spd = balls[bi].speed || 0;
        if (elev > 0.25) {
          var shP = projFn(balls[bi].x, 0.12, balls[bi].z);
          if (shP) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = 'rgba(2, 6, 18, 0.56)';
            ctx.beginPath(); ctx.ellipse(shP.x, shP.y, 11 + elev * 1.2, 6 + elev * 0.6, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        }
        var bp = projFn(balls[bi].x, 0.64 + elev, balls[bi].z);
        if (!bp) continue;
        // 玉の視認性アップ：白光リム＆スカイランプ上空の立体球
        ctx.strokeStyle = spd > 34 ? '#ffe878' : 'rgba(225, 252, 255, 0.85)';
        ctx.lineWidth = elev > 0.25 ? 2.4 : 1.5;
        ctx.globalAlpha = 0.88;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, (elev > 0.25 ? 8.2 : 6.4) + elev * 0.7, 0, Math.PI * 2); ctx.stroke();
        if (elev > 0.25) {
          ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.92;
          ctx.beginPath(); ctx.arc(bp.x, bp.y, 7.2 + elev * 0.7, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (!trails[bi]) trails[bi] = [];
        trails[bi].push({ x: bp.x, y: bp.y });
        if (trails[bi].length > 11) trails[bi].shift();
        var tr = trails[bi];
        for (var ti = 1; ti < tr.length; ti++) {
          var tf = ti / tr.length;
          if (spd > 38) {
            var hue = Math.round((nowT * 260 + ti * 28) % 360);
            ctx.strokeStyle = 'hsla(' + hue + ', 96%, 68%, ' + (tf * 0.72).toFixed(2) + ')';
          } else if (rs.fever > 0.5 || spd > 28) {
            ctx.strokeStyle = 'rgba(255, 224, 90, ' + (tf * 0.68).toFixed(2) + ')';
          } else {
            ctx.strokeStyle = 'rgba(120, 240, 255, ' + (tf * 0.55).toFixed(2) + ')';
          }
          ctx.lineWidth = 1.6 + tf * (spd > 28 ? 8.5 : 7.0);
          ctx.beginPath();
          ctx.moveTo(tr[ti - 1].x, tr[ti - 1].y);
          ctx.lineTo(tr[ti].x, tr[ti].y);
          ctx.stroke();
        }
      }
      for (var key in trails) if (Number(key) >= balls.length) delete trails[key];

      // 2) コンボ電撃アーク＆リング＆火花
      for (var ai = arcs.length - 1; ai >= 0; ai--) {
        var ar = arcs[ai]; ar.age += dt;
        if (ar.age >= ar.dur) { arcs.splice(ai, 1); continue; }
        var aa = 1 - ar.age / ar.dur;
        ctx.strokeStyle = ar.col; ctx.globalAlpha = aa * 0.9; ctx.lineWidth = 2.6 * aa;
        ctx.beginPath(); ctx.moveTo(ar.x0, ar.y0);
        ctx.lineTo((ar.x0 + ar.x1) * 0.5 + (Math.random() - 0.5) * 24, (ar.y0 + ar.y1) * 0.5 + (Math.random() - 0.5) * 24);
        ctx.lineTo(ar.x1, ar.y1); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (var r = rings.length - 1; r >= 0; r--) {
        var rg = rings[r]; rg.age += dt;
        if (rg.age >= rg.dur) { rings.splice(r, 1); continue; }
        var t = rg.age / rg.dur;
        ctx.strokeStyle = rg.col; ctx.globalAlpha = (1 - t) * (1 - t) * 0.92; ctx.lineWidth = 3.6 * (1 - t);
        ctx.beginPath(); ctx.arc(rg.x, rg.y, 8 + rg.maxR * Math.pow(t, 0.65), 0, Math.PI * 2); ctx.stroke();
      }

      for (var k = particles.length - 1; k >= 0; k--) {
        var pt = particles[k]; pt.age += dt;
        if (pt.age >= pt.dur) { particles.splice(k, 1); continue; }
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= Math.exp(-3.0 * dt); pt.vy *= Math.exp(-3.0 * dt);
        var pa = 1 - pt.age / pt.dur;
        ctx.fillStyle = pt.col; ctx.globalAlpha = pa;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * pa, 0, Math.PI * 2); ctx.fill();
      }

      // 2.8) 盤面デザイン一体型「月光必殺ゲージ（8枚花びら紋章）」＆5秒間自動反射ムーンガード防壁！
      var crestP = projFn(-0.9, 0.16, 5.5);
      if (crestP) {
        var ug = rs.ultDance > 0 ? 1.0 : (rs.ultGauge || 0);
        var crR = Math.max(24, Math.min(52, crestP.s * 1.9));
        ctx.save();
        ctx.translate(crestP.x, crestP.y);
        ctx.scale(1, 0.62);
        // 外周ガラス紋章リング
        ctx.strokeStyle = 'rgba(130, 225, 255, 0.22)'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.arc(0, 0, crR, 0, Math.PI * 2); ctx.stroke();
        if (ug > 0.01) {
          ctx.strokeStyle = rs.ultDance > 0 ? '#ffe878' : (ug > 0.75 ? '#ffd452' : '#6cf6ff');
          ctx.lineWidth = 4.2;
          ctx.beginPath(); ctx.arc(0, 0, crR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ug); ctx.stroke();
        }
        // 8枚の月光花びら（溜まるごとに1枚ずつ点灯！）
        for (var pi = 0; pi < 8; pi++) {
          var lit = (pi + 1) / 8 <= ug + 0.02;
          var pa = pi * Math.PI * 0.25 + (rs.ultDance > 0 ? nowT * 4.5 : nowT * 0.35);
          ctx.fillStyle = lit ? (rs.ultDance > 0 ? '#fff4b0' : '#ffe066') : 'rgba(140, 220, 255, 0.14)';
          ctx.beginPath();
          ctx.ellipse(Math.cos(pa) * (crR * 0.64), Math.sin(pa) * (crR * 0.64), crR * 0.16, crR * 0.08, pa, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if ((rs.ultGuard || 0) > 0) {
        // 5秒間の自動反射ムーンガード（黄金×シアンの輝く三日月防壁＋残り時間ゲージ！）
        var gL2 = projFn(-8.6, 0.55, 16.1), gM2 = projFn(-0.9, 0.55, 17.6), gR2 = projFn(6.8, 0.55, 16.1);
        if (gL2 && gM2 && gR2) {
          var gf = Math.min(1, rs.ultGuard / 5.0);
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(110, 245, 255, 0.55)'; ctx.lineWidth = 14.0;
          ctx.beginPath(); ctx.moveTo(gL2.x, gL2.y); ctx.quadraticCurveTo(gM2.x, gM2.y, gR2.x, gR2.y); ctx.stroke();
          ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 5.0;
          ctx.beginPath(); ctx.moveTo(gL2.x, gL2.y); ctx.quadraticCurveTo(gM2.x, gM2.y, gR2.x, gR2.y); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.0;
          ctx.beginPath(); ctx.moveTo(gL2.x, gL2.y); ctx.quadraticCurveTo(gM2.x, gM2.y, gR2.x, gR2.y); ctx.stroke();
          // 残り時間バー
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#ffe878';
          ctx.fillRect(gM2.x - 40 * gf, gM2.y + 8, 80 * gf, 4);
          ctx.restore();
        }
      }
      if ((rs.ultDance || 0) > 0) {
        // 必殺ダンス中の超ド派手演出：黄金×虹色の集中線＋巨大回転月光魔法陣！
        ctx.save();
        var ux = w * 0.5, uy = h * 0.54;
        for (var li = 0; li < 24; li++) {
          var la = (li / 24) * Math.PI * 2 + nowT * 3.2;
          var inner = 70 + (li % 3) * 28;
          var outer = Math.max(w, h) * 0.78;
          ctx.strokeStyle = li % 2 === 0 ? 'rgba(255, 232, 118, 0.42)' : 'rgba(110, 244, 255, 0.36)';
          ctx.lineWidth = 2.5 + (li % 3);
          ctx.beginPath();
          ctx.moveTo(ux + Math.cos(la) * inner, uy + Math.sin(la) * inner);
          ctx.lineTo(ux + Math.cos(la) * outer, uy + Math.sin(la) * outer);
          ctx.stroke();
        }
        ctx.strokeStyle = '#ffe878'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(ux, uy, 88 + Math.sin(nowT * 18) * 8, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#7ef8ff'; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.arc(ux, uy, 112 - Math.sin(nowT * 18) * 6, 0, Math.PI * 2); ctx.stroke();
        if (typeof window !== 'undefined' && window.NeonTsukimoriPortraits && window.NeonTsukimoriPortraits.drawUltCutin) {
          ctx.globalCompositeOperation = 'source-over';
          window.NeonTsukimoriPortraits.drawUltCutin(ctx, w, h, rs.ultDance, nowT);
        }
        ctx.restore();
      }

      // 3) 盤面上の月見団子＆CODEX公式5キャスト（ピン・ルノ・トバリ・コマリ・ヤクモ）＆コロ
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (RabbitMod) {
        if (RabbitMod.drawCast) RabbitMod.drawCast(ctx, rs.cast, rs, projFn, nowT);
        if (RabbitMod.drawRivalBoss && rs.mode === 'vs_duel') {
          RabbitMod.drawRivalBoss(ctx, rs.vs, rs.world, projFn, nowT, rs.cast);
        }
        RabbitMod.drawMochi(ctx, rs.mochi, projFn, nowT);
        RabbitMod.drawRabbit(ctx, rs.rabbit, projFn, nowT, rs.moonCharge || 0, rs.fever > 0.5, rs.world, rs.ultDance || 0);
      }

      // 4) 極小マイルストーン数値ポップのみ（文字ノイズゼロ）
      ctx.textAlign = 'center';
      for (var m = pops.length - 1; m >= 0; m--) {
        var pop = pops[m]; pop.age += dt;
        if (pop.age >= pop.dur) { pops.splice(m, 1); continue; }
        var mt = pop.age / pop.dur;
        ctx.globalAlpha = Math.min(1, (1 - mt) * 1.5);
        ctx.font = (pop.big ? '900 17px' : '800 13px') + ' system-ui, sans-serif';
        ctx.fillStyle = pop.col;
        ctx.fillText(pop.text, pop.x, pop.y - mt * 34);
      }

      // 5) 言葉ゼロ1秒理解：ボール待機時の発射光リング＆上昇ネオンシェブロン(▲▲▲)
      if (rs.ballInLane) {
        var lp = projFn(10.62, 0.8, 17.0);
        if (lp) {
          var pulse = 0.55 + 0.45 * Math.sin(nowT * 7.0);
          ctx.globalAlpha = pulse; ctx.strokeStyle = '#62f8ff'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(lp.x, lp.y, 16 + pulse * 9, 0, Math.PI * 2); ctx.stroke();
          for (var ch = 0; ch < 3; ch++) {
            var cy = lp.y - 24 - ch * 14 - ((nowT * 28) % 14);
            var ca = 0.35 + 0.65 * (1 - ch / 3);
            ctx.globalAlpha = ca * (0.55 + 0.45 * Math.sin(nowT * 8.0 - ch * 1.1));
            ctx.strokeStyle = ch === 0 ? '#ffe052' : '#62f8ff';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(lp.x - 8, cy + 5); ctx.lineTo(lp.x, cy - 3); ctx.lineTo(lp.x + 8, cy + 5);
            ctx.stroke();
          }
        }
      }

      // 6) FACEカメラON時：開始4秒は極小ミラー円形レーダー、以降は「魔法の極小月光点」へ自動フェード（文字なし！）
      if (faceVis && faceVis.on) {
        var tilt = faceVis.tilt || 0, blinkGlow = faceVis.blinkFlash || 0, eyeHold = faceVis.eyeHold || 0;
        var radarAlpha = typeof faceVis.radarAlpha === 'number' ? faceVis.radarAlpha : 1.0;
        var pipR = 14 + radarAlpha * 18;
        var pipX = 16 + pipR, pipY = h - 24 - pipR;

        if (radarAlpha > 0.05) {
          ctx.save();
          ctx.beginPath(); ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2); ctx.clip();
          ctx.globalAlpha = 0.72 * radarAlpha;
          if (faceVis.videoEl && faceVis.videoEl.readyState >= 2) {
            ctx.translate(pipX + pipR, pipY - pipR); ctx.scale(-1, 1);
            ctx.drawImage(faceVis.videoEl, 0, 0, pipR * 2, pipR * 2);
          } else {
            ctx.fillStyle = 'rgba(8, 18, 36, 0.7)'; ctx.fillRect(pipX - pipR, pipY - pipR, pipR * 2, pipR * 2);
          }
          ctx.restore();
        }

        ctx.globalAlpha = 0.45 + radarAlpha * 0.48 + blinkGlow * 0.4;
        ctx.strokeStyle = blinkGlow > 0.1 || (rs.moonCharge > 0.7) ? '#ffe052' : (faceVis.left || faceVis.right ? '#62f8ff' : 'rgba(120,235,255,0.6)');
        ctx.lineWidth = blinkGlow > 0.1 ? 3.5 : 2.0;
        ctx.beginPath(); ctx.arc(pipX, pipY, pipR + blinkGlow * 4, 0, Math.PI * 2); ctx.stroke();

        if (eyeHold > 0.18) {
          ctx.strokeStyle = '#ffe052'; ctx.lineWidth = 3.2; ctx.globalAlpha = 0.95;
          ctx.beginPath(); ctx.arc(pipX, pipY, pipR + 5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * eyeHold); ctx.stroke();
        }

        var barY = pipY + pipR + 8;
        ctx.globalAlpha = 0.45 + radarAlpha * 0.45;
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(pipX - 24, barY - 2, 48, 4);
        ctx.fillStyle = (faceVis.left || faceVis.right) ? '#ffe052' : '#68f8ff';
        ctx.beginPath(); ctx.arc(pipX + Math.max(-1, Math.min(1, tilt)) * 22, barY, 4.2, 0, Math.PI * 2); ctx.fill();
      }

      // 6.5) コンボ中コロの星粒＆大技ヒット時の月光ビネットフラッシュ
      if ((rs.combo || 0) >= 3 && rs.rabbit) {
        var rp2 = projFn(rs.rabbit.x, 1.4, rs.rabbit.z);
        if (rp2) {
          ctx.fillStyle = '#ffe878';
          for (var si = 0; si < 3; si++) {
            var sa = nowT * 4.5 + si * 2.094;
            ctx.globalAlpha = 0.55 + 0.4 * Math.sin(nowT * 8 + si);
            ctx.beginPath(); ctx.arc(rp2.x + Math.cos(sa) * 26, rp2.y + Math.sin(sa) * 16 - 10, 2.6, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      if (screenFlash > 0.01) {
        screenFlash = Math.max(0, screenFlash - dt * 2.4);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fg = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.15, w * 0.5, h * 0.45, Math.max(w, h) * 0.7);
        fg.addColorStop(0, 'rgba(255, 240, 170, 0)');
        fg.addColorStop(1, 'rgba(255, 224, 110, ' + (screenFlash * 0.42).toFixed(2) + ')');
        ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      if (shardShower) {
        shardShower.stepAndDraw(ctx, dt, w, h);
      }

      // 7) OP・幕間・グランドエンディング演出（専用立ち絵シアター）＆ずかんモード
      if (cutsceneState && cutsceneState.beat && typeof window !== 'undefined' && window.NeonTsukimoriStory && window.NeonTsukimoriStory.renderCutscene) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        window.NeonTsukimoriStory.renderCutscene(ctx, w, h, cutsceneState, RabbitMod, nowT, saveData);
      } else if (zukanState && zukanState.open && typeof window !== 'undefined' && window.NeonTsukimoriStory && window.NeonTsukimoriStory.renderZukan) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        window.NeonTsukimoriStory.renderZukan(ctx, w, h, zukanState, nowT, saveData);
      }

      ctx.restore();
    }

    return { resize: resize, spawnFromEvents: spawnFromEvents, render: render };
  }

  return { createFX: createFX };
}));
