#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const CATALOG_PATH = path.join(ROOT, 'catalog.json');
const CHECK_MODE = process.argv.includes('--check');

const FILES = [
  'index.html',
  'style.css',
  'core/control_profiles.js',
  'core/face_muscle.js',
  'core/face_hybrid.js',
  'core/hand_hybrid.js',
  'core/spatial_input.js',
  'core/storage.js',
  'core/audio_fx.js',
  'gl/mach_shader.js',
  'gl/mach_renderer.js',
  'game/puzzle_engine.js',
  'ui/app.js',
  'HANDOFF_PLAY.md'
];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function build() {
  let totalBytes = 0;
  const entries = FILES.map((rel) => {
    const abs = path.join(ROOT, rel);
    const buf = fs.readFileSync(abs);
    totalBytes += buf.length;
    return { path: rel, bytes: buf.length, sha256: sha256(buf) };
  });
  return {
    app: 'neon-mach-puzzle',
    title: 'NEON PRISM MACH — 超音速・空間パズルアトラクション',
    version: '1.0.0',
    totalBytes,
    files: entries
  };
}

if (CHECK_MODE) {
  const existing = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const current = build();
  if (existing.files.length !== current.files.length) {
    console.error('File count mismatch');
    process.exit(1);
  }
  for (let i = 0; i < current.files.length; i++) {
    const a = existing.files[i];
    const b = current.files[i];
    if (a.path !== b.path || a.sha256 !== b.sha256 || a.bytes !== b.bytes) {
      console.error('Checksum mismatch:', b.path);
      process.exit(1);
    }
  }
  console.log(`OK ${current.files.length}/${current.files.length} SHA-256 verified (${(current.totalBytes / 1024).toFixed(1)} KB)`);
} else {
  const manifest = build();
  fs.writeFileSync(CATALOG_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Wrote catalog.json: ${manifest.files.length} files, ${(manifest.totalBytes / 1024).toFixed(1)} KB`);
}
