import { Component, type ReactNode } from 'react'

/** Kalau satu layar gagal digambar, pengguna tetap punya jalan keluar. Datanya ada di penyimpanan dan tidak tersentuh. */
export class Pengaman extends Component<{ children: ReactNode }, { galat: boolean }> {
  state = { galat: false }
  static getDerivedStateFromError() {
    return { galat: true }
  }
  render() {
    if (!this.state.galat) return this.props.children
    return (
      <main className="isi">
        <div className="kolom">
          <h1>Layar ini gagal dibuka</h1>
          <p>Riwayat, simpanan, dan paket offline masih aman. Muat ulang untuk melanjutkan.</p>
          <button type="button" className="utama" onClick={() => { location.hash = ''; location.reload() }}>Muat ulang</button>
        </div>
      </main>
    )
  }
}
