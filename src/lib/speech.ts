import { getState } from './store'
import { dengarLokal, suaraSiap } from './suara-lokal'
import { LANGS, type Lang } from './types'
import { diamkan, siapkanPengeras, ucapMandarin } from './ucap'

const synth = typeof window === 'undefined' ? undefined : window.speechSynthesis
let voices: SpeechSynthesisVoice[] = []
const refresh = () => (voices = synth?.getVoices() ?? [])
refresh()
synth?.addEventListener?.('voiceschanged', refresh)

const tag = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase()

export function pickVoice(lang: Lang, list = voices): SpeechSynthesisVoice | undefined {
  const wanted = lang === 'zh' ? ['zh-tw', 'cmn-hant-tw', 'zh-hant', 'cmn-tw', 'zh-cn', 'cmn', 'zh'] : [LANGS[lang].suara.toLowerCase(), lang, ...(lang === 'id' ? ['in-id', 'ms'] : [])]
  for (const w of wanted) {
    const hits = list.filter((v) => tag(v).startsWith(w) && !/hk|yue/.test(tag(v)))
    if (hits.length) return hits.find((v) => v.localService) ?? hits[0]
  }
  return undefined
}

export const hasVoice = (lang: Lang) => !!pickVoice(lang)

/** iOS hanya mengizinkan suara yang dipicu ketukan; panggil ini di dalam ketukan sebelum menunggu jaringan. */
export function primeSpeech() {
  siapkanPengeras()
  if (!synth) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  synth.speak(u)
}

export function stopSpeaking() {
  synth?.cancel()
  diamkan()
}

// Suara HP yang sekali gagal biasanya gagal terus, jadi tidak ditunggu lagi sampai aplikasi dibuka ulang.
let suaraHpGagal = false
export const lupakanSuaraGagal = () => (suaraHpGagal = false)

function perluSuaraAplikasi(): boolean {
  const pilihan = getState().suaraMandarin
  if (pilihan !== 'auto') return pilihan === 'aplikasi'
  if (!synth || suaraHpGagal) return true
  refresh()
  // Daftar kosong berarti belum selesai dimuat, bukan tidak punya.
  const v = pickVoice('zh')
  return v ? !navigator.onLine && !v.localService : voices.length > 0
}

/** Mandarin selalu bisa diucapkan: kalau suara HP tidak ada atau diam saja, suara aplikasi menggantikan. */
export async function speak(text: string, lang: Lang, opts: { pelan?: boolean } = {}): Promise<void> {
  const aplikasi = () => ucapMandarin(text, opts.pelan ? 0.6 : getState().lajuSuara)
  if (lang !== 'zh') return suaraHp(text, lang, opts)
  if (perluSuaraAplikasi()) {
    synth?.cancel()
    return aplikasi()
  }
  siapkanPengeras()
  try {
    await suaraHp(text, lang, opts)
  } catch (e) {
    if (getState().suaraMandarin === 'hp') throw e
    suaraHpGagal = true
    await aplikasi()
  }
}

/** Mencoba suara Mandarin bawaan HP sebentar, untuk Cek HP. */
export async function cobaSuaraHp(): Promise<{ nama: string; lokal: boolean; taiwan: boolean; mulaiMs: number } | 'tidak-ada' | 'diam'> {
  refresh()
  const v = pickVoice('zh')
  if (!synth || !v) return 'tidak-ada'
  const a = performance.now()
  const ada = await new Promise<boolean>((ok) => {
    synth.cancel()
    const u = new SpeechSynthesisUtterance('你好')
    u.voice = v
    u.lang = v.lang
    const batas = setTimeout(() => ok(false), 4000)
    const jawab = (x: boolean) => () => (clearTimeout(batas), ok(x))
    u.onstart = jawab(true)
    u.onerror = jawab(false)
    synth.speak(u)
  })
  if (!ada) synth.cancel()
  return ada ? { nama: v.name, lokal: v.localService, taiwan: /tw|hant/i.test(v.lang), mulaiMs: performance.now() - a } : 'diam'
}

