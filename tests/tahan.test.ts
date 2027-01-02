import { afterEach, describe, expect, it } from 'vitest'
import { arahTeks } from '../src/lib/kiriman'
import { gabungHasil } from '../src/lib/speech'
import { DEFAULTS, sehat } from '../src/lib/store'
import { PHRASES } from '../src/data/phrases'
import { cariFrasa } from '../src/lib/match'
import { bakukan, jamMandarin, perjelasMandarin } from '../src/lib/bahasa-chat'
import { awalan, mudahkan, pecah } from '../src/lib/istilah'
import { periksaRagu } from '../src/lib/ragu'
import { translate } from '../src/lib/engine'

describe('data tersimpan yang rusak', () => {
  it('diganti bawaannya, yang sehat tetap dipakai', () => {
    const t = { source: 'a', text: 'b', from: 'id', to: 'zh', engine: 'paket', at: 1 }
    const s = sehat({ riwayat: [t, null, { source: 1 }, { ...t, from: 'xx' }], simpanan: 'rusak', kartu: null, istilah: [['Bu Lin', '林姐'], 5, ['x']], pin: 7, suaraOtomatis: false, kurs: 3, laporan: { at: 1 }, asing: 1 })
    expect(s.riwayat).toEqual([t])
    expect(s.simpanan).toEqual([])
    expect(s.kartu).toEqual([])
    expect(s.istilah).toEqual([['Bu Lin', '林姐']])
    expect(s).toMatchObject({ pin: '', suaraOtomatis: false, kurs: null, laporan: null })
    expect('asing' in s).toBe(false)
    for (const x of [null, 5, 'a', []]) expect(sehat(x)).toEqual(DEFAULTS)
    expect(sehat({ kurs: { rate: 500, at: 1 } }).kurs).toEqual({ rate: 500, at: 1 })
  })
})

describe('mikrofon browser', () => {
  it('potongan yang mengulang dari awal tidak menjadi dobel', () => {
    expect(gabungHasil(['halo', 'halo apa', 'Halo apa kabar'], 'id')).toBe('Halo apa kabar')
    expect(gabungHasil(['tolong bersihkan', 'kamar tiga'], 'id')).toBe('tolong bersihkan kamar tiga')
    expect(gabungHasil(['你好', '你好嗎', ''], 'zh')).toBe('你好嗎')
    expect(gabungHasil(['客人要', '退房了'], 'zh')).toBe('客人要退房了')
    expect(gabungHasil([], 'id')).toBe('')
  })
})

describe('bahasa ditebak dari isinya', () => {
  const dir = { from: 'id', to: 'zh' } as const
  it('English yang jelas tidak dibaca sebagai Indonesia', () => {
    for (const t of ['Where is the toilet?', 'Can I check in now?', 'I need two more towels please', 'My room is too cold']) expect(arahTeks(t, dir), t).toEqual({ from: 'en', to: 'zh' })
    expect(arahTeks('Where is the toilet?', { from: 'id', to: 'en' })).toEqual({ from: 'en', to: 'id' })
  })
  it('Indonesia tetap Indonesia, termasuk yang bercampur kata English', () => {
    for (const t of ['Meeting jam berapa?', 'shift malam', 'Tamu mau check out', 'I love you artinya apa', 'password wifi', 'Main di air', 'gas bocor', 'please dong kak', ...PHRASES.filter((p) => !p.bahasa).map((p) => p.id)]) expect(arahTeks(t, dir), t).toEqual(dir)
  })
  it('frasa English tetap ketemu', () => expect(cariFrasa('Where is the toilet?', 'en', 'zh')?.teks).toMatch(/洗手間/))
})

