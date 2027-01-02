import { describe, expect, it } from 'vitest'
import { HARIAN_ID, HARIAN_ZH } from '../src/data/harian'
import { KOSAKATA_EN_ID, KOSAKATA_ID_EN } from '../src/data/kosakata-en'
import { bakukan, berapaBanyak, hewanMandarin, nomorMandarin, obatIndonesia, perjelasMandarin } from '../src/lib/bahasa-chat'
import { istilah, mudahkan, rapikan } from '../src/lib/istilah'
import { terbilang } from '../src/lib/numbers'
import { cariFrasa } from '../src/lib/match'
import { jumlahDidengar, kalimatRagu, periksaRagu } from '../src/lib/ragu'
import type { Lang } from '../src/lib/types'

// Semua kalimat di sini pernah menghasilkan arti yang salah atau peringatan palsu saat diuji dengan model aslinya.
const pakai = (t: string, from: Lang, to: Lang) => istilah(mudahkan(t, from, to), from, to).map(([, b]) => b)
const ragu = (source: string, from: Lang, text: string, to: Lang) => periksaRagu({ source, text, from, to, engine: 'paket' })

describe('kalimat yang artinya pernah terbalik', () => {
  it('Mandarin ke Indonesia', () => {
    expect(pakai('把外面的椅子都收進來', 'zh', 'id')).toContain('masukkan ke dalam ruangan')
    expect(pakai('這條路在施工，要繞過去。', 'zh', 'id')).toContain('memutar lewat jalan lain')
    expect(pakai('不用找了，剩下的給你當小費。', 'zh', 'id')).toContain('tidak usah kembalian')
    expect(perjelasMandarin('這班車不到台北，要在新竹轉車。')).toBe('這班車不會開到台北，要在新竹轉車。')
    expect(perjelasMandarin('公車不到五分鐘就來了')).toBe('公車不到五分鐘就來了')
    expect(berapaBanyak('你們明天幾個人要坐車？我好安排。')).toEqual([['幾個人', 'berapa orang']])
    expect(berapaBanyak('有幾個人在等。你要去嗎？')).toEqual([])
  })
  it('Indonesia ke Mandarin', () => {
    expect(bakukan('Aku nggak sengaja mecahin gelas, maaf ya. Aku ganti.')).toMatch(/memecahkan gelas.*Aku ganti rugi\.$/)
    expect(bakukan('Gelasnya pecah, nanti aku ganti airnya.')).not.toContain('ganti rugi')
    expect(bakukan('Kamarku bau rokok, boleh pindah?')).toContain('boleh pindah kamar?')
    expect(bakukan('Kakakku mau pindah kerja')).not.toContain('kamar')
    expect(bakukan('Tolong jangan kencang-kencang nyetirnya, aku mabuk.')).toContain('mabuk darat')
    expect(bakukan('Dia mabuk, tadi minum bir banyak.')).not.toContain('darat')
    expect(bakukan('Halo, ini dengan hotel?')).toBe('Halo, Apakah ini hotel?')
    expect(bakukan('Ini dengan nasi atau tidak?')).toBe('Ini dengan nasi atau tidak?')
    expect(bakukan('Ada orang asing masuk kamarku')).toContain('orang tidak dikenal')
    expect(bakukan('Banyak orang asing datang ke sini')).toContain('orang asing')
    expect(bakukan('Habis itu aku mandi')).toBe('Setelah itu aku mandi')
  })
  it('hewan di kandang bukan daging', () => {
    expect(hewanMandarin('Ada kambing lepas di dekat jalan!')).not.toEqual([])
    expect(pakai('Ada kambing lepas di dekat jalan!', 'id', 'zh')).toContain('跑出來的山羊')
    expect(pakai('Aku beri minum kambing di kandang', 'id', 'zh')).toContain('山羊')
    expect(pakai('Aku tidak makan sapi', 'id', 'zh')).toContain('牛肉')
    expect(pakai('Ayam kampung digoreng, jangan pakai babi', 'id', 'zh')).not.toContain('豬')
  })
})

