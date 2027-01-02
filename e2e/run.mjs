/** Uji alur nyata di Chrome: `npm run build && npm run e2e`. CHROME bisa menunjuk lokasi browser. */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright-core'
import { mockAi } from './mock-ai.mjs'

Object.assign(process.env, { AI_GATEWAY_API_KEY: 'uji', AI_GATEWAY_BASE_URL: 'http://127.0.0.1:4411', GROQ_BASE_URL: 'http://127.0.0.1:4411', PORT: '4410' })
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const ai = await mockAi(4411)
const { server } = await import('../scripts/serve.mjs')
const URL_ = 'http://localhost:4410/'
const executablePath = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync)
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] })
const problems = []

async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'id-ID', ...opts })
  await ctx.route(/mymemory|er-api/, (r) =>
    r.request().url().includes('er-api')
      ? r.fulfill({ json: { rates: { IDR: 557.6 }, time_last_update_unix: 1798761751 }, headers: { 'access-control-allow-origin': '*' } })
      : r.fulfill({ json: { responseStatus: 429, responseData: { translatedText: 'MYMEMORY WARNING' } }, headers: { 'access-control-allow-origin': '*' } }),
  )
  // Mikrofon dan suara tiruan: yang diuji adalah alurnya, bukan perangkat kerasnya.
  await ctx.addInitScript(() => {
    window.diucapkan = []
    window.ucapan = { 'id-ID': 'Nasinya masih ada? Saya mau dua porsi', 'zh-TW': '明天下午兩點會有五十個客人來，你可以早點來幫忙嗎？' }
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() {
        setTimeout(() => {
          const r = [{ transcript: window.ucapan[this.lang] }]
          r.isFinal = true
          this.onresult({ results: [r] })
          setTimeout(() => this.onend(), 50)
        }, 50)
      }
      stop() {}
      abort() {}
    }
    const s = window.speechSynthesis
    s.speak = (u) => {
      if (u.text.trim()) window.diucapkan.push([u.lang, u.text])
      setTimeout(() => (u.onstart?.(), u.onend?.()), 5)
    }
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('console', (m) => m.type() === 'error' && !/ERR_INTERNET|Failed to load resource/.test(m.text()) && problems.push(m.text()))
  await p.goto(URL_)
  return { ctx, p }
}
const tab = (p, nama) => p.locator('nav').getByText(nama, { exact: true }).click()
let n = 0
async function uji(nama, fn) {
  await fn()
  console.log(`ok ${++n} ${nama}`)
}

// Pemakaian yang tidak rapi: jari cepat, pindah layar di tengah, data rusak, dan dua jendela sekaligus.
await uji('mikrofon menyala lalu Terjemahkan ditekan: hasilnya satu, mengetik mematikan mikrofon', async () => {
  const s = await open()
  await s.p.evaluate(() => {
    window.berhenti = 0
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() {
        setTimeout(() => {
          const r = [{ transcript: 'Nasinya masih ada? Saya mau dua porsi' }]
          this.onresult({ results: [r] })
        }, 20)
      }
      stop() {
        setTimeout(() => this.onend(), 30)
      }
      abort() {
        window.berhenti++
      }
    }
  })
  await s.p.getByRole('button', { name: 'Bicara Indonesia' }).click()
  await s.p.waitForFunction(() => document.querySelector('textarea').value.startsWith('Nasinya'))
  await s.p.getByRole('button', { name: 'Terjemahkan' }).click()
  await s.p.locator('.hasil').waitFor()
  await s.p.waitForTimeout(300)
  assert.equal(await s.p.evaluate(() => JSON.parse(localStorage.translatetaiwan).riwayat.length), 1)
  assert.equal(await s.p.locator('.mic.nyala').count(), 0)
  await s.p.getByRole('button', { name: 'Bicara Indonesia' }).click()
  await s.p.fill('textarea', 'aku ketik saja')
  assert.equal(await s.p.evaluate(() => window.berhenti), 1)
  assert.equal(await s.p.locator('.mic.nyala').count(), 0)
  assert.equal(await s.p.inputValue('textarea'), 'aku ketik saja')
  await s.ctx.close()
})

