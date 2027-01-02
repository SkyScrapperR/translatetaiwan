import type { Wllama } from '@wllama/wllama'
import { terjemahBagian } from './alur'
import { mudahkan, pecah } from './istilah'
import { cariKoreksi } from './koreksi'
import { cariFrasa } from './match'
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

/** HP biasanya punya inti cepat dan inti hemat; memakai semuanya malah memperlambat. Cek HP mengukur yang tercepat. */
export const intiBawaan = (punya = navigator.hardwareConcurrency || 4) => Math.max(2, Math.min(4, Math.floor(punya / 2)))
export function pilihanInti(punya = navigator.hardwareConcurrency || 4): number[] {
  const awal = intiBawaan(punya)
  return [...new Set([awal, 2, punya >= 8 ? 6 : punya - 1])].filter((n) => n >= 2 && n <= punya)
}

async function muat(inti = getState().inti || intiBawaan()): Promise<Wllama> {
  const [{ Wllama, LoggerWithoutDebug }, isi] = await Promise.all([import('@wllama/wllama'), isiBerkas('terjemah', 'model')])
  const w = new Wllama({ default: new URL(wllamaUrl, location.href).href }, { logger: LoggerWithoutDebug })
  // Aplikasi yang ditutup selagi di latar belakang bukan bukti memori penuh, jadi tandanya hanya ada selagi tampil.
  const tandai = () => (document.hidden ? ingat.lepas() : ingat.pasang())
  const pergi = () => ingat.lepas()
  tandai()
  document.addEventListener('visibilitychange', tandai)
  addEventListener('pagehide', pergi)
  try {
    await w.loadModel([isi], {
      n_ctx: 1024,
      n_batch: 256,
      n_gpu_layers: 0,
      n_threads: inti,
      // File aslinya salah menandai akhir kalimat. Entri kosong menutup daftar, syarat dari llama.cpp.
      kv_overrides: { 'tokenizer.ggml.eos_token_id': 'int:120020', '': 'int:0' },
    })
    return w
  } catch (e) {
    void w.exit().catch(() => {})
    throw e
  } finally {
    document.removeEventListener('visibilitychange', tandai)
    removeEventListener('pagehide', pergi)
    ingat.lepas()
  }
}

// Model lama harus benar-benar lepas dulu. Dua model sekaligus (2,6 GB) membuat Android menutup aplikasi.
let pelepasan: Promise<void> = Promise.resolve()

export function siapkan(inti?: number): Promise<Wllama> {
  if (!mesin) {
    const m = pelepasan.then(() => muat(inti))
    mesin = m
    m.catch(() => {
      if (mesin === m) mesin = null
    })
  }
  return mesin
}
export const sudahDimuat = () => mesin !== null