describe('kosakata English', () => {
  it('dipakai dua arah, termasuk lewat Mandarin', () => {
    expect(pakai('Aku alergi udang, jangan pakai terasi', 'id', 'en')).toContain('shrimp paste')
    expect(pakai('Please bring two blankets and a hairdryer', 'en', 'id')).toEqual(expect.arrayContaining(['selimut', 'pengering rambut']))
    expect(pakai('這道菜有章魚', 'zh', 'en')).toContain('octopus')
    expect(mudahkan('Kopernya berat banget', 'id', 'en')).toMatch(/^Koper berat/)
    expect(mudahkan("The hot water isn't working in our room.", 'en', 'zh')).toBe('There is no hot water in our room.')
  })
  it('tidak ada bentuk yang dobel atau kosong', () => {
    const kiri = KOSAKATA_ID_EN.flatMap(([id]) => id.split('|'))
    expect(kiri.filter((k, i) => kiri.indexOf(k) !== i)).toEqual([])
    for (const [a, b] of [...KOSAKATA_ID_EN, ...KOSAKATA_EN_ID]) expect(a.trim() && b.trim(), a + b).toBeTruthy()
  })
})

describe('merapikan hasil dan peringatan', () => {
  it('kata dobel dibuang, kata ulang yang benar tetap', () => {
    expect(rapikan('Kamu mau mau jalan-jalan ke mana?', '你想去哪裡玩', 'id')).toBe('Kamu mau jalan-jalan ke mana?')
    expect(rapikan('shift malam hari hari Jumat ini', 'night shift', 'id')).toBe('Shift malam hari Jumat ini')
    expect(rapikan('Hati-hati, hari-hari ini dingin', 'x', 'id')).toBe('Hati-hati, hari-hari ini dingin')
    expect(rapikan('今天早上我被廚師被罵了', 'x', 'zh')).toBe('今天早上我被廚師罵了')
    expect(rapikan('大鍒已經用了', 'x', 'zh')).toBe('大鍋已經用了')
  })
  it('tidak memberi peringatan palsu', () => {
    expect(ragu('Kalau aku sakit, boleh nggak libur satu hari?', 'id', '如果我生病了，可以休一天假嗎？', 'zh').sangkal).toBe(false)
    expect(ragu('Ada yang bisa bahasa Inggris nggak di sini?', 'id', '這裡有能說英文的人嗎？', 'zh').sangkal).toBe(false)
    expect(ragu('Jangan ngebut, aku mabuk', 'id', '請開慢一點，我暈車了。', 'zh')).toMatchObject({ kata: [], sangkal: false })
    expect(ragu('Ada babi hutan di dekat kebun', 'id', "There's a wild boar near the garden", 'en').kata).toEqual([])
  })
  it('tetap memperingatkan kalau "tidak" benar-benar hilang', () => {
    expect(ragu('Aku tidak bisa makan udang', 'id', '我可以吃蝦', 'zh').sangkal).toBe(true)
    expect(ragu('Aku tidak mau tanda tangan', 'id', '我要簽名', 'zh').sangkal).toBe(true)
  })
})

describe('angka dari mikrofon tanpa internet', () => {
  it('terbilang', () => {
    expect([250, 1800, 2300, 12000, 28500, 120000, 1500000, 11, 100, 1000].map(terbilang)).toEqual([
      'dua ratus lima puluh', 'seribu delapan ratus', 'dua ribu tiga ratus', 'dua belas ribu', 'dua puluh delapan ribu lima ratus', 'seratus dua puluh ribu', 'satu juta lima ratus ribu', 'sebelas', 'seratus', 'seribu',
    ])
  })
  it('jumlah uang dipastikan, jam dan nomor kamar tidak', () => {
    expect(jumlahDidengar('Gaji saya 28500, kenapa cuma terima 25000?', 'id')).toEqual([28500, 25000])
    expect(jumlahDidengar('Bayarnya 23.', 'id')).toEqual([23])
    expect(jumlahDidengar('Saya transfer 3 juta rupiah', 'id')).toEqual([3_000_000])
    expect(jumlahDidengar('仲介費6萬塊', 'zh')).toEqual([60000])
    expect(jumlahDidengar('一個月薪水兩萬八千五', 'zh')).toEqual([28500])
    for (const t of ['Kamar 302 sudah bersih, seprainya kurang dua.', 'Besok jam 7.30 kumpul', 'Tamunya 45 orang', 'Tahun 2027']) expect(jumlahDidengar(t, 'id'), t).toEqual([])
    for (const t of ['下午3點20分集合', '住305號房', '三十個人的團']) expect(jumlahDidengar(t, 'zh'), t).toEqual([])
  })
  it('hanya muncul kalau memang didengar di HP', () => {
    const t = { source: 'Totalnya 12000.', text: '總共12000。', from: 'id', to: 'zh', engine: 'paket' } as const
    expect(kalimatRagu(periksaRagu(t))).toEqual([])
    expect(kalimatRagu(periksaRagu({ ...t, didengar: true }))[0]).toContain('12.000 (dua belas ribu)')
  })
})

