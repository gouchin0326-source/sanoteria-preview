#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'catalog.json');
const CHECK = process.argv.includes('--check');
const FILES = [
  'index.html', 'app.js', 'budget.json',
  'core/face_pinball.js', 'core/audio_fx.js', 'core/save_story.js',
  'game/worlds.js', 'game/pinball_physics.js',
  'gl/char_portraits.js', 'gl/rabbit_mascot.js', 'gl/pinball_shader.js', 'gl/pinball_renderer.js', 'gl/cabinet_art.js', 'gl/fx_overlay.js',
  'assets/koro_3d_atlas.webp', 'assets/koro_a.webp', 'assets/koro_b.webp', 'assets/pin.webp', 'assets/luno.webp',
  'assets/tobari.webp', 'assets/komari.webp', 'assets/yakumo.webp'
];

function build() {
  let totalBytes = 0;
  const files = FILES.map((rel) => {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    totalBytes += buf.length;
    return { path: rel, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  });
  return { app: 'neon-pinball-tsukimori', band: 'B', title: 'TSUKIMORI MOON GATE (Band B: Physics Workshop Pinball, 3-Tier Treasure Shelf, Chance Time & Rare Item Zukan)', totalBytes, files };
}

const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'budget.json'), 'utf8'));

if (CHECK) {
  const cur = build(), prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  if (cur.files.length !== prev.files.length) process.exit(1);
  for (let i = 0; i < cur.files.length; i++) if (cur.files[i].sha256 !== prev.files[i].sha256) process.exit(1);
  if (cur.totalBytes > budget.limits.maxTotalBytes) {
    console.error(`BUDGET EXCEEDED: ${cur.totalBytes} > ${budget.limits.maxTotalBytes}`);
    process.exit(1);
  }
  console.log(`OK ${cur.files.length}/${cur.files.length} SHA-256 verified (${(cur.totalBytes / 1024).toFixed(1)} KB / Band ${budget.band} cap ${(budget.limits.maxTotalBytes / 1024).toFixed(0)} KB)`);
} else {
  const m = build();
  if (m.totalBytes > budget.limits.maxTotalBytes) {
    console.error(`BUDGET EXCEEDED: ${m.totalBytes} > ${budget.limits.maxTotalBytes}`);
    process.exit(1);
  }
  fs.writeFileSync(OUT, JSON.stringify(m, null, 2) + '\n', 'utf8');
  console.log(`Wrote catalog.json: ${m.files.length} files, ${(m.totalBytes / 1024).toFixed(1)} KB (Band ${budget.band} cap ${(budget.limits.maxTotalBytes / 1024).toFixed(0)} KB)`);
}
