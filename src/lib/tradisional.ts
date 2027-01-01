import STCharacters from 'opencc-js/dict/STCharacters'
import TWVariants from 'opencc-js/dict/TWVariants'

/** 5.401 huruf umum Taiwan (Big5 tingkat 1), dibaca dari tabel bawaan browser. */
function commonTaiwan(): Set<string> {
  const bytes: number[] = []
  for (let hi = 0xa4; hi <= 0xc6; hi++) {
    for (let lo = 0x40; lo <= 0xfe; lo++) {
      if ((lo > 0x7e && lo < 0xa1) || (hi === 0xc6 && lo > 0x7e)) continue
      bytes.push(hi, lo)
    }
  }
  return new Set(new TextDecoder('big5').decode(new Uint8Array(bytes)) + '峇')
}

let simplifiedOnly: Set<string> | undefined
/** Benar kalau ada huruf yang hanya dipakai di aksara Sederhana. "后" dan "里" dilewati karena sah di Tradisional. */
export function looksSimplified(s: string): boolean {
  if (!simplifiedOnly) {
    const umum = commonTaiwan()
    simplifiedOnly = new Set(
      STCharacters.split('|')
        .map((row) => row.split(' '))
        .filter(([from, ...to]) => from && !to.includes(from) && !umum.has(from))
        .map(([from]) => from!),
    )
  }
  return [...s].some((c) => simplifiedOnly!.has(c))
}

/** Hanya aksaranya, kosakatanya tidak diubah. Untuk tulisan di foto: pembaca kadang menulis 魚 sebagai 鱼. */
export async function keTradisional(s: string): Promise<string> {
  if (!looksSimplified(s)) return s
  const [{ ConverterFactory }, a] = await Promise.all([import('opencc-js/core'), import('opencc-js/dict/STPhrases')])
  return ConverterFactory([a.default, STCharacters], [TWVariants])(s)
}

/** Menjamin hasil mesin cadangan tampil dalam aksara dan istilah Taiwan. Teks yang sudah Tradisional tidak disentuh. */
export async function toTaiwan(s: string): Promise<string> {
  if (!looksSimplified(s)) return s
  const [{ ConverterFactory }, a, b] = await Promise.all([
    import('opencc-js/core'),
    import('opencc-js/dict/STPhrases'),
    import('opencc-js/dict/TWPhrases'),
  ])
  return ConverterFactory([a.default, STCharacters], [b.default], [TWVariants])(s)
}