await uji('pindah tab di tengah terjemahan: hasilnya tetap ada, yang ditinggal tidak bersuara', async () => {
  const s = await open()
  await s.ctx.route('**/api/translate', async (r) => {
    await new Promise((ok) => setTimeout(ok, 700))
    await r.continue()
  })
  await s.p.fill('textarea', 'Nasinya masih ada? Saya mau dua porsi')
  await s.p.keyboard.press('Enter')
  await tab(s.p, 'Frasa')
  await s.p.waitForTimeout(1200)
  await tab(s.p, 'Terjemah')
  await s.p.locator('.hasil').waitFor({ timeout: 1000 })
  // Terjemahkan ditekan tiga kali cepat tetap satu hasil.
  await s.p.fill('textarea', 'besok shuttle jam 8.50 ya')
  for (let i = 0; i < 3; i++) await s.p.keyboard.press('Enter')
  await s.p.locator('.hasil').waitFor()
  assert.equal(await s.p.evaluate(() => JSON.parse(localStorage.translatetaiwan).riwayat.length), 2)
  await tab(s.p, 'Ngobrol')
  await s.p.getByRole('button', { name: 'Ketuk lalu bicara' }).click()
  await s.p.locator('.sisi.saya .kata').waitFor()
  await tab(s.p, 'Saku')
  await s.p.waitForTimeout(1200)
  assert.deepEqual(await s.p.evaluate(() => window.diucapkan), [])
  await tab(s.p, 'Ngobrol')
  await s.p.locator('.sisi.dia').getByText('請問還有飯嗎').waitFor()
  await s.ctx.close()
})

await uji('ngobrol: layar tetap menyala, kalimat yang gagal bisa diulang', async () => {
  const s = await open()
  await s.p.evaluate(() => {
    window.layar = 0
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => (window.layar++, { released: false, release: async () => void window.layar-- }) } })
  })
  let mati = true
  await s.ctx.route('**/api/translate', (r) => (mati ? r.abort() : r.continue()))
  await tab(s.p, 'Ngobrol')
  await s.p.waitForFunction(() => window.layar === 1)
  await s.p.getByRole('button', { name: 'Ketuk lalu bicara' }).click()
  await s.p.getByRole('button', { name: 'Coba lagi' }).waitFor()
  mati = false
  await s.p.getByRole('button', { name: 'Coba lagi' }).click()
  await s.p.locator('.sisi.dia').getByText('請問還有飯嗎').waitFor()
  assert.equal(await s.p.locator('.sisi.saya .kata').count(), 1)
  await tab(s.p, 'Saku')
  await s.p.waitForFunction(() => window.layar === 0)
  await s.ctx.close()
})

await uji('data tersimpan rusak tetap bisa dibuka, dua jendela tidak saling menimpa', async () => {
  const s = await open()
  await s.p.evaluate(() => localStorage.setItem('translatetaiwan', JSON.stringify({ riwayat: 'rusak', simpanan: [null, 3], kartu: 9, pantangan: null, istilah: [1] })))
  await s.p.reload()
  for (const t of ['Terjemah', 'Ngobrol', 'Foto', 'Frasa', 'Saku']) await tab(s.p, t)
  assert.equal(await s.p.getByText('Layar ini gagal dibuka').count(), 0)
  await s.p.evaluate(() => localStorage.setItem('translatetaiwan', '{rusak'))
  await s.p.reload()
  await tab(s.p, 'Terjemah')
  const q = await s.ctx.newPage()
  await q.goto(URL_)
  await q.fill('textarea', 'gak makan babi')
  await q.keyboard.press('Enter')
  await q.locator('.hasil').waitFor()
  await s.p.fill('textarea', 'terima kasih')
  await s.p.keyboard.press('Enter')
  await s.p.locator('.hasil').waitFor()
  assert.equal(await s.p.evaluate(() => JSON.parse(localStorage.translatetaiwan).riwayat.length), 2)
  await s.ctx.close()
})

await uji('penyimpanan penuh: pengaturan tetap tercatat', async () => {
  const s = await open()
  await s.p.evaluate(() => {
    const t = (i) => ({ source: 'kalimat ' + i, text: '字'.repeat(4000), from: 'id', to: 'zh', engine: 'paket', at: i })
    localStorage.setItem('translatetaiwan', JSON.stringify({ riwayat: Array.from({ length: 200 }, (_, i) => t(i)) }))
    let n = 0
    try {
      for (; ; n++) localStorage.setItem('isi' + n, 'x'.repeat(100_000))
    } catch {
      /* sudah penuh */
    }
  })
  await s.p.reload()
  await s.p.fill('textarea', 'makasih ya ' + 'kak')
  await s.p.keyboard.press('Enter')
  await s.p.locator('.hasil').waitFor()
  for (let i = 0; i < 3; i++) await s.p.evaluate(() => localStorage.setItem('isi0', 'x'.repeat(100_000)))
  await tab(s.p, 'Ngobrol')
  await s.p.getByRole('button', { name: 'Suara' }).click()
  assert.equal(await s.p.evaluate(() => JSON.parse(localStorage.translatetaiwan).suaraOtomatis), false)
  await s.ctx.close()
})

