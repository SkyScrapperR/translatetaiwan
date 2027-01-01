import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { kataHilang } from '../src/lib/cek'
import { angkaJelas, istilah, pecah, rapikan, susunPerintah, tanpaNya } from '../src/lib/istilah'
import { missingNumbers } from '../src/lib/numbers'
import { looksSimplified } from '../src/lib/tradisional'

describe('istilah untuk penerjemah di HP', () => {
  it('istilah panjang menang dari yang pendek', () => {
    expect(istilah('大後天早退', 'zh', 'id').map(([a]) => a)).toEqual(['大後天', '早退'])
    expect(istilah('uang lembur dan lembur', 'id', 'zh')).toEqual([['uang lembur', '加班費'], ['lembur', '加班']])
  })
  it('hanya kata utuh, jadi "balik" bukan Bali dan "lapar" bukan lap', () => {
    expect(istilah('saya balik dulu, lapar', 'id', 'zh')).toEqual([])
    expect(istilah('Saya dari Bali', 'id', 'zh')).toEqual([['Bali', '峇里島']])
  })
  it('semua istilah Mandarin memakai aksara Tradisional', async () => {
    const isi = (await import('node:fs')).readFileSync('src/lib/istilah.ts', 'utf8').split('const MILIK')[0]!
    const zh = [...isi.matchAll(/'([^']*\p{Script=Han}[^']*)'/gu)].map((m) => m[1]!)
    expect(zh.length).toBeGreaterThan(120)
    expect(zh.filter(looksSimplified)).toEqual([])
  })
  it('membuang -nya pada benda, membiarkan kata yang memang berakhiran itu', () => {
    expect(tanpaNya('Kopernya berat, listriknya mati.')).toBe('Koper berat, listrik mati.')
    for (const s of ['Hanya dia yang punya.', 'Istrinya bertanya, biasanya sepertinya semuanya.', 'Sebenarnya akhirnya selesai.', 'Saya mau tanya.']) expect(tanpaNya(s)).toBe(s)
  })
  it('jam dan harga percakapan menjadi angka', () => {
    expect(angkaJelas('明天早上六點半集合')).toBe('明天早上6:30集合')
    expect(angkaJelas('十點二十分、十二點五分')).toBe('10:20、12:05')
    expect(angkaJelas('三百五，一萬二，兩千八，一百零五')).toBe('350，12000，2800，105')
    for (const s of ['千萬不要遲到', '早一點來', '大概四十位', '五百塊', '七點來']) expect(angkaJelas(s)).toBe(s)
    expect(missingNumbers(angkaJelas('這個三百五'), 'Ini 305')).toEqual([350])
  })
  it('perintah memuat istilah dan kalimatnya', () => {
    expect(susunPerintah('HP saya hilang', 'id', 'zh')).toBe('参考下面的翻译：\nHP 翻译成 手機\n\n将以下文本翻译为繁体中文，注意只需要输出翻译后的结果，不要额外解释：\n\nHP saya hilang')
    expect(susunPerintah('你好', 'zh', 'en')).toMatch(/^将以下文本翻译为英语/)
  })
  it('merapikan keluaran model', () => {
    expect(rapikan('**印尼语：**  \nMasakan ini pakai arak.\n\n**中文：** 這道菜', '這道菜', 'id')).toBe('Masakan ini pakai arak.')
    expect(rapikan('gaji saya 28.500 NT$, bukan 25.000 yuan.', 'x', 'id')).toBe('Gaji saya NT$28.500, bukan NT$25.000.')
    expect(rapikan('你好嗎?你們來自巴厘島', 'x', 'zh', true)).toBe('您好嗎？你們來自峇里島')
  })
  it('teks panjang dipecah tanpa kehilangan isi', () => {
    const id = Array.from({ length: 30 }, (_, i) => `Kamar ${i + 1} sudah dibersihkan jam 8.30 pagi.`).join(' ') + '\n\nSelesai.'
    const zh = '今天打掃了很多房間，'.repeat(40) + '。完成了！'
    const tanpaSpasi = 'x'.repeat(999)
    for (const [t, l, max] of [[id, 'id', 280], [zh, 'zh', 120], [tanpaSpasi, 'id', 280]] as const) {
      const p = pecah(t, l)
      expect(p.join('')).toBe(t)
      expect(Math.max(...p.map((x) => x.length))).toBeLessThanOrEqual(max)
    }
  })
})

