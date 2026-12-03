#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'catalog.json');
const CHECK = process.argv.includes('--check');
const FILES = [
  'index.html',
  'sanctuary_core.js',
  'gallery.js',
  'worlds/sky.js',
  'worlds/mirror.js',
  'worlds/arena.js',
  'worlds/tabletop.js',
  'worlds/calm.js'
];

function build() {
  let totalBytes = 0;
  const files = FILES.map((rel) => {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    totalBytes += buf.length;
    return { path: rel, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  });
  return { app: 'sanctuary-core', title: 'NEON SANCTUARY CORE (5-Genre Golden Pattern)', totalBytes, files };
}

if (CHECK) {
  const cur = build();
  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  if (cur.files.length !== prev.files.length) process.exit(1);
  for (let i = 0; i < cur.files.length; i++) {
    if (cur.files[i].sha256 !== prev.files[i].sha256) process.exit(1);
  }
  console.log(`OK ${cur.files.length}/${cur.files.length} SHA-256 verified (${(cur.totalBytes / 1024).toFixed(1)} KB)`);
} else {
  const m = build();
  fs.writeFileSync(OUT, JSON.stringify(m, null, 2) + '\n', 'utf8');
  console.log(`Wrote catalog.json: ${m.files.length} files, ${(m.totalBytes / 1024).toFixed(1)} KB`);
}
