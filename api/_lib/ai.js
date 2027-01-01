/**
 * Pemanggil model AI lewat format OpenAI Chat Completions.
 * Di Vercel tidak perlu kunci sama sekali: token OIDC proyek dikirim di header
 * x-vercel-oidc-token dan diterima oleh AI Gateway.
 */
const list = (s, fallback) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : fallback)

export function providers(request, env = process.env) {
  const out = []
  if (env.GEMINI_API_KEY) {
    out.push({
      url: env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai',
      key: env.GEMINI_API_KEY,
      // Model ini suka berpikir panjang; untuk menerjemahkan, jawaban cepat lebih berguna.
      extra: { reasoning_effort: 'minimal' },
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
    return null
  }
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
  for (const p of providers(request)) {
    for (const model of p.models) {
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
              max_tokens: maxTokens,
              messages: [
                { role: 'system', content: system },
                { role: 'user', content },
              ],
              ...(strict ? p.extra : {}),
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
