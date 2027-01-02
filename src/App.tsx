import { useCallback, useEffect, useState } from 'react'
import { BookOpenText, Camera, Languages, MessagesSquare, Settings as Gear, WalletCards } from 'lucide-react'
import { Settings } from './components/Settings'
import { Show, type ShowData } from './components/Show'
import { ambilKiriman, arahTeks } from './lib/kiriman'
import type { Translation } from './lib/types'
import { Translate, type Draft } from './views/Translate'
import { Talk, type Message } from './views/Talk'
import { Photo } from './views/Photo'
import { Phrases } from './views/Phrases'
import { Pocket } from './views/Pocket'

const TABS = [
  ['terjemah', 'Terjemah', Languages],
  ['ngobrol', 'Ngobrol', MessagesSquare],
  ['foto', 'Foto', Camera],
  ['frasa', 'Frasa', BookOpenText],
  ['saku', 'Saku', WalletCards],
] as const
type Tab = (typeof TABS)[number][0]

const fromHash = (): Tab => TABS.find(([k]) => k === location.hash.slice(1))?.[0] ?? 'terjemah'

function useOnline() {
  const [on, set] = useState(navigator.onLine)
  useEffect(() => {
    const f = () => set(navigator.onLine)
    addEventListener('online', f)
    addEventListener('offline', f)
    return () => {
      removeEventListener('online', f)
      removeEventListener('offline', f)
    }
  }, [])
  return on
}

export function App() {
  const [tab, setTab] = useState<Tab>(fromHash)
  const [draft, setDraft] = useState<Draft>({ text: '', from: 'id', to: 'zh', tone: 'umum', result: null })
  const [messages, setMessages] = useState<Message[]>([])
  const [show, setShow] = useState<ShowData | null>(null)
  const [settings, setSettings] = useState(false)
  const [kiriman, setKiriman] = useState<File | null>(null)
  // Foto yang sudah dibaca tidak hilang saat pindah tab, karena membacanya ulang lama.
  const [pernahFoto, setPernahFoto] = useState(tab === 'foto')
  if (tab === 'foto' && !pernahFoto) setPernahFoto(true)
  const online = useOnline()

  useEffect(() => {
    void ambilKiriman().then((k) => {
      if (k?.foto) {
        setKiriman(k.foto)
        location.hash = 'foto'
      } else if (k) {
        setDraft((d) => ({ ...d, ...arahTeks(k.teks, d), text: k.teks, result: null, jalan: true }))
        location.hash = 'terjemah'
      }
    })
  }, [])

  useEffect(() => {
    const f = () => setTab(fromHash())
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])

  const openTranslation = useCallback((t: Translation) => {
    setDraft((d) => ({ ...d, text: t.source, from: t.from, to: t.to, result: t }))
    location.hash = 'terjemah'
    scrollTo(0, 0)
  }, [])

  return (
    <>
      <header className="atas">
        <a className="merek" href="#terjemah">
          <img src="/icon.svg" alt="" width="30" height="30" />
          <span>Translate Taiwan</span>
        </a>
        {!online && <span className="status" role="status">Offline</span>}
        <nav aria-label="Menu utama">
          {TABS.map(([k, nama, Icon]) => (
            <a key={k} href={'#' + k} aria-current={tab === k ? 'page' : undefined}>
              <Icon aria-hidden="true" />
              <span>{nama}</span>
            </a>
          ))}
        </nav>
        <button type="button" className="ikon" onClick={() => setSettings(true)} aria-label="Pengaturan"><Gear /></button>
      </header>
      <main className={'isi ' + tab}>
        <h1 className="sr">{TABS.find(([k]) => k === tab)![1]}</h1>
        <Translate aktif={tab === 'terjemah'} draft={draft} setDraft={setDraft} onShow={setShow} onSettings={() => setSettings(true)} />
        {tab === 'ngobrol' && <Talk messages={messages} setMessages={setMessages} onShow={setShow} />}
        {pernahFoto && <Photo aktif={tab === 'foto'} kiriman={kiriman} onKiriman={() => setKiriman(null)} onShow={setShow} onSettings={() => setSettings(true)} />}
        {tab === 'frasa' && <Phrases onShow={setShow} onOpen={openTranslation} />}
        {tab === 'saku' && <Pocket onShow={setShow} />}
      </main>
      {settings && <Settings onClose={() => setSettings(false)} />}
      {show && <Show data={show} onClose={() => setShow(null)} />}
    </>
  )
}
