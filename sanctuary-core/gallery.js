(function () {
  'use strict';

  var canvas = document.getElementById('gl');
  var strip = document.getElementById('strip');
  var wTitle = document.getElementById('wTitle');
  var wSub = document.getElementById('wSub');

  var W = window.NeonSanctuaryWorlds || {};
  var ORDER = [W.sky, W.mirror, W.arena, W.tabletop, W.calm].filter(Boolean);
  var engine = null;
  try {
    engine = window.NeonSanctuaryCore.mount(canvas);
  } catch (_) {
    engine = null;
  }

  var activeIdx = 0;
  var down = false;
  var ptrX = 0, ptrY = 0;
  var lookX = 0, lookY = 0, boost = 0, pulse = 0, depth = 0, phase = 0;
  var downTs = 0;

  function resize() {
    if (engine) engine.resize(window.innerWidth || 640, window.innerHeight || 480, Math.min(window.devicePixelRatio || 1, 2));
  }
  window.addEventListener('resize', resize);
  resize();

  function selectWorld(idx) {
    activeIdx = idx;
    var world = ORDER[idx];
    if (!world) return;
    if (engine) engine.setWorld(world);
    wTitle.textContent = world.name + ' — ' + world.label;
    wSub.textContent = world.genres + '（指1本で視線・タップで光波）';
    pulse = 1.0;
    Array.prototype.forEach.call(strip.querySelectorAll('.wbtn'), function (b, i) {
      b.classList.toggle('on', i === idx);
    });
  }

  ORDER.forEach(function (w, idx) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'wbtn' + (idx === 0 ? ' on' : '');
    b.textContent = w.name;
    b.addEventListener('click', function (e) { e.stopPropagation(); selectWorld(idx); });
    strip.appendChild(b);
  });

  if (ORDER.length > 0) selectWorld(0);

  canvas.addEventListener('pointerdown', function (e) {
    down = true;
    downTs = performance.now();
    ptrX = ((e.clientX / (window.innerWidth || 1)) - 0.5) * 2.0;
    ptrY = -((e.clientY / (window.innerHeight || 1)) - 0.5) * 2.0;
  });
  window.addEventListener('pointermove', function (e) {
    if (!down) return;
    ptrX = Math.max(-1, Math.min(1, ((e.clientX / (window.innerWidth || 1)) - 0.5) * 2.0));
    ptrY = Math.max(-1, Math.min(1, -((e.clientY / (window.innerHeight || 1)) - 0.5) * 2.0));
  });
  window.addEventListener('pointerup', function () {
    if (down && performance.now() - downTs < 240) pulse = 1.0;
    down = false;
  });
  window.addEventListener('pointercancel', function () { down = false; });

  var lastTs = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    var t = now * 0.001;
    phase = (phase + dt * (4.0 / 64.0)) % 4.0;
    pulse = Math.max(0, pulse - dt * 1.15);

    var tx = down ? ptrX : Math.sin(t * 0.35) * 0.42;
    var ty = down ? ptrY : Math.cos(t * 0.24) * 0.32;
    var tb = down ? Math.min(1, Math.hypot(ptrX, ptrY) * 0.7) : 0.15;
    var td = down ? Math.max(0, ptrY * 0.6) : 0.15 + 0.15 * Math.sin(t * 0.5);

    lookX += (tx - lookX) * Math.min(1, dt * 5.0);
    lookY += (ty - lookY) * Math.min(1, dt * 5.0);
    boost += (tb - boost) * Math.min(1, dt * 3.5);
    depth += (td - depth) * Math.min(1, dt * 3.5);

    if (engine) {
      engine.render({
        time: t,
        lookX: lookX,
        lookY: lookY,
        boost: boost,
        warmth: 0.25 + 0.25 * Math.sin(t * 0.45),
        phase: phase,
        pulse: pulse,
        depth: depth
      }, dt);
    }
  }
  requestAnimationFrame(loop);
})();
