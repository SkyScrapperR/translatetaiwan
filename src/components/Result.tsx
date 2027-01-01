import { useEffect, useState } from 'react'
import { Check, Copy, Expand, Reply, Snail, Star, TriangleAlert, Volume2 } from 'lucide-react'
import { kataHilang } from '../lib/cek'
import { angkaJelas } from '../lib/bahasa-chat'
import { missingNumbers } from '../lib/numbers'
import { speak } from '../lib/speech'
import { isSaved, toggleSaved, useStore } from '../lib/store'
import { LANGS, type Engine, type Translation } from '../lib/types'
import type { ShowData } from './Show'
import { Sign } from './Sign'
import { Ucap } from './Ucap'

const MESIN: Record<Engine, string> = {
  frasa: 'Frasa siap pakai',
  ai: 'Diterjemahkan AI',
  paket: 'Diterjemahkan di HP ini, tanpa internet',
  hp: 'Diterjemahkan Chrome di HP, tanpa internet',
  mymemory: 'Diterjemahkan MyMemory, mesin cadangan. Cek artinya sebelum dipakai.',
}

const rupa = (n: number) => n.toLocaleString('id-ID')

export function Result({ t, onShow, onReply, onSettings, bacaan }: { t: Translation; onShow(d: ShowData): void; onReply?(): void; onSettings?(): void; bacaan?: string }) {
  const s = useStore()
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    setErr('')
    setCopied(false)
  }, [t])
  const say = (pelan = false) => {
    setErr('')
    speak(t.text, t.to, { pelan }).catch((e) => setErr(e.message))
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(t.text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setErr('Tidak bisa menyalin otomatis. Tekan lama teksnya untuk menyalin.')
    }
  }
  const saved = isSaved(s, t)
  const missing = t.engine === 'frasa' ? [] : missingNumbers(t.from === 'zh' ? angkaJelas(t.source) : t.source, t.text)
  const kata = t.engine === 'frasa' ? [] : kataHilang(t.source, t.from, t.text, t.to)
  return (
    <article className="hasil">
      <Sign text={t.text} lang={t.to} bacaan={bacaan} />
      <div className="aksi">
        {!bacaan && (
          <>
            <button type="button" onClick={() => say()}><Volume2 /><span>Dengar</span></button>
            <button type="button" onClick={() => say(true)}><Snail /><span>Pelan</span></button>
          </>
        )}
        <button type="button" onClick={() => onShow({ text: t.text, lang: t.to, sumber: t.source, bacaan })}><Expand /><span>Tunjukkan</span></button>
        <button type="button" aria-pressed={saved} onClick={() => toggleSaved(t)}><Star fill={saved ? 'currentColor' : 'none'} /><span>{saved ? 'Tersimpan' : 'Simpan'}</span></button>
        <button type="button" onClick={copy}>{copied ? <Check /> : <Copy />}<span>{copied ? 'Tersalin' : 'Salin'}</span></button>
      </div>
      {err && <p className="pesan salah" role="alert">{err}</p>}
      {missing.length > 0 && (
        <p className="pesan awas" role="alert">
          <TriangleAlert /> <span>Angka {missing.map(rupa).join(' dan ')} tidak ketemu di hasil. Cek dulu sebelum dipakai.</span>
        </p>
      )}
      {kata.length > 0 && (
        <p className="pesan awas" role="alert">
          <TriangleAlert /> <span>Kata {kata.map((k) => `“${k}”`).join(' dan ')} tidak ketemu di hasil. Cek dulu sebelum dipakai.</span>
        </p>
      )}
      {t.perluKunci && (
        <p className="pesan awas">
          <span>{s.kunciGroq ? 'Ini dari mesin cadangan, karena kunci Groq-mu ditolak.' : 'Ini dari mesin cadangan. Tempel kunci Groq gratis sekali saja supaya memakai AI.'}</span>
          {onSettings && <button type="button" className="teks" onClick={onSettings}>{s.kunciGroq ? 'Periksa kunci' : 'Pasang AI'}</button>}
        </p>
      )}
      {t.back && (
        <p className="balikan" lang={LANGS[t.from].html}>
          <strong lang="id">Kalau diterjemahkan balik</strong>
          {t.back}
        </p>
      )}
      {t.tip && <p className="tip">{t.tip}</p>}
      {t.to === 'zh' && !bacaan && <Ucap text={t.text} />}
      <div className="kaki">
        <small>{MESIN[t.engine]}</small>
        {onReply && <button type="button" className="teks" onClick={onReply}><Reply /> Giliran dia menjawab</button>}
      </div>
    </article>
  )
}
