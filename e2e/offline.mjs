/**
 * Uji paket offline dengan model sungguhan:
 *   npm run build && MODEL=/lokasi/Hy-MT3-1.8B.i1-Q4_K_S.gguf node e2e/offline.mjs
 * Unduhan dilayani dari file lokal, setelah itu internet benar-benar diputus.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const MODEL = process.env.MODEL
if (!MODEL) throw new Error('Isi MODEL dengan lokasi file .gguf')
process.env.PORT ??= '4517'
const { server } = await import('../scripts/serve.mjs')
const URL_APP = `http://localhost:${process.env.PORT}/`
const SHOTS = new URL('./shots/', import.meta.url).pathname
mkdirSync(SHOTS, { recursive: true })

const model = await open(MODEL)
const profil = mkdtempSync(join(tmpdir(), 'tt-'))
const buka = () => chromium.launchPersistentContext(profil, {
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'id-ID',
})
let gagal = 0
const cek = (nama, ok, info = '') => {
  console.log(ok ? 'OK   ' : 'GAGAL', nama, info)
  if (!ok) gagal++
}

const masalah = []
let potongan = 0
let rusak = true
let ctx = await buka()
const pasang = async (c) => {
  await c.route(/huggingface\.co/, async (r) => {
    const m = r.request().headers().range?.match(/bytes=(\d+)-(\d+)/)
    if (!m) return r.abort()
    potongan++
    const [a, b] = [+m[1], +m[2]]
    const body = Buffer.alloc(b - a + 1)
    await model.read(body, 0, body.length, a)
    if (rusak && potongan === 2) body[100] ^= 1 // satu potongan rusak harus ketahuan dan diambil ulang
    await r.fulfill({ status: 206, body, headers: { 'access-control-allow-origin': '*', 'content-range': `bytes ${a}-${b}/*` } }).catch(() => {})
  })
  // Tidak ada kunci AI dan tidak ada mesin cadangan di uji ini.
  await c.route(/mymemory|er-api/, (r) => r.abort())
}
await pasang(ctx)
let p = ctx.pages()[0]
const dengar = (h) => {
  h.on('pageerror', (e) => masalah.push('pageerror ' + e.message))
  h.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text()) && masalah.push(m.text()))
}
dengar(p)
await p.goto(URL_APP)
await p.evaluate(() => navigator.serviceWorker.ready)
cek('halaman terisolasi, jadi bisa memakai beberapa inti prosesor', await p.evaluate(() => crossOriginIsolated))
await p.screenshot({ path: SHOTS + 'offline-1-tawaran.png' })
await p.getByRole('button', { name: 'Unduh paket offline' }).click()
await p.waitForFunction(() => document.querySelector('.paket progress')?.value > 2e8, null, { timeout: 120_000 })
await p.screenshot({ path: SHOTS + 'offline-2-unduh.png' })
await p.getByRole('button', { name: 'Jeda dulu' }).click()
await p.getByRole('button', { name: 'Lanjutkan unduhan' }).waitFor()
const teks = await p.locator('.paket p').innerText()
cek('unduhan bisa dijeda', /sudah tersimpan/.test(teks), teks)
const sebelum = potongan
await p.reload()
await p.getByRole('button', { name: 'Lanjutkan unduhan' }).click()
await p.locator('.paket').waitFor({ state: 'detached', timeout: 180_000 })
cek('dilanjutkan tanpa mengulang dari awal', potongan - sebelum < 60, `${potongan - sebelum} potongan lagi`)
rusak = false

// Putus internet sungguhan: server dimatikan, browser dibuka ulang.
await ctx.close()
server.close()
server.closeAllConnections()
ctx = await buka()
await ctx.route(/^https?:/, (r) => r.continue())
await ctx.setOffline(true)
p = ctx.pages()[0]
dengar(p)
await p.goto(URL_APP)
await p.locator('.status').waitFor()

async function terjemah(teks, dari, ke) {
  await p.getByLabel('Dari bahasa').selectOption(dari)
  await p.getByLabel('Ke bahasa').selectOption(ke)
  await p.locator('textarea').fill(teks)
  const t = Date.now()
  await p.getByRole('button', { name: 'Terjemahkan' }).click()
  await p.locator('.hasil, .pesan.salah').first().waitFor({ timeout: 90_000 })
  const ms = Date.now() - t
  // Terjemahan balik ditunggu supaya waktu kalimat berikutnya terukur sendiri, seperti pemakaian biasa.
  await p.locator('.balikan').waitFor({ timeout: 60_000 })
  const balik = (await p.locator('.balikan').innerText()).split('\n').pop()
  const mesin = await p.locator('.kaki small').innerText().catch(() => '')
  const hasil = await p.evaluate(() => JSON.parse(localStorage.getItem('translatetaiwan')).riwayat[0]?.text)
  return { hasil, mesin, ms, balik, awas: await p.locator('.pesan').allInnerTexts() }
}
const DAFTAR = [
  ['Lusa saya libur, boleh tukar shift?', 'id', 'zh', /後天/],
  ['Gaji saya 28.500, kenapa saya cuma menerima 25.000?', 'id', 'zh', /28[,.]?500.*25[,.]?000/],
  ['aku gak enak badan, boleh izin pulang duluan gak?', 'id', 'zh', /不(太)?舒服/],
  ['Bus ke Zhudong jam berapa?', 'id', 'zh', /竹東/],
  ['HP saya hilang di kereta.', 'id', 'zh', /手機/],
  ['下班以前不要把電源打開。', 'zh', 'id', /pulang kerja.*jangan|jangan.*(sebelum|hingga|sampai)/i],
  ['明天早上六點半集合，後天你休假。', 'zh', 'id', /(6[.:]30|setengah tujuh).*lusa/i],
  ['這個三百五，那個一千二。', 'zh', 'id', /350.*1[.,]?200/],
  ['薪水會扣勞保跟健保。', 'zh', 'id', /gaji.*(laobao|tenaga kerja).*(jianbao|kesehatan)/i],
  ['自助餐的菜快沒了，麻煩補一下。', 'zh', 'id', /habis.*isi/i],
  ['Where can I catch the bus to Hsinchu?', 'en', 'zh', /新竹/],
  ['請問洗手間在哪裡，可以帶我去嗎？', 'zh', 'en', /(restroom|toilet|bathroom)/i],
]
for (const [i, [teks, dari, ke, harap]] of DAFTAR.entries()) {
  const r = await terjemah(teks, dari, ke)
  cek(teks, harap.test(r.hasil ?? '') && /di HP ini/.test(r.mesin), `=> ${r.hasil} (${r.ms} ms, balik: ${r.balik})${r.awas.length ? ' AWAS ' + r.awas.join(' ') : ''}`)
  if (i === 0) {
    await p.evaluate(() => scrollTo(0, 0))
    await p.screenshot({ path: SHOTS + 'offline-3-hasil.png', fullPage: true })
  }
}

// Membatalkan di tengah jalan lalu langsung menerjemahkan yang lain.
await p.getByLabel('Dari bahasa').selectOption('id')
await p.locator('textarea').fill('Halo Bos. Hari ini saya sudah membersihkan kamar 201 sampai 205. Kamar 203 lampunya mati, jadi perlu diganti. Besok saya libur ya, lusa masuk lagi jam 7 pagi.')
await p.getByRole('button', { name: 'Terjemahkan' }).click()
await p.locator('.sementara').waitFor({ timeout: 60_000 })
await p.screenshot({ path: SHOTS + 'offline-4-mengetik.png' })
await p.getByRole('button', { name: 'Batalkan' }).click()
const r = await terjemah('Saya alergi udang, tolong jangan dicampur ya', 'id', 'zh')
cek('batal lalu lanjut kalimat lain', /蝦/.test(r.hasil), `=> ${r.hasil} (${r.ms} ms)`)

await p.getByRole('button', { name: 'Pengaturan' }).click()
await p.screenshot({ path: SHOTS + 'offline-5-pengaturan.png' })
cek('tidak ada error di konsol', masalah.length === 0, masalah.join(' | '))
await ctx.close()
await model.close()
rmSync(profil, { recursive: true, force: true })
console.log(gagal ? `${gagal} gagal` : 'semua lolos')
process.exit(gagal ? 1 : 0)
