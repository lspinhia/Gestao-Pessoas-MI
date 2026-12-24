'use strict';

var CACHE_PREFIX = 'gestao-pessoas-mi-';
var CACHE_NAME = 'gestao-pessoas-mi-v46';
var PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/config.js',
  './js/holidays.js',
  './js/seed.js',
  './js/supabase-client.js',
  './js/store.js',
  './js/backup.js',
  './js/placement-check.js',
  './js/vacations.js',
  './js/duty.js',
  './js/idle-logout.js',
  './js/charts.js',
  './js/matrix-model.js',
  './js/gantt-map.js',
  './js/pdf-export.js',
  './js/xlsx-export.js',
  './js/ics-export.js',
  './js/manual-content.js',
  './js/manual.js',
  './js/area-filter.js',
  './js/ui-extras.js',
  './js/sticky-head.js',
  './js/lists.js',
  './js/views/calendars.js',
  './js/views/ausencias.js',
  './js/views/servico.js',
  './js/views/escalas.js',
  './js/views/home.js',
  './js/views/grupos.js',
  './js/views/analytics.js',
  './js/views/internos.js',
  './js/views/alunos.js',
  './js/views/management.js',
  './js/modals.js',
  './js/about-box.js',
  './js/app.js',
  './vendor/jspdf.umd.min.js',
  './vendor/jspdf.plugin.autotable.min.js',
  './vendor/exceljs.min.js',
  './vendor/supabase.umd.min.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/banner-topo.png',
  './icons/areas/area-A.png',
  './icons/areas/area-B.png',
  './icons/areas/area-C.png',
  './icons/areas/area-D.png',
  './assets/logotipo.png',
  './assets/logotipo-claro.png',
  './assets/fundo-login-16x9.jpg',
  './assets/fundo-login-9x16.jpg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(PRECACHE_URLS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then(function (response) {
      if (response && response.status === 200 && response.type === 'basic') {
        var clone = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(req, clone);
        });
      }
      return response;
    }).catch(function () {
      return caches.match(req).then(function (cached) {
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return undefined;
      });
    })
  );
});
