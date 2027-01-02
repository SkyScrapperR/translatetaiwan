import { ALIAS } from '../data/alias'
import { HARIAN_ZH } from '../data/harian'
import { jawabPendek } from '../data/pendek'
import { PHRASES, type Phrase } from '../data/phrases'
import { bakukan } from './bahasa-chat'
import type { Lang } from './types'

/** Ragam santai disamakan dulu supaya "gak pedes" menemukan "Jangan pedas". */
const SLANG: Record<string, string> = {
  gak: 'tidak', ga: 'tidak', nggak: 'tidak', enggak: 'tidak', ngga: 'tidak', tak: 'tidak', aku: 'saya', gue: 'saya', gua: 'saya', gw: 'saya', sy: 'saya',
  lu: 'kamu', lo: 'kamu', km: 'kamu', pengen: 'mau', pengin: 'mau', pingin: 'mau', ingin: 'mau', makasih: 'terima kasih', mksh: 'terima kasih',
  trims: 'terima kasih', dimana: 'di mana', dmn: 'di mana', brp: 'berapa', brapa: 'berapa', gimana: 'bagaimana', gmn: 'bagaimana', kaya: 'seperti',
  udah: 'sudah', udh: 'sudah', sdh: 'sudah', belom: 'belum', blm: 'belum', pedes: 'pedas', bentar: 'sebentar', tlg: 'tolong', jgn: 'jangan', yg: 'yang',
  dgn: 'dengan', bgt: 'sekali', banget: 'sekali', hp: 'ponsel', wc: 'toilet', kpn: 'kapan', org: 'orang', bs: 'bisa', dr: 'dari', kalo: 'kalau',
}
const STOP = new Set(['ya', 'yang', 'dong', 'sih', 'deh', 'nih', 'kok', 'the', 'a', 'an', 'is', 'to', 'please', 'nya'])

export function normalize(s: string, lang: Lang): string {
  const t = s.toLowerCase().normalize('NFC').replace(/\([^)]*\)/g, '')
  if (lang === 'zh') return t.replace(/[^\p{Script=Han}a-z0-9]/gu, '').replace(/妳/g, '你').replace(/臺/g, '台')
  return t
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((w) => (lang === 'id' ? (SLANG[w] ?? w) : w))
    .join(' ')
}

// Kata yang tidak menambah arti. Dibuang hanya untuk mencari frasa, tidak pernah dari teks yang diterjemahkan.
const HIAS: Record<Lang, RegExp> = {
  id: /(?<!\p{L})(?:ya|pak|bu|dong|donk|deh|sih|nih|kok|lho|loh|apakah|kak|mas|mbak|itu lho)(?!\p{L})/gu,
  en: /(?<!\p{L})(?:please|just|well|so)(?!\p{L})/gu,
  zh: /[喔哦啊呀呢啦耶囉嘛唷欸誒齁]+$/u,
}
const SAMA_ID: Record<string, string> = { aku: 'saya', anda: 'kamu', kalian: 'kamu', bill: 'bon', nota: 'bon', bayarnya: 'bayar', ponsel: 'hp', mengerti: 'paham', ngerti: 'paham', ingin: 'mau', sangat: 'sekali' }
// "gajiku" sama dengan "gaji saya". Kata bendanya didaftar, supaya "buku" dan "bangku" tidak ikut terpotong.
const MILIK = /(?<!\p{L})(gaji|paspor|hp|kamar|kunci|tas|dompet|tangan|kaki|perut|kepala|dada|kontrak|nama|barang|baju|teman|makanan|pesanan|koper|magang|kerjaan)ku(?!\p{L})/gu
const SAMA_EN: [RegExp, string][] = [[/\b(?:toilet|bathroom|washroom|lavatory)\b/g, 'restroom'], [/\bwhere s\b|\bwheres\b/g, 'where is'], [/\bwhat s\b|\bwhats\b/g, 'what is'], [/\bit s\b/g, 'it is'], [/\bi d like\b/g, 'i want'], [/\bi m\b/g, 'i am']]
const TANYA_ID = /(?<!\p{L})(jam berapa|berapa lama|berapa menit|berapa|di mana|ke mana|dari mana|kapan|bagaimana)(?!\p{L})/gu
const KATA_TANYA: Record<Lang, RegExp> = {
  id: /(?<!\p{L})(?:apa(?!-apa)|apakah|berapa|mana|kapan|siapa|bagaimana|kenapa|mengapa)(?!\p{L})|^(?:bisa|boleh)(?!\p{L})|(?<=\S )(?:tidak|belum|kan|bukan)[\s.?!]*$/iu,
  en: /\b(?:what|when|where|who|which|how|why)\b|^(?:can|could|may|do|does|did|is|are|have|will|would|should)\b/i,
  zh: /[嗎呢幾哪誰]|什麼|怎麼|多少|多久|還是|為什麼|(.)[不沒]\1/u,
}

