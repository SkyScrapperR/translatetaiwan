/**
 * Uji semua paket offline dengan model sungguhan:
 *   npm run build && MODEL=/folder/model node e2e/offline.mjs
 * MODEL berisi berkas dari src/data/paket.ts dengan nama "<repo>-<berkas>", ditambah rekaman
 * suara-id.wav dan suara-zh.wav untuk menguji mikrofon. Setelah unduhan selesai, server dimatikan
 * dan browser dibuka ulang tanpa internet.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const MODEL = process.env.MODEL
if (!MODEL) throw new Error('Isi MODEL dengan folder berisi model')
process.env.PORT ??= '4517'
const { server } = await import('../scripts/serve.mjs')
const URL_APP = `http://localhost:${process.env.PORT}/`
const SHOTS = new URL('./shots/', import.meta.url).pathname
mkdirSync(SHOTS, { recursive: true })

const profil = mkdtempSync(join(tmpdir(), 'tt-'))
const buka = (suara) => chromium.launchPersistentContext(profil, {
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(suara ? [`--use-file-for-fake-audio-capture=${join(MODEL, suara)}%noloop`] : [])],
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'id-ID', permissions: ['microphone'],
})
let gagal = 0
const cek = (nama, ok, info = '') => {
  console.log(ok ? 'OK   ' : 'GAGAL', nama, info)
  if (!ok) gagal++
}
const masalah = []
const dengar = (h) => {
  h.on('pageerror', (e) => masalah.push('pageerror ' + e.message))
  h.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text()) && masalah.push(m.text()))
}
const tab = (p, nama) => p.locator('nav').getByText(nama, { exact: true }).click()

// --- Dengan internet: memasang paket -----------------------------------------
let potongan = 0
let ctx = await buka()
const berkas = new Map()
await ctx.route(/huggingface\.co/, async (r) => {
  const m = r.request().headers().range?.match(/bytes=(\d+)-(\d+)/)
  if (!m) return r.abort()
  potongan++
  const [a, b] = [+m[1], +m[2]]
  const u = r.request().url().split('/')
  const nama = `${u[4]}-${u.at(-1)}`
  if (!berkas.has(nama)) berkas.set(nama, open(join(MODEL, nama)))
  const body = Buffer.alloc(b - a + 1)
  await (await berkas.get(nama)).read(body, 0, body.length, a)
  if (potongan === 2) body[100] ^= 1 // satu potongan rusak harus ketahuan dan diambil ulang
  await r.fulfill({ status: 206, body, headers: { 'access-control-allow-origin': '*', 'content-range': `bytes ${a}-${b}/*` } }).catch(() => {})
})
await ctx.route(/mymemory|er-api/, (r) => r.abort())
let p = ctx.pages()[0]
dengar(p)
await p.goto(URL_APP)
await p.evaluate(() => navigator.serviceWorker.ready)
cek('halaman terisolasi, jadi bisa memakai beberapa inti prosesor', await p.evaluate(() => crossOriginIsolated))
await p.getByRole('button', { name: /Unduh semua/ }).waitFor()
await p.screenshot({ path: SHOTS + 'offline-1-tawaran.png' })
await p.getByRole('button', { name: /Mikrofon dan foto dulu/ }).click()
await p.getByRole('button', { name: /Unduh semua/ }).waitFor({ timeout: 120_000 })
cek('mikrofon dan foto bisa dipasang duluan', (await p.locator('.isi-paket li[data-siap]').count()) === 2)
await p.getByRole('button', { name: /Unduh semua/ }).click()
await p.waitForFunction(() => document.querySelector('.paket progress')?.value > 5e8, null, { timeout: 120_000 })
await p.screenshot({ path: SHOTS + 'offline-2-unduh.png' })
await p.getByRole('button', { name: 'Jeda dulu' }).click()
await p.getByRole('button', { name: /Lanjutkan/ }).waitFor()
const sebelum = potongan
await p.reload()
await p.getByRole('button', { name: /Lanjutkan/ }).click()
await p.locator('.paket').waitFor({ state: 'detached', timeout: 180_000 })
cek('unduhan dijeda lalu dilanjutkan tanpa mengulang', potongan - sebelum < 50, `${potongan - sebelum} potongan lagi`)
await ctx.close()
for (const f of berkas.values()) await (await f).close()

// --- Internet diputus sungguhan: server mati, browser dibuka ulang ------------
server.close()
server.closeAllConnections()
async function tanpaInternet(suara) {
  ctx = await buka(suara)
  await ctx.setOffline(true)
  p = ctx.pages()[0]
  dengar(p)
  await p.goto(URL_APP)
  await p.locator('.status').waitFor()
}
const riwayat = () => p.evaluate(() => JSON.parse(localStorage.getItem('translatetaiwan')).riwayat[0])

await tanpaInternet('suara-id.wav')
let t = Date.now()
await p.getByRole('button', { name: 'Bicara Indonesia' }).click()
await p.waitForFunction(() => document.querySelector('textarea').value.length > 8, null, { timeout: 30_000 })
await p.screenshot({ path: SHOTS + 'offline-3-bicara.png' })
await p.locator('.hasil').waitFor({ timeout: 90_000 })
let r = await riwayat()
cek('bicara Indonesia, berhenti sendiri, diterjemahkan', /28\.?500/.test(r.source) && /28,?500/.test(r.text), `"${r.source}" => ${r.text} (${Date.now() - t} ms termasuk bicara)`)
await p.locator('.balikan').waitFor({ timeout: 60_000 })
const pastikan = (await p.locator('.hasil .awas, .awas').allInnerTexts()).join(' ')
cek('angka dari mikrofon tanpa internet diminta dipastikan', pastikan.includes('28.500 (dua puluh delapan ribu lima ratus)'), pastikan)
await p.screenshot({ path: SHOTS + 'offline-3-angka.png', fullPage: true })

// Menu serong dan label, digambar di halaman lain supaya tulisannya nyata.
const lukis = await ctx.newPage()
const gambar = async (html, w, h) => {
  await lukis.setViewportSize({ width: w, height: h })
  await lukis.setContent(`<meta charset=utf8><style>body{margin:0;background:#54463a;font:32px 'Noto Sans CJK TC'}.k{margin:50px auto;width:82%;padding:36px;box-sizing:border-box}</style>${html}`)
  return { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: await lukis.screenshot({ type: 'jpeg', quality: 60 }) }
}
const MENU = [['滷肉飯（小）', 35], ['牛肉麵', 150], ['蚵仔煎', 75], ['炒水蓮', 80], ['貢丸湯', 35], ['花生豆花', 50], ['剝皮辣椒雞湯', 120]]
const menu = await gambar(`<div class=k style="background:#f7edd2;transform:perspective(1500px) rotateY(13deg) rotate(-3deg)"><h1 style="text-align:center">阿嬤的小吃店</h1>${MENU.map(([a, b]) => `<div style="display:flex;justify-content:space-between;line-height:1.9"><span>${a}</span><span>${b}</span></div>`).join('')}</div>`, 1000, 900)
await p.bringToFront()
await tab(p, 'Foto')
await p.getByLabel('Babi', { exact: true }).check()
t = Date.now()
await p.locator('input[type=file]').last().setInputFiles(menu)
await p.locator('.bacafoto').waitFor({ timeout: 60_000 })
const baca = Date.now() - t
await p.waitForFunction(() => document.querySelector('.bacafoto') && !document.querySelector('.bacafoto [role=status]'), null, { timeout: 120_000 })
const item = await p.locator('.bacafoto li').evaluateAll((li) => li.map((x) => ({ zh: x.querySelector('.zh').innerText, arti: x.querySelector('.arti')?.innerText, harga: x.querySelector('strong')?.innerText, kena: x.querySelector('.kena')?.innerText })))
cek('foto menu dibaca di HP, harga cocok', MENU.every(([a, b]) => item.some((i) => i.zh.replace(/[() （）]/g, '') === a.replace(/[（）]/g, '') && i.harga === `NT$${b}`)), `${baca} ms, ${item.length} baris`)
cek('tanda babi dan arti masakan', /babi/.test(item.find((i) => i.zh.startsWith('滷肉飯'))?.kena ?? '') && item.every((i) => i.arti), JSON.stringify(item.at(-1)))
await p.evaluate(() => scrollTo(0, 0))
await p.screenshot({ path: SHOTS + 'offline-4-menu.png' })
await p.locator('.bacafoto').scrollIntoViewIfNeeded()
await p.screenshot({ path: SHOTS + 'offline-5-daftar.png' })
// Foto yang sama tapi rebah: HP dimiringkan atau gambar dari LINE tanpa keterangan arah.
const rebah = await lukis.evaluate(async (b64) => {
  const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob())
  const c = Object.assign(document.createElement('canvas'), { width: b.height, height: b.width })
  const x = c.getContext('2d')
  x.translate(0, b.width)
  x.rotate(-Math.PI / 2)
  x.drawImage(b, 0, 0)
  return c.toDataURL('image/jpeg', 0.8).split(',')[1]
}, menu.buffer.toString('base64'))
// Dikirim lewat jalur "Bagikan", persis seperti dari galeri HP.
t = Date.now()
await p.evaluate(async (b64) => {
  const d = new FormData()
  d.set('foto', new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }), 'menu.jpg')
  await fetch('/bagikan', { method: 'POST', body: d })
}, rebah)
await p.goto(URL_APP + '?kiriman=1#foto')
await p.locator('.bacafoto').waitFor({ timeout: 60_000 })
await p.waitForFunction(() => document.querySelector('.bacafoto') && !document.querySelector('.bacafoto [role=status]'), null, { timeout: 120_000 })
const zhRebah = await p.locator('.bacafoto .zh').allInnerTexts()
const arahFoto = await p.locator('.berlapis img').evaluate((i) => i.naturalWidth / i.naturalHeight)
cek('foto rebah yang dibagikan dari galeri ditegakkan dan dibaca', MENU.every(([a]) => zhRebah.some((z) => z.replace(/[() （）]/g, '') === a.replace(/[（）]/g, ''))) && arahFoto > 1, `${Date.now() - t} ms, ${zhRebah.length} baris`)
await p.evaluate(() => scrollTo(0, 0))
await p.screenshot({ path: SHOTS + 'offline-4b-rebah.png' })
const umum = await gambar(`<div class=k style="background:#fff;transform:rotate(1.5deg);line-height:1.6;font-size:28px"><h2 style="text-align:center">員工公告</h2>一、一月十日有團體客人四十五位，請全員於上午七點半前到餐廳集合。<br>二、宿舍晚上十一點後請保持安靜。</div>`, 1000, 560)
await p.bringToFront()
await p.locator('input[type=file]').last().setInputFiles(umum)
await p.waitForFunction(() => document.querySelector('.bacafoto h2')?.innerText === 'Dokumen' && !document.querySelector('.bacafoto [role=status]'), null, { timeout: 120_000 })
const arti = (await p.locator('.bacafoto .arti').allInnerTexts()).join(' | ')
cek('pengumuman kerja disambung dan diartikan', /45|empat puluh lima/.test(arti) && /7[.:]30/.test(arti), arti)
await p.evaluate(() => scrollTo(0, 0))
await p.screenshot({ path: SHOTS + 'offline-6-pengumuman.png' })

// Kalimat ketikan, tiga bahasa.
await tab(p, 'Terjemah')
async function terjemah(teks, dari, ke) {
  await p.getByLabel('Dari bahasa').selectOption(dari)
  await p.getByLabel('Ke bahasa').selectOption(ke)
  await p.locator('textarea').fill(teks)
  const mulai = Date.now()
  await p.getByRole('button', { name: 'Terjemahkan' }).click()
  await p.locator('.hasil, .pesan.salah').first().waitFor({ timeout: 150_000 })
  const ms = Date.now() - mulai
  await p.locator('.balikan').waitFor({ timeout: 60_000 })
  return { hasil: (await riwayat()).text, ms, mesin: await p.locator('.kaki small').innerText() }
}
for (const [teks, dari, ke, harap] of [
  ['Lusa saya libur, boleh tukar shift?', 'id', 'zh', /後天/],
  ['下班以前不要把電源打開。', 'zh', 'id', /pulang kerja.*jangan|jangan.*(sebelum|hingga|sampai)/i],
  ['這個三百五，那個一千二。', 'zh', 'id', /350.*1[.,]?200/],
  ['Where can I catch the bus to Hsinchu?', 'en', 'zh', /新竹/],
]) {
  const h = await terjemah(teks, dari, ke)
  cek(teks, harap.test(h.hasil) && /di HP ini/.test(h.mesin), `=> ${h.hasil} (${h.ms} ms)`)
}

// Istilah sendiri, lalu chat Mandarin yang dibagikan dari LINE.
await p.getByRole('button', { name: 'Pengaturan' }).click()
await p.locator('.istilah input').nth(0).fill('Bu Lin')
await p.locator('.istilah input').nth(1).fill('林姐')
await p.getByRole('button', { name: 'Tambah istilah' }).click()
await p.locator('.istilah li').waitFor()
await p.screenshot({ path: SHOTS + 'offline-6b-istilah.png' })
await p.keyboard.press('Escape')
const lin = await terjemah('Kopernya ditaruh Bu Lin di mana?', 'id', 'zh')
cek('istilah sendiri dipakai', /林姐/.test(lin.hasil), lin.hasil)
await p.evaluate(async () => {
  const d = new FormData()
  d.set('teks', '林姐說明天早上六點半集合，不要遲到。')
  await fetch('/bagikan', { method: 'POST', body: d })
})
await p.goto(URL_APP + '?kiriman=1#terjemah')
await p.locator('.hasil').waitFor({ timeout: 90_000 })
const line = (await riwayat()).text
cek('chat Mandarin dari LINE langsung diartikan, arahnya ditebak sendiri', /Bu Lin/.test(line) && /6[.:]30/.test(line) && /jangan/i.test(line) && !p.url().includes('kiriman'), line)
await p.screenshot({ path: SHOTS + 'offline-6c-line.png' })
await ctx.close()

// Cek HP dengan semua paket, lalu mesin yang tiba-tiba berhenti menjawab.
await tanpaInternet('suara-bising-id2.wav')
await p.locator('.ajak').waitFor()
await p.getByRole('button', { name: 'Cek HP ini' }).click()
t = Date.now()
await p.getByRole('button', { name: 'Mulai cek' }).click()
await p.getByRole('button', { name: 'Cek lagi' }).waitFor({ timeout: 240_000 })
await p.getByRole('button', { name: 'Coba mikrofon' }).click()
await p.locator('.butir li').filter({ hasText: 'Mikrofon' }).waitFor({ timeout: 60_000 })
const butir = await p.evaluate(() => JSON.parse(localStorage.getItem('translatetaiwan')).laporan.butir)
cek('Cek HP: semua kemampuan jalan di browser ini', butir.length === 8 && butir.every((b) => b.hasil === 'baik' || ['simpan', 'suara-hp'].includes(b.kunci)), `${Date.now() - t} ms ` + butir.filter((b) => ['suara', 'foto', 'terjemah', 'mik'].includes(b.kunci)).map((b) => b.ket).join(' | '))
await p.screenshot({ path: SHOTS + 'offline-6d-cekhp.png' })
await p.keyboard.press('Escape')
await terjemah('Ember ini bocor, pakai yang biru.', 'id', 'zh')
await p.evaluate(() => {
  // Satu permintaan ke mesin ditelan, jadi jawabannya tidak pernah datang.
  const asli = Worker.prototype.postMessage
  Worker.prototype.postMessage = function (m, ...a) {
    if (m?.verb === 'wllama.action' && !window.ditelan) return void (window.ditelan = true)
    return asli.call(this, m, ...a)
  }
})
const macet = await terjemah('Selangnya bocor, tolong diganti.', 'id', 'zh')
cek('mesin yang macet dinyalakan ulang sendiri', (await p.evaluate(() => window.ditelan)) && /水管/.test(macet.hasil), `${macet.hasil} (${macet.ms} ms)`)
await ctx.close()

// Dapur bising: kipas dan dentang piring, suara orang 5 sampai 8 dB di atasnya.
for (const [berkasSuara, tombol, harap] of [
  ['suara-bising-id.wav', 'Bicara Indonesia', /28\.?500|dua puluh delapan ribu/i],
  ['suara-bising-id2.wav', 'Bicara Indonesia', /seprai|kamar/i],
  ['suara-bising-zh.wav', 'Bicara Mandarin', /廚房/],
]) {
  await tanpaInternet(berkasSuara)
  await p.getByLabel('Dari bahasa').selectOption(/zh/.test(berkasSuara) ? 'zh' : 'id')
  const mulai = Date.now()
  await p.getByRole('button', { name: new RegExp('^' + tombol) }).click()
  await p.locator('.mic:not(.nyala)').waitFor({ timeout: 60_000 })
  const lama = Date.now() - mulai
  await p.locator('.hasil, .pesan.salah').first().waitFor({ timeout: 60_000 })
  const teks = (await p.locator('.pesan.salah').count()) ? await p.locator('.pesan.salah').first().innerText() : (await riwayat()).source
  cek('mikrofon di tempat bising: ' + berkasSuara, harap.test(teks) && lama < 14_000, `"${teks}" berhenti setelah ${lama} ms`)
  await ctx.close()
}

// Suara Mandarin: latihan ucapan, lalu lawan bicara di tab Ngobrol.
await tanpaInternet('suara-zh.wav')
await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('translatetaiwan'))
  localStorage.setItem('translatetaiwan', JSON.stringify({ ...s, riwayat: [{ source: 'uji', text: '客人要退房了，去檢查一下房間。', from: 'id', to: 'zh', engine: 'paket', at: 1 }] }))
})
await p.reload()
await p.locator('.riwayat button').first().click()
await p.getByRole('button', { name: 'Coba ucapkan' }).click()
await p.locator('.ucap-hasil').waitFor({ timeout: 40_000 })
const nilai = await p.locator('.ucap-hasil').innerText()
cek('latihan ucapan menilai suara Mandarin', +nilai.match(/(\d+)%/)?.[1] >= 90, nilai.split('\n')[0] + ' ' + nilai.split('\n').at(-1))
await p.locator('.ucap').scrollIntoViewIfNeeded()
await p.screenshot({ path: SHOTS + 'offline-7-ucapan.png' })
await ctx.close()
await tanpaInternet('suara-zh.wav')
await tab(p, 'Ngobrol')
await p.getByRole('button', { name: '按一下說中文' }).click()
await p.locator('.sisi.saya .kata p').filter({ hasText: /tamu/i }).waitFor({ timeout: 90_000 })
cek('ngobrol: ucapan Mandarin lawan bicara sampai dalam bahasa Indonesia', true, await p.locator('.sisi.saya .kata p').first().innerText())
await p.screenshot({ path: SHOTS + 'offline-8-ngobrol.png' })
await ctx.close()
await tanpaInternet('suara-id.wav')
await tab(p, 'Ngobrol')
await p.getByRole('button', { name: 'Ketuk lalu bicara' }).click()
await p.getByRole('button', { name: 'Sudah benar, sampaikan' }).waitFor({ timeout: 90_000 })
cek('ngobrol: jumlah uang ditahan sampai dibenarkan', (await p.locator('.sisi.dia .kata').innerText()).includes('翻譯中') && (await p.locator('.sisi.saya').innerText()).includes('28.500 (dua'), '')
await p.screenshot({ path: SHOTS + 'offline-9-angka.png' })
await p.getByRole('button', { name: 'Sudah benar, sampaikan' }).click()
await p.locator('.sisi.dia').getByText(/28,?500/).waitFor()

cek('tidak ada error di konsol', masalah.length === 0, masalah.join(' | '))
await ctx.close()
rmSync(profil, { recursive: true, force: true })
console.log(gagal ? `${gagal} gagal` : 'semua lolos')
process.exit(gagal ? 1 : 0)
