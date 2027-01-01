import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAKET } from '../src/data/paket'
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
  const isi = new Uint8Array(2500).map((_, i) => i % 251)
  const asli = { ...PAKET }
  let simpan: ReturnType<typeof opfs>
  let ambil: ReturnType<typeof vi.fn>
  const range = (init: RequestInit) => (init.headers as Record<string, string>).range!.match(/\d+/g)!.map(Number) as [number, number]
  const jawab = (init: RequestInit, ubah?: (d: Uint8Array) => void) => {
    const [a, b] = range(init)
    const d = isi.slice(a, b + 1)
    ubah?.(d)
    return new Response(d, { status: 206 })
  }

  beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    simpan = opfs()
    ambil = vi.fn(async (_: string, init: RequestInit) => jawab(init))
    vi.stubGlobal('fetch', ambil)
    vi.stubGlobal('caches', { keys: async () => [] })
    vi.stubGlobal('FileSystemFileHandle', class { createWritable() {} })
    vi.stubGlobal('navigator', { onLine: true, storage: { getDirectory: async () => simpan.dir, estimate: async () => ({ quota: 1e12, usage: 0 }) } })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  async function muat() {
    const { PAKET: P } = await import('../src/data/paket')
    Object.assign(P, { total: 2500, potong: 1000, sha256: [0, 1000, 2000].map((a) => createHash('sha256').update(isi.subarray(a, a + 1000)).digest('hex')) })
    const m = await import('../src/lib/paket')
    await m.cekPaket()
    return m
  }
  const tunggu = async (p: Promise<unknown>) => {
    let beres = false
    void p.finally(() => (beres = true))
    while (!beres) await vi.advanceTimersByTimeAsync(1000)
  }

  it('daftar hash cocok dengan ukuran paket', () => {
    expect(asli.sha256).toHaveLength(Math.ceil(asli.total / asli.potong))
    expect(new Set(asli.sha256).size).toBe(asli.sha256.length)
  })
  it('mengunduh semua potongan lalu siap, dengan isi yang sama persis', async () => {
    const m = await muat()
    expect(m.statusPaket()).toEqual({ fase: 'belum', bytes: 0 })
    await tunggu(m.unduhPaket())
    expect(m.statusPaket()).toMatchObject({ fase: 'siap', bytes: 2500 })
    expect(new Uint8Array(await (await m.isiPaket()).arrayBuffer())).toEqual(isi)
  })
  it('potongan yang rusak diambil ulang, tidak pernah disimpan', async () => {
    const m = await muat()
    ambil.mockImplementationOnce(async (_: string, init: RequestInit) => jawab(init, (d) => void (d[5]! ^= 1)))
    await tunggu(m.unduhPaket())
    expect(ambil).toHaveBeenCalledTimes(4)
    expect(m.statusPaket().fase).toBe('siap')
  })
  it('putus di tengah: yang sudah masuk disimpan dan tidak diunduh lagi', async () => {
    const m = await muat()
    ambil.mockImplementation(async (_: string, init: RequestInit) => {
      if (range(init)[0] === 2000) throw new TypeError('putus')
      return jawab(init)
    })
    await tunggu(m.unduhPaket())
    expect(m.statusPaket()).toMatchObject({ fase: 'gagal', bytes: 2000 })
    ambil.mockClear()
    ambil.mockImplementation(async (_: string, init: RequestInit) => jawab(init))
    await tunggu(m.unduhPaket())
    expect(ambil).toHaveBeenCalledTimes(1)
    expect(m.statusPaket().fase).toBe('siap')
  })
  it('server yang mengabaikan permintaan potongan ditolak', async () => {
    const m = await muat()
    ambil.mockImplementation(async () => new Response(isi, { status: 200 }))
    await tunggu(m.unduhPaket())
    expect(m.statusPaket().fase).toBe('gagal')
    expect(simpan.files.size).toBe(0)
  })
  it('memori kurang dijelaskan sebelum mengunduh', async () => {
    const m = await muat()
    ;(navigator.storage as unknown as { estimate: unknown }).estimate = async () => ({ quota: 1000, usage: 0 })
    await tunggu(m.unduhPaket())
    expect(m.statusPaket()).toMatchObject({ fase: 'gagal', pesan: expect.stringContaining('1,5 GB') })
    expect(ambil).not.toHaveBeenCalled()
  })
  it('HP dengan RAM di bawah 4 GB tidak ditawari', async () => {
    Object.assign(navigator, { deviceMemory: 2 })
    expect((await muat()).statusPaket().fase).toBe('tidak-didukung')
  })
  it('paket bisa dihapus', async () => {
    const m = await muat()
    await tunggu(m.unduhPaket())
    await m.hapusPaket()
    expect(m.statusPaket()).toEqual({ fase: 'belum', bytes: 0 })
  })
})
