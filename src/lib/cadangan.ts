import { MAKS_KOREKSI } from './koreksi'
import { DEFAULTS, getState, setState, type State } from './store'

/** Data yang sayang kalau hilang. Kunci AI dan PIN sengaja tidak ikut, karena berkasnya bisa terkirim ke orang lain. */
const ISI = ['riwayat', 'simpanan', 'kartu', 'istilah', 'koreksi', 'latihan', 'pantangan', 'baca', 'lajuSuara', 'suaraOtomatis'] as const
type Isi = Pick<State, (typeof ISI)[number]>
const TANDA = 'translatetaiwan-cadangan'

export function buatCadangan(sekarang = new Date()): { nama: string; isi: string } {
  const s = getState()
  return {
    nama: `translatetaiwan-${sekarang.toISOString().slice(0, 10)}.json`,
    isi: JSON.stringify({ jenis: TANDA, dibuat: sekarang.toISOString(), data: Object.fromEntries(ISI.map((k) => [k, s[k]])) }),
  }
}

const teks = (x: unknown, maks = 16_000): x is string => typeof x === 'string' && x.length <= maks
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const BAHASA = ['id', 'zh', 'en']
const MESIN = ['frasa', 'koreksi', 'ai', 'paket', 'hp', 'mymemory']
const terjemahan = (x: unknown) =>
  obj(x) && teks(x.source) && teks(x.text) && BAHASA.includes(x.from as string) && BAHASA.includes(x.to as string) && MESIN.includes(x.engine as string) && typeof x.at === 'number' && (x.back === undefined || teks(x.back)) && (x.tip === undefined || teks(x.tip))
const SAH: { [K in keyof Isi]: (x: unknown) => boolean } = {
  riwayat: terjemahan,
  simpanan: terjemahan,
  kartu: (x) => obj(x) && teks(x.key, 100) && teks(x.nama, 200) && teks(x.zh, 200) && teks(x.alamat, 400) && (x.telp === undefined || teks(x.telp, 60)),
  istilah: (x) => Array.isArray(x) && x.length === 2 && x.every((t) => teks(t, 60) && !!t.trim()),
  koreksi: (x) => obj(x) && teks(x.source) && teks(x.text, 4000) && !!x.source.trim() && !!x.text.trim() && BAHASA.includes(x.from as string) && BAHASA.includes(x.to as string) && typeof x.at === 'number',
  latihan: (x) => obj(x) && typeof x.tingkat === 'number' && typeof x.lagi === 'number',
  pantangan: (x) => teks(x, 30),
  baca: (x) => ['indo', 'pinyin', 'zhuyin'].includes(x as string),
  lajuSuara: (x) => typeof x === 'number' && x >= 0.5 && x <= 1.5,
  suaraOtomatis: (x) => typeof x === 'boolean',
}

/** Menggabungkan cadangan dengan yang sudah ada. Isi yang rusak dilewati, yang sama tidak menjadi dobel. */
export function pulihkan(isi: string): { ok: true; jumlah: number } | { ok: false } {
  let d: unknown
  try {
    d = JSON.parse(isi)
  } catch {
    return { ok: false }
  }
  if (!obj(d) || d.jenis !== TANDA || !obj(d.data)) return { ok: false }
  const dari = d.data
  const daftar = <K extends 'riwayat' | 'simpanan' | 'kartu' | 'istilah' | 'koreksi' | 'pantangan'>(k: K) => (Array.isArray(dari[k]) ? (dari[k] as unknown[]).filter(SAH[k]) : []) as State[K]
  const gabung = <T,>(a: T[], b: T[], kunci: (x: T) => string) => [...new Map([...b, ...a].map((x) => [kunci(x), x])).values()]
  const s = getState()
  const kunciT = (x: State['riwayat'][number]) => [x.from, x.to, x.source, x.text].join('\0')
  const urut = (a: State['riwayat']) => a.sort((x, y) => y.at - x.at)
  const baru: Partial<State> = {
    riwayat: urut(gabung(s.riwayat, daftar('riwayat'), kunciT)).slice(0, 200),
    simpanan: urut(gabung(s.simpanan, daftar('simpanan'), kunciT)).slice(0, 1000),
    kartu: gabung(s.kartu, daftar('kartu'), (x) => x.key),
    istilah: gabung(s.istilah, daftar('istilah'), (x) => x[0].toLowerCase()).slice(0, 60),
    koreksi: gabung(s.koreksi, daftar('koreksi'), (x) => [x.from, x.to, x.source].join('\0')).sort((x, y) => y.at - x.at).slice(0, MAKS_KOREKSI),
    pantangan: gabung(s.pantangan, daftar('pantangan'), (x) => x).filter((x) => ['babi', 'sapi', 'seafood', 'kacang', 'susu', 'telur', 'alkohol', 'semua daging'].includes(x)),
    latihan: { ...(obj(dari.latihan) ? Object.fromEntries(Object.entries(dari.latihan).filter(([k, v]) => k.length < 200 && SAH.latihan(v))) : {}), ...s.latihan } as State['latihan'],
  }
  // Pilihan tampilan hanya diambil kalau di HP ini masih bawaan.
  for (const k of ['baca', 'lajuSuara', 'suaraOtomatis'] as const) if (s[k] === DEFAULTS[k] && SAH[k](dari[k])) Object.assign(baru, { [k]: dari[k] })
  setState(baru)
  return { ok: true, jumlah: daftar('simpanan').length + daftar('riwayat').length + daftar('kartu').length + daftar('istilah').length + daftar('koreksi').length }
}

/** Lewat menu Bagikan kalau bisa (Drive, LINE, email), selain itu diunduh. */
export async function kirimCadangan(): Promise<void> {
  const { nama, isi } = buatCadangan()
  const f = new File([isi], nama, { type: 'application/json' })
  if (navigator.canShare?.({ files: [f] })) {
    try {
      return await navigator.share({ files: [f], title: 'Cadangan Translate Taiwan' })
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(f)
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
