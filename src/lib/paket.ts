import { useSyncExternalStore } from 'react'
import wllamaUrl from '@wllama/wllama/esm/wasm/wllama.wasm?url'
import ortUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url&no-inline'
import tinyUrl from '../assets/tinyasr/tinyasr.wasm?url'
import tinyRelaxedUrl from '../assets/tinyasr/tinyasr-relaxed.wasm?url'
import { PAKET, POTONG, type Berkas, type NamaPaket } from '../data/paket'

/**
 * Paket offline: suara, foto, dan terjemahan. Tiap berkas disimpan sebagai potongan 16 MB di penyimpanan
 * privat browser, jadi unduhan yang putus bisa dilanjutkan dan tiap potongan dicek keasliannya.
 */
export type { NamaPaket }
export type Fase = 'cek' | 'diam' | 'unduh' | 'gagal'
export interface Bagian {
  bytes: number
  total: number
  siap: boolean
  /** Apakah HP dan browser ini sanggup menjalankannya. */
  bisa: boolean
}
export type StatusPaket = Record<NamaPaket, Bagian> & { fase: Fase; pesan?: string }

/** Yang kecil lebih dulu, supaya suara dan foto sudah bisa dipakai selagi terjemahan masih diunduh. */
export const URUTAN: NamaPaket[] = ['suara', 'foto', 'terjemah']
export { wllamaUrl, ortUrl, ortMjsUrl, tinyUrl, tinyRelaxedUrl }

interface Potong {
  paket: NamaPaket
  url: string
  nama: string
  awal: number
  n: number
  sha256: string
}
const namaPotong = (berkas: string, i: number) => (berkas === 'model' ? '' : berkas + '-') + String(i).padStart(3, '0')
const potongan = (paket: NamaPaket, hanya?: string): Potong[] =>
  Object.entries(PAKET[paket].berkas)
    .filter(([b]) => !hanya || b === hanya)
    .flatMap(([b, f]: [string, Berkas]) =>
      f.sha256.map((sha256, i) => ({ paket, url: f.url, nama: namaPotong(b, i), awal: i * POTONG, n: Math.min(POTONG, f.ukuran - i * POTONG), sha256 })),
    )
export const ukuranPaket = (p: NamaPaket) => Object.values(PAKET[p].berkas).reduce((n, f) => n + f.ukuran, 0)

const kosong = (bisa: Record<NamaPaket, boolean>): Record<NamaPaket, Bagian> =>
  Object.fromEntries(URUTAN.map((p) => [p, { bytes: 0, total: ukuranPaket(p), siap: false, bisa: bisa[p] }])) as Record<NamaPaket, Bagian>

const tidak = { suara: false, foto: false, terjemah: false }
let status: StatusPaket = { fase: 'cek', ...kosong(tidak) }
const pendengar = new Set<() => void>()
function ubah(s: StatusPaket) {
  status = s
  pendengar.forEach((f) => f())
}
export const statusPaket = () => status
export const paketSiap = (p: NamaPaket) => status[p].siap && status[p].bisa
export const usePaket = () => useSyncExternalStore((f) => (pendengar.add(f), () => pendengar.delete(f)), statusPaket)

/** Semua browser di iPhone dan iPad memakai mesin Safari dengan jatah memori yang ketat. */
export const diIPhone = () =>
  typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))

function kemampuan(): Record<NamaPaket, boolean> {
  const simpan =
    typeof WebAssembly === 'object' &&
    typeof navigator.storage?.getDirectory === 'function' &&
    typeof FileSystemFileHandle === 'function' &&
    'createWritable' in FileSystemFileHandle.prototype
  if (!simpan) return tidak
  const ram = (navigator as { deviceMemory?: number }).deviceMemory
  return {
    suara: !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode === 'function',
    foto: true,
    terjemah: ram === undefined || ram >= 4,
  }
}

const folder = async (p: NamaPaket) => (await navigator.storage.getDirectory()).getDirectoryHandle(PAKET[p].folder, { create: true })

/** Potongan hanya muncul di folder setelah selesai ditulis, jadi ukuran yang pas berarti utuh. */
async function berkas(dir: FileSystemDirectoryHandle, p: Potong): Promise<File | null> {
  try {
    const f = await (await dir.getFileHandle(p.nama)).getFile()
    return f.size === p.n ? f : null
  } catch {
    return null
  }
}

async function ada(p: NamaPaket, hanya?: string): Promise<(File | null)[]> {
  const dir = await folder(p)
  return Promise.all(potongan(p, hanya).map((x) => berkas(dir, x)))
}

async function hitung(): Promise<Record<NamaPaket, Bagian>> {
  const out = kosong(kemampuan())
  for (const p of URUTAN) {
    if (!out[p].bisa) continue
    const f = await ada(p)
    out[p].bytes = f.reduce((n, x) => n + (x?.size ?? 0), 0)
    out[p].siap = f.every(Boolean)
  }
  return out
}

