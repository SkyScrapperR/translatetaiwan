/** Angka: pembacaan Mandarin, dan pemeriksaan apakah angka sumber selamat di hasil terjemahan. */
const D = '零一二三四五六七八九'

function under10k(n: number, top: boolean): string {
  let out = ''
  let zero = false
  for (const [v, u] of [[1000, '千'], [100, '百'], [10, '十'], [1, '']] as const) {
    const d = Math.floor(n / v) % 10
    if (d === 0) {
      if (out) zero = true
      continue
    }
    if (zero) out += '零'
    zero = false
    // Taiwan memakai 兩 untuk ratusan dan ribuan, dan 十 tanpa 一 di awal.
    if (d === 2 && v >= 100) out += '兩' + u
    else if (d === 1 && v === 10 && !out && top) out += '十'
    else out += D[d] + u
  }
  return out
}

export function toChineseNumber(n: number): string {
  if (!Number.isFinite(n) || n < 0 || n >= 1e12) return ''
  const whole = Math.floor(n)
  if (whole === 0 && n === 0) return '零'
  const parts: [number, string][] = [
    [Math.floor(whole / 1e8), '億'],
    [Math.floor(whole / 1e4) % 1e4, '萬'],
    [whole % 1e4, ''],
  ]
  let out = ''
  for (const [v, u] of parts) {
    if (!v) continue
    if (out && v < 1000) out += '零'
    out += v === 2 && u ? '兩' + u : under10k(v, !out) + u
  }
  const dec = String(n).split('.')[1]
  return (out || '零') + (dec ? '點' + [...dec].map((c) => D[+c]).join('') : '')
}

const SEBUT = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']
/** 12000 menjadi "dua belas ribu", supaya nol yang kurang atau lebih langsung terlihat. */
export function terbilang(n: number): string {
  n = Math.floor(n)
  const sisa = (k: number) => (n % k ? ' ' + terbilang(n % k) : '')
  if (n < 12) return SEBUT[n] ?? ''
  if (n < 20) return SEBUT[n - 10] + ' belas'
  if (n < 100) return SEBUT[Math.floor(n / 10)] + ' puluh' + sisa(10)
  if (n < 200) return 'seratus' + sisa(100)
  if (n < 1000) return SEBUT[Math.floor(n / 100)] + ' ratus' + sisa(100)
  if (n < 2000) return 'seribu' + sisa(1000)
  if (n < 1e6) return terbilang(n / 1000) + ' ribu' + sisa(1000)
  if (n < 1e9) return terbilang(n / 1e6) + ' juta' + sisa(1e6)
  return terbilang(n / 1e9) + ' miliar' + sisa(1e9)
}

const CN: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }

export function parseChineseNumber(s: string): number {
  if (!/[十百千萬億]/.test(s)) return +[...s].map((c) => CN[c] ?? '').join('')
  let total = 0
  let section = 0
  let digit = 0
  let lastUnit = 1
  for (const c of s) {
    if (c in CN) {
      digit = CN[c]!
      if (c === '零' || c === '〇') lastUnit = 1
    } else if (c in UNIT) {
      section += (digit || 1) * UNIT[c]!
      lastUnit = UNIT[c]!
      digit = 0
    } else {
      const big = c === '萬' ? 1e4 : 1e8
      total = (total + section + digit) * big
      section = digit = 0
      lastUnit = big
    }
  }
  // 三百五 berarti 350, bukan 305.
  if (digit && lastUnit >= 100) digit *= lastUnit / 10
  return total + section + digit
}

const MULT: Record<string, number> = {
  ribu: 1e3, rb: 1e3, k: 1e3, thousand: 1e3, juta: 1e6, jt: 1e6, million: 1e6, 千: 1e3, 萬: 1e4, 百: 100, 億: 1e8,
}
const WORD: Record<string, number> = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11, seratus: 100, seribu: 1000,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
}

function normal(s: string): string {
  return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/，(?=\d)/g, ',').replace(/：/g, ':')
}

/** Angka yang ditulis dengan digit, mengerti 28.500 maupun 28,500 dan jam 7.30. */
export function digitNumbers(raw: string): number[] {
  const out: number[] = []
  const re = /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,:]\d+)?)(?:\s*(ribu|rb|k|thousand|juta|jt|million|千|萬|百|億)(?![a-z]))?/gi
  for (const m of normal(raw).matchAll(re)) {
    const token = m[1]!
    const mult = m[2] ? MULT[m[2].toLowerCase()]! : 1
    if (/^\d{1,3}([.,]\d{3})+$/.test(token)) out.push(+token.replace(/[.,]/g, '') * mult)
    else if (mult > 1) out.push(+token.replace(',', '.') * mult)
    else out.push(...token.split(/[.,:]/).map(Number))
  }
  return out
}

function allNumbers(raw: string): Set<number> {
  const set = new Set(digitNumbers(raw))
  const text = normal(raw)
  for (const m of text.matchAll(/[零〇一二兩三四五六七八九十百千萬億]+/g)) set.add(parseChineseNumber(m[0]))
  if (/[點点]半/.test(text)) set.add(30)
  if (/half past|setengah/i.test(text)) set.add(30)
  for (const w of text.toLowerCase().match(/[a-z]+/g) ?? []) if (w in WORD) set.add(WORD[w]!)
  return set
}

/** Angka di sumber yang tidak ditemukan di hasil. Kosong berarti tidak ada yang mencurigakan. */
export function missingNumbers(source: string, result: string): number[] {
  const have = allNumbers(result)
  const has = (n: number) =>
    have.has(n) ||
    n === 0 ||
    (n > 12 && n < 24 && have.has(n - 12)) || // 14.00 menjadi 下午兩點
    (n > 1911 && n < 2200 && have.has(n - 1911)) // tahun Minguo
  return [...new Set(digitNumbers(source))].filter((n) => !has(n))
}

export function parseAmount(s: string): number {
  const t = normal(s).trim()
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return +t.replace(/[.,]/g, '')
  return +t.replace(/\s/g, '').replace(',', '.') || 0
}

/** Tanggal di kemasan Taiwan sering memakai tahun Minguo: 116.03.25 berarti 25 Maret 2027. */
export function parseMinguoDate(s: string): { y: number; m: number; d: number; minguo: boolean } | null {
  const m = normal(s).match(/(\d{2,4})\s*[.\-/年 ]\s*(\d{1,2})\s*[.\-/月 ]\s*(\d{1,2})/)
  if (!m) return null
  const raw = +m[1]!
  const minguo = raw < 1000
  const y = minguo ? raw + 1911 : raw
  const [mo, d] = [+m[2]!, +m[3]!]
  const date = new Date(Date.UTC(y, mo - 1, d))
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null
  return { y, m: mo, d, minguo }
}
