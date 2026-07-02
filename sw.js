/* ============================================================
   sw.js — Service Worker (PWA)
   Hace que la app cargue instantáneo y funcione 100% offline.
   Estrategias:
   - Navegación (HTML): red primero, caché de respaldo → siempre
     tenés la última versión si hay internet, y la app abre igual
     sin conexión.
   - Archivos propios (css/js/assets): stale-while-revalidate →
     respuesta inmediata desde caché y actualización en segundo
     plano para la próxima visita.
   - Chart.js (CDN): caché primero (la URL está versionada).
   - Google (accounts/googleapis): siempre red, nunca se cachea.
   ============================================================ */

const CACHE = 'vida-dashboard-v1';

/* Archivos que forman la app ("app shell") */
const APP_SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/themes.css',
  'css/styles.css',
  'css/animations.css',
  'js/app.js',
  'js/storage.js',
  'js/auth.js',
  'js/ui.js',
  'js/evolution.js',
  'js/character.js',
  'js/gamification.js',
  'js/habits.js',
  'js/goals.js',
  'js/projects.js',
  'js/journal.js',
  'js/notes.js',
  'js/finance.js',
  'js/areas.js',
  'js/review.js',
  'js/charts.js',
  'js/google-sync.js',
  'assets/blob/base.js',
  'assets/blob/traits.js',
  'assets/blob/accessories.js',
  'assets/icon-192.png',
  'assets/icon-512.png',
];

const CHART_CDN = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(APP_SHELL);
    // Chart.js es opcional: si falla (sin internet al instalar), no rompe nada
    try { await cache.add(CHART_CDN); } catch { /* se cachea en el primer uso */ }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Limpia cachés de versiones anteriores
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Google (OAuth y APIs): siempre directo a la red, sin caché
  if (url.hostname.endsWith('google.com') || url.hostname.endsWith('googleapis.com')) return;

  // Navegación: red primero, con la copia cacheada como respaldo offline
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('index.html', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('index.html')) || (await caches.match('./'));
      }
    })());
    return;
  }

  // Chart.js del CDN: caché primero (URL versionada, no cambia)
  if (url.href === CHART_CDN) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const fresh = await fetch(req);
      (await caches.open(CACHE)).put(req, fresh.clone());
      return fresh;
    })());
    return;
  }

  // Archivos propios: stale-while-revalidate
  if (url.origin === location.origin) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      const update = fetch(req)
        .then(async (fresh) => {
          if (fresh.ok) (await caches.open(CACHE)).put(req, fresh.clone());
          return fresh;
        })
        .catch(() => null);
      return cached || (await update) || new Response('', { status: 504 });
    })());
  }
});
