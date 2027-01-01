import { aiHeaders, TranslateError } from './engine'

export interface PhotoItem {
  zh: string
  arti: string
  harga?: number | null
  catatan?: string
  pantangan?: string[]
}
export interface PhotoResult {
  jenis: 'menu' | 'label' | 'papan' | 'dokumen' | 'chat' | 'lain'
  ringkasan: string
  items: PhotoItem[]
  peringatan: string[]
}

/** Foto HP bisa 10 MB; dikecilkan dulu supaya cepat terkirim di sinyal gunung. */
export async function shrink(file: Blob, max = 1600): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c.toDataURL('image/jpeg', 0.82)
}

export async function readPhoto(image: string, signal?: AbortSignal): Promise<PhotoResult> {
  if (!navigator.onLine) throw new TranslateError('offline', 'Baca foto butuh internet. Simpan fotonya, lalu pilih dari galeri saat sudah ada sinyal.')
  const res = await fetch('/api/photo', {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify({ image }),
    signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(50_000)]),
  }).catch((e) => {
    if (signal?.aborted) throw e
    throw new TranslateError('gagal', 'Foto tidak terkirim. Cek sinyal lalu coba lagi.')
  })
  if (res.status === 401) throw new TranslateError('pin', 'Baca foto butuh AI. Tempel kunci Groq gratis di Pengaturan, sekali saja.')
  if (res.status === 429) throw new TranslateError('batas', 'Terlalu banyak foto dalam waktu singkat. Tunggu satu menit.')
  if (res.status === 503 || res.status === 404) throw new TranslateError('pin', 'Baca foto butuh AI. Tempel kunci Groq gratis di Pengaturan, sekali saja.')
  if (!res.ok) throw new TranslateError('gagal', 'Foto gagal dibaca. Coba foto lebih dekat dan terang.')
  return res.json()
}
