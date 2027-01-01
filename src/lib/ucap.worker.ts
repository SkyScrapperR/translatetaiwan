import { keBunyi } from './ucap-bunyi'
import { bukaModel, ucapkan, type ModelSuara } from './ucap-model'

export type KeUcap = { no: number; teks: string; laju: number; url: string } | { no: number; henti: true }
export type DariUcap = { no: number; x: Float32Array } | { no: number; usai: true } | { no: number; galat: string }

// Kalimat pendek seperti 不要辣 kurang jelas kalau berdiri sendiri. Model diberi kalimat pengantar dan penutup,
// lalu keduanya dipotong sebelum diputar.
const PENDEK = 40
const DEPAN = keBunyi('你好，')[0]!.slice(0, -1)
const BELAKANG = keBunyi('對。')[0]!.slice(1)
const SPASI = 16

let model: Promise<ModelSuara> | undefined
let terbaru = 0
const napas = () => new Promise<void>((r) => setTimeout(r))

function satu(m: ModelSuara, bunyi: number[], laju: number): Float32Array {
  if (bunyi.length > PENDEK) return ucapkan(m, bunyi, laju)
  return ucapkan(m, [...DEPAN, SPASI, ...bunyi.slice(1, -1), SPASI, ...BELAKANG], laju, DEPAN.length - 1, BELAKANG.length + 1)
}

self.onmessage = async (e: MessageEvent<KeUcap>) => {
  const { no } = e.data
  terbaru = no
  if ('henti' in e.data) return
  const { teks, laju, url } = e.data
  try {
    model ??= fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('suara ' + r.status))))
      .then(bukaModel)
    const m = await model
    for (const b of keBunyi(teks)) {
      // Permintaan baru membatalkan yang lama di antara kalimat.
      await napas()
      if (terbaru !== no) return
      const x = satu(m, b, laju)
      postMessage({ no, x } satisfies DariUcap, { transfer: [x.buffer] })
    }
    postMessage({ no, usai: true } satisfies DariUcap)
  } catch (g) {
    model = undefined
    postMessage({ no, galat: String(g) } satisfies DariUcap)
  }
}
