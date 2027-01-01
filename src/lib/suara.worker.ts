/** Pengenal suara tinyasr di HP. Audio masuk 16 kHz mono; teks sementara keluar selagi bicara, hasil akhir dihitung ulang dari seluruh rekaman. */
export type KodeSuara = 'id' | 'zh' | 'en'
export type KeSuara =
  | { t: 'mesin'; wasm: string; cadangan: string; vad: Blob }
  | { t: 'muat'; kode: KodeSuara; model: Blob }
  | { t: 'mulai'; kode: KodeSuara; nama?: string }
  | { t: 'pcm'; x: Float32Array }
  | { t: 'selesai' }
  | { t: 'batal' }
export type DariSuara = { t: 'siap' } | { t: 'sementara'; teks: string } | { t: 'hasil'; teks: string } | { t: 'galat'; pesan: string }

interface Kata {
  text: string
  join?: boolean
}
type Peristiwa = { type: 'commit'; words: Kata[] } | { type: 'replace'; words: Kata[] } | { type: 'partial'; open: Kata[]; tail: Kata[] } | { type: 'eou' }
type Fn = (...a: number[]) => number
interface Mesin extends Record<string, unknown> {
  memory: WebAssembly.Memory
  tinyasr_alloc: Fn
  tinyasr_dealloc: Fn
  tinyasr_load: Fn
  tinyasr_clock: Fn
  tinyasr_session_new: Fn
  tinyasr_session_push: Fn
  tinyasr_session_free: Fn
  tinyasr_file_new: Fn
  tinyasr_file_set_context: Fn
  tinyasr_file_push: Fn
  tinyasr_file_finish: Fn
  tinyasr_file_next: Fn
  tinyasr_file_free: Fn
}

const BAHASA: Record<KodeSuara, string> = { id: 'id', zh: 'zh-Hant', en: 'en' }
// Nama tempat yang tidak dikenal model. Hanya nama: kata umum di sini malah bisa terulang sendiri di hasil.
const KONTEKS: Record<KodeSuara, string> = { zh: '雪霸休閒農場 五峰 竹東 觀霧', id: 'Zhudong Hsinchu Wufeng Sheipa', en: 'Zhudong Hsinchu Wufeng Sheipa' }
const BALOK = 4

const kirim = (m: DariSuara) => postMessage(m)
let x: Mesin
let vad: Uint8Array
const model = new Map<KodeSuara, number>()

