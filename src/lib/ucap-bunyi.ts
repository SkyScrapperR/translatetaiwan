import { toChineseNumber } from './numbers'
import { readCells } from './reading'
import type { Syllable } from './syllable'

/** Nomor bunyi yang dikenal model, dari zh_lexicon.json TinyZhTTS. Yang tidak dipakai bahasa Mandarin dibuang. */
const NOMOR: Record<string, number> = {
  ';': 1, ':': 2, ',': 3, '.': 4, '!': 5, '?': 6, ' ': 16, ㄓ: 23, ㄅ: 30, ㄆ: 32, ㄇ: 37, ㄈ: 38, ㄉ: 40, ㄊ: 49, ㄋ: 73, ㄌ: 74, ㄍ: 79, ㄎ: 84, ㄦ: 85, ㄏ: 88, ㄐ: 89,
  ㄑ: 91, ㄒ: 93, ㄔ: 94, ㄕ: 95, ㄗ: 96, ㄘ: 97, ㄙ: 98, 月: 99, ㄚ: 100, ㄛ: 104, ㄝ: 105, ㄞ: 106, ㄟ: 107, ㄠ: 108, ㄡ: 109, ㄢ: 117, ㄣ: 121, ㄤ: 122, ㄥ: 124, ㄖ: 126, ㄧ: 127,
  ㄨ: 134, ㄩ: 137, ㄜ: 140, ㄭ: 141, 十: 144, 压: 145, 言: 146, 阳: 149, 要: 150, 阴: 151, 应: 152, 用: 153, 又: 154, 中: 155, 穵: 159, 外: 160, 万: 161, 王: 163, 为: 165, 文: 166, 瓮: 167, 我: 168,
  3: 169, 5: 170, 1: 171, 2: 172, 4: 173, 元: 175, 云: 176,
}
const AWAL: Record<string, string> = {
  b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ', g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ', zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ',
}
// Model memakai satu huruf untuk tiap bunyi akhir, misalnya 言 untuk -ian.
const AKHIR: Record<string, string> = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ê: 'ㄝ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ', an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', ong: '中', er: 'ㄦ', i: 'ㄧ', ia: '压', ie: 'ㄝ', iao: '要', iu: '又', ian: '言',
  in: '阴', iang: '阳', ing: '应', iong: '用', u: 'ㄨ', ua: '穵', uo: '我', uai: '外', ui: '为', uan: '万', un: '文', uang: '王', ueng: '瓮', ü: 'ㄩ', üe: '月', üan: '元', ün: '云', io: 'ㄛ', ng: 'ㄣ', n: 'ㄣ', m: 'ㄇ',
}

export function bunyi(s: Syllable, nada = s.tone): string {
  // i pada zi/ci/si dan zhi/chi/shi/ri bukan bunyi "i".
  const akhir = s.final === 'i' && /^[zcs]$/.test(s.initial) ? 'ㄭ' : s.final === 'i' && /^(zh|ch|sh|r)$/.test(s.initial) ? '十' : AKHIR[s.final]
  return akhir ? (AWAL[s.initial] ?? '') + akhir + (nada || 5) : ''
}

