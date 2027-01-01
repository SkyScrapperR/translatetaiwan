import { parseChineseNumber } from './numbers'

/**
 * Bahasa chat dan lisan ("klo bs bentar aja", "kerjain", "jam setengah tujuh") diubah ke bentuk baku
 * sebelum diterjemahkan di HP. Model kecil tidak mengenal bentuk itu: "bentar" dibacanya sebagai nama orang.
 */
const BAKU: Record<string, string> = Object.fromEntries(
  `tidak=ga,gak,gk,ngga,nggak,enggak,engga,ndak,tdk,tak,kagak
tidak apa-apa=gapapa,gpp,gakpapa,nggakpapa
tidak usah=gausah,gakusah
tidak ada=gaada,gada,gakada
tidak mau=gamau,gakmau
tidak bisa=gabisa,gakbisa,gabs
tidak tahu=gatau,gaktau,gtau,gatahu
sudah=udah,udh,dah,sdh,uda
belum=blm,blom,belom
sebentar=bentar,bntr,sbntr
nanti=ntar,entar,nti
kalau=kalo,klo,klu
bagaimana=gimana,gmn,gmna,gimna
kenapa=knp,knpa,napa
yang=yg
dengan=dgn,dg
untuk=utk
karena=krn,karna
jangan=jgn,jng,jangn
di mana=dmn,dmna,dimana
ke mana=kmn,kmna,kemana
kamu=km,kmu,lu,elo,elu
saya=sy,gue,gw,gwa
aku=ak,aq,akuu
kami=kmi
mereka=mrk
lagi=lg,lgi
juga=jg,jga
bisa=bs,bsa
orang=org
sekarang=skrg,skrng,skg
besok=bsk,besuk
kemarin=kmrn,kmarin,kemaren
sama=sm,ama
terima kasih=mksh,makasih,makasi,mksih,trims,tengkyu
pakai=pake,pke
memakai=make
mencari=nyari
menunggu=nunggu,nungguin
mengambil=ngambil
berbicara=ngomong,ngobrol
bertanya=nanya
mencuci=nyuci
menyiram=nyiram
menaruh=naro,naruh
taruh=taro,tarok
membuat=bikin
mengantar=nganter,ngantar
antar=anter
memberi=ngasih
diberi=dikasih,dikasi
beri=kasi
mengerjakan=ngerjain
mengisi daya=ngecas,ngecharge,ngcas
dapat=dapet,dpt
teman=temen,tmn
benar=bener,bnr
lelah=cape,capek,capai
lapar=laper
lihat=liat,lht
dengar=denger
senang=seneng
malas=males
cepat=cepet,cpt
ayo cepat=buruan,buru
dekat=deket
hilang=ilang
habis=abis,hbs
sampai=sampe,ampe,smpe,nyampe,nyampek
seperti=kayak,kyk,ky
memang=emang,emg
besar=gede
saja=aja,aj,doang
terus=trus,trs,mulu
malam=malem,mlm
pagi=pgi
berapa=brp,brapa,brpa
harus=hrs
dari=dr
dulu=dlu,dl
tanggal=tgl
jadi=jd,jdi
kerja=krj,krja
masih=msh,msi
banyak=byk,bnyk
supaya=spy,biar
sebelum=sblm,sebelom
setelah=stlh,stelah
tadi=tdi
tempat=tmpt,tmpat
hari=hr
bulan=bln
tahun=thn
menit=mnt
pulang=plg,plng
makan=mkn
minum=mnm
tolong=tlg,tlng,tlong,tulung
balas=bls
tapi=tp,tpi
ingin=pengen,pgn,pingin,pngen
pedas=pedes
sekali=banget,bgt,bngt,bener-bener
kirim=krm
semua=smua,smw
mungkin=mgkn
baru=br
coba=cobain
bantu=bantuin
tunggu=tungguin
antarkan=anterin,antarin
tutup=tutupin
isi=isiin
taruh=taruhin,taroin
buang=buangin
lipat=lipetin,lipatin
simpan=simpen,simpenin
ulangi=ulangin
perbaiki=benerin,betulin
izin=ijin
hujan=ujan
dalam=dalem
pintar=pinter
segar=seger
bersama=bareng,barengan
ramai=rame,rame-rame
saudara=sodara
mengerti=ngerti`
    .split('\n')
    .flatMap((b) => {
      const [baku, chat] = b.split('=') as [string, string]
      return chat.split(',').map((c) => [c, baku])
    }),
)

