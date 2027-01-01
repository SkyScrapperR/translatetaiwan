import { useEffect, useState } from 'react'
import { Phone, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import type { ShowData } from '../components/Show'
import { Reading } from '../components/Sign'
import { DEFAULT_CARDS, EMERGENCY } from '../data/pocket'
import { parseAmount, parseMinguoDate, toChineseNumber } from '../lib/numbers'
import { setState, useStore, type PlaceCard } from '../lib/store'

const DAY = 864e5
const rp = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID')
const tgl = (d: Date) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

async function fetchRate() {
  const res = await fetch('https://open.er-api.com/v6/latest/TWD', { signal: AbortSignal.timeout(10_000) })
  const d = await res.json()
  const rate = d?.rates?.IDR
  if (!(rate > 0)) throw new Error('kurs')
  setState({ kurs: { rate, at: (d.time_last_update_unix ?? 0) * 1000 || Date.now() } })
}

function Money() {
  const { kurs } = useStore()
  const [nt, setNt] = useState('150')
  const [fail, setFail] = useState(false)
  const load = () => {
    setFail(false)
    fetchRate().catch(() => setFail(true))
  }
  useEffect(() => {
    if (!kurs || Date.now() - kurs.at > DAY) load()
    // Hanya saat layar dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const n = parseAmount(nt)
  const zh = n > 0 ? toChineseNumber(n) + '元' : ''
  return (
    <section>
      <h2>Harga dan angka</h2>
      <label className="isian">Dolar Taiwan (NT$)
        <input inputMode="decimal" value={nt} onChange={(e) => setNt(e.target.value)} />
      </label>
      <p className="jadi">{kurs && n > 0 ? rp(n * kurs.rate) : 'Rp'}</p>
      <p className="halus">
        {kurs ? `NT$1 sekitar ${rp(kurs.rate)}, kurs ${tgl(new Date(kurs.at))}.` : fail ? 'Kurs belum bisa diambil. Sambungkan internet sekali.' : 'Mengambil kurs…'}{' '}
        <button type="button" className="teks" onClick={load}><RefreshCw /> Perbarui</button>
        {fail && kurs && ' Gagal memperbarui, memakai kurs terakhir.'}
        <br /><a href="https://www.exchangerate-api.com" rel="noreferrer" target="_blank">Rates By Exchange Rate API</a>
      </p>
      {zh && <div className="papan kecil" data-ukuran="m"><Reading text={zh} /></div>}
    </section>
  )
}

function Expiry() {
  const [v, setV] = useState('')
  const d = parseMinguoDate(v)
  let note = 'Kemasan Taiwan sering memakai tahun Minguo. Contoh: 116.03.25 berarti 25 Maret 2027.'
  if (v.trim() && !d) note = 'Tulis lengkap: tahun, bulan, tanggal. Contoh 116.03.25'
  let sisa = ''
  if (d) {
    const at = Date.UTC(d.y, d.m - 1, d.d)
    const now = new Date()
    const left = Math.round((at - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY)
    sisa = left < 0 ? `Sudah lewat ${-left} hari.` : left === 0 ? 'Hari ini terakhir.' : `Masih ${left} hari lagi.`
    note = d.minguo ? `Tahun ${d.y - 1911} Minguo sama dengan ${d.y}.` : ''
  }
  return (
    <section>
      <h2>Tanggal kedaluwarsa</h2>
      <label className="isian">Tanggal di kemasan (有效日期)
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="116.03.25" />
      </label>
      {d && <p className="jadi">{tgl(new Date(Date.UTC(d.y, d.m - 1, d.d)))}</p>}
      <p className="halus">{sisa} {note}</p>
      <p className="halus">有效日期 berarti tanggal kedaluwarsa. 製造日期 berarti tanggal dibuat.</p>
    </section>
  )
}

function AddCard({ onClose }: { onClose(): void }) {
  const [c, set] = useState({ nama: '', zh: '', alamat: '', telp: '' })
  const field = (k: keyof typeof c, label: string, hint: string, required = false) => (
    <label className="isian">{label}
      <input value={c[k]} required={required} maxLength={120} placeholder={hint} onChange={(e) => set({ ...c, [k]: e.target.value })} />
    </label>
  )
  return (
    <Dialog title="Tambah kartu alamat" onClose={onClose} className="lembar">
      <form onSubmit={(e) => { e.preventDefault(); setState((s) => ({ kartu: [...s.kartu, { ...c, key: 'k' + Date.now() }] })); onClose() }}>
        {field('nama', 'Nama untuk kamu sendiri', 'Mess, rumah teman', true)}
        {field('zh', 'Nama tempat dalam Mandarin', '雪霸休閒農場', true)}
        {field('alamat', 'Alamat dalam Mandarin', 'Salin dari Google Maps', true)}
        {field('telp', 'Telepon', 'Boleh kosong')}
        <button type="submit" className="utama">Simpan kartu</button>
      </form>
    </Dialog>
  )
}

export function Pocket({ onShow }: { onShow(d: ShowData): void }) {
  const { kartu } = useStore()
  const [add, setAdd] = useState(false)
  const show = (c: PlaceCard) => onShow({ text: `請載我到：\n${c.zh}\n${c.alamat}${c.telp ? `\n電話 ${c.telp}` : ''}`, lang: 'zh', sumber: `Tolong antar saya ke ${c.nama}` })
  return (
    <>
      <section className="darurat">
        <h2>Nomor darurat</h2>
        <ul>
          {EMERGENCY.map((e) => (
            <li key={e.nomor}>
              <a href={'tel:' + e.nomor} aria-label={`Telepon ${e.nomor}, ${e.nama}`}><Phone aria-hidden="true" /><strong>{e.nomor}</strong></a>
              <p><b>{e.nama}</b>{e.ket}</p>
            </li>
          ))}
        </ul>
        <button type="button" className="kedua" onClick={() => onShow({ text: '請幫我叫救護車，\n我是印尼人，不太會說中文。', lang: 'zh', sumber: 'Tolong panggil ambulans. Saya orang Indonesia, kurang bisa bahasa Mandarin.' })}>Kartu minta ambulans</button>
      </section>
      <section>
        <h2>Kartu alamat</h2>
        <p className="halus">Tunjukkan ke sopir taksi atau petugas stasiun.</p>
        <ul className="kartu-alamat">
          {[...DEFAULT_CARDS, ...kartu].map((c) => (
            <li key={c.key}>
              <button type="button" onClick={() => show(c)}>
                <b>{c.nama}</b>
                <span lang="zh-Hant-TW">{c.zh}</span>
                <small lang="zh-Hant-TW">{c.alamat}</small>
              </button>
              {kartu.includes(c) && <button type="button" className="ikon kecil" aria-label={`Hapus ${c.nama}`} onClick={() => setState({ kartu: kartu.filter((x) => x !== c) })}><Trash2 /></button>}
            </li>
          ))}
        </ul>
        <button type="button" className="kedua" onClick={() => setAdd(true)}><Plus /> Tambah kartu</button>
      </section>
      <Money />
      <Expiry />
      {add && <AddCard onClose={() => setAdd(false)} />}
    </>
  )
}
