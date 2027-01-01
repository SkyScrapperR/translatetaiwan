import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { canListen, listen, type Listening } from '../lib/speech'
import type { Nilai } from '../lib/ucapan'
import { Reading } from './Sign'

const KATA = (p: number) =>
  p >= 90 ? 'Jelas sekali. Orang akan langsung paham.' : p >= 70 ? 'Sudah bagus, sebagian kecil belum jelas.' : p >= 40 ? 'Lumayan. Ulangi pelan-pelan, ikuti garis nadanya.' : 'Belum tertangkap. Dengarkan dulu pelan, lalu tirukan.'

/** Mengucapkan kalimatnya ke mikrofon dan melihat suku kata mana yang belum jelas. */
export function Ucap({ text }: { text: string }) {
  const [mic, setMic] = useState<Listening | null>(null)
  const [teks, setTeks] = useState('')
  const [kabar, setKabar] = useState('')
  const [err, setErr] = useState('')
  const [hasil, setHasil] = useState<{ nilai: Nilai[]; persen: number; terdengar: string } | null>(null)
  const ref = useRef<Listening | null>(null)
  ref.current = mic
  useEffect(() => () => ref.current?.cancel(), [])
  useEffect(() => {
    ref.current?.cancel()
    setMic(null)
    setHasil(null)
    setErr('')
  }, [text])
  if (!canListen()) return null

  function mulai() {
    if (mic) return mic.stop()
    setHasil(null)
    setErr('')
    setTeks('')
    setKabar('')
    setMic(
      listen('zh', {
        interim: setTeks,
        kabar: setKabar,
        done: (t) => {
          setMic(null)
          if (!t) return setErr('Tidak terdengar suara. Ketuk lagi, lalu bicara lebih dekat.')
          void import('../lib/ucapan').then((m) => setHasil({ ...m.nilaiUcapan(text, t), terdengar: t }))
        },
        error: (m) => {
          setMic(null)
          setErr(m)
        },
      }),
    )
  }

  return (
    <div className="ucap">
      <button type="button" className={'kedua' + (mic ? ' nyala' : '')} onClick={mulai}>
        {mic ? <Square fill="currentColor" /> : <Mic />}
        {mic ? 'Selesai' : hasil ? 'Ucapkan lagi' : 'Coba ucapkan'}
      </button>
      {mic && <p className="halus" role="status" lang={teks ? 'zh-Hant-TW' : 'id'}>{teks || kabar || 'Mendengarkan…'}</p>}
      {err && <p className="pesan salah" role="alert">{err}</p>}
      {hasil && (
        <div className="ucap-hasil" role="status">
          <p><strong>{hasil.persen}%</strong> {KATA(hasil.persen)}</p>
          <Reading text={text} nilai={hasil.nilai} />
          {hasil.nilai.some((n) => n !== 'pas') && (
            <p className="halus kunci-nilai"><span className="n-nada">Kuning</span> bunyinya benar tapi nadanya lain. <span className="n-beda">Merah</span> belum terdengar.</p>
          )}
          <p className="halus">HP mendengar: <span lang="zh-Hant-TW">{hasil.terdengar}</span></p>
        </div>
      )}
    </div>
  )
}