/** Jelas bertanya, baik dari tanda tanya maupun dari kata tanyanya. */
const bertanya = (t: string, lang: Lang) => /[?？]\s*$/.test(t) || KATA_TANYA[lang].test(lang === 'id' ? bakukan(t) : t)

/**
 * "sudah makan" dari mikrofon bisa berarti "sudah makan." atau "sudah makan?". Bahasa Indonesia membedakannya
 * hanya lewat nada bicara, sedangkan Mandarin memakai 嗎. Kalau tidak jelas, pengguna diberi tombol untuk memilih.
 */
export function mungkinTanya(text: string, lang: Lang): boolean {
  const t = text.trim()
  return lang === 'id' && !/[.?!…:\n]/.test(t) && t.split(/\s+/).length <= 14 && !bertanya(t, 'id') &&
    !/^(?:saya|aku|kami|tolong|jangan|dilarang|terima|maaf|selamat|ayo|mari|silakan|halo|hai|baik|oke|ok|mohon|semoga|sama-sama)(?!\p{L})/iu.test(bakukan(t))
}

/** Bentuk longgar: "toiletnya di mana ya kak" dan "di mana toilet" menjadi sama. */
function longgar(text: string, lang: Lang): string {
  if (lang === 'zh') return normalize(text, 'zh').replace(/您/g, '你').replace(HIAS.zh, '').replace(/^請問(?=..)/u, '')
  const n = normalize(lang === 'id' ? bakukan(text) : text, lang).replace(HIAS[lang], ' ').replace(/ +/g, ' ').trim()
  if (lang === 'en') return SAMA_EN.reduce((s, [a, b]) => s.replace(a, b), n)
  const kata = n.replace(MILIK, '$1 saya').split(' ').map((w) => SAMA_ID[w] ?? (w.length > 6 && w.endsWith('nya') ? w.slice(0, -3) : w)).join(' ')
  // Kata tanya boleh di depan atau di belakang: "berapa harganya" sama dengan "harganya berapa".
  const t = [...kata.matchAll(TANYA_ID)]
  // Urutan kata lain juga bebas dalam pertanyaan, kecuali ada "saya" dan "kamu" sekaligus.
  if (t.length !== 1) return kata
  const sisa = kata.replace(TANYA_ID, ' ').trim().split(/ +/)
  return [t[0]![0], ...(sisa.includes('saya') && sisa.includes('kamu') ? sisa : sisa.sort())].join(' ').trim()
}

export const LAIN = ALIAS.trim().split('\n').map((b) => [b.slice(0, b.indexOf('=')), b.slice(b.indexOf('=') + 1).split('|')] as const)

