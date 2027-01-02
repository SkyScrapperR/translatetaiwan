import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowLeftRight, ClipboardPaste, Mic, Square, X } from 'lucide-react'
import { Paket } from '../components/Paket'
import { Result } from '../components/Result'
import type { ShowData } from '../components/Show'
import { balikLokal, hangatkan, MAX_CHARS, translate, TranslateError } from '../lib/engine'
import { arahTeks } from '../lib/kiriman'
import type { Tahap } from '../lib/lokal'
import { similarPhrases } from '../lib/match'
import { usePaket } from '../lib/paket'
import { canListen, listen, primeSpeech, type Listening } from '../lib/speech'
import { addHistory, setState, useStore } from '../lib/store'
import { LANGS, type Lang, type Tone, type Translation } from '../lib/types'

export interface Draft {
  text: string
  from: Lang
  to: Lang
  tone: Tone
  result: Translation | null
  /** Langsung diterjemahkan begitu layar ini tampil. */
  jalan?: boolean
}

const bisaTempel = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText
const TONES: [Tone, string][] = [['umum', 'Siapa saja'], ['tamu', 'Tamu'], ['atasan', 'Atasan'], ['teman', 'Teman']]
const CONTOH: Record<Lang, string> = {
  id: 'Tulis, tempel, atau bicara di sini',
  zh: '請輸入中文，或按麥克風說話',
  en: 'Type here or tap the microphone',
}