// "bersihin" berarti "bersihkan". Hanya kata kerja yang didaftar, supaya "kemarin" dan "ruangin" tidak ikut.
const KAN = 'kerja|ambil|beli|buka|bawa|mati|bersih|beres|keluar|pindah|kirim|bayar|tanya|lepas|pasang|angkat|cuci|ganti|panas|dingin|potong|jelas|ajar|siap|rapi|pisah|turun|jemur|cerita|kosong|balik|masak|pesan|carik|cari|sampai|habis|kering|rebus|goreng|telepon'
const KERJA = new RegExp(`^(di)?(${KAN})in$`, 'i')
const KHUSUS: Record<string, string> = { masukin: 'masukkan', tunjukin: 'tunjukkan', naikin: 'naikkan', nyalain: 'nyalakan', telponin: 'teleponkan' }

const besar = (asal: string, baru: string) => (/^\p{Lu}/u.test(asal) ? baru[0]!.toUpperCase() + baru.slice(1) : baru)

const ANGKA = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'dua belas']
const N = `\\d{1,2}|dua belas|sebelas|sepuluh|${ANGKA.slice(1, 10).join('|')}`
const nilai = (s: string) => (/\d/.test(s) ? +s : s === 'seperempat' ? 15 : ({ 'dua puluh': 20, 'dua puluh lima': 25, 'lima belas': 15 } as Record<string, number>)[s] ?? ANGKA.indexOf(s.toLowerCase()))
const JAM_ID = new RegExp(
  `(?<!\\p{L})(?:jam|pukul)\\s+(setengah\\s+)?(${N})(?:[.:](\\d{2}))?(?:\\s+(kurang|lewat|lebih)\\s+(seperempat|dua puluh lima|dua puluh|lima belas|${N})(?:\\s+menit)?)?(?:\\s+(pagi|siang|sore|malam|subuh|dini hari))?(?![\\p{L}\\p{N}])`,
  'giu',
)

function waktu(jam: number, bagian: string | undefined): string {
  if (!bagian) return ''
  if (/subuh|dini/.test(bagian)) return '凌晨'
  if (bagian === 'pagi') return jam < 5 ? '凌晨' : '早上'
  if (bagian === 'siang') return jam === 12 ? '中午' : jam >= 9 && jam < 12 ? '上午' : '下午'
  if (bagian === 'sore') return jam >= 6 && jam < 12 ? '傍晚' : '下午'
  return jam === 12 ? '半夜' : jam < 5 ? '凌晨' : '晚上'
}

/** "jam setengah tujuh pagi" berarti 6:30, bukan 7:30. Dihitung di sini, lalu dikirim sebagai istilah jadi. */
export function jamMandarin(id: string): [string, string][] {
  return [...id.matchAll(JAM_ID)].flatMap((m) => {
    let j = nilai(m[2]!)
    let menit = m[3] ? +m[3] : 0
    if (m[1]) [j, menit] = [j - 1 || 12, 30]
    if (m[4]) menit = nilai(m[5]!)
    if (m[4]?.toLowerCase() === 'kurang') [j, menit] = [j - 1 || 12, 60 - menit]
    if (!(m[1] || m[3] || m[4] || m[6]) || j > 24 || menit > 59) return []
    return [[m[0], `${waktu(j, m[6]?.toLowerCase())}${j}點${menit === 30 ? '半' : menit ? `${String(menit).padStart(2, '0')}分` : ''}`] as [string, string]]
  })
}

/** "meja 4" pernah menjadi 四人桌 (meja untuk empat orang), jadi nomor meja dan kamar ditulis lengkap. */
export const nomorMandarin = (id: string): [string, string][] =>
  [...id.matchAll(/(?<!\p{L})(meja|kamar)(?: nomor| no\.?)? (\d{1,4})(?![\d.,:]*\d| *(?:orang|kursi))/giu)].map((m) => [m[0], m[2] + (m[1]!.toLowerCase() === 'meja' ? '號桌' : '號房')])

/** "uang dua puluh ribu" pernah menjadi 20000錢. Mata uangnya selalu dolar Taiwan kecuali disebut lain. */
export const uangMandarin = (id: string): [string, string][] =>
  [...id.matchAll(/(?<!\p{L})uang(?: sebesar| sejumlah| sebanyak)? (\d[\d.,]*\d|\d)(?! *(?:rupiah|dolar|yuan|baht|lembar|koin|orang|kali))(?![\p{L}\d])/giu)].map((m) => [m[0], `${m[1]}元`])

