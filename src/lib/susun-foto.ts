import { KANDUNGAN, MASAKAN } from '../data/masakan'
import { parseChineseNumber, parseMinguoDate } from './numbers'
import type { Kotak } from './ocr'
import type { PhotoItem, PhotoResult } from './photo'

/** Satu baris tulisan hasil baca di HP. */
export interface Baris extends Kotak {
  teks: string
  /** Keyakinan membaca hurufnya, 0 sampai 1. */
  nilai: number
}

const HAN = /\p{Script=Han}/u
const HARGA = /^(?:NT\$?|\$)?\s*(\d{1,2},\d{3}|\d{1,4})\s*(?:元|塊|圓)?(?:\/?[份碗個杯盤隻])?$/i
const EKOR = /^(.*\p{Script=Han}.*?)[\s.．·…:：\-–—]*(?:NT\$?|\$)?\s*(\d{1,2},\d{3}|\d{2,4})\s*(?:元|塊|圓)?(?:\/?[份碗個杯盤隻])?$/iu
const HARGA_HAN = /^([一二兩三四五六七八九][一二三四五六七八九〇零○十百千]*)\s*(?:元|塊|圓)$/u
const EKOR_HAN = /^(.*?\p{Script=Han}.*?)[\s.．·…:：]*([一二兩三四五六七八九][一二三四五六七八九〇零○十百千]*)\s*(?:元|塊|圓)$/u

const angka = (s: string) => +s.replace(',', '')
const angkaHan = (s: string) => parseChineseNumber(s.replace(/○/g, '〇'))

const petaMasakan = new Map(MASAKAN.map(([zh, arti, isi]) => [zh, { arti, isi }]))
const UKURAN: [RegExp, string][] = [
  [/[（(]?大[)）]?$/, 'besar'],
  [/[（(]?中[)）]?$/, 'sedang'],
  [/[（(]?小[)）]?$/, 'kecil'],
]
const TAMBAHAN: [RegExp, string][] = [
  [/^招牌/, 'andalan'],
  [/^(特製|特選|獨家)/, 'spesial'],
  [/^(綜合)/, 'campur'],
  [/^(紅燒)/, 'masak kecap'],
  [/^(清燉)/, 'kuah bening'],
  [/^(麻辣|香辣|川味)/, 'pedas'],
  [/^(炸|酥炸|香酥)/, 'goreng'],
  [/^(古早味|傳統|手工|自製|阿嬤|老闆)/, 'tradisional'],
  [/^(冰|冷)/, 'dingin'],
  [/^(熱)/, 'panas'],
]

/** Arti dari kamus masakan. Ukuran dan kata seperti 招牌 dilepas dulu, lalu ditulis lagi di belakang. */
export function kamusMasakan(zh: string): string | undefined {
  let s = zh.replace(/\s+/g, '').replace(/[．·。，]+$/, '')
  const akhir: string[] = []
  if (!petaMasakan.has(s)) {
    for (const [re, arti] of UKURAN) {
      if (s.length > 2 && re.test(s)) {
        s = s.replace(re, '')
        akhir.push(arti)
        break
      }
    }
  }
  for (let i = 0; i < 2 && !petaMasakan.has(s); i++) {
    const t = TAMBAHAN.find(([re]) => re.test(s))
    if (!t) break
    s = s.replace(t[0], '')
    akhir.unshift(t[1])
  }
  const hit = petaMasakan.get(s)
  return hit && hit.arti + (akhir.length ? ` (${akhir.join(', ')})` : '')
}

/** Tebakan kandungan dari nama masakan; tanda ? berarti belum tentu. */
export function kandungan(zh: string): string[] {
  const s = zh.replace(/\s+/g, '')
  const out = new Map<string, string>()
  const tambah = (x: string) => {
    const k = x.replace('?', '')
    if (!out.has(k) || !x.endsWith('?')) out.set(k, x)
  }
  let panjang: { zh: string; isi?: string } | undefined
  for (const [m, , isi] of MASAKAN) if (s.includes(m) && m.length > (panjang?.zh.length ?? 1)) panjang = { zh: m, isi }
  panjang?.isi?.split(',').forEach(tambah)
  // Sisa nama di luar masakan yang dikenal tetap diperiksa, misalnya "乾麵加貢丸".
  const sisa = panjang ? s.replace(panjang.zh, '＿') : s
  for (const [re, isi] of KANDUNGAN) if (re.test(sisa)) tambah(isi)
  return [...out.values()].filter((x) => !(x === 'babi?' && (out.has('sapi') || out.has('semua daging')) && !panjang))
}

