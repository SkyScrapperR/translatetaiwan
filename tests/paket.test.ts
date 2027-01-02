import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { kataHilang } from '../src/lib/cek'
import { angkaJelas, bakukan, hariIndonesia, jamMandarin, perjelasMandarin } from '../src/lib/bahasa-chat'
import { betulkanEjaan, istilah, pecah, rapikan, susunPerintah, tanpaNya } from '../src/lib/istilah'
import { missingNumbers } from '../src/lib/numbers'
import { looksSimplified } from '../src/lib/tradisional'

describe('bahasa chat sebelum diterjemahkan', () => {
  it('singkatan dan bahasa lisan menjadi baku', () => {
    expect(bakukan('klo bs aku mau ijin bsk, soalnya lg gk enak badan')).toBe('kalau bisa aku mau izin besok, soalnya lagi tidak enak badan')
    expect(bakukan('Bentar, kerjain ini dulu deh. Udah dibersihin blm?')).toBe('Sebentar, kerjakan ini dulu. Sudah dibersihkan belum?')
    expect(bakukan('Kak, enak bgt nih wkwkwk')).toBe('enak sekali')
    expect(bakukan('Kok lama sih?')).toBe('Kenapa lama?')
    expect(bakukan('Besok aku masuk jam 6, klo ujan di dalem?')).toBe('Besok aku masuk kerja jam 6, kalau hujan di dalam?')
    expect(bakukan('Kasih aku yang tidak pedas, terima kasih')).toBe('Beri aku yang tidak pedas, terima kasih')
    expect(bakukan('Ibuku guru, aku orang Bali')).toBe('Ibu saya adalah guru, aku adalah orang Bali')
    expect(bakukan('Tamu masuk jam 3. ')).toBe('Tamu masuk jam 3.')
    expect(bakukan('Aku masuk jam 6, tamunya jam 7')).toBe('Aku masuk kerja jam 6, tamunya jam 7')
    expect(bakukan('gatau naronya dmn')).toBe('tidak tahu menaruhnya di mana')
  })
  it('tidak merusak kata yang mirip', () => {
    for (const s of ['Jaraknya 5 km.', 'Saya ketemu dr. Budi dari HR.', 'Tolong buat kopi di ruangan dalam, tadi kemarin.', 'Saya mau beli tahu.', 'Kamar 208 jam 8.30', 'Mandi dulu, kopinya dingin.']) expect(bakukan(s)).toBe(s)
  })
  it('titik ribuan dan "ribu" menjadi angka utuh', () => {
    expect(bakukan('Gaji 28.500 dipotong 2,5 ribu, bukan 1.000.000')).toBe('Gaji 28500 dipotong 2500, bukan 1000000')
    expect(bakukan('dua puluh delapan ribu lima ratus')).toBe('28500')
    expect(bakukan('Rombongan empat puluh orang, totalnya tiga ratus dua puluh')).toBe('Rombongan 40 orang, totalnya 320')
    expect(bakukan('seribu dua ratus, sebelas ribu, dua juta')).toBe('1200, 11000, 2000000')
    for (const s of ['Beli dua tiga saja.', 'Satu orang dua porsi', 'Dua ratusan', 'Lima menit lagi']) expect(bakukan(s)).toBe(s)
  })
  it('jam dihitung, "setengah tujuh" adalah 6:30', () => {
    const j = (s: string) => jamMandarin(s).map(([, zh]) => zh)
    expect(j('Kumpul jam setengah tujuh pagi')).toEqual(['早上6點半'])
    expect(j('jam 1 siang, jam 12 siang, pukul 11 siang')).toEqual(['下午1點', '中午12點', '上午11點'])
    expect(j('jam tujuh kurang seperempat malam, jam 8 lewat 10')).toEqual(['晚上6點45分', '8點10分'])
    expect(j('jam 14.30 dan jam 2 malam')).toEqual(['14點半', '凌晨2點'])
    expect(j('Kerja 8 jam, datang jam 3')).toEqual([])
  })
  it('nomor meja dan kamar tidak menjadi jumlah orang', () => {
    expect(istilah('Garpu untuk meja 4, kamar nomor 302 kosong', 'id', 'zh').filter(([, b]) => /號/.test(b))).toEqual([['kamar nomor 302', '302號房'], ['meja 4', '4號桌']])
    expect(istilah('Meja 4 orang', 'id', 'zh')).toEqual([])
  })
  it('nama hari tidak tertukar dengan berapa kali seminggu', () => {
    expect(hariIndonesia('每週三公休，下禮拜五開會')).toEqual([['每週三', 'setiap hari Rabu'], ['下禮拜五', 'hari Jumat minggu depan']])
    expect(hariIndonesia('星期一到星期日').map(([, b]) => b)).toEqual(['hari Senin', 'hari Minggu'])
    expect(hariIndonesia('每週三天，一週兩次')).toEqual([])
  })
  it('等一下 dan 找你 dibedakan dari arti lainnya', () => {
    expect(perjelasMandarin('等一下主管要來')).toBe('待會主管要來')
    for (const s of ['請等一下', '等一下！', '等一下再說', '我去找你', '找你老闆']) expect(perjelasMandarin(s)).toBe(s)
    expect(perjelasMandarin('找你一百二十元')).toBe('找零120元給你')
  })
  it('uang ditulis angka, perintah 把 dipisah dari orang yang disebut sebelumnya', () => {
    expect(perjelasMandarin('低消一百元，兩塊錢')).toBe('低消100元，2元')
    expect(perjelasMandarin('加大要多十塊，要嗎？')).toBe('加大要多10元，要嗎？')
    expect(perjelasMandarin('一個八十，兩個一百五。')).toBe('一個80元，兩個150元。')
    expect(perjelasMandarin('一箱六百，一個月兩萬八，一人兩百五')).toBe('一箱600元，一個月28000元，一人250元')
    for (const s of ['四個人二十分鐘', '一塊蛋糕', '三個人', '一個二十歲的人', '兩個小時十分鐘', '一塊去']) expect(perjelasMandarin(s)).toBe(s)
    expect(perjelasMandarin('主管要來，把廚房整理乾淨')).toBe('主管要來。請把廚房整理乾淨')
    expect(perjelasMandarin('有會員嗎？手機號碼給我。')).toBe('有會員嗎？請把你的手機號碼給我。')
    for (const s of ['拿鑰匙給我', '請打電話給我', '傳照片給我。']) expect(perjelasMandarin(s)).toBe(s)
    expect(perjelasMandarin('他吃完飯，把碗洗了')).toBe('他吃完飯，把碗洗了')
  })
})

