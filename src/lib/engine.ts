import { deviceState, deviceTranslate } from './device'
import { exactPhrase } from './match'
import { getState } from './store'
import type { Engine, Lang, Tone, Translation } from './types'

export class TranslateError extends Error {
  constructor(public kode: 'pin' | 'offline' | 'gagal' | 'batas', message: string) {
    super(message)
  }
}

export interface Request {
  text: string
  from: Lang
  to: Lang
  tone: Tone
  signal?: AbortSignal
}

export const MAX_CHARS = 1000
// Kalau server bilang AI belum dipasang, jangan tanya lagi terus-menerus.
let aiOffUntil = 0
export const aiRejected = () => Date.now() < aiOffUntil

export function aiHeaders(): Record<string, string> {
  const { pin, kunciGroq } = getState()
  return { 'content-type': 'application/json', ...(pin ? { 'x-app-pin': pin } : {}), ...(kunciGroq ? { 'x-groq-key': kunciGroq } : {}) }
}

/** Membersihkan hasil tempel, lalu menjelaskan kalau yang ditempel bukan kunci Groq. */
export function checkKey(raw: string): { key: string } | { salah: string } {
  const key = raw.trim().replace(/^(GROQ_API_KEY\s*=\s*)?["']?/, '').replace(/["']$/, '').trim()
  if (key.startsWith('xai-')) return { salah: 'Itu kunci Grok milik xAI. Yang dibutuhkan kunci Groq, awalannya gsk_.' }
  if (!/^gsk_[A-Za-z0-9_-]{16,200}$/.test(key)) return { salah: 'Ini belum seperti kunci Groq. Awalannya gsk_ dan disalin utuh tanpa spasi.' }
  return { key }
}

/** Mencoba kunci yang tersimpan dengan satu kalimat pendek. */
export async function testAi(): Promise<{ ok: true; hasil: string } | { ok: false; pesan: string }> {
  aiOffUntil = 0
  try {
    const t = await viaAi({ text: 'Kuncinya sudah terpasang, terima kasih banyak ya', from: 'id', to: 'zh', tone: 'umum' })
    return { ok: true, hasil: t.text }
  } catch (e) {
    if (e instanceof TranslateError || aiRejected()) return { ok: false, pesan: 'Kuncinya ditolak Groq. Mungkin sudah dihapus atau tersalin sebagian. Buat yang baru lalu tempel lagi.' }
    return { ok: false, pesan: 'Kunci tersimpan, tapi Groq belum menjawab. Cek internet, atau tunggu satu menit lalu coba terjemahkan.' }
  }
}

async function viaAi(r: Request): Promise<Omit<Translation, 'source' | 'from' | 'to' | 'engine'>> {
  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify({ text: r.text, from: r.from, to: r.to, tone: r.tone }),
    signal: AbortSignal.any([...(r.signal ? [r.signal] : []), AbortSignal.timeout(20_000)]),
  })
  if (res.status === 401) throw new TranslateError('pin', 'AI belum aktif. Tempel kunci Groq di Pengaturan.')
  if (!res.ok) {
    if (res.status === 503 || res.status === 404) aiOffUntil = Date.now() + 5 * 60_000
    throw new Error('ai ' + res.status)
  }
  const d = await res.json()
  if (typeof d?.translation !== 'string' || !d.translation.trim()) throw new Error('ai kosong')
  const text = r.to === 'zh' ? await (await import('./tradisional')).toTaiwan(d.translation.trim()) : d.translation.trim()
  return { text, back: d.back || undefined, tip: d.tip || undefined }
}

const MM: Record<Lang, string> = { id: 'id', en: 'en', zh: 'zh-TW' }

async function mmOnce(text: string, from: Lang, to: Lang, signal?: AbortSignal): Promise<string> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${MM[from]}|${MM[to]}`
  const res = await fetch(url, { signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(12_000)]) })
  const d = await res.json()
  const out: string = d?.responseData?.translatedText ?? ''
  // Kuota habis dikirim sebagai "hasil terjemahan"; jangan sampai tampil ke pengguna.
  if (+d?.responseStatus !== 200 || !out || /MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(out)) throw new Error('mymemory')
  if (to !== 'zh') return out
  const { toTaiwan } = await import('./tradisional')
  return toTaiwan(out)
}

export async function translate(r: Request): Promise<Translation> {
  const text = r.text.trim()
  const done = (engine: Engine, out: { text: string; back?: string; tip?: string }): Translation => ({
    ...out, engine, source: text, from: r.from, to: r.to,
  })

  const hit = exactPhrase(text, r.from)
  if (hit) return done('frasa', { text: hit[r.to], tip: hit.note })

  const s = getState()
  const online = navigator.onLine
  let pinError: TranslateError | undefined
  let tanpaAi = false

  const ai = async () => {
    if (!online) return
    if (aiRejected()) {
      tanpaAi = true
      return
    }
    try {
      return done('ai', await viaAi({ ...r, text }))
    } catch (e) {
      if (r.signal?.aborted) throw e
      if (e instanceof TranslateError) pinError = e
      tanpaAi = !!pinError || aiRejected()
    }
  }
  const hp = async () => {
    try {
      if ((await deviceState(r.from, r.to)) !== 'siap') return
      const out = await deviceTranslate(text, r.from, r.to)
      const back = (await deviceState(r.to, r.from)) === 'siap' ? await deviceTranslate(out, r.to, r.from).catch(() => undefined) : undefined
      return done('hp', { text: out, back })
    } catch {
      return
    }
  }
  const mm = async () => {
    if (!online || !s.pakaiMyMemory || new TextEncoder().encode(text).length > 500) return
    try {
      const out = await mmOnce(text, r.from, r.to, r.signal)
      const back = await mmOnce(out, r.to, r.from, r.signal).catch(() => undefined)
      return done('mymemory', { text: out, back })
    } catch (e) {
      if (r.signal?.aborted) throw e
    }
  }

  // Tanpa internet, hasil lama untuk kalimat yang sama lebih berguna daripada pesan gagal.
  const past = () => s.riwayat.find((h) => h.source === text && h.from === r.from && h.to === r.to)

  for (const step of s.utamakanHp ? [hp, ai, mm] : [ai, hp, mm]) {
    const out = await step()
    if (r.signal?.aborted) throw new DOMException('dibatalkan', 'AbortError')
    if (out) return tanpaAi ? { ...out, perluKunci: true } : out
  }
  const old = past()
  if (old) return old
  if (pinError) throw pinError
  throw online
    ? new TranslateError('gagal', 'Semua mesin terjemahan sedang tidak menjawab. Coba lagi, atau pakai frasa di bawah.')
    : new TranslateError('offline', 'Tidak ada internet. Frasa siap pakai tetap bisa dibuka di tab Frasa.')
}
