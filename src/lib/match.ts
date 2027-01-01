import { PHRASES, type Phrase } from '../data/phrases'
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

const index = new Map<Lang, Map<string, Phrase>>()
function exactIndex(lang: Lang) {
  let m = index.get(lang)
  if (!m) {
    m = new Map()
    for (const p of PHRASES) {
      // Bahasa daerah tidak boleh menyamar sebagai terjemahan Mandarin.
      if (p.bahasa) continue
      const k = normalize(p[lang], lang)
      if (!m.has(k)) m.set(k, p)
    }
    index.set(lang, m)
  }
  return m
}

export function exactPhrase(text: string, from: Lang): Phrase | undefined {
  const k = normalize(text, from)
  return k ? exactIndex(from).get(k) : undefined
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
