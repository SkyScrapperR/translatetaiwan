import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST, systemPrompt } from '../api/translate.js'
import { POST as PHOTO, clean } from '../api/photo.js'
import { limited } from '../api/_lib/guard.js'
import { parseJson } from '../api/_lib/ai.js'

let ip = 0
const ask = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://contoh.vercel.app/api/translate', {
    method: 'POST',
    headers: { host: 'contoh.vercel.app', origin: 'https://contoh.vercel.app', 'x-real-ip': `10.0.0.${++ip}`, 'x-vercel-oidc-token': 'oidc', ...headers },
    body: JSON.stringify(body),
  })
const good = { text: 'halo semua tamu', from: 'id', to: 'zh', tone: 'tamu' }
const reply = (o: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: typeof o === 'string' ? o : JSON.stringify(o) } }] }))
let f: ReturnType<typeof vi.fn>

beforeEach(() => {
  f = vi.fn(async () => reply({ translation: '您好', back: 'Halo', tip: '' }))
  vi.stubGlobal('fetch', f)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  delete process.env.APP_PIN
  delete process.env.GEMINI_API_KEY
  delete process.env.GROQ_API_KEY
})

describe('/api/translate', () => {
  it('memakai token OIDC Vercel dan mengembalikan hasil', async () => {
    const r = await POST(ask(good))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ translation: '您好', back: 'Halo', tip: '' })
    const [url, init] = f.mock.calls[0]!
    expect(url).toBe('https://ai-gateway.vercel.sh/v1/chat/completions')
    expect(init.headers.authorization).toBe('Bearer oidc')
  })
  it('menolak situs lain, PIN salah, isi aneh, dan server tanpa AI', async () => {
    expect((await POST(ask(good, { origin: 'https://jahat.example' }))).status).toBe(403)
    expect((await POST(ask(good, { origin: 'null' }))).status).toBe(403)
    expect((await POST(ask({ ...good, text: '' }))).status).toBe(400)
    expect((await POST(ask({ ...good, text: 'x'.repeat(1001) }))).status).toBe(400)
    expect((await POST(ask({ ...good, from: 'constructor' }))).status).toBe(400)
    expect((await POST(ask({ ...good, to: 'id' }))).status).toBe(400)
    expect((await POST(ask(good, { 'x-vercel-oidc-token': '' }))).status).toBe(503)
    process.env.APP_PIN = '482913'
    expect((await POST(ask(good))).status).toBe(401)
    expect((await POST(ask(good, { 'x-app-pin': '000000' }))).status).toBe(401)
    expect(f).not.toHaveBeenCalled()
    expect((await POST(ask(good, { 'x-app-pin': '482913' }))).status).toBe(200)
  })
  it('istilah pengguna ikut dikirim, yang rusak dibuang', async () => {
    await POST(ask({ ...good, istilah: [['Bu Lin', '林姐'], ['x'], ['a', 'b'.repeat(99)], 'aneh'] }))
    const isi = JSON.stringify(JSON.parse(f.mock.calls[0]![1].body).messages)
    expect(isi).toContain('Bu Lin = 林姐')
    expect(isi).not.toContain('bbbbb')
    expect((await POST(ask({ ...good, istilah: 'bukan daftar' }))).status).toBe(200)
  })
  it('pindah model saat satu ditolak, dan mengulang tanpa skema saat 400', async () => {
    f.mockResolvedValueOnce(new Response('{}', { status: 403 })).mockResolvedValueOnce(new Response('{}', { status: 400 }))
    expect((await POST(ask(good))).status).toBe(200)
    const sent = f.mock.calls.map(([, i]) => JSON.parse(i.body))
    expect(new Set(sent.map((b) => b.model)).size).toBe(2)
    expect(sent[1].response_format.type).toBe('json_schema')
    expect(sent[2].response_format.type).toBe('json_object')
  })
  it('ditolak penyedia menjadi 503 supaya aplikasi langsung pindah mesin', async () => {
    f.mockImplementation(async () => new Response(JSON.stringify({ error: { type: 'customer_verification_required' } }), { status: 403 }))
    expect((await POST(ask(good))).status).toBe(503)
    f.mockImplementationOnce(async () => new Response('{}', { status: 500 }))
    expect((await POST(ask(good))).status).toBe(502)
  })
  it('semua model gagal menjadi 502, bukan hasil kosong', async () => {
    f.mockImplementation(async () => reply('bukan json'))
    expect((await POST(ask(good))).status).toBe(502)
  })
  it('kunci Gemini didahulukan kalau ada', async () => {
    process.env.GEMINI_API_KEY = 'g'
    await POST(ask(good))
    expect(f.mock.calls[0]![0]).toContain('generativelanguage.googleapis.com')
  })
  it('Groq: dicoba pertama, pindah model saat jatah habis, tanpa berpikir panjang', async () => {
    process.env.GROQ_API_KEY = 'q'
    f.mockImplementationOnce(async () => new Response('{}', { status: 429 }))
    expect((await POST(ask(good))).status).toBe(200)
    const sent = f.mock.calls.map(([, i]) => JSON.parse(i.body))
    expect(f.mock.calls[0]![0]).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(sent.map((b) => [b.model, b.reasoning_effort])).toEqual([['qwen/qwen3.8-27b', 'none'], ['openai/gpt-oss-120b', 'low']])
    expect(sent[0].max_tokens).toBeLessThan(600)
  })
  it('kunci milik pengguna: tanpa PIN, hanya ke Groq, jatah server tidak tersentuh', async () => {
    process.env.APP_PIN = '482913'
    const key = 'gsk_' + 'a'.repeat(40)
    expect((await POST(ask(good, { 'x-groq-key': key }))).status).toBe(200)
    expect(f.mock.calls[0]![1].headers.authorization).toBe('Bearer ' + key)
    f.mockClear()
    f.mockImplementation(async () => new Response('{}', { status: 401 }))
    expect((await POST(ask(good, { 'x-groq-key': key }))).status).toBe(503)
    expect(f.mock.calls.every(([u]) => u.includes('api.groq.com'))).toBe(true)
    f.mockClear()
    expect((await POST(ask(good, { 'x-groq-key': 'gsk_pendek' }))).status).toBe(401)
    expect(f).not.toHaveBeenCalled()
  })
  it('petunjuk menyebut aksara Tradisional dan sapaan tamu', () => {
    expect(systemPrompt('id', 'zh', 'tamu')).toMatch(/Traditional[\s\S]*您/)
  })
  it('membatasi permintaan beruntun', () => {
    for (let i = 0; i < 3; i++) expect(limited('uji', 3, 1000, 5)).toBe(false)
    expect(limited('uji', 3, 1000, 6)).toBe(true)
    expect(limited('uji', 3, 1000, 1100)).toBe(false)
  })
  it('membaca JSON yang dibungkus markdown', () => expect(parseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 }))
})