export function lepaskan(): Promise<void> {
  const m = mesin
  mesin = null
  if (m) pelepasan = pelepasan.then(async () => void (await (await m.catch(() => null))?.exit().catch(() => {})))
  return pelepasan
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

class Macet extends Error {}
/** Batas diam sebelum mesin dianggap macet: sebelum huruf pertama (model masih membaca kalimatnya), lalu antar huruf. */
const DIAM_AWAL = 60
const DIAM = 15
// Setelah tahu kecepatan HP ini, tidak perlu menunggu semenit penuh.
let awalTerlama = 0
const batasAwal = () => (awalTerlama ? Math.min(DIAM_AWAL, Math.max(20, awalTerlama * 6)) : DIAM_AWAL)

/**
 * Menjalankan model sekali. Mesinnya jarang sekali bisa berhenti menjawab selamanya (sekali dalam ratusan kalimat
 * saat diuji), dan tanpa penjaga aplikasi ikut menunggu selamanya. Detiknya dihitung hanya selagi layar menyala.
 */
async function hasilkan(w: Wllama, perintah: string, o: { maks: number; signal?: AbortSignal; teks?(t: string): void }): Promise<string> {
  o.signal?.throwIfAborted()
  let mentah = ''
  let diam = 0
  const mulai = performance.now()
  let macet = () => {}
  const buntu = new Promise<never>((_, gagal) => (macet = () => gagal(new Macet('mesin tidak menjawab'))))
  buntu.catch(() => {})
  const jam = setInterval(() => {
    if (!document.hidden && ++diam > (mentah ? DIAM : batasAwal())) macet()
  }, 1000)
  // Tombol Batal juga tidak boleh menunggu mesin yang macet. Di HP lambat, membaca kalimat saja bisa beberapa detik,
  // jadi batasnya mengikuti kecepatan HP supaya mesin yang sehat tidak ikut dimatikan.
  const batal = () => setTimeout(() => macet(), Math.max(8, awalTerlama * 2.5) * 1000)
  o.signal?.addEventListener('abort', batal, { once: true })
  const jalan = async () => {
    const alir = await w.createChatCompletion({ messages: [{ role: 'user', content: perintah }], max_tokens: o.maks, temperature: 0, stream: true, abortSignal: o.signal })
    for await (const c of alir) {
      diam = 0
      if (!mentah) awalTerlama = Math.max(awalTerlama, (performance.now() - mulai) / 1000)
      mentah += c.choices[0]?.delta.content ?? ''
      o.teks?.(mentah)
    }
  }
  try {
    await Promise.race([jalan(), buntu])
  } finally {
    clearInterval(jam)
    o.signal?.removeEventListener('abort', batal)
  }
  o.signal?.throwIfAborted()
  return mentah
}

/** Kalau mesinnya macet, mesin baru dinyalakan dan kalimatnya dicoba sekali lagi. */
async function tahanMacet(perintah: string, o: Parameters<typeof hasilkan>[2]): Promise<string> {
  try {
    return await hasilkan(await siapkan(), perintah, o)
  } catch (e) {
    if (!(e instanceof Macet)) throw e
    await lepaskan()
    o.signal?.throwIfAborted()
    return hasilkan(await siapkan(), perintah, o)
  }
}

// Model hanya bisa mengerjakan satu kalimat sekaligus.
let antre: Promise<unknown> = Promise.resolve()

export function terjemahLokal(text: string, from: Lang, to: Lang, o: { tone?: Tone; signal?: AbortSignal; onTahap?(t: Tahap): void } = {}): Promise<string> {
  const kerja = antre.then(async () => {
    o.signal?.throwIfAborted()
    sibuk++
    try {
      if (!sudahDimuat()) o.onTahap?.({ muat: true })
      await siapkan()
      const sopan = o.tone === 'tamu' || o.tone === 'atasan'
      const sendiri = getState().istilah
      let hasil = ''
      for (const bagian of pecah(mudahkan(text, from, to), from)) {
        o.signal?.throwIfAborted()
        if (!bagian.trim()) {
          hasil += bagian
          continue
        }
        const rapi = cariKoreksi(bagian, from, to) ?? cariFrasa(bagian, from, to)?.teks ?? await terjemahBagian(bagian.trim(), from, to, {
          sendiri,
          sopan,
          // Saat mengulang, hasil pertama tetap tampil sampai yang kedua selesai.
          jalan: (perintah, ulang) => tahanMacet(perintah, { maks: 400, signal: o.signal, teks: ulang ? undefined : (t) => o.onTahap?.({ teks: hasil + t }) }),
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

export interface Ukuran {
  inti: number
  muatMs: number
  kalimatMs: number
  hasil: string
}
const UJI = ['Kamar 302 sudah bersih, tetapi handuknya kurang dua.', 'Besok saya masuk kerja jam delapan pagi, lalu pulang jam lima sore.'] as const

/**
 * Memuat model dengan jumlah inti tertentu, lalu mengukur lama menerjemahkan. Kalimat pertama hanya pemanasan.
 * Yang jelas lebih lambat dari `tercepat` dihentikan di tengah dan dianggap kalah.
 */
export function ukurKecepatan(inti: number, signal: AbortSignal, tercepat = Infinity): Promise<Ukuran> {
  const kerja = antre.then(async () => {
    signal.throwIfAborted()
    sibuk++
    try {
      await lepaskan()
      const a = performance.now()
      const w = await siapkan(inti)
      const b = performance.now()
      const batas = new AbortController()
      const jam = tercepat < Infinity ? setTimeout(() => batas.abort(), tercepat * 3 + 1000) : undefined
      const henti = AbortSignal.any([signal, batas.signal])
      const jalan = (perintah: string) => hasilkan(w, perintah, { maks: 80, signal: henti })
      try {
        const hasil = await terjemahBagian(UJI[0], 'id', 'zh', { jalan })
        const c = performance.now()
        await terjemahBagian(UJI[1], 'id', 'zh', { jalan })
        return { inti, muatMs: b - a, kalimatMs: performance.now() - c, hasil }
      } catch (e) {
        if (signal.aborted || !(batas.signal.aborted || e instanceof Macet)) throw e
        await lepaskan()
        return { inti, muatMs: b - a, kalimatMs: Infinity, hasil: '' }
      } finally {
        clearTimeout(jam)
      }
    } catch (e) {
      // Jangan tinggalkan model dengan jumlah inti yang sedang dicoba.
      await lepaskan()
      throw e
    } finally {
      sibuk--
    }
  })
  antre = kerja.catch(() => {})
  return kerja
}
