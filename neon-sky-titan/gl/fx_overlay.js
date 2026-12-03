(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSkyTitanFX = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // NEON SKY: TITAN — 聖域5(SIGNAL)＆聖域6(RESONANCE) ダイエジェティックFXオーバーレイ
  // ・WebGL2レイマーチ負荷ゼロのまま、3D投影ロックオン・光刃ビーム・爆発火花・衝撃波リング・超音速スピードラインを描画

  function createFX(canvas) {
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    var w = 640, h = 480, dpr = 1;
    var particles = [];
    var rings = [];
    var beams = [];
    var pops = [];
    var handTrail = [];
    var speedLines = [];
    for (var i = 0; i < 26; i++) {
      speedLines.push({
        ang: (i / 26) * Math.PI * 2 + Math.random() * 0.18,
        r: 0.32 + Math.random() * 0.55,
        spd: 0.9 + Math.random() * 1.4,
        len: 0.08 + Math.random() * 0.14
      });
    }

    function resize(cssW, cssH, ratio) {
      dpr = Math.min(ratio || 1, 2);
      w = Math.max(240, Math.round(cssW));
      h = Math.max(200, Math.round(cssH));
      if (canvas) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    }

    function getCamBasis(rs) {
      var yaw = rs.yaw || 0, pitch = rs.pitch || 0, roll = rs.roll || 0;
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      var fx = sy * cp, fy = sp, fz = cy * cp;
      var rx0 = cy, ry0 = 0, rz0 = -sy, ux0 = -sy * sp, uy0 = cp, uz0 = -cy * sp;
      var cr = Math.cos(roll), sr = Math.sin(roll);
      return {
        cx: rs.x || 0, cy: rs.y || 6, cz: rs.z || 0,
        fov: rs.fov || 1.18,
        fx: fx, fy: fy, fz: fz,
        rx: rx0 * cr + ux0 * sr, ry: ry0 * cr + uy0 * sr, rz: rz0 * cr + uz0 * sr,
        ux: ux0 * cr - rx0 * sr, uy: uy0 * cr - ry0 * sr, uz: uz0 * cr - rz0 * sr
      };
    }

    function project3D(wx, wy, wz, cam) {
      var dx = wx - cam.cx, dy = wy - cam.cy, dz = wz - cam.cz;
      var z = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      if (z <= 0.8) return null;
      var x = dx * cam.rx + dy * cam.ry + dz * cam.rz;
      var y = dx * cam.ux + dy * cam.uy + dz * cam.uz;
      var scale = (cam.fov / z) * h;
      return { x: w * 0.5 + x * scale, y: h * 0.5 - y * scale, z: z, s: scale };
    }

    function spawnBurst(sx, sy, count, col, spd, life) {
      for (var i = 0; i < count; i++) {
        var a = Math.random() * Math.PI * 2;
        var v = (0.3 + Math.random() * 0.9) * spd;
        particles.push({
          x: sx, y: sy,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          age: 0, dur: (0.45 + Math.random() * 0.55) * (life || 0.55),
          col: col, size: 1.6 + Math.random() * 2.8
        });
      }
      if (particles.length > 220) particles.splice(0, particles.length - 220);
    }

    function spawnRing(sx, sy, maxR, col, dur) {
      rings.push({ x: sx, y: sy, age: 0, dur: dur || 0.45, maxR: maxR, col: col });
      if (rings.length > 16) rings.shift();
    }

    function spawnPop(sx, sy, text, col, big) {
      pops.push({ x: sx, y: sy, text: text, col: col || '#7af3ff', age: 0, dur: big ? 1.05 : 0.78, big: !!big });
      if (pops.length > 12) pops.shift();
    }

    function spawnFromEvents(evs, rs) {
      if (!ctx || !evs || !evs.length) return;
      var cam = getCamBasis(rs);
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i];
        var p = (typeof ev.wx === 'number') ? project3D(ev.wx, ev.wy, ev.wz, cam) : null;
        var sx = p ? p.x : w * 0.5;
        var sy = p ? p.y : h * 0.46;

        if (ev.type === 'shot') {
          beams.push({ tx: sx, ty: sy, age: 0, dur: 0.11, col: ev.overclock ? '#ffd85c' : '#3bf4ff', thick: ev.overclock ? 3.2 : 2.2, triple: !!ev.overclock });
        } else if (ev.type === 'charge_blast') {
          beams.push({ tx: sx, ty: sy, age: 0, dur: 0.32, col: '#9efcff', thick: 12.0, charge: true });
          spawnRing(sx, sy, 140, '#72f8ff', 0.48);
          spawnBurst(sx, sy, 26, '#72f8ff', 320, 0.55);
        } else if (ev.type === 'hit') {
          spawnBurst(sx, sy, 7, '#ff7bc8', 170, 0.32);
        } else if (ev.type === 'drone_down') {
          var dCol = ev.ace ? '#ffd84a' : '#ff5cb8';
          spawnBurst(sx, sy, ev.ace ? 34 : 22, dCol, ev.ace ? 360 : 270, 0.6);
          spawnRing(sx, sy, ev.ace ? 120 : 82, dCol, 0.42);
          spawnPop(sx, sy - 16, ev.combo >= 2 ? ('CHAIN x' + ev.combo + '!') : ('+' + (ev.pts || 300)), ev.ace ? '#ffe066' : '#80f8ff', ev.combo >= 4 || ev.ace);
        } else if (ev.type === 'boss_hit') {
          spawnBurst(sx, sy, ev.critical ? 24 : 11, ev.flank ? '#ffd84a' : '#5ef4ff', 260, 0.45);
          if (ev.flank) spawnPop(sx, sy - 20, 'FLANK 2x!', '#ffe066', true);
          else if (ev.critical) spawnPop(sx, sy - 20, 'CRITICAL!', '#7af8ff', true);
        } else if (ev.type === 'boss_down') {
          spawnBurst(sx, sy, 85, '#ffe066', 480, 1.1);
          spawnBurst(sx, sy, 45, '#58f6ff', 360, 0.95);
          spawnRing(sx, sy, 260, '#ffe066', 0.85);
          spawnRing(sx, sy, 190, '#62f8ff', 0.65);
          spawnRing(sx, sy, 320, '#ff6ec7', 1.05);
        } else if (ev.type === 'barrel_roll') {
          spawnPop(w * 0.5, h * 0.64, rs.isOrbital ? 'ORBITAL DASH!' : 'ROLL!', '#62f6ff', false);
        } else if (ev.type === 'mach_boost') {
          spawnRing(w * 0.5, h * 0.5, Math.min(w, h) * 0.52, '#58f2ff', 0.42);
          spawnPop(w * 0.5, h * 0.60, 'MACH BOOST!', '#64f8ff', true);
        } else if (ev.type === 'graze') {
          spawnBurst(w * 0.5, h * 0.54, 12, '#ffe066', 240, 0.35);
          spawnPop(w * 0.5, h * 0.56, 'GRAZE +BOOST!', '#ffe066', false);
        } else if (ev.type === 'dodge') {
          spawnPop(w * 0.5, h * 0.54, 'JUST DODGE!', '#68f8ff', true);
        } else if (ev.type === 'parry') {
          spawnRing(w * 0.5, h * 0.5, 160, '#5ef4ff', 0.45);
          spawnBurst(w * 0.5, h * 0.5, 22, '#7efaff', 310, 0.48);
          spawnPop(w * 0.5, h * 0.52, 'COUNTER PARRY!', '#7efaff', true);
        } else if (ev.type === 'powerup') {
          spawnRing(w * 0.5, h * 0.5, 220, '#ffd84a', 0.58);
          spawnBurst(w * 0.5, h * 0.5, 32, '#ffd84a', 340, 0.65);
        }
      }
    }

    function render(rs, dt, handVis) {
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      var cx = w * 0.5, cy = h * 0.5;
      var maxR = Math.hypot(cx, cy);
      var boost = rs.boost || 0;
      var oc = rs.overclock || 0;

      // 1) 超音速スピードライン（ブースト・オーバクロック・オービタル加速で炸裂！）
      var lineAlpha = 0.14 + boost * 0.52 + oc * 0.18;
      ctx.lineWidth = 1.4 + boost * 1.4;
      for (var i = 0; i < speedLines.length; i++) {
        var sl = speedLines[i];
        sl.r += dt * sl.spd * (0.55 + boost * 2.2 + oc * 0.6);
        if (sl.r > 1.15) sl.r = 0.28 + Math.random() * 0.16;
        var r0 = sl.r * maxR;
        var r1 = (sl.r + sl.len * (0.6 + boost * 1.5)) * maxR;
        ctx.strokeStyle = oc > 0.5 ? ('rgba(255, 218, 92, ' + (lineAlpha * 0.7).toFixed(2) + ')')
          : ('rgba(120, 238, 255, ' + (lineAlpha * 0.7).toFixed(2) + ')');
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(sl.ang) * r0, cy + Math.sin(sl.ang) * r0);
        ctx.lineTo(cx + Math.cos(sl.ang) * r1, cy + Math.sin(sl.ang) * r1);
        ctx.stroke();
      }

      // 2) 両翼レーザー光刃＆チャージプラズマ砲
      for (var b = beams.length - 1; b >= 0; b--) {
        var bm = beams[b];
        bm.age += dt;
        if (bm.age >= bm.dur) { beams.splice(b, 1); continue; }
        var a = 1 - bm.age / bm.dur;
        ctx.strokeStyle = bm.col;
        ctx.globalAlpha = a * (bm.charge ? 0.92 : 0.72);
        ctx.lineWidth = bm.thick * (0.6 + a * 0.7);
        var origins = bm.charge ? [[cx, h * 0.96]] : bm.triple ? [[w * 0.18, h * 0.92], [cx, h * 0.96], [w * 0.82, h * 0.92]] : [[w * 0.22, h * 0.92], [w * 0.78, h * 0.92]];
        for (var oi = 0; oi < origins.length; oi++) {
          ctx.beginPath();
          ctx.moveTo(origins[oi][0], origins[oi][1]);
          ctx.lineTo(bm.tx, bm.ty);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // 3) 3D投影ロックオン照準＆360°全方位オービタルコンパス弧
      var cam = getCamBasis(rs);
      if (rs.lockedTarget) {
        var lp = project3D(rs.lockedTarget.x, rs.lockedTarget.y, rs.lockedTarget.z, cam);
        if (lp && lp.x > -40 && lp.x < w + 40 && lp.y > -40 && lp.y < h + 40) {
          var rad = rs.lockedTarget.isBoss ? 34 : 20;
          var danger = rs.lockedTarget.telegraph > 0.15;
          var flank = !!rs.isFlanking;
          var rCol = danger ? '#ff3858' : flank ? '#ffe052' : oc > 0.5 ? '#ffd452' : '#4cf4ff';
          ctx.save();
          ctx.translate(lp.x, lp.y);
          ctx.rotate(rs.time * (danger ? 4.2 : 1.8));
          ctx.strokeStyle = rCol;
          ctx.lineWidth = danger ? 2.6 : 1.8;
          ctx.globalAlpha = 0.85;
          ctx.strokeRect(-rad * 0.7, -rad * 0.7, rad * 1.4, rad * 1.4);
          if (oc > 0.5 || flank) {
            ctx.rotate(-rs.time * 3.4);
            ctx.beginPath();
            ctx.arc(0, 0, rad * 1.15, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();

          if (flank) {
            ctx.fillStyle = '#ffe052';
            ctx.font = '800 11px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('FLANK 2x', lp.x, lp.y - rad - 8);
          } else if (danger) {
            ctx.fillStyle = '#ff4466';
            ctx.font = '800 11px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('EVADE!', lp.x, lp.y - rad - 8);
          }
        }
      }

      // チャージゲージ弧（長押し／グー溜め中のみ出現）
      if (rs.chargeLevel > 0.08) {
        ctx.strokeStyle = '#7af8ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 42, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * rs.chargeLevel);
        ctx.stroke();
      }

      // 360°オービタル・コンパス弧（ボス戦中のみ画面下部にさりげなく表示）
      if (rs.isOrbital) {
        var cY = h - 34;
        ctx.strokeStyle = rs.isFlanking ? 'rgba(255, 224, 82, 0.7)' : 'rgba(110, 235, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cY + 26, 46, Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();
        var pipA = Math.PI * 1.5 + Math.sin(rs.orbitAngle || 0) * 0.55;
        ctx.fillStyle = rs.isFlanking ? '#ffe052' : '#7ef8ff';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(pipA) * 46, cY + 26 + Math.sin(pipA) * 46, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4) 膨張ショックウェーブリング
      for (var r = rings.length - 1; r >= 0; r--) {
        var rg = rings[r];
        rg.age += dt;
        if (rg.age >= rg.dur) { rings.splice(r, 1); continue; }
        var t = rg.age / rg.dur;
        ctx.strokeStyle = rg.col;
        ctx.globalAlpha = (1 - t) * (1 - t) * 0.9;
        ctx.lineWidth = 3.6 * (1 - t);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, 10 + rg.maxR * Math.pow(t, 0.65), 0, Math.PI * 2);
        ctx.stroke();
      }

      // 5) 加算パーティクル爆発火花
      for (var k = particles.length - 1; k >= 0; k--) {
        var pt = particles[k];
        pt.age += dt;
        if (pt.age >= pt.dur) { particles.splice(k, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.exp(-2.8 * dt);
        pt.vy *= Math.exp(-2.8 * dt);
        var pa = 1 - pt.age / pt.dur;
        ctx.fillStyle = pt.col;
        ctx.globalAlpha = pa;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * pa, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6) ダイエジェティック・マイクロポップ（CHAIN / FLANK 2x / GRAZE / PARRY）
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center';
      for (var m = pops.length - 1; m >= 0; m--) {
        var pop = pops[m];
        pop.age += dt;
        if (pop.age >= pop.dur) { pops.splice(m, 1); continue; }
        var mt = pop.age / pop.dur;
        ctx.globalAlpha = Math.min(1, (1 - mt) * 1.6);
        ctx.font = (pop.big ? '900 15px' : '800 12px') + ' system-ui, sans-serif';
        ctx.fillStyle = pop.col;
        ctx.fillText(pop.text, pop.x, pop.y - mt * 34);
      }

      // 7) HANDカメラON時のみ：手の位置が一目で分かる光オーラカーソル＆極小ミラー円形レーダー
      if (handVis && handVis.on) {
        var hx = w * (0.5 + (handVis.x || 0) * 0.44);
        var hy = h * (0.5 - (handVis.y || 0) * 0.38);
        var hConf = handVis.conf || 0;
        handTrail.push({ x: hx, y: hy });
        if (handTrail.length > 10) handTrail.shift();

        ctx.globalCompositeOperation = 'lighter';
        if (handTrail.length > 1) {
          for (var ti = 1; ti < handTrail.length; ti++) {
            var tf = ti / handTrail.length;
            ctx.strokeStyle = hConf > 0.25 ? 'rgba(90, 245, 255, ' + (tf * 0.55).toFixed(2) + ')' : 'rgba(255, 255, 255, ' + (tf * 0.2).toFixed(2) + ')';
            ctx.lineWidth = 2.0 + tf * 6.0;
            ctx.beginPath();
            ctx.moveTo(handTrail[ti - 1].x, handTrail[ti - 1].y);
            ctx.lineTo(handTrail[ti].x, handTrail[ti].y);
            ctx.stroke();
          }
        }
        var orbR = 14 + hConf * 10 + (handVis.depthZ > 0.2 ? handVis.depthZ * 10 : 0);
        ctx.globalAlpha = hConf > 0.2 ? 0.92 : 0.42;
        ctx.strokeStyle = hConf > 0.2 ? '#68f8ff' : '#94b8d0';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(hx, hy, orbR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = hConf > 0.2 ? '#b8fcff' : '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // 左下の極小円形ミラーレーダー（76px・半透明・手が認識されていることが0.5秒で直感的に分かる）
        var pipR = 38;
        var pipX = 16 + pipR;
        var pipY = h - 22 - pipR;
        ctx.globalCompositeOperation = 'source-over';
        ctx.save();
        ctx.beginPath();
        ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalAlpha = 0.68;
        if (handVis.videoEl && handVis.videoEl.readyState >= 2) {
          ctx.translate(pipX + pipR, pipY - pipR);
          ctx.scale(-1, 1); // 自撮りミラー表示
          ctx.drawImage(handVis.videoEl, 0, 0, pipR * 2, pipR * 2);
        } else {
          ctx.fillStyle = 'rgba(8, 18, 36, 0.7)';
          ctx.fillRect(pipX - pipR, pipY - pipR, pipR * 2, pipR * 2);
        }
        ctx.restore();

        // レーダー枠＋認識中の手の光点
        ctx.globalAlpha = 0.88;
        ctx.strokeStyle = hConf > 0.2 ? '#5ef6ff' : 'rgba(255,255,255,0.38)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
        ctx.stroke();
        if (hConf > 0.15) {
          var dxP = pipX + (handVis.x || 0) * (pipR * 0.78);
          var dyP = pipY - (handVis.y || 0) * (pipR * 0.78);
          ctx.fillStyle = '#72faff';
          ctx.beginPath();
          ctx.arc(dxP, dyP, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        handTrail.length = 0;
      }

      ctx.restore();
    }

    return { resize: resize, spawnFromEvents: spawnFromEvents, render: render };
  }

  return { createFX: createFX };
}));