interface Letak {
  b: Baris
  u: number
  v: number
  sudut: number
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0

/**
 * Kemiringan baris bisa berubah dari atas ke bawah kalau difoto serong, jadi dicari garis sudut terhadap tinggi.
 * Memakai nilai tengah semua pasangan, supaya satu logo yang miring tidak merusak baris lainnya.
 */
function kemiringan(baris: Baris[]): (cy: number) => number {
  const p = baris.filter((b) => b.w > b.h * 2.2)
  const lereng: number[] = []
  if (p.length >= 4) p.forEach((a, i) => p.slice(i + 1).forEach((b) => Math.abs(a.cy - b.cy) > a.h && lereng.push((b.sudut - a.sudut) / (b.cy - a.cy))))
  const k = median(lereng)
  const s0 = median(p.map((b) => b.sudut - k * b.cy))
  return (cy) => s0 + k * cy
}

const PENANDA = /^(?:[一二三四五六七八九十\d]{1,3}\s*[、.．)）]|[(（][一二三四五六七八九十\d]+[)）]|[•●◆■★※*\-]|[^：:]{1,8}[：:])/
const SELESAI = /[。！？!?：:；;]$/

/**
 * Halaman berkolom dibaca kolom demi kolom. Batas kolom adalah celah tegak yang hampir tidak dilewati baris mana pun;
 * judul yang melintang di atasnya didahulukan.
 */
function perKolom<T extends { zh: string; l: Letak }>(items: T[]): T[][] {
  if (items.length < 8) return [items]
  const sisi = (i: T) => [i.l.u - i.l.b.w / 2, i.l.u + i.l.b.w / 2] as const
  const kiri = Math.min(...items.map((i) => sisi(i)[0]))
  const kanan = Math.max(...items.map((i) => sisi(i)[1]))
  let batas = 0
  let sedikit = Infinity
  for (let n = 0; n <= 20; n++) {
    const u = kiri + (kanan - kiri) * (0.3 + 0.02 * n)
    const lewat = items.filter((i) => sisi(i)[0] < u && sisi(i)[1] > u).length
    if (lewat < sedikit) [sedikit, batas] = [lewat, u]
  }
  const a = items.filter((i) => sisi(i)[1] <= batas)
  const b = items.filter((i) => sisi(i)[0] >= batas)
  const lintang = items.filter((i) => !a.includes(i) && !b.includes(i))
  const isi = (x: T[]) => x.filter((i) => i.zh.length >= 6).length
  if (isi(a) < 3 || isi(b) < 3 || lintang.length > items.length * 0.2) return [items]
  const mulai = Math.min(...[...a, ...b].map((i) => i.l.v))
  return [lintang.filter((i) => i.l.v < mulai), a, b, lintang.filter((i) => i.l.v >= mulai)].filter((x) => x.length)
}

/** Menyambung baris; kata Latin diberi spasi, dan tanda hubung di ujung baris dihapus. */
const sambung = (a: string, b: string) => (/[A-Za-z]-$/.test(a) && /^[a-z]/.test(b) ? a.slice(0, -1) + b : /[A-Za-z0-9,.;)]$/.test(a) && /^[A-Za-z0-9(]/.test(b) ? a + ' ' + b : a + b)

