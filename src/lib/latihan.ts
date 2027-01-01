import { PHRASES } from '../data/phrases'
import { getState, setState, type State } from './store'

/** Kartu hafalan dengan jarak ulang yang makin panjang setiap kali berhasil diingat. */
export interface Kartu {
  zh: string
  id: string
  catatan?: string
  /** Kalimat yang biasanya didengar: latihannya menebak arti dari suaranya. */
  dengar: boolean
}
export interface Ingatan {
  tingkat: number
  lagi: number
}

const HARI = 864e5
const JARAK = [0, 1, 3, 7, 16, 35, 90]
export const PER_SESI = 10
/** Yang dipakai bekerja didahulukan. */
const URUTAN = ['sapa', 'dapur', 'tamu', 'paham', 'shift', 'kamar', 'makan', 'sehat', 'mess', 'jalan', 'belanja', 'kenalan', 'wisata']

function semuaKartu(s: State): Kartu[] {
  const simpanan = s.simpanan.flatMap((t): Kartu[] =>
    t.to === 'zh' ? [{ zh: t.text, id: t.source, catatan: t.tip, dengar: false }] : t.from === 'zh' ? [{ zh: t.source, id: t.text, dengar: true }] : [],
  )
  const frasa = URUTAN.flatMap((k) => PHRASES.filter((p) => p.cat === k && !p.bahasa)).map((p): Kartu => ({ zh: p.zh, id: p.id, catatan: p.note, dengar: p.dengar }))
  const ada = new Set<string>()
  return [...simpanan, ...frasa].filter((k) => [...k.zh].length <= 24 && !ada.has(k.zh) && ada.add(k.zh))
}

/** Yang sudah waktunya diulang dulu, sisanya diisi kartu baru. */
export function sesiBaru(s: State, kini = Date.now()): Kartu[] {
  const semua = semuaKartu(s)
  const ulang = semua.filter((k) => s.latihan[k.zh] && s.latihan[k.zh]!.lagi <= kini).sort((a, b) => s.latihan[a.zh]!.lagi - s.latihan[b.zh]!.lagi)
  const baru = semua.filter((k) => !s.latihan[k.zh])
  return [...ulang.slice(0, PER_SESI), ...baru].slice(0, PER_SESI)
}

export function catat(zh: string, hafal: boolean, kini = Date.now()) {
  const lama = getState().latihan[zh]
  const tingkat = hafal ? Math.min(JARAK.length - 1, (lama?.tingkat ?? 0) + 1) : 0
  setState((s) => ({ latihan: { ...s.latihan, [zh]: { tingkat, lagi: kini + JARAK[tingkat]! * HARI } } }))
}

export function ringkasLatihan(s: State, kini = Date.now()) {
  const n = Object.values(s.latihan)
  return { hafal: n.filter((x) => x.tingkat >= 2).length, ulang: n.filter((x) => x.lagi <= kini).length, mulai: n.length }
}
