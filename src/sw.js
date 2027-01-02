const CACHE = 'tt-__VERSI__'
const FILES = '__FILES__'
const MESIN = '__MESIN__'

const jenis = (url) => url.split('/').pop().replace(/-.{8}\.wasm$/, '')

/** HP yang sudah memasang paket offline harus tetap punya mesinnya setelah aplikasi diperbarui. */
async function bawaMesin(cache) {
  const lama = (await Promise.all((await caches.keys()).filter((k) => k.startsWith('tt-')).map(async (k) => (await caches.open(k)).keys()))).flat()
  const punya = new Set(lama.filter((r) => r.url.endsWith('.wasm')).map((r) => jenis(r.url)))
  for (const f of MESIN.filter((m) => punya.has(jenis(m)))) {
    const ada = await caches.match(f)
    await (ada ? cache.put(f, ada) : cache.add(f))
  }
}

/** Nama berkas di /assets memuat sidik isinya. Yang tidak berubah disalin dari versi lama, jadi pembaruan hemat kuota. */
async function ambilBerkas(cache) {
  const baru = []
  for (const f of FILES) {
    const ada = f.startsWith('/assets/') && (await caches.match(f))
    if (ada) await cache.put(f, ada)
    else baru.push(new Request(f, { cache: 'reload' }))
  }
  await cache.addAll(baru)
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => ambilBerkas(c).then(() => bawaMesin(c)))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

// Halaman versi lama yang masih terbuka tetap butuh berkas lamanya, jadi yang lama baru dibuang setelah
// halaman versi ini sendiri yang terbuka.
self.addEventListener('message', (e) => {
  if (e.data?.t !== 'rapikan' || !FILES.includes(e.data.utama)) return
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (c) => {
      if (c.length > 1) return
      // Mesin paket offline mungkin baru diunduh ke simpanan lama. Dipindahkan dulu; kalau gagal, yang lama jangan dibuang.
      try {
        await bawaMesin(await caches.open(CACHE))
      } catch {
        return
      }
      for (const k of await caches.keys()) if (k.startsWith('tt-') && k !== CACHE) await caches.delete(k)
    }),
  )
})

const cari = async (req, o) => (await (await caches.open(CACHE)).match(req, o)) ?? caches.match(req, o)

/** Foto atau teks yang dibagikan dari LINE dan galeri. Disimpan sebentar, lalu diambil halaman yang dibuka. */
async function terima(req) {
  let tab = 'terjemah'
  try {
    const d = await req.formData()
    const foto = d.get('foto')
    const teks = [d.get('teks'), d.get('judul'), d.get('tautan')].find((t) => typeof t === 'string' && t.trim()) ?? ''
    await caches.delete('kiriman')
    const c = await caches.open('kiriman')
    if (foto && typeof foto !== 'string' && foto.size) {
      tab = 'foto'
      await c.put('/kiriman/foto', new Response(foto, { headers: { 'content-type': foto.type } }))
    } else await c.put('/kiriman/teks', new Response(teks.slice(0, 4000)))
  } catch {
    // Kiriman rusak: aplikasi tetap terbuka seperti biasa.
  }
  return Response.redirect('/?kiriman=1#' + tab, 303)
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname === '/bagikan') return e.respondWith(terima(e.request))
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    // Halaman selalu mencoba versi terbaru dulu, lalu jatuh ke simpanan kalau sinyal hilang atau lambat.
    e.respondWith(
      fetch(e.request, { signal: AbortSignal.timeout(4000) })
        .then((r) => (r.ok ? r : Promise.reject()))
        .catch(() => cari('/')),
    )
    return
  }
  e.respondWith(
    cari(e.request, { ignoreSearch: true }).then(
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
