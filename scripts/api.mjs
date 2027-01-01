import { existsSync } from 'node:fs'

/** Jembatan kecil dari http Node ke fungsi /api bergaya Request/Response milik Vercel. */
export async function handleApi(req, res) {
  const path = new URL(req.url, 'http://x').pathname
  const name = path.match(/^\/api\/([a-z]+)$/)?.[1]
  if (!name) return false
  const file = new URL(`../api/${name}.js`, import.meta.url)
  if (!existsSync(file)) {
    res.writeHead(404).end()
    return true
  }
  const mod = await import(file.href)
  const fn = mod[req.method]
  if (!fn) {
    res.writeHead(405).end()
    return true
  }
  const chunks = []
  for await (const c of req) chunks.push(c)
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
  const out = await fn(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }))
  res.writeHead(out.status, Object.fromEntries(out.headers))
  res.end(Buffer.from(await out.arrayBuffer()))
  return true
}