describe('istilah untuk penerjemah di HP', () => {
  it('istilah buatan sendiri didahulukan', () => {
    expect(istilah('Bu Lin ada di lobi', 'id', 'zh', [['Bu Lin', '林姐'], ['lobi', '前廳']])).toEqual([['Bu Lin', '林姐'], ['lobi', '前廳']])
    expect(istilah('林姐在嗎', 'zh', 'id', [['Bu Lin', '林姐']])).toEqual([['林姐', 'Bu Lin']])
    expect(istilah('Lin is here', 'en', 'zh', [['Lin', '林姐']])).toEqual([])
  })
  it('istilah panjang menang dari yang pendek', () => {
    expect(istilah('大後天早退', 'zh', 'id').map(([a]) => a)).toEqual(['大後天', '早退'])
    expect(istilah('uang lembur dan lembur', 'id', 'zh')).toEqual([['uang lembur', '加班費'], ['lembur', '加班']])
  })
  it('hanya kata utuh, jadi "balik" bukan Bali dan "lapar" bukan lap', () => {
    expect(istilah('saya balik dulu, lapar', 'id', 'zh')).toEqual([])
    expect(istilah('Saya dari Bali', 'id', 'zh')).toEqual([['Bali', '峇里島']])
  })
  it('semua istilah Mandarin memakai aksara Tradisional', async () => {
    const isi = (await import('node:fs')).readFileSync('src/data/istilah.ts', 'utf8')
    const zh = [...isi.matchAll(/'([^']*\p{Script=Han}[^']*)'/gu)].map((m) => m[1]!)
    expect(zh.length).toBeGreaterThan(120)
    expect(zh.filter(looksSimplified)).toEqual([])
  })
  it('membuang -nya pada benda, membiarkan kata yang memang berakhiran itu', () => {
    expect(tanpaNya('Kopernya berat, listriknya mati.')).toBe('Koper itu berat, listrik itu mati.')
    expect(tanpaNya('Remote AC-nya hilang. Tolong ganti gasnya.')).toBe('Remote AC itu hilang. Tolong ganti gas.')
    expect(tanpaNya('Airnya dari mana, harganya?')).toBe('Air itu dari mana, harga?')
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
  it('istilah yang salah salin dibetulkan, kata lain dibiarkan', () => {
    expect(betulkanEjaan('Sapit ada di sana.', [['筷子', 'sumpit']])).toBe('Sumpit ada di sana.')
    expect(betulkanEjaan('洗高麉菜三次', [['kol', '高麗菜']])).toBe('洗高麗菜三次')
    expect(betulkanEjaan('今天早上五點', [['x', '今天下午']])).toBe('今天早上五點')
    expect(betulkanEjaan('Ada dua romban malam ini', [['兩團', 'dua rombongan']])).toBe('Ada dua rombongan malam ini')
    expect(betulkanEjaan('Saya akan mengantar kamu, sumpitnya ada.', [['載你', 'mengantarmu'], ['筷子', 'sumpit']])).toBe('Saya akan mengantar kamu, sumpitnya ada.')
  })
  it('merapikan keluaran model', () => {
    expect(rapikan('**印尼语：**  \nMasakan ini pakai arak.\n\n**中文：** 這道菜', '這道菜', 'id')).toBe('Masakan ini pakai arak.')
    expect(rapikan('gaji saya 28.500 NT$, bukan 25.000 yuan.', 'x', 'id')).toBe('Gaji saya NT$28.500, bukan NT$25.000.')
    expect(rapikan('Minimal seratus rupiah atau Rp 100', '低消一百元', 'id')).toBe('Minimal seratus dolar Taiwan atau NT$100')
    expect(rapikan('50.000 rupiah', '五萬印尼盾', 'id')).toBe('50.000 rupiah')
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
    expect(kataHilang('Aku tidak makan sapi', 'id', '我不吃豬肉', 'zh')).toEqual(['sapi'])
    expect(kataHilang('湯是豬骨熬的，有花生', 'zh', 'Supnya dari tulang sapi, ada kacang', 'id')).toEqual(['豬'])
    expect(kataHilang('我住酒店，喝牛奶', 'zh', 'Saya tinggal di hotel, minum susu', 'id')).toEqual([])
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
    // Waktu tiruan berjalan jauh lebih cepat daripada hitungan SHA-256, jadi pekerjaan nyata diberi giliran dulu.
    while (!beres) {
      for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r))
      await vi.advanceTimersByTimeAsync(1000)
    }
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

describe('memeriksa kata yang hilang', async () => {
  const { dasar, kataLepas } = await import('../src/lib/periksa')
  const { terjemahBagian } = await import('../src/lib/alur')
  const { DAFTAR, KAMUS } = await import('../src/data/kamus')
  it('mengenali kata dasar', () => {
    expect(dasar('dibersihkan')).toContain('bersih')
    expect(dasar('mengambilkan')).toContain('ambil')
    expect(dasar('menyapu')).toContain('sapu')
    expect(dasar('memotong')).toContain('potong')
    expect(dasar('menulis')).toContain('tulis')
    expect(dasar('keranjang')).not.toContain('ranjang')
  })
  it('menangkap arti yang meleset di kedua arah', () => {
    expect(kataLepas('Air itu kotor', 'id', '空氣很髒', 'zh')).toEqual([['air', '水']])
    expect(kataLepas('Beras tinggal sedikit', 'id', '蘋果只剩下一點了', 'zh')).toEqual([['beras', '米']])
    expect(kataLepas('Tamu di 210 mau pindah', 'id', '客人想搬', 'zh')).toEqual([['210', '210']])
    expect(kataLepas('Rombongan 40 orang', 'id', '四十人的團體', 'zh')).toEqual([])
    expect(kataLepas('水管漏水了', 'zh', 'Tandon bocor', 'id')).toEqual([['水管', 'pipa']])
  })
  it('padanan yang benar tidak dicurigai', () => {
    for (const [a, b] of [['Kamarnya sudah dibersihkan', '房間已經打掃乾淨了'], ['Nanti malam mau makan bareng?', '今晚一起吃飯嗎？'], ['Aku bayar tunai saja', '我直接付現'], ['Minggu depan aku libur', '我下週休假'], ['Ibu mau pesan apa?', '您想點什麼？']] as const) expect(kataLepas(a, 'id', b, 'zh'), a).toEqual([])
    for (const [a, b] of [['今天晚上有颱風', 'Malam ini ada topan'], ['小朋友的椅子在倉庫', 'Kursi anak-anak ada di gudang'], ['不好意思，請等一下', 'Maaf, tunggu sebentar'], ['用完放回抽屜', 'Kembalikan ke laci setelah dipakai']] as const) expect(kataLepas(a, 'zh', b, 'id'), a).toEqual([])
  })
  it('kamusnya beraksara Tradisional dan tidak dobel', () => {
    expect(looksSimplified(KAMUS)).toBe(false)
    const id = DAFTAR.flatMap((k) => k.id)
    expect(id.filter((x, i) => id.indexOf(x) !== i)).toEqual([])
  })
  it('mengulang sekali dengan kata yang hilang, dan hanya dipakai kalau lebih lengkap', async () => {
    const jalan = vi.fn(async (q: string, ulang: boolean) => (ulang && q.includes('payung 翻译成 雨傘') ? '雨傘濕了。' : '怒吼濕了。'))
    expect(await terjemahBagian('payung basah', 'id', 'zh', { jalan })).toBe('雨傘濕了。')
    expect(jalan).toHaveBeenCalledTimes(2)
    const sama = vi.fn(async () => '怒吼濕了。')
    expect(await terjemahBagian('payung basah', 'id', 'zh', { jalan: sama })).toBe('怒吼濕了。')
    const benar = vi.fn(async () => '雨傘濕了。')
    await terjemahBagian('payung basah', 'id', 'zh', { jalan: benar })
    expect(benar).toHaveBeenCalledTimes(1)
  })
})
