import { useSyncExternalStore } from 'react'
import type { Ingatan } from './latihan'
import type { ReadingMode, Translation } from './types'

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
  inti: 0,
  laporan: null,
  ajakanCekDitutup: false,
}

const KEY = 'translatetaiwan'
const MAX_RIWAYAT = 200

function load(): State {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) }
  } catch {
    return { ...DEFAULTS }
  }
}

let state = typeof localStorage === 'undefined' ? { ...DEFAULTS } : load()
const listeners = new Set<() => void>()

export function getState() {
  return state
}

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Penyimpanan penuh atau diblokir: aplikasi tetap jalan, hanya tidak diingat.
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
