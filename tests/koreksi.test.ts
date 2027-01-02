import { beforeEach, describe, expect, it } from 'vitest'
import { buatCadangan, pulihkan } from '../src/lib/cadangan'
import { translate } from '../src/lib/engine'
import { betulkan, cariKoreksi, hapusKoreksi, tulisKoreksi } from '../src/lib/koreksi'
import { terjemahBagian } from '../src/lib/alur'
import { DEFAULTS, getState, sehat, setState } from '../src/lib/store'
import type { Translation } from '../src/lib/types'

const salah: Translation = { source: 'Handuknya tolong ditaruh di rak paling atas ya', from: 'id', to: 'zh', text: '毛巾請放高架', engine: 'paket' }
beforeEach(() => setState({ ...DEFAULTS }))

describe('terjemahan yang dibetulkan sendiri', () => {
  it('dipakai untuk kalimat yang sama, juga kalau ditulis santai atau dibalik arahnya', async () => {
    const baru = await betulkan(salah, '毛巾请放在最上面的架子')
    expect(baru).toMatchObject({ text: '毛巾請放在最上面的架子', engine: 'koreksi' })
    for (const t of ['Handuknya tolong ditaruh di rak paling atas ya', 'handuknya tlg ditaruh di rak paling atas ya.', 'Handuknya tolong ditaruh di rak paling atas ya!'])
      expect(cariKoreksi(t, 'id', 'zh'), t).toBe('毛巾請放在最上面的架子')
    expect(cariKoreksi('毛巾請放在最上面的架子。', 'zh', 'id')).toBe(salah.source)
    expect(cariKoreksi('Handuknya tolong ditaruh di rak paling bawah ya', 'id', 'zh')).toBeUndefined()
    expect(await translate({ text: salah.source, from: 'id', to: 'zh', tone: 'umum' })).toMatchObject({ engine: 'koreksi', text: '毛巾請放在最上面的架子' })
  })
  it('bertanya dan memberi tahu tidak tertukar', async () => {
    await betulkan({ ...salah, source: 'Kamarnya sudah bersih semua', text: 'x' }, '房間都打掃好了')
    expect(cariKoreksi('Kamarnya sudah bersih semua?', 'id', 'zh')).toBeUndefined()
  })
  it('sapaan dan partikel tidak menghalangi', async () => {
    await betulkan({ ...salah, source: 'toiletnya dmn ya kak', text: 'x' }, '廁所在哪裡呀')
    for (const t of ['Toiletnya di mana ya?', 'toiletnya dimana', 'Toiletnya di mana sih, Bu?']) expect(cariKoreksi(t, 'id', 'zh'), t).toBe('廁所在哪裡呀')
    expect(cariKoreksi('Toiletnya di sana ya', 'id', 'zh')).toBeUndefined()
    expect(cariKoreksi('ya', 'id', 'zh')).toBeUndefined()
  })
  it('menang atas frasa bawaan, dan jalan di tengah daftar', async () => {
    await betulkan({ ...salah, source: 'Terima kasih', text: '謝謝' }, '感謝你喔')
    expect((await translate({ text: 'terima kasih', from: 'id', to: 'zh', tone: 'umum' })).text).toBe('感謝你喔')
    await betulkan(salah, '毛巾請放在最上面的架子')
    expect(await terjemahBagian('1. ' + salah.source, 'id', 'zh', { jalan: async () => 'tidak dipakai' })).toBe('1. 毛巾請放在最上面的架子')
  })
  it('hasil lama di riwayat dan simpanan ikut diganti, dibetulkan dua kali tetap satu', async () => {
    setState({ riwayat: [{ ...salah, at: 1 }], simpanan: [{ ...salah, at: 2 }] })
    await betulkan(salah, '毛巾請放上面')
    await betulkan(salah, '毛巾請放在最上面的架子')
    const s = getState()
    expect([s.koreksi.length, s.riwayat.map((x) => x.text), s.simpanan.map((x) => [x.text, x.at])]).toEqual([1, ['毛巾請放在最上面的架子'], [['毛巾請放在最上面的架子', 2]]])
    hapusKoreksi(s.koreksi[0]!)
    expect(cariKoreksi(salah.source, 'id', 'zh')).toBeUndefined()
  })
  it('bahasa yang salah ditolak', async () => {
    expect(await betulkan(salah, 'handuk di atas')).toBeUndefined()
    expect(await betulkan(salah, '   ')).toBeUndefined()
    expect(await betulkan({ ...salah, source: '毛巾', from: 'zh', to: 'id', text: 'handuk' }, '毛巾')).toBeUndefined()
    expect(getState().koreksi).toEqual([])
  })
  it('ikut cadangan, yang rusak dilewati', async () => {
    await betulkan(salah, '毛巾請放在最上面的架子')
    const { isi } = buatCadangan()
    setState({ ...DEFAULTS })
    const d = JSON.parse(isi)
    d.data.koreksi.push({ source: 1 }, null)
    expect(pulihkan(JSON.stringify(d)).ok).toBe(true)
    expect(getState().koreksi).toHaveLength(1)
    expect(tulisKoreksi(getState().koreksi)).toBe('Handuknya tolong ditaruh di rak paling atas ya = 毛巾請放在最上面的架子')
    expect(sehat({ koreksi: [null, { source: 'a' }] }).koreksi).toEqual([])
  })
})
