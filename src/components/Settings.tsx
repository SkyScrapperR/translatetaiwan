import { lazy, Suspense, useEffect, useState } from 'react'
import { deviceState, deviceSupported, prepareDevice } from '../lib/device'
import { canListen, hasVoice, speak } from '../lib/speech'
import { kirimCadangan, pulihkan } from '../lib/cadangan'
import { checkKey, testAi } from '../lib/engine'
import { DEFAULTS, setState, useStore } from '../lib/store'
import type { Lang, ReadingMode } from '../lib/types'
import { usePaket } from '../lib/paket'
import { pasangAplikasi, usePasang } from '../lib/pasang'
import { Dialog } from './Dialog'
import { Istilah, KoreksiSaya } from './Istilah'
import { Paket } from './Paket'

const CekHp = lazy(() => import('./CekHp'))

const MODES: [ReadingMode, string, string][] = [
  ['indo', 'Ala Indonesia', 'ching wen'],
  ['pinyin', 'Pinyin', 'qǐng wèn'],
  ['zhuyin', 'Zhuyin', 'ㄑㄧㄥˇ ㄨㄣˋ'],
]
const SUARA = [['auto', 'Otomatis', 'Suara HP dulu'], ['hp', 'Suara HP', 'Logat Taiwan'], ['aplikasi', 'Suara aplikasi', 'Selalu tanpa internet']] as const
const PAIRS: [Lang, Lang][] = [['id', 'zh'], ['zh', 'id'], ['en', 'zh'], ['zh', 'en']]

/** Penerjemah bawaan Chrome, lebih kecil dari paket offline. Hanya tampil di HP yang memilikinya. */
function Bawaan() {
  const [state, set] = useState<'tidak-ada' | 'perlu-unduh' | 'siap' | 'unduh' | 'gagal'>('tidak-ada')
  const [p, setP] = useState(0)
  useEffect(() => {
    if (!deviceSupported()) return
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
  if (state === 'tidak-ada') return null
  return (
    <section>
      <h3>Penerjemah bawaan Chrome</h3>
      {state === 'siap' && <p>Siap. Dipakai tanpa sinyal kalau paket offline belum terpasang.</p>}
      {state === 'perlu-unduh' && <><p>HP ini punya penerjemah bawaan yang ukurannya kecil. Mutunya di bawah paket offline.</p><button type="button" className="kedua" onClick={() => void get()}>Unduh bahasa</button></>}
      {state === 'unduh' && <><p>Mengunduh, jangan tutup aplikasi.</p><progress value={p} max={1} aria-label="Kemajuan unduhan" /></>}
      {state === 'gagal' && <><p>Unduhan gagal. Cek Wi-Fi dan sisa memori HP.</p><button type="button" className="kedua" onClick={() => void get()}>Coba lagi</button></>}
    </section>
  )
}

/** Satu-satunya langkah untuk menyalakan AI: tempel kunci, sisanya dicek otomatis. */
function Ai() {
  const { kunciGroq, pin } = useStore()
  const [text, setText] = useState('')
  const [ganti, setGanti] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)

  async function save(raw: string) {
    const c = checkKey(raw)
    if ('salah' in c) return setMsg({ ok: false, t: c.salah })
    setState({ kunciGroq: c.key })
    setText('')
    setBusy(true)
    setMsg(null)
    const r = await testAi()
    setBusy(false)
    setGanti(!r.ok)
    setMsg(r.ok ? { ok: true, t: `AI menyala. Contoh: ${r.hasil}` } : { ok: false, t: r.pesan })
  }

  return (
    <section className="ai">
      <h3>Terjemahan AI saat ada internet (tidak wajib)</h3>
      {kunciGroq && !ganti ? (
        <div className="tombol">
          <p>{busy ? 'Mencoba kunci…' : 'Memakai kunci Groq-mu.'}</p>
          <button type="button" className="teks" onClick={() => { setGanti(true); setMsg(null) }}>Ganti</button>
          <button type="button" className="teks" onClick={() => { setState({ kunciGroq: '' }); setMsg(null) }}>Hapus</button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void save(text) }}>
          <p>Salin kunci gratis dari <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">console.groq.com/keys</a>, tempel di sini, selesai.</p>
          <label className="isian">Kunci Groq
            <input
              type="password"
              autoComplete="off"
              value={text}
              placeholder="gsk_…"
              onChange={(e) => { setText(e.target.value); setMsg(null) }}
              onPaste={(e) => { e.preventDefault(); void save(e.clipboardData.getData('text')) }}
            />
          </label>
          <button type="submit" className="utama" disabled={busy || !text.trim()}>{busy ? 'Mencoba…' : 'Pasang'}</button>
        </form>
      )}
      {msg && <p className={'pesan ' + (msg.ok ? 'beres' : 'salah')} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}
      <p className="halus">Kunci hanya disimpan di HP ini. Saat menerjemahkan, kunci diteruskan lewat server aplikasi ke Groq dan tidak dicatat.</p>
      <details>
        <summary>Punya PIN server?</summary>
        <label className="isian">PIN mesin AI
          <input type="password" autoComplete="off" value={pin} onChange={(e) => setState({ pin: e.target.value })} />
        </label>
      </details>
    </section>
  )
}