const MARGA = new Map(
  `Chen陳 Lin林 Huang黃 Chang張 Zhang張 Li李 Lee李 Wang王 Wu吳 Liu劉 Tsai蔡 Cai蔡 Yang楊 Hsu許 Xu許 Cheng鄭 Zheng鄭 Hsieh謝 Xie謝 Kuo郭 Guo郭 Hung洪 Hong洪 Chiu邱 Qiu邱 Tseng曾 Zeng曾 Liao廖 Lai賴 Chou周 Zhou周 Yeh葉 Ye葉 Su蘇 Chuang莊 Zhuang莊 Ho何 Hsiao蕭 Xiao蕭 Lo羅 Luo羅 Kao高 Gao高 Pan潘 Chien簡 Jian簡 Chu朱 Zhu朱 Chung鍾 Zhong鍾 Peng彭 Shen沈`
    .split(' ')
    .map((x) => [x.slice(0, -1).toLowerCase(), x.at(-1)!]),
)
/** "Pak Chen" ditulis 陳先生. Hanya marga yang paling umum di Taiwan, dan hanya kalau ada panggilannya. */
export const namaMandarin = (id: string): [string, string][] =>
  [...id.matchAll(/(?<!\p{L})(pak|bapak|tuan|bu|ibu|nyonya|nona|mbak) (\p{Lu}\p{Ll}+)(?!\p{L})/giu)].flatMap((m) => {
    // "pak yang tadi" bukan Pak Yang, jadi huruf besarnya ikut menentukan.
    const marga = /^\p{Lu}/u.test(m[2]!) && MARGA.get(m[2]!.toLowerCase())
    return marga ? [[m[0], marga + (/^(?:pak|bapak|tuan)$/i.test(m[1]!) ? '先生' : /^(?:nona|mbak)$/i.test(m[1]!) ? '小姐' : '女士')] as [string, string]] : []
  })

const SATUAN: Record<string, number> = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 }
const TETAP: Record<string, number> = { sepuluh: 10, sebelas: 11, seratus: 100, seribu: 1000 }
const KATA_ANGKA = `(?:${[...Object.keys(SATUAN), ...Object.keys(TETAP), 'belas', 'puluh', 'ratus', 'ribu', 'juta'].join('|')})`
const DERET = new RegExp(`(?<![\\p{L}\\d-])${KATA_ANGKA}(?: ${KATA_ANGKA})+(?![\\p{L}-])`, 'giu')

/** "empat puluh orang" pernah menjadi 四十分人. Angka dua kata ke atas ditulis dengan digit, kecuali deret seperti "dua tiga". */
export function angkaDigit(id: string): string {
  return id.replace(DERET, (s) => {
    let juta = 0
    let ribu = 0
    let kini = 0
    let satu: number | null = null
    for (const k of s.toLowerCase().split(' ')) {
      if (k in SATUAN) {
        if (satu !== null) return s
        satu = SATUAN[k]!
      } else if (k in TETAP) {
        if (satu !== null) return s
        if (k === 'seribu') ribu += 1000
        else kini += TETAP[k]!
      } else if (k === 'belas' || k === 'puluh' || k === 'ratus') {
        if (satu === null) return s
        kini += k === 'belas' ? 10 + satu : satu * (k === 'puluh' ? 10 : 100)
        satu = null
      } else {
        const n = kini + (satu ?? 0)
        if (!n) return s
        if (k === 'ribu') ribu += n * 1000
        else juta += n * 1e6
        kini = 0
        satu = null
      }
    }
    return String(juta + ribu + kini + (satu ?? 0))
  })
}

