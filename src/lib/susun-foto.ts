import { rangkaiMasakan } from '../data/bahan'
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
const HARGA = /^(?:NT\$?|\$)?\s*(\d{1,2},\d{3}|\d{1,4})\s*(?:元|塊|圓)?(?:\/?[份碗個杯盤隻只條支粒片斤包盒瓶張人位])?$/i
const EKOR = /^(.*\p{Script=Han}.*?)[\s.．·…:：\-–—]*(?:NT\$?|\$)?\s*(\d{1,2},\d{3}|\d{2,4})\s*(?:元|塊|圓)?(?:\/?[份碗個杯盤隻只條支粒片斤包盒瓶張人位])?$/iu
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

/** Ukuran dan kata seperti 招牌 dilepas dulu, lalu ditulis lagi di belakang. */
function lepasHiasan(zh: string, arti: (s: string) => string | undefined): string | undefined {
  let s = zh
  const akhir: string[] = []
  if (!arti(s)) {
    for (const [re, t] of UKURAN) {
      if (s.length > 2 && re.test(s)) {
        s = s.replace(re, '')
        akhir.push(t)
        break
      }
    }
  }
  for (let i = 0; i < 2 && !arti(s); i++) {
    const t = TAMBAHAN.find(([re]) => re.test(s))
    if (!t) break
    s = s.replace(t[0], '')
    akhir.unshift(t[1])
  }
  const hit = arti(s)
  return hit && hit + (akhir.length ? ` (${akhir.join(', ')})` : '')
}

