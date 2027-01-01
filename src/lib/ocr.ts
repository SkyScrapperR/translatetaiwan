/**
 * Membaca tulisan di foto langsung di HP dengan PP-OCRv6. Bagian ini murni hitungan,
 * tanpa kanvas dan tanpa jaringan, supaya bisa diuji sendiri; modelnya dijalankan dari foto-lokal.ts.
 */
export interface Gambar {
  data: Uint8ClampedArray | Uint8Array // RGBA
  w: number
  h: number
}
/** Persegi miring: pusat, lebar sepanjang arah tulisan, tinggi, dan sudutnya. */
export interface Kotak {
  cx: number
  cy: number
  w: number
  h: number
  sudut: number
  yakin: number
}

const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

/** Menyalin gambar ke ukuran kelipatan 32 sebagai tensor BGR, sesuai cara modelnya dilatih. */
export function siapkanDeteksi(g: Gambar, maks = 1280): { data: Float32Array; w: number; h: number } {
  const s = Math.min(1, maks / Math.max(g.w, g.h))
  const w = Math.max(32, Math.round((g.w * s) / 32) * 32)
  const h = Math.max(32, Math.round((g.h * s) / 32) * 32)
  const out = new Float32Array(3 * w * h)
  const sx = g.w / w
  const sy = g.h / h
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = ambil(g, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5)
      for (let c = 0; c < 3; c++) out[c * w * h + y * w + x] = (px[2 - c]! / 255 - MEAN[c]!) / STD[c]!
    }
  }
  return { data: out, w, h }
}

const px: [number, number, number] = [0, 0, 0]
/** Interpolasi bilinear; hasilnya dipakai sebelum panggilan berikutnya. */
function ambil(g: Gambar, x: number, y: number): [number, number, number] {
  const x0 = Math.max(0, Math.min(g.w - 1, Math.floor(x)))
  const y0 = Math.max(0, Math.min(g.h - 1, Math.floor(y)))
  const x1 = Math.min(g.w - 1, x0 + 1)
  const y1 = Math.min(g.h - 1, y0 + 1)
  const fx = Math.max(0, Math.min(1, x - x0))
  const fy = Math.max(0, Math.min(1, y - y0))
  const a = (y0 * g.w + x0) * 4
  const b = (y0 * g.w + x1) * 4
  const c = (y1 * g.w + x0) * 4
  const d = (y1 * g.w + x1) * 4
  for (let i = 0; i < 3; i++) {
    px[i as 0 | 1 | 2] = (g.data[a + i]! * (1 - fx) + g.data[b + i]! * fx) * (1 - fy) + (g.data[c + i]! * (1 - fx) + g.data[d + i]! * fx) * fy
  }
  return px
}

type Titik = [number, number]
function selubung(p: Titik[]): Titik[] {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const silang = (o: Titik, a: Titik, b: Titik) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const sisi = (pts: Titik[]) => {
    const s: Titik[] = []
    for (const q of pts) {
      while (s.length > 1 && silang(s[s.length - 2]!, s[s.length - 1]!, q) <= 0) s.pop()
      s.push(q)
    }
    return s.slice(0, -1)
  }
  return [...sisi(p), ...sisi([...p].reverse())]
}

/** Persegi terkecil yang memuat semua titik. */
function persegi(hull: Titik[]): { cx: number; cy: number; w: number; h: number; sudut: number } {
  let best = { cx: 0, cy: 0, w: 0, h: 0, sudut: 0 }
  let luas = Infinity
  hull.forEach((a, i) => {
    const b = hull[(i + 1) % hull.length]!
    const t = Math.atan2(b[1] - a[1], b[0] - a[0])
    const c = Math.cos(t)
    const s = Math.sin(t)
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [x, y] of hull) {
      const u = x * c + y * s
      const v = -x * s + y * c
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
    const l = (u1 - u0) * (v1 - v0)
    if (l < luas) {
      luas = l
      const u = (u0 + u1) / 2
      const v = (v0 + v1) / 2
      best = { cx: u * c - v * s, cy: u * s + v * c, w: u1 - u0, h: v1 - v0, sudut: t }
    }
  })
  // Sudut dijaga di -45 sampai 45 derajat, jadi "lebar" selalu kurang lebih mendatar.
  while (best.sudut > Math.PI / 4) best = { ...best, w: best.h, h: best.w, sudut: best.sudut - Math.PI / 2 }
  while (best.sudut < -Math.PI / 4) best = { ...best, w: best.h, h: best.w, sudut: best.sudut + Math.PI / 2 }
  return best
}

