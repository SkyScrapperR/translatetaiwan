import type { Wllama } from '@wllama/wllama'
import { terjemahBagian } from './alur'
import { mudahkan, pecah } from './istilah'
import { isiBerkas, paketSiap, wllamaUrl } from './paket'
import { getState } from './store'
import type { Lang, Tone } from './types'

/** Penerjemah yang berjalan di HP. Model dimuat saat pertama dipakai dan dilepas kalau aplikasi lama ditinggal. */
export type Tahap = { muat: true } | { teks: string }

const TANDA = 'translatetaiwan-memuat'
const ingat = {
  ada: () => {
    try {
      return !!localStorage.getItem(TANDA)
    } catch {
      return false
    }
  },
  pasang: () => {
    try {
      localStorage.setItem(TANDA, '1')
    } catch {
      // Tanpa penanda, aplikasi hanya kehilangan pesan "memori penuh".
    }
  },
  lepas: () => {
    try {
      localStorage.removeItem(TANDA)
    } catch {
      // idem
    }
  },
}

// Kalau memori habis, Android menutup halaman tanpa pesan. Penanda yang tertinggal membuktikannya.
let pernahTutup = ingat.ada()
export const pernahTertutup = () => pernahTutup
export function maafkan() {
  pernahTutup = false
  ingat.lepas()
}
export const lokalSiap = () => paketSiap('terjemah') && !pernahTutup

let mesin: Promise<Wllama> | null = null

async function muat(): Promise<Wllama> {
  const [{ Wllama, LoggerWithoutDebug }, isi] = await Promise.all([import('@wllama/wllama'), isiBerkas('terjemah', 'model')])
  const w = new Wllama({ default: new URL(wllamaUrl, location.href).href }, { logger: LoggerWithoutDebug })
  ingat.pasang()
  const pergi = () => ingat.lepas()
  addEventListener('pagehide', pergi)
  try {
    await w.loadModel([isi], {
      n_ctx: 1024,
      n_batch: 256,
      n_gpu_layers: 0,
      // HP biasanya punya 4 inti cepat dan 4 inti hemat; memakai semuanya malah memperlambat.
      n_threads: Math.max(2, Math.min(4, Math.floor((navigator.hardwareConcurrency || 4) / 2))),
      // File aslinya salah menandai akhir kalimat. Entri kosong menutup daftar, syarat dari llama.cpp.
      kv_overrides: { 'tokenizer.ggml.eos_token_id': 'int:120020', '': 'int:0' },
    })
    return w
  } catch (e) {
    void w.exit().catch(() => {})
    throw e
  } finally {
    removeEventListener('pagehide', pergi)
    ingat.lepas()
  }
}

export function siapkan(): Promise<Wllama> {
  if (!mesin) {
    const m = muat()
    mesin = m
    m.catch(() => {
      if (mesin === m) mesin = null
    })
  }
  return mesin
}
export const sudahDimuat = () => mesin !== null

export async function lepaskan() {
  const m = mesin
  mesin = null
  await (await m?.catch(() => null))?.exit().catch(() => {})
}

let sibuk = 0
/** Melepas model sebelum membuka kamera, kecuali RAM-nya lega. Model dimuat lagi saat dibutuhkan. */
export function longgarkan() {
  const ram = (navigator as { deviceMemory?: number }).deviceMemory
  if (mesin && !sibuk && !(ram && ram > 8)) void lepaskan()
}
if (typeof document !== 'undefined') {
  let t: ReturnType<typeof setTimeout> | undefined
  document.addEventListener('visibilitychange', () => {
    clearTimeout(t)
    if (document.hidden && mesin) t = setTimeout(() => !sibuk && void lepaskan(), 120_000)
  })
}

// Model hanya bisa mengerjakan satu kalimat sekaligus.
let antre: Promise<unknown> = Promise.resolve()

export function terjemahLokal(text: string, from: Lang, to: Lang, o: { tone?: Tone; signal?: AbortSignal; onTahap?(t: Tahap): void } = {}): Promise<string> {
  const kerja = antre.then(async () => {
    o.signal?.throwIfAborted()
    sibuk++
    try {
      if (!sudahDimuat()) o.onTahap?.({ muat: true })
      const w = await siapkan()
      const sopan = o.tone === 'tamu' || o.tone === 'atasan'
      const sendiri = getState().istilah
      let hasil = ''
      for (const bagian of pecah(mudahkan(text, from), from)) {
        o.signal?.throwIfAborted()
        if (!bagian.trim()) {
          hasil += bagian
          continue
        }
        const rapi = await terjemahBagian(bagian.trim(), from, to, {
          sendiri,
          sopan,
          jalan: async (perintah, ulang) => {
            o.signal?.throwIfAborted()
            let mentah = ''
            const alir = await w.createChatCompletion({
              messages: [{ role: 'user', content: perintah }],
              max_tokens: 400,
              temperature: 0,
              stream: true,
              abortSignal: o.signal,
            })
            for await (const c of alir) {
              mentah += c.choices[0]?.delta.content ?? ''
              // Saat mengulang, hasil pertama tetap tampil sampai yang kedua selesai.
              if (!ulang) o.onTahap?.({ teks: hasil + mentah })
            }
            o.signal?.throwIfAborted()
            return mentah
          },
        })
        if (!rapi) throw new Error('hasil kosong')
        hasil += (hasil && to !== 'zh' && !/\s$/.test(hasil) ? ' ' : '') + rapi
      }
      return hasil.trim()
    } finally {
      sibuk--
    }
  })
  antre = kerja.catch(() => {})
  return kerja
}