/** Arti masakan yang dikenal utuh didahulukan, baru yang dirangkai dari bahan dan cara masaknya. */
export function kamusMasakan(zh: string): string | undefined {
  const s = zh.replace(/\s+/g, '').replace(/[．·。，]+$/, '')
  return lepasHiasan(s, (x) => petaMasakan.get(x)?.arti) ?? lepasHiasan(s, rangkaiMasakan)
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

/**
 * Seberapa jauh dua tulisan dari satu garis baca, dibanding tinggi hurufnya. Arah garisnya dari kedua tulisan itu
 * sendiri, karena struk yang melengkung punya kemiringan berbeda di tiap baris.
 */
function selisih(a: Letak, b: Letak): number {
  const jelas = [a, b].filter((x) => x.b.w > x.b.h * 2.2)
  const s = jelas.length ? jelas.reduce((n, x) => n + x.b.sudut, 0) / jelas.length : (a.sudut + b.sudut) / 2
  return Math.abs((b.b.cy - a.b.cy) * Math.cos(s) - (b.b.cx - a.b.cx) * Math.sin(s)) / Math.min(a.b.h, b.b.h)
}

type Isi = PhotoItem & { l: Letak; sel?: number; akhir?: Isi }

const satukan = (a: Isi, b: Isi) => {
  const p = a.kotak!
  const q = b.kotak!
  const atas = Math.min(p.y - p.h / 2, q.y - q.h / 2)
  const bawah = Math.max(p.y + p.h / 2, q.y + q.h / 2)
  const l = Math.min(p.x - p.w / 2, q.x - q.w / 2)
  const r = Math.max(p.x + p.w / 2, q.x + q.w / 2)
  return { ...p, x: (l + r) / 2, y: (atas + bawah) / 2, w: r - l, h: bawah - atas }
}

/** Menu berkolom tiga seperti "牛肉 | 涼麵 | 18元": nama di kiri tanpa harga digabung ke nama yang punya harga. */
function gabungNama(items: Isi[], harga: Letak[]): Isi[] {
  const hilang = new Set<Isi>()
  for (const it of items) {
    if (it.harga == null) continue
    const kiri = items
      .filter((x) => x !== it && !hilang.has(x) && x.harga == null && x.l.u < it.l.u)
      .filter((x) => Math.abs(x.l.v - it.l.v) < 0.45 * it.l.b.h && Math.max(x.l.b.h, it.l.b.h) < 1.5 * Math.min(x.l.b.h, it.l.b.h))
      .filter((x) => it.l.u - it.l.b.w / 2 - (x.l.u + x.l.b.w / 2) < 6 * it.l.b.h)
      .filter((x) => !harga.some((h) => h.u > x.l.u && h.u < it.l.u && Math.abs(h.v - it.l.v) < 0.8 * it.l.b.h))
      .sort((a, b) => b.l.u - a.l.u)[0]
    if (!kiri) continue
    it.zh = `${kiri.zh} ${it.zh}`
    it.kotak = { ...satukan(kiri, it), batas: it.kotak!.batas }
    hilang.add(kiri)
  }
  return items.filter((i) => !hilang.has(i))
}

/** Sel yang sebaris disatukan, supaya angka di struk dan slip gaji tetap menempel pada labelnya. */
function barisan(letak: Letak[], bingkai: (b: Baris) => NonNullable<PhotoItem['kotak']>, foto: { w: number }): Isi[][] {
  const sel: Isi[] = letak.map((l) => ({ zh: l.b.teks, arti: '', harga: null, kotak: bingkai(l.b), l, sel: 1 }))
  return perKolom(sel).map((kolom) => {
    const tepi = (x: Isi) => [x.l.u - x.l.b.w / 2, x.l.u + x.l.b.w / 2] as const
    const pasangan = kolom
      .flatMap((a) => kolom.filter((b) => b !== a && tepi(b)[0] > tepi(a)[1] - 0.5 * a.l.b.h).map((b) => ({ a, b, d: selisih(a.l, b.l), x: tepi(b)[0] - tepi(a)[1] })))
      .filter((p) => p.d < 0.6)
      .sort((p, q) => p.d + p.x / foto.w - (q.d + q.x / foto.w))
    const kananDari = new Map<Isi, Isi>()
    const punyaKiri = new Set<Isi>()
    for (const { a, b } of pasangan) {
      if (kananDari.has(a) || punyaKiri.has(b)) continue
      kananDari.set(a, b)
      punyaKiri.add(b)
    }
    const baris = kolom.filter((i) => !punyaKiri.has(i)).map((i) => {
      const b = [i]
      for (let n = kananDari.get(i); n; n = kananDari.get(n)) b.push(n)
      return b
    })
    return baris
      .map((b) => b.reduce((a, x) => ({ ...a, zh: /[：:]$/.test(a.zh) ? a.zh + x.zh : `${a.zh} ${x.zh}`, kotak: satukan(a, x), sel: a.sel! + 1 })))
      .filter((i) => HAN.test(i.zh) || /[A-Za-z]{3}/.test(i.zh))
  })
}

/** Menyambung baris paragraf yang terpotong di tepi kertas. Baris berkolom dan poin bernomor dibiarkan. */
function paragraf(kolom: Isi[][], jenis: PhotoResult['jenis']): Isi[] {
  const out: Isi[] = []
  for (const k of kolom) {
    const kanan = Math.max(...k.map((i) => i.l.u + i.l.b.w / 2))
    const kiri = Math.min(...k.map((i) => i.l.u - i.l.b.w / 2))
    for (const [n, it] of k.entries()) {
      const p = n ? out[out.length - 1] : undefined
      const a = p?.akhir
      const nyambung =
        p && a &&
        jenis !== 'papan' &&
        a.sel === 1 && it.sel === 1 &&
        !SELESAI.test(p.zh) &&
        !PENANDA.test(it.zh) &&
        a.l.u + a.l.b.w / 2 > kiri + (kanan - kiri) * 0.8 &&
        Math.abs(a.l.b.h - it.l.b.h) < 0.35 * it.l.b.h &&
        it.l.v - a.l.v < 2.2 * it.l.b.h
      if (!nyambung) {
        out.push({ ...it, akhir: it })
        continue
      }
      p.zh = sambung(p.zh, it.zh)
      p.akhir = it
      p.kotak = { ...satukan(p, it), baris: p.kotak!.baris + 1 }
    }
  }
  return out
}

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
    // "180公克", tanggal, dan nomor ruang seperti "L506" bukan harga.
    const ekor = e && !/[：:\d年月日]$|^(?:電話|地址|日期|有效|淨重|凈重)/.test(e[1]!.trim()) && !/[A-Za-z]\d+$/.test(t) ? e : null
    items.push({ zh: (ekor ? ekor[1]! : t).trim(), arti: '', harga: ekor ? (/\d/.test(ekor[2]!) ? angka(ekor[2]!) : angkaHan(ekor[2]!)) : null, kotak: bingkai(l.b), l })
  }

  // Harga yang berdiri sendiri dipasangkan ke nama di kirinya pada baris yang sama, mulai dari yang paling pas.
  const calon = harga
    .flatMap((h) => items.filter((it) => it.harga == null && it.l.u < h.u).map((it) => ({ h, it, d: selisih(it.l, h), x: h.u - it.l.u })))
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
  const resmi = /公告|通知|薪資|薪水|工資|班表|契約|同仁|注意事項|規定|申請|發票|收據|明細|統編|統一編號|合計|實發/.test(semua)
  const jenis: PhotoResult['jenis'] =
    tanda >= 2 ? 'label'
    : berharga >= 2 && berharga >= items.length * 0.35 && !resmi ? 'menu'
    : resmi || items.filter((i) => i.zh.length >= 12).length >= 4 ? 'dokumen'
    : items.length <= 6 && median(items.map((i) => i.l.b.h)) > foto.h * 0.085 ? 'papan'
    : 'lain'

  let daftar = items
  if (jenis === 'menu') daftar = gabungNama(items, harga)
  else if (!vertikal) daftar = paragraf(barisan(letak, bingkai, foto), jenis)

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
