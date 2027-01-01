import { MASAKAN } from '../data/masakan'
import { parseChineseNumber } from './numbers'
import type { Lang } from './types'

/**
 * Daftar istilah yang dikirim bersama kalimat ke penerjemah di HP. Isinya hanya kata yang
 * terbukti salah saat model diuji tanpa bantuan, misalnya HP menjadi 生命值 dan babi menjadi 媽媽.
 * Setiap istilah menambah waktu baca sekitar setengah detik, jadi kata yang sudah benar tidak dimasukkan. Kolom pertama boleh berisi beberapa
 * ejaan dipisah "|", yang paling depan dipakai saat menerjemahkan ke Indonesia.
 */
const DUA_ARAH: [id: string, zh: string, en?: string][] = [
  ['lusa', '後天', 'the day after tomorrow'],
  ['tiga hari lagi', '大後天', 'three days from now'],
  ['uang lembur', '加班費', 'overtime pay'],
  ['shift siang|masuk siang', '中班', 'mid shift'],
  ['resepsionis', '櫃檯', 'front desk'],
  ['lobi', '大廳', 'lobby'],
  ['kartu kamar', '房卡', 'key card'],
  ['agen', '仲介', 'agency'],
  ['kontrak kerja', '勞動契約', 'employment contract'],
  ['ARC (izin tinggal)|ARC|izin tinggal', '居留證', 'ARC (residence permit)'],
  ['asuransi kesehatan (jianbao)|asuransi kesehatan', '健保', 'National Health Insurance'],
  ['asuransi tenaga kerja (laobao)|asuransi tenaga kerja', '勞保', 'labor insurance'],
  ['jadwal kerja|jadwal shift', '班表', 'work schedule'],
  ['absen', '打卡', 'clock in'],
  ['cuti tahunan', '特休', 'annual leave'],
  ['bus jemputan|shuttle bus|shuttle', '接駁車', 'shuttle bus'],
  ['kereta cepat (HSR)|stasiun kereta cepat|kereta cepat|HSR', '高鐵', 'HSR'],
  ['MRT', '捷運', 'MRT'],
  ['EasyCard|kartu EasyCard', '悠遊卡', 'EasyCard'],
  ['nasi kotak|bento', '便當', 'bento'],
  ['arak beras|arak masak', '米酒', 'rice wine'],
  ['tahu busuk', '臭豆腐', 'stinky tofu'],
  ['sepeda motor', '機車', 'scooter'],
  ['mati listrik|mati lampu|listrik mati|listriknya mati', '停電', 'power outage'],
  ['Bali', '峇里島', 'Bali'],
  ['Denpasar', '登巴薩', 'Denpasar'],
  ['Hsinchu', '新竹', 'Hsinchu'],
  ['Zhudong', '竹東', 'Zhudong'],
  ['Wufeng', '五峰', 'Wufeng'],
  ['Qingquan', '清泉', 'Qingquan'],
  ['Guanwu', '觀霧', 'Guanwu'],
  ['Sheipa Leisure Farm', '雪霸休閒農場', 'Sheipa Leisure Farm'],
  ['Sheipa', '雪霸', 'Sheipa'],
  ['Miaoli', '苗栗', 'Miaoli'],
  ['Taroko', '太魯閣', 'Taroko'],
  ['Jiufen', '九份', 'Jiufen'],
  ['Alishan', '阿里山', 'Alishan'],
  ['Sun Moon Lake', '日月潭', 'Sun Moon Lake'],
]