export async function cekPaket(): Promise<void> {
  try {
    const b = await hitung()
    if (status.fase !== 'unduh') ubah({ fase: 'diam', ...b })
  } catch {
    ubah({ fase: 'diam', ...kosong(tidak) })
  }
}

/** Blob gabungan hanya menunjuk ke file di penyimpanan, tidak memuat 1 GB ke memori. */
export async function isiBerkas(p: NamaPaket, nama: string): Promise<Blob> {
  const f = await ada(p, nama)
  if (!f.length || !f.every((x) => x !== null)) {
    await cekPaket()
    throw new Error('paket tidak lengkap')
  }
  return new Blob(f as File[])
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms))

class Gagal extends Error {}

async function ambil(p: Potong, signal: AbortSignal, maju: (n: number) => void) {
  for (let coba = 1; ; coba++) {
    try {
      const res = await fetch(p.url, { headers: { range: `bytes=${p.awal}-${p.awal + p.n - 1}` }, cache: 'no-store', signal })
      if (res.status !== 206 || !res.body) {
        void res.body?.cancel()
        throw new Error('status ' + res.status)
      }
      const data = new Uint8Array(p.n)
      let at = 0
      for (const r = res.body.getReader(); ; ) {
        const { done, value } = await r.read()
        if (done) break
        if (at + value.length > p.n) throw new Error('kelebihan isi')
        data.set(value, at)
        maju((at += value.length))
      }
      if (at !== p.n || hex(await crypto.subtle.digest('SHA-256', data)) !== p.sha256) throw new Error('isi tidak cocok')
      const w = await (await (await folder(p.paket)).getFileHandle(p.nama, { create: true })).createWritable()
      try {
        await w.write(data)
        await w.close()
      } catch (e) {
        await w.abort().catch(() => {})
        throw (e as DOMException).name === 'QuotaExceededError' ? new Gagal('Ruang penyimpanan HP penuh. Kosongkan dulu, lalu lanjutkan.') : e
      }
      return
    } catch (e) {
      maju(0)
      if (signal.aborted || e instanceof Gagal || coba === 5) throw e
      await jeda(1000 * 2 ** coba)
    }
  }
}

/** Mesin tiap paket ikut disimpan di cache aplikasi, supaya terbuka lagi tanpa internet. */
async function simpanMesin(p: NamaPaket) {
  // Selagi aplikasi diperbarui ada dua simpanan. Diisi keduanya, karena yang lama sebentar lagi dibuang.
  for (const k of (await caches.keys()).filter((k) => k.startsWith('tt-'))) {
    const c = await caches.open(k)
    for (const url of { terjemah: [wllamaUrl], foto: [ortUrl, ortMjsUrl], suara: [tinyUrl, tinyRelaxedUrl] }[p]) {
      if (await c.match(url)) continue
      const ada = await caches.match(url)
      await (ada ? c.put(url, ada) : c.add(url))
    }
  }
}

/** Mesin yang hilang dari simpanan diambil lagi selagi ada internet, supaya mode pesawat tidak tiba-tiba gagal. */
async function lengkapiMesin() {
  if (!navigator.onLine || typeof caches === 'undefined' || !navigator.serviceWorker?.controller) return
  for (const p of URUTAN) if (status[p].siap) await simpanMesin(p).catch(() => {})
}

type Jaringan = EventTarget & { type?: string }
const jaringan = () => (globalThis.navigator as Navigator & { connection?: Jaringan })?.connection
/** Hanya Android yang memberi tahu jenis sambungannya. */
export const pakaiSeluler = () => jaringan()?.type === 'cellular'

let henti: AbortController | null = null
/** Unduhan yang putus sendiri, bukan dijeda pengguna. Dilanjutkan begitu Wi-Fi kembali. */
let tertunda: NamaPaket[] | null = null
let bolehSeluler = false
export const jedaUnduh = () => {
  tertunda = null
  henti?.abort()
}
const PINDAH_SELULER = 'Wi-Fi terputus dan HP pindah ke data seluler, jadi unduhannya dijeda supaya kuotamu tidak habis. Nanti dilanjutkan sendiri kalau Wi-Fi kembali.'
function sambunganBerubah() {
  if (status.fase === 'unduh' && pakaiSeluler() && !bolehSeluler) henti?.abort(new Gagal(PINDAH_SELULER))
  else if (tertunda && status.fase === 'gagal' && navigator.onLine && !document.hidden && (!pakaiSeluler() || bolehSeluler)) void unduhPaket(tertunda, bolehSeluler)
}
if (typeof document !== 'undefined') {
  jaringan()?.addEventListener?.('change', sambunganBerubah)
  addEventListener('online', sambunganBerubah)
  document.addEventListener('visibilitychange', sambunganBerubah)
}