/** Mengubah baris-baris lepas menjadi daftar yang enak dibaca: menu dengan harga, atau paragraf utuh. */
export function susun(mentah: Baris[], foto: { w: number; h: number }): PhotoResult {
  // Angka 一 yang ditulis tegak sering terbaca sebagai garis.
  const baris = mentah
    .filter((b) => b.teks && b.nilai >= 0.55)
    .map((b) => ({ ...b, teks: b.teks.replace(/[ー—–－-](?=[二三四五六七八九〇零○]+\s*[元塊圓])/gu, '一') }))
  const tegak = baris.filter((b) => b.h > b.w * 1.5 && [...b.teks].length > 1)
  const vertikal = tegak.length > baris.length / 2
  const miring = kemiringan(baris)
  const letak: Letak[] = baris.map((b) => {
    const s = miring(b.cy)
    // Ketinggian baris dihitung di tengah foto, mengikuti kemiringan baris itu sendiri.
    return { b, u: b.cx, v: b.cy + (foto.w / 2 - b.cx) * Math.tan(s), sudut: s }
  })
  letak.sort((x, y) => (vertikal ? y.u - x.u : x.v - y.v || x.u - y.u))

  const bingkai = (b: Baris) => {
    const t = b.h > b.w * 1.5
    return { x: b.cx / foto.w, y: b.cy / foto.h, w: b.w / foto.w, h: b.h / foto.h, sudut: b.sudut, tegak: t, baris: 1 }
  }

  type Isi = PhotoItem & { l: Letak; akhir?: Isi }
  const items: Isi[] = []
  const harga: (Letak & { n: number })[] = []
  for (const l of letak) {
    const t = l.b.teks
    const m = t.match(HARGA)
    const h = t.match(HARGA_HAN)
    if ((m || h) && !vertikal) {
      harga.push({ ...l, n: m ? angka(m[1]!) : angkaHan(h![1]!) })
      continue
    }
    if (!HAN.test(t) && !/[A-Za-z]{3}/.test(t)) continue
    const e = t.match(EKOR_HAN) ?? t.match(EKOR)
    // "180公克" dan tanggal bukan harga.
    const ekor = e && !/[：:\d年月日]$|^(?:電話|地址|日期|有效|淨重|凈重)/.test(e[1]!.trim()) ? e : null
    items.push({ zh: (ekor ? ekor[1]! : t).trim(), arti: '', harga: ekor ? (/\d/.test(ekor[2]!) ? angka(ekor[2]!) : angkaHan(ekor[2]!)) : null, kotak: bingkai(l.b), l })
  }

  // Harga yang berdiri sendiri dipasangkan ke nama di kirinya pada baris yang sama, mulai dari yang paling pas.
  const calon = harga
    .flatMap((h) => items.filter((it) => it.harga == null && it.l.u < h.u).map((it) => ({ h, it, d: Math.abs(it.l.v - h.v) / Math.max(it.l.b.h, h.b.h), x: h.u - it.l.u })))
    .filter((c) => c.d < 0.8)
    .sort((a, b) => a.d + a.x / foto.w - (b.d + b.x / foto.w))
  const dipakai = new Set<unknown>()
  for (const { h, it } of calon) {
    if (dipakai.has(h) || it.harga != null) continue
    it.harga = h.n
    it.kotak!.batas = (h.b.cx - h.b.w / 2) / foto.w
    dipakai.add(h)
  }

  const semua = items.map((i) => i.zh).join('\n')
  const berharga = items.filter((i) => i.harga != null).length
  const tanda = (semua.match(/成分|有效日期|有效期限|保存期限|保存方法|過敏|淨重|凈重|內容量|營養標示|原產地|製造日期/g) ?? []).length
  const jenis: PhotoResult['jenis'] =
    tanda >= 2 ? 'label'
    : berharga >= 2 && berharga >= items.length * 0.35 ? 'menu'
    : /公告|通知|薪資|薪水|班表|契約|同仁|注意事項|規定|申請/.test(semua) || items.filter((i) => i.zh.length >= 12).length >= 4 ? 'dokumen'
    : items.length <= 6 && median(items.map((i) => i.l.b.h)) > foto.h * 0.085 ? 'papan'
    : 'lain'

  let daftar = items
  if (jenis !== 'menu' && !vertikal) {
    daftar = []
    for (const kolom of perKolom(items)) for (const [n, it] of kolom.entries()) {
      const kanan = Math.max(...kolom.map((i) => i.l.u + i.l.b.w / 2))
      const kiri = Math.min(...kolom.map((i) => i.l.u - i.l.b.w / 2))
      const p = n ? daftar[daftar.length - 1] : undefined
      const nyambung =
        p &&
        jenis !== 'papan' &&
        !SELESAI.test(p.zh) &&
        !PENANDA.test(it.zh) &&
        p.akhir!.l.u + p.akhir!.l.b.w / 2 > kiri + (kanan - kiri) * 0.8 &&
        Math.abs(p.akhir!.l.b.h - it.l.b.h) < 0.35 * it.l.b.h &&
        it.l.v - p.akhir!.l.v < 2.2 * it.l.b.h
      if (!nyambung) {
        daftar.push({ ...it, akhir: it })
        continue
      }
      p.zh = sambung(p.zh, it.zh)
      p.akhir = it
      const a = p.kotak!
      const b = it.kotak!
      const atas = Math.min(a.y - a.h / 2, b.y - b.h / 2)
      const bawah = Math.max(a.y + a.h / 2, b.y + b.h / 2)
      const l = Math.min(a.x - a.w / 2, b.x - b.w / 2)
      const r = Math.max(a.x + a.w / 2, b.x + b.w / 2)
      p.kotak = { ...a, x: (l + r) / 2, y: (atas + bawah) / 2, w: r - l, h: bawah - atas, baris: a.baris + 1 }
    }
  }

  const peringatan: string[] = []
  if (jenis === 'label') {
    const isi = daftar.filter((i) => /成分|原料|過敏|含有/.test(i.zh)).map((i) => i.zh).join('')
    const ada = [...new Set(kandungan(isi).filter((x) => !x.endsWith('?')))]
    if (ada.length) peringatan.push(`Tertulis mengandung: ${ada.join(', ')}.`)
    for (const i of daftar) {
      if (!/有效|期限|保存至/.test(i.zh)) continue
      const d = parseMinguoDate(i.zh)
      if (!d || d.y < 2000 || d.y > 2100) continue
      const tgl = new Date(d.y, d.m - 1, d.d)
      const teks = tgl.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
      peringatan.push(tgl.getTime() + 864e5 < Date.now() ? `Sudah lewat tanggal kedaluwarsa: ${teks}.` : `Kedaluwarsa ${teks}.`)
    }
  }
  return {
    jenis,
    ringkasan: '',
    items: daftar.map(({ zh, arti, harga: h, kotak }) => ({ zh, arti: (jenis === 'menu' && kamusMasakan(zh)) || arti, harga: h, kotak, pantangan: jenis === 'menu' ? kandungan(zh) : [] })),
    peringatan,
  }
}
