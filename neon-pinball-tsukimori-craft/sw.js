'use strict';
// TSUKIMORI CRAFT — Network-First + Offline Cache Fallback Service Worker (Same-Origin Only)
var CACHE_NAME = 'tsukimori-craft-v22';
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
  './core/motion_face_input.js',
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

var CORE_PATHS = Object.create(null);
for (var i = 0; i < CORE_URLS.length; i++) {
  try { CORE_PATHS[new URL(CORE_URLS[i], self.location.href).pathname] = true; } catch (_) {}
}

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
  if (!CORE_PATHS[url.pathname]) return;
  // オンライン時はブラウザ標準取得に任せ常に最新版を表示（旧キャッシュ滞留を完全防止）。オフライン時のみローカルキャッシュを返却。
  if (typeof navigator !== 'undefined' && navigator.onLine) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      return cached || Response.error();
    })
  );
});
