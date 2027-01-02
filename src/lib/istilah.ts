import { ISTILAH_EN } from '../data/inggris'
import { BAHAN } from '../data/bahan'
import { HARIAN_ID, HARIAN_ZH } from '../data/harian'
import { DUA_ARAH, ID_KE_ZH, ZH_KE_ID } from '../data/istilah'
import { KOSAKATA, KOSAKATA_ZH } from '../data/kosakata'
import { KOSAKATA_EN_ID, KOSAKATA_ID_EN } from '../data/kosakata-en'
import { MASAKAN } from '../data/masakan'
import { bakukan, berapaBanyak, hariIndonesia, hewanMandarin, jamMandarin, lebihLama, namaMandarin, nomorMandarin, obatIndonesia, perjelasMandarin, uangMandarin } from './bahasa-chat'
import type { Lang } from './types'

const aman = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// English dan Mandarin dihubungkan lewat kata Indonesia yang sama, jadi daftar Mandarin tidak perlu ditulis dua kali.
const ZH_DARI_ID = new Map<string, string>([...KOSAKATA_ZH.map(([zh, id]): [string, string] => [id.split('|')[0]!, zh.split('|')[0]!]), ...KOSAKATA.flatMap(([id, zh]) => id.split('|').map((k): [string, string] => [k, zh.split('|')[0]!]))])
const KOSAKATA_ZH_EN = KOSAKATA_ID_EN.flatMap(([id, en]): [string, string][] => {
  const zh = id.split('|').map((k) => ZH_DARI_ID.get(k)).find(Boolean)
  return zh && zh.length > 1 ? [[zh, en]] : []
})
const KOSAKATA_EN_ZH = KOSAKATA_EN_ID.flatMap(([en, id]): [string, string][] => (ZH_DARI_ID.has(id) ? [[en, ZH_DARI_ID.get(id)!]] : []))

/** Istilah yang benar-benar ada di kalimat. Yang panjang menang, jadi 大後天 tidak ikut terbaca 後天. */
export function istilah(text: string, from: Lang, to: Lang, sendiri: [id: string, zh: string][] = []): [string, string][] {
  const pool: [string, string][] = []
  // Istilah buatan pengguna didahulukan, jadi bisa mengoreksi bawaan yang sama panjangnya.
  for (const [id, zh] of sendiri) {
    if (from === 'id' && to === 'zh') pool.push([id, zh])
    if (from === 'zh' && to === 'id') pool.push([zh, id])
  }
  if (from === 'id' && to === 'zh') pool.push(...jamMandarin(text), ...nomorMandarin(text), ...namaMandarin(text), ...uangMandarin(text), ...hewanMandarin(text))
  if (from === 'zh' && to === 'id') pool.push(...hariIndonesia(text), ...lebihLama(text), ...berapaBanyak(text), ...obatIndonesia(text))
  const masuk = (kiri: string, kanan: string | undefined) => kanan && kiri.split('|').forEach((k) => pool.push([k, kanan.split('|')[0]!]))
  for (const [id, zh, en] of DUA_ARAH) {
    if (from === 'id' && to === 'zh') masuk(id, zh)
    if (from === 'zh' && to === 'id') masuk(zh, id)
    if (from === 'zh' && to === 'en') masuk(zh, en)
    if (from === 'en' && to === 'zh' && en) masuk(en, zh)
    if (from === 'id' && to === 'en') masuk(id, en)
    if (from === 'en' && to === 'id' && en) masuk(en, id)
  }
  for (const [en, zh, id] of ISTILAH_EN) {
    if (from === 'en') masuk(en, to === 'zh' ? zh : id)
    if (from === 'zh' && to === 'en') masuk(zh, en)
    if (from === 'id' && to === 'en') masuk(id, en)
  }
  if (from === 'id' && to === 'en') KOSAKATA_ID_EN.forEach(([a, b]) => masuk(a, b))
  if (from === 'en' && to === 'id') KOSAKATA_EN_ID.forEach(([a, b]) => masuk(a, b))
  if (from === 'zh' && to === 'en') KOSAKATA_ZH_EN.forEach(([a, b]) => masuk(a, b))
  if (from === 'en' && to === 'zh') KOSAKATA_EN_ZH.forEach(([a, b]) => masuk(a, b))
  if (from === 'id' && to === 'zh') {
    HARIAN_ID.forEach(([a, b]) => masuk(a, b))
    // Yang lebih dulu menang kalau panjangnya sama, jadi daftar yang diuji dalam kalimat didahulukan.
    ID_KE_ZH.forEach(([a, b]) => masuk(a, b))
    KOSAKATA.forEach(([a, b]) => masuk(a, b))
  }
  if (from === 'zh' && to === 'id') {
    HARIAN_ZH.forEach(([a, b]) => masuk(a, b))
    ZH_KE_ID.forEach(([a, b]) => masuk(a, b))
    KOSAKATA_ZH.forEach(([a, b]) => masuk(a, b))
    for (const [zh, arti] of MASAKAN) if (zh.length > 1) masuk(zh, arti[0]!.toLowerCase() + arti.slice(1))
    for (const [zh, arti] of BAHAN) if (zh.length > 1) masuk(zh, arti)
  }

  // Disaring dulu dengan pencarian biasa. Membuat ribuan pola untuk setiap kalimat terasa lambat di HP.
  const kecil = text.toLowerCase()
  let sisa = text
  const out: [string, string][] = []
  for (const [a, b] of pool.filter(([k]) => kecil.includes(k.toLowerCase())).sort((x, y) => y[0].length - x[0].length)) {
    const re = from === 'zh' ? new RegExp(aman(a), 'g') : new RegExp(`(?<![\\p{L}\\p{N}]|\\p{L}-)${aman(a)}${from === 'id' ? '(?:-?(?:nya|ku|mu))?' : ''}(?![\\p{L}\\p{N}]|-\\p{L})`, 'giu')
    const m = sisa.match(re)
    if (!m) continue
    out.push([m[0], b])
    sisa = sisa.replace(re, '\n')
  }
  return out.slice(0, 8)
}