function suaraHp(text: string, lang: Lang, opts: { pelan?: boolean } = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!synth) return reject(new Error('Browser ini tidak punya suara.'))
    refresh()
    synth.cancel()
    diamkan()
    const u = new SpeechSynthesisUtterance(text)
    const v = pickVoice(lang)
    u.lang = LANGS[lang].suara
    if (v) u.voice = v
    u.rate = opts.pelan ? 0.55 : getState().lajuSuara
    let started = false
    const guard = setTimeout(() => {
      if (!started) {
        synth.cancel()
        reject(new Error(lang === 'zh' ? 'Suara tidak keluar. Cek volume media, lalu pasang suara "Mandarin (Taiwan)" di pengaturan teks-ke-ucapan HP.' : 'Suara tidak keluar. Cek volume media HP.'))
      }
    }, lang === 'zh' && getState().suaraMandarin === 'auto' ? 2500 : 5000)
    u.onstart = () => {
      started = true
      clearTimeout(guard)
    }
    u.onend = () => {
      clearTimeout(guard)
      resolve()
    }
    u.onerror = (e) => {
      clearTimeout(guard)
      if (e.error === 'canceled' || e.error === 'interrupted') resolve()
      else reject(new Error('Suara gagal diputar di HP ini.'))
    }
    synth.speak(u)
  })
}

// --- Mendengar ---------------------------------------------------------------

interface Recognition extends EventTarget {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  onspeechstart: (() => void) | null
  onspeechend: (() => void) | null
}
type RecognitionCtor = new () => Recognition

