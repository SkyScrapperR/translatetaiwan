import { describe, expect, it } from 'vitest'
import { CATEGORIES, PHRASES } from '../src/data/phrases'
import { cariFrasa, LAIN, mungkinTanya, searchPhrases, similarPhrases } from '../src/lib/match'
import { digitNumbers, missingNumbers, parseAmount, parseChineseNumber, parseMinguoDate, toChineseNumber } from '../src/lib/numbers'
import { readCells, readText } from '../src/lib/reading'
import { looksSimplified, toTaiwan } from '../src/lib/tradisional'

describe('cara baca', () => {
  it.each([
    ['垃圾要怎麼分類？', 'lè sè yào zěn me fēn lèi？'],
    ['銀行幾點開門', 'yín háng jǐ diǎn kāi mén'],
    ['還要等多久？還沒到', 'hái yào děng duō jiǔ？hái méi dào'],
    ['星期六休息', 'xīng qí liù xiū xí'],
    ['微波加熱', 'wéi bō jiā rè'],
    ['你聽得懂嗎？', 'nǐ tīng de dǒng ma？'],
    ['請載我到高鐵站', 'qǐng zài wǒ dào gāo tiě zhàn'],
    ['場長', 'chǎng zhǎng'],
    ['可以教我中文嗎？', 'kě yǐ jiāo wǒ zhōng wén ma？'],
  ])('%s', (zh, pinyin) => expect(readText(zh, 'pinyin')).toBe(pinyin))

  it('menulis ejaan Indonesia dan zhuyin', () => {
    expect(readText('謝謝，對不起', 'indo')).toBe('syié syié，tuéi pu chi')
    expect(readText('請問', 'zhuyin')).toBe('ㄑㄧㄥˇ ㄨㄣˋ')
    expect(readText('女生', 'zhuyin')).toBe('ㄋㄩˇ ㄕㄥ')
  })

  it('nada 3 bertemu nada 3 diucapkan nada 2', () => {
    const [ni, hao] = readCells('你好')
    expect([ni!.spoken, hao!.spoken, ni!.syl!.tone]).toEqual([2, 3, 3])
  })

  it('teks campuran dan baris baru tidak hilang', () => {
    const t = 'Wi-Fi 密碼是 88A\n謝謝'
    expect(readCells(t).map((c) => c.char).join('')).toBe(t)
  })
})

describe('buku frasa', () => {
  it('punya banyak frasa, kunci unik, tiga bahasa lengkap', () => {
    expect(PHRASES.length).toBeGreaterThan(250)
    expect(new Set(PHRASES.map((p) => p.key)).size).toBe(PHRASES.length)
    for (const p of PHRASES) expect(p.id && p.zh && p.en, p.key).toBeTruthy()
    expect(CATEGORIES).toHaveLength(14)
  })
  it('hanya memakai aksara Tradisional dan semuanya punya bacaan', () => {
    for (const p of PHRASES) {
      expect(looksSimplified(p.zh), p.zh).toBe(false)
      if (!p.bacaan) for (const c of readCells(p.zh)) if (/\p{Script=Han}/u.test(c.char)) expect(c.syl?.tone, p.zh + c.char).toBeTypeOf('number')
    }
  })
  it('angka di tiap frasa cocok antar bahasa', () => {
    for (const p of PHRASES) expect(missingNumbers(p.en, p.zh), p.en).toEqual([])
  })
})

