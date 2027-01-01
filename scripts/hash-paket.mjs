/**
 * Membuat src/data/paket.ts: mengunduh tiap model dari versi yang dikunci, lalu mencatat SHA-256 per potongan.
 *   node scripts/hash-paket.mjs
 * Jalankan lagi hanya kalau DAFTAR berubah.
 */
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'

const POTONG = 16 * 1024 * 1024
const HF = 'https://huggingface.co/'
const SUARA = 'TelegramMessenger/TinyASR/resolve/688bb321efd4609a4ff1378647faba0a6ce4e48e/models/'
/** Folder berisi ringkasan versi: ganti namanya kalau modelnya diganti, supaya yang lama tidak tercampur. */
const DAFTAR = {
  suara: {
    folder: 'paket-tinyasr-10',
    berkas: { vad: SUARA + 'silero_vad.onnx.gz', id: SUARA + 'id-ms.tzf.gz', zh: SUARA + 'zh.tzf.gz', en: SUARA + 'en-ru-uk.tzf.gz' },
  },
  foto: {
    folder: 'paket-ppocr6-small',
    berkas: {
      cari: 'PaddlePaddle/PP-OCRv6_small_det_onnx/resolve/28fe5895c24fd108c19eb3e8479f4ab385fbfc62/inference.onnx',
      baca: 'PaddlePaddle/PP-OCRv6_small_rec_onnx/resolve/b8f84f0b80c529de40b4fbb3544b84fa7233a513/inference.onnx',
    },
  },
  terjemah: {
    folder: 'paket-hymt3-q4ks',
    berkas: { model: 'mradermacher/Hy-MT3-1.8B-i1-GGUF/resolve/cd6e3cb93f4c2d90bcc474d1f2fd95ec2d52c2af/Hy-MT3-1.8B.i1-Q4_K_S.gguf' },
  },
}

const out = {}
for (const [nama, p] of Object.entries(DAFTAR)) {
  out[nama] = { folder: p.folder, berkas: {} }
  for (const [b, url] of Object.entries(p.berkas)) {
    const res = await fetch(HF + url)
    if (!res.ok) throw new Error(`${url} ${res.status}`)
    const sha256 = []
    let ukuran = 0
    let hash = createHash('sha256')
    let isi = 0
    for await (let data of res.body) {
      ukuran += data.length
      while (data.length) {
        const ambil = data.subarray(0, POTONG - isi)
        hash.update(ambil)
        isi += ambil.length
        data = data.subarray(ambil.length)
        if (isi === POTONG) {
          sha256.push(hash.digest('hex'))
          hash = createHash('sha256')
          isi = 0
        }
      }
    }
    if (isi) sha256.push(hash.digest('hex'))
    out[nama].berkas[b] = { url: HF + url, ukuran, sha256 }
    console.log(nama, b, ukuran)
  }
}
await writeFile(
  new URL('../src/data/paket.ts', import.meta.url),
  `// Dibuat oleh scripts/hash-paket.mjs, jangan diubah dengan tangan.
export interface Berkas {
  url: string
  ukuran: number
  sha256: string[]
}
export type NamaPaket = 'suara' | 'foto' | 'terjemah'
export const POTONG = ${POTONG}
export const PAKET: Record<NamaPaket, { folder: string; berkas: Record<string, Berkas> }> = ${JSON.stringify(out, null, 2)}
`,
)