/**
 * Harga di kolom yang rapat kadang menyambung jadi satu batang tegak. Batang dipotong di bagian yang peluangnya
 * turun tajam; tulisan tegak sungguhan tetap rapat dari atas ke bawah, jadi tidak terpotong.
 */
function potongTumpukan(isi: Int32Array, peta: Float32Array, w: number, k: { sudut: number; w: number; h: number }): Titik[][] {
  const c = Math.cos(k.sudut)
  const s = Math.sin(k.sudut)
  const v = (p: number) => -(p % w) * s + Math.floor(p / w) * c
  let v0 = Infinity
  for (const p of isi) v0 = Math.min(v0, v(p))
  const profil = new Float32Array(Math.ceil(k.h) + 2)
  for (const p of isi) profil[Math.round(v(p) - v0)]! += peta[p]!
  const puncak = Math.max(...profil)
  const bagian: [number, number][] = []
  let awal = -1
  profil.forEach((n, i) => {
    if (n >= puncak * 0.55) {
      if (awal < 0) awal = i
      return
    }
    if (awal >= 0) bagian.push([awal, i])
    awal = -1
  })
  const tebal = bagian.filter(([a, b]) => b - a >= k.w * 0.3)
  if (tebal.length < 2 || tebal.some(([a, b]) => b - a > k.w * 1.25)) return []
  return tebal.map(([a, b]) => {
    const t: Titik[] = []
    for (const p of isi) {
      const y = v(p) - v0
      if (y >= a - 1 && y <= b && peta[p]! > 0.5) t.push([p % w, Math.floor(p / w)])
    }
    return t
  })
}

/** Peta peluang dari model deteksi menjadi daftar kotak tulisan dalam koordinat foto asli. */
export function cariKotak(peta: Float32Array, w: number, h: number, g: { w: number; h: number }): Kotak[] {
  const AMBANG = 0.2
  const YAKIN = 0.45
  const MEKAR = 1.4
  const dilihat = new Uint8Array(w * h)
  const antre = new Int32Array(w * h)
  const out: Kotak[] = []
  for (let awal = 0; awal < w * h; awal++) {
    if (dilihat[awal] || peta[awal]! <= AMBANG) continue
    let n = 0
    let jumlah = 0
    antre[n++] = awal
    dilihat[awal] = 1
    const tepi: Titik[] = []
    for (let i = 0; i < n; i++) {
      const p = antre[i]!
      const x = p % w
      const y = (p - x) / w
      jumlah += peta[p]!
      let pinggir = false
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
            pinggir = true
            continue
          }
          const q = ny * w + nx
          if (peta[q]! <= AMBANG) pinggir = true
          else if (!dilihat[q]) {
            dilihat[q] = 1
            antre[n++] = q
          }
        }
      }
      if (pinggir) tepi.push([x, y])
    }
    if (n < 12 || jumlah / n < YAKIN) continue
    const utuh = persegi(selubung(tepi))
    const pecahan = utuh.h > utuh.w * 1.5 ? potongTumpukan(antre.subarray(0, n), peta, w, utuh) : []
    for (const k of pecahan.length ? pecahan.map((t) => persegi(selubung(t))) : [utuh]) {
      k.w += 1
      k.h += 1
      if (Math.min(k.w, k.h) < 4) continue
      const d = ((k.w * k.h * MEKAR) / (2 * (k.w + k.h))) * 2
      const s = (g.w / w + g.h / h) / 2
      out.push({ cx: ((k.cx + 0.5) * g.w) / w, cy: ((k.cy + 0.5) * g.h) / h, w: (k.w + d) * s, h: (k.h + d) * s, sudut: k.sudut, yakin: jumlah / n })
    }
  }
  return out
}