const mem = () => new Uint8Array(x.memory.buffer)
function titip(b: Uint8Array): number {
  const p = x.tinyasr_alloc(b.length)
  mem().set(b, p)
  return p
}
function baca(p: number): string {
  const m = mem()
  let e = p
  while (m[e]) e++
  return new TextDecoder().decode(m.slice(p, e))
}
const nol = (s: string) => new TextEncoder().encode(s + '\0')
function dengan<T>(b: Uint8Array, f: (p: number) => T): T {
  const p = titip(b)
  try {
    return f(p)
  } finally {
    x.tinyasr_dealloc(p, b.length)
  }
}
const bytes = (a: Float32Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
const gabung = (w: Kata[]) => w.reduce((s, k) => s + (s && !k.join ? ' ' : '') + k.text, '')

async function buka(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

async function nyalakan(url: string, cadangan: string) {
  for (const u of [url, cadangan]) {
    const isi = await (await fetch(u)).arrayBuffer()
    // Versi "relaxed" lebih cepat, tapi belum semua browser mengerti.
    if (!WebAssembly.validate(isi)) continue
    const r = await WebAssembly.instantiate(isi, { env: { now: () => performance.now() / 1000 } })
    x = r.instance.exports as unknown as Mesin
    return
  }
  throw new Error('wasm tidak didukung')
}

function pasang(kode: KodeSuara, isi: Uint8Array) {
  const n = 256
  const err = x.tinyasr_alloc(n)
  const m = dengan(isi, (a) => dengan(vad, (v) => x.tinyasr_load(a, isi.length, v, vad.length, err, n)))
  const pesan = m ? '' : baca(err)
  x.tinyasr_dealloc(err, n)
  if (!m) throw new Error(pesan)
  model.set(kode, m)
}

function seluruh(kode: KodeSuara, pcm: Float32Array, nama: string): string {
  const n = 256
  const err = x.tinyasr_alloc(n)
  const f = dengan(nol(BAHASA[kode]), (l) => x.tinyasr_file_new(model.get(kode)!, l, BALOK, err, n))
  const pesan = f ? '' : baca(err)
  x.tinyasr_dealloc(err, n)
  if (!f) throw new Error(pesan)
  dengan(nol(`${KONTEKS[kode]} ${nama}`.trim()), (k) => x.tinyasr_file_set_context(f, k, 0, 0, 1.5))
  dengan(bytes(pcm), (p) => x.tinyasr_file_push(f, p, pcm.length))
  x.tinyasr_file_finish(f)
  const w: Kata[] = []
  for (let r = x.tinyasr_file_next(f); r; r = x.tinyasr_file_next(f)) w.push(...(JSON.parse(baca(r)) as Kata[]))
  x.tinyasr_file_free(f)
  return gabung(w).trim()
}

interface Sesi {
  kode: KodeSuara
  nama: string
  p: number
  semua: Float32Array[]
  antre: Float32Array[]
  kata: Kata[]
  jalan: boolean
}
let sesi: Sesi | null = null

function tutup() {
  if (sesi?.p) x.tinyasr_session_free(sesi.p)
  sesi = null
}

const napas = () => new Promise<void>((r) => setTimeout(r))

/** Teks sementara. Kalau HP tertinggal lebih dari 4 detik, bagian ini berhenti dan hasil akhir tetap lengkap. */
async function langsung(s: Sesi) {
  if (s.jalan || !s.p) return
  s.jalan = true
  while (sesi === s && s.antre.length) {
    if (s.antre.reduce((n, c) => n + c.length, 0) > 64_000) {
      x.tinyasr_session_free(s.p)
      s.p = 0
      break
    }
    const c = s.antre.shift()!
    let sementara: string | undefined
    for (const e of JSON.parse(baca(dengan(bytes(c), (p) => x.tinyasr_session_push(s.p, p, c.length)))) as Peristiwa[]) {
      if (e.type === 'commit') s.kata.push(...e.words)
      else if (e.type === 'replace') s.kata = e.words
      else if (e.type === 'partial') sementara = gabung([...s.kata, ...e.open, ...e.tail])
      if (e.type === 'commit') sementara = gabung(s.kata)
    }
    if (sementara !== undefined) kirim({ t: 'sementara', teks: sementara.trim() })
    await napas()
  }
  s.jalan = false
}

// Pesan dikerjakan berurutan, karena memuat model perlu waktu sementara suara sudah mulai masuk.
let urut: Promise<void> = Promise.resolve()
self.onmessage = (e: MessageEvent<KeSuara>) => {
  const m = e.data
  urut = urut.then(() => tangani(m)).catch((err) => kirim({ t: 'galat', pesan: String(err) }))
}

async function tangani(m: KeSuara) {
  switch (m.t) {
    case 'mesin':
      vad = await buka(m.vad)
      return nyalakan(m.wasm, m.cadangan)
    case 'muat':
      if (!model.has(m.kode)) pasang(m.kode, await buka(m.model))
      return kirim({ t: 'siap' })
    case 'mulai': {
      tutup()
      const n = 256
      const err = x.tinyasr_alloc(n)
      const p = dengan(nol(BAHASA[m.kode]), (l) => x.tinyasr_session_new(model.get(m.kode)!, l, x.tinyasr_clock(), BALOK, 0, err, n))
      x.tinyasr_dealloc(err, n)
      sesi = { kode: m.kode, nama: m.nama ?? '', p, semua: [], antre: [], kata: [], jalan: false }
      return
    }
    case 'pcm':
      if (!sesi) return
      sesi.semua.push(m.x)
      sesi.antre.push(m.x)
      void langsung(sesi)
      return
    case 'selesai': {
      if (!sesi) return
      const { kode, nama, semua } = sesi
      tutup()
      const pcm = new Float32Array(semua.reduce((n, c) => n + c.length, 0))
      let at = 0
      for (const c of semua) {
        pcm.set(c, at)
        at += c.length
      }
      return kirim({ t: 'hasil', teks: seluruh(kode, pcm, nama) })
    }
    case 'batal':
      return tutup()
  }
}
