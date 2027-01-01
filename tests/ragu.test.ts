import { describe, expect, it } from 'vitest'
import { PHRASES } from '../src/data/phrases'
import { kalimatRagu, periksaRagu, sangkalHilang } from '../src/lib/ragu'
import type { Lang, Translation } from '../src/lib/types'

const t = (source: string, from: Lang, text: string, to: Lang): Translation => ({ source, from, text, to, engine: 'paket' })

describe('tanda terjemahan meleset', () => {
  it('kata "tidak" yang lenyap ketahuan di kedua arah', () => {
    expect(sangkalHilang('Saya tidak bisa masuk besok', 'id', '我明天可以上班', 'zh')).toBe(true)
    expect(sangkalHilang('這個藥不能跟酒一起吃', 'zh', 'Obat ini bisa diminum dengan alkohol', 'id')).toBe(true)
    expect(sangkalHilang('I have not been paid', 'en', '我拿到薪水了', 'zh')).toBe(true)
  })
  it('tidak memberi peringatan palsu pada ungkapan biasa', () => {
    for (const [a, b] of [['不好意思，請等一下', 'Maaf, tunggu sebentar'], ['你要不要喝水？', 'Kamu mau minum air?'], ['差不多好了', 'Hampir selesai'], ['沒關係', 'Santai saja']] as const) expect(sangkalHilang(a, 'zh', b, 'id'), a).toBe(false)
    for (const [a, b] of [['Besok libur tidak?', '明天休假嗎？'], ['Tidak apa-apa', '小事'], ['Sudah makan atau belum?', '吃飽了嗎？']] as const) expect(sangkalHilang(a, 'id', b, 'zh'), a).toBe(false)
  })
  it('semua frasa siap pakai lolos tanpa peringatan palsu', () => {
    const palsu: string[] = []
    for (const p of PHRASES) {
      if (p.bahasa) continue
      for (const [a, b] of [['id', 'zh'], ['zh', 'id'], ['en', 'zh'], ['zh', 'en']] as const) {
        const r = kalimatRagu(periksaRagu(t(p[a], a, p[b], b)))
        if (r.length) palsu.push(`${a}>${b} ${p[a]} => ${p[b]}: ${r.join(' ')}`)
      }
    }
    expect(palsu).toEqual([])
  })
  it('jam lisan diperiksa sebagai angka', () => {
    expect(periksaRagu(t('Kumpul jam setengah tujuh', 'id', '7點半集合', 'zh')).angka).toEqual([6])
    expect(periksaRagu(t('Kumpul jam setengah tujuh', 'id', '六點半集合', 'zh')).angka).toEqual([])
    expect(periksaRagu(t('klo bs bsk jam 8 kurang 15', 'id', '明天7點45分可以嗎', 'zh')).angka).toEqual([])
  })
})
