import workletUrl from './rekam.worklet.js?url&no-inline'
import { isiBerkas, paketSiap, tinyRelaxedUrl, tinyUrl } from './paket'
import type { Dengar, Listening } from './speech'
import type { DariSuara, KeSuara, KodeSuara } from './suara.worker'

/** Mendengar tanpa internet: merekam lewat mikrofon, berhenti sendiri setelah hening, dan mengenali kata di HP. */
export const suaraSiap = () => paketSiap('suara')

let pekerja: Promise<Worker> | null = null
const termuat = new Map<KodeSuara, Promise<void>>()
let dengar: ((m: DariSuara) => void) | null = null
let istirahat: ReturnType<typeof setTimeout> | undefined
const kirim = (w: Worker, m: KeSuara, t: Transferable[] = []) => w.postMessage(m, t)
const mutlak = (u: string) => new URL(u, location.href).href

function tutup() {
  const p = pekerja
  pekerja = null
  termuat.clear()
  void p?.then((w) => w.terminate()).catch(() => {})
}

async function siapkan(kode: KodeSuara): Promise<Worker> {
  clearTimeout(istirahat)
  pekerja ??= (async () => {
    const vad = await isiBerkas('suara', 'vad')
    const w = new Worker(new URL('./suara.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<DariSuara>) => dengar?.(e.data)
    kirim(w, { t: 'mesin', wasm: mutlak(tinyRelaxedUrl), cadangan: mutlak(tinyUrl), vad })
    return w
  })()
  const w = await pekerja
  if (!termuat.has(kode)) {
    termuat.set(
      kode,
      isiBerkas('suara', kode).then((model) => kirim(w, { t: 'muat', kode, model })),
    )
  }
  await termuat.get(kode)
  return w
}

const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)

/** Mengubah laju rekaman ke 16 kHz kalau HP menolak laju itu. */
function ke16k(x: Float32Array, dari: number): Float32Array {
  if (dari === 16000) return x
  const out = new Float32Array(Math.round((x.length * 16000) / dari))
  const k = dari / 16000
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * k)
    const b = Math.min(x.length, Math.max(a + 1, Math.floor((i + 1) * k)))
    let s = 0
    for (let j = a; j < b; j++) s += x[j]!
    out[i] = s / (b - a)
  }
  return out
}

/** Menentukan kapan orang selesai bicara dari keras lemahnya suara, mengikuti bising sekitar. */
export function pendengarHening(o = { hening: 1.3, kosong: 8, maks: 40 }) {
  let latar = 0.01
  let puncak = 0
  let bicara = 0
  let diam = 0
  let total = 0
  return (kuat: number, detik: number): 'lanjut' | 'selesai' | 'kosong' => {
    total += detik
    const ambang = Math.max(0.006, latar * 2.5, puncak * 0.18)
    if (kuat > ambang) {
      bicara += detik
      diam = 0
      puncak = Math.max(puncak * 0.98, kuat)
    } else {
      diam += detik
      latar = latar * 0.9 + kuat * 0.1
    }
    if (total >= o.maks) return 'selesai'
    if (bicara < 0.25) return total >= o.kosong ? 'kosong' : 'lanjut'
    return diam >= o.hening ? 'selesai' : 'lanjut'
  }
}

const PESAN_MIC: Record<string, string> = {
  NotAllowedError: 'Mikrofon belum diizinkan. Buka izin situs di browser, lalu nyalakan mikrofon.',
  NotFoundError: 'Mikrofon tidak ditemukan.',
  NotReadableError: 'Mikrofon sedang dipakai aplikasi lain.',
}

export function dengarLokal(kode: KodeSuara, on: Dengar): Listening {
  let usai = false
  let berhenti = false
  let alir: MediaStream | undefined
  let w: Worker | undefined
  const tunggu: Float32Array[] = []
  // Dibuat langsung di dalam ketukan, karena browser menolak audio yang dimulai belakangan.
  const ctx = (() => {
    try {
      return new AudioContext({ sampleRate: 16000 })
    } catch {
      return new AudioContext()
    }
  })()
  const hening = pendengarHening()

  const lepas = () => {
    alir?.getTracks().forEach((t) => t.stop())
    if (ctx.state !== 'closed') void ctx.close()
    clearTimeout(istirahat)
    istirahat = setTimeout(tutup, 300_000)
  }
  const akhiri = (f: () => void) => {
    if (usai) return
    usai = true
    dengar = null
    lepas()
    f()
  }
  const stop = () => {
    if (berhenti || usai) return
    berhenti = true
    lepas()
    if (w) kirim(w, { t: 'selesai' })
  }

  void (async () => {
    try {
      const [s] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }),
        ctx.audioWorklet.addModule(workletUrl),
      ])
      alir = s
      if (usai || berhenti) {
        lepas()
        return akhiri(() => on.done(''))
      }
      await ctx.resume()
      const simpul = new AudioWorkletNode(ctx, 'rekam', { numberOfOutputs: 0 })
      simpul.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (usai || berhenti) return
        const x = ke16k(e.data, ctx.sampleRate)
        const k = hening(rms(x), x.length / 16000)
        if (w) kirim(w, { t: 'pcm', x }, [x.buffer])
        else tunggu.push(x)
        if (k === 'selesai') stop()
        else if (k === 'kosong') {
          if (w) kirim(w, { t: 'batal' })
          akhiri(() => on.error('Tidak terdengar suara. Ketuk lagi, lalu bicara lebih dekat.'))
        }
      }
      ctx.createMediaStreamSource(s).connect(simpul)
    } catch (e) {
      return akhiri(() => on.error(PESAN_MIC[(e as DOMException).name] ?? 'Mikrofon gagal dinyalakan. Ketik saja dulu, atau pakai mikrofon di keyboard.'))
    }
    try {
      const siap = await siapkan(kode)
      if (usai) return
      dengar = (m) => {
        if (m.t === 'sementara') on.interim(m.teks)
        else if (m.t === 'hasil') akhiri(() => on.done(m.teks))
        else if (m.t === 'galat') {
          tutup()
          akhiri(() => on.error('Pengenal suara di HP gagal jalan. Tutup aplikasi lain, lalu coba lagi.'))
        }
      }
      kirim(siap, { t: 'mulai', kode })
      for (const x of tunggu.splice(0)) kirim(siap, { t: 'pcm', x }, [x.buffer])
      w = siap
      if (berhenti) kirim(siap, { t: 'selesai' })
    } catch {
      tutup()
      akhiri(() => on.error('Pengenal suara di HP gagal dibuka. Cek paket suara di Pengaturan.'))
    }
  })()

  return {
    stop,
    cancel: () => {
      if (w) kirim(w, { t: 'batal' })
      akhiri(() => {})
    },
  }
}

/** Memuat model lebih awal, misalnya saat tab Ngobrol dibuka. */
export function hangatkanSuara(kode: KodeSuara[]) {
  if (suaraSiap()) void Promise.all(kode.map(siapkan)).catch(tutup)
}
