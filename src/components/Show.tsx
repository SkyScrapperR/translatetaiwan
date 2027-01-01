import { useEffect, useRef, useState } from 'react'
import { RotateCw, Volume2, X } from 'lucide-react'
import { speak } from '../lib/speech'
import type { Lang } from '../lib/types'
import { Sign } from './Sign'

export interface ShowData {
  text: string
  lang: Lang
  sumber?: string
  bacaan?: string
}

/** Layar penuh untuk ditunjukkan ke lawan bicara. */
export function Show({ data, onClose }: { data: ShowData; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [balik, setBalik] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    let lock: WakeLockSentinel | undefined
    navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    return () => {
      d.close()
      void lock?.release()
    }
  }, [])
  return (
    <dialog ref={ref} className="tunjuk" aria-label="Kartu untuk ditunjukkan" onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className={'tunjuk-isi' + (balik ? ' balik' : '')}>
        <Sign text={data.text} lang={data.lang} bacaan={data.bacaan} />
      </div>
      {err && <p className="tunjuk-err" role="alert">{err}</p>}
      <footer>
        {data.sumber && <p>{data.sumber}</p>}
        <div>
          {!data.bacaan && (
            <button type="button" onClick={() => speak(data.text, data.lang).catch((e) => setErr(e.message))}><Volume2 /> Dengar</button>
          )}
          <button type="button" aria-pressed={balik} onClick={() => setBalik(!balik)}><RotateCw /> Balik layar</button>
          <button type="button" onClick={onClose}><X /> Tutup</button>
        </div>
      </footer>
    </dialog>
  )
}
