import { mudahkan } from './istilah'
import { normalize } from './match'
import { getState, setState, type Koreksi } from './store'
import type { Lang, Translation } from './types'

export const MAKS_KOREKSI = 300

/** "Sudah makan." dan "Sudah makan?" berbeda di Mandarin, jadi tanda tanyanya ikut membedakan. */
const kunci = (s: string, l: Lang) => normalize(s, l) + (/[?？]\s*$/.test(s) ? '?' : '')
// Di tengah paragraf kalimatnya sudah dibakukan dulu, jadi bentuk bakunya juga dikenali.
const kunciRapi = (s: string, dari: Lang, ke: Lang) => [kunci(s, dari), kunci(mudahkan(s, dari, ke), dari)]

/** Terjemahan yang pernah dibetulkan pengguna. Berlaku juga arah sebaliknya, karena kalimatnya sudah pasti sepasang. */
export function cariKoreksi(teks: string, from: Lang, to: Lang): string | undefined {
  const semua = getState().koreksi
  if (!semua.length || !normalize(teks, from)) return
  const k = kunciRapi(teks, from, to)
  const cocok = (s: string) => kunciRapi(s, from, to).some((x) => k.includes(x))
  return semua.find((x) => x.from === from && x.to === to && cocok(x.source))?.text ?? semua.find((x) => x.from === to && x.to === from && cocok(x.text))?.source
}

/** Menyimpan pembetulan dan mengganti hasil lama di riwayat serta simpanan. Kosong kalau tulisannya belum cocok bahasanya. */
export async function betulkan(t: Translation, benar: string): Promise<Translation | undefined> {
  let teks = benar.trim()
  if (!teks || /\p{Script=Han}/u.test(teks) !== (t.to === 'zh')) return
  if (t.to === 'zh') teks = await (await import('./tradisional')).toTaiwan(teks)
  const baru: Translation = { source: t.source, from: t.from, to: t.to, text: teks, engine: 'koreksi' }
  const k = kunci(t.source, t.from)
  const sama = (x: { source: string; from: Lang; to: Lang }) => x.from === t.from && x.to === t.to && kunci(x.source, x.from) === k
  const isi: Koreksi = { source: t.source, from: t.from, to: t.to, text: teks, at: Date.now() }
  setState((s) => ({
    koreksi: [isi, ...s.koreksi.filter((x) => !sama(x))].slice(0, MAKS_KOREKSI),
    riwayat: [{ ...baru, at: isi.at }, ...s.riwayat.filter((x) => !sama(x))],
    simpanan: s.simpanan.map((x) => (sama(x) ? { ...baru, at: x.at } : x)),
  }))
  return baru
}

export const hapusKoreksi = (x: Koreksi) => setState((s) => ({ koreksi: s.koreksi.filter((y) => y !== x) }))

/** Satu baris per kalimat, supaya bisa dikirim ke siapa pun yang mau memperbaiki aplikasinya. */
export const tulisKoreksi = (a: Koreksi[]) => a.map((x) => `${x.source.replace(/\s+/g, ' ')} = ${x.text.replace(/\s+/g, ' ')}`).join('\n')
