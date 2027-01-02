import { useSyncExternalStore } from 'react'
import type { Ingatan } from './latihan'
import { LANGS, type ReadingMode, type Translation } from './types'

export type Pantangan = 'babi' | 'sapi' | 'seafood' | 'kacang' | 'susu' | 'telur' | 'alkohol' | 'semua daging'

export interface PlaceCard {
  key: string
  nama: string
  zh: string
  alamat: string
  telp?: string
}

export interface Saved extends Translation {
  at: number
}

/** Kalimat yang dibetulkan pengguna, dipakai lagi setiap kalimat yang sama muncul. */
export type Koreksi = Pick<Saved, 'source' | 'from' | 'to' | 'text' | 'at'>

/** Satu hasil pemeriksaan HP. */
export interface Butir {
  kunci: string
  nama: string
  hasil: 'baik' | 'awas' | 'gagal' | 'lewat'
  ket: string
  saran?: string
}
export interface Laporan {
  at: number
  versi: string
  hp: string
  butir: Butir[]
  /** Nama langkah yang sedang berjalan. Kalau masih terisi saat aplikasi dibuka lagi, langkah itulah yang menutup aplikasi. */
  sedang?: string
}

export interface State {
  baca: ReadingMode
  lajuSuara: number
  suaraOtomatis: boolean
  /** auto: suara HP dulu, suara aplikasi kalau HP tidak punya atau gagal. */
  suaraMandarin: 'auto' | 'hp' | 'aplikasi'
  pakaiMyMemory: boolean
  utamakanHp: boolean
  pantangan: Pantangan[]
  riwayat: Saved[]
  simpanan: Saved[]
  kartu: PlaceCard[]
  kurs: { rate: number; at: number } | null
  pin: string
  kunciGroq: string
  latihan: Record<string, Ingatan>
  /** Nama orang, tempat, atau istilah kerja yang diajarkan pengguna: [Indonesia, Mandarin]. */
  istilah: [id: string, zh: string][]
  /** Kalimat yang terjemahannya dibetulkan pengguna. */
  koreksi: Koreksi[]
  /** Jumlah inti prosesor tercepat untuk menerjemahkan di HP ini, hasil Cek HP. 0 berarti belum diukur. */
  inti: number
  laporan: Laporan | null
  /** Ajakan mencoba Cek HP setelah paket terpasang sudah ditutup. */
  ajakanCekDitutup: boolean
}

export const DEFAULTS: State = {
  baca: 'indo',
  lajuSuara: 0.9,
  suaraOtomatis: true,
  suaraMandarin: 'auto',
  pakaiMyMemory: true,
  utamakanHp: false,
  pantangan: [],
  riwayat: [],
  simpanan: [],
  kartu: [],
  kurs: null,
  pin: '',
  kunciGroq: '',
  latihan: {},
  istilah: [],
  koreksi: [],
  inti: 0,
  laporan: null,
  ajakanCekDitutup: false,
}

const KEY = 'translatetaiwan'
const MAX_RIWAYAT = 200

/** Isi yang rusak diganti bawaannya, supaya satu data yang salah tidak membuat aplikasi gagal dibuka terus. */
export function sehat(raw: unknown): State {
  const hasil: Record<string, unknown> = { ...DEFAULTS }
  if (raw && typeof raw === 'object')
    for (const [k, v] of Object.entries(raw)) {
      const d = (DEFAULTS as unknown as Record<string, unknown>)[k]
      if (!(k in DEFAULTS) || v === undefined) continue
      if (d === null ? v === null || (typeof v === 'object' && !Array.isArray(v)) : typeof v === typeof d && v !== null && Array.isArray(v) === Array.isArray(d)) hasil[k] = v
    }
  const s = hasil as unknown as State
  const utuh = (x: Koreksi) => !!x && typeof x.source === 'string' && typeof x.text === 'string' && x.from in LANGS && x.to in LANGS
  s.riwayat = s.riwayat.filter(utuh)
  s.simpanan = s.simpanan.filter(utuh)
  s.koreksi = s.koreksi.filter(utuh)
  s.istilah = s.istilah.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string')
  s.kartu = s.kartu.filter((x) => !!x && typeof x.zh === 'string' && typeof x.nama === 'string')
  if (s.laporan && !Array.isArray(s.laporan.butir)) s.laporan = null
  return s
}

function load(): State {
  try {
    return sehat(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return { ...DEFAULTS }
  }
}

let state = typeof localStorage === 'undefined' ? { ...DEFAULTS } : load()
const listeners = new Set<() => void>()
// Aplikasi yang terpasang dan tab Chrome memakai simpanan yang sama. Tanpa ini yang satu menimpa data yang lain.
if (typeof addEventListener === 'function')
  addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return
    state = load()
    listeners.forEach((l) => l())
  })

export function getState() {
  return state
}

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Penyimpanan penuh: riwayat lama dikorbankan supaya simpanan dan pengaturan tetap tercatat.
    try {
      localStorage.setItem(KEY, JSON.stringify((state = { ...state, riwayat: state.riwayat.slice(0, 20) })))
    } catch {
      // Penyimpanan diblokir: aplikasi tetap jalan, hanya tidak diingat.
    }
  }
  listeners.forEach((l) => l())
}

export function useStore(): State {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getState)
}

const same = (a: Translation, b: Translation) => a.source === b.source && a.from === b.from && a.to === b.to && a.text === b.text

export function addHistory(t: Translation) {
  setState((s) => ({ riwayat: [{ ...t, perluKunci: undefined, at: Date.now() }, ...s.riwayat.filter((r) => !same(r, t))].slice(0, MAX_RIWAYAT) }))
}

export function toggleSaved(t: Translation) {
  setState((s) => ({
    simpanan: s.simpanan.some((r) => same(r, t)) ? s.simpanan.filter((r) => !same(r, t)) : [{ ...t, at: Date.now() }, ...s.simpanan],
  }))
}

export const isSaved = (s: State, t: Translation) => s.simpanan.some((r) => same(r, t))
