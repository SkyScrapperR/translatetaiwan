import { getState } from './store'
import { LANGS, type Lang } from './types'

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
  if (!synth) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  synth.speak(u)
}

export function stopSpeaking() {
  synth?.cancel()
}

export function speak(text: string, lang: Lang, opts: { pelan?: boolean } = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!synth) return reject(new Error('Browser ini tidak punya suara.'))
    refresh()
    synth.cancel()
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
    }, 5000)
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
}
type RecognitionCtor = new () => Recognition

const Ctor = () => {
  const w = globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const canListen = () => !!Ctor()

const PESAN: Record<string, string> = {
  'not-allowed': 'Mikrofon belum diizinkan. Buka izin situs di browser, lalu nyalakan mikrofon.',
  'service-not-allowed': 'HP ini menolak input suara di aplikasi. Pakai tombol mikrofon di keyboard.',
  'no-speech': 'Tidak terdengar suara. Ketuk lagi, lalu bicara lebih dekat.',
  'audio-capture': 'Mikrofon tidak ditemukan.',
  network: 'Input suara butuh internet. Ketik saja dulu, atau pakai mikrofon di keyboard.',
  'language-not-supported': 'Bahasa ini belum didukung input suara di HP kamu.',
}

export interface Listening {
  stop(): void
  cancel(): void
}

export function listen(lang: Lang, on: { interim(t: string): void; done(t: string): void; error(msg: string): void }): Listening | null {
  const C = Ctor()
  if (!C) {
    on.error('Browser ini belum mendukung input suara. Pakai tombol mikrofon di keyboard.')
    return null
  }
  stopSpeaking()
  const r = new C()
  r.lang = LANGS[lang].suara
  r.interimResults = true
  r.continuous = false
  r.maxAlternatives = 1
  let text = ''
  let over = false
  const finish = (fn: () => void) => {
    if (over) return
    over = true
    fn()
  }
  r.onresult = (e) => {
    text = Array.from(e.results, (x) => x[0]!.transcript).join(lang === 'zh' ? '' : ' ').replace(/ {2,}/g, ' ').trim()
    on.interim(text)
  }
  r.onerror = (e) => {
    if (e.error === 'aborted') return finish(() => on.done(text))
    finish(() => on.error(PESAN[e.error] ?? 'Input suara gagal. Ketik saja dulu, atau pakai mikrofon di keyboard.'))
  }
  r.onend = () => finish(() => on.done(text))
  try {
    r.start()
  } catch {
    finish(() => on.error('Mikrofon sedang dipakai. Tunggu sebentar lalu coba lagi.'))
    return null
  }
  return {
    stop: () => r.stop(),
    cancel: () => {
      over = true
      r.abort()
    },
  }
}