/** "take tomorrow off" pernah menjadi "cut off besok". */
const inggrisJelas = (en: string) =>
  en
    .replace(/\b(?:the |our )?hot water (?:is not|isn['’]t|does not|doesn['’]t) work(?:ing)?\b/gi, (w) => (w[0] === 'T' || w[0] === 'O' ? 'There' : 'there') + ' is no hot water')
    .replace(/\b(?:take|have|get) (today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day) off\b/gi, 'have a day off $1')
    .replace(/\bcall (me|us) an? (cab|taxi)\b/gi, 'call a taxi for $1')

const MILIK = /^(ha|pu|ta|berta|sa|bia)?nya$|^(istri|suami|anak|ibu|bapak|ayah|mama|papa|adik|kakak|teman|temen|pacar|nama|umur|rumah|negara)nya$|^(biasa|sebenar|akhir|seperti|kata|misal|selanjut|berikut|sebelum|arti|pokok|rasa|kaya|maksud|seharus|harus|untung|umum|ada|semua|se\p{L}+)nya$/iu

/**
 * "Kopernya berat" dibaca model kecil sebagai nama orang, dan tanpa "-nya" menjadi "koper yang berat".
 * Sebagai pokok kalimat ditulis "koper itu berat"; di tempat lain "-nya" cukup dibuang.
 */
export const tanpaNya = (id: string, tunjuk = ' itu') =>
  id
    .replace(/(?<=^|[,.!?\n]\s*)((?:\p{L}+ )?)(\p{L}{2,})-?nya(?= \p{L})/giu, (u, depan: string, w: string) => (MILIK.test(w + 'nya') || MILIK.test(depan.trim()) ? u : `${depan}${w}${tunjuk}`))
    .replace(/(\p{L}{2,})-?nya(?!\p{L})/giu, (w, inti: string) => (MILIK.test(inti + 'nya') || inti.length < 3 && !w.includes('-') ? w : inti))