await uji('data seluler: unduhan besar ditanyakan dulu, Wi-Fi putus membuatnya dijeda', async () => {
  const s = await open()
  await s.ctx.addInitScript(() => {
    const c = Object.assign(new EventTarget(), { type: 'cellular', effectiveType: '4g' })
    Object.defineProperty(navigator, 'connection', { value: c })
  })
  await s.ctx.route(/huggingface/, () => {})
  await s.p.reload()
  await s.p.getByRole('button', { name: /^Unduh/ }).first().click()
  await s.p.getByText('sedang memakai data seluler').waitFor()
  await s.p.screenshot({ path: 'e2e/shots/seluler.png' })
  assert.equal(await s.p.getByRole('button', { name: 'Jeda dulu' }).count(), 0)
  await s.p.getByRole('button', { name: 'Tunggu Wi-Fi saja' }).click()
  await s.p.evaluate(() => (navigator.connection.type = 'wifi'))
  await s.p.getByRole('button', { name: /^Unduh/ }).first().click()
  await s.p.getByRole('button', { name: 'Jeda dulu' }).waitFor()
  await s.p.evaluate(() => {
    navigator.connection.type = 'cellular'
    navigator.connection.dispatchEvent(new Event('change'))
  })
  await s.p.getByText('pindah ke data seluler').waitFor()
  await s.p.evaluate(() => {
    navigator.connection.type = 'wifi'
    navigator.connection.dispatchEvent(new Event('change'))
  })
  await s.p.getByRole('button', { name: 'Jeda dulu' }).click()
  await s.p.evaluate(() => navigator.connection.dispatchEvent(new Event('change')))
  await s.p.waitForTimeout(300)
  assert.equal(await s.p.getByRole('button', { name: 'Jeda dulu' }).count(), 0, 'yang dijeda sendiri tidak boleh jalan lagi')
  await s.ctx.close()
})

const { ctx, p } = await open()

await uji('menerjemahkan dengan AI, menampilkan arti balik dan cara baca', async () => {
  await p.fill('textarea', 'Nasinya masih ada? Saya mau dua porsi')
  await p.getByRole('button', { name: 'Terjemahkan' }).click()
  await p.waitForSelector('.hasil')
  await p.waitForSelector('.bunyi')
  const t = await p.locator('.hasil').innerText()
  assert.match(t, /Apakah masih ada nasi/)
  assert.equal(await p.locator('.hasil .papan .bunyi').first().innerText(), 'ching')
  await p.getByRole('button', { name: 'Dengar' }).click()
  assert.deepEqual(await p.evaluate(() => window.diucapkan.at(-1)), ['zh-TW', '請問還有飯嗎？我想要兩份。'])
})

await uji('memperingatkan angka yang hilang', async () => {
  await p.fill('textarea', 'besok shuttle jam 8.50 ya')
  await p.keyboard.press('Enter')
  await p.waitForSelector('.pesan.awas')
  assert.match(await p.locator('.pesan.awas').innerText(), /Angka 50/)
})

await uji('gaji dengan titik ribuan tidak memicu peringatan palsu', async () => {
  await p.fill('textarea', 'Gaji saya 28.500 kenapa cuma masuk 25.000?')
  await p.keyboard.press('Enter')
  await p.waitForSelector('.hasil')
  assert.equal(await p.locator('.pesan.awas').count(), 0)
})

await uji('bicara lewat mikrofon, lalu giliran lawan bicara', async () => {
  await p.getByRole('button', { name: 'Kosongkan teks' }).click()
  await p.getByRole('button', { name: 'Bicara Indonesia' }).click()
  await p.getByText('Giliran dia menjawab').click()
  await p.waitForFunction(() => document.querySelector('.hasil .besar')?.textContent?.startsWith('Besok jam dua'))
  assert.equal(await p.getByLabel('Dari bahasa').inputValue(), 'zh')
})

await uji('saran frasa muncul saat mengetik, tanpa AI', async () => {
  await p.getByLabel('Dari bahasa').selectOption('id')
  await p.fill('textarea', 'gak pedes')
  await p.locator('.saran').getByText('不要辣').click()
  assert.match(await p.locator('.hasil').innerText(), /Frasa siap pakai/)
})

await uji('layar penuh bisa dibalik dan ditutup dengan Escape', async () => {
  await p.getByRole('button', { name: 'Tunjukkan' }).click()
  await p.getByRole('button', { name: 'Balik layar' }).click()
  assert.ok(await p.locator('.tunjuk-isi.balik').count())
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.tunjuk').count(), 0)
})

await uji('ngobrol dua arah dan hasilnya diucapkan', async () => {
  await tab(p, 'Ngobrol')
  await p.getByRole('button', { name: 'Ketuk lalu bicara' }).click()
  await p.locator('.sisi.dia').getByText('請問還有飯嗎').waitFor()
  await p.getByRole('button', { name: '按一下說中文' }).click()
  await p.locator('.sisi.saya').getByText('Besok jam dua siang').waitFor()
  assert.equal((await p.evaluate(() => window.diucapkan.at(-1)))[0], 'id-ID')
  const box = await p.locator('.sisi.saya .mic-lebar').boundingBox()
  const nav = await p.locator('nav').boundingBox()
  assert.ok(box.y + box.height <= nav.y, 'tombol mikrofon tidak boleh tertutup menu bawah')
})

