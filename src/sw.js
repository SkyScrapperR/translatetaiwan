const CACHE = 'tt-__VERSI__'
const FILES = '__FILES__'

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('tt-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    // Halaman selalu mencoba versi terbaru dulu, lalu jatuh ke simpanan kalau sinyal hilang atau lambat.
    e.respondWith(
      fetch(e.request, { signal: AbortSignal.timeout(4000) })
        .then((r) => (r.ok ? r : Promise.reject()))
        .catch(() => caches.match('/')),
    )
    return
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(
      (hit) =>
        hit ??
        fetch(e.request).then((r) => {
          if (r.ok && url.pathname.startsWith('/assets/')) {
            const copy = r.clone()
            e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)))
          }
          return r
        }),
    ),
  )
})