describe('jawaban satu kata', () => {
  const zh = (t: string) => cariFrasa(t, 'id', 'zh')?.teks
  const id = (t: string) => cariFrasa(t, 'zh', 'id')?.teks
  it('Indonesia ke Mandarin, dengan dan tanpa tanda tanya', () => {
    expect([zh('iya'), zh('Oke siap!'), zh('gak mau'), zh('blm'), zh('iya pak'), zh('gak ada'), zh('gak ngerti')]).toEqual(['對', '好的，沒問題', '不要', '還沒', '對', '沒有', '我聽不懂'])
    expect([zh('ada?'), zh('sudah?'), zh('boleh?'), zh('berapa?'), zh('kenapa')]).toEqual(['有嗎？', '好了嗎？', '可以嗎？', '多少？', '為什麼？'])
    expect(zh('sudah')).toBe('已經好了')
    expect(zh('bukan?')).toBeUndefined()
  })
  it('Mandarin ke Indonesia, termasuk bahasa chat Taiwan', () => {
    expect([id('好喔👌'), id('收到！'), id('蛤？'), id('嗯嗯'), id('不行'), id('吃飽沒？'), id('好了嗎？')]).toEqual(['Baik', 'Oke, sudah saya terima', 'Hah, apa?', 'Ya', 'Tidak boleh', 'Sudah makan?', 'Sudah selesai?'])
  })
  it('tawa tidak membuat penerjemah gagal', () => {
    expect([zh('wkwkwk'), zh('hahaha'), zh('Haha 😂'), id('哈哈哈'), id('ㄏㄏ')]).toEqual(['哈哈哈', '哈哈哈', '哈哈哈', 'Hahaha', 'Hahaha'])
    expect(zh('hari ini')).toBeUndefined()
  })
  it('emoji, angka, dan nomor telepon kembali apa adanya', async () => {
    for (const t of ['😂😂', '0912-345-678', '500']) expect((await translate({ text: t, from: 'id', to: 'zh', tone: 'umum' })).text).toBe(t)
  })
})

describe('bentuk teks yang tidak biasa', () => {
  it('nomor daftar dan pengirim chat LINE tidak ikut diterjemahkan', () => {
    expect(awalan('1. Cuci piring')).toEqual(['1. ', 'Cuci piring'])
    expect(awalan('- Sapu lantai')).toEqual(['- ', 'Sapu lantai'])
    expect(awalan('10:32 林姐 明天早上七點集合')).toEqual(['10:32 林姐: ', '明天早上七點集合'])
    expect(awalan('上午10:32\t林姐\t明天休假')).toEqual(['上午10:32 林姐: ', '明天休假'])
    for (const t of ['2 kamar belum bersih', '1.5 kilo gula', '8:30 集合', 'Jam 7 pagi', '3號桌加點白飯', '-5 derajat']) expect(awalan(t), t).toEqual(['', t])
  })
  it('kalimat lisan yang panjang dipotong di kata sambung, tanpa ada yang hilang', () => {
    const t = 'Hari ini aku bangun jam enam terus langsung mandi lalu ke dapur bantu siapkan sarapan buat rombongan habis itu cuci piring banyak sekali sampai jam sepuluh terus baru istirahat sebentar'
    const p = pecah(t, 'id')
    expect(p.length).toBeGreaterThan(1)
    expect(p.join(' ')).toBe(t)
    expect(pecah('Aku capek terus lapar', 'id')).toEqual(['Aku capek terus lapar'])
  })
  it('huruf kapital semua, -ku dan -mu, serta jam yang berdiri sendiri', () => {
    expect(bakukan('ANAKKU SAKIT!!! TOLONG')).toBe('Anak saya sakit!!! Tolong')
    expect(bakukan('AC di lobi mati')).toBe('AC di lobi mati')
    expect(bakukan('Namamu siapa? HP-ku hilang, bukuku juga')).toBe('Nama kamu siapa? HP saya hilang, buku saya juga')
    expect(bakukan('Tamu ketemu ilmu di buku, kakinya kaku')).toBe('Tamu ketemu ilmu di buku, kakinya kaku')
    expect(bakukan('ini untukmu, itu milikku')).toBe('ini untuk kamu, itu milik saya')
    expect(jamMandarin('jam 7')).toEqual([['jam 7', '7點']])
    expect(perjelasMandarin('房號302 4/15-4/17 2大1小')).toBe('房號302 4/15-4/17 大人2位、小孩1位')
    expect(mudahkan('The boss said you can take tomorrow off.', 'en')).toBe('The boss said you can have a day off tomorrow.')
  })
  it('吃了沒 itu pertanyaan, jadi tidak dianggap kata "tidak" yang hilang', () => {
    expect(periksaRagu({ source: '大家都吃了沒？', text: 'Semuanya sudah makan?', from: 'zh', to: 'id', engine: 'paket' }).sangkal).toBe(false)
    expect(periksaRagu({ source: '他沒吃飯', text: 'Dia makan nasi', from: 'zh', to: 'id', engine: 'paket' }).sangkal).toBe(true)
  })
})
afterEach(() => {})
