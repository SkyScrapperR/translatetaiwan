import { awalan, betulkanEjaan, istilah, rapikan, susunPerintah } from './istilah'
import { cariKoreksi } from './koreksi'
import { cariFrasa } from './match'
import { kataLepas } from './periksa'
import type { Lang } from './types'

export interface Alur {
  sendiri?: [id: string, zh: string][]
  sopan?: boolean
  /** Menjalankan model sekali. `ulang` berarti percobaan kedua karena ada kata yang hilang. */
  jalan(perintah: string, ulang: boolean): Promise<string>
}

/**
 * Satu bagian teks: terjemahkan, periksa kata pentingnya, dan kalau ada yang hilang ulangi sekali dengan kata itu
 * sebagai istilah. Hasil kedua hanya dipakai kalau memang lebih lengkap.
 */
export async function terjemahBagian(asal: string, from: Lang, to: Lang, o: Alur): Promise<string> {
  const [depan, bagian] = awalan(asal)
  if (depan) return depan + (cariKoreksi(bagian, from, to) ?? cariFrasa(bagian, from, to)?.teks ?? (await terjemahBagian(bagian, from, to, o)))
  const acuan = istilah(bagian, from, to, o.sendiri)
  const bersihkan = async (mentah: string, pakai: [string, string][]) => {
    const t = rapikan(mentah, bagian, to, o.sopan)
    return betulkanEjaan(to === 'zh' ? rapikan(await (await import('./tradisional')).toTaiwan(t), bagian, to, o.sopan) : t, pakai)
  }
  const satu = await bersihkan(await o.jalan(susunPerintah(bagian, from, to, acuan), false), acuan)
  const lepas = kataLepas(bagian, from, satu, to, acuan)
  if (!satu || !lepas.length) return satu
  const lengkap = [...acuan, ...lepas.slice(0, 5)]
  const dua = await bersihkan(await o.jalan(susunPerintah(bagian, from, to, lengkap), true), lengkap)
  return dua && kataLepas(bagian, from, dua, to, acuan).length < lepas.length ? dua : satu
}