export function Translate({ aktif, draft, setDraft, onShow, onSettings }: {
  /** Tetap terpasang selagi pengguna melihat tab lain, supaya terjemahan yang sedang berjalan tidak batal. */
  aktif: boolean
  draft: Draft
  setDraft: Dispatch<SetStateAction<Draft>>
  onShow(d: ShowData): void
  onSettings(): void
}) {
  const { text, from, to, tone, result } = draft
  const { riwayat, laporan, ajakanCekDitutup } = useStore()
  const paket = usePaket()
  const [busy, setBusy] = useState(false)
  const [tahap, setTahap] = useState<Tahap | null>(null)
  const [error, setError] = useState<{ msg: string; kode?: string } | null>(null)
  const [mic, setMic] = useState<Listening | null>(null)
  const [kabar, setKabar] = useState('')
  const [semua, setSemua] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const micRef = useRef<Listening | null>(null)
  micRef.current = mic

  useEffect(() => () => {
    abort.current?.abort()
    micRef.current?.cancel()
  }, [])
  useEffect(() => {
    if (aktif) return
    micRef.current?.cancel()
    setMic(null)
  }, [aktif])

  useEffect(() => {
    const a = area.current
    if (!a) return
    a.style.height = 'auto'
    a.style.height = Math.min(a.scrollHeight, 280) + 'px'
  }, [text, aktif])

  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const suggestions = useMemo(() => (result || busy ? [] : similarPhrases(text, from)), [text, from, result, busy])

  async function run(input = text, dir = { from, to }, didengar = false) {
    const clean = input.trim()
    if (!clean) return area.current?.focus()
    abort.current?.abort()
    const c = (abort.current = new AbortController())
    setBusy(true)
    setTahap(null)
    setError(null)
    dir = arahTeks(clean, dir)
    set({ text: input, ...dir, result: null, jalan: false })
    try {
      const t = { ...(await translate({ text: clean, ...dir, tone, signal: c.signal, onTahap: setTahap })), ...(didengar && { didengar }) }
      set({ result: t })
      addHistory(t)
      if (t.engine === 'paket') {
        void balikLokal(t, c.signal).then((back) => {
          if (!back || c.signal.aborted) return
          const lengkap = { ...t, back }
          setDraft((d) => (d.result === t ? { ...d, result: lengkap } : d))
          addHistory(lengkap)
        })
      }
    } catch (e) {
      if (c.signal.aborted) return
      setError({ msg: e instanceof Error ? e.message : 'Gagal menerjemahkan.', kode: e instanceof TranslateError ? e.kode : undefined })
    } finally {
      if (abort.current === c) setBusy(false)
    }
  }

  function startMic(dir = { from, to }) {
    if (mic) return mic.stop()
    setError(null)
    setKabar('')
    hangatkan()
    primeSpeech()
    set({ ...dir, text: '', result: null })
    const l = listen(dir.from, {
      interim: (t) => set({ text: t }),
      kabar: setKabar,
      done: (t, diHp) => {
        setMic(null)
        if (t) void run(t.slice(0, MAX_CHARS), dir, diHp)
      },
      error: (msg) => {
        setMic(null)
        setError({ msg })
      },
    })
    setMic(l)
  }

  // Kiriman dari aplikasi lain langsung diterjemahkan.
  useEffect(() => {
    if (draft.jalan) void run()
  }, [draft.jalan])

  async function tempel() {
    setError(null)
    try {
      const isi = (await navigator.clipboard.readText()).trim().slice(0, MAX_CHARS)
      if (isi) return void run(isi)
      setError({ msg: 'Belum ada teks yang disalin.' })
    } catch {
      setError({ msg: 'Browser belum mengizinkan tempel otomatis. Tekan lama kotaknya, lalu pilih Tempel.' })
    }
  }

  function stopAll() {
    abort.current?.abort()
    mic?.cancel()
    setMic(null)
    setBusy(false)
    setError(null)
  }

  function swap() {
    stopAll()
    set({ from: to, to: from, text: result?.text ?? text, result: null })
  }
  function choose(side: 'from' | 'to', v: Lang) {
    const other = side === 'from' ? to : from
    if (v === other) return swap()
    stopAll()
    set({ [side]: v, result: null })
  }
  function reply() {
    const dir = { from: to, to: from }
    if (canListen()) startMic(dir)
    else {
      set({ ...dir, text: '', result: null })
      area.current?.focus()
    }
  }

  const list = riwayat.filter((r) => r !== result && !(result && r.source === result.source && r.text === result.text))
  const pick = (v: Lang, side: 'from' | 'to') => (
    <select value={v} onChange={(e) => choose(side, e.target.value as Lang)} aria-label={side === 'from' ? 'Dari bahasa' : 'Ke bahasa'}>
      {(Object.keys(LANGS) as Lang[]).map((k) => (
        <option key={k} value={k}>{LANGS[k].nama}</option>
      ))}
    </select>
  )

  if (!aktif) return null
  return (
    <>
      <div className="kolom">
        <form
          className="tulis"
          onSubmit={(e) => {
            e.preventDefault()
            // Selagi mikrofon menyala, tombol ini berarti selesai bicara. Menerjemahkan langsung akan jalan dua kali.
            if (mic) return mic.stop()
            void run()
          }}
        >
          <div className="arah">
            {pick(from, 'from')}
            <button type="button" className="ikon" onClick={swap} aria-label="Tukar arah bahasa"><ArrowLeftRight /></button>
            {pick(to, 'to')}
          </div>
          <div className="kotak">
            <textarea
              ref={area}
              value={text}
              maxLength={MAX_CHARS}
              rows={3}
              lang={LANGS[from].html}
              placeholder={mic ? kabar || (from === 'zh' ? '請說…' : from === 'en' ? 'Listening…' : 'Mendengarkan…') : CONTOH[from]}
              aria-label={`Teks ${LANGS[from].nama}`}
              enterKeyHint="go"
              onFocus={hangatkan}
              onChange={(e) => {
                if (busy || mic) stopAll()
                setError(null)
                set({ text: e.target.value, result: null })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.form?.requestSubmit()
                }
              }}
            />
            {text && !mic && (
              <button type="button" className="ikon hapus" aria-label="Kosongkan teks" onClick={() => { stopAll(); set({ text: '', result: null }); area.current?.focus() }}><X /></button>
            )}
            {!text && !mic && bisaTempel && <button type="button" className="teks tempel" onClick={() => void tempel()}><ClipboardPaste /> Tempel</button>}
          </div>
          {to === 'zh' && (
            <fieldset className="pilihan">
              <legend>Bicara ke</legend>
              {TONES.map(([k, nama]) => (
                <label key={k}>
                  <input type="radio" name="nada" checked={tone === k} onChange={() => set({ tone: k })} />
                  <span>{nama}</span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="tombol">
            <button type="button" className={'mic' + (mic ? ' nyala' : '')} onClick={() => startMic()} aria-label={mic ? 'Selesai bicara' : `Bicara ${LANGS[from].nama}`}>
              {mic ? <Square fill="currentColor" /> : <Mic />}
            </button>
            {busy ? (
              <button type="button" className="utama" onClick={stopAll}>Batalkan</button>
            ) : (
              <button type="submit" className="utama">Terjemahkan</button>
            )}
          </div>
        </form>

        {suggestions.length > 0 && (
          <div className="saran">
            <h2>Frasa siap pakai yang mirip</h2>
            <ul>
              {suggestions.map((p) => (
                <li key={p.key}>
                  <button
                    type="button"
                    onClick={() => {
                      stopAll()
                      const t: Translation = { source: p[from], text: p[to], from, to, engine: 'frasa', tip: p.note }
                      set({ text: p[from], result: t })
                      setError(null)
                      addHistory(t)
                    }}
                  >
                    <span lang={LANGS[from].html}>{p[from]}</span>
                    <span lang={LANGS[to].html}>{p[to]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="kolom" aria-live="polite">
        {busy && tahap && 'teks' in tahap && <p className="papan sementara" lang={LANGS[to].html}>{tahap.teks}</p>}
        {busy && !(tahap && 'teks' in tahap) && <div className="papan tunggu" role="status"><span className={tahap ? undefined : 'sr'}>{tahap ? 'Menyiapkan penerjemah di HP…' : 'Menerjemahkan'}</span><svg viewBox="0 0 300 60" aria-hidden="true"><path d="M10 45L55 15L85 36L130 8L165 40L200 22L240 46L290 18" pathLength="1" /></svg></div>}
        {error && (
          <div className="pesan salah" role="alert">
            <span>{error.msg}</span>
            {error.kode === 'pin' && <button type="button" className="teks" onClick={onSettings}>Pasang AI</button>}
          </div>
        )}
        {result && <Result t={result} onShow={onShow} onReply={reply} onTanya={() => void run(result.source.trim() + '?', undefined, result.didengar)} onBetul={(x) => { abort.current?.abort(); set({ result: x }) }} onSettings={onSettings} />}
        <Paket utama />
        {paket.terjemah.siap && paket.suara.siap && !laporan && !ajakanCekDitutup && !result && !busy && (
          <div className="pesan ajak">
            <span>Paket offline sudah terpasang. Coba sekali apakah semuanya jalan di HP-mu, sekalian mencari pengaturan tercepat.</span>
            <button type="button" className="teks" onClick={onSettings}>Cek HP ini</button>
            <button type="button" className="teks" onClick={() => setState({ ajakanCekDitutup: true })}>Nanti saja</button>
          </div>
        )}
        {list.length > 0 && (
          <section className="riwayat">
            <h2>Terakhir diterjemahkan</h2>
            <ul>
              {list.slice(0, semua ? 200 : 6).map((r) => (
                <li key={r.at + r.source}>
                  <button type="button" onClick={() => { stopAll(); set({ text: r.source, from: r.from, to: r.to, result: r }); scrollTo({ top: 0 }) }}>
                    <span lang={LANGS[r.from].html}>{r.source}</span>
                    <span lang={LANGS[r.to].html}>{r.text}</span>
                  </button>
                </li>
              ))}
            </ul>
            {list.length > 6 && <button type="button" className="teks" onClick={() => setSemua(!semua)}>{semua ? 'Ringkas' : `Lihat semua (${list.length})`}</button>}
          </section>
        )}
      </div>
    </>
  )
}