await uji('foto menu: pantangan, pilih, kartu pesanan', async () => {
  await tab(p, 'Foto')
  await p.locator('input[type=file]').nth(1).setInputFiles('public/icon-512.png')
  await p.waitForSelector('.bacafoto')
  assert.equal(await p.locator('.kena').count(), 0)
  await p.getByLabel('Babi', { exact: true }).check()
  assert.deepEqual(await p.locator('.kena').allInnerTexts(), ['Ada babi', 'Mungkin ada babi'])
  const plus = p.getByRole('button', { name: 'Tambah Telur orak-arik tomat' })
  await plus.evaluate((e) => e.scrollIntoView())
  await plus.click()
  await plus.click()
  assert.match(await p.locator('.pesanan').innerText(), /2 porsi NT\$160/)
  await p.getByText('Bawa pulang').click()
  await p.getByRole('button', { name: 'Tunjukkan pesanan' }).click()
  const order = await p.locator('.tunjuk .sr').textContent()
  assert.equal(order, '你好，我要點餐，外帶：\n番茄炒蛋 × 2\n我不吃豬肉，如果有請告訴我。\n謝謝！')
  await p.locator('.tunjuk').getByText('Tutup').click()
})

await uji('frasa: cari, buka, simpan', async () => {
  await tab(p, 'Frasa')
  await p.getByLabel('Cari frasa').fill('lembur')
  assert.ok((await p.locator('.daftar li').count()) >= 3)
  await p.locator('.daftar').getByText('加班費怎麼算？').click()
  await p.getByRole('button', { name: 'Simpan' }).click()
  await p.getByRole('button', { name: 'Tutup' }).click()
  await p.getByLabel('Cari frasa').fill('')
  await p.getByText('Simpananku').first().click()
  await p.locator('.daftar').getByText('加班費怎麼算？').waitFor()
})

await uji('latihan: kartu dari simpanan dulu, nilai ucapan, hasil diingat', async () => {
  await p.getByRole('button', { name: /Latihan 10 kalimat/ }).click()
  await p.locator('.soal').waitFor()
  await p.getByRole('button', { name: 'Lihat jawabannya' }).click()
  await p.locator('.latihan .papan').getByText('加班費怎麼算？').waitFor({ state: 'attached' })
  await p.evaluate(() => (window.ucapan['zh-TW'] = '加班費怎麼散'))
  await p.getByRole('button', { name: 'Coba ucapkan' }).click()
  await p.locator('.ucap-hasil').getByText('HP mendengar').waitFor()
  assert.equal(await p.locator('.ucap-hasil .n-pas').count(), 5)
  await p.screenshot({ path: 'e2e/shots/latihan.png' })
  await p.getByRole('button', { name: 'Belum hafal' }).click()
  for (let i = 0; i < 10; i++) {
    await p.getByRole('button', { name: 'Lihat jawabannya' }).click()
    await p.getByRole('button', { name: 'Hafal', exact: true }).click()
  }
  await p.getByText('9 dari 10 langsung hafal').waitFor()
  await p.locator('.latihan').getByRole('button', { name: 'Tutup' }).last().click()
  const l = await p.evaluate(() => JSON.parse(localStorage.getItem('translatetaiwan')).latihan)
  assert.equal(Object.keys(l).length, 10)
  assert.equal(l['加班費怎麼算？'].tingkat, 0)
})

await uji('saku: kurs, tahun Minguo, kartu alamat sendiri', async () => {
  await tab(p, 'Saku')
  await p.getByText('Rp83.640').waitFor()
  await p.getByLabel('Tanggal di kemasan').fill('116.03.25')
  await p.getByText('25 Maret 2027', { exact: true }).waitFor()
  await p.getByRole('button', { name: 'Tambah kartu' }).click()
  await p.getByLabel('Nama untuk kamu sendiri').fill('Rumah teman')
  await p.getByLabel('Nama tempat dalam Mandarin').fill('朋友家')
  await p.getByLabel('Alamat dalam Mandarin').fill('新竹市東區光復路1號')
  await p.getByRole('button', { name: 'Simpan kartu' }).click()
  await p.getByText('Rumah teman').click()
  assert.match(await p.locator('.tunjuk .sr').textContent(), /請載我到：\n朋友家/)
  await p.keyboard.press('Escape')
  assert.equal(await p.getByRole('link', { name: /1955/ }).getAttribute('href'), 'tel:1955')
})

