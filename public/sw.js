/* Service worker: cache só estáticos; nunca cacheia /api (dados ao vivo). */
const CACHE = 'busja-static-v4'
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/pix-qr.svg',
  '/icon.svg',
  '/manifest.webmanifest',
  '/sobre.html',
  '/vendor/leaflet.css',
  '/vendor/leaflet.js'
]

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request)) // sempre rede; dados ao vivo
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(request).then((res) => res || caches.match('/index.html'))))
    return
  }

  // App e estilos: rede primeiro para a atualização aparecer no próximo reload;
  // cai para o cache se estiver offline.
  const CORE = ['/app.js', '/styles.css']
  if (CORE.includes(url.pathname)) {
    event.respondWith(fetch(request).then((res) => {
      const copy = res.clone()
      caches.open(CACHE).then((cache) => cache.put(request, copy))
      return res
    }).catch(() => caches.match(request)))
    return
  }

  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((res) => {
    const copy = res.clone()
    caches.open(CACHE).then((cache) => cache.put(request, copy))
    return res
  })))
})
