import { translate, TranslateError } from './engine'
import type { DariFoto, KeFoto } from './foto.worker'
import { isiBerkas, ortUrl } from './paket'
import type { PhotoResult } from './photo'
import { susun, type Baris } from './susun-foto'

let pekerja: Promise<Worker> | null = null
let istirahat: ReturnType<typeof setTimeout> | undefined

async function buat(): Promise<Worker> {
  const [cari, baca, huruf] = await Promise.all([isiBerkas('foto', 'cari'), isiBerkas('foto', 'baca'), import('../data/huruf-ocr.json')])
  const w = new Worker(new URL('./foto.worker.ts', import.meta.url), { type: 'module' })
  await new Promise<void>((ok, gagal) => {
    w.onmessage = (e: MessageEvent<DariFoto>) => (e.data.t === 'siap' ? ok() : gagal(new Error(e.data.t === 'galat' ? e.data.pesan : 'galat')))
    w.onerror = (e) => gagal(new Error(e.message))
    w.postMessage({ t: 'muat', cari, baca, huruf: huruf.default, wasm: new URL(ortUrl, location.href).href } satisfies KeFoto)
  }).catch((e) => {
    w.terminate()
    throw e
  })
  return w
}

function tutup() {
  const p = pekerja
  pekerja = null
  void p?.then((w) => w.terminate()).catch(() => {})
}

async function keGambar(file: Blob): Promise<ImageData> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s)
  c.height = Math.round(bmp.height * s)
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return x.getImageData(0, 0, c.width, c.height)
}

/** Membaca semua tulisan di foto tanpa internet. Artinya menyusul lewat artikan(). */
export async function bacaLokal(file: Blob, signal: AbortSignal, maju: (n: number, dari: number) => void): Promise<PhotoResult> {
  clearTimeout(istirahat)
  const g = await keGambar(file)
  signal.throwIfAborted()
  pekerja ??= buat()
  let w: Worker
  try {
    w = await pekerja
  } catch {
    pekerja = null
    throw new TranslateError('gagal', 'Pembaca foto gagal dinyalakan. Tutup aplikasi lain, lalu coba lagi.')
  }
  signal.throwIfAborted()
  const baris = await new Promise<Baris[]>((ok, gagal) => {
    const batal = () => {
      tutup()
      gagal(new DOMException('dibatalkan', 'AbortError'))
    }
    signal.addEventListener('abort', batal, { once: true })
    w.onmessage = (e: MessageEvent<DariFoto>) => {
      const m = e.data
      if (m.t === 'maju') return maju(m.n, m.dari)
      signal.removeEventListener('abort', batal)
      if (m.t === 'hasil') ok(m.baris)
      else gagal(new TranslateError('gagal', 'Foto gagal dibaca. Coba foto lebih dekat dan terang.'))
    }
    w.postMessage({ t: 'baca', gambar: { data: g.data, w: g.width, h: g.height } } satisfies KeFoto, [g.data.buffer])
  })
  istirahat = setTimeout(tutup, 60_000)
  const r = susun(baris, { w: g.width, h: g.height })
  if (!r.items.length) throw new TranslateError('gagal', 'Tidak ada tulisan yang terbaca. Coba foto lebih dekat, lurus, dan terang.')
  return r
}

const ingatan = new Map<string, string>()

/** Mengisi arti satu per satu supaya yang atas sudah bisa dibaca selagi yang lain dikerjakan. */
export async function artikan(r: PhotoResult, signal: AbortSignal, isi: (i: number, arti: string) => void): Promise<number> {
  let gagal = 0
  for (const [i, it] of r.items.entries()) {
    if (it.arti) continue
    const ada = ingatan.get(it.zh)
    if (ada) {
      isi(i, ada)
      continue
    }
    try {
      const t = await translate({ text: it.zh.slice(0, 1000), from: /\p{Script=Han}/u.test(it.zh) ? 'zh' : 'en', to: 'id', tone: 'umum', signal })
      ingatan.set(it.zh, t.text)
      isi(i, t.text)
    } catch {
      signal.throwIfAborted()
      // Kalau dua yang pertama saja gagal, penerjemahnya memang tidak ada; sisanya tidak perlu dicoba.
      if (++gagal >= 2 && gagal === i + 1) return r.items.filter((x) => !x.arti).length
    }
  }
  return gagal
}
