import { angkaDigit, bakukan, jamMandarin, perjelasMandarin } from './bahasa-chat'
import { kataHilang } from './cek'
import { digitNumbers, missingNumbers, parseChineseNumber, terbilang } from './numbers'
import { pasti, type Lang, type Translation } from './types'

/**
 * Tanda-tanda hasil terjemahan meleset yang bisa diperiksa tanpa mengerti kalimatnya: angka, jam, hari, larangan,
 * pantangan, dan kata "tidak". Dipakai di kartu hasil dan di Ngobrol.
 */
const IDIOM: Record<Lang, RegExp> = {
  // "要不要" bertanya, "不好意思" minta maaf, "差不多" berarti hampir: semuanya bukan penyangkalan.
  zh: /(.)[不沒]\1|[了有好飽完到]沒(?=[？?呢啊]|$)|有沒有|是不是|不好意思|對不起|差不多|不錯|不用客氣|不客氣|別客氣|沒關係|沒事|不過|不如|不但|不只|不管|不然|要不然|不久|不同|不少|不得了|不得不|來不及|受不了|忍不住|特別|分別|個別|區別|別的|別人|別處|無線|無糖|無論|無聊|沒問題|不見不散|好不容易|說不定|不一定|不斷|不停|非常|未來|免費|免運|免稅|避免|不舒服|不小心|不要緊|不用錢|不用謝|對不對|好不好|胃不好|身體不好/g,
  id: /tidak apa-apa|tidak usah|tidak lama|tidak hanya|bukan hanya|tidak enak badan|tidak sengaja|tidak masalah|apa tidak|atau tidak|atau belum|belum\?|kan tidak|tidak\?|mau tidak|bisa tidak|ada tidak|bukan\?|tidak lagi|jangan-jangan|jangan khawatir|tidak masuk|tidak begitu|tidak terlalu/gi,
  en: /\bno problem\b|\bnot only\b|\bwhy not\b|\bor not\b|n't (?:you|we|they|it|he|she)\b/gi,
}
const SANGKAL: Record<Lang, RegExp> = {
  zh: /[不沒別勿未無非]/,
  id: /(?<!\p{L})(?:tidak|bukan|belum|jangan|tanpa|dilarang|tak)(?!\p{L})/iu,
  en: /\b(?:not|no|never|without|none|cannot)\b|n['’]t\b/i,
}
// Bentuk menyangkal yang tidak memakai kata "tidak".
const LONGGAR: Record<Lang, RegExp> = {
  zh: /[不沒別勿未無非免禁拒缺壞失]|慢一?點|輕一?點|停用|以外|除了|暫停|還是|罷工|困難|記得|去冰|去糖|小聲|小心/,
  id: /tidak|bukan|belum|jangan|tanpa|larang|tak |gagal|habis|hilang|rusak|kosong|kurang|mustahil|dilarang|hindari|berhenti|gratis|sungkan|maaf|batal|tutup|selain|kecuali|libur|lupa|susah|sulit|anti|di luar|salah|ketinggalan|terlewat|telat|terlambat/i,
  en: /\b(?:not|no|never|without|none|cannot|stop|avoid|out of|empty|broken|closed|fail|unable|free|sorry|lost|neither|nothing|nobody|instead|outside|wrong|missed|late|away)\b|n['’]t\b|\bun\w+|\bin(?:valid|correct)/i,
}

/** Benar kalau kata "tidak" di kalimat asal lenyap di hasil. Inilah salah paham yang paling berbahaya. */
export function sangkalHilang(sumber: string, from: Lang, hasil: string, to: Lang): boolean {
  // "Boleh nggak libur sehari?" hanya bertanya.
  const s = sumber.replace(IDIOM[from], '＿').replace(/(?<!\p{L})((?:boleh|bisa|mau|ada|jadi|perlu|harus|benar|enak|sempat|keburu|cukup|suka|punya|pernah)(?: [^.!?,]*)?) tidak(?= [^.!?]{0,16}\?)/giu, '$1')
  return SANGKAL[from].test(s) && !LONGGAR[to].test(hasil)
}

const BUKAN_JUMLAH = /(?:jam|pukul|tahun|umur|usia|bus|kamar|nomor|nomer|no\.?|lantai|tanggal|tgl|meja|room|floor|table|number|at) *\d+(?:[.:]\d+)?|\d+(?:[.:]\d+)? *(?:[號樓點分位個人天次間月日歲週年]|jam|menit|hari|kali|bulan|minggu|tahun|persen|%|a\.?m|p\.?m|hours?|minutes?|days?)|\d+:\d+|\d{8,}/giu
const UANG = /bayar|harga|total|gaji|upah|ongkos|biaya|uang|terima|potong|kurang|transfer|sewa|denda|pinjam|utang|NT|dolar|rupiah|元|塊|錢|薪|付|扣|費|價|收|賠|pay|price|cost|salary|money|total/i
/**
 * Jumlah yang patut dipastikan karena didengar mikrofon tanpa internet. Saat diuji dengan 50 jumlah berbahasa Indonesia,
 * 8 salah nolnya ("seratus dua puluh ribu" menjadi 12000), dan mendengarkan ulang tidak memperbaikinya.
 */
export function jumlahDidengar(teks: string, from: Lang): number[] {
  const s = teks.replace(BUKAN_JUMLAH, ' ')
  const n = digitNumbers(s)
  if (from === 'zh') for (const m of s.match(/[一二兩三四五六七八九]?[十百千萬][零一二兩三四五六七八九十百千萬]*/g) ?? []) n.push(parseChineseNumber(m))
  const batas = UANG.test(s) ? 10 : 100
  return [...new Set(n)].filter((x) => x >= batas)
}

export interface Ragu {
  /** Jumlah dari mikrofon tanpa internet yang perlu dipastikan. */
  dengar?: number[]
  angka: number[]
  kata: string[]
  sangkal: boolean
}

export function periksaRagu(t: Translation): Ragu {
  const dengar = t.didengar ? jumlahDidengar(t.source, t.from) : []
  if (pasti(t.engine)) return { dengar, angka: [], kata: [], sangkal: false }
  const rapi = t.from === 'id' ? bakukan(t.source) : t.from === 'zh' ? perjelasMandarin(t.source) : t.source
  // "jam setengah tujuh" diperiksa sebagai 6 dan 30.
  let hitung = rapi
  if (t.from === 'id') for (const [asal, zh] of jamMandarin(rapi)) hitung = hitung.replace(asal, zh.replace(/^\D+/, '').replace('點半', ':30').replace('點', ':').replace(/分|:$/g, ''))
  const angka = missingNumbers(hitung, t.to === 'id' ? `${t.text} ; ${angkaDigit(t.text)}` : t.text)
  const kata = kataHilang(rapi, t.from, t.text, t.to)
  return { dengar, angka, kata, sangkal: !kata.length && sangkalHilang(rapi, t.from, t.text, t.to) }
}

const rupa = (n: number) => n.toLocaleString('id-ID')
export function kalimatRagu(r: Ragu): string[] {
  return [
    ...(r.dengar?.length ? [`Angka yang terdengar: ${r.dengar.map((n) => `${rupa(n)} (${terbilang(n)})`).join(', ')}. Mikrofon tanpa internet kadang salah menghitung nol, jadi pastikan dulu.`] : []),
    ...(r.angka.length ? [`Angka ${r.angka.map(rupa).join(' dan ')} tidak ketemu di hasil. Cek dulu sebelum dipakai.`] : []),
    ...(r.kata.length ? [`Kata ${r.kata.map((k) => `“${k}”`).join(' dan ')} tidak ketemu di hasil. Cek dulu sebelum dipakai.`] : []),
    ...(r.sangkal ? ['Kalimat aslinya memuat “tidak”, tetapi hasilnya tidak. Artinya bisa terbalik.'] : []),
  ]
}

/** Topik yang akibatnya besar kalau salah paham. */
const PENTING = /薪|工資|扣[錢款]|合約|契約|簽名|解僱|開除|離職|罰|護照|居留|賠|藥|過敏|醫|手術|開刀|住院|受傷|急診|危險|gaji|upah|dipotong|kontrak|tanda tangan|pecat|denda|paspor|izin tinggal|ganti rugi|obat|alergi|dokter|operasi|rumah sakit|bahaya|hutang|utang/i
export const topikPenting = (t: Translation) => PENTING.test(t.source) || PENTING.test(t.text)

/** Kartu untuk memastikan ke lawan bicara bahwa kalimatnya dipahami dengan benar. */
export const kartuPastikan = (paham: string) => `我用翻譯 App，想跟您確認一下。\n\n您的意思是：\n${paham.trim()}\n\n對嗎？`
