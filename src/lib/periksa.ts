import { DAFTAR, type Kata } from '../data/kamus'
import type { Lang } from './types'

/**
 * Memeriksa apakah kata sehari-hari di kalimat asal muncul di hasil. "Airnya kotor" yang menjadi 空氣很髒 ketahuan
 * di sini, lalu kalimatnya diulang dengan kata yang hilang dikirim sebagai istilah.
 */
const petaId = new Map<string, Kata>()
const petaZh = new Map<string, Kata>()
// Satu huruf Mandarin terlalu sering menjadi bagian kata lain, kecuali bahan makanan ini.
const SATU_HURUF = /^[雞豬羊鴨魚蝦蛋糖鹽醋麵湯碗]$/
for (const k of DAFTAR) {
  for (const i of k.id) if (!petaId.has(i)) petaId.set(i, k)
  for (const z of k.zh) if ((z.length > 1 || SATU_HURUF.test(z)) && !petaZh.has(z)) petaZh.set(z, k)
}
const PANJANG_ZH = Math.max(...[...petaZh.keys()].map((z) => z.length))
// Bukan isi kamus, tetapi memuat salah satu hurufnya.
const MAJEMUK = /蛋白|雞尾|魚尾|糖尿|一起|下雨天|火車站|對不起|出去|回去|進去|過去|上去|下去|回來|出來|起來|進來|過來/g

/** Kemungkinan kata dasar: "dibersihkan" menjadi bersih, "mengambilkan" menjadi ambil. */
export function dasar(kata: string): string[] {
  const out = new Set([kata])
  const akhir = (w: string) => [w, w.replace(/(?:nya|ku|mu|kan|an|i|lah|kah)$/, ''), w.replace(/(?:kan|an|i)(?:nya|ku|mu)$/, '')]
  for (const w of akhir(kata)) {
    out.add(w)
    const m = w.match(/^(?:di|ber|ter|memper|diper)(.{3,})$/)
    if (m) out.add(m[1]!)
    const n = w.match(/^(?:meng|peng)(.{2,})$/)
    if (n) ['', 'k'].forEach((h) => out.add(h + n[1]!))
    const y = w.match(/^(?:meny|peny)(.{2,})$/)
    if (y) out.add('s' + y[1]!)
    const b = w.match(/^(?:mem|pem)(.{2,})$/)
    if (b) ['', 'p'].forEach((h) => out.add(h + b[1]!))
    const t = w.match(/^(?:men|pen)(.{2,})$/)
    if (t) ['', 't'].forEach((h) => out.add(h + t[1]!))
    const e = w.match(/^(?:me|pe)(.{3,})$/)
    if (e) out.add(e[1]!)
  }
  return [...out].filter((w) => w.length > 1)
}

const kataId = (s: string) => s.toLowerCase().match(/\p{L}[\p{L}-]*/gu) ?? []

function diIndonesia(teks: string): [string, Kata][] {
  const w = kataId(teks)
  const out: [string, Kata][] = []
  for (let i = 0; i < w.length; i++) {
    const dua = w[i + 1] && petaId.get(w[i] + ' ' + w[i + 1]!.replace(/(?:nya|ku|mu)$/, ''))
    if (dua) {
      out.push([`${w[i]} ${w[i + 1]}`, dua])
      i++
      continue
    }
    const k = dasar(w[i]!).map((d) => petaId.get(d)).find(Boolean)
    if (k) out.push([w[i]!, k])
  }
  return out
}

function diMandarin(teks: string): [string, Kata][] {
  const out: [string, Kata][] = []
  // "要不要" adalah pertanyaan, bukan larangan.
  const s = teks.replace(/(.)不\1/gu, '＿').replace(MAJEMUK, '＿')
  for (let i = 0; i < s.length; i++) {
    for (let n = Math.min(PANJANG_ZH, s.length - i); n > 0; n--) {
      const k = petaZh.get(s.slice(i, i + n))
      if (!k) continue
      out.push([s.slice(i, i + n), k])
      i += n - 1
      break
    }
  }
  return out
}

const adaDiHasil = (k: Kata, hasil: string, to: Lang, dasarHasil: Set<string>) =>
  to === 'zh' ? [...k.zh, ...k.zhLain].some((z) => hasil.includes(z)) : [...k.id, ...k.lain].some((i) => dasarHasil.has(i) || ((i.length > 3 || i.includes(' ')) && hasil.includes(i)))

/** Kata yang hilang, sebagai pasangan istilah untuk mengulang: [kata di kalimat, arti yang benar]. */
export function kataLepas(sumber: string, from: Lang, hasil: string, to: Lang, sudah: [string, string][] = []): [string, string][] {
  if (from === to || from === 'en' || to === 'en') return []
  // Istilah yang sudah dikirim punya arti sendiri, jadi tidak dinilai lagi dengan kamus umum.
  let s = sumber
  for (const [a] of sudah) s = s.replaceAll(a, ' , ')
  const h = hasil.toLowerCase()
  const d = new Set(to === 'id' ? kataId(h).flatMap(dasar) : [])
  const out = new Map<string, string>()
  for (const [w, k] of from === 'id' ? diIndonesia(s) : diMandarin(s)) if (!adaDiHasil(k, h, to, d)) out.set(w, to === 'zh' ? k.zh[0]! : k.id[0]!)
  // Nomor kamar atau jumlah yang hilang diulang juga, sebagai pasangan angka yang sama.
  const ada = new Set((h.match(/\d+/g) ?? []).map(Number))
  const hanAngka = /[一二兩三四五六七八九十百千萬]|\p{L}*(?:puluh|belas|ratus|ribu)/u.test(h)
  if (!hanAngka) for (const n of s.match(/(?<![\d.,:])\d{2,}(?![\d.,:])/g) ?? []) if (!ada.has(+n)) out.set(n, n)
  return [...out]
}