const index = new Map<Lang, Map<string, Phrase>>()
function exactIndex(lang: Lang) {
  let m = index.get(lang)
  if (!m) {
    m = new Map()
    // Bahasa daerah tidak boleh menyamar sebagai terjemahan Mandarin.
    const semua = PHRASES.filter((p) => !p.bahasa)
    const isi = (k: string, p: Phrase) => k && !m!.has(k) && m!.set(k, p)
    for (const p of semua) isi(normalize(p[lang], lang), p)
    for (const p of semua) isi('~' + longgar(p[lang], lang), p)
    for (const [frasa, varian] of LAIN) {
      const p = semua.find((x) => x.id === frasa)
      for (const v of p ? varian : []) if (/\p{Script=Han}/u.test(v) === (lang === 'zh') && lang !== 'en') isi('~' + longgar(v, lang), p!)
    }
    if (lang === 'id') for (const p of semua) if (/^Tolong \S+ \S+/.test(p.id)) isi('~' + longgar(p.id.slice(7), 'id'), p)
    index.set(lang, m)
  }
  return m
}

/** "Sudah makan." bukan pertanyaan, jadi tidak boleh menjadi 吃飽了嗎. Begitu juga sebaliknya. */
function beda(text: string, p: Phrase, lang: Lang): boolean {
  const tanya = /[?？]\s*$/.test(p[lang])
  // Di Mandarin kata tanyanya sudah ikut dicocokkan, jadi tanda bacanya tidak menentukan.
  if (lang === 'zh') return tanya && /[.。！!]\s*$/.test(text) && !KATA_TANYA.zh.test(text)
  return tanya ? !bertanya(text, lang) : /[?？]\s*$/.test(text)
}

export interface Cocok {
  teks: string
  /** Tidak ada kalau yang cocok hanya jawaban satu kata. */
  frasa?: Phrase
  /** Bunyi frasa aslinya, kalau kalimat pengguna tidak persis sama. */
  asli?: string
}

function satuFrasa(text: string, from: Lang, to: Lang): Cocok | undefined {
  const k = normalize(text, from)
  if (!k) return
  const tepat = exactIndex(from).get(k)
  const p = tepat ?? exactIndex(from).get('~' + longgar(text, from))
  return p && !beda(text, p, from) ? { teks: p[to], frasa: p, asli: tepat ? undefined : p[from] } : undefined
}

// Pembuka dan penutup yang artinya pasti, supaya sisanya tetap bisa memakai frasa yang sudah benar.
const PEMBUKA: [RegExp, Record<Lang, string>][] = [
  [/^(?:permisi|maaf)(?:\s+(?:ya|kak|pak|bu|mas|mbak))?[, ]+(?=\S+ \S)/iu, { id: 'Maaf, ', en: 'Excuse me, ', zh: '不好意思，' }],
  [/^(?:excuse me|sorry)[, ]+(?=\S+ \S)/iu, { id: 'Maaf, ', en: 'Excuse me, ', zh: '不好意思，' }],
  [/^(?:hello|hi)[, ]+(?=\S+ \S)/iu, { id: 'Halo, ', en: 'Hello, ', zh: '你好，' }],
  [/^(?:halo|hai)(?:\s+(?:kak|pak|bu|mas|mbak))?[, ]+(?=\S+ \S)/iu, { id: 'Halo, ', en: 'Hello, ', zh: '你好，' }],
  [/^不好意思[，, ]*(?=..)/u, { id: 'Maaf, ', en: 'Excuse me, ', zh: '不好意思，' }],
  [/^[你您]好[，, ]+(?=..)/u, { id: 'Halo, ', en: 'Hello, ', zh: '你好，' }],
]

const kecil = (s: string) => (/^(?:I\b|\p{Lu}{2}|Wi-Fi)/u.test(s) ? s : s[0]!.toLowerCase() + s.slice(1))

const TAWA: Record<Lang, [RegExp, string]> = {
  id: [/^(?:(?:ha|he|hi|wk|kw|xi){2,}\p{L}?\P{L}*)+$/iu, 'Hahaha'],
  en: [/^(?:(?:ha|he){2,}h?|lol|lmao)\P{L}*$/iu, 'Hahaha'],
  zh: [/^[哈呵嘿嘻ㄏ]{2,}\P{L}*$/u, '哈哈哈'],
}

