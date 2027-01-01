import { useMemo, useState } from 'react'
import { Ear, GraduationCap, Search, Star } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { Latihan } from '../components/Latihan'
import { Result } from '../components/Result'
import type { ShowData } from '../components/Show'
import { useReader } from '../components/Sign'
import { CATEGORIES, PHRASES, type Phrase } from '../data/phrases'
import { ringkasLatihan } from '../lib/latihan'
import { searchPhrases } from '../lib/match'
import { useStore } from '../lib/store'
import { LANGS, type Lang, type Translation } from '../lib/types'

const asTranslation = (p: Phrase, from: Lang): Translation => ({ source: p[from], text: p.zh, from, to: 'zh', engine: 'frasa', tip: p.note })

export function Phrases({ onShow, onOpen }: { onShow(d: ShowData): void; onOpen(t: Translation): void }) {
  const store = useStore()
  const { simpanan, baca } = store
  const [latih, setLatih] = useState(false)
  const maju = ringkasLatihan(store)
  const reader = useReader()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('sapa')
  const [lang, setLang] = useState<'id' | 'en'>('id')
  const [open, setOpen] = useState<Phrase | null>(null)

  const shown = useMemo(() => {
    if (q.trim()) return searchPhrases(q)
    if (cat === 'dengar') return PHRASES.filter((p) => p.dengar)
    return PHRASES.filter((p) => p.cat === cat)
  }, [q, cat])
  const groups = q.trim() || cat === 'dengar' ? CATEGORIES.filter((c) => shown.some((p) => p.cat === c.key)) : CATEGORIES.filter((c) => c.key === cat)

  return (
    <>
      <div className="cari">
        <div className="cari-kotak">
          <Search aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari: babi, lembur" aria-label="Cari frasa" />
        </div>
        <label className="sr" htmlFor="bahasa-frasa">Bahasa daftar</label>
        <select id="bahasa-frasa" value={lang} onChange={(e) => setLang(e.target.value as 'id' | 'en')}>
          <option value="id">Indonesia</option>
          <option value="en">English</option>
        </select>
      </div>
      {!q.trim() && (
        <button type="button" className="ajak" onClick={() => setLatih(true)}>
          <GraduationCap aria-hidden="true" />
          <span><strong>Latihan 10 kalimat</strong><small>{maju.mulai ? `${maju.hafal} sudah hafal${maju.ulang ? `, ${maju.ulang} waktunya diulang` : ''}` : 'Sekitar 5 menit, mulai dari yang dipakai kerja'}</small></span>
        </button>
      )}
      {latih && <Latihan onClose={() => setLatih(false)} />}
      {!q.trim() && (
        <div className="kategori" role="group" aria-label="Kategori frasa">
          <button type="button" aria-pressed={cat === 'simpanan'} onClick={() => setCat('simpanan')}><Star aria-hidden="true" /> Simpananku</button>
          <button type="button" aria-pressed={cat === 'dengar'} onClick={() => setCat('dengar')}><Ear aria-hidden="true" /> Sering kamu dengar</button>
          {CATEGORIES.map((c) => <button key={c.key} type="button" aria-pressed={cat === c.key} onClick={() => setCat(c.key)}>{c.nama}</button>)}
        </div>
      )}
      {cat === 'simpanan' && !q.trim() ? (
        <section className="daftar">
          <h2>Simpananku</h2>
          {simpanan.length === 0 && <p className="halus">Belum ada. Ketuk bintang di hasil terjemahan untuk menyimpannya di sini, tetap bisa dibuka tanpa internet.</p>}
          <ul>
            {simpanan.map((t) => (
              <li key={t.at + t.source}>
                <button type="button" onClick={() => onOpen(t)}>
                  <span lang={LANGS[t.from].html}>{t.source}</span>
                  <span className="zh" lang={LANGS[t.to].html}>{t.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : shown.length === 0 ? (
        <p className="halus kosong-cari">Tidak ada frasa dengan kata itu. Tulis kalimatnya di tab <a href="#terjemah">Terjemah</a>.</p>
      ) : (
        groups.map((c) => (
          <section className="daftar" key={c.key}>
            <h2>{c.nama}</h2>
            <ul>
              {shown.filter((p) => p.cat === c.key).map((p) => (
                <li key={p.key}>
                  <button type="button" onClick={() => setOpen(p)}>
                    <span lang={lang}>{p[lang]}{p.dengar && cat !== 'dengar' && <Ear className="telinga" aria-label="sering kamu dengar" />}</span>
                    <span className="zh" lang="zh-Hant-TW">{p.zh}</span>
                    <span className="lafal">{p.bacaan ?? (reader ? reader.readText(p.zh, baca) : ' ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {open && (
        <Dialog title={open[lang]} onClose={() => setOpen(null)} className="lembar">
          <Result
            t={asTranslation(open, lang)}
            bacaan={open.bacaan}
            onShow={(d) => {
              setOpen(null)
              onShow(d)
            }}
          />
          <p className="halus" lang={lang === 'id' ? 'en' : 'id'}>{lang === 'id' ? open.en : open.id}</p>
          {open.bahasa && <p className="halus">Ini {open.bahasa}, bukan Mandarin. HP belum punya suaranya, jadi baca pelan sesuai ejaan.</p>}
        </Dialog>
      )}
    </>
  )
}
