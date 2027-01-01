/**
 * Suara Mandarin di dalam aplikasi, tanpa wasm dan tanpa unduhan terpisah.
 * Model dan format berkasnya dari TinyZhTTS v0.2.0 (https://github.com/Vist233/tiny-zh-tts, Apache-2.0),
 * hasil penyulingan hexgrad/Kokoro-82M-v1.1-zh (Apache-2.0). Hitungannya ditulis ulang di sini dengan urutan
 * waktu lebih dulu, supaya memori dibaca berurutan dan jalannya lebih cepat di HP.
 */
interface Berat {
  data: Float32Array
  bentuk: number[]
}
export interface ModelSuara {
  cfg: Record<string, number>
  w: Map<string, Berat>
}
export const LAJU = 24000

const f16 = (h: number) => {
  const s = h & 0x8000 ? -1 : 1
  const e = (h >> 10) & 31
  const f = h & 1023
  return e ? s * 2 ** (e - 15) * (1 + f / 1024) : s * 2 ** -14 * (f / 1024)
}

export function bukaModel(buf: ArrayBuffer): ModelSuara {
  const v = new DataView(buf)
  if (v.getUint32(0) !== 0x545a5453) throw new Error('berkas suara salah')
  const n = v.getUint32(4, true)
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as {
    config: Record<string, number>
    tensors: { name: string; shape: number[]; dtype: string; data_off: number; scale_off: number }[]
  }
  const dasar = 8 + n
  const w = new Map<string, Berat>()
  for (const t of meta.tensors) {
    const total = t.shape.reduce((a, b) => a * b, 1)
    const data = new Float32Array(total)
    if (t.dtype === 'q8_row') {
      const baris = t.shape[0]!
      const kolom = total / baris
      const q = new Int8Array(buf, dasar + t.data_off, total)
      for (let r = 0; r < baris; r++) {
        const skala = f16(v.getUint16(dasar + t.scale_off + r * 2, true))
        for (let c = 0; c < kolom; c++) data[r * kolom + c] = q[r * kolom + c]! * skala
      }
    } else for (let i = 0; i < total; i++) data[i] = f16(v.getUint16(dasar + t.data_off + i * 2, true))
    w.set(t.name, { data, bentuk: t.shape })
  }
  return { cfg: meta.config, w }
}

// Semua larik di bawah berurutan [waktu][kanal].
const gelu = (x: Float32Array) => {
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!
    x[i] = 0.5 * v * (1 + Math.tanh(0.7978845608 * (v + 0.044715 * v * v * v)))
  }
  return x
}
const silu = (x: Float32Array) => {
  for (let i = 0; i < x.length; i++) x[i] = x[i]! / (1 + Math.exp(-x[i]!))
  return x
}

function lurus(m: ModelSuara, nama: string, x: Float32Array, T: number): Float32Array {
  const { data: w, bentuk } = m.w.get(nama + '.weight')!
  const b = m.w.get(nama + '.bias')!.data
  const keluar = bentuk[0]!
  const masuk = bentuk[1]!
  const out = new Float32Array(T * keluar)
  const genap = masuk - (masuk % 4)
  for (let t = 0; t < T; t++) {
    const xo = t * masuk
    const oo = t * keluar
    for (let o = 0; o < keluar; o++) {
      const wo = o * masuk
      let a0 = 0
      let a1 = 0
      let a2 = 0
      let a3 = 0
      let i = 0
      for (; i < genap; i += 4) {
        a0 += w[wo + i]! * x[xo + i]!
        a1 += w[wo + i + 1]! * x[xo + i + 1]!
        a2 += w[wo + i + 2]! * x[xo + i + 2]!
        a3 += w[wo + i + 3]! * x[xo + i + 3]!
      }
      for (; i < masuk; i++) a0 += w[wo + i]! * x[xo + i]!
      out[oo + o] = a0 + a1 + a2 + a3 + b[o]!
    }
  }
  return out
}

