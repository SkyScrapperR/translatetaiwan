import { describe, expect, it } from 'vitest'
import { KANDUNGAN, MASAKAN } from '../src/data/masakan'
import { PHRASES } from '../src/data/phrases'
import { catat, PER_SESI, ringkasLatihan, sesiBaru } from '../src/lib/latihan'
import { cariKotak, siapkanBaca, urai, type Gambar } from '../src/lib/ocr'
import { getState, setState } from '../src/lib/store'
import { pendengarHening } from '../src/lib/suara-lokal'
import { kamusMasakan, kandungan, susun, type Baris } from '../src/lib/susun-foto'
import { looksSimplified } from '../src/lib/tradisional'
import { nilaiUcapan } from '../src/lib/ucapan'
import { letakArti } from '../src/components/FotoBerlapis'

const brs = (teks: string, cx: number, cy: number, o: Partial<Baris> = {}): Baris => ({ teks, cx, cy, w: [...teks].length * 30, h: 34, sudut: 0, yakin: 0.9, nilai: 0.98, ...o })
const foto = { w: 1000, h: 1400 }

describe('mencari tulisan di foto', () => {
  /** Peta peluang dengan satu batang miring. */
  function peta(sudut: number, pj: number, tb: number) {
    const [w, h] = [320, 320]
    const p = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x - 160) * Math.cos(sudut) + (y - 160) * Math.sin(sudut)
        const v = -(x - 160) * Math.sin(sudut) + (y - 160) * Math.cos(sudut)
        if (Math.abs(u) <= pj / 2 && Math.abs(v) <= tb / 2) p[y * w + x] = 0.9
      }
    }
    return cariKotak(p, w, h, { w: 640, h: 640 })
  }
  it('mengikuti kemiringan dan skala foto', () => {
    for (const s of [-0.3, 0, 0.2]) {
      const [k, ...lain] = peta(s, 160, 16)
      expect(lain).toEqual([])
      expect(k!.sudut).toBeCloseTo(s, 1)
      expect(k!.cx).toBeCloseTo(320, -1)
      expect(k!.w).toBeGreaterThan(320)
      expect(k!.w / k!.h).toBeGreaterThan(4)
    }
  })
  it('tulisan tegak tetap tegak, dan bintik kecil diabaikan', () => {
    const [k] = peta(0, 16, 160)
    expect(k!.h).toBeGreaterThan(k!.w * 3)
    expect(peta(0, 2, 2)).toEqual([])
  })
  it('meluruskan kotak tegak dari atas ke bawah', () => {
    const g: Gambar = { w: 40, h: 200, data: new Uint8ClampedArray(40 * 200 * 4).map((_, i) => (Math.floor(i / 4 / 40) < 100 ? 255 : 0)) }
    const r = siapkanBaca(g, { cx: 20, cy: 100, w: 40, h: 200, sudut: 0, yakin: 1 })
    const baris = 24 * r.w
    expect(r.data[baris + 20]).toBeGreaterThan(0.9)
    expect(r.data[baris + 220]).toBeLessThan(-0.9)
  })
  it('membuang ulangan dan jeda saat mengurai huruf', () => {
    const skor = [[0, 9, 0], [0, 9, 0], [9, 0, 0], [0, 9, 0], [0, 0, 9]].flat()
    expect(urai(new Float32Array(skor), 5, 3, ['牛', '肉']).teks).toBe('牛牛肉')
  })
})

