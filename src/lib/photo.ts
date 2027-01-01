import { aiHeaders, TranslateError } from './engine'

export interface PhotoItem {
  zh: string
  arti: string
  harga?: number | null
  catatan?: string
  pantangan?: string[]
  /** Letak di foto, dalam bagian dari lebar dan tinggi foto. Hanya ada kalau dibaca di HP. */
  kotak?: { x: number; y: number; w: number; h: number; sudut: number; tegak: boolean; baris: number; batas?: number }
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
  if (!navigator.onLine) throw new TranslateError('offline', 'Tidak ada internet. Saat ada Wi-Fi, pasang pembaca foto di bawah supaya jalan tanpa sinyal.')
  const res = await fetch('/api/photo', {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify({ image }),
    signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(50_000)]),
  }).catch((e) => {
    if (signal?.aborted) throw e
    throw new TranslateError('gagal', 'Foto tidak terkirim. Cek sinyal lalu coba lagi.')
  })
  if (res.status === 401) throw new TranslateError('pin', 'Pasang pembaca foto di bawah, atau tempel kunci AI di Pengaturan.')
  if (res.status === 429) throw new TranslateError('batas', 'Terlalu banyak foto dalam waktu singkat. Tunggu satu menit.')
  if (res.status === 503 || res.status === 404) throw new TranslateError('pin', 'Pasang pembaca foto di bawah, atau tempel kunci AI di Pengaturan.')
  if (!res.ok) throw new TranslateError('gagal', 'Foto gagal dibaca. Coba foto lebih dekat dan terang.')
  return res.json()
}
