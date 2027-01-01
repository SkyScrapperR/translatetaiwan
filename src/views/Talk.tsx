import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { ArrowDownUp, Keyboard, Mic, SendHorizontal, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import { Reading } from '../components/Sign'
import { hangatkan, translate } from '../lib/engine'
import { listen, primeSpeech, speak, stopSpeaking, type Listening } from '../lib/speech'
import { addHistory, setState, useStore } from '../lib/store'
import { hangatkanSuara } from '../lib/suara-lokal'
import { LANGS, type Lang, type Translation } from '../lib/types'

export interface Message {
  id: number
  dari: 'saya' | 'dia'
  source: string
  t?: Translation
  error?: string
}
type Who = Message['dari']

const KATA: Record<Lang, { mic: string; stop: string; ketik: string; kirim: string; kosong: string; tunggu: string }> = {
  id: { mic: 'Ketuk lalu bicara', stop: 'Selesai', ketik: 'Ketik', kirim: 'Kirim', kosong: 'Terjemahan ucapan dia muncul di sini.', tunggu: 'Menerjemahkan' },
  en: { mic: 'Tap to speak', stop: 'Done', ketik: 'Type', kirim: 'Send', kosong: 'Translations appear here.', tunggu: 'Translating' },
  zh: { mic: '按一下說中文', stop: '說完了', ketik: '打字', kirim: '送出', kosong: '對方說的話會翻成中文，顯示在這裡。', tunggu: '翻譯中' },
}
let nextId = 1

function Pane({ who, lang, messages, mic, interim, kabar, err, onMic, onSend, onError, balik }: {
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
          const body = own ? m.source : m.t?.text
          return (
            <div key={m.id} className={own ? 'kata sendiri' : 'kata'}>
              {body ? <p>{body}</p> : <p className="kosong">{m.error ? m.error : k.tunggu + '…'}</p>}
              {own && m.error && <p className="gagal">{m.error}</p>}
              {/* Di sisi saya, kalimat Mandarin yang diucapkan HP ikut tampil supaya bisa ditiru. */}
              {who === 'saya' && own && m.t?.to === 'zh' && <Reading text={m.t.text} />}
              {m.t && (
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

export function Talk({ messages, setMessages }: { messages: Message[]; setMessages: Dispatch<SetStateAction<Message[]>> }) {
  const { suaraOtomatis } = useStore()
  const [saya, setSaya] = useState<Lang>('id')
  const dia: Lang = 'zh'
  const [putar, setPutar] = useState(true)
  const [aktif, setAktif] = useState<Who | null>(null)
  const [interim, setInterim] = useState('')
  const [kabar, setKabar] = useState('')
  const [err, setErr] = useState<{ who: Who; msg: string } | null>(null)
  const mic = useRef<Listening | null>(null)

  useEffect(() => {
    if (!navigator.onLine) hangatkanSuara([saya, dia])
  }, [saya])

  useEffect(() => () => {
    mic.current?.cancel()
    stopSpeaking()
  }, [])

  async function send(who: Who, text: string) {
    const from = who === 'saya' ? saya : dia
    const to = who === 'saya' ? dia : saya
    const id = nextId++
    setMessages((m) => [...m, { id, dari: who, source: text }])
    try {
      const t = await translate({ text, from, to, tone: 'umum' })
      addHistory(t)
      if (t.perluKunci) setErr({ who: 'saya', msg: 'Memakai mesin cadangan. Tempel kunci Groq di Pengaturan supaya memakai AI.' })
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, t } : x)))
      if (suaraOtomatis) speak(t.text, to).catch((e) => setErr({ who: 'saya', msg: e.message }))
    } catch (e) {
      const error = e instanceof Error ? e.message : 'Gagal menerjemahkan.'
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, error } : x)))
    }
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
      done: (t) => {
        setAktif(null)
        setInterim('')
        if (t) void send(who, t)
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
        <button type="button" className="ikon" disabled={!messages.length} onClick={() => setMessages([])} aria-label="Hapus percakapan"><Trash2 /></button>
      </div>
      {pane('saya')}
    </>
  )
}
