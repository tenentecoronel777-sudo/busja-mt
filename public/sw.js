/* BusJá - cache offline do shell, dados e tiles. */
const VERSION = 'banjar-v26';
const SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/enhance.js',
  '/manifest.webmanifest',
  '/icon.svg',
  '/logo.svg',
  '/vendor/leaflet/leaflet.css',
  '/vendor/leaflet/leaflet.js',
  '/data/rede.json',
  '/data/horarios.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const TILE_HOSTS = ['tile.openstreetmap.org', 'server.arcgisonline.com'];
const TILE_CACHE = 'ponto-tiles';
const TILE_LIMIT = 800;

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
  return response;
}

async function trimCache(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= limit) return;
  await Promise.all(keys.slice(0, keys.length - limit).map((key) => cache.delete(key)));
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    const cache = await caches.open(VERSION);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cache = await caches.open(VERSION);
    return (await cache.match(request)) || (await cache.match('/index.html')) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/live') || url.pathname.startsWith('/api/veiculos')) return;

  if (url.origin !== self.location.origin) {
    if (TILE_HOSTS.includes(url.hostname)) {
      event.respondWith(
        cacheFirst(request, TILE_CACHE).then((response) => {
          trimCache(TILE_CACHE, TILE_LIMIT);
          return response;
        }),
      );
    }
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(staleWhileRevalidate(request, 'ponto-data'));
    return;
  }
  event.respondWith(staleWhileRevalidate(request, `${VERSION}-shell`));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
