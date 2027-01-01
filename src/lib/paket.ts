import { useSyncExternalStore } from 'react'
import wasmUrl from '@wllama/wllama/esm/wasm/wllama.wasm?url'
import { PAKET } from '../data/paket'

/**
 * Paket offline 1,1 GB. Disimpan sebagai potongan 16 MB di penyimpanan privat browser,
 * jadi unduhan yang putus bisa dilanjutkan dan tiap potongan dicek keasliannya.
 */
export type Fase = 'cek' | 'tidak-didukung' | 'belum' | 'unduh' | 'siap' | 'gagal'
export interface StatusPaket {
  fase: Fase
  bytes: number
  pesan?: string
}

export const TOTAL = PAKET.total
export { wasmUrl }

let status: StatusPaket = { fase: 'cek', bytes: 0 }
const pendengar = new Set<() => void>()
function ubah(s: StatusPaket) {
  status = s
  pendengar.forEach((f) => f())
}
export const statusPaket = () => status
export const usePaket = () => useSyncExternalStore((f) => (pendengar.add(f), () => pendengar.delete(f)), statusPaket)

const ukuran = (i: number) => Math.min(PAKET.potong, PAKET.total - i * PAKET.potong)
const nama = (i: number) => String(i).padStart(3, '0')

function didukung() {
  const ram = (navigator as { deviceMemory?: number }).deviceMemory
  return (
    typeof WebAssembly === 'object' &&
    typeof navigator.storage?.getDirectory === 'function' &&
    typeof FileSystemFileHandle === 'function' &&
    'createWritable' in FileSystemFileHandle.prototype &&
    (ram === undefined || ram >= 4)
  )
}

const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(PAKET.folder, { create: true })

/** Potongan hanya muncul di folder setelah selesai ditulis, jadi ukuran yang pas berarti utuh. */
async function berkas(dir: FileSystemDirectoryHandle, i: number): Promise<File | null> {
  try {
    const f = await (await dir.getFileHandle(nama(i))).getFile()
    return f.size === ukuran(i) ? f : null
  } catch {
    return null
  }
}

async function semua(): Promise<(File | null)[]> {
  const dir = await folder()
  return Promise.all(PAKET.sha256.map((_, i) => berkas(dir, i)))
}

export async function cekPaket(): Promise<void> {
  if (!didukung()) return ubah({ fase: 'tidak-didukung', bytes: 0 })
  try {
    const ada = await semua()
    if (status.fase === 'unduh') return
    ubah({ fase: ada.every(Boolean) ? 'siap' : 'belum', bytes: ada.reduce((n, f) => n + (f?.size ?? 0), 0) })
  } catch {
    ubah({ fase: 'tidak-didukung', bytes: 0 })
  }
}

/** Blob gabungan hanya menunjuk ke file di penyimpanan, tidak memuat 1 GB ke memori. */
export async function isiPaket(): Promise<Blob> {
  const ada = await semua()
  if (!ada.every((f) => f !== null)) {
    await cekPaket()
    throw new Error('paket tidak lengkap')
  }
  return new Blob(ada as File[])
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms))

class Gagal extends Error {}

async function ambil(dir: FileSystemDirectoryHandle, i: number, signal: AbortSignal, maju: (n: number) => void) {
  const n = ukuran(i)
  const awal = i * PAKET.potong
  for (let coba = 1; ; coba++) {
    try {
      const res = await fetch(PAKET.url, { headers: { range: `bytes=${awal}-${awal + n - 1}` }, cache: 'no-store', signal })
      if (res.status !== 206 || !res.body) {
        void res.body?.cancel()
        throw new Error('status ' + res.status)
      }
      const data = new Uint8Array(n)
      let at = 0
      for (const r = res.body.getReader(); ; ) {
        const { done, value } = await r.read()
        if (done) break
        if (at + value.length > n) throw new Error('kelebihan isi')
        data.set(value, at)
        maju((at += value.length))
      }
      if (at !== n || hex(await crypto.subtle.digest('SHA-256', data)) !== PAKET.sha256[i]) throw new Error('isi tidak cocok')
      const w = await (await dir.getFileHandle(nama(i), { create: true })).createWritable()
      try {
        await w.write(data)
        await w.close()
      } catch (e) {
        await w.abort().catch(() => {})
        throw (e as DOMException).name === 'QuotaExceededError' ? new Gagal('Ruang penyimpanan HP penuh. Kosongkan sekitar 1,5 GB, lalu lanjutkan.') : e
      }
      return
    } catch (e) {
      maju(0)
      if (signal.aborted || e instanceof Gagal || coba === 5) throw e
      await jeda(1000 * 2 ** coba)
    }
  }
}

/** Mesin 10 MB ikut disimpan di cache aplikasi, supaya terbuka lagi tanpa internet. */
async function simpanMesin() {
  const cache = (await caches.keys()).find((k) => k.startsWith('tt-'))
  if (cache && !(await caches.match(wasmUrl))) await (await caches.open(cache)).add(wasmUrl)
}

let henti: AbortController | null = null
export const jedaUnduh = () => henti?.abort()

export async function unduhPaket(): Promise<void> {
  if (status.fase === 'unduh' || status.fase === 'siap') return
  const c = (henti = new AbortController())
  ubah({ fase: 'unduh', bytes: status.bytes })
  let layar: WakeLockSentinel | undefined
  try {
    const ada = await semua()
    const berjalan = new Map<number, number>(ada.map((f, i) => [i, f?.size ?? 0]))
    const bytes = () => [...berjalan.values()].reduce((a, b) => a + b, 0)
    const { quota = Infinity, usage = 0 } = await navigator.storage.estimate()
    if (quota - usage < TOTAL - bytes() + 50e6) throw new Gagal('Ruang penyimpanan HP tidak cukup. Kosongkan sekitar 1,5 GB, lalu coba lagi.')
    await navigator.storage.persist?.().catch(() => false)
    layar = await navigator.wakeLock?.request('screen').catch(() => undefined)
    await simpanMesin()

    const dir = await folder()
    const antre = ada.flatMap((f, i) => (f ? [] : [i]))
    let terakhir = 0
    await Promise.all(
      [0, 1, 2].map(async () => {
        for (let i = antre.shift(); i !== undefined && !c.signal.aborted; i = antre.shift()) {
          const ini = i
          await ambil(dir, ini, c.signal, (n) => {
            berjalan.set(ini, n)
            if (Date.now() - terakhir < 250 || c.signal.aborted) return
            terakhir = Date.now()
            ubah({ fase: 'unduh', bytes: bytes() })
          })
        }
      }),
    )
    status = { fase: 'belum', bytes: bytes() }
    await cekPaket()
  } catch (e) {
    const dijeda = c.signal.aborted
    c.abort()
    status = { fase: 'belum', bytes: 0 }
    await cekPaket()
    if (!dijeda) ubah({ ...status, fase: 'gagal', pesan: e instanceof Gagal ? e.message : 'Unduhan terputus. Yang sudah masuk tetap tersimpan, tinggal lanjutkan.' })
  } finally {
    void layar?.release().catch(() => {})
  }
}

export async function hapusPaket(): Promise<void> {
  henti?.abort()
  await (await navigator.storage.getDirectory()).removeEntry(PAKET.folder, { recursive: true }).catch(() => {})
  await cekPaket()
}

if (typeof navigator !== 'undefined' && typeof document !== 'undefined') void cekPaket()
