import { afterEach, describe, expect, it } from 'vitest'
import { lanjutkanLaporan, mirip, nilaiUcapan, pilihInti, tambahButir, tulisLaporan, UCAPAN } from '../src/lib/cek-hp'
import { KOSAKATA, KOSAKATA_ZH } from '../src/data/kosakata'
import { TEMPAT } from '../src/data/tempat'
import { lebihLama, namaMandarin, uangMandarin, bakukan } from '../src/lib/bahasa-chat'
import { istilah } from '../src/lib/istilah'
import { intiBawaan, pilihanInti } from '../src/lib/lokal'
import { DEFAULTS, getState, setState } from '../src/lib/store'

afterEach(() => setState({ ...DEFAULTS }))

describe('Cek HP', () => {
  it('jumlah inti yang dicoba masuk akal untuk tiap HP', () => {
    expect([2, 4, 6, 8, 10].map(intiBawaan)).toEqual([2, 2, 3, 4, 4])
    expect(pilihanInti(8)).toEqual([4, 2, 6])
    expect(pilihanInti(6)).toEqual([3, 2, 5])
    expect(pilihanInti(4)).toEqual([2, 3])
    expect(pilihanInti(2)).toEqual([2])
  })
  it('pengaturan bawaan hanya diganti kalau yang lain jelas lebih cepat', () => {
    expect(pilihInti([{ inti: 4, kalimatMs: 5000 }, { inti: 2, kalimatMs: 4800 }, { inti: 6, kalimatMs: Infinity }])).toBe(4)
    expect(pilihInti([{ inti: 4, kalimatMs: 5000 }, { inti: 2, kalimatMs: 3000 }, { inti: 6, kalimatMs: 6000 }])).toBe(2)
  })
  it('ucapan dinilai walau angkanya ditulis berbeda', () => {
    expect(nilaiUcapan(UCAPAN).hasil).toBe('baik')
    expect(nilaiUcapan('Kamar 302 sudah bersih, sprainya kurang 2.').hasil).toBe('baik')
    expect(nilaiUcapan('selamat pagi semuanya').hasil).toBe('awas')
    expect(mirip('客人要退房了', '客人要退房了')).toBe(1)
    expect(mirip('', '客人')).toBe(0)
  })
  it('aplikasi yang tertutup di tengah pemeriksaan tercatat di langkah itu', () => {
    setState({ laporan: { at: 1, versi: '1', hp: 'HP uji', butir: [], sedang: 'terjemah' } })
    lanjutkanLaporan()
    expect(getState().laporan).toMatchObject({ butir: [{ kunci: 'terjemah', hasil: 'gagal' }] })
    expect(getState().laporan!.sedang).toBeUndefined()
    lanjutkanLaporan()
    expect(getState().laporan!.butir).toHaveLength(1)
  })
  it('laporan berisi hasil dan tipe HP saja', () => {
    setState({ kunciGroq: 'gsk_rahasia', pin: '1234', laporan: { at: 0, versi: '2.4.0', hp: 'HP uji, 8 inti', butir: [] } })
    tambahButir('foto', { hasil: 'baik', ket: 'Terbaca.' })
    const t = tulisLaporan(getState().laporan!)
    expect(t).toContain('[OK] Baca foto: Terbaca.')
    expect(t).not.toMatch(/gsk_|1234/)
  })
})

describe('kosakata', () => {
  it('tiap baris lengkap, tidak dobel, dan tertulis di sisi yang benar', () => {
    for (const [nama, daftar, kiriHan] of [['id', KOSAKATA, false], ['zh', KOSAKATA_ZH, true]] as const) {
      const lihat = new Set<string>()
      for (const [a, b] of daftar) {
        expect(a && b, a).toBeTruthy()
        for (const x of a.split('|')) {
          expect(/\p{Script=Han}/u.test(x), x).toBe(kiriHan)
          expect(lihat.has(x.toLowerCase()), `${nama} dobel ${x}`).toBe(false)
          lihat.add(x.toLowerCase())
        }
        expect(/\p{Script=Han}/u.test(b) || /^T恤/.test(b), b).toBe(!kiriHan)
      }
    }
    for (const [id, zh] of TEMPAT) expect(id && zh, id).toBeTruthy()
  })
  it('kata berulang dan kata gabung tidak terpotong', () => {
    expect(istilah('Rata-rata tamunya ramah', 'id', 'zh').map(([a]) => a)).toContain('Rata-rata')
    expect(istilah('Dia kerja keras', 'id', 'zh')).toEqual([['kerja keras', '努力工作']])
    expect(istilah('shift-nya malam', 'id', 'zh')[0]).toEqual(['shift-nya', '班'])
    expect(istilah('膝蓋很痛，今天下午去看醫生', 'zh', 'id').map(([, b]) => b)).toEqual(['sore ini', 'lutut'])
  })
  it('nama orang, uang, dan tambahan waktu', () => {
    expect(namaMandarin('Pak Chen dan Bu Lin, pak yang tadi')).toEqual([['Pak Chen', '陳先生'], ['Bu Lin', '林女士']])
    expect(uangMandarin('kirim uang 20000 ke ibu, uang 500 rupiah')).toEqual([['uang 20000', '20000元']])
    expect(lebihLama('要繞路，大概多二十分鐘，很多天')).toEqual([['多二十分鐘', '20 menit lebih lama']])
    expect(bakukan('Ambil paket atas nama Lin, kecil')).toBe('Ambil paket, penerimanya Lin, kecil')
    expect(bakukan('Atas nama siapa?')).toBe('Atas nama siapa?')
    expect(bakukan('bilang ke tamu sarapannya siap')).toBe('beri tahu tamu sarapannya siap')
    expect(bakukan('Inggris bisa, kalau Mandarin masih belajar')).toBe('Inggris bisa, sedangkan Mandarin masih belajar')
    expect(bakukan('Kalau Mandarin susah')).toBe('Kalau Mandarin susah')
  })
})