describe('menyusun tulisan foto', () => {
  it('memasangkan harga ke menu walau difoto serong', () => {
    const miring = -0.1
    const baris = ['滷肉飯（小）', '牛肉麵', '燙青菜', '貢丸湯', '皮蛋豆腐'].flatMap((n, i) => {
      const y = 300 + i * 60
      return [brs(n, 200, y, { sudut: miring, w: 190 }), brs(String(35 + i * 5), 850, y + 650 * Math.tan(miring), { w: 60 })]
    })
    const r = susun([brs('阿嬤小吃店', 500, 150, { h: 70, w: 400 }), ...baris], foto)
    expect(r.jenis).toBe('menu')
    expect(r.items.map((i) => [i.zh, i.harga])).toEqual([['阿嬤小吃店', null], ['滷肉飯（小）', 35], ['牛肉麵', 40], ['燙青菜', 45], ['貢丸湯', 50], ['皮蛋豆腐', 55]])
    expect(r.items[1]).toMatchObject({ arti: 'Nasi daging babi cincang kecap (kecil)', pantangan: ['babi'] })
  })
  it('membaca harga yang menempel, termasuk menu tegak dengan angka Mandarin', () => {
    const r = susun(['招牌牛肉麵—八〇元', '麻油雞一二〇元', '炒水蓮八〇元'].map((t, i) => brs(t, 800 - i * 100, 500, { w: 50, h: 500 })), foto)
    expect(r.jenis).toBe('menu')
    expect(r.items.map((i) => [i.zh, i.harga])).toEqual([['招牌牛肉麵', 180], ['麻油雞', 120], ['炒水蓮', 80]])
    expect(susun(['紅茶 25元', '奶茶$35', '拿鐵 60'].map((t, i) => brs(t, 200, 100 + i * 60)), foto).items.map((i) => i.harga)).toEqual([25, 35, 60])
  })
  it('menyambung paragraf yang terpotong, tapi tidak menyatukan poin bernomor', () => {
    const r = susun([
      brs('員工公告', 500, 80),
      brs('一、一月十日有團體客人四十五位，請全員於上午七點', 480, 200, { w: 900 }),
      brs('半前到餐廳集合。', 180, 245, { w: 300 }),
      brs('二、宿舍晚上十一點後請保持安靜，禁止吸菸，謝謝', 480, 300, { w: 900 }),
      brs('三、垃圾分類。', 150, 350, { w: 240 }),
    ], foto)
    expect(r.jenis).toBe('dokumen')
    expect(r.items.map((i) => i.zh)).toEqual(['員工公告', '一、一月十日有團體客人四十五位，請全員於上午七點半前到餐廳集合。', '二、宿舍晚上十一點後請保持安靜，禁止吸菸，謝謝', '三、垃圾分類。'])
  })
  it('label: kandungan dan tanggal Minguo', () => {
    const r = susun(['成分：麵粉、雞蛋、豬肉鬆、奶粉', '淨重：180公克', '有效日期：105.03.25', '原產地：台灣'].map((t, i) => brs(t, 300, 100 + i * 50)), foto)
    expect(r.jenis).toBe('label')
    expect(r.peringatan).toEqual(['Tertulis mengandung: babi, telur, susu.', 'Sudah lewat tanggal kedaluwarsa: 25 Maret 2016.'])
    expect(r.items.every((i) => i.harga == null)).toBe(true)
  })
  it('halaman dua kolom dibaca kolom demi kolom', () => {
    const kiri = ['左邊第一行文字內容很長', '左邊第二行文字內容很長', '左邊第三行文字結束了。', '左邊第四行又開始一段。']
    const kanan = ['右邊第一行文字內容很長', '右邊第二行文字內容很長', '右邊第三行文字結束了。', '右邊第四行又開始一段。']
    const r = susun([brs('活動說明注意事項', 500, 60, { w: 700 }), ...kiri.flatMap((t, i) => [brs(t, 250, 150 + i * 45, { w: 400 }), brs(kanan[i]!, 750, 152 + i * 45, { w: 400 })])], foto)
    expect(r.items.map((i) => i.zh)).toEqual(['活動說明注意事項', kiri.slice(0, 3).join(''), kiri[3], kanan.slice(0, 3).join(''), kanan[3]])
  })
  it('kata Latin yang terpotong disambung dengan benar', () => {
    const r = susun(['Please keep the emer-', 'gency exit clear at all', 'times and do not park', 'Thank you very much.', 'Office 2F', 'Open 9 to 5'].map((t, i) => brs(t, 300, 100 + i * 44, { w: i < 3 ? 560 : 200 })), foto)
    expect(r.items[0]!.zh).toMatch(/^Please keep the emergency exit clear at all times/)
  })
  it('membuang hasil yang tidak yakin', () => {
    expect(susun([brs('亂碼', 100, 100, { nilai: 0.3 })], foto).items).toEqual([])
  })
})

describe('kamus masakan', () => {
  it('tidak ada yang dobel, semua aksara Tradisional, kandungannya dikenal', () => {
    const zh = MASAKAN.map(([z]) => z)
    expect(new Set(zh).size).toBe(zh.length)
    expect(zh.filter(looksSimplified)).toEqual([])
    const sah = new Set(['babi', 'sapi', 'semua daging', 'seafood', 'kacang', 'telur', 'susu', 'alkohol'])
    for (const [z, , isi] of MASAKAN) for (const x of isi?.split(',') ?? []) expect(sah.has(x.replace('?', '')), z).toBe(true)
    for (const [, isi] of KANDUNGAN) expect(sah.has(isi.replace('?', ''))).toBe(true)
  })
  it('mengenali ukuran dan kata depan', () => {
    expect(kamusMasakan('招牌牛肉麵')).toBe('Mi kuah daging sapi (andalan)')
    expect(kamusMasakan('珍珠奶茶（大）')).toBe('Teh susu boba (besar)')
    expect(kamusMasakan('神秘料理')).toBeUndefined()
  })
  it('menebak kandungan masakan yang tidak ada di daftar', () => {
    expect(kandungan('起司培根蛋堡')).toEqual(expect.arrayContaining(['babi', 'telur', 'susu']))
    expect(kandungan('香煎鮭魚')).toEqual(['seafood'])
    expect(kandungan('肉絲拌飯')).toEqual(['babi?'])
    expect(kandungan('牛奶糖')).toEqual(['susu'])
    expect(kandungan('魚香茄子')).toEqual([])
    expect(kandungan('乾麵加貢丸')).toEqual(['babi'])
    expect(kandungan('炸雞腿')).toEqual(['semua daging'])
  })
})