const ID_KE_ZH: [id: string, zh: string][] = [
  ['lembur', '加班'],
  ['libur', '休假'],
  ['izin cuti|cuti', '請假'],
  ['masuk pagi', '上早班'],
  ['masuk malam', '上晚班'],
  ['shift', '班'],
  ['piket', '值班'],
  ['magang', '實習'],
  ['atasan', '主管'],
  ['rombongan', '團體'],
  ['mess|asrama', '宿舍'],
  ['teman sekamar|temen sekamar', '室友'],
  ['pulang duluan', '先下班回去'],
  ['absen pulang', '下班打卡'],
  ['telat bangun', '睡過頭'],
  ['ketiduran', '不小心睡著'],
  ['tanggal merah', '國定假日'],
  ['HP', '手機'],
  ['pulsa', '電話儲值'],
  ['kuota', '網路流量'],
  ['colokan', '插座'],
  ['WC', '廁所'],
  ['mampet', '堵住了'],
  ['sapu|menyapu', '掃地'],
  ['mengepel|ngepel', '拖地'],
  ['kain pel|pel', '拖把'],
  ['lap|ngelap|mengelap', '擦'],
  ['ember', '水桶'],
  ['seprai|sprei|seprei', '床單'],
  ['koper', '行李箱'],
  ['kunci kamar', '房間鑰匙'],
  ['ketinggalan di|ketinggalan di dalam', '忘在'],
  ['kulkas', '冰箱'],
  ['kompor', '瓦斯爐'],
  ['wajan', '炒鍋'],
  ['sumpit', '筷子'],
  ['air panas', '熱水'],
  ['listrik', '電'],
  ['sepatu', '鞋子'],
  ['nasi goreng', '炒飯'],
  ['nasi', '飯'],
  ['bubur', '粥'],
  ['babi|daging babi', '豬肉'],
  ['minyak babi', '豬油'],
  ['gula', '糖'],
  ['sambal', '辣椒醬'],
  ['kecap manis', '甜醬油'],
  ['kecap', '醬油'],
  ['telur ceplok|ceplok', '荷包蛋'],
  ['telur dadar|dadar', '煎蛋捲'],
  ['jamur', '香菇'],
  ['pohon teh', '茶樹'],
  ['bon', '帳單'],
  ['kembalian', '找的錢'],
  ['bisa kurang', '可以算便宜一點嗎'],
  ['minimarket', '便利商店'],
  ['ojek', '計程機車'],
  ['kotor', '髒'],
  ['halte', '公車站'],
  ['pusing', '頭暈'],
  ['masuk angin', '著涼感冒'],
  ['buat apa', '做什麼用'],
  ['ngapain', '做什麼'],
  ['tamu', '客人'],
]

const ZH_KE_ID: [zh: string, id: string][] = [
  ['排休', 'jadwal libur'],
  ['停班', 'kantor libur karena cuaca'],
  ['早退', 'pulang lebih awal'],
  ['扣錢', 'potong gaji'],
  ['缺人', 'kekurangan orang'],
  ['換班', 'tukar shift'],
  ['大廳', 'lobi'],
  ['掃一下', 'sapu'],
  ['掃地', 'menyapu'],
  ['拖地', 'mengepel lantai'],
  ['拖一拖', 'dipel'],
  ['泡水', 'rendam di air'],
  ['備料', 'menyiapkan bahan masakan'],
  ['分開放', 'taruh terpisah'],
  ['收一收', 'bereskan'],
  ['補一下', 'isi lagi'],
  ['先上', 'hidangkan dulu'],
  ['桌子', 'meja'],
  ['床單', 'seprai'],
  ['熱水器', 'pemanas air'],
  ['電源', 'listrik'],
  ['瓦斯', 'gas'],
  ['退冰', 'cairkan dari beku'],
  ['廚餘', 'sampah sisa makanan'],
  ['回收', 'daur ulang'],
  ['退房', 'check-out'],
  ['入住', 'check-in'],
  ['客滿', 'penuh'],
  ['公休', 'tutup libur'],
  ['打烊', 'tutup'],
  ['內用', 'makan di tempat'],
  ['外帶', 'bawa pulang'],
  ['打包', 'bungkus'],
  ['外送', 'pesan antar'],
  ['去冰', 'tanpa es'],
  ['正常冰', 'es normal'],
  ['發票', 'struk'],
  ['載具', 'kode struk digital (zaiju)'],
  ['統編', 'nomor pajak perusahaan (tongbian)'],
  ['集點', 'kumpulkan poin'],
  ['博愛座', 'kursi prioritas'],
  ['借過', 'permisi, numpang lewat'],
  ['等一下再說', 'nanti saja dibicarakan'],
  ['不舒服', 'sakit'],
  ['辛苦了', 'terima kasih atas kerja kerasnya'],
  ['台鐵', 'kereta TRA'],
  ['雨衣', 'jas hujan'],
  ['虎頭蜂', 'tawon besar berbahaya'],
  ['寒流', 'cuaca sangat dingin'],
  ['落石', 'batu longsor'],
  ['宵夜', 'camilan malam'],
  ['禮拜六日', 'Sabtu dan Minggu'],
  ['週六日', 'Sabtu dan Minggu'],
  ['垃圾分好', 'pilah sampahnya'],
]