await uji('tanpa internet: aplikasi terbuka lagi, frasa dan simpanan tetap ada', async () => {
  await p.evaluate(() => navigator.serviceWorker.ready)
  await p.waitForFunction(async () => (await caches.keys()).length === 1)
  await ctx.setOffline(true)
  await p.goto(URL_ + '#terjemah')
  await p.reload()
  await p.locator('.status').getByText('Offline').waitFor()
  await p.fill('textarea', 'Ini cara pakainya bagaimana?')
  await p.keyboard.press('Enter')
  await p.waitForSelector('.hasil .bunyi')
  assert.match(await p.locator('.hasil .sr').first().textContent(), /這個要怎麼用/)
  await p.fill('textarea', 'kalimat yang belum pernah dipakai sama sekali')
  await p.keyboard.press('Enter')
  assert.match(await p.locator('.pesan.salah').innerText(), /Tidak ada internet/)
  assert.ok(await p.evaluate(() => document.fonts.check('16px Overpass')))
  await ctx.setOffline(false)
})
await ctx.close()

await uji('tidak ada yang keluar layar dari 320 sampai 1280 px', async () => {
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    const s = await open({ viewport: { width, height: 740 }, isMobile: width < 700 })
    await s.p.fill('textarea', 'Gaji saya 28.500 kenapa cuma masuk 25.000?')
    await s.p.keyboard.press('Enter')
    await s.p.waitForSelector('.hasil')
    for (const t of ['Terjemah', 'Ngobrol', 'Foto', 'Frasa', 'Saku']) {
      await tab(s.p, t)
      await s.p.waitForTimeout(120)
      const over = (await s.p.evaluate(() => document.documentElement.scrollWidth)) - width
      assert.ok(over <= 0, `${t} ${width}px lebih ${over}px`)
    }
    await s.ctx.close()
  }
})

await uji('aksesibilitas WCAG 2.1 AA di semua layar, terang dan gelap', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const s = await open({ colorScheme })
    const check = async (di) => {
      await s.p.waitForTimeout(150)
      await s.p.evaluate(axe)
      const r = await s.p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }))
      assert.deepEqual(r.violations.map((v) => `${di} ${colorScheme}: ${v.id} ${v.nodes[0].target} ${v.nodes[0].failureSummary}`), [])
    }
    await s.p.evaluate(() => {})
    await check('kosong')
    await s.p.fill('textarea', 'besok shuttle jam 8.50 ya')
    await s.p.keyboard.press('Enter')
    await s.p.waitForSelector('.hasil')
    await check('hasil')
    await s.p.getByRole('button', { name: 'Tunjukkan' }).click()
    await check('tunjukkan')
    await s.p.keyboard.press('Escape')
    await tab(s.p, 'Ngobrol')
    await s.p.getByRole('button', { name: 'Ketuk lalu bicara' }).click()
    await s.p.locator('.sisi.dia').getByText('請問還有飯嗎').waitFor()
    await check('ngobrol')
    await tab(s.p, 'Foto')
    await s.p.getByLabel('Babi', { exact: true }).check()
    await s.p.locator('input[type=file]').nth(1).setInputFiles('public/icon-512.png')
    await s.p.waitForSelector('.bacafoto')
    await check('foto')
    await tab(s.p, 'Frasa')
    await check('frasa')
    await s.p.getByRole('button', { name: /Latihan 10 kalimat/ }).click()
    await check('latihan soal')
    await s.p.getByRole('button', { name: 'Lihat jawabannya' }).click()
    await s.p.getByRole('button', { name: 'Coba ucapkan' }).click()
    await s.p.waitForSelector('.ucap-hasil')
    await check('latihan nilai')
    await s.p.keyboard.press('Escape')
    await s.p.locator('.daftar li button').first().click()
    await check('lembar frasa')
    await s.p.keyboard.press('Escape')
    await tab(s.p, 'Saku')
    await check('saku')
    await s.p.getByRole('button', { name: 'Pengaturan' }).click()
    await check('pengaturan')
    await s.p.getByRole('button', { name: 'Mulai cek' }).click()
    await s.p.getByRole('button', { name: 'Cek lagi' }).waitFor({ timeout: 60_000 })
    await check('cek HP')
    await s.ctx.close()
  }
})

await uji('tempel dan bagikan dari aplikasi lain, arah bahasa ditebak sendiri', async () => {
  const s = await open({ permissions: ['clipboard-read', 'clipboard-write'] })
  const pesan = '明天下午兩點會有五十個客人來，你可以早點來幫忙嗎？'
  await s.p.evaluate(() => navigator.serviceWorker.ready)
  await s.p.evaluate((t) => navigator.clipboard.writeText(t), pesan)
  await s.p.getByRole('button', { name: 'Tempel' }).click()
  await s.p.locator('.hasil').getByText('lima puluh tamu').waitFor()
  assert.equal(await s.p.getByLabel('Dari bahasa').inputValue(), 'zh')

  const bagikan = (isi) => s.p.evaluate(async (o) => {
    const d = new FormData()
    for (const [k, v] of Object.entries(o)) d.set(k, k === 'foto' ? new Blob([new Uint8Array(v)], { type: 'image/png' }) : v)
    return (await fetch('/bagikan', { method: 'POST', body: d })).status
  }, isi)
  await s.p.reload()
  await s.p.waitForFunction(() => navigator.serviceWorker.controller)
  assert.equal(await bagikan({ teks: pesan + ' https://line.me/x' }), 200)
  await s.p.goto(URL_ + '?kiriman=1#terjemah')
  await s.p.locator('.hasil').waitFor()
  assert.equal(await s.p.locator('textarea').inputValue(), pesan)
  assert.ok(!s.p.url().includes('kiriman'))
  await bagikan({ foto: [...readFileSync('public/icon-512.png')] })
  await s.p.goto(URL_ + '?kiriman=1#foto')
  await s.p.locator('.bacafoto').waitFor()
  await s.p.goto(URL_ + '?kiriman=1#terjemah')
  await s.p.waitForTimeout(300)
  assert.equal(await s.p.locator('textarea').inputValue(), '')
  await s.ctx.close()
})

