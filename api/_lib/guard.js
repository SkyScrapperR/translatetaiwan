import { timingSafeEqual } from 'node:crypto'
import { DENIED, providers } from './ai.js'

const hits = new Map()

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })

/** Pembatas per alamat IP. Memori tiap instance terpisah, jadi ini rem, bukan tembok. */
export function limited(key, max, windowMs, now = Date.now()) {
  if (hits.size > 5000) hits.clear()
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= max) return true
  recent.push(now)
  hits.set(key, recent)
  return false
}

function samePin(a, b) {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Mengembalikan Response penolakan, atau null kalau permintaan boleh lanjut. */
export function guard(request, { max, bucket, env = process.env }) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  let originHost = null
  try {
    originHost = origin ? new URL(origin).host : null
  } catch {
    // Origin rusak dianggap situs lain.
  }
  if (!originHost || originHost !== host) return json({ error: 'asal' }, 403)
  const ip = (request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for') ?? 'lokal').split(',')[0].trim()
  // Dihitung sebelum PIN supaya PIN tidak bisa ditebak beruntun.
  if (limited(`${bucket}:${ip}`, max, 60_000)) return json({ error: 'batas' }, 429)
  if (env.APP_PIN && !samePin(request.headers.get('x-app-pin') ?? '', env.APP_PIN)) return json({ error: 'pin' }, 401)
  if (!providers(request, env).length) return json({ error: 'ai-belum-aktif' }, 503)
  return null
}

/** Hasil model menjadi jawaban HTTP. 503 berarti aplikasi sebaiknya langsung memakai mesin lain. */
export function respond(out) {
  if (out === DENIED) return json({ error: 'ai-ditolak' }, 503)
  return out ? json(out) : json({ error: 'ai-gagal' }, 502)
}

export async function body(request, maxBytes) {
  const raw = await request.text()
  if (raw.length > maxBytes) return null
  try {
    const d = JSON.parse(raw)
    return d && typeof d === 'object' ? d : null
  } catch {
    return null
  }
}
