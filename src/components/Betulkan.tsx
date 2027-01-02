import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { betulkan } from '../lib/koreksi'
import { canListen, listen, type Listening } from '../lib/speech'
import { LANGS, type Translation } from '../lib/types'

/** Hasil yang salah diganti sendiri, atau HP-nya disodorkan ke orang Taiwan untuk ditulis atau diucapkan. */
export function Betulkan({ t, onJadi, onBatal }: { t: Translation; onJadi(t: Translation): void; onBatal(): void }) {
  const [teks, setTeks] = useState(t.text)
  const [msg, setMsg] = useState('')
  const [nyala, setNyala] = useState(false)
  const mic = useRef<Listening | null>(null)
  useEffect(() => () => mic.current?.cancel(), [])

  function bicara() {
    if (nyala) return mic.current?.stop()
    setMsg('')
    setNyala(true)
    const semula = teks
    mic.current = listen(t.to, {
      interim: setTeks,
      done: (x) => {
        setNyala(false)
        setTeks(x || semula)
      },
      error: (m) => {
        setNyala(false)
        setTeks(semula)
        setMsg(m)
      },
    })
    if (!mic.current) setNyala(false)
  }

  async function simpan() {
    mic.current?.cancel()
    setNyala(false)
    const baru = await betulkan(t, teks)
    if (baru) onJadi(baru)
    else setMsg(t.to === 'zh' ? 'Tulis dengan huruf Mandarin. Kalau tidak bisa, minta dia yang mengetik atau mengucapkan.' : `Tulis dalam bahasa ${LANGS[t.to].nama}.`)
  }

  return (
    <form className="betulkan" onSubmit={(e) => { e.preventDefault(); void simpan() }}>
      <p>Tulis yang benar. Lain kali kalimat ini langsung memakai tulisanmu.</p>
      {t.to === 'zh' && <p lang="zh-Hant-TW" className="minta">這句翻得不自然的話，請幫我改一下，謝謝！</p>}
      <label className="isian">Terjemahan yang benar
        <textarea value={teks} rows={3} maxLength={1000} lang={LANGS[t.to].html} readOnly={nyala} onChange={(e) => { setTeks(e.target.value); setMsg('') }} />
      </label>
      {msg && <p className="pesan salah" role="alert">{msg}</p>}
      <div className="tombol">
        <button type="submit" className="utama" disabled={nyala || !teks.trim()}>Pakai ini</button>
        {canListen() && <button type="button" className="kedua" aria-pressed={nyala} onClick={bicara}>{nyala ? <Square fill="currentColor" /> : <Mic />} {nyala ? 'Selesai' : 'Ucapkan'}</button>}
        <button type="button" className="teks" onClick={onBatal}>Batal</button>
      </div>
    </form>
  )
}

export default Betulkan
