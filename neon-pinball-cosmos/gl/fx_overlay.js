(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonPinballFX = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON PINBALL: COSMOS — 聖域5(SIGNAL)＆聖域6(RESONANCE) 3D投影アーケードFXレイヤー
  // ・最大6球の彗星トレイル、バンパー衝撃波リング＆火花、コンボ電撃アーク、
  //   MULTIBALL/JACKPOTポップ、さらにFACEカメラON時の極小ミラー顔傾きレーダーを描画

  function createFX(canvas) {
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    var w = 640, h = 480, dpr = 1;
    var particles = [];
    var rings = [];
    var arcs = [];
    var pops = [];
    var trails = {}; // ballIndex -> [{x,y}]
    var lastBumperPos = null;

    function resize(cssW, cssH, ratio) {
      dpr = Math.min(ratio || 1, 2);
      w = Math.max(240, Math.round(cssW));
      h = Math.max(200, Math.round(cssH));
      if (canvas) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    }

    function projectTable(tx, ty, tz, cam) {
      if (!cam) return { x: w * 0.5, y: h * 0.5 };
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
        var a = Math.random() * Math.PI * 2;
        var v = (0.28 + Math.random() * 0.9) * spd;
        particles.push({
          x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          age: 0, dur: (0.45 + Math.random() * 0.55) * (life || 0.52),
          col: col, size: 1.8 + Math.random() * 2.8
        });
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
        var sx = p ? p.x : w * 0.5;
        var sy = p ? p.y : h * 0.48;

        if (ev.type === 'bumper') {
          var bc = rgbStr(ev.col || [0.2, 0.95, 1.0]);
          spawnBurst(sx, sy, 22, bc, 280, 0.48);
          spawnRing(sx, sy, 85, bc, 0.38);
          spawnPop(sx, sy - 14, ev.combo >= 3 ? ('CHAIN x' + ev.combo + ' +' + ev.pts) : ('+' + ev.pts), bc, ev.combo >= 5);
          if (ev.combo >= 2 && lastBumperPos) {
            arcs.push({ x0: lastBumperPos.x, y0: lastBumperPos.y, x1: sx, y1: sy, age: 0, dur: 0.22, col: bc });
          }
          lastBumperPos = { x: sx, y: sy };
        } else if (ev.type === 'slingshot') {
          spawnBurst(sx, sy, 16, '#ff52b8', 240, 0.42);
          spawnRing(sx, sy, 68, '#58f4ff', 0.32);
          spawnPop(sx, sy - 10, '+' + ev.pts, '#ff8ad4', false);
        } else if (ev.type === 'target') {
          spawnBurst(sx, sy, 24, '#38ff9c', 300, 0.5);
          spawnRing(sx, sy, 92, '#38ff9c', 0.4);
          spawnPop(sx, sy - 14, 'TARGET ' + (ev.downCount || 1) + '/' + (ev.total || 4) + '!', '#6effb8', true);
        } else if (ev.type === 'vortex_in') {
          spawnRing(sx, sy, 110, '#c864ff', 0.42);
          spawnPop(sx, sy - 14, 'WARP LOCK ' + (ev.nextLock || 1) + '/2!', '#df94ff', true);
        } else if (ev.type === 'flipper_up') {
          var fp = projectTable(ev.side === 'left' ? -5.3 : 3.5, 0.5, 15.2, cam);
          if (fp) spawnRing(fp.x, fp.y, 48, '#62f8ff', 0.24);
        } else if (ev.type === 'hyper_rail') {
          spawnBurst(sx, sy, 28, '#58f8ff', 360, 0.52);
          spawnRing(sx, sy, 120, '#ffe052', 0.42);
          spawnPop(sx, sy - 16, 'HYPER RAIL +' + ev.pts + '!', '#7af8ff', true);
        } else if (ev.type === 'spin_tick') {
          spawnBurst(sx, sy, 6, '#58f4ff', 150, 0.24);
          spawnPop(sx, sy - 10, 'SPIN +' + ev.pts, '#8cfaff', false);
        } else if (ev.type === 'warp_portal') {
          var tp = projectTable(ev.tx, 0.8, ev.tz, cam);
          spawnRing(sx, sy, 110, '#62f8ff', 0.45);
          if (tp) {
            arcs.push({ x0: sx, y0: sy, x1: tp.x, y1: tp.y, age: 0, dur: 0.35, col: '#d870ff' });
            spawnRing(tp.x, tp.y, 130, '#d870ff', 0.48);
            spawnPop(tp.x, tp.y - 16, 'WARP PORTAL!!', '#e69aff', true);
          }
        } else if (ev.type === 'post_save') {
          spawnBurst(sx, sy, 26, '#ffe052', 320, 0.48);
          spawnRing(sx, sy, 100, '#ffe052', 0.4);
          spawnPop(sx, sy - 16, 'SAVE POST!!', '#ffe052', true);
        } else if (ev.type === 'bank_clear') {
          spawnBurst(sx, sy, 48, '#ffe052', 420, 0.78);
          spawnRing(sx, sy, 210, '#ffe052', 0.65);
          spawnPop(w * 0.5, h * 0.38, 'BANK CLEAR +' + ev.pts + '!', '#ffe052', true);
        } else if (ev.type === 'jackpot') {
          spawnBurst(sx, sy, 55, '#ffe052', 440, 0.85);
          spawnBurst(sx, sy, 30, '#c864ff', 320, 0.72);
          spawnRing(sx, sy, 220, '#ffe052', 0.72);
          spawnRing(sx, sy, 150, '#c864ff', 0.55);
          spawnPop(sx, sy - 18, 'JACKPOT +' + ev.pts + '!', '#ffe052', true);
        } else if (ev.type === 'multiball') {
          spawnBurst(w * 0.5, h * 0.42, 70, '#5ef8ff', 480, 0.95);
          spawnBurst(w * 0.5, h * 0.42, 50, '#ff6ec7', 420, 0.9);
          spawnRing(w * 0.5, h * 0.42, 280, '#ffe052', 0.85);
          spawnRing(w * 0.5, h * 0.42, 200, '#5ef8ff', 0.68);
          spawnPop(w * 0.5, h * 0.42, ev.count + '-BALL MULTIBALL!!', '#ffe052', true);
        } else if (ev.type === 'launch') {
          spawnBurst(sx, sy, 20, '#58f4ff', 260, 0.4);
          spawnRing(sx, sy, 80, '#58f4ff', 0.35);
        } else if (ev.type === 'flipper_hit') {
          spawnBurst(sx, sy, 10, '#88faff', 190, 0.28);
        } else if (ev.type === 'ball_saved') {
          spawnRing(w * 0.5, h * 0.62, 140, '#62f8ff', 0.5);
          spawnPop(w * 0.5, h * 0.60, 'BALL SAVED!', '#62f8ff', true);
        } else if (ev.type === 'nudge') {
          spawnPop(w * 0.5, h * 0.55, 'NUDGE!', '#ffd452', false);
        }
      }
    }

    function render(rs, cam, dt, faceVis) {
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      // 1) 最大6球の彗星光トレイル
      var balls = rs.balls || [];
      for (var bi = 0; bi < balls.length; bi++) {
        var bp = projectTable(balls[bi].x, 0.62, balls[bi].z, cam);
        if (!bp) continue;
        if (!trails[bi]) trails[bi] = [];
        trails[bi].push({ x: bp.x, y: bp.y });
        if (trails[bi].length > 10) trails[bi].shift();
        var tr = trails[bi];
        for (var ti = 1; ti < tr.length; ti++) {
          var tf = ti / tr.length;
          ctx.strokeStyle = rs.fever > 0.5 ? ('rgba(255, 224, 90, ' + (tf * 0.65).toFixed(2) + ')')
            : ('rgba(90, 240, 255, ' + (tf * 0.55).toFixed(2) + ')');
          ctx.lineWidth = 1.5 + tf * 7.0;
          ctx.beginPath();
          ctx.moveTo(tr[ti - 1].x, tr[ti - 1].y);
          ctx.lineTo(tr[ti].x, tr[ti].y);
          ctx.stroke();
        }
      }
      for (var key in trails) {
        if (Number(key) >= balls.length) delete trails[key];
      }

      // 2) コンボ電撃アーク
      for (var ai = arcs.length - 1; ai >= 0; ai--) {
        var ar = arcs[ai];
        ar.age += dt;
        if (ar.age >= ar.dur) { arcs.splice(ai, 1); continue; }
        var aa = 1 - ar.age / ar.dur;
        ctx.strokeStyle = ar.col;
        ctx.globalAlpha = aa * 0.9;
        ctx.lineWidth = 2.6 * aa;
        ctx.beginPath();
        ctx.moveTo(ar.x0, ar.y0);
        var mx = (ar.x0 + ar.x1) * 0.5 + (Math.random() - 0.5) * 26;
        var my = (ar.y0 + ar.y1) * 0.5 + (Math.random() - 0.5) * 26;
        ctx.lineTo(mx, my);
        ctx.lineTo(ar.x1, ar.y1);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 3) 膨張ショックウェーブリング
      for (var r = rings.length - 1; r >= 0; r--) {
        var rg = rings[r];
        rg.age += dt;
        if (rg.age >= rg.dur) { rings.splice(r, 1); continue; }
        var t = rg.age / rg.dur;
        ctx.strokeStyle = rg.col;
        ctx.globalAlpha = (1 - t) * (1 - t) * 0.92;
        ctx.lineWidth = 3.6 * (1 - t);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, 8 + rg.maxR * Math.pow(t, 0.65), 0, Math.PI * 2);
        ctx.stroke();
      }

      // 4) 加算スパーク火花
      for (var k = particles.length - 1; k >= 0; k--) {
        var pt = particles[k];
        pt.age += dt;
        if (pt.age >= pt.dur) { particles.splice(k, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.exp(-3.0 * dt);
        pt.vy *= Math.exp(-3.0 * dt);
        var pa = 1 - pt.age / pt.dur;
        ctx.fillStyle = pt.col;
        ctx.globalAlpha = pa;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * pa, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5) フローティング・アーケードポップ
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center';
      for (var m = pops.length - 1; m >= 0; m--) {
        var pop = pops[m];
        pop.age += dt;
        if (pop.age >= pop.dur) { pops.splice(m, 1); continue; }
        var mt = pop.age / pop.dur;
        ctx.globalAlpha = Math.min(1, (1 - mt) * 1.6);
        ctx.font = (pop.big ? '900 18px' : '800 13px') + ' system-ui, sans-serif';
        ctx.fillStyle = pop.col;
        ctx.fillText(pop.text, pop.x, pop.y - mt * 38);
      }

      // 6) ボール待機時のさりげないプランジャー発射ヒント光（右下レーン）
      if (rs.ballInLane) {
        var lp = projectTable(10.62, 0.8, 17.0, cam);
        if (lp) {
          var pulse = 0.55 + 0.45 * Math.sin(rs.time * 7.0);
          ctx.globalAlpha = pulse;
          ctx.strokeStyle = '#62f8ff';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(lp.x, lp.y, 16 + pulse * 8, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 7) FACEカメラON時のみ：左下に極小ミラー顔レーダー＆左右傾き・上下ギミック表示
      if (faceVis && faceVis.on) {
        var pipR = 34;
        var pipX = 16 + pipR;
        var pipY = h - 24 - pipR;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalAlpha = 0.72;
        if (faceVis.videoEl && faceVis.videoEl.readyState >= 2) {
          ctx.translate(pipX + pipR, pipY - pipR);
          ctx.scale(-1, 1);
          ctx.drawImage(faceVis.videoEl, 0, 0, pipR * 2, pipR * 2);
        } else {
          ctx.fillStyle = 'rgba(8, 18, 36, 0.7)';
          ctx.fillRect(pipX - pipR, pipY - pipR, pipR * 2, pipR * 2);
        }
        ctx.restore();

        var tilt = faceVis.tilt || 0;
        var blinkGlow = faceVis.blinkFlash || 0;
        ctx.globalAlpha = 0.94;
        ctx.strokeStyle = blinkGlow > 0.1 || faceVis.savePost ? '#ffe052' : (faceVis.left || faceVis.right ? '#62f8ff' : 'rgba(120,235,255,0.6)');
        ctx.lineWidth = blinkGlow > 0.1 ? 4.0 : 2.4;
        ctx.beginPath();
        ctx.arc(pipX, pipY, pipR + blinkGlow * 4, 0, Math.PI * 2);
        ctx.stroke();

        // 反応ラベル（BLINK! / SAVE POST! / GRAV ◀ / GRAV ▶）
        var badge = blinkGlow > 0.1 ? 'BLINK!' : (faceVis.savePost ? 'SAVE POST!' : (tilt < -0.15 ? 'GRAV ◀' : (tilt > 0.15 ? 'GRAV ▶' : '')));
        if (badge) {
          ctx.fillStyle = (blinkGlow > 0.1 || faceVis.savePost) ? '#ffe052' : '#7ef8ff';
          ctx.font = '900 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(badge, pipX, pipY - pipR - 7);
        }

        var barY = pipY + pipR + 9;
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(pipX - 32, barY - 2, 64, 4);
        var dotX = pipX + Math.max(-1, Math.min(1, tilt)) * 30;
        ctx.fillStyle = (faceVis.left || faceVis.right) ? '#ffe052' : '#68f8ff';
        ctx.beginPath();
        ctx.arc(dotX, barY, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    return { resize: resize, spawnFromEvents: spawnFromEvents, render: render };
  }

  return { createFX: createFX };
}));