/** Konvolusi waktu dengan bantalan nol. Kalau tiap kanal berdiri sendiri, jalurnya jauh lebih murah. */
function konvolusi(m: ModelSuara, nama: string, x: Float32Array, masuk: number, T: number): Float32Array {
  const { data: w, bentuk } = m.w.get(nama + '.weight')!
  const b = m.w.get(nama + '.bias')?.data
  const [keluar, grup, K] = bentuk as [number, number, number]
  const p = (K - 1) >> 1
  const out = new Float32Array(T * keluar)
  const sendiri = grup === 1 && keluar === masuk
  for (let t = 0; t < T; t++) {
    const oo = t * keluar
    if (b) for (let o = 0; o < keluar; o++) out[oo + o] = b[o]!
    for (let k = 0; k < K; k++) {
      const u = t + k - p
      if (u < 0 || u >= T) continue
      const xo = u * masuk
      if (sendiri) for (let c = 0; c < keluar; c++) out[oo + c]! += x[xo + c]! * w[c * K + k]!
      else
        for (let o = 0; o < keluar; o++) {
          let s = 0
          for (let i = 0, wi = o * masuk * K + k; i < masuk; i++, wi += K) s += x[xo + i]! * w[wi]!
          out[oo + o]! += s
        }
    }
  }
  return out
}

function ratakan(m: ModelSuara, nama: string, x: Float32Array, C: number, T: number): Float32Array {
  const g = m.w.get(nama + '.weight')!.data
  const b = m.w.get(nama + '.bias')!.data
  for (let t = 0; t < T; t++) {
    const o = t * C
    let rata = 0
    for (let c = 0; c < C; c++) rata += x[o + c]!
    rata /= C
    let ragam = 0
    for (let c = 0; c < C; c++) ragam += (x[o + c]! - rata) ** 2
    const k = 1 / Math.sqrt(ragam / C + 1e-5)
    for (let c = 0; c < C; c++) x[o + c] = (x[o + c]! - rata) * k * g[c]! + b[c]!
  }
  return x
}

function tumpukan(m: ModelSuara, nama: string, lapis: number, x: Float32Array, C: number, T: number, syarat?: Float32Array): Float32Array {
  for (let l = 0; l < lapis; l++) {
    const p = `${nama}.${l}`
    const h = ratakan(m, p + '.norm', konvolusi(m, p + '.dwconv', x, C, T), C, T)
    if (syarat && m.w.has(p + '.film.weight')) {
      const f = lurus(m, p + '.film', syarat, T)
      for (let t = 0; t < T; t++) for (let c = 0; c < C; c++) h[t * C + c] = h[t * C + c]! * (1 + f[t * 2 * C + c]!) + f[t * 2 * C + C + c]!
    }
    const y = lurus(m, p + '.pwconv2', gelu(lurus(m, p + '.pwconv1', h, T)), T)
    const g = m.w.get(p + '.gamma')!.data
    const baru = new Float32Array(T * C)
    for (let t = 0; t < T; t++) for (let c = 0; c < C; c++) baru[t * C + c] = x[t * C + c]! + y[t * C + c]! * g[c]!
    x = baru
  }
  return x
}

function pembalikFourier(N: number) {
  const bit = Math.log2(N)
  const balik = Int32Array.from({ length: N }, (_, i) => {
    let r = 0
    for (let b = 0; b < bit; b++) r |= ((i >> b) & 1) << (bit - 1 - b)
    return r
  })
  const kos = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N))
  const sin = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N))
  const re = new Float32Array(N)
  const im = new Float32Array(N)
  return (setRe: Float32Array, setIm: Float32Array): Float32Array => {
    for (let k = 0; k <= N / 2; k++) {
      re[balik[k]!] = setRe[k]!
      im[balik[k]!] = setIm[k]!
      if (k && k < N / 2) {
        re[balik[N - k]!] = setRe[k]!
        im[balik[N - k]!] = -setIm[k]!
      }
    }
    for (let pj = 2; pj <= N; pj <<= 1) {
      const h = pj >> 1
      const langkah = N / pj
      for (let i = 0; i < N; i += pj) {
        for (let j = 0; j < h; j++) {
          const c = kos[j * langkah]!
          const s = sin[j * langkah]!
          const u = i + j
          const v = u + h
          const a = re[v]! * c - im[v]! * s
          const b = re[v]! * s + im[v]! * c
          re[v] = re[u]! - a
          im[v] = im[u]! - b
          re[u]! += a
          im[u]! += b
        }
      }
    }
    for (let i = 0; i < N; i++) re[i]! /= N
    return re
  }
}

const jepit = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/**
 * Mengubah deret bunyi menjadi suara 24 kHz. `laju` di bawah 1 berarti lebih pelan. `depan` dan `belakang` adalah
 * banyaknya bunyi di ujung yang ikut dihitung sebagai konteks, tetapi suaranya tidak dikeluarkan.
 */
