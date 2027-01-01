import { useState } from 'react'
import { maafkan, pernahTertutup } from '../lib/lokal'
import { hapusPaket, jedaUnduh, TOTAL, unduhPaket, usePaket } from '../lib/paket'

const mb = (n: number) => (n >= 1e9 ? (n / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' GB' : Math.round(n / 1e6) + ' MB')

/** Satu tombol untuk memasang terjemahan offline. Di layar utama hanya tampil selama belum terpasang. */
export function Paket({ utama = false }: { utama?: boolean }) {
  const p = usePaket()
  const [tutup, setTutup] = useState(pernahTertutup)
  const [yakin, setYakin] = useState(false)
  if (p.fase === 'cek') return null
  if (utama && (p.fase === 'tidak-didukung' || (p.fase === 'siap' && !tutup))) return null
  const unduh = () => void unduhPaket()

  return (
    <section className={utama ? 'paket' : undefined}>
      {utama ? <h2>Terjemahan tanpa internet</h2> : <h3>Terjemahan tanpa internet</h3>}
      {p.fase === 'tidak-didukung' && (
        <p>HP atau browser ini tidak sanggup menjalankannya. Yang bisa: Chrome di Android dengan RAM 6 GB ke atas. Untuk HP ini, pasang Google Translate lalu unduh bahasa Indonesia dan Mandarin di sana sebagai cadangan saat tidak ada sinyal. Frasa dan kartu di aplikasi ini tetap terbuka tanpa internet.</p>
      )}
      {p.fase === 'belum' && (
        <>
          <p>{p.bytes > 0 ? `${mb(p.bytes)} dari ${mb(TOTAL)} sudah tersimpan. Sisanya tinggal dilanjutkan.` : `Unduh sekali lewat Wi-Fi, ${mb(TOTAL)}. Setelah itu kalimat apa pun bisa diterjemahkan tanpa sinyal, tanpa akun, tanpa kunci.`}</p>
          <button type="button" className="utama" onClick={unduh}>{p.bytes > 0 ? 'Lanjutkan unduhan' : 'Unduh paket offline'}</button>
        </>
      )}
      {p.fase === 'unduh' && (
        <>
          <p role="status">{mb(p.bytes)} dari {mb(TOTAL)}. Biarkan aplikasi ini terbuka di layar.</p>
          <progress value={p.bytes} max={TOTAL} aria-label="Kemajuan unduhan paket offline" />
          <button type="button" className="kedua" onClick={jedaUnduh}>Jeda dulu</button>
        </>
      )}
      {p.fase === 'gagal' && (
        <>
          <p className="pesan salah" role="alert">{p.pesan}</p>
          <button type="button" className="utama" onClick={unduh}>{p.bytes > 0 ? 'Lanjutkan unduhan' : 'Coba lagi'}</button>
        </>
      )}
      {p.fase === 'siap' && tutup && (
        <>
          <p className="pesan awas">Terakhir kali, aplikasi tertutup saat memuat paket ini. Biasanya karena RAM HP penuh. Tutup aplikasi lain dulu, lalu nyalakan lagi.</p>
          <button type="button" className="utama" onClick={() => { maafkan(); setTutup(false) }}>Nyalakan lagi</button>
        </>
      )}
      {p.fase === 'siap' && !tutup && <p>Siap dipakai. Kalimat diterjemahkan di HP ini dan tidak dikirim ke mana pun.</p>}
      {!utama && (p.fase === 'siap' || (p.fase === 'belum' && p.bytes > 0)) && (
        yakin ? (
          <div className="tombol">
            <button type="button" className="bahaya" onClick={() => { setYakin(false); void hapusPaket() }}>Ya, hapus {mb(p.bytes)}</button>
            <button type="button" className="kedua" onClick={() => setYakin(false)}>Jangan</button>
          </div>
        ) : (
          <button type="button" className="teks" onClick={() => setYakin(true)}>Hapus paket dari HP</button>
        )
      )}
    </section>
  )
}
