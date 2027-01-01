import { LANGS, type Lang } from './types'

/**
 * Translator API bawaan Chrome: model ada di HP, jadi jalan tanpa internet.
 * Android mulai Chrome 161; Safari dan Firefox belum punya.
 */
interface NativeTranslator {
  translate(text: string): Promise<string>
}
interface NativeApi {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>
  create(o: { sourceLanguage: string; targetLanguage: string; monitor?: (m: EventTarget) => void }): Promise<NativeTranslator>
}

const api = () => (globalThis as { Translator?: NativeApi }).Translator
export const deviceSupported = () => !!api()

const ready = new Map<string, NativeTranslator[]>()
const pair = (a: Lang, b: Lang) => ({ sourceLanguage: LANGS[a].device, targetLanguage: LANGS[b].device })

async function route(from: Lang, to: Lang): Promise<{ legs: [Lang, Lang][]; state: string } | null> {
  const t = api()
  if (!t) return null
  const check = (a: Lang, b: Lang) => t.availability(pair(a, b)).catch(() => 'unavailable')
  const direct = await check(from, to)
  if (direct !== 'unavailable') return { legs: [[from, to]], state: direct }
  if (from === 'en' || to === 'en') return null
  const [a, b] = await Promise.all([check(from, 'en'), check('en', to)])
  if (a === 'unavailable' || b === 'unavailable') return null
  return { legs: [[from, 'en'], ['en', to]], state: a === 'available' && b === 'available' ? 'available' : 'downloadable' }
}

export async function deviceState(from: Lang, to: Lang): Promise<'siap' | 'perlu-unduh' | 'tidak-ada'> {
  if (ready.has(from + to)) return 'siap'
  const r = await route(from, to)
  return !r ? 'tidak-ada' : r.state === 'available' ? 'siap' : 'perlu-unduh'
}

/** Mengunduh paket hanya boleh terjadi setelah ketukan pengguna. */
export async function prepareDevice(from: Lang, to: Lang, onProgress?: (p: number) => void): Promise<NativeTranslator[]> {
  const have = ready.get(from + to)
  if (have) return have
  const r = await route(from, to)
  if (!r) throw new Error('unsupported')
  const list: NativeTranslator[] = []
  for (const [i, [a, b]] of r.legs.entries()) {
    list.push(
      await api()!.create({
        ...pair(a, b),
        monitor: (m) =>
          m.addEventListener('downloadprogress', (e) => onProgress?.((i + (e as unknown as { loaded: number }).loaded) / r.legs.length)),
      }),
    )
  }
  ready.set(from + to, list)
  return list
}

export async function deviceTranslate(text: string, from: Lang, to: Lang): Promise<string> {
  let out = text
  for (const t of await prepareDevice(from, to)) out = await t.translate(out)
  return out
}
