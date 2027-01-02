/**
 * Menerjemahkan daftar kalimat dengan model asli, lewat kode aplikasi yang sama, untuk dinilai dengan mata:
 *   MODEL=/folder/model node e2e/kalimat.mjs daftar.txt
 * Tiap baris "id|kalimat" (ke Mandarin), "zh|..." (ke Indonesia), "en|..." (ke Mandarin), atau dengan arah
 * sendiri seperti "en>id|...". Isi folder MODEL sama dengan untuk offline.mjs.
 */
import { readFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const MODEL = process.env.MODEL
if (!MODEL || !process.argv[2]) throw new Error('Pakai: MODEL=/folder/model node e2e/kalimat.mjs daftar.txt')
const conf = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const headers = Object.fromEntries(conf.headers[0].headers.filter((h) => /cross-origin/i.test(h.key)).map((h) => [h.key, h.value]))
const vite = await createServer({ root: new URL('..', import.meta.url).pathname, server: { port: 4733, headers }, logLevel: 'error' })
await vite.listen()
const ctx = await chromium.launchPersistentContext(join(tmpdir(), 'tt-kalimat'), { executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] })
const berkas = new Map()
await ctx.route(/huggingface\.co/, async (r) => {
  const m = r.request().headers().range?.match(/bytes=(\d+)-(\d+)/)
  if (!m) return r.abort()
  const u = r.request().url().split('/')
  const nama = `${u[4]}-${u.at(-1)}`
  if (!berkas.has(nama)) berkas.set(nama, open(join(MODEL, nama)))
  const body = Buffer.alloc(+m[2] - +m[1] + 1)
  await (await berkas.get(nama)).read(body, 0, body.length, +m[1])
  await r.fulfill({ status: 206, body, headers: { 'access-control-allow-origin': '*', 'content-range': `bytes ${m[1]}-${m[2]}/*` } })
})
const p = ctx.pages()[0]
await p.goto('http://localhost:4733/')
await p.evaluate(async () => {
  const k = await import('/src/lib/paket.ts')
  await k.paketDiperiksa
  if (!k.paketSiap('terjemah')) await k.unduhPaket(['terjemah'])
  if (!k.paketSiap('terjemah')) throw new Error('Paket terjemahan belum lengkap: ' + k.statusPaket().pesan)
})
let n = 0
for (const baris of readFileSync(process.argv[2], 'utf8').split('\n')) {
  const [arah, ...sisa] = baris.split('|')
  const text = sisa.join('|').replaceAll('\\n', '\n')
  if (!text) continue
  const [from, to = from === 'id' ? 'zh' : from === 'zh' ? 'id' : 'zh'] = arah.split('>')
  const h = await p.evaluate(async (r) => {
    const mulai = performance.now()
    const t = await (await import('/src/lib/engine.ts')).translate({ ...r, tone: 'umum' })
    const g = await import('/src/lib/ragu.ts')
    return { ...t, ragu: g.kalimatRagu(g.periksaRagu(t)), ms: performance.now() - mulai }
  }, { text, from, to })
  console.log(`${++n} ${text}\n   => ${h.engine === 'frasa' ? '[FRASA] ' : ''}${h.text}${h.ms > 12_000 ? ` (${Math.round(h.ms / 1000)} dtk)` : ''}${h.ragu.map((x) => '\n   ! ' + x).join('')}`)
}
await ctx.close()
await vite.close()
process.exit(0)
