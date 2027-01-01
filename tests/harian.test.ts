import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const lokal = vi.hoisted(() => ({ siap: true, dengar: vi.fn() }))
vi.mock('../src/lib/suara-lokal', () => ({ suaraSiap: () => lokal.siap, dengarLokal: lokal.dengar }))

import { arahTeks } from '../src/lib/kiriman'
import { putarGambar, tentukanArah, type Gambar, type Kotak } from '../src/lib/ocr'
import { listen, lupakanMacet } from '../src/lib/speech'
import { susun, type Baris } from '../src/lib/susun-foto'

describe('arah bahasa dari hurufnya', () => {
  it('chat Mandarin yang ditempel tidak perlu menukar bahasa dulu', () => {
    expect(arahTeks('明天早上六點半集合', { from: 'id', to: 'zh' })).toEqual({ from: 'zh', to: 'id' })
    expect(arahTeks('LINE 群組看一下', { from: 'en', to: 'zh' })).toEqual({ from: 'zh', to: 'en' })
    expect(arahTeks('Besok libur?', { from: 'zh', to: 'id' })).toEqual({ from: 'id', to: 'zh' })
  })
  it('membiarkan pilihan pengguna kalau tidak jelas', () => {
    const d = { from: 'id', to: 'zh' } as const
    for (const s of ['Apa arti 加班 di jadwal kerja saya?', '123', 'Selamat pagi']) expect(arahTeks(s, d)).toEqual(d)
    expect(arahTeks('OK 好', { from: 'zh', to: 'id' })).toEqual({ from: 'zh', to: 'id' })
  })
})

describe('mikrofon browser yang macet', () => {
  class Palsu {
    static kini: Palsu
    onresult: ((e: unknown) => void) | null = null
    onerror: ((e: { error: string }) => void) | null = null
    onend: (() => void) | null = null
    onspeechstart: (() => void) | null = null
    onspeechend: (() => void) | null = null
    start = vi.fn()
    stop = vi.fn()
    abort = vi.fn()
    constructor() {
      Palsu.kini = this
    }
    dengar(t: string) {
      this.onresult?.({ results: [Object.assign([{ transcript: t }], { isFinal: false })] })
    }
  }
  const on = () => ({ interim: vi.fn(), done: vi.fn(), error: vi.fn(), kabar: vi.fn() })
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('SpeechRecognition', Palsu)
    vi.stubGlobal('navigator', { onLine: true })
    lokal.siap = true
    lokal.dengar.mockReset().mockReturnValue({ stop: vi.fn(), cancel: vi.fn() })
    lupakanMacet()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  it('pindah ke paket suara kalau sudah bicara tapi tidak ada hasil, dan mengingatnya beberapa menit', () => {
    const o = on()
    listen('id', o)
    Palsu.kini.onspeechstart!()
    vi.advanceTimersByTime(3900)
    expect(lokal.dengar).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(Palsu.kini.abort).toHaveBeenCalled()
    Palsu.kini.onend!()
    vi.advanceTimersByTime(1000)
    expect(lokal.dengar).toHaveBeenCalledTimes(1)
    expect(o.kabar).toHaveBeenCalledTimes(1)
    expect(o.error).not.toHaveBeenCalled()
    const lama = Palsu.kini
    listen('id', on())
    expect(Palsu.kini).toBe(lama)
    expect(lokal.dengar).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(4 * 60_000)
    listen('id', on())
    expect(Palsu.kini).not.toBe(lama)
  })
  it('galat jaringan langsung pindah', () => {
    listen('zh', on())
    Palsu.kini.onerror!({ error: 'network' })
    expect(lokal.dengar).toHaveBeenCalledTimes(1)
  })
  it('kata yang sudah terdengar tetap dipakai kalau sinyal hilang di akhir', () => {
    const o = on()
    listen('id', o)
    Palsu.kini.onspeechstart!()
    Palsu.kini.dengar('kamar sudah bersih')
    Palsu.kini.onspeechend!()
    vi.advanceTimersByTime(5100)
    expect(o.done).toHaveBeenCalledExactlyOnceWith('kamar sudah bersih')
    expect(lokal.dengar).not.toHaveBeenCalled()
  })
  it('tanpa paket suara memberi pesan, bukan diam selamanya', () => {
    lokal.siap = false
    const o = on()
    listen('id', o)
    Palsu.kini.onspeechstart!()
    vi.advanceTimersByTime(4100)
    expect(o.error).toHaveBeenCalledTimes(1)
  })
  it('dibatalkan saat pindah tidak menyalakan mikrofon lagi', () => {
    const l = listen('id', on())!
    Palsu.kini.onspeechstart!()
    vi.advanceTimersByTime(4100)
    l.cancel()
    vi.advanceTimersByTime(1000)
    expect(lokal.dengar).not.toHaveBeenCalled()
  })
  it('pemakaian biasa tidak terganggu', () => {
    const o = on()
    listen('id', o)
    Palsu.kini.onspeechstart!()
    Palsu.kini.dengar('halo')
    Palsu.kini.onspeechend!()
    Palsu.kini.onend!()
    vi.advanceTimersByTime(60_000)
    expect(o.done).toHaveBeenCalledExactlyOnceWith('halo')
    expect(o.error).not.toHaveBeenCalled()
  })
})

