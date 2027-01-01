import { version } from '../../package.json'
import { angkaDigit } from './bahasa-chat'
import { deviceSupported } from './device'
import { bacaLokal } from './foto-lokal'
import { lepaskan, lokalSiap, maafkan, pilihanInti, ukurKecepatan, type Ukuran } from './lokal'
import { normalize } from './match'
import { diIPhone, paketSiap, periksaPaket, siapTanpaInternet, statusPaket, tulisUkuran, URUTAN } from './paket'
import { cobaSuaraHp, lupakanMacet, lupakanSuaraGagal } from './speech'
import { getState, setState, type Butir, type Laporan } from './store'
import { kenaliRekaman } from './suara-lokal'
import { buatSuara, LAJU } from './ucap'

/**
 * Cek HP: mencoba setiap bagian langsung di HP pemakai, lalu menyimpan pengaturan yang paling cepat.
 * Hasil tiap langkah langsung disimpan, supaya tetap ada kalau aplikasi tertutup karena memori penuh.
 */
export const LANGKAH = ['simpan', 'buka', 'utuh', 'suara-hp', 'suara', 'foto', 'terjemah', 'mik'] as const
export type Langkah = (typeof LANGKAH)[number]
export const NAMA: Record<Langkah, string> = {
  simpan: 'Ruang penyimpanan',
  buka: 'Terbuka di mode pesawat',
  utuh: 'Isi paket offline',
  'suara-hp': 'Suara Mandarin bawaan HP',
  suara: 'Suara aplikasi dan pengenal Mandarin',
  foto: 'Baca foto',
  terjemah: 'Terjemahan',
  mik: 'Mikrofon',
}

export const detik = (ms: number) => (ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' detik'
type Hasil = Omit<Butir, 'kunci' | 'nama'>
const TIDAK_BISA: Hasil = { hasil: 'lewat', ket: 'Browser ini belum bisa menyimpan paket offline.', saran: diIPhone() ? 'Perbarui iOS ke versi terbaru.' : 'Pakai Chrome versi terbaru.' }
const BELUM: Hasil = { hasil: 'lewat', ket: 'Paketnya belum terpasang.', saran: 'Pasang paket offline di atas, lalu cek lagi.' }

async function namaHp(): Promise<string> {
  const ua = (navigator as { userAgentData?: { getHighEntropyValues(h: string[]): Promise<{ model?: string; platform?: string; platformVersion?: string }>; brands?: { brand: string; version: string }[] } }).userAgentData
  const inti = `${navigator.hardwareConcurrency || '?'} inti`
  const ram = (navigator as { deviceMemory?: number }).deviceMemory
  const d = await ua?.getHighEntropyValues(['model', 'platformVersion']).catch(() => undefined)
  const chrome = ua?.brands?.find((b) => /Chrom/.test(b.brand))?.version
  const nama = d ? [d.model, `${d.platform ?? ''} ${d.platformVersion?.split('.')[0] ?? ''}`.trim(), chrome && 'Chrome ' + chrome] : [navigator.userAgent.match(/\(([^)]+)\)/)?.[1]]
  return [...nama, inti, ram && `RAM ${ram >= 8 ? '8 GB atau lebih' : 'sekitar ' + ram + ' GB'}`].filter(Boolean).join(', ')
}

async function simpan(): Promise<Hasil> {
  const { quota = 0, usage = 0 } = (await navigator.storage?.estimate?.()) ?? {}
  const tetap = (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.().catch(() => false))
  const kurang = URUTAN.reduce((n, p) => n + (statusPaket()[p].bisa ? statusPaket()[p].total - statusPaket()[p].bytes : 0), 0)
  const sisa = quota - usage
  if (kurang && sisa < kurang + 300e6) return { hasil: 'awas', ket: `Sisa ruang ${tulisUkuran(Math.max(0, sisa))}, paketnya masih butuh ${tulisUkuran(kurang)}.`, saran: 'Hapus beberapa foto atau aplikasi dulu.' }
  if (!tetap) return { hasil: 'awas', ket: `Cukup, sisa ${tulisUkuran(sisa)}. Tetapi browser boleh menghapus paketnya kalau HP hampir penuh.`, saran: 'Pasang aplikasi ke layar utama supaya paketnya tidak dihapus sendiri.' }
  return { hasil: 'baik', ket: `Cukup, sisa ${tulisUkuran(sisa)}. Paketnya dijaga browser.` }
}

