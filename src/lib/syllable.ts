/**
 * Mengubah satu suku kata pinyin menjadi tiga bentuk bacaan:
 * pinyin bertanda nada, zhuyin (dipakai sekolah Taiwan), dan ejaan kira-kira
 * untuk lidah Indonesia. Semua murni hitungan tabel supaya bisa jalan offline.
 */
export interface Syllable {
  pinyin: string
  base: string
  tone: number
  initial: string
  final: string
}

const MARKS: Record<string, [string, number]> = {}
for (const [plain, marked] of Object.entries({
  a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ',
})) {
  ;[...marked].forEach((c, i) => (MARKS[c] = [plain, i + 1]))
}

const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's']

export function parseSyllable(marked: string): Syllable {
  let tone = 0
  let base = ''
  for (const ch of marked.toLowerCase().normalize('NFC')) {
    const hit = MARKS[ch]
    if (hit) {
      base += hit[0]
      tone = hit[1]
    } else base += ch
  }
  let initial = INITIALS.find((i) => base.startsWith(i)) ?? ''
  let final = base.slice(initial.length)

  // y dan w hanya ejaan; kembalikan ke bunyi dasarnya.
  if (!initial) {
    if (final.startsWith('yu')) final = 'ü' + final.slice(2)
    else if (final === 'yi' || final.startsWith('yi')) final = 'i' + final.slice(2)
    else if (final === 'you') final = 'iu'
    else if (final.startsWith('y')) final = 'i' + final.slice(1)
    else if (final === 'wu') final = 'u'
    else if (final === 'wei') final = 'ui'
    else if (final === 'wen') final = 'un'
    else if (final === 'weng') final = 'ueng'
    else if (final.startsWith('w')) final = 'u' + final.slice(1)
  } else if (['j', 'q', 'x'].includes(initial) && final.startsWith('u')) {
    final = 'ü' + final.slice(1)
  }
  if (base === 'ng' || base === 'm' || base === 'n') {
    initial = ''
    final = base
  }
  return { pinyin: marked, base, tone, initial, final }
}

const ZH_INITIAL: Record<string, string> = {
  b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ', g: 'ㄍ', k: 'ㄎ', h: 'ㄏ',
  j: 'ㄐ', q: 'ㄑ', x: 'ㄒ', zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ',
}
const ZH_FINAL: Record<string, string> = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ê: 'ㄝ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ', an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ',
  ong: 'ㄨㄥ', er: 'ㄦ', i: 'ㄧ', ia: 'ㄧㄚ', io: 'ㄧㄛ', ie: 'ㄧㄝ', iao: 'ㄧㄠ', iu: 'ㄧㄡ', ian: 'ㄧㄢ', in: 'ㄧㄣ',
  iang: 'ㄧㄤ', ing: 'ㄧㄥ', iong: 'ㄩㄥ', u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', ui: 'ㄨㄟ', uan: 'ㄨㄢ',
  un: 'ㄨㄣ', uang: 'ㄨㄤ', ueng: 'ㄨㄥ', ü: 'ㄩ', üe: 'ㄩㄝ', üan: 'ㄩㄢ', ün: 'ㄩㄣ', ng: 'ㄫ', m: 'ㄇ', n: 'ㄋ',
}
const SIBILANT = ['zh', 'ch', 'sh', 'r', 'z', 'c', 's']

export function toZhuyin(s: Syllable): string {
  const ini = ZH_INITIAL[s.initial] ?? ''
  const fin = s.final === 'i' && SIBILANT.includes(s.initial) ? '' : (ZH_FINAL[s.final] ?? '')
  if (!ini && !fin) return s.pinyin
  const body = ini + fin
  if (s.tone === 0) return '˙' + body
  return body + ['', '', 'ˊ', 'ˇ', 'ˋ'][s.tone]
}

/**
 * Ejaan kira-kira. Kuncinya: pinyin b/d/g/j/z tidak bergetar, jadi lebih dekat ke
 * p/t/k/c Indonesia, sedangkan p/t/k/q/c punya hembusan napas, ditulis dengan h.
 * "e" dibaca seperti pada "empat", "é" seperti pada "enak".
 */
const ID_INITIAL: Record<string, string> = {
  b: 'p', p: 'ph', m: 'm', f: 'f', d: 't', t: 'th', n: 'n', l: 'l', g: 'k', k: 'kh', h: 'h',
  j: 'c', q: 'ch', x: 'sy', zh: 'c', ch: 'ch', sh: 'sh', r: 'r', z: 'ts', c: 'tsh', s: 's',
}
const ID_FINAL: Record<string, string> = {
  a: 'a', o: 'o', e: 'e', ê: 'é', ai: 'ai', ei: 'éi', ao: 'au', ou: 'ou', an: 'an', en: 'en', ang: 'ang', eng: 'eng',
  ong: 'ung', er: 'er', i: 'i', ia: 'ia', io: 'io', ie: 'ié', iao: 'iau', iu: 'iou', ian: 'ién', in: 'in', iang: 'iang',
  ing: 'ing', iong: 'iung', u: 'u', ua: 'ua', uo: 'uo', uai: 'uai', ui: 'uéi', uan: 'uan', un: 'uen', uang: 'uang',
  ueng: 'ueng', ü: 'yu', üe: 'yué', üan: 'yuén', ün: 'yun', ng: 'ng', m: 'm', n: 'n',
}

export function toIndo(s: Syllable): string {
  const ini = ID_INITIAL[s.initial] ?? ''
  if (s.final === 'i' && SIBILANT.includes(s.initial)) return ini + 'e'
  let fin = ID_FINAL[s.final] ?? s.final
  if (!ini) {
    // Tanpa konsonan awal, vokal i/u terdengar sebagai y/w.
    if (/^i./.test(fin) && !/^i(n|ng)$/.test(fin)) fin = 'y' + fin.slice(1)
    else if (/^u./.test(fin)) fin = 'w' + fin.slice(1)
    return fin
  }
  if (ini === 'sy' && fin.startsWith('y')) fin = fin.slice(1).replace(/^u/, 'ü')
  return ini + fin
}
