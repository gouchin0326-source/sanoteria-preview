'use strict';

var crypto = require('crypto');
var fs = require('fs');
var path = require('path');

var DIR = __dirname;
var OUT = path.join(DIR, 'catalog.json');
var RUNTIME_FILES = [
  'index.html',
  'style.css',
  'core/fps_scaler.js',
  'core/control_profiles.js',
  'core/face_muscle.js',
  'core/face_hybrid.js',
  'core/hand_hybrid.js',
  'core/spatial_input.js',
  'core/wonder_audio.js',
  'core/memory_jar.js',
  'core/lupi_guide.js',
  'worlds/wonder_shaders.js',
  'worlds/gl_renderer.js',
  'worlds/wonder_worlds.js',
  'ui/app.js'
];

function build() {
  var totalBytes = 0;
  var files = RUNTIME_FILES.map(function (rel) {
    var abs = path.join(DIR, rel);
    var buf = fs.readFileSync(abs);
    totalBytes += buf.length;
    return {
      path: rel,
      bytes: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex')
    };
  });
  return {
    app: 'miraia-wonderland',
    title: 'MIRAIA 不思議の鏡 — WebGL2 絶景×1分間のハンズフリー旅',
    renderer: 'WebGL2 92-step Raymarching + HDR Multi-Pass Bloom + ACES Filmic',
    offlineOnly: true,
    biometricStorage: false,
    nonMedicalEntertainment: true,
    totalBytes: totalBytes,
    files: files
  };
}

var data = build();
var serialized = JSON.stringify(data, null, 2) + '\n';

if (process.argv.indexOf('--check') >= 0) {
  var existing = fs.readFileSync(OUT, 'utf8');
  if (existing !== serialized) {
    console.error('catalog.json mismatch! Re-run build_catalog.cjs');
    process.exit(1);
  }
  console.log('catalog.json OK: ' + data.files.length + '/' + data.files.length + ' files (' + (data.totalBytes / 1024).toFixed(1) + ' KB)');
} else {
  fs.writeFileSync(OUT, serialized, 'utf8');
  console.log('Wrote catalog.json: ' + data.files.length + ' files (' + (data.totalBytes / 1024).toFixed(1) + ' KB)');
}
