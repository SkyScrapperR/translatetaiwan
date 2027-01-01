import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Membuat service worker dengan daftar file hasil build, supaya aplikasi terbuka tanpa internet. */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const pub = readdirSync('public')
      // Mesin penerjemah 10 MB hanya disimpan di HP yang memasang paket offline, lihat src/sw.js.
      const mesin = Object.keys(bundle).filter((f) => f.endsWith('.wasm')).map((f) => '/' + f)
      const built = Object.keys(bundle).filter((f) => !/\.(map|wasm)$/.test(f))
      const files = ['/', ...built.filter((f) => f !== 'index.html'), ...pub].map((f) => (f === '/' ? f : '/' + f))
      const hash = createHash('sha256')
      for (const f of Object.values(bundle)) hash.update(f.type === 'chunk' ? f.code : f.source)
      for (const f of pub) hash.update(readFileSync('public/' + f))
      const src = readFileSync('src/sw.js', 'utf8')
      hash.update(src)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: src.replace('__VERSI__', hash.digest('hex').slice(0, 12)).replace("'__FILES__'", JSON.stringify(files)).replace("'__MESIN__'", JSON.stringify(mesin)),
      })
    },
  }
}

/** Menjalankan fungsi /api saat `npm run dev`. */
function localApi(): Plugin {
  return {
    name: 'local-api',
    async configureServer(server) {
      // Lewat URL supaya tidak ikut dibundel, karena api.mjs mencari /api relatif dari tempatnya sendiri.
      const { handleApi } = await import(new URL('./scripts/api.mjs', import.meta.url).href)
      server.middlewares.use((req, res, next) => void handleApi(req, res).then((done: boolean) => done || next()))
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker(), localApi()],
  build: { target: 'es2022' },
})