describe('/api/photo', () => {
  it('menolak yang bukan gambar', async () => {
    expect((await PHOTO(ask({ image: 'https://contoh.com/a.jpg' }))).status).toBe(400)
    expect((await PHOTO(ask({ image: 'data:text/html;base64,AAAA' }))).status).toBe(400)
  })
  it('Groq: foto hanya ke model yang bisa melihat, dengan jatah token yang muat', async () => {
    process.env.GROQ_API_KEY = 'q'
    f.mockImplementation(async (u: string) => (u.includes('groq') ? new Response('{}', { status: 429 }) : reply({ jenis: 'menu', ringkasan: 'x', items: [], peringatan: [] })))
    expect((await PHOTO(ask({ image: 'data:image/jpeg;base64,AAAA' }))).status).toBe(200)
    const groq = f.mock.calls.filter(([u]) => u.includes('groq')).map(([, i]) => JSON.parse(i.body))
    expect(groq.map((b) => b.model)).toEqual(['qwen/qwen3.8-27b'])
    expect(groq[0].max_tokens).toBe(4800)
  })
  it('menyelamatkan menu yang terpotong', () => {
    const cut = '{"jenis":"menu","ringkasan":"ok","items":[{"zh":"a","pantangan":[]},{"zh":"b","pantangan":["babi"]},{"zh":"c","pan'
    expect(parseJson(cut).items.map((i: { zh: string }) => i.zh)).toEqual(['a', 'b'])
  })
  it('merapikan jawaban model', () => {
    const r = clean({ jenis: 'apa', ringkasan: 'ok', peringatan: 'x', items: [{ zh: '滷肉飯', arti: 'Nasi', harga: -1, pantangan: ['babi?', 'racun'] }, { zh: '' }, null] })
    expect(r).toEqual({ jenis: 'lain', ringkasan: 'ok', peringatan: [], items: [{ zh: '滷肉飯', arti: 'Nasi', harga: null, catatan: '', pantangan: ['babi?'] }] })
    expect(clean({ items: [] })).toBeNull()
  })
})