export function ucapkan(m: ModelSuara, bunyi: number[], laju = 1, depan = 0, belakang = 0): Float32Array {
  const { cfg } = m
  const E = cfg.enc_dim!
  const F = cfg.frame_dim!
  const D = cfg.dec_dim!
  const n = bunyi.length

  const emb = m.w.get('ph_emb.weight')!.data
  const x = new Float32Array(n * E)
  bunyi.forEach((id, t) => x.set(emb.subarray(id * E, id * E + E), t * E))
  const h = tumpukan(m, 'encoder', cfg.enc_layers!, x, E, n)

  let d = gelu(ratakan(m, 'dur_pred.norm1', konvolusi(m, 'dur_pred.conv1', h, E, n), E, n))
  d = gelu(ratakan(m, 'dur_pred.norm2', konvolusi(m, 'dur_pred.conv2', d, E, n), E, n))
  const lama = Array.from(lurus(m, 'dur_pred.proj', d, n), (v) => jepit(Math.round((Math.exp(v) - 1) / Math.max(laju, 0.25)), 1, 80))

  const T = lama.reduce((a, b) => a + b, 0)
  const bingkai = new Float32Array(T * (E + 2))
  let t = 0
  lama.forEach((l, i) => {
    for (let k = 0; k < l; k++, t++) {
      const o = t * (E + 2)
      bingkai.set(h.subarray(i * E, i * E + E), o)
      bingkai[o + E] = l === 1 ? 0.5 : k / (l - 1)
      bingkai[o + E + 1] = Math.log1p(l) / 4
    }
  })

  const f = tumpukan(m, 'frame_trunk', cfg.frame_layers!, konvolusi(m, 'frame_in', bingkai, E + 2, T), F, T)
  const P = cfg.pitch_dim!
  const nada = konvolusi(m, 'pitch_pred.out_proj', tumpukan(m, 'pitch_pred.blocks', cfg.pitch_layers!, konvolusi(m, 'pitch_pred.in_proj', f, F, T), P, T), P, T)
  const masuk = new Float32Array(T * (F + 2))
  const f0 = new Float32Array(T * 2)
  for (let i = 0; i < T; i++) {
    f0[i * 2] = jepit(nada[i * 2]!, 0, 6.5) / 6
    f0[i * 2 + 1] = 1 / (1 + Math.exp(-nada[i * 2 + 1]!))
    masuk.set(f.subarray(i * F, i * F + F), i * (F + 2))
    masuk.set(f0.subarray(i * 2, i * 2 + 2), i * (F + 2) + F)
  }
  const syarat = silu(lurus(m, 'cond_enc.2', silu(lurus(m, 'cond_enc.0', f0, T)), T))
  const y = tumpukan(m, 'dec_blocks', cfg.dec_layers!, konvolusi(m, 'dec_in', masuk, F + 2, T), D, T, syarat)
  const spek = lurus(m, 'istft_head', ratakan(m, 'dec_norm', y, D, T), T)

  const N = cfg.istft_n_fft!
  const lompat = cfg.istft_hop!
  const pita = N / 2 + 1
  const balik = pembalikFourier(N)
  const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
  const jumlah = new Float32Array(N + lompat * T)
  const bobot = new Float32Array(N + lompat * T)
  const re = new Float32Array(pita)
  const im = new Float32Array(pita)
  for (let i = 0; i <= T; i++) {
    const o = Math.min(i, T - 1) * pita * 2
    for (let b = 0; b < pita; b++) {
      const kuat = Math.exp(jepit(spek[o + b]!, -10, 4))
      re[b] = kuat * Math.cos(spek[o + pita + b]!)
      im[b] = kuat * Math.sin(spek[o + pita + b]!)
    }
    const g = balik(re, im)
    for (let k = 0; k < N; k++) {
      jumlah[i * lompat + k]! += g[k]! * hann[k]!
      bobot[i * lompat + k]! += hann[k]! ** 2
    }
  }
  const out = new Float32Array(lompat * T)
  for (let i = 0; i < out.length; i++) out[i] = bobot[i + N / 2]! > 1e-8 ? jepit(jumlah[i + N / 2]! / bobot[i + N / 2]!, -1, 1) : 0
  if (!depan && !belakang) return out
  const lamanya = (a: number[]) => lompat * a.reduce((x, y) => x + y, 0)
  const potong = out.slice(lamanya(lama.slice(0, depan)), out.length - lamanya(lama.slice(n - belakang)))
  for (let i = 0; i < 120 && i < potong.length; i++) {
    potong[i]! *= i / 120
    potong[potong.length - 1 - i]! *= i / 120
  }
  return potong
}
