import { translate, TranslateError } from './engine'
import type { DariFoto, KeFoto } from './foto.worker'
import type { Putaran } from './ocr'
import { isiBerkas, ortMjsUrl, ortUrl } from './paket'
import type { PhotoResult } from './photo'
import { susun, type Baris } from './susun-foto'

let pekerja: Promise<Worker> | null = null
let istirahat: ReturnType<typeof setTimeout> | undefined

async function nyalakan(inti: number): Promise<Worker> {
  const [cari, baca, huruf] = await Promise.all([isiBerkas('foto', 'cari'), isiBerkas('foto', 'baca'), import('../data/huruf-ocr.json')])
  const w = new Worker(new URL('./foto.worker.ts', import.meta.url), { type: 'module' })
  let batas: ReturnType<typeof setTimeout> | undefined
  await new Promise<void>((ok, gagal) => {
    batas = setTimeout(() => gagal(new Error('terlalu lama')), 30_000)
    w.onmessage = (e: MessageEvent<DariFoto>) => (e.data.t === 'siap' ? ok() : gagal(new Error(e.data.t === 'galat' ? e.data.pesan : 'galat')))
    w.onerror = (e) => gagal(new Error(e.message))
    w.postMessage({ t: 'muat', cari, baca, huruf: huruf.default, inti, wasm: new URL(ortUrl, location.href).href, mjs: new URL(ortMjsUrl, location.href).href } satisfies KeFoto)
  })
    .catch((e) => {
      w.terminate()
      throw e
    })
    .finally(() => clearTimeout(batas))
  return w
}

/** Beberapa inti membuat baca foto lebih cepat. Kalau HP menolaknya, satu inti tetap jalan. */
async function buat(): Promise<Worker> {
  const inti = crossOriginIsolated ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2) + 1)) : 1
  return inti > 1 ? nyalakan(inti).catch(() => nyalakan(1)) : nyalakan(1)
}

function tutup() {
  const p = pekerja
  pekerja = null
  void p?.then((w) => w.terminate()).catch(() => {})
}

/** Foto untuk ditampilkan, sudah ditegakkan kalau aslinya terbalik atau rebah. */
async function tegakkan(file: Blob, putar: Putaran): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const [w, h] = [bmp.width * s, bmp.height * s]
  const c = document.createElement('canvas')
  c.width = Math.round(putar % 180 ? h : w)
  c.height = Math.round(putar % 180 ? w : h)
  const x = c.getContext('2d')!
  x.translate(c.width / 2, c.height / 2)
  x.rotate((putar * Math.PI) / 180)
  x.drawImage(bmp, -w / 2, -h / 2, w, h)
  bmp.close()
  return c.toDataURL('image/jpeg', 0.82)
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
export async function bacaLokal(file: Blob, signal: AbortSignal, maju: (n: number, dari: number) => void): Promise<PhotoResult & { gambar?: string }> {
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
  let penjaga: ReturnType<typeof setTimeout> | undefined
  const { baris, putar, w: lebar, h: tinggi } = await new Promise<{ baris: Baris[]; putar: Putaran; w: number; h: number }>((ok, gagal) => {
    const batal = () => {
      tutup()
      gagal(new DOMException('dibatalkan', 'AbortError'))
    }
    signal.addEventListener('abort', batal, { once: true })
    // Pekerja yang mati atau macet tidak mengirim pesan, jadi ditunggu paling lama 45 detik per langkah.
    const buntu = () => {
      signal.removeEventListener('abort', batal)
      tutup()
      gagal(new TranslateError('gagal', 'Pembaca foto berhenti di tengah. Tutup aplikasi lain, lalu coba lagi.'))
    }
    const jaga = () => {
      clearTimeout(penjaga)
      penjaga = setTimeout(buntu, 45_000)
    }
    jaga()
    w.onerror = buntu
    w.onmessage = (e: MessageEvent<DariFoto>) => {
      const m = e.data
      if (m.t === 'maju') {
        jaga()
        return maju(m.n, m.dari)
      }
      signal.removeEventListener('abort', batal)
      if (m.t === 'hasil') ok(m)
      else gagal(new TranslateError('gagal', 'Foto gagal dibaca. Coba foto lebih dekat dan terang.'))
    }
    w.postMessage({ t: 'baca', gambar: { data: g.data, w: g.width, h: g.height } } satisfies KeFoto, [g.data.buffer])
  }).finally(() => clearTimeout(penjaga))
  istirahat = setTimeout(tutup, 60_000)
  // Tanpa ini tanda pantangan bisa lolos: 鱼 tidak dikenali sebagai ikan.
  const { keTradisional } = await import('./tradisional')
  for (const b of baris) b.teks = await keTradisional(b.teks)
  const r = susun(baris, { w: lebar, h: tinggi })
  if (!r.items.length) throw new TranslateError('gagal', 'Tidak ada tulisan yang terbaca. Coba foto lebih dekat, lurus, dan terang.')
  return putar ? { ...r, gambar: await tegakkan(file, putar) } : r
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
      const t = await translate({ text: it.zh, from: /\p{Script=Han}/u.test(it.zh) ? 'zh' : 'en', to: 'id', tone: 'umum', signal })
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