describe('pencocokan frasa', () => {
  it('mengenali ragam santai dan tanda baca', () => {
    expect(cariFrasa('makasih!', 'id', 'zh')?.teks).toBe('謝謝')
    expect(cariFrasa('Aku gak makan babi', 'id', 'zh')?.teks).toBe('我不吃豬肉')
    expect(cariFrasa('需要袋子嗎', 'zh', 'id')?.teks).toBe('Perlu kantong?')
  })
  it('tidak menebak kalimat yang hanya mirip', () => {
    expect(cariFrasa('Saya makan babi', 'id', 'zh')).toBeUndefined()
    expect(cariFrasa('', 'id', 'zh')).toBeUndefined()
  })
  it('bahasa daerah tidak menyamar jadi Mandarin', () => {
    expect(cariFrasa('Mantap', 'id', 'zh')).toBeUndefined()
    expect(cariFrasa('Enak', 'id', 'zh')?.teks).toBe('很好吃')
  })
  it('tiap frasa menemukan dirinya sendiri, dan tiap varian menemukan frasanya', () => {
    const salah: string[] = []
    for (const p of PHRASES) {
      if (p.bahasa) continue
      for (const [a, b] of [['id', 'zh'], ['zh', 'id'], ['en', 'zh']] as const) if (cariFrasa(p[a], a, b)?.teks !== p[b]) salah.push(`${p[a]} => ${cariFrasa(p[a], a, b)?.teks}`)
    }
    for (const [frasa, varian] of LAIN) {
      const p = PHRASES.find((x) => x.id === frasa)
      for (const v of varian) {
        const zh = /\p{Script=Han}/u.test(v)
        const c = zh ? cariFrasa(v, 'zh', 'id') : cariFrasa(v + (p?.id.endsWith('?') ? '?' : ''), 'id', 'zh')
        if (!p || c?.frasa !== p) salah.push(`${v} harusnya ${frasa}, dapat ${c?.frasa?.id ?? c?.teks}`)
      }
    }
    expect(salah).toEqual([])
  })
  it('bahasa chat, urutan kata, dan pembuka tetap menemukan frasa yang pasti benar', () => {
    for (const [t, zh] of [
      ['toiletnya dmn ya kak', '請問洗手間在哪裡？'], ['gajiku blm masuk', '這個月的薪水還沒收到'], ['jam brp besok aku masuk', '我明天幾點上班？'],
      ['maaf kak, aku gak ngerti', '不好意思，我聽不懂'], ['harganya berapa', '這個多少錢？'], ['halo, mau check-in?', '你好，請問要辦理入住嗎？'],
    ] as const) expect(cariFrasa(t, 'id', 'zh')?.teks, t).toBe(zh)
  })
  it('pernyataan tidak diterjemahkan sebagai pertanyaan, dan pengguna bisa memperbaikinya', () => {
    expect(cariFrasa('Sudah makan', 'id', 'zh')).toBeUndefined()
    expect(cariFrasa('Sudah makan?', 'id', 'zh')?.teks).toBe('吃飽了嗎？')
    expect(cariFrasa('Tidak ada air panas?', 'id', 'zh')).toBeUndefined()
    for (const t of ['sudah makan', 'kamu besok kerja', 'kamarnya sudah bersih']) expect(mungkinTanya(t, 'id'), t).toBe(true)
    for (const t of ['sudah makan belum', 'toilet di mana', 'Saya sakit', 'tolong ambilkan itu', 'Kamarnya sudah bersih.', 'boleh masuk', 'tidak apa-apa ya? iya']) expect(mungkinTanya(t, 'id'), t).toBe(false)
  })
  it('memberi saran dan pencarian', () => {
    expect(similarPhrases('wc dmn', 'id')[0]?.id).toBe('Toilet di mana?')
    expect(searchPhrases('lembur').length).toBeGreaterThanOrEqual(3)
    expect(searchPhrases('發票')).toHaveLength(1)
  })
})

describe('angka', () => {
  it.each([[0, '零'], [12, '十二'], [105, '一百零五'], [110, '一百一十'], [250, '兩百五十'], [2022, '兩千零二十二'], [20000, '兩萬'], [40900, '四萬零九百'], [1000000, '一百萬']])('%d', (n, zh) => {
    expect(toChineseNumber(n)).toBe(zh)
    expect(parseChineseNumber(zh)).toBe(n)
  })
  it('bolak-balik untuk banyak angka', () => {
    for (let n = 1; n < 2_000_000; n = Math.ceil(n * 1.07)) expect(parseChineseNumber(toChineseNumber(n)), String(n)).toBe(n)
  })
  it('membaca format Indonesia dan Inggris', () => {
    expect(digitNumbers('28.500 dan 28,500')).toEqual([28500, 28500])
    expect(digitNumbers('30 ribu, 1,5 juta, jam 7.30')).toEqual([30000, 1500000, 7, 30])
    expect(parseAmount('1.250')).toBe(1250)
    expect(parseAmount('12,5')).toBe(12.5)
  })
  it('menangkap angka yang hilang atau berubah', () => {
    expect(missingNumbers('Gaji saya 28.500', '我的薪水是28元')).toEqual([28500])
    expect(missingNumbers('jam 8.50', '八點')).toEqual([50])
  })
  it('tidak rewel pada bentuk yang setara', () => {
    expect(missingNumbers('jam 7.30 pagi', '早上七點半')).toEqual([])
    expect(missingNumbers('jam 14.00', '下午兩點')).toEqual([])
    expect(missingNumbers('30 ribu', '三萬元')).toEqual([])
    expect(missingNumbers('5 orang', '五個人')).toEqual([])
    expect(missingNumbers('tahun 2027', '116年')).toEqual([])
  })
  it('tanggal Minguo', () => {
    expect(parseMinguoDate('116.03.25')).toEqual({ y: 2027, m: 3, d: 25, minguo: true })
    expect(parseMinguoDate('有效日期 2027/01/09')).toMatchObject({ y: 2027, m: 1, d: 9, minguo: false })
    expect(parseMinguoDate('116.02.30')).toBeNull()
  })
})

describe('aksara Taiwan', () => {
  it('mengubah Sederhana dan tidak merusak yang sudah Tradisional', async () => {
    expect(await toTaiwan('请问头发和面条，软件的信息')).toBe('請問頭髮和麵條，軟體的資訊')
    expect(await toTaiwan('皇后的里程')).toBe('皇后的里程')
    expect(await toTaiwan('我在台灣吃飯，床很舒服')).toBe('我在台灣吃飯，床很舒服')
    expect(looksSimplified('请坐')).toBe(true)
  })
})
