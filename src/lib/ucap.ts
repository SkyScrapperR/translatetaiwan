import suaraUrl from '../assets/suara/mandarin.tzts?url'
import type { DariUcap, KeUcap } from './ucap.worker'

/** Suara Mandarin milik aplikasi sendiri. Selalu ada, tanpa internet dan tanpa suara bawaan HP. */
const LAJU = 24000
let pekerja: Worker | undefined
let ctx: AudioContext | undefined
let no = 0
let hentikan: (() => void) | undefined

/** Browser hanya mengizinkan audio yang dinyalakan di dalam ketukan. */
export function siapkanPengeras() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  } catch {
    // Tanpa AudioContext, suara bawaan HP tetap dicoba.
  }
}

export function diamkan() {
  hentikan?.()
}

export function ucapMandarin(teks: string, laju: number): Promise<void> {
  diamkan()
  siapkanPengeras()
  const c = ctx
  if (!c) return Promise.reject(new Error('Browser ini tidak bisa memutar suara.'))
  const ini = ++no
  pekerja ??= new Worker(new URL('./ucap.worker.ts', import.meta.url), { type: 'module' })
  const w = pekerja
  return new Promise<void>((ok, gagal) => {
    const sumber = new Set<AudioBufferSourceNode>()
    let mulai = 0
    let usai = false
    const tutup = (f: () => void) => {
      if (hentikan !== stop) return
      hentikan = undefined
      w.removeEventListener('message', dengar)
      w.removeEventListener('error', rusak)
      f()
    }
    const stop = () => {
      no++
      for (const s of sumber) s.stop()
      tutup(ok)
    }
    const selesai = () => usai && !sumber.size && tutup(ok)
    const rusak = () => {
      w.terminate()
      pekerja = undefined
      tutup(() => gagal(new Error('Suara aplikasi gagal dinyalakan.')))
    }
    const dengar = (e: MessageEvent<DariUcap>) => {
      const m = e.data
      if (m.no !== ini) return
      if ('galat' in m) return tutup(() => gagal(new Error('Suara aplikasi gagal dinyalakan.')))
      if ('usai' in m) {
        usai = true
        return selesai()
      }
      const b = c.createBuffer(1, m.x.length, LAJU)
      b.copyToChannel(m.x as Float32Array<ArrayBuffer>, 0)
      const s = c.createBufferSource()
      s.buffer = b
      s.connect(c.destination)
      mulai = Math.max(mulai, c.currentTime + 0.03)
      s.start(mulai)
      mulai += b.duration + 0.12
      sumber.add(s)
      s.onended = () => {
        sumber.delete(s)
        selesai()
      }
    }
    hentikan = stop
    w.addEventListener('message', dengar)
    w.addEventListener('error', rusak)
    w.postMessage({ no: ini, teks, laju, url: new URL(suaraUrl, location.href).href } satisfies KeUcap)
  })
}