await uji('HP tanpa suara Mandarin: suara aplikasi yang bicara, juga tanpa internet', async () => {
  const s = await open()
  await s.ctx.addInitScript(() => {
    window.diputar = []
    const asli = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) {
      const x = this.buffer.getChannelData(0)
      window.diputar.push({ detik: this.buffer.duration, kuat: Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length) })
      return asli.apply(this, a)
    }
    window.speechSynthesis.speak = (u) => u.text.trim() && window.diucapkan.push([u.lang, u.text])
  })
  await s.p.reload()
  await s.p.evaluate(() => navigator.serviceWorker.ready)
  await s.p.reload()
  await s.ctx.setOffline(true)
  await s.p.fill('textarea', 'Jangan pedas')
  await s.p.keyboard.press('Enter')
  await s.p.getByRole('button', { name: 'Dengar' }).click()
  await s.p.waitForFunction(() => window.diputar.length === 1)
  const [a] = await s.p.evaluate(() => window.diputar)
  assert.ok(a.detik > 0.4 && a.detik < 2 && a.kuat > 0.02, JSON.stringify(a))
  // Sekali suara HP ketahuan diam, ketukan berikutnya langsung memakai suara aplikasi.
  const coba = await s.p.evaluate(() => window.diucapkan.length)
  await s.p.getByRole('button', { name: 'Pelan' }).click()
  await s.p.waitForFunction(() => window.diputar.length === 2)
  const b = (await s.p.evaluate(() => window.diputar))[1]
  assert.ok(b.detik > a.detik * 1.2)
  assert.equal(await s.p.evaluate(() => window.diucapkan.length), coba)
  assert.equal(await s.p.locator('.pesan.salah').count(), 0)
  await s.ctx.close()
})

await uji('ngobrol: kalimat yang mencurigakan ditahan, maksud dia bisa dipastikan', async () => {
  const s = await open()
  await tab(s.p, 'Ngobrol')
  const ketik = async (teks) => {
    await s.p.locator('.sisi.saya').getByRole('button', { name: 'Ketik' }).click()
    await s.p.locator('.sisi.saya input').fill(teks)
    await s.p.keyboard.press('Enter')
  }
  // Mesin tiruan menjawab "jam delapan" untuk jam 8.50, jadi menitnya hilang.
  await ketik('besok shuttle jam 8.50 ya')
  await s.p.locator('.sisi.saya').getByText('Angka 50 tidak ketemu').waitFor()
  assert.equal(await s.p.locator('.sisi.dia').getByText('明天的接駁車').count(), 0)
  assert.equal(await s.p.evaluate(() => window.diucapkan.length), 0)
  await s.p.screenshot({ path: 'e2e/shots/ngobrol-tahan.png' })
  await s.p.getByRole('button', { name: 'Sudah benar, sampaikan' }).click()
  await s.p.locator('.sisi.dia').getByText('明天的接駁車').waitFor()
  await s.p.waitForFunction(() => window.diucapkan.length === 1)
  // Ucapan dia: kartu untuk menanyakan apakah maksudnya sudah benar.
  await s.p.getByRole('button', { name: '按一下說中文' }).click()
  await s.p.locator('.sisi.saya').getByText('lima puluh tamu').waitFor()
  await s.p.getByRole('button', { name: 'Tanya dia, benar begini?' }).click()
  assert.match(await s.p.locator('.tunjuk .sr').textContent(), /您的意思是.*五十位客人.*對嗎/s)
  await s.p.screenshot({ path: 'e2e/shots/pastikan.png' })
  await s.ctx.close()
})

