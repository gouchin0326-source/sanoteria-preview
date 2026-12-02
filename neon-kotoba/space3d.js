(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NeonSpace3D = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // 純粋数学 3D 空間投影エンジン（WebGL/Three.js不要・60fps・HiDPI・奥行ソート＋ヒットテスト完備）
  // 3つの実Z層：手前予測クラスター（z≈1.05）／中層10行チルト立体リング（z≈1.42〜2.12）／奥の言葉星雲（z≈2.7〜3.8）

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // 3D点 (x, y, z) をカメラ姿勢 (yaw, pitch, camZ) で2D画面座標へ透視投影
  function projectPoint(p, cam, vw, vh) {
    var dx = p.x - cam.x;
    var dy = p.y - cam.y;
    var dz = p.z - cam.z;

    // Yaw (Y軸回転)
    var cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    var rx = dx * cy - dz * sy;
    var rz1 = dx * sy + dz * cy;

    // Pitch (X軸回転)
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var ry = dy * cp - rz1 * sp;
    var rz = dy * sp + rz1 * cp;

    var depth = Math.max(0.28, rz);
    var focal = Math.min(vw, vh) * (vw < vh ? 0.92 : 1.06);
    var scale = focal / depth;
    return {
      sx: vw * 0.5 + rx * scale,
      sy: vh * 0.48 + ry * scale,
      scale: scale,
      depth: depth,
      visible: rz > 0.25
    };
  }

  // 10行の3D円環（手前5個が近く大きく、奥5個が奥へ傾く本物の3Dチルトリング）
  function rowRingPos(index, ringAngleOffset) {
    // 0..4（あ〜な）を手前下弧、5..9（は〜わ）を奥上弧へ配置し、回転オフセットも反映
    var isFront = index < 5;
    var slot = isFront ? index : (index - 5);
    var t = (slot - 2) / 2.25; // -0.89 .. +0.89
    var baseAng = isFront ? (Math.PI * 0.5 + t * 1.12) : (-Math.PI * 0.5 - t * 1.12);
    var ang = baseAng + (ringAngleOffset || 0);
    var radX = 1.08;
    var radZ = 0.48;
    return {
      x: Math.cos(ang) * radX,
      y: 0.44 + Math.sin(ang) * 0.24,
      z: 1.76 - Math.sin(ang) * radZ
    };
  }

  // 手前Z層（候補6語／2語連鎖）の3D曲面アーク座標
  function frontArcPos(index, count) {
    var cols = Math.min(3, Math.max(1, count));
    var row = Math.floor(index / 3);
    var col = index % 3;
    var rowCount = row === 0 ? Math.min(3, count) : Math.max(1, count - 3);
    var cx = rowCount === 1 ? 0 : (col - (rowCount - 1) * 0.5);
    var spreadX = rowCount === 2 ? 0.54 : 0.62;
    var x = cx * spreadX;
    var y = (count <= 3 ? -0.34 : (row === 0 ? -0.52 : -0.15));
    // 中央ほどわずかに手前、端ほど曲面で奥へ
    var z = 1.10 + (x * x) * 0.22 + row * 0.05;
    return { x: x, y: y, z: z };
  }

  function createSpace(canvas, rows) {
    var ctx = canvas.getContext('2d');
    var vw = 800, vh = 560, dpr = 1;

    var cam = { x: 0, y: 0.02, z: -0.22, baseZ: -0.22, targetBaseZ: -0.22, yaw: 0, pitch: 0.06, targetYaw: 0, targetPitch: 0.06, targetX: 0, targetY: 0.02, warpZ: 0 };
    var ringAngle = 0;
    var ringAngleTarget = 0;
    var axisState = { x: 0, y: 0, z: 0, showHud: false };

    // 3Dノード群（ばね補間で奥から手前へ滑らかに飛んでくる）
    var rowNodes = rows.map(function (r, i) {
      var p = rowRingPos(i, 0);
      return { kind: 'row', id: r.key, row: r, index: i, x: p.x, y: p.y, z: p.z, pulse: 0, swept: false, hover: false };
    });
    var candNodes = []; // { kind: 'cand'|'chain'|'custom', id, label, sub, tone, rank, x,y,z, tx,ty,tz, alpha, hover, data }
    var nebulaNodes = []; // 奥Z層に漂う辞書の言葉たち
    var particles = [];   // 発話・通過時の3D光粒子
    var shockwaves = [];  // 3D波紋リング
    var laserNodes = [];  // 1筆スワイプの3Dレーザー経路（ノード参照）
    var laserTip = null;  // { sx, sy }
    var flickOrb = null;  // { rowNode, dirIdx, openProgress }
    var hoveredNode = null;
    var projectedHitList = []; // 手前→奥の順でヒットテストする描画済み配列
    var timeSec = 0;

    // 背景スターフィールド（奥行きトンネル粒子）
    var stars = [];
    for (var s = 0; s < 56; s++) {
      var a = (s * 2.39996);
      var r = 0.75 + (s % 7) * 0.32;
      stars.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.72, z: 0.9 + (s / 56) * 3.8, size: 1 + (s % 3) * 0.7 });
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      vw = Math.max(300, Math.round(rect.width));
      vh = Math.max(320, Math.round(rect.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
    }

    function setNebulaWords(words) {
      nebulaNodes = words.slice(0, 18).map(function (w, i) {
        var ang = (i / 18) * Math.PI * 2;
        var rad = 1.05 + (i % 3) * 0.42;
        return {
          id: w.id,
          label: w.label,
          baseAng: ang,
          rad: rad,
          yOff: ((i % 5) - 2) * 0.30 - 0.1,
          z: 2.85 + (i % 4) * 0.35
        };
      });
    }

    // 候補を奥から手前Z層へワープ飛来させる
    function setCandidates(items, isChain) {
      var prevById = {};
      candNodes.forEach(function (n) { prevById[n.id] = n; });
      candNodes = items.map(function (it, idx) {
        var tp = frontArcPos(idx, items.length);
        var prev = prevById[it.id];
        return {
          kind: it.kind,
          id: it.id,
          label: it.label,
          sub: it.sub || '',
          tone: it.tone || 'normal',
          rank: idx,
          isChain: !!isChain,
          data: it.data,
          // 新規出現は奥（z=2.95）から手前（z≈1.10）へ一気に飛び出してくる！
          x: prev ? prev.x : tp.x * 1.45,
          y: prev ? prev.y : tp.y - 0.12,
          z: prev ? prev.z : 2.95 + idx * 0.14,
          tx: tp.x,
          ty: tp.y,
          tz: tp.z,
          alpha: prev ? prev.alpha : 0.05,
          hover: false
        };
      });
    }

    function spawnBurst(x, y, z, color, count) {
      var n = count || 18;
      for (var i = 0; i < n; i++) {
        var th = Math.random() * Math.PI * 2;
        var ph = (Math.random() - 0.5) * Math.PI;
        var sp = 0.6 + Math.random() * 1.4;
        particles.push({
          x: x, y: y, z: z,
          vx: Math.cos(th) * Math.cos(ph) * sp,
          vy: Math.sin(ph) * sp,
          vz: Math.sin(th) * Math.cos(ph) * sp * 0.8 - 0.4,
          life: 1, color: color || '#2de1a0'
        });
      }
      shockwaves.push({ x: x, y: y, z: z, r: 0.08, life: 1, color: color || '#2de1a0' });
    }

    function triggerWarp(node, color) {
      cam.warpZ = 0.42;
      if (node) spawnBurst(node.x, node.y, node.z, color || '#2de1a0', 26);
    }

    function pulseRow(rowKey) {
      var rn = rowNodes.find(function (r) { return r.id === rowKey; });
      if (rn) {
        rn.pulse = 1;
        spawnBurst(rn.x, rn.y, rn.z, '#38bdf8', 12);
      }
    }

    function setCameraLook(nx, ny, nz, showHud) {
      var cx = clamp(nx || 0, -1.3, 1.3);
      var cy = clamp(ny || 0, -1.3, 1.3);
      var cz = typeof nz === 'number' && Number.isFinite(nz) ? clamp(nz, -1, 1) : axisState.z;
      cam.targetYaw = clamp(cx * 0.36, -0.44, 0.44);
      cam.targetPitch = clamp(0.06 + cy * 0.24, -0.26, 0.34);
      cam.targetX = clamp(cx * 0.28, -0.34, 0.34);
      cam.targetY = clamp(0.02 + cy * 0.14, -0.18, 0.22);
      // Z軸（顔の前後）：近づくと奥へグッと潜り込み（+0.52）、引くと全体を一望（-0.55）
      cam.targetBaseZ = -0.22 + cz * 0.54;
      ringAngleTarget = -cx * 0.14;
      axisState.x = cx;
      axisState.y = cy;
      axisState.z = cz;
      if (typeof showHud === 'boolean') axisState.showHud = showHud;
    }

    function setSweepState(rowKeys, tipScreen) {
      var set = {};
      rowKeys.forEach(function (k) { set[k] = true; });
      rowNodes.forEach(function (rn) { rn.swept = !!set[rn.id]; });
      laserNodes = rowKeys.map(function (k) { return rowNodes.find(function (r) { return r.id === k; }); }).filter(Boolean);
      laserTip = tipScreen || null;
    }

    function setFlickOrb(rowKey, dirIdx) {
      if (!rowKey) { flickOrb = null; return; }
      var rn = rowNodes.find(function (r) { return r.id === rowKey; });
      if (!rn) { flickOrb = null; return; }
      if (!flickOrb || flickOrb.rowNode !== rn) flickOrb = { rowNode: rn, dirIdx: dirIdx || 0, open: 0 };
      else flickOrb.dirIdx = dirIdx || 0;
    }

    function hitTest(sx, sy) {
      // 手前から順にヒット判定（3D前後関係を完全に反映）
      for (var i = 0; i < projectedHitList.length; i++) {
        var h = projectedHitList[i];
        if (h.shape === 'rect') {
          if (sx >= h.x - h.hw && sx <= h.x + h.hw && sy >= h.y - h.hh && sy <= h.y + h.hh) return h.node;
        } else {
          if (Math.hypot(sx - h.x, sy - h.y) <= h.r) return h.node;
        }
      }
      return null;
    }

    function setHoverNode(node) {
      hoveredNode = node;
      rowNodes.forEach(function (n) { n.hover = (n === node); });
      candNodes.forEach(function (n) { n.hover = (n === node); });
    }

    function getNodeScreenPos(node) {
      if (!node) return null;
      return projectPoint(node, cam, vw, vh);
    }

    function drawRoundedRect(x, y, w, h, r) {
      var rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    function stepAndRender(dtSec) {
      var dt = clamp(dtSec || 0.016, 0.001, 0.05);
      timeSec += dt;

      // カメラ滑らか追従＋実3D奥行き(Z)＋ワープ反動
      var kCam = 1 - Math.exp(-dt * 9);
      cam.yaw = lerp(cam.yaw, cam.targetYaw, kCam);
      cam.pitch = lerp(cam.pitch, cam.targetPitch, kCam);
      cam.x = lerp(cam.x, cam.targetX, kCam);
      cam.y = lerp(cam.y, cam.targetY, kCam);
      cam.baseZ = lerp(cam.baseZ, cam.targetBaseZ, kCam);
      ringAngle = lerp(ringAngle, ringAngleTarget, kCam);
      cam.warpZ *= Math.exp(-dt * 7.5);
      cam.z = cam.baseZ + cam.warpZ;

      // 行リングの微細な呼吸浮遊
      rowNodes.forEach(function (rn) {
        var bp = rowRingPos(rn.index, ringAngle);
        rn.x = bp.x;
        rn.y = bp.y + Math.sin(timeSec * 1.6 + rn.index * 0.7) * 0.014;
        rn.z = bp.z;
        rn.pulse = Math.max(0, rn.pulse - dt * 3.4);
      });

      // 手前候補の3Dばね飛来（奥→手前へズバッと来る！）
      var kFly = 1 - Math.exp(-dt * 12);
      candNodes.forEach(function (cn, i) {
        cn.x = lerp(cn.x, cn.tx, kFly);
        cn.y = lerp(cn.y, cn.ty + Math.sin(timeSec * 2.0 + i * 0.9) * 0.012, kFly);
        cn.z = lerp(cn.z, cn.tz - (cn.hover ? 0.14 : 0), kFly);
        cn.alpha = lerp(cn.alpha, 1, kFly);
      });

      // 粒子・波紋更新
      for (var pi = particles.length - 1; pi >= 0; pi--) {
        var pt = particles[pi];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
        pt.life -= dt * 1.9;
        if (pt.life <= 0) particles.splice(pi, 1);
      }
      for (var si = shockwaves.length - 1; si >= 0; si--) {
        var sw = shockwaves[si];
        sw.r += dt * 1.4;
        sw.life -= dt * 2.2;
        if (sw.life <= 0) shockwaves.splice(si, 1);
      }

      // 描画開始
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, vw, vh);

      // 1) 深い宇宙空間の奥行き背景グラデ
      var bgGrad = ctx.createRadialGradient(vw * 0.5, vh * 0.45, 20, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.75);
      bgGrad.addColorStop(0, '#102438');
      bgGrad.addColorStop(0.55, '#09131d');
      bgGrad.addColorStop(1, '#04080e');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, vw, vh);

      // 2) 3D 遠近トンネルリング＆奥行きグリッド線（脳が1フレームで立体を認識する基準線）
      var ringDepths = [1.3, 1.85, 2.55, 3.35, 4.2];
      ringDepths.forEach(function (rz, idx) {
        var centerP = projectPoint({ x: 0, y: 0.15, z: rz }, cam, vw, vh);
        if (!centerP.visible) return;
        var radX = 1.28 * centerP.scale;
        var radY = 0.72 * centerP.scale;
        ctx.save();
        ctx.strokeStyle = idx === 1 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(56, 189, 248, ' + (0.14 - idx * 0.022).toFixed(3) + ')';
        ctx.lineWidth = idx === 1 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.ellipse(centerP.sx, centerP.sy, radX, radY, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // 遠近ガイド放射線（奥へ吸い込まれる8本の3Dレール）
      ctx.save();
      ctx.strokeStyle = 'rgba(45, 225, 160, 0.09)';
      ctx.lineWidth = 1;
      for (var rl = 0; rl < 8; rl++) {
        var ra = (rl / 8) * Math.PI * 2;
        var pNear = projectPoint({ x: Math.cos(ra) * 1.35, y: 0.15 + Math.sin(ra) * 0.75, z: 1.2 }, cam, vw, vh);
        var pFar = projectPoint({ x: Math.cos(ra) * 1.35, y: 0.15 + Math.sin(ra) * 0.75, z: 4.4 }, cam, vw, vh);
        ctx.beginPath(); ctx.moveTo(pNear.sx, pNear.sy); ctx.lineTo(pFar.sx, pFar.sy); ctx.stroke();
      }
      ctx.restore();

      // 3) 3D 空間ダスト粒子
      stars.forEach(function (st) {
        var zz = st.z - ((timeSec * 0.22) % 3.6);
        if (zz < 0.8) zz += 3.6;
        var pr = projectPoint({ x: st.x, y: st.y, z: zz }, cam, vw, vh);
        if (!pr.visible) return;
        var a = clamp(1 - (pr.depth - 0.8) / 3.8, 0.08, 0.55);
        ctx.fillStyle = 'rgba(148, 226, 255, ' + a.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(pr.sx, pr.sy, st.size * clamp(1.8 / pr.depth, 0.4, 1.8), 0, Math.PI * 2);
        ctx.fill();
      });

      // 4) 奥Z層：言葉星雲（遠くに待機している言葉たち）
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      nebulaNodes.forEach(function (nb) {
        var a = nb.baseAng + timeSec * 0.08;
        var pr = projectPoint({ x: Math.cos(a) * nb.rad, y: nb.yOff, z: nb.z }, cam, vw, vh);
        if (!pr.visible) return;
        var fs = clamp(Math.round(pr.scale * 0.09), 11, 20);
        ctx.font = '700 ' + fs + 'px system-ui, "Hiragino Sans", sans-serif';
        ctx.fillStyle = 'rgba(130, 185, 220, 0.20)';
        ctx.fillText(nb.label, pr.sx, pr.sy);
      });
      ctx.restore();

      // 5) 10行リングの3D軌道ライン（リング同士をつなぐ光輪）
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var stepA = 0; stepA <= 48; stepA++) {
        var ang = (stepA / 48) * Math.PI * 2;
        var rp = projectPoint({ x: Math.cos(ang) * 1.08, y: 0.44 + Math.sin(ang) * 0.24, z: 1.76 - Math.sin(ang) * 0.48 }, cam, vw, vh);
        if (stepA === 0) ctx.moveTo(rp.sx, rp.sy);
        else ctx.lineTo(rp.sx, rp.sy);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // 6) 1筆3Dレーザー光線（通過した行を3D空間で結ぶ）
      if (laserNodes.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 18;
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 6;
        ctx.beginPath();
        laserNodes.forEach(function (ln, idx) {
          var lp = projectPoint(ln, cam, vw, vh);
          if (idx === 0) ctx.moveTo(lp.sx, lp.sy);
          else ctx.lineTo(lp.sx, lp.sy);
        });
        if (laserTip) ctx.lineTo(laserTip.sx, laserTip.sy);
        ctx.stroke();
        ctx.restore();
      }

      // 7) 描画アイテムをすべて投影し、Z深度ソート（奥→手前のペインター法）
      var drawables = [];
      rowNodes.forEach(function (rn) {
        var pr = projectPoint(rn, cam, vw, vh);
        if (pr.visible) drawables.push({ kind: 'row', node: rn, pr: pr, depth: pr.depth });
      });
      candNodes.forEach(function (cn) {
        var pr = projectPoint(cn, cam, vw, vh);
        if (pr.visible) drawables.push({ kind: 'cand', node: cn, pr: pr, depth: pr.depth });
      });
      drawables.sort(function (a, b) { return b.depth - a.depth; }); // 奥から描く

      var hitList = [];

      drawables.forEach(function (d) {
        var pr = d.pr;
        if (d.kind === 'row') {
          var rn = d.node;
          var r = clamp(pr.scale * 0.145, 25, 52) * (1 + rn.pulse * 0.22 + (rn.hover ? 0.10 : 0));
          // 立体オーブのドロップシャドウ＆発光リング
          ctx.save();
          if (rn.hover || rn.swept || rn.pulse > 0.05) {
            ctx.shadowColor = rn.swept ? '#2de1a0' : '#38bdf8';
            ctx.shadowBlur = 22;
          }
          var og = ctx.createRadialGradient(pr.sx - r * 0.28, pr.sy - r * 0.3, r * 0.1, pr.sx, pr.sy, r);
          if (rn.swept) {
            og.addColorStop(0, '#3be8b0'); og.addColorStop(1, '#0d4a3c');
          } else if (rn.hover) {
            og.addColorStop(0, '#2c698d'); og.addColorStop(1, '#10283d');
          } else {
            og.addColorStop(0, '#223d56'); og.addColorStop(1, '#0d1b29');
          }
          ctx.fillStyle = og;
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, r, 0, Math.PI * 2);
          ctx.fill();

          // 3D立体リム（手前ほど明るく、奥ほど落ち着く）
          var depthLight = clamp(1.3 - (pr.depth - 1.2) * 0.45, 0.45, 1.0);
          ctx.lineWidth = rn.hover || rn.swept ? 3 : 2;
          ctx.strokeStyle = rn.swept ? '#2de1a0' : (rn.hover ? '#38bdf8' : 'rgba(110, 195, 245, ' + (0.55 * depthLight).toFixed(2) + ')');
          ctx.stroke();
          ctx.restore();

          // 行ラベル＋フリック小ヒント
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var fs = Math.round(r * 0.72);
          ctx.font = '900 ' + fs + 'px system-ui, "Hiragino Sans", sans-serif';
          ctx.fillStyle = rn.swept ? '#041f16' : '#f4f9ff';
          ctx.fillText(rn.row.label, pr.sx, pr.sy - r * 0.10);

          var hfs = Math.max(9, Math.round(r * 0.27));
          ctx.font = '700 ' + hfs + 'px system-ui, "Hiragino Sans", sans-serif';
          ctx.fillStyle = rn.swept ? '#053324' : 'rgba(160, 200, 228, 0.78)';
          ctx.fillText(rn.row.flicks.slice(1).join(''), pr.sx, pr.sy + r * 0.48);
          ctx.restore();

          hitList.push({ shape: 'circle', x: pr.sx, y: pr.sy, r: r * 1.12, node: rn, depth: pr.depth });
        } else {
          // 手前Z層：ホログラム立体カード（候補＆2語連鎖）
          var cn = d.node;
          var cw = clamp(pr.scale * 0.50, 102, 220) * (cn.hover ? 1.06 : 1);
          var ch = clamp(pr.scale * 0.22, 54, 92) * (cn.hover ? 1.06 : 1);
          var x0 = pr.sx - cw * 0.5;
          var y0 = pr.sy - ch * 0.5;

          ctx.save();
          ctx.globalAlpha = clamp(cn.alpha, 0, 1);

          // 奥へ落ちる立体ビーム（リング中心と結ぶ光の筋）
          var anchor = projectPoint({ x: cn.x * 0.5, y: 0.44, z: 1.76 }, cam, vw, vh);
          ctx.strokeStyle = cn.isChain ? 'rgba(251, 191, 36, 0.18)' : 'rgba(45, 225, 160, 0.16)';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(anchor.sx, anchor.sy); ctx.lineTo(pr.sx, pr.sy + ch * 0.45); ctx.stroke();

          // カード本体（ガラス立体＋ネオン縁）
          var borderCol = cn.isChain ? '#fbbf24' : (cn.kind === 'custom' ? '#38bdf8' : (cn.tone === 'alert' ? '#ff6b6b' : (cn.rank === 0 ? '#2de1a0' : '#4a85a8')));
          if (cn.hover || cn.rank === 0 || cn.isChain) {
            ctx.shadowColor = borderCol;
            ctx.shadowBlur = cn.hover ? 26 : 14;
          }
          var cg = ctx.createLinearGradient(x0, y0, x0, y0 + ch);
          if (cn.isChain) { cg.addColorStop(0, 'rgba(72, 54, 16, 0.94)'); cg.addColorStop(1, 'rgba(38, 28, 9, 0.94)'); }
          else if (cn.tone === 'alert') { cg.addColorStop(0, 'rgba(74, 26, 36, 0.94)'); cg.addColorStop(1, 'rgba(38, 14, 20, 0.94)'); }
          else if (cn.rank === 0) { cg.addColorStop(0, 'rgba(18, 76, 62, 0.94)'); cg.addColorStop(1, 'rgba(11, 44, 37, 0.94)'); }
          else { cg.addColorStop(0, 'rgba(24, 48, 69, 0.92)'); cg.addColorStop(1, 'rgba(14, 28, 42, 0.92)'); }

          drawRoundedRect(x0, y0, cw, ch, 14);
          ctx.fillStyle = cg;
          ctx.fill();
          ctx.lineWidth = (cn.hover || cn.rank === 0) ? 2.8 : 1.8;
          ctx.strokeStyle = borderCol;
          ctx.stroke();
          ctx.restore();

          // カード文字
          ctx.save();
          ctx.globalAlpha = clamp(cn.alpha, 0, 1);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var mfs = clamp(Math.round(ch * 0.36), 15, 25);
          ctx.font = '900 ' + mfs + 'px system-ui, "Hiragino Sans", sans-serif';
          ctx.fillStyle = '#f6fbff';
          ctx.fillText(cn.label, pr.sx, pr.sy - ch * 0.12, cw - 14);

          if (cn.sub) {
            var sfs = clamp(Math.round(ch * 0.18), 10, 13);
            ctx.font = '700 ' + sfs + 'px system-ui, "Hiragino Sans", sans-serif';
            ctx.fillStyle = cn.isChain ? '#fde68a' : '#9cc2dc';
            ctx.fillText(cn.sub, pr.sx, pr.sy + ch * 0.26, cw - 14);
          }
          ctx.restore();

          hitList.push({ shape: 'rect', x: pr.sx, y: pr.sy, hw: cw * 0.52, hh: ch * 0.54, node: cn, depth: pr.depth });
        }
      });

      // ヒットテスト配列は「手前→奥」の順で保持
      hitList.sort(function (a, b) { return a.depth - b.depth; });
      projectedHitList = hitList;

      // 8) 3D 波紋＆光粒子
      shockwaves.forEach(function (sw) {
        var sp = projectPoint(sw, cam, vw, vh);
        if (!sp.visible) return;
        ctx.save();
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = clamp(sw.life * 0.7, 0, 1);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sp.sx, sp.sy, sw.r * sp.scale * 0.35, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
      particles.forEach(function (pt) {
        var pp = projectPoint(pt, cam, vw, vh);
        if (!pp.visible) return;
        ctx.save();
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = clamp(pt.life, 0, 1);
        ctx.beginPath();
        ctx.arc(pp.sx, pp.sy, clamp(pp.scale * 0.015 * pt.life, 1.5, 6), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 9) 3D 5母音サテライト・コンパス（フリック中に対象オーブの周囲へ立体展開）
      if (flickOrb) {
        flickOrb.open = lerp(flickOrb.open, 1, 1 - Math.exp(-dt * 22));
        var fp = projectPoint(flickOrb.rowNode, cam, vw, vh);
        var dist = 56 * flickOrb.open;
        var offs = [[0, 0], [-dist, 0], [0, -dist], [dist, 0], [0, dist]];
        offs.forEach(function (o, i) {
          var on = (i === flickOrb.dirIdx);
          var bx = fp.sx + o[0], by = fp.sy + o[1], br = on ? 26 : 21;
          ctx.save();
          ctx.shadowColor = on ? '#2de1a0' : '#000';
          ctx.shadowBlur = on ? 20 : 8;
          ctx.fillStyle = on ? '#2de1a0' : 'rgba(11, 22, 34, 0.94)';
          ctx.strokeStyle = on ? '#ffffff' : '#38bdf8';
          ctx.lineWidth = on ? 3 : 1.8;
          ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = '900 ' + (on ? 22 : 17) + 'px system-ui, "Hiragino Sans", sans-serif';
          ctx.fillStyle = on ? '#031d14' : '#e6f3ff';
          ctx.fillText(flickOrb.rowNode.row.flicks[i], bx, by);
          ctx.restore();
        });
      }

      // 10) カメラ3軸（X左右 / Y上下 / Z奥行き）ライブインジケータ
      if (axisState.showHud || Math.abs(axisState.z) > 0.04) {
        var hx = vw - 134, hy = 12, hw = 122, hh = 64;
        ctx.save();
        drawRoundedRect(hx, hy, hw, hh, 10);
        ctx.fillStyle = 'rgba(7, 16, 26, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        var axes = [
          { k: 'X', v: clamp(axisState.x, -1, 1), col: '#38bdf8' },
          { k: 'Y', v: clamp(axisState.y, -1, 1), col: '#a78bfa' },
          { k: 'Z', v: clamp(axisState.z, -1, 1), col: '#2de1a0' }
        ];
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        axes.forEach(function (axItem, i) {
          var ry = hy + 15 + i * 17;
          ctx.fillStyle = axItem.col;
          ctx.textAlign = 'left';
          ctx.fillText(axItem.k, hx + 8, ry);
          var bx = hx + 24, bw = 88;
          ctx.fillStyle = 'rgba(255,255,255,0.10)';
          ctx.fillRect(bx, ry - 3, bw, 6);
          var mid = bx + bw * 0.5;
          var len = axItem.v * (bw * 0.5);
          ctx.fillStyle = axItem.col;
          ctx.fillRect(len >= 0 ? mid : mid + len, ry - 3, Math.abs(len), 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(mid - 0.5, ry - 5, 1, 10);
        });
        ctx.restore();
      }

      ctx.restore();
    }

    return {
      resize: resize,
      setNebulaWords: setNebulaWords,
      setCandidates: setCandidates,
      pulseRow: pulseRow,
      triggerWarp: triggerWarp,
      setCameraLook: setCameraLook,
      setSweepState: setSweepState,
      setFlickOrb: setFlickOrb,
      hitTest: hitTest,
      setHoverNode: setHoverNode,
      getNodeScreenPos: getNodeScreenPos,
      stepAndRender: stepAndRender
    };
  }

  return {
    projectPoint: projectPoint,
    rowRingPos: rowRingPos,
    frontArcPos: frontArcPos,
    createSpace: createSpace
  };
}));
