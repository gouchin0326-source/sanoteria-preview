'use strict';
// TSUKIMORI CRAFT — Offline-First Local Cache Service Worker (Same-Origin Cache Only)
var CACHE_NAME = 'tsukimori-craft-v11';
var CORE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './app.js',
  './assets/icon_512.png',
  './assets/rabbit_mascot.webp',
  './assets/playfield_art.webp',
  './assets/backbox_art.webp',
  './assets/abyss_playfield.webp',
  './assets/abyss_backbox.webp',
  './assets/sakura_playfield.webp',
  './assets/sakura_backbox.webp',
  './assets/sky_playfield.webp',
  './assets/sky_backbox.webp',
  './core/audio_fx.js',
  './core/save_collection.js',
  './core/table_registry.js',
  './game/pinball_core.js',
  './game/tables/clockwork_workshop.js',
  './game/tables/abyss_nautilus.js',
  './game/tables/sakura_castle.js',
  './game/tables/sky_astrolabe.js',
  './gl/pinball_shader.js',
  './gl/pinball_renderer.js',
  './gl/table_art_clockwork.js',
  './gl/fx_overlay.js',
  './gl/shader_table_clockwork.js',
  './gl/shader_table_abyss.js',
  './gl/shader_table_sakura.js',
  './gl/shader_table_sky.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(CORE_URLS);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k !== CACHE_NAME ? caches.delete(k) : Promise.resolve();
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return Response.error();
    })
  );
});