await uji('pertanyaan tanpa tanda tanya bisa diperbaiki dengan satu ketukan', async () => {
  const s = await open()
  await s.p.fill('textarea', 'Sudah makan')
  await s.p.keyboard.press('Enter')
  await s.p.locator('.hasil').waitFor()
  assert.notEqual(await s.p.locator('.hasil .sr').first().textContent(), '吃飽了嗎？')
  await s.p.getByRole('button', { name: /Maksudku bertanya/ }).click()
  await s.p.locator('.kaki small').getByText('Frasa siap pakai').waitFor()
  assert.equal(await s.p.locator('textarea').inputValue(), 'Sudah makan?')
  assert.equal(await s.p.getByRole('button', { name: /Maksudku bertanya/ }).count(), 0)
  // Di Ngobrol kalimatnya disampaikan ulang, bukan menjadi dua.
  await tab(s.p, 'Ngobrol')
  await s.p.locator('.sisi.saya').getByRole('button', { name: 'Ketik' }).click()
  await s.p.locator('.sisi.saya input').fill('Kamu sudah makan')
  await s.p.keyboard.press('Enter')
  await s.p.getByRole('button', { name: 'Maksudku bertanya' }).click()
  await s.p.locator('.sisi.dia').getByText('吃飽了嗎').waitFor()
  assert.equal(await s.p.locator('.sisi.saya .kata').count(), 1)
  await s.ctx.close()
})

await uji('Cek HP: menyebut yang belum terpasang, mencoba mikrofon, laporan tersalin', async () => {
  const s = await open({ permissions: ['clipboard-read', 'clipboard-write'] })
  await s.p.evaluate(() => navigator.serviceWorker.ready)
  await s.p.reload()
  await s.p.getByRole('button', { name: 'Pengaturan' }).click()
  await s.p.getByRole('button', { name: 'Mulai cek' }).click()
  await s.p.getByRole('button', { name: 'Cek lagi' }).waitFor({ timeout: 60_000 })
  const isi = (nama) => s.p.locator('.butir li').filter({ has: s.p.locator('strong', { hasText: nama }) })
  assert.match(await isi('Terjemahan').innerText(), /belum terpasang/)
  assert.match(await isi('mode pesawat').innerText(), /sudah tersimpan/)
  assert.match(await isi('Suara aplikasi dan pengenal').innerText(), /siap dalam/)
  await s.p.evaluate(() => (window.ucapan['id-ID'] = 'kamar 302 sudah bersih seprainya kurang dua'))
  await s.p.getByRole('button', { name: 'Coba mikrofon' }).click()
  assert.match(await isi('Mikrofon').innerText(), /Terdengar/)
  await s.p.locator('.cek-hp').scrollIntoViewIfNeeded()
  await s.p.screenshot({ path: 'e2e/shots/cek-hp.png' })
  await s.p.getByRole('button', { name: 'Salin laporan' }).click()
  await s.p.getByText('Laporan tersalin').waitFor()
  assert.match(await s.p.evaluate(() => navigator.clipboard.readText()), /^Cek HP Translate Taiwan 2\.\d+\.\d+\n.*\[OK\] Mikrofon/s)
  await s.ctx.close()
})

await uji('istilah sendiri: ditambah, ditolak kalau kolomnya salah, dihapus', async () => {
  const s = await open()
  await s.p.getByRole('button', { name: 'Pengaturan' }).click()
  const isi = async (a, b) => {
    await s.p.getByLabel('Indonesia', { exact: true }).fill(a)
    await s.p.getByLabel('Mandarin', { exact: true }).fill(b)
    await s.p.getByRole('button', { name: 'Tambah istilah' }).click()
  }
  await isi('Bu Lin', 'Lin jie')
  await s.p.getByText('perlu berisi huruf Mandarin').waitFor()
  await isi('Bu Lin', '林姐')
  await isi('bu lin', '林經理')
  await s.p.locator('.istilah li').getByText('林經理').waitFor()
  assert.equal(await s.p.locator('.istilah li').count(), 1)
  await s.p.evaluate(axe)
  const r = await s.p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }))
  assert.deepEqual(r.violations.map((v) => v.id + ' ' + v.nodes[0].target), [])
  await s.p.getByRole('button', { name: 'Hapus istilah bu lin' }).click()
  assert.equal(await s.p.locator('.istilah li').count(), 0)
  await s.ctx.close()
})

await uji('hasil yang salah dibetulkan: diketik atau diucapkan orang Taiwan, lalu dipakai lagi tanpa internet', async () => {
  const s = await open()
  const kalimat = 'Nasinya masih ada? Saya mau dua porsi'
  await s.p.fill('textarea', kalimat)
  await s.p.keyboard.press('Enter')
  await s.p.getByRole('button', { name: 'Hasilnya salah? Betulkan' }).click()
  const kotak = s.p.getByLabel('Terjemahan yang benar')
  await kotak.fill('masih salah')
  await s.p.getByRole('button', { name: 'Pakai ini' }).click()
  await s.p.getByText('Tulis dengan huruf Mandarin').waitFor()
  await s.p.getByRole('button', { name: 'Ucapkan', exact: true }).click()
  await s.p.waitForFunction(() => document.querySelector('.betulkan textarea').value.startsWith('明天下午'))
  await kotak.fill('还有饭吗？我要两份')
  await s.p.locator('.betulkan').scrollIntoViewIfNeeded()
  await s.p.screenshot({ path: new URL('./shots/betulkan.png', import.meta.url).pathname })
  await s.p.evaluate(axe)
  const r = await s.p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }))
  assert.deepEqual(r.violations.map((v) => v.id + ' ' + v.nodes[0].target), [])
  await s.p.getByRole('button', { name: 'Pakai ini' }).click()
  await s.p.getByText('Terjemahan yang kamu betulkan sendiri').waitFor()
  await s.ctx.setOffline(true)
  await s.p.fill('textarea', kalimat)
  await s.p.keyboard.press('Enter')
  await s.p.getByText('Terjemahan yang kamu betulkan sendiri').waitFor()
  const d = await s.p.evaluate(() => JSON.parse(localStorage.translatetaiwan))
  assert.deepEqual([d.koreksi.map((x) => x.text), d.riwayat.length], [['還有飯嗎？我要兩份'], 1])
  await s.p.getByRole('button', { name: 'Pengaturan' }).click()
  await s.p.getByRole('button', { name: 'Hapus pembetulan ' + kalimat }).click()
  await s.p.getByText('Belum ada. Kalau hasil terjemahan salah').waitFor()
  await s.ctx.close()
})

