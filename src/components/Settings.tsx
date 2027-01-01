import { useEffect, useState } from 'react'
import { deviceState, deviceSupported, prepareDevice } from '../lib/device'
import { canListen, hasVoice, speak } from '../lib/speech'
import { aiRejected } from '../lib/engine'
import { DEFAULTS, setState, useStore } from '../lib/store'
import type { Lang, ReadingMode } from '../lib/types'
import { Dialog } from './Dialog'

const MODES: [ReadingMode, string, string][] = [
  ['indo', 'Ala Indonesia', 'ching wen'],
  ['pinyin', 'Pinyin', 'qǐng wèn'],
  ['zhuyin', 'Zhuyin', 'ㄑㄧㄥˇ ㄨㄣˋ'],
]
const PAIRS: [Lang, Lang][] = [['id', 'zh'], ['zh', 'id'], ['en', 'zh'], ['zh', 'en']]

function Offline() {
  const [state, set] = useState<'cek' | 'tidak-ada' | 'perlu-unduh' | 'siap' | 'unduh' | 'gagal'>('cek')
  const [p, setP] = useState(0)
  useEffect(() => {
    if (!deviceSupported()) return set('tidak-ada')
    void Promise.all(PAIRS.map(([a, b]) => deviceState(a, b))).then((all) =>
      set(all.every((x) => x === 'siap') ? 'siap' : all[0] === 'tidak-ada' ? 'tidak-ada' : 'perlu-unduh'),
    )
  }, [])
  async function get() {
    set('unduh')
    setP(0)
    try {
      for (const [i, [a, b]] of PAIRS.entries()) {
        await prepareDevice(a, b, (x) => setP((i + x) / PAIRS.length))
      }
      set('siap')
    } catch {
      set('gagal')
    }
  }
  return (
    <section>
      <h3>Terjemahan tanpa internet</h3>
      {state === 'cek' && <p>Memeriksa HP…</p>}
      {state === 'siap' && <p>Siap. Kalimat bebas bisa diterjemahkan tanpa sinyal.</p>}
      {state === 'tidak-ada' && <p>Browser ini belum punya penerjemah bawaan. Di Android, fitur ini mulai tersedia di Chrome 161 pada HP yang mendukung. Semua frasa, simpanan, dan riwayat tetap bisa dibuka tanpa sinyal.</p>}
      {state === 'perlu-unduh' && <><p>HP ini mendukung. Unduh paket bahasanya sekali, sebaiknya lewat Wi-Fi.</p><button type="button" className="kedua" onClick={() => void get()}>Unduh paket bahasa</button></>}
      {state === 'unduh' && <><p>Mengunduh, jangan tutup aplikasi.</p><progress value={p} max={1} aria-label="Kemajuan unduhan" /></>}
      {state === 'gagal' && <><p>Unduhan gagal. Cek Wi-Fi dan sisa memori HP.</p><button type="button" className="kedua" onClick={() => void get()}>Coba lagi</button></>}
    </section>
  )
}

export function Settings({ onClose }: { onClose(): void }) {
  const s = useStore()
  const [ai, setAi] = useState<{ ai: boolean; pin: boolean } | null | 'gagal'>(null)
  const [msg, setMsg] = useState('')
  const [yakin, setYakin] = useState(false)
  useEffect(() => {
    fetch('/api/status').then((r) => (r.ok ? r.json() : Promise.reject())).then(setAi).catch(() => setAi('gagal'))
  }, [])
  return (
    <Dialog title="Pengaturan" onClose={onClose} className="lembar pengaturan">
      <fieldset className="pilihan tegak">
        <legend>Cara baca Mandarin</legend>
        {MODES.map(([k, nama, contoh]) => (
          <label key={k}>
            <input type="radio" name="baca" checked={s.baca === k} onChange={() => setState({ baca: k })} />
            <span>{nama} <i>{contoh}</i></span>
          </label>
        ))}
      </fieldset>
      {s.baca === 'indo' && <p className="halus">Huruf yang diikuti h (ph, th, kh, ch) diucapkan dengan hembusan napas. Huruf e seperti pada "empat", é seperti pada "enak". Ini perkiraan; dengarkan suaranya untuk bunyi tepat.</p>}
      <p className="halus">Garis emas di atas huruf adalah nada: datar tinggi, naik, rendah, atau turun tajam.</p>

      <section>
        <h3>Suara</h3>
        <label className="isian">Kecepatan bicara
          <input type="range" min="0.6" max="1.2" step="0.05" value={s.lajuSuara} onChange={(e) => setState({ lajuSuara: +e.target.value })} />
        </label>
        <button type="button" className="kedua" onClick={() => { setMsg(''); speak('你好，很高興認識你', 'zh').catch((e) => setMsg(e.message)) }}>Tes suara Mandarin</button>
        {!hasVoice('zh') && <p className="halus">Suara Mandarin belum terdeteksi. Di Android: Setelan, cari "teks ke ucapan", lalu unduh Mandarin (Taiwan).</p>}
        {!canListen() && <p className="halus">Input suara belum didukung browser ini. Pakai tombol mikrofon di keyboard.</p>}
        {msg && <p className="pesan salah" role="alert">{msg}</p>}
      </section>

      <section>
        <h3>Mesin terjemahan</h3>
        <p className="halus">
          {ai === null ? 'Memeriksa AI…' : ai === 'gagal' ? 'AI tidak bisa dihubungi sekarang.' : ai.ai ? (aiRejected() ? 'AI terpasang, tapi sedang ditolak penyedianya. Lihat README bagian Menyalakan AI.' : 'AI terpasang di server.') : 'AI belum aktif di server. Lihat README untuk menyalakannya.'}
        </p>
        {((typeof ai === 'object' && ai?.pin) || s.pin) && (
          <label className="isian">PIN mesin AI
            <input type="password" inputMode="numeric" autoComplete="off" value={s.pin} onChange={(e) => setState({ pin: e.target.value })} />
          </label>
        )}
        <label className="sakelar"><input type="checkbox" checked={s.utamakanHp} onChange={(e) => setState({ utamakanHp: e.target.checked })} /><span>Utamakan penerjemah di HP, lebih privat tapi kurang luwes</span></label>
        <label className="sakelar"><input type="checkbox" checked={s.pakaiMyMemory} onChange={(e) => setState({ pakaiMyMemory: e.target.checked })} /><span>Boleh pakai MyMemory kalau mesin lain gagal. Teks dikirim ke layanan luar.</span></label>
      </section>

      <Offline />

      <section>
        <h3>Data di HP ini</h3>
        <p className="halus">{s.riwayat.length} riwayat dan {s.simpanan.length} simpanan. Semuanya hanya ada di HP ini.</p>
        {yakin ? (
          <div className="tombol">
            <button type="button" className="bahaya" onClick={() => { setState({ ...DEFAULTS, pin: s.pin, kurs: s.kurs }); setYakin(false) }}>Ya, hapus semuanya</button>
            <button type="button" className="kedua" onClick={() => setYakin(false)}>Jangan</button>
          </div>
        ) : (
          <div className="tombol">
            <button type="button" className="kedua" onClick={() => setState({ riwayat: [] })} disabled={!s.riwayat.length}>Hapus riwayat</button>
            <button type="button" className="kedua" onClick={() => setYakin(true)}>Hapus semua data</button>
          </div>
        )}
      </section>
    </Dialog>
  )
}