describe('kata penting yang hilang', () => {
  it('memperingatkan saat hari atau larangan hilang', () => {
    expect(kataHilang('我後天加班', 'zh', 'Besok saya lembur', 'id')).toEqual(['後天'])
    expect(kataHilang('Jangan nyalakan mesin', 'id', '打開機器', 'zh')).toEqual(['Jangan'])
    expect(kataHilang('Besok jam berapa?', 'id', '幾點上班？', 'zh')).toEqual(['Besok'])
  })
  it('diam untuk terjemahan yang wajar', () => {
    for (const [a, f, b, t] of [
      ['要不要袋子？', 'zh', 'Mau kantong?', 'id'],
      ['能不能幫我？', 'zh', 'Bisa bantu saya?', 'id'],
      ['不要緊', 'zh', 'Santai saja', 'id'],
      ['明早六點', 'zh', 'Besok pagi jam enam', 'id'],
      ['Lusa saya libur', 'id', '我兩天後休假', 'zh'],
      ['Jangan lupa', 'id', '別忘了', 'zh'],
      ['See you the day after tomorrow', 'en', '後天見', 'zh'],
    ] as const) expect(kataHilang(a, f, b, t), a).toEqual([])
  })
})

/** Penyimpanan tiruan secukupnya untuk menguji unduhan. */
function opfs() {
  const files = new Map<string, Uint8Array>()
  const dir = {
    getDirectoryHandle: async () => dir,
    removeEntry: async () => files.clear(),
    getFileHandle: async (n: string, o?: { create?: boolean }) => {
      if (!files.has(n) && !o?.create) throw new DOMException('tidak ada', 'NotFoundError')
      return {
        getFile: async () => new File([files.get(n)! as BlobPart], n),
        createWritable: async () => {
          let isi: Uint8Array
          return { write: async (d: Uint8Array) => void (isi = d.slice()), close: async () => void files.set(n, isi), abort: async () => {} }
        },
      }
    },
  }
  return { files, dir }
}