// Orang Taiwan mengeja huruf Latin kira-kira begini, dan LINE disebut 賴.
const KATA_LATIN: [RegExp, string][] = [
  [/\bwi-?fi\b/gi, '外1ㄈㄞ4'],
  [/\bline\b/gi, 'ㄌㄞ4'],
  [/\bok\b/gi, 'ㄡ1ㄎㄟ4'],
]
const HURUF: Record<string, string> = {
  a: 'ㄟ1', b: 'ㄅㄧ4', c: 'ㄒㄧ1', d: 'ㄉㄧ4', e: 'ㄧ4', f: 'ㄟ2ㄈㄨ5', g: 'ㄐㄧ4', h: 'ㄟ2ㄑㄩ5', i: 'ㄞ4', j: 'ㄓㄟ4', k: 'ㄎㄟ4', l: 'ㄟ2ㄌㄜ5', m: 'ㄟ2ㄇㄨ5', n: 'ㄣ1', o: 'ㄡ1', p: 'ㄆㄧ1', q: 'ㄎ又4', r: 'ㄚ4ㄦ5',
  s: 'ㄟ2ㄙㄭ5', t: 'ㄊㄧ4', u: '又1', v: 'ㄨ4ㄧ1', w: 'ㄉㄚ2ㄅㄨ5ㄌ又5', x: 'ㄟ2ㄎㄜ5ㄙㄭ5', y: '外4', z: 'ㄗㄟ4',
}
const TANDA: Record<string, string> = {
  '，': ', ', ',': ', ', '、': ', ', '；': '; ', ';': '; ', '：': ': ', ':': ': ', '。': '. ', '.': '. ', '…': '. ', '\n': '. ', '？': '? ', '?': '? ', '！': '! ', '!': '! ', ' ': ' ', '—': ', ', '~': ', ', '～': ', ', '(': ', ', ')': ', ', '（': ', ', '）': ', ', '/': ', ',
}

const digit = (s: string) => [...s].map((c) => '零一二三四五六七八九'[+c]).join('')

/** Angka dibaca seperti orang mengucapkannya: jam, harga, nomor kamar, dan nomor telepon punya cara sendiri. */
export function angkaLisan(s: string): string {
  return s
    .replace(/NT\$\s*([\d,]+(?:\.\d+)?)(?!\s*元)/g, '$1元')
    .replace(/NT\$\s*/g, '')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d{1,2})[:：](\d{2})(?!\d)/g, (_, j: string, m: string) => `${j === '2' || j === '02' ? '兩' : toChineseNumber(+j)}點${+m === 0 ? '' : +m === 30 ? '半' : (+m < 10 ? '零' : '') + toChineseNumber(+m) + '分'}`)
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '百分之$1')
    .replace(/(\d{4})(?=年)/g, digit)
    .replace(/(?<!\d)(0\d+|\d{7,})(?!\d)/g, digit)
    .replace(/(?<!\d)(\d{3,4})(?=\s*(?:號?房|室|號車|號公車))/g, digit)
    .replace(/(?<![\d.])2(?=\s*(?:個|位|份|杯|碗|張|條|間|天|點|次|人|小時|元|塊|盤|瓶|箱|件|雙|本|台|輛|週|歲))/g, '兩')
    .replace(/\d+(?:\.\d+)?/g, (n) => toChineseNumber(+n))
    // Spasi di antara aksara akan terdengar sebagai jeda.
    .replace(/(?<=\p{Script=Han}) +(?=\p{Script=Han})/gu, '')
}

/** Teks Mandarin menjadi nomor bunyi, dipotong per kalimat supaya suara pertama cepat keluar. */
export function keBunyi(teks: string): number[][] {
  let t = angkaLisan(teks)
  const simpan: string[] = []
  for (const [re, b] of KATA_LATIN) t = t.replace(re, () => `\uE000${simpan.push(b) - 1}\uE001`)
  let deret = ''
  for (const bagian of t.split(/(\uE000\d+\uE001)/)) {
    const m = bagian.match(/^\uE000(\d+)\uE001$/)
    if (m) {
      deret += simpan[+m[1]!]
      continue
    }
    for (const c of readCells(bagian)) {
      if (c.syl) deret += bunyi(c.syl, c.spoken)
      else for (const h of c.char.toLowerCase()) deret += TANDA[h] ?? HURUF[h] ?? ''
    }
  }
  return (deret.replace(/ {2,}/g, ' ').match(/[^.!?;]+[.!?;]*\s*/g) ?? [])
    .flatMap((k) => (k.length > 130 ? (k.match(/[^]{1,110}(?:, |$)|[^]{1,110}/g) ?? [k]) : [k]))
    .map((k) => k.trim())
    .filter((k) => /\d/.test(k))
    .map((k) => [0, ...[...(/[.!?;,]$/.test(k) ? k : k + '.')].flatMap((c) => NOMOR[c] ?? []), 0])
}
