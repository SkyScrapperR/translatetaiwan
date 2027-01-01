import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mem = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v) })
const nav = { onLine: true }
vi.stubGlobal('navigator', nav)

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
const req = { text: 'kalimat bebas apa saja', from: 'id', to: 'zh', tone: 'umum' } as const
let fetchMock: ReturnType<typeof vi.fn>

async function load() {
  vi.resetModules()
  return { ...(await import('../src/lib/engine')), ...(await import('../src/lib/store')) }
}
beforeEach(() => {
  mem.clear()
  nav.onLine = true
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('Translator', undefined)
})
afterEach(() => vi.clearAllMocks())

describe('urutan mesin', () => {
  it('frasa siap pakai tidak memanggil jaringan', async () => {
    const { translate } = await load()
    expect(await translate({ ...req, text: 'Jangan pedas' })).toMatchObject({ engine: 'frasa', text: '不要辣' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('AI dipakai lebih dulu', async () => {
    fetchMock.mockResolvedValue(json({ translation: '隨便一句話', back: 'kalimat sembarang', tip: '' }))
    const { translate } = await load()
    expect(await translate(req)).toMatchObject({ engine: 'ai', text: '隨便一句話', back: 'kalimat sembarang' })
  })
  it('teks panjang dikirim per bagian tanpa ada yang hilang', async () => {
    fetchMock.mockImplementation(async (_: string, o: RequestInit) => json({ translation: JSON.parse(o.body as string).text, back: '', tip: '' }))
    const { translate } = await load()
    const text = Array.from({ length: 120 }, (_, i) => `Baris ${i} tentang jadwal kerja besok.`).join('\n')
    const t = await translate({ ...req, text, to: 'en' })
    const kirim = fetchMock.mock.calls.map(([, o]) => JSON.parse(o.body).text as string)
    expect(kirim.length).toBeGreaterThan(3)
    expect(Math.max(...kirim.map((k) => k.length))).toBeLessThanOrEqual(1000)
    expect(t.text.replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' '))
  })
  it('AI yang keceplosan aksara Sederhana tetap tampil Tradisional', async () => {
    fetchMock.mockResolvedValue(json({ translation: '请问这个软件怎么用？', back: '', tip: '' }))
    const { translate } = await load()
    expect((await translate(req)).text).toBe('請問這個軟體怎麼用？')
  })
  it('AI mati: jatuh ke MyMemory dan memaksa aksara Taiwan', async () => {
    fetchMock.mockImplementation(async (u: string) => (u.startsWith('/api') ? json({}, 503) : json({ responseStatus: 200, responseData: { translatedText: u.includes('zh-TW|id') ? 'balik' : '网络软件' } })))
    const { translate } = await load()
    expect(await translate(req)).toMatchObject({ engine: 'mymemory', text: '網路軟體', back: 'balik' })
    await translate({ ...req, text: 'kalimat kedua' })
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/translate')).toHaveLength(1)
  })
  it('pesan kuota MyMemory tidak pernah tampil sebagai terjemahan', async () => {
    fetchMock.mockImplementation(async (u: string) => (u.startsWith('/api') ? json({}, 502) : json({ responseStatus: 429, responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' } })))
    const { translate } = await load()
    await expect(translate(req)).rejects.toMatchObject({ kode: 'gagal' })
  })
  it('PIN salah memberi tahu pengguna', async () => {
    fetchMock.mockImplementation(async (u: string) => (u.startsWith('/api') ? json({}, 401) : json({}, 500)))
    const { translate } = await load()
    await expect(translate(req)).rejects.toMatchObject({ kode: 'pin' })
  })
  it('belum ada kunci: cadangan tetap jalan, tapi pengguna diberi tahu', async () => {
    fetchMock.mockImplementation(async (u: string) => (u.startsWith('/api') ? json({}, 401) : json({ responseStatus: 200, responseData: { translatedText: '隨便' } })))
    const { translate } = await load()
    expect(await translate(req)).toMatchObject({ engine: 'mymemory', perluKunci: true })
  })
  it('membersihkan kunci yang ditempel dan mengenali kunci yang salah', async () => {
    const { checkKey } = await load()
    const key = 'gsk_' + 'b'.repeat(48)
    for (const raw of [key, `  ${key}\n`, `GROQ_API_KEY=${key}`, `GROQ_API_KEY = "${key}"`, `'${key}'`]) expect(checkKey(raw)).toEqual({ key })
    expect(checkKey('xai-abc')).toMatchObject({ salah: expect.stringContaining('xAI') })
    expect(checkKey('gsk_abc def')).toHaveProperty('salah')
  })
  it('kunci tersimpan ikut dikirim ke server sendiri saja', async () => {
    fetchMock.mockImplementation(async (u: string) => (u.startsWith('/api') ? json({}, 502) : json({ responseStatus: 200, responseData: { translatedText: '隨便' } })))
    const { translate, setState } = await load()
    setState({ kunciGroq: 'gsk_rahasia' })
    await translate(req)
    for (const [u, init] of fetchMock.mock.calls) expect(JSON.stringify(init ?? {}).includes('gsk_rahasia')).toBe(u === '/api/translate')
  })
  it('tanpa internet: memakai hasil lama, lalu pesan jelas', async () => {
    nav.onLine = false
    const { translate, addHistory } = await load()
    await expect(translate(req)).rejects.toMatchObject({ kode: 'offline' })
    addHistory({ source: req.text, text: '舊的', from: 'id', to: 'zh', engine: 'ai' })
    expect(await translate(req)).toMatchObject({ text: '舊的' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('penerjemah di HP jalan tanpa internet, lewat Inggris kalau pasangan langsung tidak ada', async () => {
    nav.onLine = false
    vi.stubGlobal('Translator', {
      availability: async (o: { sourceLanguage: string; targetLanguage: string }) => (o.sourceLanguage === 'en' || o.targetLanguage === 'en' ? 'available' : 'unavailable'),
      create: async (o: { sourceLanguage: string; targetLanguage: string }) => ({ translate: async (t: string) => `${t}>${o.targetLanguage}` }),
    })
    const { translate } = await load()
    expect(await translate(req)).toMatchObject({ engine: 'hp', text: `${req.text}>en>zh-Hant` })
  })
  it('MyMemory bisa dimatikan', async () => {
    fetchMock.mockResolvedValue(json({}, 502))
    const { translate, setState } = await load()
    setState({ pakaiMyMemory: false })
    await expect(translate(req)).rejects.toBeTruthy()
    expect(fetchMock.mock.calls.every(([u]) => u === '/api/translate')).toBe(true)
  })
  describe('dengan paket offline terpasang', () => {
    const lokal = vi.fn()
    beforeEach(() => {
      lokal.mockReset().mockResolvedValue('後天我休假。')
      vi.doMock('../src/lib/lokal', () => ({ lokalSiap: () => true, siapkan: async () => {}, terjemahLokal: lokal }))
    })
    afterEach(() => vi.doUnmock('../src/lib/lokal'))
    it('tanpa kunci AI, semuanya di HP dan tidak ada yang dikirim keluar', async () => {
      const { translate } = await load()
      const t = await translate(req)
      expect(t).toMatchObject({ engine: 'paket', text: '後天我休假。' })
      expect(t.perluKunci).toBeUndefined()
      expect(fetchMock).not.toHaveBeenCalled()
    })
    it('ada kunci dan internet: AI dulu, paket menggantikan saat AI macet', async () => {
      fetchMock.mockResolvedValueOnce(json({ translation: '後天我放假' }))
      const { translate, setState } = await load()
      setState({ kunciGroq: 'gsk_x' })
      expect(await translate(req)).toMatchObject({ engine: 'ai' })
      expect(lokal).not.toHaveBeenCalled()
      fetchMock.mockRejectedValueOnce(new DOMException('lama', 'TimeoutError'))
      expect(await translate(req)).toMatchObject({ engine: 'paket' })
    })
    it('paket gagal jalan saat offline: pesannya soal memori, bukan soal internet', async () => {
      nav.onLine = false
      lokal.mockRejectedValue(new Error('habis'))
      const { translate } = await load()
      await expect(translate(req)).rejects.toThrow(/memorinya/)
    })
  })
})