describe('unduhan paket', () => {
  const isi = Object.fromEntries(
    ['vad', 'id', 'zh', 'en', 'cari', 'baca', 'model'].map((n, k) => [n, new Uint8Array(n === 'model' ? 2500 : 300 + k).map((_, i) => (i * (k + 3)) % 251)]),
  ) as Record<string, Uint8Array<ArrayBuffer>>
  const jumlah = Object.values(isi).reduce((n, x) => n + x.length, 0)
  let simpan: Record<string, ReturnType<typeof opfs>>
  let ambil: ReturnType<typeof vi.fn>
  const range = (init: RequestInit) => (init.headers as Record<string, string>).range!.match(/\d+/g)!.map(Number) as [number, number]
  const jawab = (u: string, init: RequestInit, ubah?: (d: Uint8Array) => void) => {
    const [a, b] = range(init)
    const d = isi[u]!.slice(a, b + 1)
    ubah?.(d)
    return new Response(d, { status: 206 })
  }

  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    simpan = {}
    ambil = vi.fn(async (u: string, init: RequestInit) => jawab(u, init))
    const akar = {
      getDirectoryHandle: async (n: string) => (simpan[n] ??= opfs()).dir,
      removeEntry: async (n: string) => void delete simpan[n],
    }
    vi.stubGlobal('fetch', ambil)
    vi.stubGlobal('caches', { keys: async () => [] })
    vi.stubGlobal('FileSystemFileHandle', class { createWritable() {} })
    vi.stubGlobal('AudioWorkletNode', class {})
    vi.stubGlobal('navigator', {
      onLine: true,
      mediaDevices: { getUserMedia: async () => ({}) },
      storage: { getDirectory: async () => akar, estimate: async () => ({ quota: 1e12, usage: 0 }) },
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  async function muat() {
    const data = await import('../src/data/paket')
    const POTONG = 1000
    vi.doMock('../src/data/paket', () => ({
      POTONG,
      PAKET: Object.fromEntries(
        Object.entries(data.PAKET).map(([p, x]) => [p, {
          folder: x.folder,
          berkas: Object.fromEntries(Object.keys(x.berkas).map((b) => {
            const d = isi[b]!
            const sha256 = Array.from({ length: Math.ceil(d.length / POTONG) }, (_, i) => createHash('sha256').update(d.subarray(i * POTONG, (i + 1) * POTONG)).digest('hex'))
            return [b, { url: b, ukuran: d.length, sha256 }]
          })),
        }]),
      ),
    }))
    const m = await import('../src/lib/paket')
    await m.cekPaket()
    return m
  }
  const tunggu = async (p: Promise<unknown>) => {
    let beres = false
    void p.finally(() => (beres = true))
    while (!beres) await vi.advanceTimersByTimeAsync(1000)
  }
  afterEach(() => vi.doUnmock('../src/data/paket'))

  it('daftar hash cocok dengan ukuran tiap berkas', async () => {
    const { PAKET, POTONG } = await import('../src/data/paket')
    const semua = Object.values(PAKET).flatMap((p) => Object.values(p.berkas))
    for (const f of semua) {
      expect(f.sha256).toHaveLength(Math.ceil(f.ukuran / POTONG))
      expect(f.url).toMatch(/^https:\/\/huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\//)
    }
    const h = semua.flatMap((f) => f.sha256)
    expect(new Set(h).size).toBe(h.length)
  })
  it('mengunduh semuanya, yang kecil lebih dulu, dengan isi yang sama persis', async () => {
    const m = await muat()
    expect(m.statusPaket()).toMatchObject({ fase: 'diam', suara: { bisa: true, siap: false, bytes: 0 } })
    await tunggu(m.unduhPaket())
    const s = m.statusPaket()
    expect(m.URUTAN.every((p) => s[p].siap)).toBe(true)
    expect(m.URUTAN.reduce((n, p) => n + s[p].bytes, 0)).toBe(jumlah)
    expect(ambil.mock.calls.map(([u]) => u).indexOf('model')).toBeGreaterThan(5)
    for (const [p, b] of [['suara', 'id'], ['foto', 'baca'], ['terjemah', 'model']] as const) {
      expect(new Uint8Array(await (await m.isiBerkas(p, b)).arrayBuffer())).toEqual(isi[b])
    }
  })
  it('bisa memasang satu paket saja', async () => {
    const m = await muat()
    await tunggu(m.unduhPaket(['foto']))
    expect(m.paketSiap('foto')).toBe(true)
    expect(m.paketSiap('suara')).toBe(false)
    expect(ambil).toHaveBeenCalledTimes(2)
  })
  it('paket terjemahan dari versi sebelumnya dikenali tanpa unduh ulang', async () => {
    const { PAKET } = await import('../src/data/paket')
    expect(PAKET.terjemah.folder).toBe('paket-hymt3-q4ks')
    const lama = (simpan['paket-hymt3-q4ks'] = opfs())
    for (const [i, n] of ['000', '001', '002'].entries()) lama.files.set(n, isi.model!.slice(i * 1000, (i + 1) * 1000))
    const m = await muat()
    expect(m.paketSiap('terjemah')).toBe(true)
  })
  it('potongan yang rusak diambil ulang, tidak pernah disimpan', async () => {
    const m = await muat()
    ambil.mockImplementationOnce(async (u: string, init: RequestInit) => jawab(u, init, (d) => void (d[5]! ^= 1)))
    await tunggu(m.unduhPaket(['foto']))
    expect(ambil).toHaveBeenCalledTimes(3)
    expect(m.paketSiap('foto')).toBe(true)
  })
  it('putus di tengah: yang sudah masuk disimpan dan tidak diunduh lagi', async () => {
    const m = await muat()
    ambil.mockImplementation(async (u: string, init: RequestInit) => {
      if (range(init)[0] === 2000) throw new TypeError('putus')
      return jawab(u, init)
    })
    await tunggu(m.unduhPaket(['terjemah']))
    expect(m.statusPaket()).toMatchObject({ fase: 'gagal', terjemah: { bytes: 2000, siap: false } })
    ambil.mockClear()
    ambil.mockImplementation(async (u: string, init: RequestInit) => jawab(u, init))
    await tunggu(m.unduhPaket(['terjemah']))
    expect(ambil).toHaveBeenCalledTimes(1)
    expect(m.paketSiap('terjemah')).toBe(true)
  })
  it('server yang mengabaikan permintaan potongan ditolak', async () => {
    const m = await muat()
    ambil.mockImplementation(async () => new Response(isi.cari!, { status: 200 }))
    await tunggu(m.unduhPaket(['foto']))
    expect(m.statusPaket().fase).toBe('gagal')
    expect(Object.values(simpan).every((x) => x.files.size === 0)).toBe(true)
  })
  it('ruang penyimpanan kurang dijelaskan sebelum mengunduh', async () => {
    const m = await muat()
    ;(navigator.storage as unknown as { estimate: unknown }).estimate = async () => ({ quota: 1000, usage: 0 })
    await tunggu(m.unduhPaket())
    expect(m.statusPaket()).toMatchObject({ fase: 'gagal', pesan: expect.stringContaining('penyimpanan') })
    expect(ambil).not.toHaveBeenCalled()
  })
  it('RAM di bawah 4 GB: suara dan foto tetap ditawarkan, terjemahan tidak', async () => {
    Object.assign(navigator, { deviceMemory: 2 })
    expect((await muat()).statusPaket()).toMatchObject({ terjemah: { bisa: false }, suara: { bisa: true }, foto: { bisa: true } })
  })
  it('satu paket bisa dihapus tanpa mengganggu yang lain', async () => {
    const m = await muat()
    await tunggu(m.unduhPaket())
    await m.hapusPaket('terjemah')
    expect(m.statusPaket()).toMatchObject({ terjemah: { siap: false, bytes: 0 }, foto: { siap: true } })
  })
})