const HARIAN = new Map(HARIAN_ZH.flatMap(([zh, id]) => zh.split('|').map((k) => [k, id[0]!.toUpperCase() + id.slice(1) + (/嗎$|^要點什麼|^推薦什麼|^幾分熟|^誰|^是誰/.test(k) ? '?' : '')] as const)))

/** Kalimat tanpa sapaan, partikel, dan tanda baca. Yang bertanya diberi tanda, karena "sudah makan" dan "sudah makan?" berbeda di Mandarin. */
export const intiKalimat = (s: string, l: Lang) => normalize(l === 'id' ? bakukan(s) : s, l).replace(HIAS[l], ' ').replace(/ +/g, ' ').trim() + (bertanya(s, l) ? '?' : '')

function satuKata(text: string, from: Lang, to: Lang): Cocok | undefined {
  if (text.length > 40) return
  if (TAWA[from][0].test(text)) return { teks: TAWA[to][1] }
  const n = normalize(from === 'id' ? bakukan(text) : text, from).replace(/(?<!\p{L})aku(?!\p{L})/gu, 'saya')
  const tanya = /[?？]\s*$/.test(text)
  for (const k of [n, n.replace(HIAS[from], ' ').replace(/ +/g, ' ').trim()]) {
    const teks = k && jawabPendek(k, from, to, tanya)
    if (teks) return { teks }
    // Perintah pendek dijawab seketika, tanpa menunggu model.
    if (from === 'zh' && to === 'id' && HARIAN.has(k)) return { teks: HARIAN.get(k)! }
  }
}

/** Mencari terjemahan yang sudah pasti benar di daftar frasa, termasuk kalau kata-katanya sedikit berbeda. */
export function cariFrasa(text: string, from: Lang, to: Lang): Cocok | undefined {
  const t = text.trim()
  const utuh = satuFrasa(t, from, to) ?? satuKata(t, from, to)
  if (utuh || t.length > 200) return utuh
  for (const [pola, kata] of PEMBUKA) {
    const depan = t.match(pola)?.[0]
    const isi = depan ? satuFrasa(t.slice(depan.length), from, to) : undefined
    if (isi?.frasa) return { ...isi, asli: kata[from] + (from === 'zh' ? isi.frasa.zh : kecil(isi.frasa[from])), teks: to === 'zh' ? kata.zh + isi.teks.replace(/^不好意思，/, '') : kata[to] + kecil(isi.teks) }
  }
}

function tokens(s: string, lang: Lang): string[] {
  const n = normalize(s, lang)
  if (lang === 'zh') {
    const c = [...n]
    return c.length < 2 ? c : c.slice(0, -1).map((x, i) => x + c[i + 1])
  }
  return n.split(' ').filter((w) => w && !STOP.has(w))
}

function near(a: string, b: string) {
  if (a === b) return 1
  const min = Math.min(a.length, b.length)
  return min >= 3 && (a.startsWith(b) || b.startsWith(a)) ? 0.7 : 0
}

/** Frasa mirip, untuk saran saat mengetik dan untuk pencarian. */
export function similarPhrases(text: string, lang: Lang, limit = 3, floor = 0.5): Phrase[] {
  const q = tokens(text, lang)
  if (!q.length) return []
  const scored: [number, Phrase][] = []
  for (const p of PHRASES) {
    const t = tokens(p[lang], lang)
    if (!t.length) continue
    const hit = q.reduce((sum, w) => sum + Math.max(0, ...t.map((x) => near(w, x))), 0)
    const score = (2 * hit) / (q.length + t.length)
    if (score >= floor) scored.push([score, p])
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map((s) => s[1])
}

export function searchPhrases(query: string, pool: Phrase[] = PHRASES): Phrase[] {
  const q = query.trim().toLowerCase()
  if (!q) return pool
  const words = normalize(q, 'id').split(' ')
  return pool.filter((p) => {
    if (p.zh.includes(q)) return true
    const hay = `${normalize(p.id, 'id')} ${normalize(p.en, 'en')}`
    return words.every((w) => hay.includes(w))
  })
}
