import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { setState, useStore } from '../lib/store'

export const MAKS_ISTILAH = 60

/** Nama orang dan kata yang sering salah. Dipakai penerjemah di HP, AI, dan pengenal suara. */
export function Istilah() {
  const { istilah } = useStore()
  const [id, setId] = useState('')
  const [zh, setZh] = useState('')
  const [msg, setMsg] = useState('')

  async function tambah() {
    const kiri = id.trim().replace(/\s+/g, ' ')
    const kanan = zh.trim()
    if (kiri.length < 2) return setMsg('Tulis dulu kata Indonesianya.')
    if (!/\p{Script=Han}/u.test(kanan)) return setMsg('Kolom Mandarin perlu berisi huruf Mandarin. Salin saja dari chat LINE atau hasil terjemahan.')
    // Dikosongkan dulu, supaya istilah berikutnya yang keburu diketik tidak ikut terhapus.
    setId('')
    setZh('')
    setMsg('')
    const taiwan = await (await import('../lib/tradisional')).toTaiwan(kanan)
    setState((s) => ({ istilah: [[kiri, taiwan] as [string, string], ...s.istilah.filter(([a]) => a.toLowerCase() !== kiri.toLowerCase())].slice(0, MAKS_ISTILAH) }))
  }

  return (
    <section className="istilah">
      <h3>Istilah sendiri</h3>
      <p>Ajari nama teman kerja, tempat, atau kata yang sering salah. Contoh: Bu Lin 林姐.</p>
      <form onSubmit={(e) => { e.preventDefault(); void tambah() }}>
        <label className="isian">Indonesia
          <input value={id} maxLength={40} autoComplete="off" onChange={(e) => { setId(e.target.value); setMsg('') }} />
        </label>
        <label className="isian">Mandarin
          <input value={zh} maxLength={30} lang="zh-Hant-TW" autoComplete="off" onChange={(e) => { setZh(e.target.value); setMsg('') }} />
        </label>
        <button type="submit" className="kedua">Tambah istilah</button>
      </form>
      {msg && <p className="pesan salah" role="alert">{msg}</p>}
      {istilah.length > 0 && (
        <ul>
          {istilah.map(([a, b]) => (
            <li key={a}>
              <span>{a}</span>
              <span lang="zh-Hant-TW">{b}</span>
              <button type="button" className="ikon kecil" aria-label={`Hapus istilah ${a}`} onClick={() => setState((s) => ({ istilah: s.istilah.filter(([x]) => x !== a) }))}><Trash2 /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