describe('foto yang rebah atau terbalik', () => {
  const g: Gambar = { w: 3, h: 2, data: new Uint8ClampedArray([1, 2, 3, 4, 5, 6].flatMap((v) => [v, v, v, 255])) }
  const isi = (x: Gambar) => [x.w, x.h, ...Array.from({ length: x.w * x.h }, (_, i) => x.data[i * 4])]
  it('diputar searah jarum jam', () => {
    expect(isi(putarGambar(g, 0))).toEqual([3, 2, 1, 2, 3, 4, 5, 6])
    expect(isi(putarGambar(g, 90))).toEqual([2, 3, 4, 1, 5, 2, 6, 3])
    expect(isi(putarGambar(g, 180))).toEqual([3, 2, 6, 5, 4, 3, 2, 1])
    expect(isi(putarGambar(putarGambar(g, 90), 270))).toEqual(isi(g))
  })
  it('foto tanpa tulisan panjang dibiarkan apa adanya', async () => {
    const kotak: Kotak[] = [{ cx: 10, cy: 10, w: 20, h: 20, sudut: 0, yakin: 0.9 }]
    expect(await tentukanArah(kotak, async () => 0.9)).toBe(0)
  })
})

describe('aksara di foto', async () => {
  const { keTradisional } = await import('../src/lib/tradisional')
  const { kandungan } = await import('../src/lib/susun-foto')
  it('huruf Sederhana yang terselip dibetulkan, jadi tanda pantangan tidak lolos', async () => {
    expect(await keTradisional('香水鱼馆')).toBe('香水魚館')
    expect(kandungan(await keTradisional('虾仁炒飯'))).toEqual(expect.arrayContaining(['seafood']))
    for (const s of ['太后皇后', '里長公里', '台中市軟體']) expect(await keTradisional(s)).toBe(s)
  })
})

describe('struk dan menu berkolom', () => {
  const b = (teks: string, cx: number, cy: number, w = [...teks].length * 30): Baris => ({ teks, cx, cy, w, h: 34, sudut: 0, yakin: 0.9, nilai: 0.98 })
  it('angka di struk tetap bersama labelnya', () => {
    const r = susun([b('統一發票', 500, 60), b('小計', 200, 140), b('101,600', 800, 142), b('折扣', 200, 200), b('51,400', 800, 203), b('合計', 200, 260), b('50,200', 800, 262)], { w: 1000, h: 400 })
    const teks = r.items.map((i) => `${i.zh} ${i.harga ?? ''}`).join('\n')
    expect(teks).toMatch(/小計.*101,?600/)
    expect(teks).toMatch(/折扣.*51,?400/)
  })
  it('nama yang terbagi dua kolom disatukan dengan harganya', () => {
    const r = susun([b('菜單', 500, 40), b('牛肉', 150, 140), b('涼麵', 400, 141), b('90元', 800, 142), b('豬肉', 150, 200), b('炒飯', 400, 201), b('80元', 800, 202), b('雞肉', 150, 260), b('湯麵', 400, 261), b('70元', 800, 262)], { w: 1000, h: 400 })
    expect(r.items.filter((i) => i.harga).map((i) => [i.zh.replace(/\s/g, ''), i.harga])).toEqual([['牛肉涼麵', 90], ['豬肉炒飯', 80], ['雞肉湯麵', 70]])
  })
})

describe('cadangan data', async () => {
  const { buatCadangan, pulihkan } = await import('../src/lib/cadangan')
  const { DEFAULTS, getState, setState } = await import('../src/lib/store')
  const t = (source: string, at: number) => ({ source, text: '好', from: 'id' as const, to: 'zh' as const, engine: 'paket' as const, at })
  it('dipulihkan di HP lain, digabung, dan kunci AI tidak ikut', () => {
    setState({ ...DEFAULTS, simpanan: [t('satu', 1)], istilah: [['Bu Lin', '林姐']], kunciGroq: 'gsk_rahasia', pin: '1234', baca: 'pinyin' })
    const { isi } = buatCadangan(new Date('2027-01-02'))
    expect(isi).not.toMatch(/rahasia|1234/)
    setState({ ...DEFAULTS, simpanan: [t('dua', 2)], istilah: [['bu lin', '林經理']] })
    expect(pulihkan(isi)).toEqual({ ok: true, jumlah: 2 })
    expect(getState().simpanan.map((x) => x.source)).toEqual(['dua', 'satu'])
    expect(getState().istilah).toEqual([['bu lin', '林經理']])
    expect(getState().baca).toBe('pinyin')
    expect(pulihkan(isi)).toMatchObject({ ok: true })
    expect(getState().simpanan).toHaveLength(2)
  })
  it('menolak berkas asing dan melewati isi yang rusak', () => {
    setState({ ...DEFAULTS })
    expect(pulihkan('bukan json')).toEqual({ ok: false })
    expect(pulihkan('{"data":{}}')).toEqual({ ok: false })
    expect(pulihkan(JSON.stringify({ jenis: 'translatetaiwan-cadangan', data: { simpanan: [{ source: 1 }, null, t('ok', 3)], kartu: 'x', latihan: { a: 1 }, lajuSuara: 99, pantangan: ['babi', 'aneh'] } }))).toEqual({ ok: true, jumlah: 1 })
    expect(getState()).toMatchObject({ lajuSuara: DEFAULTS.lajuSuara, pantangan: ['babi'], latihan: {}, kartu: [] })
  })
})
