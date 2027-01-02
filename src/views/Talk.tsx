import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowDownUp, CircleHelp, Keyboard, Mic, RotateCw, SendHorizontal, Square, Trash2, TriangleAlert, Volume2, VolumeX } from 'lucide-react'
import { Reading } from '../components/Sign'
import type { ShowData } from '../components/Show'
import { balikLokal, hangatkan, translate } from '../lib/engine'
import { useLayarNyala } from '../lib/layar'
import { mungkinTanya } from '../lib/match'
import { kalimatRagu, kartuPastikan, periksaRagu } from '../lib/ragu'
import { listen, primeSpeech, speak, stopSpeaking, type Listening } from '../lib/speech'
import { addHistory, getState, setState, useStore } from '../lib/store'
import { hangatkanSuara } from '../lib/suara-lokal'
import { LANGS, type Lang, type Translation } from '../lib/types'

export interface Message {
  id: number
  dari: 'saya' | 'dia'
  source: string
  t?: Translation
  error?: string
  didengar?: boolean
  /** Hasilnya mencurigakan, jadi belum diperlihatkan dan diucapkan ke lawan bicara. */
  tahan?: boolean
}
type Who = Message['dari']

const KATA: Record<Lang, { ulang: string; mic: string; stop: string; ketik: string; kirim: string; kosong: string; tunggu: string }> = {
  id: { ulang: 'Coba lagi', mic: 'Ketuk lalu bicara', stop: 'Selesai', ketik: 'Ketik', kirim: 'Kirim', kosong: 'Terjemahan ucapan dia muncul di sini.', tunggu: 'Menerjemahkan' },
  en: { ulang: 'Try again', mic: 'Tap to speak', stop: 'Done', ketik: 'Type', kirim: 'Send', kosong: 'Translations appear here.', tunggu: 'Translating' },
  zh: { ulang: '再試一次', mic: '按一下說中文', stop: '說完了', ketik: '打字', kirim: '送出', kosong: '對方說的話會翻成中文，顯示在這裡。', tunggu: '翻譯中' },
}
let nextId = 1

