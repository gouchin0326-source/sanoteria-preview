#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const FILES = [
  'index.html',
  'app.js',
  'budget.json',
  'assets/playfield_art.webp',
  'assets/backbox_art.webp',
  'assets/abyss_playfield.webp',
  'assets/abyss_backbox.webp',
  'assets/sakura_playfield.webp',
  'assets/sakura_backbox.webp',
  'assets/sky_playfield.webp',
  'assets/sky_backbox.webp',
  'assets/rabbit_mascot.webp',
  'core/audio_fx.js',
  'core/save_collection.js',
  'core/table_registry.js',
  'game/pinball_core.js',
  'game/tables/clockwork_workshop.js',
  'game/tables/abyss_nautilus.js',
  'game/tables/sakura_castle.js',
  'game/tables/sky_astrolabe.js',
  'gl/shader_table_clockwork.js',
  'gl/shader_table_abyss.js',
  'gl/shader_table_sakura.js',
  'gl/shader_table_sky.js',
  'gl/pinball_shader.js',
  'gl/pinball_renderer.js',
  'gl/table_art_clockwork.js',
  'gl/fx_overlay.js'
];

function computeCatalog() {
  let totalBytes = 0;
  let imageBytes = 0;
  const files = FILES.map((rel) => {
    const abs = path.join(ROOT, rel);
    const buf = fs.readFileSync(abs);
    totalBytes += buf.length;
    if (/\.(webp|png|jpg|jpeg|gif)$/i.test(rel)) imageBytes += buf.length;
    return { path: rel, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  });
  return {
    app: 'neon-pinball-tsukimori-craft',
    band: '3D-CRAFT',
    title: 'TSUKIMORI CRAFT — Clockwork Workshop Pinball (3D-CRAFT: Museum WebP Art, WebGL2 PBR, Symphonic Orchestra BGM)',
    totalBytes,
    imageBytes,
    files
  };
}

const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'budget.json'), 'utf8'));
const catPath = path.join(ROOT, 'catalog.json');
const fresh = computeCatalog();

if (budget.limits.maxTotalBytes != null && fresh.totalBytes > budget.limits.maxTotalBytes) {
  console.error(`BUDGET EXCEEDED: ${fresh.totalBytes} > ${budget.limits.maxTotalBytes}`);
  process.exit(1);
}
if (budget.limits.maxImageBytes != null && fresh.imageBytes > budget.limits.maxImageBytes) {
  console.error(`IMAGE BUDGET EXCEEDED: ${fresh.imageBytes} > ${budget.limits.maxImageBytes}`);
  process.exit(1);
}

const capLabel = budget.limits.maxTotalBytes != null ? `cap ${(budget.limits.maxTotalBytes / 1024).toFixed(0)} KB` : 'uncapped (3D-CRAFT)';
const imgLabel = `images ${(fresh.imageBytes / 1024).toFixed(1)} KB`;
if (process.argv.includes('--check')) {
  const existing = JSON.parse(fs.readFileSync(catPath, 'utf8'));
  if (JSON.stringify(existing) !== JSON.stringify(fresh)) {
    console.error('catalog.json is out of sync. Run: node samples/neon-pinball-tsukimori-craft/build_catalog.cjs');
    process.exit(1);
  }
  console.log(`OK ${fresh.files.length}/${fresh.files.length} SHA-256 verified (${(fresh.totalBytes / 1024).toFixed(1)} KB, ${capLabel}, ${imgLabel})`);
} else {
  fs.writeFileSync(catPath, JSON.stringify(fresh, null, 2) + '\n');
  console.log(`Wrote catalog.json: ${fresh.files.length} files, ${(fresh.totalBytes / 1024).toFixed(1)} KB (${capLabel}, ${imgLabel})`);
}
