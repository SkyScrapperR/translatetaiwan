import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseSyllable } from '../src/lib/syllable'
import { angkaLisan, bunyi, keBunyi } from '../src/lib/ucap-bunyi'
import { bukaModel, LAJU, ucapkan } from '../src/lib/ucap-model'

describe('bunyi untuk suara aplikasi', () => {
  it('pinyin menjadi lambang bunyi model', () => {
    const b = (s: string) => bunyi(parseSyllable(s))
    expect(['kè', 'rén', 'yào', 'tuì', 'jiān', 'zì', 'shì', 'yuán', 'lǜ', 'de'].map(b)).toEqual(['ㄎㄜ4', 'ㄖㄣ2', '要4', 'ㄊ为4', 'ㄐ言1', 'ㄗㄭ4', 'ㄕ十4', '元2', 'ㄌㄩ4', 'ㄉㄜ5'])
  })
  it('angka diucapkan sesuai gunanya', () => {
    expect(angkaLisan('302號房')).toBe('三零二號房')
    expect(angkaLisan('早上6:30集合')).toBe('早上六點半集合')
    expect(angkaLisan('2:05')).toBe('兩點零五分')
    expect(angkaLisan('NT$1,200')).toBe('一千二百元'.replace('二百', '兩百'))
    expect(angkaLisan('2個人')).toBe('兩個人')
    expect(angkaLisan('0912345678')).toBe('零九一二三四五六七八')
    expect(angkaLisan('2027年')).toBe('二零二七年')
    expect(angkaLisan('39.5度')).toBe('三十九點五度')
  })
  it('bacaan Taiwan ikut terdengar, huruf Latin dieja, teks panjang dipotong', () => {
    expect(keBunyi('垃圾')).toEqual(keBunyi('樂色'))
    expect(keBunyi('請傳 LINE 給我')[0]!.length).toBeGreaterThan(keBunyi('請傳給我')[0]!.length)
    expect(keBunyi('你好。請問廁所在哪裡？')).toHaveLength(2)
    expect(Math.max(...keBunyi('今天打掃了很多房間，'.repeat(20)).map((x) => x.length))).toBeLessThan(140)
    expect(keBunyi('…！')).toEqual([])
  })
})

describe('model suara', () => {
  const f = readFileSync('src/assets/suara/mandarin.tzts')
  const m = bukaModel(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer)
  const kuat = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
  it('menghasilkan suara yang wajar', () => {
    const x = ucapkan(m, keBunyi('客人要退房了。')[0]!)
    expect(x.length / LAJU).toBeGreaterThan(1)
    expect(x.length / LAJU).toBeLessThan(3.5)
    expect(kuat(x)).toBeGreaterThan(0.02)
    expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true)
  })
  it('lebih pelan berarti lebih panjang, dan konteks benar-benar dipotong', () => {
    const inti = keBunyi('不要辣')[0]!
    expect(ucapkan(m, inti, 0.6).length).toBeGreaterThan(ucapkan(m, inti, 1).length * 1.4)
    const depan = keBunyi('你好，')[0]!.slice(0, -1)
    const penuh = [...depan, ...inti.slice(1)]
    expect(ucapkan(m, penuh, 1, depan.length).length).toBeLessThan(ucapkan(m, penuh, 1).length * 0.75)
  })
  it('menolak berkas yang salah', () => {
    expect(() => bukaModel(new ArrayBuffer(64))).toThrow()
  })
})