function Pane({ who, lang, messages, mic, interim, kabar, err, onMic, onSend, onError, onKirim, onTanya, onUlang, onShow, balik }: {
  who: Who
  lang: Lang
  messages: Message[]
  mic: boolean
  interim: string
  kabar: string
  err: string
  onMic(): void
  onSend(t: string): void
  onError(msg: string): void
  onKirim(m: Message): void
  onTanya(m: Message): void
  onUlang(m: Message): void
  onShow(d: ShowData): void
  balik: boolean
}) {
  const k = KATA[lang]
  const end = useRef<HTMLDivElement>(null)
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  useEffect(() => {
    const box = end.current?.parentElement
    if (box) box.scrollTop = box.scrollHeight
  }, [messages, interim])
  return (
    <section className={`sisi ${who}${balik ? ' balik' : ''}`} lang={LANGS[lang].html} aria-label={who === 'saya' ? 'Sisi saya' : 'Sisi lawan bicara'}>
      <div className="obrolan" tabIndex={0} role="log" aria-label={who === 'saya' ? 'Percakapan di sisi saya' : 'Percakapan di sisi lawan bicara'}>
        {messages.length === 0 && !interim && <p className="kosong">{k.kosong}</p>}
        {messages.map((m) => {
          const own = m.dari === who
          const body = own ? m.source : m.tahan ? undefined : m.t?.text
          const ragu = who === 'saya' && m.t ? kalimatRagu(periksaRagu(m.t)) : []
          return (
            <div key={m.id} className={own ? 'kata sendiri' : 'kata'}>
              {body ? <p>{body}</p> : <p className="kosong">{m.error ? m.error : k.tunggu + '…'}</p>}
              {own && m.error && <p className="gagal">{m.error}</p>}
              {own && m.error && <button type="button" className="teks tanya" onClick={() => onUlang(m)}><RotateCw /> {k.ulang}</button>}
              {/* Di sisi saya, kalimat Mandarin yang diucapkan HP ikut tampil supaya bisa ditiru. */}
              {who === 'saya' && own && m.t?.to === 'zh' && <Reading text={m.t.text} />}
              {who === 'saya' && own && m.t?.back && <p className="arti-balik"><span>{m.t.engine === 'frasa' ? 'Dipakai frasa' : 'Artinya balik'}</span> {m.t.back}</p>}
              {ragu.map((r) => <p key={r} className="pesan awas"><TriangleAlert /> <span>{r}</span></p>)}
              {who === 'saya' && m.tahan && (
                <div className="tahan">
                  <p>Belum disampaikan ke dia. Kalau salah, ucapkan lagi atau ketik.</p>
                  <button type="button" className="kedua" onClick={() => onKirim(m)}>Sudah benar, sampaikan</button>
                </div>
              )}
              {who === 'saya' && own && m.t && m === messages.at(-1) && mungkinTanya(m.source, lang) && (
                <button type="button" className="teks tanya" onClick={() => onTanya(m)}><CircleHelp /> Maksudku bertanya</button>
              )}
              {who === 'saya' && !own && m.t?.back && m.t.engine !== 'frasa' && (
                <button type="button" className="teks tanya" onClick={() => onShow({ text: kartuPastikan(m.t!.back!), lang: 'zh', sumber: `Aku menangkapnya: ${m.t!.text}` })}><CircleHelp /> Tanya dia, benar begini?</button>
              )}
              {m.t && !m.tahan && (
                <button type="button" className="ikon kecil" onClick={() => speak(m.t!.text, m.t!.to).catch((e) => onError(e.message))} aria-label={lang === 'zh' ? '播放' : 'Putar suara'}><Volume2 /></button>
              )}
            </div>
          )
        })}
        {interim && <div className="kata sendiri"><p>{interim}</p></div>}
        {kabar && <p className="kosong" role="status" lang="id">{kabar}</p>}
        <div ref={end} />
      </div>
      {err && <p className="pesan salah" role="alert">{err}</p>}
      {typing ? (
        <form className="ketik" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onSend(text.trim()); setText('') } setTyping(false) }}>
          <input autoFocus value={text} maxLength={500} onChange={(e) => setText(e.target.value)} aria-label={k.ketik} />
          <button type="submit" className="ikon" aria-label={k.kirim}><SendHorizontal /></button>
        </form>
      ) : (
        <div className="bicara">
          <button type="button" className={'mic-lebar' + (mic ? ' nyala' : '')} onClick={onMic}>{mic ? <Square fill="currentColor" /> : <Mic />}<span>{mic ? k.stop : k.mic}</span></button>
          <button type="button" className="ikon" onClick={() => setTyping(true)} aria-label={k.ketik}><Keyboard /></button>
        </div>
      )}
    </section>
  )
}

