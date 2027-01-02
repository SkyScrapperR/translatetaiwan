import workletUrl from './rekam.worklet.js?url&no-inline'
import { isiBerkas, paketSiap, tinyRelaxedUrl, tinyUrl } from './paket'
import type { Dengar, Listening } from './speech'
import { getState } from './store'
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
    // Pekerja yang mati karena memori habis tidak sempat mengirim pesan apa pun.
    w.onerror = () => {
      dengar?.({ t: 'galat', pesan: 'pekerja mati' })
      tutup()
    }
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

/**
 * Menentukan kapan orang selesai bicara dari keras lemahnya suara. Bising sekitar diukur dari bagian tersepi
 * 4 detik terakhir, lalu seluruh rekaman dinilai ulang dengan ukuran itu. Jadi kipas dapur tidak dianggap orang
 * bicara, dan orang yang langsung bicara begitu tombol diketuk tetap terhitung.
 */
export function pendengarHening(o = { hening: 1.3, kosong: 8, maks: 40 }) {
  const semua: [kuat: number, detik: number][] = []
  let total = 0
  return (kuat: number, detik: number): 'lanjut' | 'selesai' | 'kosong' => {
    semua.push([kuat, detik])
    total += detik
    if (total >= o.maks) return 'selesai'
    const baru = semua.slice(-Math.ceil(4 / detik)).map(([k]) => k).sort((a, b) => a - b)
    const latar = baru[Math.floor(baru.length * 0.15)]!
    const urut = semua.map(([k]) => k).sort((a, b) => a - b)
    const puncak = urut[Math.floor(urut.length * 0.95)]!
    const ambang = Math.max(0.006, latar * 1.8, puncak * 0.18)
    let bicara = 0
    let diam = 0
    for (const [k, d] of semua) {
      if (k > ambang) {
        bicara += d
        diam = 0
      } else diam += d
    }
    if (bicara < 0.25) return total >= o.kosong ? 'kosong' : 'lanjut'
    return diam >= o.hening ? 'selesai' : 'lanjut'
  }
}

const PESAN_MIC: Record<string, string> = {
  NotAllowedError: 'Mikrofon belum diizinkan. Buka izin situs di browser, lalu nyalakan mikrofon.',
  NotFoundError: 'Mikrofon tidak ditemukan.',
  NotReadableError: 'Mikrofon sedang dipakai aplikasi lain.',
}

/** Nama yang diajarkan pengguna membantu pengenal suara. Kata biasa tidak dikirim karena bisa muncul sendiri di hasil. */
const namaSendiri = (kode: KodeSuara) =>
  getState().istilah.filter(([id]) => /^\p{Lu}/u.test(id)).slice(0, 12).map(([id, zh]) => (kode === 'zh' ? zh : id)).join(' ')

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
  let terekam = 0

  let penjaga: ReturnType<typeof setTimeout> | undefined
  const tersembunyi = () => document.hidden && stop()
  const lepas = () => {
    document.removeEventListener('visibilitychange', tersembunyi)
    alir?.getTracks().forEach((t) => t.stop())
    if (ctx.state !== 'closed') void ctx.close()
    clearTimeout(istirahat)
    istirahat = setTimeout(tutup, 300_000)
  }
  const akhiri = (f: () => void) => {
    if (usai) return
    usai = true
    clearTimeout(penjaga)
    dengar = null
    lepas()
    f()
  }
  let sendiri = false
  let teks = ''
  let berubah = Infinity
  const stop = () => {
    if (berhenti || usai) return
    berhenti = true
    lepas()
    if (w) kirim(w, { t: 'selesai' })
    // Mengenali kata biasanya lebih cepat dari rekamannya. Jauh lebih lama dari itu berarti pengenalnya macet.
    penjaga = setTimeout(() => {
      tutup()
      akhiri(() => on.error('Pengenal suara di HP tidak menjawab. Coba sekali lagi.'))
    }, 30_000 + terekam * 2000)
  }

  void (async () => {
    try {
      const izin = navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      const [s] = await Promise.all([izin, ctx.audioWorklet.addModule(workletUrl)]).catch((e) => {
        // Mikrofon yang terlanjur menyala harus dimatikan walau bagian lain gagal.
        void izin.then((x) => x.getTracks().forEach((t) => t.stop())).catch(() => {})
        throw e
      })
      alir = s
      // Telepon masuk atau aplikasi lain merebut mikrofon: yang sudah terekam tetap diproses.
      s.getAudioTracks()[0]?.addEventListener('ended', () => stop())
      document.addEventListener('visibilitychange', tersembunyi)
      if (usai || berhenti) {
        lepas()
        return akhiri(() => on.done(''))
      }
      await ctx.resume()
      const simpul = new AudioWorkletNode(ctx, 'rekam', { numberOfOutputs: 0 })
      simpul.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (usai || berhenti) return
        const x = ke16k(e.data, ctx.sampleRate)
        terekam += x.length / 16000
        const k = hening(rms(x), x.length / 16000)
        if (w) kirim(w, { t: 'pcm', x }, [x.buffer])
        else tunggu.push(x)
        // Di tempat yang sangat bising, teks yang tidak bertambah lagi juga tanda orangnya sudah selesai.
        if (k === 'selesai' || performance.now() - berubah > 3500) stop()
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
        if (m.t === 'sementara') {
          if (m.teks && m.teks !== teks) berubah = performance.now()
          teks = m.teks
          on.interim(m.teks)
        } else if (m.t === 'hasil') akhiri(() => (m.teks || sendiri ? on.done(m.teks, true) : on.error('Suaranya belum jelas. Ulangi lebih dekat ke mikrofon.')))
        else if (m.t === 'galat') {
          tutup()
          akhiri(() => on.error('Pengenal suara di HP gagal jalan. Tutup aplikasi lain, lalu coba lagi.'))
        }
      }
      kirim(siap, { t: 'mulai', kode, nama: namaSendiri(kode) })
      for (const x of tunggu.splice(0)) kirim(siap, { t: 'pcm', x }, [x.buffer])
      w = siap
      if (berhenti) kirim(siap, { t: 'selesai' })
    } catch {
      tutup()
      akhiri(() => on.error('Pengenal suara di HP gagal dibuka. Cek paket suara di Pengaturan.'))
    }
  })()

  return {
    stop: () => {
      sendiri = true
      stop()
    },
    cancel: () => {
      if (w) kirim(w, { t: 'batal' })
      akhiri(() => {})
    },
  }
}

/** Mengenali rekaman yang sudah jadi, untuk Cek HP. */
export async function kenaliRekaman(kode: KodeSuara, x: Float32Array, laju: number): Promise<string> {
  const w = await siapkan(kode)
  return new Promise<string>((ok, gagal) => {
    dengar = (m) => {
      if (m.t === 'hasil') ok(m.teks)
      else if (m.t === 'galat') {
        tutup()
        gagal(new Error(m.pesan))
      }
    }
    const pcm = ke16k(x, laju)
    kirim(w, { t: 'mulai', kode })
    kirim(w, { t: 'pcm', x: pcm }, [pcm.buffer])
    kirim(w, { t: 'selesai' })
  }).finally(() => (dengar = null))
}

/** Memuat model lebih awal, misalnya saat tab Ngobrol dibuka. */
export function hangatkanSuara(kode: KodeSuara[]) {
  if (suaraSiap()) void Promise.all(kode.map(siapkan)).catch(tutup)
}
