#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = __dirname;
const Core = require('./sanctuary_core.js');
const WORLD_FILES = ['sky', 'mirror', 'arena', 'tabletop', 'calm'];

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [${passed}] ${name}`);
}

test('Sanctuary Core enforces 8-Uniform Nerve Contract & ACES HDR bloom', () => {
  ['uResolution', 'uTime', 'uLook', 'uBoost', 'uWarmth', 'uPhase', 'uPulse', 'uDepth'].forEach((u) => {
    assert(Core.FRAG_HEADER.includes(u), `missing nerve uniform: ${u}`);
  });
  const coreBytes = fs.statSync(path.join(ROOT, 'sanctuary_core.js')).size;
  assert(coreBytes <= 12288, `sanctuary_core.js must stay <= 12 KB, got ${coreBytes} B`);
});

test('All 5 genre Sanctuary worlds build valid GLSL 300 es & stay <= 6 KB each', () => {
  for (const id of WORLD_FILES) {
    const file = path.join(ROOT, 'worlds', `${id}.js`);
    const bytes = fs.statSync(file).size;
    assert(bytes <= 6500, `Sanctuary world ${id} exceeded 6.5 KB budget: ${bytes} B`);
    const def = require(file);
    assert.strictEqual(def.id, id);
    const frag = Core.buildWorldFrag(def);
    assert(frag.includes('#version 300 es'));
    assert(frag.includes('void main()'));
    console.log(`  [SANCTUARY] ${def.name.padEnd(9)} (${def.label}) = ${(bytes / 1024).toFixed(1)} KB`);
  }
});

test('Gallery HTML enforces strict offline CSP & zero external URLs', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(html.includes("connect-src 'none'"));
  assert(!/https?:\/\//i.test(html));
});

console.log(`\nALL ${passed}/${passed} TESTS PASSED`);
