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
  'core/soft_audio.js',
  'gl/field_shader.js',
  'gl/field_renderer.js',
  'field/word_universe.js',
  'ui/app.js',
  'HANDOFF_PLAY.md'
];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function build() {
  let totalBytes = 0;
  const files = FILES.map((rel) => {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    totalBytes += buf.length;
    return { path: rel, bytes: buf.length, sha256: sha256(buf) };
  });
  return {
    app: 'neon-word-field',
    title: 'NEON WORD FIELD — やわらかな3Dことば空間',
    version: '1.0.0',
    totalBytes,
    files
  };
}

if (CHECK_MODE) {
  const existing = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const current = build();
  if (existing.files.length !== current.files.length) { console.error('File count mismatch'); process.exit(1); }
  for (let i = 0; i < current.files.length; i++) {
    const a = existing.files[i], b = current.files[i];
    if (a.path !== b.path || a.sha256 !== b.sha256 || a.bytes !== b.bytes) {
      console.error('Checksum mismatch:', b.path);
      process.exit(1);
    }
  }
  console.log(`OK ${current.files.length}/${current.files.length} SHA-256 verified (${(current.totalBytes / 1024).toFixed(1)} KB)`);
} else {
  const m = build();
  fs.writeFileSync(CATALOG_PATH, JSON.stringify(m, null, 2) + '\n', 'utf8');
  console.log(`Wrote catalog.json: ${m.files.length} files, ${(m.totalBytes / 1024).toFixed(1)} KB`);
}