export async function unduhPaket(mau: NamaPaket[] = URUTAN, seluler = false): Promise<void> {
  if (status.fase === 'unduh' || status.fase === 'cek') return
  const pilih = URUTAN.filter((p) => mau.includes(p) && status[p].bisa && !status[p].siap)
  if (!pilih.length) return
  const c = (henti = new AbortController())
  tertunda = pilih
  bolehSeluler = seluler
  ubah({ ...status, fase: 'unduh', pesan: undefined })
  let layar: WakeLockSentinel | undefined
  try {
    const berjalan = new Map<Potong, number>()
    const antre: Potong[] = []
    for (const p of pilih) {
      const f = await ada(p)
      potongan(p).forEach((x, i) => {
        berjalan.set(x, f[i]?.size ?? 0)
        if (!f[i]) antre.push(x)
      })
    }
    const sisa = antre.reduce((n, x) => n + x.n, 0)
    const { quota = Infinity, usage = 0 } = await navigator.storage.estimate()
    if (quota - usage < sisa + 50e6) throw new Gagal(`Ruang penyimpanan HP tidak cukup. Kosongkan sekitar ${tulisUkuran(sisa + 300e6)}, lalu coba lagi.`)
    await navigator.storage.persist?.().catch(() => false)
    layar = await navigator.wakeLock?.request('screen').catch(() => undefined)
    for (const p of pilih) await simpanMesin(p)

    const beres = new Set([...berjalan].filter(([x, n]) => n === x.n).map(([x]) => x))
    const lapor = () => {
      const b = { ...status }
      for (const p of pilih) {
        const punya = [...berjalan.keys()].filter((x) => x.paket === p)
        b[p] = { ...b[p], bytes: punya.reduce((n, x) => n + berjalan.get(x)!, 0), siap: punya.every((x) => beres.has(x)) }
      }
      ubah({ ...b, fase: 'unduh' })
    }
    let terakhir = 0
    await Promise.all(
      [0, 1, 2].map(async () => {
        for (let x = antre.shift(); x && !c.signal.aborted; x = antre.shift()) {
          const ini = x
          await ambil(ini, c.signal, (n) => {
            berjalan.set(ini, n)
            if (Date.now() - terakhir < 250 || c.signal.aborted) return
            terakhir = Date.now()
            lapor()
          })
          beres.add(ini)
          lapor()
        }
      }),
    )
    c.signal.throwIfAborted()
    tertunda = null
    status = { ...status, fase: 'diam' }
    await cekPaket()
  } catch (e) {
    const alasan = c.signal.reason instanceof Gagal ? c.signal.reason : e
    const dijeda = c.signal.aborted && !(c.signal.reason instanceof Gagal)
    // Ruang penuh tidak akan sembuh sendiri.
    if (alasan instanceof Gagal && alasan.message !== PINDAH_SELULER) tertunda = null
    c.abort()
    status = { ...status, fase: 'diam' }
    await cekPaket()
    if (!dijeda) ubah({ ...status, fase: 'gagal', pesan: alasan instanceof Gagal ? alasan.message : 'Unduhan terputus. Yang sudah masuk tetap tersimpan, dan dilanjutkan sendiri begitu sambungannya kembali.' })
  } finally {
    void layar?.release().catch(() => {})
  }
}

/** Mencocokkan isi paket dengan sidik jarinya. Potongan yang rusak dibuang supaya bisa diunduh ulang. */
export async function periksaPaket(p: NamaPaket, signal: AbortSignal, maju: (bagian: number) => void): Promise<number> {
  const dir = await folder(p)
  const semua = potongan(p)
  let rusak = 0
  for (const [i, x] of semua.entries()) {
    signal.throwIfAborted()
    const f = await berkas(dir, x)
    if (f && hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())) !== x.sha256) {
      await dir.removeEntry(x.nama).catch(() => {})
      rusak++
    }
    maju((i + 1) / semua.length)
  }
  if (rusak) await cekPaket()
  return rusak
}

/** Apakah mesin dan halaman aplikasi sudah tersimpan, supaya terbuka di mode pesawat. */
export async function siapTanpaInternet(): Promise<boolean> {
  if (!navigator.serviceWorker?.controller) return false
  const perlu = ['/', ...(status.terjemah.siap ? [wllamaUrl] : []), ...(status.foto.siap ? [ortUrl, ortMjsUrl] : []), ...(status.suara.siap ? [tinyUrl] : [])]
  for (const u of perlu) if (!(await caches.match(u))) return false
  return true
}

export async function hapusPaket(p: NamaPaket): Promise<void> {
  jedaUnduh()
  await (await navigator.storage.getDirectory()).removeEntry(PAKET[p].folder, { recursive: true }).catch(() => {})
  await cekPaket()
}

export const tulisUkuran = (n: number) => (n >= 1e9 ? (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' GB' : Math.round(n / 1e6) + ' MB')

/** Selesai setelah isi penyimpanan diperiksa. Kiriman dari aplikasi lain datang sebelum itu, jadi perlu menunggu. */
export const paketDiperiksa: Promise<void> = typeof navigator !== 'undefined' && typeof document !== 'undefined' ? cekPaket() : Promise.resolve()
void paketDiperiksa.then(lengkapiMesin)