export function bakukan(id: string): string {
  return angkaDigit(id)
    // Di Indonesia 28.500 berarti dua puluh delapan ribu, di Taiwan titik berarti pecahan.
    .replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?![\d.])/g, (n) => n.replaceAll('.', ''))
    .replace(/(?<![\d.,])(\d+(?:[.,]\d)?) ?(?:rb|ribu)(?!\p{L})(?! *\p{N})/giu, (_, n: string) => String(Math.round(+n.replace(',', '.') * 1000)))
    .replace(/^(?:pak|bu|bapak|ibu)(?: sopir)?, +(?=\p{L})/iu, '')
    .replace(/^(?:kak|kakak|mas|mbak|bang|bro|sis|gan|min)[, ]+(?=\p{L})/iu, '')
    .replace(/(?:, *(?:kak|mas|mbak|bang|bro|sis|gan|min)| +(?:kak|mbak|bro|sis))(?=\s*[.?!]*$)/iu, '')
    .replace(/(?<!\p{L})(?:wk){2,}w?k?(?!\p{L})|(?<!\p{L})(?:he){2,}(?!\p{L})|(?<!\p{L})(?:ha){2,}h?(?!\p{L})/giu, '')
    .replace(/(?<=\p{L})[, ]+(?:deh|dong|donk|sih|nih|tuh|loh|lho|lah|yaa+)(?!\p{L})/giu, '')
    .replace(/(?<![\p{L}-])kok(?= \p{L})/giu, (k) => besar(k, 'kenapa'))
    .replace(/(?<![\p{L}\p{N}-])\p{L}[\p{L}-]*(?![\p{L}\p{N}])/gu, (w, di: number, kalimat: string) => {
      const k = w.toLowerCase()
      // "5 km", "dr. Budi", dan singkatan huruf besar seperti "HR" bukan bahasa chat.
      if ((w.length > 1 && w === w.toUpperCase() && kalimat !== kalimat.toUpperCase()) || (k === 'km' && /\d ?$/.test(kalimat.slice(0, di))) || (k === 'dr' && kalimat[di + 2] === '.')) return w
      if (Object.hasOwn(BAKU, k)) return besar(w, BAKU[k]!)
      if (Object.hasOwn(KHUSUS, k)) return besar(w, KHUSUS[k]!)
      if (k.endsWith('nya') && Object.hasOwn(BAKU, k.slice(0, -3))) return besar(w, BAKU[k.slice(0, -3)]!.replace(/^\S+/, '$&nya'))
      return w.replace(KERJA, '$1$2kan')
    })
    // "kasih aku" berarti "beri aku", tetapi model membacanya sebagai kasih sayang.
    .replace(/(?<!terima |\p{L})kasih(?= (?:aku|saya|kami|dia|ke|tahu|tamu|ini|itu|satu|\d))/giu, (k) => besar(k, 'beri'))
    // "Ibuku guru" tanpa "adalah" dibaca sebagai dua orang.
    .replace(/(?<!\p{L})((?:ibu|ayah|bapak|kakak|adik|istri|suami|pacar|teman)(?:ku|nya| saya| aku)|saya|aku|dia) (?=(?:seorang )?(?:guru|dokter|perawat|petani|mahasiswa|mahasiswi|pelajar|sopir|koki|pedagang|polisi|karyawan|pegawai|tukang|nelayan|orang) ?)/giu, '$1 adalah ')
    // "kalau Mandarin masih belajar" di tengah kalimat membandingkan, bukan mengandaikan.
    .replace(/(?<=, )kalau (?=(?:bahasa |yang )?(?:Mandarin|Inggris|Indonesia|Hokkien|Hakka)(?!\p{L}))/giu, 'sedangkan ')
    // "bilang ke tamu" pernah dibaca "sebagai tamu".
    .replace(/(?<!\p{L})(?:bilang|beri tahu|kasih tahu|ngomong) (?:ke|kepada|pada|sama) (?=\p{L})/giu, (w) => besar(w, 'beri tahu '))
    // "paket atas nama Lin" pernah menjadi 以林為名的包裹.
    .replace(/(?<=\S) atas nama ((?:(?:[Pp]ak|[Bb]u|[Bb]apak|[Ii]bu|[Mm]as|[Mm]bak) )?\p{Lu}\p{L}*)(?!\p{L})(?=([^\s]?))/gu, (_, nama: string, lanjut: string, di: number, k: string) => /paket|kiriman|barang/i.test(k.slice(0, di)) ? `, penerimanya ${nama}${lanjut ? '' : k.slice(di).trimEnd().length > ` atas nama ${nama}`.length ? ',' : ''}` : ` dengan nama ${nama}`)
    .replace(/ {2,}/g, ' ')
    // "Besok aku masuk jam 6" berarti mulai kerja, kecuali yang dibicarakan tamu.
    .replace(/(?<!\p{L})masuk(?= (?:jam|pukul|besok|lusa|hari|kalau)(?!\p{L}))/giu, (w, di: number, k: string) => (/(?:tamu|kamar|check|gaji|uang|rombongan)[^,.;!?]*$/i.test(k.slice(0, di)) ? w : 'masuk kerja'))
    .trim()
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