const Ctor = () => {
  const w = globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const canListen = () => !!Ctor() || suaraSiap()

const PESAN: Record<string, string> = {
  'not-allowed': 'Mikrofon belum diizinkan. Buka izin situs di browser, lalu nyalakan mikrofon.',
  'service-not-allowed': 'HP ini menolak input suara di aplikasi. Pakai tombol mikrofon di keyboard.',
  'no-speech': 'Tidak terdengar suara. Ketuk lagi, lalu bicara lebih dekat.',
  'audio-capture': 'Mikrofon tidak ditemukan.',
  network: 'Mikrofon ini butuh internet. Pasang paket suara di Pengaturan supaya jalan tanpa sinyal.',
  'language-not-supported': 'Bahasa ini belum didukung input suara di HP kamu.',
}

export interface Listening {
  stop(): void
  cancel(): void
}
export interface Dengar {
  interim(t: string): void
  /** `diHp` berarti dikenali paket suara di HP, bukan layanan browser. */
  done(t: string, diHp?: boolean): void
  error(msg: string): void
  /** Pemberitahuan selagi masih mendengarkan, misalnya pindah ke paket suara. */
  kabar?(msg: string): void
}

// Setelah pengenal suara browser macet, beberapa menit berikutnya langsung memakai paket di HP.
let macetSampai = 0
export const lupakanMacet = () => (macetSampai = 0)
const sinyalLemah = () => /2g/.test((globalThis.navigator as Navigator & { connection?: { effectiveType?: string } })?.connection?.effectiveType ?? '')

/**
 * Dengan internet memakai pengenal suara browser. Tanpa internet, saat sinyal lemah, atau kalau pengguna
 * mengutamakan HP, memakai paket suara. Kalau sinyal putus atau macet di tengah, pindah sendiri ke paket suara.
 */
export function listen(lang: Lang, on: Dengar): Listening | null {
  stopSpeaking()
  const lokal = suaraSiap()
  if (lokal && (!navigator.onLine || getState().utamakanHp || !Ctor() || sinyalLemah() || Date.now() < macetSampai)) return dengarLokal(lang, on)
  if (!Ctor()) {
    on.error('Browser ini belum mendukung input suara. Pasang paket suara di Pengaturan, atau pakai mikrofon di keyboard.')
    return null
  }
  let batal = false
  let kini: Listening | null = null
  kini = dengarBrowser(lang, on, lokal ? () => {
    if (batal) return
    macetSampai = Date.now() + 3 * 60_000
    on.interim('')
    on.kabar?.('Sinyalnya lemah, sekarang didengar di HP. Ulangi kalimatnya.')
    kini = dengarLokal(lang, on)
  } : undefined)
  return kini && {
    stop: () => kini?.stop(),
    cancel: () => {
      batal = true
      kini?.cancel()
    },
  }
}

/** Sebagian HP Android mengirim potongan yang mengulang dari awal: "halo", "halo apa", "halo apa kabar". */
export function gabungHasil(potong: string[], lang: Lang): string {
  let t = ''
  for (const x of potong.map((p) => p.replace(/\s+/g, ' ').trim())) {
    if (!x) continue
    if (t && x.toLowerCase().startsWith(t.toLowerCase())) t = x
    else t += (t && lang !== 'zh' ? ' ' : '') + x
  }
  return t
}

/** Batas tunggu sebelum pengenal browser dianggap macet: setelah orang mulai bicara, dan setelah ia selesai. */
const TUNGGU_KATA = 4000
const TUNGGU_AKHIR = 5000

function dengarBrowser(lang: Lang, on: Dengar, pindah?: () => void): Listening | null {
  const r = new (Ctor()!)()
  r.lang = LANGS[lang].suara
  r.interimResults = true
  r.continuous = false
  r.maxAlternatives = 1
  let text = ''
  let over = false
  let dihenti = false
  let adaSuara = false
  const mulai = performance.now()
  let jaga: ReturnType<typeof setTimeout> | undefined
  const finish = (fn: () => void) => {
    if (over) return
    over = true
    clearTimeout(jaga)
    fn()
  }
  const macet = () =>
    finish(() => {
      if (text) {
        r.abort()
        return on.done(text)
      }
      if (!pindah) {
        r.abort()
        return on.error(PESAN.network!)
      }
      // Mikrofon baru bisa dipakai lagi setelah browser melepasnya.
      let sudah = false
      const lanjut = () => {
        if (sudah) return
        sudah = true
        pindah()
      }
      r.onend = lanjut
      setTimeout(lanjut, 700)
      r.abort()
    })
  const pasangJaga = (ms: number) => {
    clearTimeout(jaga)
    if (!over) jaga = setTimeout(macet, ms)
  }
  r.onspeechstart = () => {
    adaSuara = true
    if (!text) pasangJaga(TUNGGU_KATA)
  }
  r.onspeechend = () => pasangJaga(TUNGGU_AKHIR)
  r.onresult = (e) => {
    // Potongan terakhir bisa datang setelah dibatalkan, lalu menimpa kalimat yang sedang diketik.
    if (over) return
    text = gabungHasil(Array.from(e.results, (x) => x[0]!.transcript), lang)
    pasangJaga(10_000)
    on.interim(text)
  }
  r.onerror = (e) => {
    if (e.error === 'aborted') return finish(() => on.done(text))
    if (pindah && ['network', 'service-not-allowed', 'language-not-supported'].includes(e.error)) return finish(pindah)
    finish(() => on.error(PESAN[e.error] ?? 'Input suara gagal. Ketik saja dulu, atau pakai mikrofon di keyboard.'))
  }
  r.onend = () => {
    if (text || dihenti) return finish(() => on.done(text))
    // Berhenti seketika tanpa mendengar apa pun berarti layanannya yang tidak jalan, bukan orangnya yang diam.
    if (pindah && !adaSuara && performance.now() - mulai < 1500) return finish(pindah)
    finish(() => on.error(PESAN['no-speech']!))
  }
  try {
    r.start()
  } catch {
    finish(() => on.error('Mikrofon sedang dipakai. Tunggu sebentar lalu coba lagi.'))
    return null
  }
  return {
    stop: () => {
      dihenti = true
      r.stop()
      pasangJaga(TUNGGU_AKHIR)
    },
    cancel: () => {
      over = true
      clearTimeout(jaga)
      r.abort()
    },
  }
}
