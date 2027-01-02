import { useState } from 'react'
import { Camera, Check, Languages, Mic } from 'lucide-react'
import { lepaskan, maafkan, pernahTertutup } from '../lib/lokal'
import { diIPhone, hapusPaket, jedaUnduh, pakaiSeluler, tulisUkuran, unduhPaket, URUTAN, usePaket, type NamaPaket, type StatusPaket } from '../lib/paket'

const ISI: Record<NamaPaket, { nama: string; ket: string; Icon: typeof Mic }> = {
  suara: { nama: 'Mikrofon', ket: 'Bicara Indonesia, Mandarin, dan English', Icon: Mic },
  foto: { nama: 'Baca foto', ket: 'Menu, papan jalan, label, pengumuman', Icon: Camera },
  terjemah: { nama: 'Terjemahan', ket: 'Kalimat bebas, tiga bahasa', Icon: Languages },
}
const sisa = (p: StatusPaket, mau: readonly NamaPaket[]) => mau.filter((n) => p[n].bisa && !p[n].siap).reduce((a, n) => a + p[n].total - p[n].bytes, 0)

/** Pemasangan semua kemampuan offline dengan satu tombol. Di layar utama hanya tampil selama ada yang belum terpasang. */
export function Paket({ utama = false }: { utama?: boolean }) {
  const p = usePaket()
  const [tutup, setTutup] = useState(pernahTertutup)
  const [hapus, setHapus] = useState<NamaPaket | null>(null)
  const [seluler, setSeluler] = useState<NamaPaket[] | null>(null)
  /** Di data seluler ditanyakan dulu, karena paketnya bisa menghabiskan kuota. */
  const unduhkan = (mau: NamaPaket[]) => (pakaiSeluler() ? setSeluler(mau) : void unduhPaket(mau))
  if (p.fase === 'cek') return null
  const bisa = URUTAN.filter((n) => p[n].bisa)
  const belum = bisa.filter((n) => !p[n].siap)
  const macet = tutup && p.terjemah.siap
  // Di iPhone model 1 GB belum tentu muat di memori, jadi tidak ditawarkan di layar utama.
  const iphone = diIPhone()
  const tawar = iphone && belum.some((n) => n !== 'terjemah') ? belum.filter((n) => n !== 'terjemah') : belum
  if (utama && !macet && p.fase === 'diam' && (!bisa.length || !belum.length || (iphone && belum.every((n) => n === 'terjemah')))) return null
  if (utama && !macet && !bisa.length) return null
  const unduh = p.fase === 'unduh'
  const mulai = belum.some((n) => p[n].bytes > 0)
  const kecil = belum.filter((n) => n !== 'terjemah')
  const judul = belum.length && belum.length < bisa.length && !mulai ? 'Lengkapi mode offline' : 'Pakai tanpa internet'

  return (
    <section className={utama ? 'paket' : 'paket-atur'}>
      {utama ? <h2>{judul}</h2> : <h3>{judul}</h3>}
      {!bisa.length ? (
        <p>Browser ini tidak bisa menyimpan paket offline. Buka di Chrome Android versi terbaru. Frasa dan kartu di aplikasi ini tetap terbuka tanpa internet.</p>
      ) : (
        <>
          {utama && !unduh && p.fase !== 'gagal' && <p>Unduh sekali lewat Wi-Fi. Setelah itu jalan tanpa sinyal, tanpa akun, tanpa kunci.</p>}
          <ul className="isi-paket">
            {URUTAN.map((n) => {
              const { nama, ket, Icon } = ISI[n]
              const b = p[n]
              return (
                <li key={n} data-siap={b.siap || undefined}>
                  {b.siap ? <Check aria-hidden="true" /> : <Icon aria-hidden="true" />}
                  <div>
                    <strong>{nama}</strong>
                    <small>{b.bisa ? (iphone && n === 'terjemah' && !b.siap ? 'Belum tentu kuat di iPhone. Hapus lagi kalau aplikasi sering tertutup.' : ket) : n === 'terjemah' ? 'Butuh RAM minimal 4 GB. Pakai Google Translate offline sebagai cadangan.' : 'Belum didukung browser ini'}</small>
                  </div>
                  <span>{!b.bisa ? '' : b.siap ? (utama ? 'Siap' : <button type="button" className="teks" onClick={() => setHapus(n)} aria-label={`Hapus paket ${nama}`}>Hapus</button>) : b.bytes > 0 || unduh ? `${Math.floor((b.bytes / b.total) * 100)}%` : tulisUkuran(b.total)}</span>
                </li>
              )
            })}
          </ul>
          {hapus && (
            <div className="tombol">
              <button type="button" className="bahaya" onClick={() => { if (hapus === 'terjemah') void lepaskan(); void hapusPaket(hapus); setHapus(null) }}>Ya, hapus {tulisUkuran(p[hapus].total)}</button>
              <button type="button" className="kedua" onClick={() => setHapus(null)}>Jangan</button>
            </div>
          )}
          {p.fase === 'gagal' && <p className="pesan salah" role="alert">{p.pesan}</p>}
          {unduh ? (
            <>
              <progress value={bisa.reduce((a, n) => a + p[n].bytes, 0)} max={bisa.reduce((a, n) => a + p[n].total, 0)} aria-label="Kemajuan unduhan paket offline" />
              <p className="halus">Sisa {tulisUkuran(sisa(p, bisa))}. Biarkan aplikasi ini terbuka di layar.</p>
              <button type="button" className="kedua" onClick={jedaUnduh}>Jeda dulu</button>
            </>
          ) : seluler ? (
            <div className="tumpuk">
              <p className="pesan awas">HP-mu sedang memakai data seluler. Unduhan ini butuh {tulisUkuran(sisa(p, seluler))} kuota.</p>
              <button type="button" className="utama" onClick={() => setSeluler(null)}>Tunggu Wi-Fi saja</button>
              <button type="button" className="teks" onClick={() => { void unduhPaket(seluler, true); setSeluler(null) }}>Tetap unduh sekarang</button>
            </div>
          ) : belum.length > 0 ? (
            <div className="tumpuk">
              <button type="button" className="utama" onClick={() => unduhkan(tawar)}>{mulai ? 'Lanjutkan' : tawar.length < belum.length ? 'Unduh mikrofon dan foto' : 'Unduh semua'}, {tulisUkuran(sisa(p, tawar))}</button>
              {!iphone && kecil.length > 0 && kecil.length < belum.length && (
                <button type="button" className="teks" onClick={() => unduhkan(kecil)}>Mikrofon dan foto dulu, {tulisUkuran(sisa(p, kecil))}</button>
              )}
            </div>
          ) : (
            !utama && !macet && <p className="halus">Semua siap. Suara, foto, dan kalimat diolah di HP ini.</p>
          )}
          {macet && (
            <>
              <p className="pesan awas">Terakhir kali, aplikasi tertutup saat memuat terjemahan offline. Biasanya karena RAM HP penuh. Tutup aplikasi lain dulu, lalu nyalakan lagi.</p>
              <button type="button" className="utama" onClick={() => { maafkan(); setTutup(false) }}>Nyalakan lagi</button>
            </>
          )}
        </>
      )}
    </section>
  )
}

/** Tawaran satu paket saja, di tempat kemampuan itu dibutuhkan. */
export function PaketMini({ nama, children }: { nama: NamaPaket; children: string }) {
  const p = usePaket()
  const [tanya, setTanya] = useState(false)
  const b = p[nama]
  if (p.fase === 'cek' || b.siap || !b.bisa) return null
  return (
    <section className="paket">
      <p>{children}</p>
      {tanya && p.fase !== 'unduh' && <p className="pesan awas">HP-mu sedang memakai data seluler. Ketuk sekali lagi kalau tetap mau memakai kuota {tulisUkuran(b.total - b.bytes)}.</p>}
      {p.fase === 'gagal' && <p className="pesan salah" role="alert">{p.pesan}</p>}
      {p.fase === 'unduh' ? (
        <progress value={b.bytes} max={b.total} aria-label={`Kemajuan unduhan ${ISI[nama].nama}`} />
      ) : (
        <button type="button" className="utama" onClick={() => (pakaiSeluler() && !tanya ? setTanya(true) : void unduhPaket([nama], tanya))}>{b.bytes > 0 ? 'Lanjutkan' : 'Unduh'}, {tulisUkuran(b.total - b.bytes)}</button>
      )}
    </section>
  )
}