async function buka(): Promise<Hasil> {
  return (await siapTanpaInternet())
    ? { hasil: 'baik', ket: 'Semua berkas aplikasi sudah tersimpan.' }
    : { hasil: 'awas', ket: 'Berkas aplikasinya belum lengkap tersimpan.', saran: 'Tutup lalu buka lagi aplikasinya sekali selagi ada internet.' }
}

async function utuh(signal: AbortSignal, maju: (n: number) => void): Promise<Hasil> {
  const ada = URUTAN.filter((p) => statusPaket()[p].siap)
  if (!URUTAN.some((p) => statusPaket()[p].bisa)) return TIDAK_BISA
  if (!ada.length) return BELUM
  const total = ada.reduce((n, p) => n + statusPaket()[p].total, 0)
  let sebelum = 0
  let rusak = 0
  for (const p of ada) {
    const besar = statusPaket()[p].total
    rusak += await periksaPaket(p, signal, (b) => maju((sebelum + b * besar) / total))
    sebelum += besar
  }
  if (rusak) return { hasil: 'gagal', ket: `${rusak} potongan rusak dan sudah dibuang.`, saran: 'Lanjutkan unduhan paket di atas. Yang diunduh hanya potongan itu.' }
  const kurang = URUTAN.filter((p) => statusPaket()[p].bisa && !statusPaket()[p].siap)
  return kurang.length ? { hasil: 'awas', ket: 'Yang terpasang utuh, tetapi belum semuanya terpasang.', saran: 'Lengkapi paket offline di atas.' } : { hasil: 'baik', ket: `${tulisUkuran(total)} dicek, semuanya utuh.` }
}

async function suaraHp(): Promise<Hasil> {
  const r = await cobaSuaraHp()
  if (r === 'tidak-ada') return { hasil: 'lewat', ket: 'HP ini tidak punya suara Mandarin. Yang dipakai suara aplikasi.', saran: diIPhone() ? 'Kalau mau logat Taiwan: Pengaturan iPhone, Aksesibilitas, lalu cari Suara dan unduh Mandarin (Taiwan).' : 'Kalau mau logat Taiwan: Setelan Android, cari "teks ke ucapan", unduh Mandarin (Taiwan).' }
  if (r === 'diam') return { hasil: 'awas', ket: 'Ada, tetapi tidak menjawab. Yang dipakai suara aplikasi.' }
  return { hasil: 'baik', ket: `${r.nama}${r.taiwan ? ', logat Taiwan' : ''}${r.lokal ? '' : ', butuh internet'}. Mulai berbunyi dalam ${detik(r.mulaiMs)}.` }
}

const KALIMAT = '客人要退房了，請去檢查一下房間。'
/** Suara aplikasi didengarkan oleh pengenal suara aplikasi sendiri, jadi keduanya diuji sekaligus. */
async function suara(): Promise<Hasil> {
  const a = performance.now()
  const x = await buatSuara(KALIMAT)
  const buat = performance.now() - a
  if (!paketSiap('suara')) return { hasil: 'baik', ket: `Suara aplikasi siap dalam ${detik(buat)}. Pengenal suaranya belum terpasang.` }
  const panjang = (x.length / LAJU) * 1000
  const b = performance.now()
  const teks = await kenaliRekaman('zh', x, LAJU)
  const kenal = performance.now() - b
  const sama = mirip(normalize(teks, 'zh'), normalize(KALIMAT, 'zh'))
  if (sama < 0.85) return { hasil: 'gagal', ket: `Yang terdengar "${teks}", seharusnya "${KALIMAT}".`, saran: 'Salin laporan ini dan kirim ke yang membuat aplikasi.' }
  return { hasil: kenal > panjang * 1.5 ? 'awas' : 'baik', ket: `Terdengar benar. Suara dibuat dalam ${detik(buat)}, dikenali dalam ${detik(kenal)}.` }
}

