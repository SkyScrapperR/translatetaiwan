/** Membuat src/data/paket.ts dari file model yang sudah diunduh: node scripts/hash-paket.mjs <file.gguf> */
import { createHash } from 'node:crypto'
import { open, writeFile } from 'node:fs/promises'

const POTONG = 16 * 1024 * 1024
const f = await open(process.argv[2])
const { size } = await f.stat()
const hash = []
const buf = Buffer.alloc(POTONG)
for (let at = 0; at < size; at += POTONG) {
  const { bytesRead } = await f.read(buf, 0, Math.min(POTONG, size - at), at)
  hash.push(createHash('sha256').update(buf.subarray(0, bytesRead)).digest('hex'))
}
await f.close()
await writeFile(new URL('../src/data/paket.ts', import.meta.url), `// Dibuat oleh scripts/hash-paket.mjs. Model Tencent Hy-MT3 1.8B (Apache-2.0), versi ringkas buatan mradermacher.
export const PAKET = {
  url: 'https://huggingface.co/mradermacher/Hy-MT3-1.8B-i1-GGUF/resolve/cd6e3cb93f4c2d90bcc474d1f2fd95ec2d52c2af/Hy-MT3-1.8B.i1-Q4_K_S.gguf',
  folder: 'paket-hymt3-q4ks',
  total: ${size},
  potong: ${POTONG},
  sha256: [
${hash.map((h) => `    '${h}',`).join('\n')}
  ],
}
`)
console.log(size, 'byte,', hash.length, 'potongan')