describe('ucapan pendek sehari-hari', () => {
  it('setiap bentuk benar-benar sampai ke penerjemah', () => {
    const lepas: string[] = []
    for (const [id, zh] of HARIAN_ID) for (const k of id.split('|')) if (!pakai(`Aku ${k}.`, 'id', 'zh').includes(zh)) lepas.push(`${k} -> ${mudahkan(`Aku ${k}.`, 'id', 'zh')}`)
    for (const [zh, id] of HARIAN_ZH) for (const k of zh.split('|')) if (!pakai(k, 'zh', 'id').includes(id)) lepas.push(`${k} -> ${mudahkan(k, 'zh', 'id')} ${pakai(k, 'zh', 'id')}`)
    expect(lepas).toEqual([])
  })
  it('aturan minum obat', () => {
    expect(obatIndonesia('這個藥早晚各吃一顆。')).toEqual([['早晚各吃一顆', '1 butir pagi, 1 butir malam']])
    expect(obatIndonesia('早中晚飯後一包')).toEqual([['早中晚飯後一包', '1 bungkus pagi, 1 bungkus siang, 1 bungkus malam sesudah makan']])
    expect(obatIndonesia('早晚溫差大')).toEqual([])
  })
  it('kalimat yang bentuknya menipu', () => {
    expect(bakukan('Nasinya kurang, baru matang lima belas menit lagi.')).toContain('akan matang 15 menit lagi')
    expect(bakukan('Aku baru datang lima menit yang lalu')).toContain('baru datang')
    expect(bakukan('Semua telurnya sudah kukupas.')).toContain('sudah aku kupas')
    expect(bakukan('Kucing itu lucu, kukunya tajam')).toBe('Kucing itu lucu, kukunya tajam')
    expect(bakukan('Foto kita tadi kirim ke aku ya.')).toBe('Tolong kirim foto kita tadi ke aku.')
    expect(bakukan('Pintunya macet')).toBe('Pintunya tersangkut')
    expect(bakukan('Jalannya macet')).toBe('Jalannya macet')
    expect(perjelasMandarin('洗衣機用完要把水關掉。')).toMatch(/^用完洗衣機以後，/)
    expect(perjelasMandarin('客人退房後先開窗戶通風。')).toBe('客人退房後，請先開窗戶通風。')
    expect(perjelasMandarin('請問加一張床要多少錢？')).toBe('加一張床要多少錢？')
  })
})

it('perintah pendek dijawab seketika', () => {
  const j = (t: string) => cariFrasa(t, 'zh', 'id')?.teks
  expect([j('小聲點喔！'), j('拿得動嗎？'), j('川燙'), j('要點什麼？'), j('下雪了')]).toEqual(['Pelankan suaranya', 'Kuat angkatnya?', 'Rebus sebentar saja', 'Mau pesan apa?', undefined])
})

it('sapaan di ujung, nomor meja, dan rencana yang ditanyakan', () => {
  expect(bakukan('Tehnya mau panas atau dingin, Bu?')).toBe('Tehnya mau panas atau dingin?')
  expect(bakukan('Ini buat ibu?')).toContain('ibu')
  expect(nomorMandarin('Ini pesanan meja empat')).toEqual([['meja empat', '4號桌']])
  expect(nomorMandarin('Meja empat orang, kamar 210')).toEqual([['kamar 210', '210號房']])
  expect(bakukan('Besok kita jadi naik gunung nggak?')).toBe('Apakah besok kita tetap naik gunung?')
  expect(bakukan('Jadi gimana, kamu ikut nggak?')).not.toContain('tetap')
})
