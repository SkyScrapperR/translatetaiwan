import * as ort from 'onnxruntime-web/wasm'
import { cariKotak, putarGambar, siapkanBaca, siapkanDeteksi, tentukanArah, urai, type Gambar, type Kotak, type Putaran } from './ocr'
import type { Baris } from './susun-foto'

export type KeFoto = { t: 'muat'; cari: Blob; baca: Blob; huruf: string; wasm: string; mjs: string; inti: number } | { t: 'baca'; gambar: Gambar }
export type DariFoto = { t: 'siap' } | { t: 'maju'; n: number; dari: number } | { t: 'hasil'; baris: Baris[]; putar: Putaran; w: number; h: number } | { t: 'galat'; pesan: string }

const kirim = (m: DariFoto) => postMessage(m)
let sesi: { cari: ort.InferenceSession; baca: ort.InferenceSession; huruf: string[] } | undefined

async function jalankan(s: ort.InferenceSession, data: Float32Array, bentuk: number[]) {
  const masuk = new ort.Tensor('float32', data, bentuk)
  const r = await s.run({ [s.inputNames[0]!]: masuk })
  return r[s.outputNames[0]!]!
}

self.onmessage = async (e: MessageEvent<KeFoto>) => {
  const m = e.data
  try {
    if (m.t === 'muat') {
      ort.env.wasm.numThreads = m.inti
      ort.env.wasm.wasmPaths = { wasm: m.wasm, mjs: m.mjs }
      const buat = async (b: Blob) => ort.InferenceSession.create(new Uint8Array(await b.arrayBuffer()), { executionProviders: ['wasm'] })
      const cari = await buat(m.cari)
      sesi = { cari, baca: await buat(m.baca), huruf: [...m.huruf, ' '] }
      return kirim({ t: 'siap' })
    }
    if (!sesi) throw new Error('belum dimuat')
    const { cari, baca, huruf } = sesi
    let g = m.gambar
    const temukan = async () => {
      const d = siapkanDeteksi(g)
      const peta = await jalankan(cari, d.data, [1, 3, d.h, d.w])
      return cariKotak(peta.data as Float32Array, d.w, d.h, g)
        .sort((a, b) => b.w * b.h - a.w * a.h)
        .slice(0, 150)
    }
    const satu = async (k: Kotak) => {
      const x = siapkanBaca(g, k)
      const o = await jalankan(baca, x.data, [1, 3, 48, x.w])
      return urai(o.data as Float32Array, o.dims[1]!, o.dims[2]!, huruf)
    }
    let kotak = await temukan()
    const putar = await tentukanArah(kotak, async (k) => (await satu(k)).yakin)
    if (putar) {
      g = putarGambar(g, putar)
      kotak = await temukan()
    }
    const baris: Baris[] = []
    for (const [i, k] of kotak.entries()) {
      const u = await satu(k)
      if (u.teks) baris.push({ ...k, teks: u.teks, nilai: u.yakin })
      kirim({ t: 'maju', n: i + 1, dari: kotak.length })
    }
    kirim({ t: 'hasil', baris, putar, w: g.w, h: g.h })
  } catch (err) {
    kirim({ t: 'galat', pesan: String(err) })
  }
}