const aman = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Istilah yang benar-benar ada di kalimat. Yang panjang menang, jadi 大後天 tidak ikut terbaca 後天. */
export function istilah(text: string, from: Lang, to: Lang): [string, string][] {
  const pool: [string, string][] = []
  const masuk = (kiri: string, kanan: string | undefined) => kanan && kiri.split('|').forEach((k) => pool.push([k, kanan.split('|')[0]!]))
  for (const [id, zh, en] of DUA_ARAH) {
    if (from === 'id' && to === 'zh') masuk(id, zh)
    if (from === 'zh' && to === 'id') masuk(zh, id)
    if (from === 'zh' && to === 'en') masuk(zh, en)
    if (from === 'en' && to === 'zh' && en) masuk(en, zh)
  }
  if (from === 'id' && to === 'zh') ID_KE_ZH.forEach(([a, b]) => masuk(a, b))
  if (from === 'zh' && to === 'id') {
    ZH_KE_ID.forEach(([a, b]) => masuk(a, b))
    for (const [zh, arti] of MASAKAN) if (zh.length > 2) masuk(zh, arti[0]!.toLowerCase() + arti.slice(1))
  }

  let sisa = text
  const out: [string, string][] = []
  for (const [a, b] of pool.sort((x, y) => y[0].length - x[0].length)) {
    const re = from === 'zh' ? new RegExp(aman(a), 'g') : new RegExp(`(?<![\\p{L}\\p{N}])${aman(a)}${from === 'id' ? '(?:nya|ku|mu)?' : ''}(?![\\p{L}\\p{N}])`, 'giu')
    const m = sisa.match(re)
    if (!m) continue
    out.push([m[0], b])
    sisa = sisa.replace(re, '\n')
  }
  return out.slice(0, 6)
}

const JAM = '[零一二兩三四五六七八九十]{1,3}|\\d{1,2}'
const jam = (s: string) => (/\d/.test(s) ? +s : parseChineseNumber(s))

/** 六點半 menjadi 6:30 dan 三百五 menjadi 350, karena model kecil sering salah membaca keduanya. */
export function angkaJelas(zh: string): string {
  return zh
    .replace(new RegExp(`(${JAM})點半`, 'g'), (_, h: string) => `${jam(h)}:30`)
    .replace(new RegExp(`(${JAM})點(${JAM}|[二三四五]十[一二三四五六七八九]?)分`, 'g'), (_, h: string, m: string) => `${jam(h)}:${String(jam(m)).padStart(2, '0')}`)
    .replace(/[一二兩三四五六七八九][一二兩三四五六七八九十百千萬零]*[百千萬][一二兩三四五六七八九十百千萬零]*/g, (n) => (n.length > 2 ? String(parseChineseNumber(n)) : n))
}

const MILIK = /^(ha|pu|ta|berta|sa|bia)?nya$|^(istri|suami|anak|ibu|bapak|ayah|mama|papa|adik|kakak|teman|temen|pacar|nama|umur|rumah|negara)nya$|^(biasa|sebenar|akhir|seperti|kata|misal|selanjut|sebelum|arti|pokok|rasa|kaya|maksud|seharus|harus|untung|umum|ada|semua|se\p{L}+)nya$/iu

/** "Kopernya berat" dibaca model kecil sebagai nama orang. Di percakapan, "-nya" pada benda cuma berarti "itu". */
export const tanpaNya = (id: string) => id.replace(/\p{L}{3,}nya(?!\p{L})/giu, (w) => (MILIK.test(w) ? w : w.slice(0, -3)))

const BAHASA: Record<Lang, string> = { id: '印尼语', zh: '繁体中文', en: '英语' }

export function susunPerintah(text: string, from: Lang, to: Lang): string {
  if (from === 'id') text = tanpaNya(text)
  const acuan = istilah(text, from, to)
  return (
    (acuan.length ? `参考下面的翻译：\n${acuan.map(([a, b]) => `${a} 翻译成 ${b}`).join('\n')}\n\n` : '') +
    `将以下文本翻译为${BAHASA[to]}，注意只需要输出翻译后的结果，不要额外解释：\n\n${text}`
  )
}

/** Teks panjang dipecah per kalimat supaya muat di ingatan model dan hasilnya cepat mulai muncul. */
export function pecah(text: string, from: Lang): string[] {
  const max = from === 'zh' ? 120 : 280
  const out: string[] = []
  for (const baris of text.split(/(\n+)/)) {
    if (baris.length <= max || /^\n/.test(baris)) {
      if (baris) out.push(baris)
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

/** Merapikan keluaran model: buang label, samakan mata uang, pakai sapaan sopan bila diminta. */
export function rapikan(hasil: string, sumber: string, to: Lang, sopan = false): string {
  let t = hasil.trim().replace(/^\**(印尼[语語]|英[语語]|[繁简簡]?[体體]?中文|Terjemahan)\**\s*[：:]\**\s*/i, '')
  if (!/\n/.test(sumber.trim())) t = t.split(/\n\s*\n/)[0]!.trim()
  if (to === 'zh') {
    t = t.replace(/巴厘島|巴里島|峇厘島/g, '峇里島').replace(/妳/g, '你').replace(/(?<=\p{Script=Han}),(?=\p{Script=Han})/gu, '，').replace(/(?<=\p{Script=Han})\?/gu, '？').replace(/(?<=\p{Script=Han})!/gu, '！')
    return sopan ? t.replace(/你(?!們)/g, '您') : t
  }
  return t
    .replace(/(\d[\d.,]*\d|\d)\s*(yuan|NT\$|NTD|TWD)(?![a-z])/gi, 'NT$$$1')
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase())
}
