import { useSyncExternalStore } from 'react'

/** Tawaran Chrome untuk memasang aplikasi ke layar utama, disimpan sampai pengguna mengetuk tombolnya. */
interface Tawaran extends Event {
  prompt(): Promise<unknown>
}
let tawaran: Tawaran | null = null
const pendengar = new Set<() => void>()
const kabari = () => pendengar.forEach((f) => f())
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    tawaran = e as Tawaran
    kabari()
  })
  addEventListener('appinstalled', () => {
    tawaran = null
    kabari()
  })
}
export const usePasang = () => useSyncExternalStore((f) => (pendengar.add(f), () => pendengar.delete(f)), () => tawaran !== null)
export async function pasangAplikasi() {
  const t = tawaran
  tawaran = null
  kabari()
  await t?.prompt()
}
