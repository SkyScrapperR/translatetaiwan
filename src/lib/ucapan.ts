import { toChineseNumber } from './numbers'
import { readCells } from './reading'

export type Nilai = 'pas' | 'nada' | 'beda'

interface Suku {
  bunyi: string
  nada: Set<number>
}

/** "6點半" yang ditulis pengenal suara disamakan dulu dengan 六點半. */
const ejaAngka = (s: string) => s.replace(/\d+/g, (n) => (n.length <= 8 ? toChineseNumber(+n) : n)).replace(/兩/g, '二')

function suku(teks: string): Suku[] {
  return readCells(ejaAngka(teks)).flatMap((c) => {
    if (!c.syl) return []
    const bunyi = c.syl.pinyin.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC')
    return [{ bunyi, nada: new Set([c.syl.tone, c.spoken ?? c.syl.tone]) }]
  })
}

const samaNada = (a: Suku, b: Suku) => a.nada.has(0) || b.nada.has(0) || [...a.nada].some((t) => b.nada.has(t))

/**
 * Membandingkan kalimat yang harus diucapkan dengan yang didengar HP, suku kata demi suku kata.
 * Yang dibandingkan bunyinya, bukan aksaranya, karena banyak aksara berbunyi sama.
 */
export function nilaiUcapan(target: string, terdengar: string): { nilai: Nilai[]; persen: number } {
  const a = suku(target)
  const b = suku(terdengar)
  const biaya = (x: Suku, y: Suku) => (x.bunyi !== y.bunyi ? 1 : samaNada(x, y) ? 0 : 0.4)
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j - 1]! + biaya(a[i - 1]!, b[j - 1]!), d[i - 1]![j]! + 1, d[i]![j - 1]! + 1)
    }
  }
  const nilai: Nilai[] = a.map(() => 'beda')
  for (let i = a.length, j = b.length; i > 0 && j > 0; ) {
    const c = biaya(a[i - 1]!, b[j - 1]!)
    if (Math.abs(d[i]![j]! - (d[i - 1]![j - 1]! + c)) < 1e-9) {
      nilai[i - 1] = c === 0 ? 'pas' : c < 1 ? 'nada' : 'beda'
      i--
      j--
    } else if (Math.abs(d[i]![j]! - (d[i - 1]![j]! + 1)) < 1e-9) i--
    else j--
  }
  const skor = nilai.reduce((s, n) => s + (n === 'pas' ? 1 : n === 'nada' ? 0.6 : 0), 0)
  return { nilai, persen: a.length ? Math.round((skor / a.length) * 100) : 0 }
}
