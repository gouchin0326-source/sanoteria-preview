(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MiraiaWonderWorlds = factory();
}(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  // WebGL2 92歩レイマーチング絶景 × 10軸マイクロ顔筋共鳴 3Dカメラ＆ゲート制御エンジン
  // 全5つの不思議の絶景（桜鏡渓谷 / オーロラ雲海 / 珊瑚ラグーン / 黄金夕焼け渓谷 / 氷晶フィヨルド）
  // 動画視聴姿勢のまま「オート滑空＋微細顔パララックス＆表情共鳴」で1分間ほっこり体験。

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var WORLDS = [
    {
      id: 'mirror_sakura', idx: 0, icon: '🌸', title: '鏡湖と桜雲の不思議渓谷', moodTag: 'ほっこり・春の鏡',
      desc: '夕焼けの桜雲と遠景の雪山を映す鏡湖。ふっとほほえむと桜と黄金の光が渓谷いっぱいに広がります。',
      gestureHint: 'そのまま眺めるだけで滑空 · ほほえみで黄金の光 · まばたきで門が響く',
      lupiHint: '鏡湖と桜の空だよ。動画を見るように、楽な姿勢で眺めてみてね。',
      accent: '#f9a8d4', dropColor: '#fbcfe8', baseFreq: 130.81, baseSpeed: 18.5
    },
    {
      id: 'aurora_sea', idx: 1, icon: '🌌', title: 'オーロラの雲海と星屑の空', moodTag: 'まったり・癒やし',
      desc: '揺らめくオーロラカーテンと満天の星の下、果てしない雲海をゆったり漂う癒やしの世界。',
      gestureHint: '首をそっと傾けると雲海がうねる · ほほえみでオーロラがバラ色に',
      lupiHint: '今日もおつかれさま。肩の力をぬいて、オーロラの雲海を漂おう。',
      accent: '#34d399', dropColor: '#6ee7b7', baseFreq: 110.0, baseSpeed: 16.5
    },
    {
      id: 'crystal_lagoon', idx: 2, icon: '🌊', title: '珊瑚の月光ラグーン', moodTag: 'さわやか・深呼吸',
      desc: '透きとおる南国の珊瑚礁と光る水面を滑空。ふーっと息を吐くと光のしぶきが舞い上がります。',
      gestureHint: '微かな顔動きで水面を旋回 · 近づくと遠近ズーム · まばたきで水琴音',
      lupiHint: '透きとおる青い海だよ。ゆっくり深呼吸しながら飛んでみよう。',
      accent: '#38bdf8', dropColor: '#7dd3fc', baseFreq: 123.47, baseSpeed: 19.0
    },
    {
      id: 'clockwork_canyon', idx: 3, icon: '🌇', title: '黄金の夕焼け渓谷と懐中時計', moodTag: 'ふしぎ・わくわく',
      desc: '紅紫と黄金のマジックアワー渓谷に浮かぶ不思議の国の光の門。まばたきで時計の回転が巻き戻ります。',
      gestureHint: '首かしげで渓谷を旋回 · まばたきで時計が逆回転 · 近づくと超音速ワープ',
      lupiHint: '不思議の国の夕焼け渓谷！黄金の門をくぐるたびに和音が鳴るよ！',
      accent: '#fbbf24', dropColor: '#fde68a', baseFreq: 146.83, baseSpeed: 21.5
    },
    {
      id: 'starlight_fjord', idx: 4, icon: '❄️', title: '氷晶の星宮フィヨルド', moodTag: 'すっきり・浄化',
      desc: '鏡のように澄んだ北欧フィヨルドと光る氷山群。まばたきやため息で氷晶がキラキラと共鳴します。',
      gestureHint: '近づくと氷晶が強く輝く · まばたき/口開きで光のフラッシュ浄化',
      lupiHint: '透きとおる氷の鏡だよ。もやもやも全部、澄んだ光に溶かそうね。',
      accent: '#93c5fd', dropColor: '#bfdbfe', baseFreq: 164.81, baseSpeed: 19.5
    }
  ];

  // シェーダー側 valleyCenter(z) と完全一致する渓谷中心カーブ
  function valleyCenter(wid, z) {
    if (wid === 0) return Math.sin(z * 0.021) * 19.0 + Math.sin(z * 0.010) * 9.0;
    if (wid === 1) return Math.sin(z * 0.020) * 18.0;
    if (wid === 2) return Math.sin(z * 0.022) * 23.0 + Math.cos(z * 0.009) * 10.0;
    if (wid === 3) return Math.sin(z * 0.030) * 21.0 + Math.sin(z * 0.014) * 9.0;
    return Math.sin(z * 0.025) * 20.0 + Math.sin(z * 0.011) * 10.0;
  }

  function pickWorldForMood(face, discoveredMap) {
    var f = face || {}, disc = discoveredMap || {};
    var unseen = WORLDS.filter(function (w) { return !disc[w.id]; });
    if ((f.frown || 0) > 0.38) return WORLDS[4];
    if (f.eyesClosed && !disc.aurora_sea) return WORLDS[1];
    if ((f.smile || 0) > 0.42 && !disc.mirror_sakura) return WORLDS[0];
    if ((f.browUp || 0) > 0.38 && !disc.clockwork_canyon) return WORLDS[3];
    if (unseen.length > 0) return unseen[0];
    if ((f.smile || 0) > 0.36) return WORLDS[0];
    if ((f.calm || 0) > 0.65) return Math.random() > 0.5 ? WORLDS[1] : WORLDS[2];
    return WORLDS[Math.floor(Math.random() * WORLDS.length)];
  }

  function createRunner() {
    var world = WORLDS[0];
    var autoGlide = true;
    var duration = 60, elapsed = 0, timeLeft = 60, finished = false;

    // 3D Flight Camera State (WebGL2 uniform inputs)
    var camX = 0, camY = 9.5, camZ = 0;
    var yaw = 0, pitch = -0.04, roll = 0, fov = 62;
    var speed = 18.5, boost = 0, pulse = 0, flash = 0, smileSmooth = 0;
    var smileCd = 0, jawCd = 0;

    var passed = 0, blooms = 0, ripplesCount = 0, bubblesCount = 0;
    var gates = [];
    var gateVecs = new Float32Array(24);
    var gateStates = new Float32Array(6);

    function spawnGate(z) {
      var vc = valleyCenter(world.idx, z);
      return {
        x: vc + (Math.random() - 0.5) * 7.5,
        y: 6.2 + Math.random() * 6.5,
        z: z,
        r: 4.3,
        passed: 0
      };
    }

    function initWorld(worldObj, durSec) {
      world = worldObj || WORLDS[0];
      duration = typeof durSec === 'number' && durSec > 5 ? durSec : 60;
      elapsed = 0; timeLeft = duration; finished = false;
      camZ = 0; camX = valleyCenter(world.idx, 0); camY = 9.2;
      yaw = 0; pitch = -0.04; roll = 0; fov = 62;
      speed = world.baseSpeed || 18.5;
      boost = 0; pulse = 0; flash = 0.35; smileSmooth = 0;
      smileCd = 0; jawCd = 0;
      passed = 0; blooms = 0; ripplesCount = 0; bubblesCount = 0;

      gates = [];
      for (var i = 0; i < 6; i++) gates.push(spawnGate(32 + i * 32));
    }

    function triggerBoost(audio) {
      boost = 1.0; flash = Math.max(flash, 0.5);
      if (audio && audio.tone) audio.tone(240, 0.34, 'triangle', 0.16, 660);
    }

    function onGentleGesture(kind, face, b, audio) {
      if (finished) return;
      if (kind === 'blink' || kind === 'wink') {
        ripplesCount++;
        pulse = 1.0;
        flash = Math.max(flash, 0.55);
        if (audio && audio.playRipple) audio.playRipple(ripplesCount);
      } else if (kind === 'smile') {
        blooms++;
        flash = Math.max(flash, 0.42);
        if (audio && audio.playSmileBloom) audio.playSmileBloom((face && face.warmth) || 0.6);
      } else if (kind === 'breath') {
        bubblesCount++;
        boost = Math.max(boost, 0.72);
        flash = Math.max(flash, 0.35);
        if (audio && audio.playBubble) audio.playBubble();
      }
    }

    function update(dt, face, b, audio, isPreview) {
      var f = face || {};
      elapsed += dt;
      if (!isPreview && !finished) {
        timeLeft = Math.max(0, timeLeft - dt);
      }
      boost = Math.max(0, boost - dt * 0.9);
      pulse = Math.max(0, pulse - dt * 0.85);
      flash = Math.max(0, flash - dt * 1.6);
      smileCd = Math.max(0, smileCd - dt);
      jawCd = Math.max(0, jawCd - dt);

      smileSmooth = lerp(smileSmooth, clamp(f.smile || 0, 0, 1), clamp(dt * 4.5, 0, 1));

      // 表情＆ジェスチャー呼応（プレビュー中以外）
      if (!isPreview && !finished) {
        if (f.blinkPulse) onGentleGesture('blink', f, b, audio);
        else if (f.winkL || f.winkR) onGentleGesture('wink', f, b, audio);
        if ((f.smile || 0) > 0.34 && smileCd <= 0) { onGentleGesture('smile', f, b, audio); smileCd = 1.8; }
        if ((f.jawOpen || 0) > 0.42 && jawCd <= 0) { onGentleGesture('breath', f, b, audio); jawCd = 1.3; }
      }

      // 速度・FOV遠近感（Z前傾やブーストでダイナミックに広がる）
      var zBoost = Math.max(0, f.dz || 0) * 0.95;
      var calmSlow = f.eyesClosed ? 0.55 : 1.0;
      var targetSpeed = (world.baseSpeed || 18.5) * (1 + zBoost + boost * 0.75) * calmSlow;
      speed = lerp(speed, clamp(targetSpeed, 9.0, 44.0), clamp(dt * 4.5, 0, 1));
      var targetFov = clamp(60 + ((speed - 16) * 0.75) + boost * 10 + zBoost * 10, 54, 86);
      fov = lerp(fov, targetFov, clamp(dt * 5.0, 0, 1));

      camZ += speed * dt;
      var vcNow = valleyCenter(world.idx, camZ);
      var vcAhead = valleyCenter(world.idx, camZ + 18.0);
      var pathYaw = Math.atan2(vcAhead - vcNow, 18.0);

      if (autoGlide || isPreview) {
        var targetX = vcNow + (f.dx || 0) * 7.5;
        var targetY = 8.8 + Math.sin(elapsed * 0.65) * 1.4 - (f.dy || 0) * 3.8;
        camX = lerp(camX, targetX, clamp(dt * 2.6, 0, 1));
        camY = lerp(camY, clamp(targetY, 3.8, 18.0), clamp(dt * 3.0, 0, 1));
        yaw = lerp(yaw, pathYaw + (f.dx || 0) * 0.24, clamp(dt * 3.5, 0, 1));
        pitch = lerp(pitch, -0.04 - (f.dy || 0) * 0.16, clamp(dt * 3.5, 0, 1));
        roll = lerp(roll, clamp((f.roll || 0) * 0.42 + (f.dx || 0) * 0.25 + (vcAhead - vcNow) * 0.015, -0.58, 0.58), clamp(dt * 4.5, 0, 1));
      } else {
        // 自由飛行モード（わずかな顔傾きで渓谷内を自在に旋回）
        var steerX = clamp(camX + ((f.dx || 0) * 16 + (f.roll || 0) * 8) * dt, vcNow - 13.5, vcNow + 13.5);
        var steerY = clamp(camY - (f.dy || 0) * 10 * dt, 3.4, 21.0);
        camX = lerp(camX, steerX, clamp(dt * 8, 0, 1));
        camY = lerp(camY, steerY, clamp(dt * 8, 0, 1));
        yaw = lerp(yaw, pathYaw + (f.dx || 0) * 0.38, clamp(dt * 5, 0, 1));
        pitch = lerp(pitch, -0.04 - (f.dy || 0) * 0.26, clamp(dt * 5, 0, 1));
        roll = lerp(roll, clamp((f.roll || 0) * 0.55 + (f.dx || 0) * 0.34, -0.68, 0.68), clamp(dt * 6, 0, 1));
      }

      // 6つの黄金ポータルゲート更新＆通過判定
      var maxZ = camZ;
      for (var i = 0; i < gates.length; i++) if (gates[i].z > maxZ) maxZ = gates[i].z;
      for (var gIdx = 0; gIdx < gates.length; gIdx++) {
        var g = gates[gIdx];
        if (!isPreview && g.passed < 0.5 && Math.abs(g.z - camZ) < 2.6) {
          if (Math.hypot(g.x - camX, g.y - camY) < g.r * 1.45) {
            g.passed = 1.0;
            passed++;
            flash = Math.max(flash, 0.58);
            if (audio && audio.playGate) audio.playGate(passed);
          }
        }
        if (g.z < camZ - 8.0) {
          maxZ += 32.0;
          gates[gIdx] = spawnGate(maxZ);
        }
        var gg = gates[gIdx];
        gateVecs[gIdx * 4 + 0] = gg.x;
        gateVecs[gIdx * 4 + 1] = gg.y;
        gateVecs[gIdx * 4 + 2] = gg.z;
        gateVecs[gIdx * 4 + 3] = gg.r;
        gateStates[gIdx] = gg.passed;
      }

      if (!isPreview && audio && audio.setDreamPad) {
        audio.setDreamPad(true, world.baseFreq, clamp((speed - 10) / 30, 0, 1), roll);
      }

      if (!isPreview && timeLeft <= 0 && !finished) {
        finished = true;
        if (audio && audio.silence) audio.silence();
        return true;
      }
      return false;
    }

    function getGlState() {
      var cy = Math.cos(yaw), sy = Math.sin(yaw);
      var cp = Math.cos(pitch), sp = Math.sin(pitch);
      var fx = sy * cp, fy = sp, fz = cy * cp;
      // Base right & up vectors before roll
      var rx0 = cy, ry0 = 0, rz0 = -sy;
      var ux0 = -sy * sp, uy0 = cp, uz0 = -cy * sp;
      var cr = Math.cos(roll), sr = Math.sin(roll);
      return {
        worldIdx: world.idx,
        time: elapsed,
        pos: { x: camX, y: camY, z: camZ },
        forward: { x: fx, y: fy, z: fz },
        right: { x: rx0 * cr + ux0 * sr, y: ry0 * cr + uy0 * sr, z: rz0 * cr + uz0 * sr },
        up: { x: ux0 * cr - rx0 * sr, y: uy0 * cr - ry0 * sr, z: uz0 * cr - rz0 * sr },
        fov: fov,
        speedNorm: clamp((speed - 10) / 30, 0, 1),
        boost: clamp(boost + Math.max(0, (fov - 66) / 24), 0, 1),
        smile: smileSmooth,
        pulse: pulse,
        flash: flash,
        gateVecs: gateVecs,
        gateStates: gateStates
      };
    }

    // WebGL2 非対応環境向け軽量フォールバック描画
    function renderFallback2D(ctx, b) {
      var w = b.w, h = b.h;
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#090c24'); g.addColorStop(0.55, '#2b1b4d'); g.addColorStop(1, '#122244');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }

    // 透明オーバーレイ上端の極細3px 1分間タイムライン描画
    function renderHudTimeline(ctx, b) {
      var w = b.w;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(0, 0, w, 3);
      ctx.fillStyle = world.dropColor;
      ctx.fillRect(0, 0, w * clamp(timeLeft / duration, 0, 1), 3);
      ctx.restore();
    }

    function getSummary() {
      return {
        world: world,
        passed: passed,
        blooms: blooms,
        ripples: ripplesCount,
        bubbles: bubblesCount,
        timeLeft: Math.ceil(timeLeft)
      };
    }

    initWorld(WORLDS[0], 60);

    return {
      WORLDS: WORLDS,
      initWorld: initWorld,
      setAutoGlide: function (v) { autoGlide = !!v; },
      isAutoGlide: function () { return autoGlide; },
      triggerBoost: triggerBoost,
      onGentleGesture: onGentleGesture,
      update: update,
      getGlState: getGlState,
      renderFallback2D: renderFallback2D,
      renderHudTimeline: renderHudTimeline,
      getSummary: getSummary
    };
  }

  return { WORLDS: WORLDS, valleyCenter: valleyCenter, pickWorldForMood: pickWorldForMood, createRunner: createRunner };
}));