/** Seberapa banyak huruf yang sama, 0 sampai 1. */
export function mirip(a: string, b: string): number {
  if (!a || !b) return 0
  let d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const baru = [i]
    for (let j = 1; j <= b.length; j++) baru[j] = Math.min(d[j]! + 1, baru[j - 1]! + 1, d[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    d = baru
  }
  return 1 - d[b.length]! / Math.max(a.length, b.length)
}

const PAPAN = ['今日特餐', '牛肉麵 180元', '珍珠奶茶 65元']
async function foto(signal: AbortSignal): Promise<Hasil> {
  if (!statusPaket().foto.bisa) return TIDAK_BISA
  if (!paketSiap('foto')) return BELUM
  const c = document.createElement('canvas')
  c.width = 900
  c.height = 620
  const g = c.getContext('2d')!
  g.fillStyle = '#f6efe0'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#26211a'
  g.font = '84px "Noto Sans TC", "PingFang TC", "Noto Sans CJK TC", sans-serif'
  PAPAN.forEach((t, i) => g.fillText(t, 90, 160 + i * 170))
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'))
  const a = performance.now()
  const r = await bacaLokal(b!, signal, () => {})
  const teks = r.items.map((i) => i.zh + (i.harga ?? '')).join('')
  const kena = ['今日特餐', '牛肉麵', '180', '珍珠奶茶', '65'].filter((t) => teks.replace(/\s/g, '').includes(t)).length
  const lama = detik(performance.now() - a)
  return kena === 5 ? { hasil: 'baik', ket: `Contoh menu terbaca benar dalam ${lama}.` } : { hasil: 'awas', ket: `Contoh menu terbaca sebagian (${kena} dari 5) dalam ${lama}.`, saran: 'Salin laporan ini dan kirim ke yang membuat aplikasi.' }
}

/** Yang lebih cepat harus menang jelas, karena kecepatan HP naik turun sendiri. */
export function pilihInti(u: Pick<Ukuran, 'inti' | 'kalimatMs'>[]): number {
  return u.slice(1).reduce((a, b) => (b.kalimatMs < a.kalimatMs * 0.92 ? b : a), u[0]!).inti
}

async function terjemah(signal: AbortSignal, maju: (n: number) => void): Promise<Hasil> {
  if (!statusPaket().foto.bisa) return TIDAK_BISA
  if (!statusPaket().terjemah.bisa) return { hasil: 'lewat', ket: 'RAM HP ini terlalu kecil untuk paket terjemahan.', saran: deviceSupported() ? 'Pakai penerjemah bawaan Chrome di bawah, ditambah frasa siap pakai.' : 'Tanpa internet, pakai frasa siap pakai.' }
  if (!statusPaket().terjemah.siap) return BELUM
  maafkan()
  if (!lokalSiap()) return BELUM
  const pilihan = pilihanInti()
  const u: Ukuran[] = []
  for (const n of pilihan) {
    u.push(await ukurKecepatan(n, signal, Math.min(...u.map((x) => x.kalimatMs))))
    maju(u.length / pilihan.length)
  }
  const inti = pilihInti(u)
  const cepat = u.find((x) => x.inti === inti)!
  setState({ inti })
  if (u.at(-1)!.inti !== inti) void lepaskan()
  const benar = /302/.test(cepat.hasil) && /毛巾/.test(cepat.hasil) && /[兩2二]條?/.test(cepat.hasil)
  const ket = `Satu kalimat sekitar ${detik(cepat.kalimatMs)}, membuka penerjemah ${detik(cepat.muatMs)}. Dipakai ${inti} inti, yang tercepat dari ${pilihan.join(', ')}.`
  if (!benar) return { hasil: 'gagal', ket: `Hasilnya janggal: "${cepat.hasil}". ${ket}`, saran: 'Hapus paket Terjemahan lalu pasang lagi. Kalau tetap begini, kirim laporan ini.' }
  return cepat.kalimatMs > 12_000 ? { hasil: 'awas', ket, saran: 'Agak lambat. Tutup aplikasi lain dan matikan mode hemat baterai saat menerjemahkan.' } : { hasil: 'baik', ket }
}

export interface Kabar {
  signal: AbortSignal
  mulai(k: Langkah): void
  maju(n: number): void
}

function catat(ubah: (l: Laporan) => Partial<Laporan>) {
  setState((s) => (s.laporan ? { laporan: { ...s.laporan, ...ubah(s.laporan) } } : {}))
}
export const tambahButir = (k: Langkah, h: Hasil) =>
  catat((l) => ({ sedang: undefined, butir: [...l.butir.filter((b) => b.kunci !== k), { kunci: k, nama: NAMA[k], ...h }] }))

/** Menjalankan semua langkah selain mikrofon, yang perlu diucapkan sendiri oleh pemakai. */
export async function cekHp({ signal, mulai, maju }: Kabar): Promise<void> {
  lupakanMacet()
  lupakanSuaraGagal()
  setState({ laporan: { at: Date.now(), versi: version, hp: await namaHp(), butir: [] } })
  const layar = await navigator.wakeLock?.request('screen').catch(() => undefined)
  const kerja: [Langkah, () => Promise<Hasil>][] = [
    ['simpan', simpan],
    ['buka', buka],
    ['utuh', () => utuh(signal, maju)],
    ['suara-hp', suaraHp],
    ['suara', suara],
    ['foto', () => foto(signal)],
    ['terjemah', () => terjemah(signal, maju)],
  ]
  try {
    for (const [k, f] of kerja) {
      signal.throwIfAborted()
      mulai(k)
      maju(0)
      catat(() => ({ sedang: k }))
      let h: Hasil
      try {
        h = await f()
      } catch (e) {
        signal.throwIfAborted()
        h = { hasil: 'gagal', ket: e instanceof Error ? e.message : String(e), saran: 'Tutup aplikasi lain, lalu cek lagi.' }
      }
      tambahButir(k, h)
    }
  } finally {
    catat(() => ({ sedang: undefined }))
    void layar?.release().catch(() => {})
  }
}

/** Langkah yang tadi menutup aplikasi dicatat sebagai gagal begitu aplikasi dibuka lagi. */
export function lanjutkanLaporan() {
  const k = getState().laporan?.sedang as Langkah | undefined
  if (k && NAMA[k]) tambahButir(k, { hasil: 'gagal', ket: 'Aplikasi tertutup sendiri di langkah ini. Biasanya karena memori HP penuh.', saran: 'Tutup aplikasi lain atau nyalakan ulang HP, lalu cek lagi.' })
}

export const UCAPAN = 'Kamar tiga kosong dua sudah bersih, seprainya kurang dua.'
export function nilaiUcapan(teks: string): Hasil {
  const rapi = (t: string) => normalize(angkaDigit(t.toLowerCase().replace(/tiga (?:kosong|nol) dua|3 ?0 ?2/, '302')), 'id').replace(/\b2\b/g, 'dua')
  const kata = new Set(rapi(teks).split(' '))
  const mau = rapi(UCAPAN).split(' ')
  const kena = mau.filter((w) => kata.has(w)).length / mau.length
  return kena >= 0.7 ? { hasil: 'baik', ket: `Terdengar: "${teks}"` } : { hasil: 'awas', ket: `Terdengar: "${teks}", padahal yang dibaca "${UCAPAN}"`, saran: 'Coba lagi lebih dekat ke mikrofon, di tempat yang lebih sepi.' }
}

const TANDA = { baik: 'OK', awas: 'CEK', gagal: 'GAGAL', lewat: 'LEWAT' }
export const tulisLaporan = (l: Laporan) =>
  [`Cek HP Translate Taiwan ${l.versi}`, new Date(l.at).toLocaleString('id-ID'), l.hp, '', ...l.butir.map((b) => `[${TANDA[b.hasil]}] ${b.nama}: ${b.ket}`)].join('\n')