export function Talk({ messages, setMessages, onShow }: { messages: Message[]; setMessages: Dispatch<SetStateAction<Message[]>>; onShow(d: ShowData): void }) {
  const { suaraOtomatis } = useStore()
  const [saya, setSaya] = useState<Lang>('id')
  const dia: Lang = 'zh'
  const [putar, setPutar] = useState(true)
  const [aktif, setAktif] = useState<Who | null>(null)
  const [interim, setInterim] = useState('')
  const [kabar, setKabar] = useState('')
  const [err, setErr] = useState<{ who: Who; msg: string } | null>(null)
  const mic = useRef<Listening | null>(null)
  const balikan = useRef<AbortController | null>(null)
  /** Pesan yang masih ditunggu. Yang percakapannya sudah dihapus atau ditinggal tidak ikut diucapkan. */
  const ditunggu = useRef(new Set<number>())
  useLayarNyala()

  useEffect(() => {
    if (!navigator.onLine) hangatkanSuara([saya, dia])
  }, [saya])

  useEffect(() => () => {
    mic.current?.cancel()
    balikan.current?.abort()
    ditunggu.current.clear()
    stopSpeaking()
  }, [])

  async function send(who: Who, text: string, didengar = false) {
    const from = who === 'saya' ? saya : dia
    const to = who === 'saya' ? dia : saya
    const id = nextId++
    // Kalimat baru didahulukan daripada arti balik kalimat sebelumnya.
    balikan.current?.abort()
    const c = (balikan.current = new AbortController())
    setMessages((m) => [...m, { id, dari: who, source: text, didengar }])
    ditunggu.current.add(id)
    try {
      const t = { ...(await translate({ text, from, to, tone: 'umum' })), ...(didengar && { didengar }) }
      addHistory(t)
      if (t.perluKunci) setErr({ who: 'saya', msg: 'Memakai mesin cadangan. Tempel kunci Groq di Pengaturan supaya memakai AI.' })
      const tahan = who === 'saya' && kalimatRagu(periksaRagu(t)).length > 0
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, t, tahan } : x)))
      if (getState().suaraOtomatis && !tahan && ditunggu.current.has(id)) speak(t.text, to).catch((e) => setErr({ who: 'saya', msg: e.message }))
      if (!t.back && t.engine !== 'frasa') {
        void balikLokal(t, c.signal).then((back) => {
          if (back && !c.signal.aborted) setMessages((m) => m.map((x) => (x.id === id && x.t ? { ...x, t: { ...x.t, back } } : x)))
        })
      }
    } catch (e) {
      const error = e instanceof Error ? e.message : 'Gagal menerjemahkan.'
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, error } : x)))
    } finally {
      ditunggu.current.delete(id)
    }
  }

  function sampaikan(pesan: Message) {
    setMessages((m) => m.map((x) => (x.id === pesan.id ? { ...x, tahan: false } : x)))
    speak(pesan.t!.text, pesan.t!.to).catch((e) => setErr({ who: 'saya', msg: e.message }))
  }

  function ulangi(pesan: Message) {
    primeSpeech()
    setMessages((m) => m.filter((x) => x.id !== pesan.id))
    void send(pesan.dari, pesan.source, pesan.didengar)
  }

  /** Kalimat yang tadinya dikira pernyataan disampaikan ulang sebagai pertanyaan. */
  function tanyakan(pesan: Message) {
    primeSpeech()
    setMessages((m) => m.filter((x) => x.id !== pesan.id))
    void send('saya', pesan.source.trim() + '?', pesan.didengar)
  }

  function toggleMic(who: Who) {
    if (aktif === who) return mic.current?.stop()
    mic.current?.cancel()
    setErr(null)
    setInterim('')
    setKabar('')
    hangatkan()
    primeSpeech()
    setAktif(who)
    mic.current = listen(who === 'saya' ? saya : dia, {
      interim: setInterim,
      kabar: setKabar,
      done: (t, diHp) => {
        setAktif(null)
        setInterim('')
        if (t) void send(who, t, diHp)
      },
      error: (msg) => {
        setAktif(null)
        setInterim('')
        setErr({ who, msg })
      },
    })
  }

  const pane = (who: Who) => (
    <Pane
      who={who}
      lang={who === 'saya' ? saya : dia}
      messages={messages}
      mic={aktif === who}
      interim={aktif === who ? interim : ''}
      kabar={aktif === who && !interim ? kabar : ''}
      err={err?.who === who ? err.msg : ''}
      onMic={() => toggleMic(who)}
      onSend={(t) => {
        primeSpeech()
        void send(who, t)
      }}
      onError={(msg) => setErr({ who: 'saya', msg })}
      onKirim={sampaikan}
      onTanya={tanyakan}
      onUlang={ulangi}
      onShow={onShow}
      balik={who === 'dia' && putar}
    />
  )

  return (
    <>
      {pane('dia')}
      <div className="tengah">
        <button type="button" aria-pressed={putar} onClick={() => setPutar(!putar)}><ArrowDownUp /><span>Berhadapan</span></button>
        <button type="button" aria-pressed={suaraOtomatis} onClick={() => setState({ suaraOtomatis: !suaraOtomatis })}>{suaraOtomatis ? <Volume2 /> : <VolumeX />}<span>Suara</span></button>
        <label className="sr" htmlFor="bahasa-saya">Bahasa saya</label>
        <select id="bahasa-saya" value={saya} onChange={(e) => setSaya(e.target.value as Lang)}>
          <option value="id">Indonesia</option>
          <option value="en">English</option>
        </select>
        <button type="button" className="ikon" disabled={!messages.length} onClick={() => { ditunggu.current.clear(); stopSpeaking(); setMessages([]) }} aria-label="Hapus percakapan"><Trash2 /></button>
      </div>
      {pane('saya')}
    </>
  )
}
