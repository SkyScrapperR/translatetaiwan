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

/** Menebak arah dari hurufnya, supaya menempel chat Mandarin tidak perlu menukar bahasa dulu. */
export function arahTeks(teks: string, dir: { from: Lang; to: Lang }): { from: Lang; to: Lang } {
  const han = (teks.match(/\p{Script=Han}/gu) ?? []).length
  const latin = (teks.match(/\p{Script=Latin}+/gu) ?? []).length
  if (dir.from !== 'zh' && han > latin) return { from: 'zh', to: dir.from }
  if (dir.from === 'zh' && !han && latin) return { from: dir.to === 'zh' ? 'id' : dir.to, to: 'zh' }
  return dir
}
