import { timingSafeEqual } from 'node:crypto'

/**
 * Pemanggil model AI lewat format OpenAI Chat Completions.
 * Kunci bisa datang dari pengguna (ditempel di aplikasi, tersimpan di HP-nya saja)
 * atau dari variabel server. Kunci pengguna tidak pernah disimpan atau dicatat di sini.
 */
const list = (s, fallback) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : fallback)

const groq = (key, env) => ({
  url: env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
  key,
  // Jatah gratis dihitung per model, jadi model berikutnya menjadi cadangan saat yang pertama habis.
  models: list(env.GROQ_MODELS, ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']),
  vision: (m) => !m.startsWith('openai/'),
  extra: (m) => ({ reasoning_effort: m.startsWith('openai/') ? 'low' : 'none' }),
  // Batas gratisnya 8.000 token per menit, termasuk ruang jawaban yang dipesan.
  maxTokens: 4800,
})

export function userKey(request) {
  const k = request.headers.get('x-groq-key') ?? ''
  return /^gsk_[A-Za-z0-9_-]{16,200}$/.test(k) ? k : null
}

/** Benar kalau pemanggil boleh memakai jatah AI milik server. */
export function pinOk(request, env = process.env) {
  if (!env.APP_PIN) return true
  const x = Buffer.from(request.headers.get('x-app-pin') ?? '')
  const y = Buffer.from(env.APP_PIN)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function providers(request, env = process.env) {
  const out = []
  const own = userKey(request)
  if (own) out.push(groq(own, env))
  if (!pinOk(request, env)) return out
  if (env.GROQ_API_KEY) out.push(groq(env.GROQ_API_KEY, env))
  if (env.GEMINI_API_KEY) {
    out.push({
      url: env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai',
      key: env.GEMINI_API_KEY,
      // Model ini suka berpikir panjang; untuk menerjemahkan, jawaban cepat lebih berguna.
      extra: () => ({ reasoning_effort: 'minimal' }),
      models: list(env.GEMINI_MODELS, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash']),
    })
  }
  const gateway = env.AI_GATEWAY_API_KEY || request.headers.get('x-vercel-oidc-token') || env.VERCEL_OIDC_TOKEN
  if (gateway) {
    out.push({
      url: env.AI_GATEWAY_BASE_URL || 'https://ai-gateway.vercel.sh/v1',
      key: gateway,
      models: list(env.AI_MODELS, ['google/gemini-3.1-flash-lite', 'google/gemini-2.5-flash-lite', 'alibaba/qwen3.7-flash']),
    })
  }
  return out
}

export function parseJson(text) {
  if (typeof text !== 'string') return null
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return rescue(text.slice(start, end + 1))
  }
}

/** Menu panjang bisa terpotong di tengah jawaban; selamatkan hidangan yang sudah lengkap. */
function rescue(text) {
  const open = text.indexOf('"items"')
  if (open < 0) return null
  for (let at = text.lastIndexOf('}'); at > open; at = text.lastIndexOf('}', at - 1)) {
    try {
      return JSON.parse(text.slice(0, at + 1) + ']}')
    } catch {
      // Coba potong sebelum hidangan ini.
    }
  }
  return null
}

/** Semua penyedia menolak akun ini (kartu, kredit, atau kunci), jadi mencoba lagi percuma. */
export const DENIED = Symbol('ditolak')

/**
 * Mencoba tiap model berurutan sampai ada jawaban yang lolos `check`.
 * Mengembalikan null kalau semuanya gagal, atau DENIED kalau semuanya ditolak penyedia.
 */
export async function askJson(request, { system, content, schema, name, maxTokens, check, perTry = 12_000, total = 24_000 }) {
  const deadline = Date.now() + total
  let denied = true
  const hasImage = Array.isArray(content)
  for (const p of providers(request)) {
    for (const model of p.models) {
      if (hasImage && p.vision && !p.vision(model)) continue
      for (const strict of [true, false]) {
        const left = deadline - Date.now()
        if (left < 1500) return null
        let res
        try {
          res = await fetch(`${p.url}/chat/completions`, {
            method: 'POST',
            headers: { authorization: `Bearer ${p.key}`, 'content-type': 'application/json' },
            body: JSON.stringify({
              model,
              max_tokens: Math.min(maxTokens, p.maxTokens ?? maxTokens),
              messages: [
                { role: 'system', content: system },
                { role: 'user', content },
              ],
              ...(strict ? p.extra?.(model) : {}),
              response_format: strict ? { type: 'json_schema', json_schema: { name, strict: true, schema } } : { type: 'json_object' },
            }),
            signal: AbortSignal.timeout(Math.min(perTry, left)),
          })
        } catch (e) {
          console.warn('ai', model, e?.name)
          denied = false
          break
        }
        if (![401, 402, 403].includes(res.status)) denied = false
        if (res.ok) {
          const d = await res.json().catch(() => null)
          const out = check(parseJson(d?.choices?.[0]?.message?.content))
          if (out) return out
          console.warn('ai', model, 'jawaban tidak sesuai bentuk')
          break
        }
        const why = (await res.json().catch(() => null))?.error
        console.warn('ai', model, res.status, why?.type ?? '', String(why?.message ?? '').slice(0, 300))
        // 400 biasanya karena model menolak skema ketat; ulangi sekali tanpa skema.
        if (res.status !== 400) break
      }
    }
  }
  return denied ? DENIED : null
}
