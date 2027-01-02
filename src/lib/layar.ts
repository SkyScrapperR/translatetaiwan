import { useEffect } from 'react'

/** Layar tidak mati sendiri selagi HP ditaruh di meja. Android melepas kuncinya tiap aplikasi ditinggal, jadi diminta lagi. */
export function useLayarNyala(aktif = true) {
  useEffect(() => {
    if (!aktif || !navigator.wakeLock) return
    let kunci: WakeLockSentinel | undefined
    let usai = false
    const minta = async () => {
      if (document.hidden || usai || (kunci && !kunci.released)) return
      const k = await navigator.wakeLock.request('screen').catch(() => undefined)
      if (usai) void k?.release().catch(() => {})
      else kunci = k
    }
    void minta()
    document.addEventListener('visibilitychange', minta)
    return () => {
      usai = true
      document.removeEventListener('visibilitychange', minta)
      void kunci?.release().catch(() => {})
    }
  }, [aktif])
}
