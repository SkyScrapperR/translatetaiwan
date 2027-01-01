import { useEffect, useRef, useState } from 'react'
import { Check, CircleMinus, CircleX, Mic, Square, TriangleAlert } from 'lucide-react'
import { cekHp, LANGKAH, lanjutkanLaporan, NAMA, nilaiUcapan, tambahButir, tulisLaporan, UCAPAN, type Langkah } from '../lib/cek-hp'
import { canListen, listen, primeSpeech, stopSpeaking, type Listening } from '../lib/speech'
import { useStore, type Butir } from '../lib/store'

const IKON: Record<Butir['hasil'], [typeof Check, string]> = { baik: [Check, 'Baik'], awas: [TriangleAlert, 'Perlu dilihat'], gagal: [CircleX, 'Gagal'], lewat: [CircleMinus, 'Dilewati'] }

/** Mencoba semua kemampuan langsung di HP ini. Mikrofon dicoba terpisah karena orangnya harus bicara. */
export default function CekHp() {
  const { laporan } = useStore()
  const [kini, setKini] = useState<Langkah | null>(null)
  const [maju, setMaju] = useState(0)
  const [mic, setMic] = useState<Listening | null>(null)
  const [dengar, setDengar] = useState('')
  const [pesan, setPesan] = useState('')
  const henti = useRef<AbortController | null>(null)
  const micRef = useRef<Listening | null>(null)
  micRef.current = mic

  useEffect(() => {
    lanjutkanLaporan()
    return () => {
      henti.current?.abort()
      micRef.current?.cancel()
      stopSpeaking()
    }
  }, [])

  async function mulai() {
    const c = (henti.current = new AbortController())
    setPesan('')
    primeSpeech()
    setKini('simpan')
    try {
      await cekHp({ signal: c.signal, mulai: setKini, maju: setMaju })
    } catch {
      if (!c.signal.aborted) setPesan('Pemeriksaan berhenti di tengah. Coba lagi.')
    }
    if (henti.current === c) setKini(null)
  }

  function cobaMic() {
    if (mic) return mic.stop()
    setPesan('')
    setDengar('')
    setMic(
      listen('id', {
        interim: setDengar,
        done: (t) => {
          setMic(null)
          setDengar('')
          if (t) tambahButir('mik', nilaiUcapan(t))
        },
        error: (m) => {
          setMic(null)
          setDengar('')
          tambahButir('mik', { hasil: 'gagal', ket: m })
        },
      }),
    )
  }

  async function bagikan() {
    const text = tulisLaporan(laporan!)
    try {
      await navigator.clipboard.writeText(text)
      setPesan('Laporan tersalin. Tempel di chat.')
    } catch {
      await navigator.share?.({ text }).catch(() => {})
    }
  }

  const butir = laporan?.butir ?? []
  const urut = LANGKAH.flatMap((k) => butir.filter((b) => b.kunci === k))
  const masalah = urut.filter((b) => b.hasil === 'awas' || b.hasil === 'gagal').length
  const selesai = !kini && urut.length > 0
  return (
    <section className="cek-hp">
      <h3>Cek HP ini</h3>
      {!kini && !urut.length && <p>Mencoba suara, mikrofon, foto, dan terjemahan langsung di HP-mu, lalu memakai pengaturan yang paling cepat. Sekitar 1 sampai 3 menit.</p>}
      {selesai && <p role="status">{masalah ? `${masalah} hal perlu dilihat.` : 'Semua yang dicoba jalan di HP ini.'} <span className="halus">Dicek {new Date(laporan!.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}.</span></p>}
      {urut.length > 0 && (
        <ul className="butir">
          {urut.map((b) => {
            const [Ikon, arti] = IKON[b.hasil]
            return (
              <li key={b.kunci} className={b.hasil}>
                <Ikon aria-label={arti} />
                <div><strong>{b.nama}</strong><p>{b.ket}</p>{b.saran && <p className="halus">{b.saran}</p>}</div>
              </li>
            )
          })}
        </ul>
      )}
      {kini && (
        <>
          <p role="status">{NAMA[kini]}… Biarkan aplikasinya terbuka.</p>
          <progress max={LANGKAH.length - 1} value={LANGKAH.indexOf(kini) + maju} aria-label="Kemajuan pemeriksaan" />
        </>
      )}
      {selesai && canListen() && (
        <div className="coba-mik">
          <p>{mic ? 'Baca sekarang:' : 'Mikrofon perlu kamu coba sendiri. Ketuk tombolnya, lalu baca kalimat ini:'}</p>
          <p className="kutip">{UCAPAN}</p>
          <button type="button" className="kedua" onClick={cobaMic}>{mic ? <Square fill="currentColor" /> : <Mic />} {mic ? 'Selesai' : 'Coba mikrofon'}</button>
          {dengar && <p className="halus">{dengar}</p>}
        </div>
      )}
      <div className="tombol">
        {kini ? (
          <button type="button" className="kedua" onClick={() => henti.current?.abort()}>Berhenti</button>
        ) : (
          <button type="button" className={urut.length ? 'kedua' : 'utama'} onClick={() => void mulai()}>{urut.length ? 'Cek lagi' : 'Mulai cek'}</button>
        )}
        {selesai && <button type="button" className="kedua" onClick={() => void bagikan()}>Salin laporan</button>}
      </div>
      {selesai && <p className="halus">Isi laporan hanya hasil di atas dan tipe HP-mu. Terjemahan dan riwayatmu tidak ikut.</p>}
      {pesan && <p className="pesan beres" role="status">{pesan}</p>}
    </section>
  )
}
