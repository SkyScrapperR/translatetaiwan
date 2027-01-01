import { useEffect, useState, type ReactNode } from 'react'
import type { Cell } from '../lib/reading'
import { LANGS, type Lang, type ReadingMode } from '../lib/types'
import { useStore } from '../lib/store'
import type { Nilai } from '../lib/ucapan'

type Reader = typeof import('../lib/reading')
let reader: Reader | undefined
const loading = () => import('../lib/reading').then((m) => (reader = m))

export function useReader(): Reader | undefined {
  const [r, set] = useState(reader)
  useEffect(() => {
    if (!r) void loading().then(set)
  }, [r])
  return r
}

// Tinggi nada memakai skala lima tingkat yang dipakai buku pelajaran Mandarin.
const PITCH: Record<number, number[]> = { 1: [5, 5], 2: [3, 5], 3: [2, 1, 1.5], 4: [5, 1], 0: [3, 2.6] }
const y = (p: number) => 5 + (5 - p) * 7

function Ridge({ tone, next }: { tone: number; next?: number }) {
  const pts = PITCH[tone] ?? PITCH[0]!
  const [x0, x1] = tone === 0 ? [34, 66] : [12, 88]
  const step = (x1 - x0) / (pts.length - 1)
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x0 + step * i} ${y(p)}`).join('')
  const end = y(pts[pts.length - 1]!)
  const to = next === undefined ? undefined : PITCH[next]?.[0]
  return (
    <svg className="punggung" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true">
      {to !== undefined && <path className="sambung" d={`M${x1} ${end}L${(next === 0 ? 134 : 112)} ${y(to)}`} />}
      <path className="nada" d={d} />
    </svg>
  )
}

export function Reading({ text, mode, nilai }: { text: string; mode?: ReadingMode; nilai?: Nilai[] }) {
  const { baca } = useStore()
  const r = useReader()
  const m = mode ?? baca
  if (!r) return <p className="baca polos" lang="zh-Hant-TW">{text}</p>
  const cells = r.readCells(text)
  const groups: ReactNode[][] = []
  let ke = 0
  cells.forEach((c: Cell, i) => {
    if (c.syl) {
      const n = cells[i + 1]
      groups.push([
        <span className={nilai ? 'suku n-' + (nilai[ke++] ?? 'beda') : 'suku'} key={i}>
          <Ridge tone={c.spoken ?? c.syl.tone} next={n?.syl ? n.spoken : undefined} />
          <span className="han">{c.char}</span>
          <span className="bunyi">{r.renderReading(c.syl, m)}</span>
        </span>,
      ])
    } else if (c.char === '\n') {
      groups.push([<span className="baris" key={i} />])
    } else {
      const node = <span className="sela" key={i}>{c.char}</span>
      const last = groups[groups.length - 1]
      if (last && /^[\p{P}\s]+$/u.test(c.char)) last.push(node)
      else groups.push([node])
    }
  })
  return (
    <div className="baca">
      <span className="sr" lang="zh-Hant-TW">{text}</span>
      <div className="deret" aria-hidden="true" lang="zh-Hant-TW">
        {groups.map((g, i) => (
          <span className="kelompok" key={i}>{g}</span>
        ))}
      </div>
    </div>
  )
}

const ukuran = (text: string, lang: Lang) => {
  const n = [...text].length * (lang === 'zh' ? 1 : 0.42)
  return n <= 7 ? 'xl' : n <= 16 ? 'l' : n <= 34 ? 'm' : 's'
}

/** Papan penunjuk jalan: tempat hasil terjemahan ditampilkan. */
export function Sign({ text, lang, children, bacaan }: { text: string; lang: Lang; children?: ReactNode; bacaan?: string }) {
  return (
    <div className="papan" data-ukuran={ukuran(text, lang)}>
      {lang === 'zh' && !bacaan ? (
        <Reading text={text} />
      ) : (
        <p className="besar" lang={LANGS[lang].html}>{text}</p>
      )}
      {bacaan && <p className="bacaan-khusus">{bacaan}</p>}
      {children}
    </div>
  )
}
