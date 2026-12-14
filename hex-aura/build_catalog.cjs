#!/usr/bin/env node
// Generates or checks apps/hex-aura/web/catalog.json (SHA-256 integrity manifest for Android Gradle packaging).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const webDir = __dirname;
const catalogPath = path.join(webDir, 'catalog.json');
const RUNTIME_FILES = [
  'index.html',
  'styles.css',
  'main.js',
  'engine/math3d.js',
  'engine/stages.js',
  'engine/game.js',
  'render/renderer.js',
  'audio/synth.js',
  'input/input_hub.js',
  'input/vision_core.js',
  'input/sensors.js'
];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function buildManifest() {
  let totalBytes = 0;
  const files = RUNTIME_FILES.map(function (rel) {
    const abs = path.join(webDir, rel);
    const buf = fs.readFileSync(abs);
    totalBytes += buf.length;
    return { path: rel, bytes: buf.length, sha256: sha256(buf) };
  });
  return {
    app: 'hex-aura',
    version: '0.1.0',
    totalBytes: totalBytes,
    files: files
  };
}

if (process.argv.includes('--check')) {
  if (!fs.existsSync(catalogPath)) {
    console.error('FAIL: catalog.json missing');
    process.exit(1);
  }
  const saved = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const current = buildManifest();
  let ok = saved.files.length === current.files.length;
  for (let i = 0; i < current.files.length && ok; i++) {
    const a = saved.files[i], b = current.files[i];
    if (!a || a.path !== b.path || a.sha256 !== b.sha256 || a.bytes !== b.bytes) ok = false;
  }
  if (!ok) {
    console.error('FAIL: web/ files differ from catalog.json (run node apps/hex-aura/web/build_catalog.cjs)');
    process.exit(1);
  }
  console.log(`OK ${current.files.length}/${current.files.length} files (${(current.totalBytes / 1024).toFixed(1)} KB)`);
} else {
  const m = buildManifest();
  fs.writeFileSync(catalogPath, JSON.stringify(m, null, 2) + '\n', 'utf8');
  console.log(`Wrote catalog.json: ${m.files.length} files (${(m.totalBytes / 1024).toFixed(1)} KB)`);
}
