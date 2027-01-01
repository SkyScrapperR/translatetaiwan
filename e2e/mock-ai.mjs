/** Server AI tiruan berformat OpenAI, supaya alur bisa diuji tanpa kunci dan tanpa biaya. */
import { createServer } from 'node:http'

export const KAMUS = {
  'kuncinya sudah terpasang, terima kasih banyak ya': ['金鑰已經設定好了，謝謝你！', 'Kuncinya sudah dipasang, terima kasih!', ''],
  'nasinya masih ada? saya mau dua porsi': ['請問還有飯嗎？我想要兩份。', 'Apakah masih ada nasi? Saya ingin dua porsi.', '份 adalah kata hitung untuk porsi makanan.'],
  'gaji saya 28.500 kenapa cuma masuk 25.000?': ['我的薪水是28,500元，為什麼只收到25,000元？', 'Gaji saya 28.500 yuan, kenapa hanya menerima 25.000 yuan?', ''],
  'besok shuttle jam 8.50 ya': ['明天的接駁車是八點出發喔。', 'Mobil jemputan besok berangkat jam delapan ya.', ''],
  '明天下午兩點會有五十個客人來，你可以早點來幫忙嗎？': ['Besok jam dua siang akan ada lima puluh tamu. Kamu bisa datang lebih awal untuk bantu?', '明天下午兩點會有五十位客人，你能早一點來幫忙嗎？', ''],
}
const MENU = {
  jenis: 'menu',
  ringkasan: 'Menu warung mi. Sebagian besar memakai daging sapi atau babi.',
  peringatan: ['Minimal belanja NT$100 per orang.'],
  items: [
    { zh: '紅燒牛肉麵', arti: 'Mi kuah daging sapi kecap', harga: 180, catatan: 'Porsi besar tambah NT$30.', pantangan: ['sapi'] },
    { zh: '滷肉飯', arti: 'Nasi dengan daging babi cincang kecap', harga: 45, catatan: '', pantangan: ['babi'] },
    { zh: '燙青菜', arti: 'Sayur rebus', harga: 50, catatan: 'Biasanya disiram minyak bawang.', pantangan: ['babi?'] },
    { zh: '番茄炒蛋', arti: 'Telur orak-arik tomat', harga: 80, catatan: '', pantangan: [] },
  ],
}

export function mockAi(port, log = []) {
  const s = createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const b = JSON.parse(raw)
    log.push(b)
    if (req.headers.authorization?.includes('salah')) return res.writeHead(401).end('{}')
    const user = b.messages[1].content
    let out
    if (Array.isArray(user)) out = MENU
    else {
      const t = user.replace(/<\/?text>/g, '').trim()
      if (t === 'model rusak' && log.filter((x) => JSON.stringify(x).includes('model rusak')).length === 1) return res.writeHead(403).end('{}')
      const [translation, back, tip] = KAMUS[t.toLowerCase()] ?? KAMUS[t] ?? ['這是測試句子。', 'Ini kalimat uji.', '']
      out = { translation, back, tip }
    }
    await new Promise((r) => setTimeout(r, 150))
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }] }))
  })
  return new Promise((r) => s.listen(port, '127.0.0.1', () => r(s)))
}
