import { useState } from 'react'
import { Ear, Snail, Volume2 } from 'lucide-react'
import { catat, sesiBaru } from '../lib/latihan'
import { primeSpeech, speak } from '../lib/speech'
import { getState } from '../lib/store'
import { Dialog } from './Dialog'
import { Sign } from './Sign'
import { Ucap } from './Ucap'

/** Sepuluh kartu sekali duduk. Kartu yang belum hafal muncul lagi di akhir sesi yang sama. */
export function Latihan({ onClose }: { onClose(): void }) {
  const [antre, setAntre] = useState(() => sesiBaru(getState()))
  const [jumlah] = useState(antre.length)
  const [buka, setBuka] = useState(false)
  const [hafal, setHafal] = useState(0)
  const [ulang, setUlang] = useState<Set<string>>(new Set())
  const [err, setErr] = useState('')
  const k = antre[0]
  const bunyi = (pelan = false) => {
    setErr('')
    if (k) speak(k.zh, 'zh', { pelan }).catch((e) => setErr(e.message))
  }
  function jawab(ya: boolean) {
    if (!k) return
    // Yang baru berhasil setelah diulang di sesi ini tetap dihitung belum hafal, jadi besok keluar lagi.
    if (!ulang.has(k.zh)) catat(k.zh, ya)
    if (ya) setHafal(hafal + 1)
    else setUlang(new Set(ulang).add(k.zh))
    setAntre(ya ? antre.slice(1) : [...antre.slice(1), k])
    setBuka(false)
    setErr('')
  }
  return (
    <Dialog title="Latihan" onClose={onClose} className="latihan">
      {k ? (
        <>
          <progress value={hafal} max={jumlah} aria-label={`${hafal} dari ${jumlah} kartu selesai`} />
          {k.dengar && !buka ? (
            <div className="soal">
              <p>Dengarkan, lalu tebak artinya</p>
              <button type="button" className="mic dengar-soal" onClick={() => { primeSpeech(); bunyi() }} aria-label="Putar kalimatnya"><Ear /></button>
            </div>
          ) : (
            <div className="soal">
              <p>{k.dengar ? 'Artinya' : 'Bagaimana bahasa Mandarinnya?'}</p>
              <strong>{k.id}</strong>
            </div>
          )}
          {err && <p className="pesan salah" role="alert">{err}</p>}
          {buka ? (
            <>
              <Sign text={k.zh} lang="zh" />
              <div className="tombol">
                <button type="button" className="teks" onClick={() => bunyi()}><Volume2 /> Dengar</button>
                <button type="button" className="teks" onClick={() => bunyi(true)}><Snail /> Pelan</button>
              </div>
              {k.catatan && <p className="tip">{k.catatan}</p>}
              <Ucap text={k.zh} />
              <div className="tombol lekat">
                <button type="button" className="kedua" onClick={() => jawab(false)}>Belum hafal</button>
                <button type="button" className="utama" onClick={() => jawab(true)}>Hafal</button>
              </div>
            </>
          ) : (
            <div className="tombol lekat">
              <button type="button" className="utama" onClick={() => { setBuka(true); bunyi() }}>Lihat jawabannya</button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="jadi">{jumlah ? 'Selesai untuk sesi ini' : 'Semua kartu sudah dilatih'}</p>
          <p>{jumlah ? `${jumlah - ulang.size} dari ${jumlah} langsung hafal. Yang belum akan muncul lagi, yang sudah diulang beberapa hari lagi.` : 'Kartu berikutnya muncul saat waktunya diulang. Simpan kalimat baru dengan bintang untuk menambah kartu.'}</p>
          <button type="button" className="utama" onClick={onClose}>Tutup</button>
        </>
      )}
    </Dialog>
  )
}