const BAHASA: Record<Lang, string> = { id: '印尼语', zh: '繁体中文', en: '英语' }

/** Kalimat dalam bentuk yang paling mudah dibaca model kecil. Artinya tidak berubah. */
export const mudahkan = (text: string, from: Lang, to: Lang = from === 'zh' ? 'id' : 'zh') => (from === 'id' ? tanpaNya(bakukan(text), to === 'en' ? '' : ' itu') : from === 'zh' ? perjelasMandarin(text) : inggrisJelas(text))

export function susunPerintah(text: string, from: Lang, to: Lang, acuan = istilah(text, from, to)): string {
  return (
    (acuan.length ? `参考下面的翻译：\n${acuan.map(([a, b]) => `${a} 翻译成 ${b}`).join('\n')}\n\n` : '') +
    `将以下文本翻译为${BAHASA[to]}，注意只需要输出翻译后的结果，不要额外解释：\n\n${text}`
  )
}

// Ucapan dari mikrofon sering satu napas tanpa titik. Dipotong di kata sambung, supaya model tidak kehilangan sebagian.
const SAMBUNG = /,? +(?=(?:terus|lalu|habis itu|setelah itu|kemudian|sesudah itu|tapi|tetapi|soalnya|makanya|jadi|and then|then|but|so) )/giu
function napas(kalimat: string): string[] {
  const jumlah = (s: string) => s.split(/\s+/).filter(Boolean).length
  if (jumlah(kalimat) <= 20) return [kalimat]
  const out: string[] = []
  for (const s of kalimat.split(SAMBUNG)) {
    if (out.length && (jumlah(out.at(-1)!) < 7 || jumlah(s) < 4)) out[out.length - 1] += ' ' + s
    else out.push(s)
  }
  return out
}

/**
 * Awalan yang bukan kalimat: nomor daftar, tanda strip, atau jam dan nama pengirim dari chat LINE yang disalin.
 * Kalau ikut diterjemahkan, nomornya hilang dan namanya dianggap bagian kalimat.
 */
export function awalan(baris: string): [depan: string, isi: string] {
  const daftar = baris.match(/^\s*(?:\(?\d{1,2}[.)、]|[-•*·○●◎※])\s*(?=\p{L})/u)?.[0]
  if (daftar) return [daftar.trim() + ' ', baris.slice(daftar.length)]
  const chat = baris.match(/^\s*(?:\[?(?:[\d/.-]+[ ,]+)?(?:[上下]午)?\d{1,2}:\d{2}(?: ?[AP]M)?\]?)[\t ]+([^\s:：]{1,14})[\t :：]+(?=\S)/iu)?.[0]
  return chat ? [chat.trim().replace(/[:：]$/, '').replace(/[\t ]+/g, ' ') + ': ', baris.slice(chat.length)] : ['', baris]
}

/** Teks panjang dipecah per kalimat supaya muat di ingatan model dan hasilnya cepat mulai muncul. */
export function pecah(text: string, from: Lang): string[] {
  const max = from === 'zh' ? 120 : 280
  const out: string[] = []
  for (const baris of text.split(/(\n+)/)) {
    if (baris.length <= max || /^\n/.test(baris)) {
      if (baris) out.push(...(from === 'zh' || /[.!?;]\s+\S/.test(baris) ? [baris] : napas(baris)))
      continue
    }
    let kini = ''
    for (const k of baris.split(/(?<=[.!?;]\s)|(?<=[。！？；])/).flatMap((s) => (s.length <= max ? [s] : (s.match(new RegExp(`[^]{1,${max - 20}}(?:[\\s,，、]|$)|[^]{1,${max - 20}}`, 'g')) ?? [s])))) {
      if (kini && kini.length + k.length > max) {
        out.push(kini)
        kini = ''
      }
      kini += k
    }
    if (kini) out.push(kini)
  }
  return out
}