await uji('hasil foto tidak hilang saat pindah tab, cadangan bisa dipulihkan di HP lain', async () => {
  const s = await open()
  await tab(s.p, 'Foto')
  await s.p.locator('input[type=file]').nth(1).setInputFiles('public/icon-512.png')
  await s.p.locator('.bacafoto').waitFor()
  await s.p.getByRole('button', { name: 'Tambah Mi kuah daging sapi kecap' }).click()
  await tab(s.p, 'Terjemah')
  await s.p.locator('.pesanan').waitFor({ state: 'detached' })
  await tab(s.p, 'Foto')
  assert.match(await s.p.locator('.pesanan').innerText(), /1 porsi/)
  await tab(s.p, 'Frasa')
  await s.p.locator('.daftar li button').first().click()
  await s.p.getByRole('button', { name: 'Simpan', exact: true }).click()
  await s.p.keyboard.press('Escape')
  await s.p.getByRole('button', { name: 'Pengaturan' }).click()
  await s.p.evaluate(() => (navigator.canShare = undefined))
  const [unduh] = await Promise.all([s.p.waitForEvent('download'), s.p.getByRole('button', { name: 'Simpan cadangan' }).click()])
  const berkas = await unduh.path()
  assert.match(unduh.suggestedFilename(), /^translatetaiwan-\d{4}-\d\d-\d\d\.json$/)
  const lain = await open()
  await lain.p.getByRole('button', { name: 'Pengaturan' }).click()
  await lain.p.getByLabel('Pulihkan').setInputFiles({ name: 'salah.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await lain.p.getByText('bukan berkas cadangan').waitFor()
  await lain.p.getByLabel('Pulihkan').setInputFiles(berkas)
  await lain.p.getByText('data dipulihkan').waitFor()
  assert.equal(await lain.p.evaluate(() => JSON.parse(localStorage.translatetaiwan).simpanan.length), 1)
  await s.ctx.close()
  await lain.ctx.close()
})

await uji('memasang AI dengan menempel kunci di aplikasi', async () => {
  process.env.APP_PIN = 'terkunci-untuk-umum'
  const s = await open()
  await s.ctx.route(/mymemory/, (r) => r.fulfill({ json: { responseStatus: 200, responseData: { translatedText: '還有飯嗎' } }, headers: { 'access-control-allow-origin': '*' } }))
  await s.p.fill('textarea', 'Nasinya masih ada? Saya mau dua porsi')
  await s.p.keyboard.press('Enter')
  await s.p.getByRole('button', { name: 'Pasang AI' }).click()
  const paste = (t) => s.p.getByLabel('Kunci Groq').evaluate((el, text) => {
    const d = new DataTransfer()
    d.setData('text', text)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))
  }, t)
  await paste('xai-123')
  await s.p.getByText('kunci Grok milik xAI').waitFor()
  await paste('gsk_salah' + 'x'.repeat(40))
  await s.p.getByText('Kuncinya ditolak Groq').waitFor()
  await paste(' gsk_' + 'y'.repeat(48) + '\n')
  await s.p.getByText('AI menyala').waitFor()
  await s.p.screenshot({ path: 'e2e/shots/kunci.png' })
  await s.p.getByRole('button', { name: 'Tutup' }).click()
  await s.p.getByRole('button', { name: 'Terjemahkan' }).click()
  await s.p.getByText('Diterjemahkan AI').waitFor()
  await s.p.reload()
  await tab(s.p, 'Foto')
  await s.p.locator('input[type=file]').nth(1).setInputFiles('public/icon-512.png')
  await s.p.waitForSelector('.bacafoto')
  await s.ctx.close()
  delete process.env.APP_PIN
})

await uji('tidak ada galat di konsol', async () => assert.deepEqual(problems, []))

await browser.close()
server.close()
ai.close()
