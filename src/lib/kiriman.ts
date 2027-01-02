import type { Lang } from './types'

/** Teks atau foto yang dibagikan dari LINE, galeri, atau aplikasi lain. Service worker menaruhnya, halaman mengambilnya sekali. */
export interface Kiriman {
  teks: string
  foto?: File
}

async function ambil(): Promise<Kiriman | null> {
  if (!new URLSearchParams(location.search).has('kiriman')) return null
  history.replaceState(null, '', '/' + location.hash)
  try {
    const c = await caches.open('kiriman')
    const [teks, foto] = await Promise.all([c.match('/kiriman/teks'), c.match('/kiriman/foto')])
    const hasil: Kiriman = { teks: (await teks?.text())?.replace(/https?:\/\/\S+/g, '').trim() ?? '' }
    const isi = await foto?.blob()
    if (isi?.size) hasil.foto = new File([isi], 'kiriman', { type: isi.type })
    await caches.delete('kiriman')
    return hasil.teks || hasil.foto ? hasil : null
  } catch {
    return null
  }
}

let sekali: Promise<Kiriman | null> | undefined
export const ambilKiriman = () => (sekali ??= ambil())

// Kata yang hanya ada di salah satu bahasa. "air", "hut", atau "main" sengaja tidak dipakai karena ada di keduanya.
const KHAS_EN = /^(?:the|is|are|was|were|you|your|my|we|they|he|she|it|its|what|where|when|how|why|who|which|can|could|would|will|please|have|has|do|does|did|dont|don't|i'm|i|to|of|and|for|with|this|that|there|not|no|at|from|need|want|like|some|any|be|if|but|so|our|me)$/
const KHAS_ID = /^(?:yang|di|ke|dari|ini|itu|saya|aku|kamu|kami|kita|dia|mereka|ada|tidak|nggak|gak|ga|enggak|mau|bisa|sudah|udah|belum|apa|berapa|mana|dan|atau|untuk|buat|dengan|sama|jangan|tolong|jam|besok|boleh|kak|pak|bu|ya|sih|dong|lagi|juga|harus|karena|kalau|kalo|nya)$/

/** Tamu kadang menulis English, padahal pilihannya masih Indonesia. Hanya kalau jelas sekali. */
function inggris(teks: string): boolean {
  const kata = teks.toLowerCase().match(/[a-z']+/g) ?? []
  const en = kata.filter((k) => KHAS_EN.test(k)).length
  return en >= 2 && en / kata.length >= 0.3 && !kata.some((k) => KHAS_ID.test(k))
}

/** Menebak arah dari hurufnya, supaya menempel chat Mandarin tidak perlu menukar bahasa dulu. */
export function arahTeks(teks: string, dir: { from: Lang; to: Lang }): { from: Lang; to: Lang } {
  const han = (teks.match(/\p{Script=Han}/gu) ?? []).length
  const latin = (teks.match(/\p{Script=Latin}+/gu) ?? []).length
  if (dir.from !== 'zh' && han > latin) return { from: 'zh', to: dir.from }
  if (dir.from === 'zh' && !han && latin) return { from: dir.to === 'zh' ? 'id' : dir.to, to: 'zh' }
  if (dir.from === 'id' && !han && inggris(teks)) return { from: 'en', to: dir.to === 'en' ? 'id' : dir.to }
  return dir
}