const angka = (s: string) => (/\d/.test(s) ? s : String(parseChineseNumber(s)))
const HAN = '[一二兩三四五六七八九十百千萬零]'

/**
 * 等一下 di awal kalimat kerja berarti "nanti", bukan "tunggu". 找你五十 berarti kembalian, bukan mencari orang.
 * "，把…" tanpa pelaku adalah perintah, bukan lanjutan dari orang yang disebut sebelumnya.
 */
export const perjelasMandarin = (zh: string) =>
  angkaJelas(zh)
// "一個八十" tanpa satuan uang dibaca model sebagai "delapan puluh satu".
    .replace(new RegExp(`(${HAN}{1,3}|\\d+)(個月|小時|[個份碗杯斤盒包條顆支瓶串袋張件組箱籠盤鍋桶罐人位晚天次])\\s*(${HAN}{2,}|\\d{2,})(?=[，。！？、,\\s]|$)`, 'gu'), (_, n: string, u: string, h: string) => `${n}${u}${angka(h)}元`)
    .replace(new RegExp(`(${HAN}+|\\d+)\\s*(?:元|塊錢|塊(?!\\p{Script=Han}))`, 'gu'), (_, n: string) => `${angka(n)}元`)
    .replace(/(?<![請你您先稍我])等一下(?=\p{Script=Han})(?!再說)/gu, '待會')
    .replace(/找[你您]\s*((?:NT\$|\$)?\s*\d[\d,]*)\s*[元塊]?/g, '找零$1元給你')
    // "手機號碼給我" meminta nomor lawan bicara, tetapi pernah menjadi "berikan nomor ponselku".
    .replace(/(?<=^|[，。？！\s])(?!請|把|拿|交|傳|借|送|寄|還|幫|留|打|賣|介紹|發|都|再|先|也)(\p{Script=Han}{2,6})給我(?=[，。！]|$)/gu, '請把你的$1給我')
    .replace(/，把(?=[^，。！？了]*(?:[，。！？]|$))/g, '。請把')

/** 多二十分鐘 berarti "dua puluh menit lebih lama", bukan "lebih dari dua puluh menit". */
export const lebihLama = (zh: string): [string, string][] =>
  [...zh.matchAll(new RegExp(`(?<![很好太不沒最])多(${HAN}{1,3}|\\d{1,3})(分鐘|個?小時|天)`, 'gu'))].map((m) => [m[0], `${angka(m[1]!)} ${m[2] === '分鐘' ? 'menit' : m[2] === '天' ? 'hari' : 'jam'} lebih lama`])

const SATUAN_TANYA: Record<string, string> = { 個人: 'berapa orang', 位: 'berapa orang', 個: 'berapa', 天: 'berapa hari', 次: 'berapa kali', 間: 'berapa kamar', 樓: 'lantai berapa', 歲: 'berapa umur', 分鐘: 'berapa menit', 個小時: 'berapa jam', 個月: 'berapa bulan' }
/** 幾個人 di kalimat tanya berarti "berapa orang", tetapi pernah menjadi "beberapa orang". */
export const berapaBanyak = (zh: string): [string, string][] =>
  /[？?]\s*$/.test(zh) ? [...zh.matchAll(/(?<![好十])幾(個小時|個人|個月|分鐘|[個位天次間樓歲])/g)].map((m) => [m[0], SATUAN_TANYA[m[1]!]!]) : []

const HARI: Record<string, string> = { 一: 'Senin', 二: 'Selasa', 三: 'Rabu', 四: 'Kamis', 五: 'Jumat', 六: 'Sabtu', 日: 'Minggu', 天: 'Minggu' }

/** 每週三 berarti "setiap hari Rabu", tetapi model membacanya "tiga kali seminggu". */
export function hariIndonesia(zh: string): [string, string][] {
  return [...zh.matchAll(/(每個?|下下個?|下個?|上個?|這個?|本)?(?:週|周|星期|禮拜)([一二三四五六日天])(?![天次個年小])/g)].map((m) => {
    const hari = 'hari ' + HARI[m[2]!]
    const d = m[1]?.replace('個', '')
    return [m[0], d === '每' ? 'setiap ' + hari : d === '下' ? hari + ' minggu depan' : d === '下下' ? hari + ' dua minggu lagi' : d === '上' ? hari + ' minggu lalu' : d ? hari + ' ini' : hari]
  })
}
