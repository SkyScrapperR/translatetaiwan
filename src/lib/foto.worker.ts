import * as ort from 'onnxruntime-web/wasm'
import { cariKotak, siapkanBaca, siapkanDeteksi, urai, type Gambar } from './ocr'
import type { Baris } from './susun-foto'

export type KeFoto = { t: 'muat'; cari: Blob; baca: Blob; huruf: string; wasm: string } | { t: 'baca'; gambar: Gambar }
export type DariFoto = { t: 'siap' } | { t: 'maju'; n: number; dari: number } | { t: 'hasil'; baris: Baris[] } | { t: 'galat'; pesan: string }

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
      ort.env.wasm.numThreads = 1
      ort.env.wasm.wasmPaths = { wasm: m.wasm }
      const buat = async (b: Blob) => ort.InferenceSession.create(new Uint8Array(await b.arrayBuffer()), { executionProviders: ['wasm'] })
      const cari = await buat(m.cari)
      sesi = { cari, baca: await buat(m.baca), huruf: [...m.huruf, ' '] }
      return kirim({ t: 'siap' })
    }
    if (!sesi) throw new Error('belum dimuat')
    const d = siapkanDeteksi(m.gambar)
    const peta = await jalankan(sesi.cari, d.data, [1, 3, d.h, d.w])
    const kotak = cariKotak(peta.data as Float32Array, d.w, d.h, m.gambar)
      .sort((a, b) => b.w * b.h - a.w * a.h)
      .slice(0, 150)
    const baris: Baris[] = []
    for (const [i, k] of kotak.entries()) {
      const g = siapkanBaca(m.gambar, k)
      const o = await jalankan(sesi.baca, g.data, [1, 3, 48, g.w])
      const u = urai(o.data as Float32Array, o.dims[1]!, o.dims[2]!, sesi.huruf)
      if (u.teks) baris.push({ ...k, teks: u.teks, nilai: u.yakin })
      kirim({ t: 'maju', n: i + 1, dari: kotak.length })
    }
    kirim({ t: 'hasil', baris })
  } catch (err) {
    kirim({ t: 'galat', pesan: String(err) })
  }
}
