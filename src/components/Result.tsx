import { useEffect, useState } from 'react'
import { Check, CircleHelp, Copy, Expand, PencilLine, Reply, Snail, Star, TriangleAlert, Volume2 } from 'lucide-react'
import { mungkinTanya } from '../lib/match'
import { kalimatRagu, kartuPastikan, periksaRagu, topikPenting } from '../lib/ragu'
import { speak } from '../lib/speech'
import { isSaved, toggleSaved, useStore } from '../lib/store'
import { LANGS, pasti, type Engine, type Translation } from '../lib/types'
import { Betulkan } from './Betulkan'
import type { ShowData } from './Show'
import { Sign } from './Sign'
import { Ucap } from './Ucap'

const MESIN: Record<Engine, string> = {
  frasa: 'Frasa siap pakai',
  koreksi: 'Terjemahan yang kamu betulkan sendiri',
  ai: 'Diterjemahkan AI',
  paket: 'Diterjemahkan di HP ini, tanpa internet',
  hp: 'Diterjemahkan Chrome di HP, tanpa internet',
  mymemory: 'Diterjemahkan MyMemory, mesin cadangan. Cek artinya sebelum dipakai.',
}

export function Result({ t, onShow, onReply, onTanya, onBetul, onSettings, bacaan }: { t: Translation; onShow(d: ShowData): void; onReply?(): void; onTanya?(): void; onBetul?(t: Translation): void; onSettings?(): void; bacaan?: string }) {
  const s = useStore()
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [ubah, setUbah] = useState(false)
  useEffect(() => {
    setErr('')
    setCopied(false)
    setUbah(false)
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
  const ragu = kalimatRagu(periksaRagu(t))
  const penting = !pasti(t.engine) && topikPenting(t)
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
      {ragu.map((r) => (
        <p key={r} className="pesan awas" role="alert"><TriangleAlert /> <span>{r}</span></p>
      ))}
      {t.perluKunci && (
        <p className="pesan awas">
          <span>{s.kunciGroq ? 'Ini dari mesin cadangan, karena kunci Groq-mu ditolak.' : 'Ini dari mesin cadangan. Tempel kunci Groq gratis sekali saja supaya memakai AI.'}</span>
          {onSettings && <button type="button" className="teks" onClick={onSettings}>{s.kunciGroq ? 'Periksa kunci' : 'Pasang AI'}</button>}
        </p>
      )}
      {onTanya && mungkinTanya(t.source, t.from) && <p className="pastikan"><button type="button" className="teks" onClick={onTanya}><CircleHelp /> Maksudku bertanya: “{t.source.trim()}?”</button></p>}
      {t.back && (
        <p className="balikan" lang={LANGS[t.from].html}>
          <strong lang="id">{t.engine === 'frasa' ? 'Dipakai frasa yang sudah pasti' : 'Kalau diterjemahkan balik'}</strong>
          {t.back}
        </p>
      )}
      {t.back && t.from === 'zh' && !pasti(t.engine) && (
        <div className={penting ? 'pesan penting' : 'pastikan'}>
          {penting && <span>Ini soal penting. Pastikan dulu ke orangnya sebelum kamu setuju atau bertindak.</span>}
          <button type="button" className="teks" onClick={() => onShow({ text: kartuPastikan(t.back!), lang: 'zh', sumber: `Aku menangkapnya: ${t.text}` })}><CircleHelp /> Tanya dia, benar begini?</button>
        </div>
      )}
      {t.back && t.from !== 'zh' && penting && !ragu.length && <p className="pesan penting"><span>Ini soal penting. Cocokkan dulu arti balik di atas dengan maksudmu sebelum ditunjukkan.</span></p>}
      {t.tip && <p className="tip">{t.tip}</p>}
      {t.to === 'zh' && !bacaan && <Ucap text={t.text} />}
      {onBetul && (ubah
        ? <Betulkan t={t} onJadi={onBetul} onBatal={() => setUbah(false)} />
        : <p className="pastikan"><button type="button" className="teks" onClick={() => setUbah(true)}><PencilLine /> Hasilnya salah? Betulkan</button></p>)}
      <div className="kaki">
        <small>{MESIN[t.engine]}</small>
        {onReply && <button type="button" className="teks" onClick={onReply}><Reply /> Giliran dia menjawab</button>}
      </div>
    </article>
  )
}