export function Settings({ onClose }: { onClose(): void }) {
  const s = useStore()
  const paket = usePaket()
  const bisaPasang = usePasang()
  const [msg, setMsg] = useState('')
  const [yakin, setYakin] = useState(false)
  const [pulih, setPulih] = useState<{ ok: boolean; t: string } | null>(null)
  return (
    <Dialog title="Pengaturan" onClose={onClose} className="lembar pengaturan">
      <Paket />
      {!paket.terjemah.siap && <Bawaan />}
      <Suspense fallback={null}><CekHp /></Suspense>
      <Istilah />
      <KoreksiSaya />
      {bisaPasang && (
        <section>
          <h3>Pasang ke layar utama</h3>
          <p>Terbuka seperti aplikasi biasa, dan simpanannya tidak mudah terhapus browser.</p>
          <button type="button" className="kedua" onClick={() => void pasangAplikasi()}>Pasang aplikasi</button>
        </section>
      )}
      <Ai />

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
        <fieldset className="pilihan tegak">
          <legend>Yang mengucapkan Mandarin</legend>
          {SUARA.map(([k, nama, ket]) => (
            <label key={k}>
              <input type="radio" name="suara-mandarin" checked={s.suaraMandarin === k} onChange={() => setState({ suaraMandarin: k })} />
              <span>{nama}<i>{ket}</i></span>
            </label>
          ))}
        </fieldset>
        {!hasVoice('zh') && s.suaraMandarin !== 'aplikasi' && <p className="halus">HP ini belum punya suara Mandarin{s.suaraMandarin === 'auto' ? ', jadi yang dipakai suara aplikasi' : ''}. Kalau mau logat Taiwan: buka Setelan Android, cari "teks ke ucapan", lalu unduh Mandarin (Taiwan).</p>}
        {!canListen() && <p className="halus">Input suara belum didukung browser ini. Pakai tombol mikrofon di keyboard.</p>}
        {msg && <p className="pesan salah" role="alert">{msg}</p>}
      </section>

      <section>
        <h3>Mesin cadangan</h3>
        <label className="sakelar"><input type="checkbox" checked={s.utamakanHp} onChange={(e) => setState({ utamakanHp: e.target.checked })} /><span>Tetap olah di HP walau ada internet. Suara, foto, dan teks tidak dikirim ke mana pun.</span></label>
        <label className="sakelar"><input type="checkbox" checked={s.pakaiMyMemory} onChange={(e) => setState({ pakaiMyMemory: e.target.checked })} /><span>Boleh pakai MyMemory kalau mesin lain gagal. Teks dikirim ke layanan luar.</span></label>
      </section>

      <section>
        <h3>Data di HP ini</h3>
        <p className="halus">{s.riwayat.length} riwayat dan {s.simpanan.length} simpanan. Semuanya hanya ada di HP ini, termasuk kunci AI.</p>
        <p className="halus">Simpan cadangannya sesekali, supaya tidak hilang kalau HP rusak atau ganti. Kunci AI tidak ikut.</p>
        <div className="tombol">
          <button type="button" className="kedua" onClick={() => void kirimCadangan()}>Simpan cadangan</button>
          <label className="kedua pilih-berkas">Pulihkan
            <input type="file" accept="application/json,.json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void f?.text().then((t) => { const r = pulihkan(t); setPulih(r.ok ? { ok: true, t: `${r.jumlah} data dipulihkan dan digabung dengan yang sudah ada.` } : { ok: false, t: 'Ini bukan berkas cadangan dari aplikasi ini.' }) }) }} />
          </label>
        </div>
        {pulih && <p className={'pesan ' + (pulih.ok ? 'beres' : 'salah')} role={pulih.ok ? 'status' : 'alert'}>{pulih.t}</p>}
        {yakin ? (
          <div className="tombol">
            <button type="button" className="bahaya" onClick={() => { setState({ ...DEFAULTS, kurs: s.kurs }); setYakin(false) }}>Ya, hapus semuanya</button>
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