function jarak(a: string, b: string): number {
  let d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const baru = [i]
    for (let j = 1; j <= b.length; j++) baru[j] = Math.min(d[j]! + 1, baru[j - 1]! + 1, d[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    d = baru
  }
  return d[b.length]!
}

/** Model kecil kadang salah menyalin istilah yang sudah diberi, misalnya "sumpit" ditulis "sapit" dan 高麗菜 ditulis 高麉菜. */
export function betulkanEjaan(hasil: string, acuan: [string, string][]): string {
  for (const [, b] of acuan) {
    if (!/\p{Script=Han}/u.test(b) || b.length < 3 || hasil.includes(b)) continue
    for (let i = 0; i + b.length <= hasil.length; i++) {
      const s = hasil.slice(i, i + b.length)
      const beda = [...b].filter((c, k) => c !== s[k])
      if (beda.length === 1 && /^\p{Script=Han}$/u.test(s[b.indexOf(beda[0]!)]!)) {
        hasil = hasil.slice(0, i) + b + hasil.slice(i + b.length)
        break
      }
    }
  }
  for (const inti of acuan.flatMap(([, b]) => b.toLowerCase().match(/\p{L}{6,}/gu) ?? [])) {
    if (hasil.toLowerCase().includes(inti)) continue
    hasil = hasil.replace(/\p{L}{5,}/gu, (w) => {
      const k = w.toLowerCase()
      const d = jarak(k, inti)
      const mirip = k[0] === inti[0] && !inti.startsWith(k) && (d <= 2 || (d === 3 && k.slice(0, 4) === inti.slice(0, 4)))
      return mirip ? (w[0] === k[0] ? inti : inti[0]!.toUpperCase() + inti.slice(1)) : w
    })
  }
  return hasil
}

/** Merapikan keluaran model: buang label, samakan mata uang, pakai sapaan sopan bila diminta. */
export function rapikan(hasil: string, sumber: string, to: Lang, sopan = false): string {
  let t = hasil.trim().replace(/^\**(印尼[语語]|英[语語]|[繁简簡]?[体體]?中文|Terjemahan)\**\s*[：:]\**\s*/i, '')
  if (!/\n/.test(sumber.trim())) t = t.split(/\n\s*\n/)[0]!.trim()
  if (to === 'zh') {
    t = t.replace(/巴厘島|巴里島|峇厘島/g, '峇里島').replace(/妳/g, '你').replace(/(?<!一)把把/g, '把').replace(/被(\p{Script=Han}{1,6}?)被(?=\p{Script=Han})/gu, '被$1').replace(/繝/g, '繃').replace(/鍒/g, '鍋').replace(/起(?:了|過)?起(?=蕁)/g, '起了').replace(/(?<=\p{Script=Han}),(?=\p{Script=Han})/gu, '，').replace(/(?<=\p{Script=Han})\?/gu, '？').replace(/(?<=\p{Script=Han})!/gu, '！')
    return sopan ? t.replace(/你(?!們)/g, '您') : t
  }
  // 元 di Taiwan bukan rupiah. Salah mata uang jauh lebih berbahaya daripada kalimat yang kaku.
  if (/[元塊]/.test(sumber) && !/印尼盾|盧比|盾/.test(sumber)) t = t.replace(/\bRp\.?\s*(?=\d)/g, 'NT$').replace(/(\d[\d.,]*\d|\d)\s*rupiah/gi, '$1 yuan').replace(/\brupiah\b/gi, 'dolar Taiwan')
  return t
    .replace(/\bterter(?=iris|injak|bentur|jepit|gores|sandung|tarik|sengat)/gi, (w) => w.slice(0, 3))
    .replace(/(\d[\d.,]*\d|\d)\s*(yuan|NT\$|NTD|TWD)(?![a-z])/gi, 'NT$$$1')
    .replace(/(?<!\p{L})(mau|akan|bisa|di|ke|yang|untuk|dengan|dan|ada|dari|tidak) \1(?!\p{L}|-)/giu, '$1')
    .replace(/\bsedang dalam sedang\b/gi, 'sedang')
    .replace(/\bhari hari (?=Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu|ini|libur)/gi, 'hari ')
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase())
}
