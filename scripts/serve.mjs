/** Server lokal untuk hasil build, memakai header keamanan yang sama dengan vercel.json. */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { handleApi } from './api.mjs'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' }
const conf = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
const common = Object.fromEntries(conf.headers[0].headers.map((h) => [h.key, h.value]))
const root = new URL('../dist/', import.meta.url).pathname

export const server = createServer(async (req, res) => {
  if (await handleApi(req, res)) return
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  const file = join(root, path === '/' ? 'index.html' : path)
  try {
    const data = await readFile(file)
    res.writeHead(200, { ...common, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(data)
  } catch {
    res.writeHead(404, common).end('Tidak ada')
  }
})

const port = +(process.env.PORT ?? 3000)
server.listen(port, () => console.log(`http://localhost:${port}`))