/** Meluruskan satu kotak menjadi tensor setinggi 48 piksel. Tulisan tegak diputar dulu. */
export function siapkanBaca(g: Gambar, k: Kotak): { data: Float32Array; w: number } {
  const tegak = k.h > k.w * 1.5
  const panjang = tegak ? k.h : k.w
  const tebal = tegak ? k.w : k.h
  const isi = Math.max(16, Math.min(2400, Math.round((48 * panjang) / tebal)))
  const w = Math.max(160, Math.ceil(isi / 8) * 8)
  const out = new Float32Array(3 * 48 * w)
  const c = Math.cos(k.sudut)
  const s = Math.sin(k.sudut)
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < isi; x++) {
      const a = ((x + 0.5) / isi - 0.5) * panjang
      const b = ((y + 0.5) / 48 - 0.5) * tebal
      // Tegak: sumbu baca turun ke bawah, atas gambar menghadap ke kanan.
      const u = tegak ? -b : a
      const v = tegak ? a : b
      const p = ambil(g, k.cx + u * c - v * s, k.cy + u * s + v * c)
      for (let i = 0; i < 3; i++) out[i * 48 * w + y * w + x] = p[2 - i]! / 127.5 - 1
    }
  }
  return { data: out, w }
}

/** Keluaran model (langkah x huruf) menjadi teks, membuang huruf kosong dan ulangan. */
export function urai(skor: Float32Array, langkah: number, kelas: number, kamus: string[]): { teks: string; yakin: number } {
  let teks = ''
  let jumlah = 0
  let n = 0
  let lalu = 0
  for (let t = 0; t < langkah; t++) {
    let best = 0
    let nilai = -Infinity
    for (let c = 0; c < kelas; c++) {
      const v = skor[t * kelas + c]!
      if (v > nilai) {
        nilai = v
        best = c
      }
    }
    if (best && best !== lalu) {
      teks += kamus[best - 1] ?? ''
      jumlah += nilai
      n++
    }
    lalu = best
  }
  return { teks: teks.trim(), yakin: n ? jumlah / n : 0 }
}

export type Putaran = 0 | 90 | 180 | 270

/** Memutar gambar searah jarum jam. */
export function putarGambar(g: Gambar, derajat: Putaran): Gambar {
  if (!derajat) return g
  const balik = derajat === 180
  const w = balik ? g.w : g.h
  const h = balik ? g.h : g.w
  const asal = new Uint32Array(g.data.buffer, g.data.byteOffset, g.w * g.h)
  const out = new Uint32Array(w * h)
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ke = derajat === 90 ? x * w + (w - 1 - y) : balik ? (h - 1 - y) * w + (w - 1 - x) : (h - 1 - x) * w + y
      out[ke] = asal[y * g.w + x]!
    }
  }
  return { data: new Uint8ClampedArray(out.buffer), w, h }
}

/**
 * Kertas di meja sering terfoto terbalik atau rebah. Beberapa baris terpanjang dibaca dengan dua arah,
 * dan arah yang hurufnya lebih meyakinkan menang. Mengembalikan putaran yang menegakkan foto.
 */
export async function tentukanArah(kotak: Kotak[], yakinBaca: (k: Kotak) => Promise<number>): Promise<Putaran> {
  const panjang = (k: Kotak) => Math.max(k.w, k.h)
  const layak = kotak.filter((k) => panjang(k) > Math.min(k.w, k.h) * 2.5).sort((a, b) => panjang(b) - panjang(a))
  const tegak = layak.filter((k) => k.h > k.w)
  const rebah = layak.length - tegak.length < tegak.length
  const contoh = (rebah ? tegak : layak.filter((k) => k.w >= k.h)).slice(0, 5)
  if (contoh.length < 2) return 0
  const rata = async (ubah: (k: Kotak) => Kotak) => {
    let n = 0
    for (const k of contoh) n += await yakinBaca(ubah(k))
    return n / contoh.length
  }
  const lurus = await rata((k) => k)
  const terbalik = await rata((k) => ({ ...k, sudut: k.sudut + Math.PI }))
  if (!rebah) return terbalik > lurus + 0.08 ? 180 : 0
  if (terbalik > lurus + 0.08) return 90
  // Tersisa dua kemungkinan: tulisan yang memang tegak, atau halaman rebah. Satu huruf saja sudah membedakannya.
  const satu = (k: Kotak): Kotak => ({ ...k, h: k.w * 1.05, cx: k.cx + (k.h / 2 - k.w / 2) * Math.sin(k.sudut), cy: k.cy - (k.h / 2 - k.w / 2) * Math.cos(k.sudut) })
  const berdiri = await rata(satu)
  const tidur = await rata((k) => ({ ...satu(k), sudut: k.sudut + Math.PI / 2 }))
  return tidur > berdiri + 0.1 ? 270 : 0
}