describe('nilai ucapan', () => {
  it('sama bunyi dianggap pas walau aksaranya beda', () => {
    expect(nilaiUcapan('請問廁所在哪裡？', '請問廁所再哪裡')).toMatchObject({ persen: 100 })
    expect(nilaiUcapan('明天早上六點半', '明天早上6點半')).toMatchObject({ persen: 100 })
  })
  it('membedakan nada yang salah dan suku kata yang hilang', () => {
    expect(nilaiUcapan('我要買水', '我要賣水').nilai).toEqual(['pas', 'pas', 'nada', 'pas'])
    expect(nilaiUcapan('我不吃豬肉', '我吃豬肉').nilai).toEqual(['pas', 'beda', 'pas', 'pas', 'pas'])
    expect(nilaiUcapan('謝謝', '').persen).toBe(0)
  })
})

describe('kapan orang selesai bicara', () => {
  const jalankan = (kuat: number[]) => {
    const f = pendengarHening()
    for (const [i, k] of kuat.entries()) {
      const r = f(k, 0.1)
      if (r !== 'lanjut') return [r, (i + 1) / 10]
    }
    return ['lanjut']
  }
  const n = (x: number, d: number) => Array<number>(Math.round(d * 10)).fill(x)
  it('berhenti setelah hening, bukan di jeda napas', () => {
    expect(jalankan([...n(0.003, 0.5), ...n(0.1, 1), ...n(0.003, 0.7), ...n(0.1, 1), ...n(0.003, 3)])).toEqual(['selesai', 4.5])
  })
  it('tetap bisa berhenti di dapur yang bising', () => {
    const r = jalankan([...n(0.03, 1), ...n(0.2, 2), ...n(0.03, 3)])
    expect(r[0]).toBe('selesai')
    expect(r[1]).toBeLessThan(5)
  })
  it('memberi tahu kalau tidak ada suara', () => {
    const [r, t] = jalankan(n(0.002, 10))
    expect(r).toBe('kosong')
    expect(t).toBeCloseTo(8, 0)
  })
})

describe('latihan', () => {
  it('mulai dari simpanan sendiri, lalu frasa kerja, tanpa kartu dobel', () => {
    setState({ simpanan: [{ source: 'Kopernya di mana?', text: '行李箱在哪裡？', from: 'id', to: 'zh', engine: 'paket', at: 1 }], latihan: {} })
    const s = sesiBaru(getState())
    expect(s).toHaveLength(PER_SESI)
    expect(s[0]).toMatchObject({ zh: '行李箱在哪裡？', id: 'Kopernya di mana?' })
    expect(new Set(s.map((k) => k.zh)).size).toBe(PER_SESI)
  })
  it('yang hafal dijauhkan, yang lupa kembali ke awal', () => {
    setState({ simpanan: [], latihan: {} })
    const zh = PHRASES[0]!.zh
    const hari = 864e5
    catat(zh, true, 0)
    expect(getState().latihan[zh]).toEqual({ tingkat: 1, lagi: hari })
    expect(sesiBaru(getState(), 0).some((k) => k.zh === zh)).toBe(false)
    expect(sesiBaru(getState(), hari)[0]!.zh).toBe(zh)
    catat(zh, true, hari)
    expect(ringkasLatihan(getState(), hari)).toEqual({ hafal: 1, ulang: 0, mulai: 1 })
    catat(zh, false, hari)
    expect(getState().latihan[zh]!.tingkat).toBe(0)
  })
})

describe('tulisan arti di atas foto', () => {
  const k = { x: 0.2, y: 0.5, w: 0.2, h: 0.04, sudut: 0, tegak: false, baris: 1 }
  const layar = { w: 360, h: 480 }
  it('melebar ke kanan, berhenti sebelum harga, dan tetap terbaca', () => {
    const bebas = letakArti(k, 'Nasi daging babi cincang kecap', layar)
    expect(bebas).toMatchObject({ left: 36, whiteSpace: 'nowrap' })
    expect(bebas.fontSize).toBeGreaterThan(10)
    const sempit = letakArti({ ...k, batas: 0.5 }, 'Nasi daging babi cincang kecap', layar)
    expect(sempit.fontSize).toBe(10)
    expect(sempit.width).toBeCloseTo(0.5 * 360 - 36 - 6)
  })
  it('tulisan tegak ikut diputar', () => {
    expect(letakArti({ ...k, w: 0.05, h: 0.4, tegak: true }, 'Mi kuah', layar).transform).toContain('rotate(90deg)')
  })
})
