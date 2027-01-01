import { pinyin } from 'pinyin-pro'
import { ConverterFactory } from 'opencc-js/core'
import TSCharacters from 'opencc-js/dict/TSCharacters'
import { parseSyllable, toIndo, toZhuyin, type Syllable } from './syllable'
import { TW_CHAR, TW_WORD } from './taiwan'
import type { ReadingMode } from './types'


const HAN = /\p{Script=Han}/u
// Konversi per huruf menjaga panjang teks, jadi bacaan bisa dipetakan balik satu-satu.
const toSimplified = ConverterFactory([TSCharacters])
const EXTRA: Record<string, string> = { 著: '着', 妳: '你', 臺: '台', 裡: '里', 甚: '什' }
const WORDS = Object.keys(TW_WORD).sort((a, b) => b.length - a.length)

export interface Cell {
  /** Satu aksara Han dengan bacaannya, atau potongan teks non-Han apa adanya. */
  char: string
  syl?: Syllable
  /** Nada saat diucapkan, setelah perubahan nada 3+3. */
  spoken?: number
}

export function readCells(text: string): Cell[] {
  const chars = [...text]
  const simplified = chars.map((c) => EXTRA[c] ?? (HAN.test(c) ? toSimplified(c) : c))
  const joined = simplified.join('')
  const raw = pinyin(joined, { type: 'array', toneType: 'symbol', nonZh: 'spaced' })
  const readings: (string | undefined)[] =
    raw.length === chars.length ? raw.map((r, i) => (HAN.test(chars[i]!) ? r : undefined)) : chars.map((c, i) => (HAN.test(c) ? pinyin(simplified[i]!) : undefined))

  chars.forEach((c, i) => {
    if (TW_CHAR[c] && readings[i]) readings[i] = TW_CHAR[c]
  })
  const source = chars.join('')
  if (source.length === chars.length) {
    for (const word of WORDS) {
      let at = source.indexOf(word)
      while (at !== -1) {
        TW_WORD[word]!.split(' ').forEach((r, k) => (readings[at + k] = r))
        at = source.indexOf(word, at + word.length)
      }
    }
  }

  const cells: Cell[] = []
  chars.forEach((c, i) => {
    const r = readings[i]
    if (r && HAN.test(c)) {
      const syl = parseSyllable(r)
      cells.push({ char: c, syl, spoken: syl.tone })
    } else {
      const last = cells[cells.length - 1]
      if (last && !last.syl && c !== '\n' && last.char !== '\n') last.char += c
      else cells.push({ char: c })
    }
  })
  applySandhi(cells)
  return cells
}

/** Dua nada 3 berurutan: yang pertama diucapkan nada 2 (nǐ hǎo terdengar ní hǎo). */
function applySandhi(cells: Cell[]) {
  for (let i = 0; i < cells.length - 1; i++) {
    const a = cells[i]!
    const b = cells[i + 1]!
    if (a.syl?.tone === 3 && b.syl?.tone === 3) a.spoken = 2
  }
}

export function renderReading(s: Syllable, mode: ReadingMode): string {
  if (mode === 'pinyin') return s.pinyin
  if (mode === 'zhuyin') return toZhuyin(s)
  return toIndo(s)
}

export function readText(text: string, mode: ReadingMode): string {
  return readCells(text)
    .map((c) => (c.syl ? renderReading(c.syl, mode) + ' ' : c.char))
    .join('')
    .replace(/\s+([，。？！、：；,.?!)）」』】])/g, '$1')
    .replace(/ {2,}/g, ' ')
    .trim()
}
