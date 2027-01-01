import { useEffect, useRef, useState } from 'react'
import { Camera, ImageUp, Minus, Plus, TriangleAlert } from 'lucide-react'
import { FotoBerlapis } from '../components/FotoBerlapis'
import { PaketMini } from '../components/Paket'
import type { ShowData } from '../components/Show'
import { useReader } from '../components/Sign'
import { TranslateError } from '../lib/engine'
import { longgarkan } from '../lib/lokal'
import { paketDiperiksa, paketSiap, usePaket } from '../lib/paket'
import { readPhoto, shrink, type PhotoItem, type PhotoResult } from '../lib/photo'
import { setState, useStore, type Pantangan } from '../lib/store'

export const PANTANGAN: [Pantangan, string, string][] = [
  ['babi', 'Babi', '豬肉'], ['sapi', 'Sapi', '牛肉'], ['semua daging', 'Semua daging', '肉類'], ['seafood', 'Makanan laut', '海鮮'],
  ['kacang', 'Kacang', '花生'], ['telur', 'Telur', '蛋'], ['susu', 'Susu', '牛奶'], ['alkohol', 'Alkohol', '酒'],
]

export function AvoidPicker() {
  const { pantangan } = useStore()
  return (
    <fieldset className="pilihan lipat">
      <legend>Tandai makanan yang mengandung</legend>
      {PANTANGAN.map(([k, nama]) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={pantangan.includes(k)}
            onChange={(e) => setState({ pantangan: e.target.checked ? [...pantangan, k] : pantangan.filter((x) => x !== k) })}
          />
          <span>{nama}</span>
        </label>
      ))}
    </fieldset>
  )
}

/** AI menandai semua kandungan; yang ditampilkan hanya yang dipilih pengguna, jadi bisa diganti tanpa foto ulang. */
export const kena = (it: PhotoItem, pilih: Pantangan[]) =>
  (it.pantangan ?? [])
    .filter((p) => pilih.includes(p.replace('?', '') as Pantangan))
    .map((p) => (p.endsWith('?') ? `Mungkin ada ${p.slice(0, -1)}` : `Ada ${p}`))
    .join(', ')

const nt = (n: number) => 'NT$' + n.toLocaleString('id-ID')
const JENIS: Record<PhotoResult['jenis'], string> = {
  menu: 'Menu', label: 'Label kemasan', papan: 'Papan atau pengumuman', dokumen: 'Dokumen', chat: 'Percakapan', lain: 'Foto',
}

export function orderText(picked: { zh: string; n: number }[], takeaway: boolean, pantangan: Pantangan[]): string {
  const avoid = PANTANGAN.filter(([k]) => pantangan.includes(k)).map(([, , zh]) => zh)
  return [
    `你好，我要點餐，${takeaway ? '外帶' : '內用'}：`,
    ...picked.map((p) => `${p.zh} × ${p.n}`),
    ...(avoid.length ? [`我不吃${avoid.join('、')}，如果有請告訴我。`] : []),
    '謝謝！',
  ].join('\n')
}

export function Photo({ aktif, onShow, onSettings, kiriman, onKiriman }: { aktif: boolean; onShow(d: ShowData): void; onSettings(): void; kiriman?: File | null; onKiriman?(): void }) {
  const { pantangan, kunciGroq, pin, utamakanHp } = useStore()
  const reader = useReader()
  const paket = usePaket()
  const [image, setImage] = useState('')
  const [file, setFile] = useState<Blob | null>(null)
  const [lapis, setLapis] = useState(true)
  const [maju, setMaju] = useState('')
  const [tanpaArti, setTanpaArti] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [butuhKunci, setButuhKunci] = useState(false)
  const [result, setResult] = useState<PhotoResult | null>(null)
  const [qty, setQty] = useState<Record<number, number>>({})
  const [bawa, setBawa] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const hasil = useRef<HTMLElement>(null)
  useEffect(() => () => abort.current?.abort(), [])
  const adaHasil = !!result
  const berlapis = !!result?.items.some((i) => i.kotak)
  useEffect(() => {
    if (adaHasil && !berlapis) hasil.current?.scrollIntoView({ block: 'start' })
  }, [adaHasil, berlapis])

  async function run(src: string, asli: Blob) {
    abort.current?.abort()
    const c = (abort.current = new AbortController())
    setBusy(true)
    setButuhKunci(false)
    setError('')
    setResult(null)
    setQty({})
    setMaju('')
    setTanpaArti(0)
    try {
      await paketDiperiksa
      const pakaiAi = navigator.onLine && !!(kunciGroq || pin) && !utamakanHp
      if (pakaiAi || !paketSiap('foto')) {
        try {
          setResult(await readPhoto(src, c.signal))
          return
        } catch (e) {
          if (c.signal.aborted || !paketSiap('foto')) throw e
        }
      }
      const { bacaLokal, artikan } = await import('../lib/foto-lokal')
      const r = await bacaLokal(asli, c.signal, (n, dari) => setMaju(`Membaca tulisan ${n} dari ${dari}`))
      if (r.gambar) setImage(r.gambar)
      setResult(r)
      let n = r.items.filter((i) => i.arti).length
      const tulis = () => setMaju(n < r.items.length ? `Mengartikan ${n + 1} dari ${r.items.length}` : '')
      tulis()
      const kurang = await artikan(r, c.signal, (i, arti) => {
        n++
        tulis()
        setResult((x) => x && { ...x, items: x.items.map((it, k) => (k === i ? { ...it, arti } : it)) })
      })
      setTanpaArti(kurang)
    } catch (e) {
      if (c.signal.aborted) return
      setError(e instanceof Error ? e.message : 'Foto gagal dibaca.')
      setButuhKunci(e instanceof TranslateError && e.kode === 'pin')
    } finally {
      if (abort.current === c) {
        setBusy(false)
        setMaju('')
      }
    }
  }
  async function onFile(f?: File) {
    if (!f) return
    setResult(null)
    setError('')
    try {
      const src = await shrink(f)
      setImage(src)
      setFile(f)
      setLapis(true)
      await run(src, f)
    } catch {
      setError('File ini tidak bisa dibuka sebagai foto.')
    }
  }

  useEffect(() => {
    if (!kiriman) return
    onKiriman?.()
    void onFile(kiriman)
  }, [kiriman])

  const picked = result ? result.items.flatMap((it, i) => (qty[i] ? [{ ...it, n: qty[i]! }] : [])) : []
  const total = picked.reduce((s, p) => s + (p.harga ?? 0) * p.n, 0)
  const bump = (i: number, d: number) => setQty((q) => ({ ...q, [i]: Math.max(0, Math.min(20, (q[i] ?? 0) + d)) }))
  const input = (capture: boolean) => (
    <input
      type="file"
      // Kamera butuh memori besar. Di HP kecil, Android bisa menutup aplikasi ini kalau modelnya masih dimuat.
      onClick={() => capture && longgarkan()}
      accept="image/*"
      {...(capture ? { capture: 'environment' as const } : {})}
      onChange={(e) => {
        void onFile(e.target.files?.[0])
        e.target.value = ''
      }}
    />
  )

  if (!aktif) return null
  return (
    <>
      <div className="kolom">
        {!image && (
          <div className="pembuka">
            <h2>Foto tulisan Mandarin, baca artinya</h2>
            <p>Menu, label makanan, papan jalan, jadwal shift, slip gaji, atau chat LINE dari atasan.</p>
          </div>
        )}
        {image && (berlapis ? <FotoBerlapis src={image} items={result!.items} tampil={lapis} onTampil={setLapis} onPilih={(i) => document.getElementById('foto-' + i)?.scrollIntoView({ block: 'center' })} /> : <img className="gambar" src={image} alt="Foto yang dibaca" />)}
        <div className="tombol foto-tombol">
          <label className="utama">{input(true)}<Camera aria-hidden="true" />{image ? 'Foto lagi' : 'Ambil foto'}</label>
          <label className="kedua">{input(false)}<ImageUp aria-hidden="true" />Dari galeri</label>
        </div>
        {!result && !busy && <AvoidPicker />}
        {!kunciGroq && !pin && <PaketMini nama="foto">Pasang pembaca foto sekali saja. Setelah itu menu dan papan bisa dibaca tanpa internet.</PaketMini>}
        {!result && <p className="halus">{(kunciGroq || pin) && !utamakanHp ? 'Saat ada internet, foto dikirim ke mesin AI untuk dibaca dan tidak disimpan aplikasi ini. Tutupi nomor paspor atau rekening dulu.' : paket.foto.siap ? 'Foto dibaca di HP ini dan tidak dikirim ke mana pun.' : 'Foto hanya dipakai untuk dibaca dan tidak disimpan aplikasi ini.'}</p>}
      </div>
      <div className="kolom" aria-live="polite">
        {busy && !result && <div className="papan tunggu" role="status"><span className={maju ? undefined : 'sr'}>{maju || 'Membaca foto'}</span><svg viewBox="0 0 300 60" aria-hidden="true"><path d="M10 45L55 15L85 36L130 8L165 40L200 22L240 46L290 18" pathLength="1" /></svg></div>}
        {error && (
          <div className="pesan salah" role="alert">
            <span>{error}</span>
            {butuhKunci && <button type="button" className="teks" onClick={onSettings}>Pasang AI</button>}
            {image && <button type="button" className="teks" onClick={() => file && void run(image, file)}>Coba lagi</button>}
          </div>
        )}
        {result && (
          <article className="bacafoto" ref={hasil}>
            <h2>{JENIS[result.jenis]}</h2>
            {result.ringkasan && <p className="ringkas">{result.ringkasan}</p>}
            {maju && <p className="halus" role="status">{maju}</p>}
            {result.jenis === 'menu' && <AvoidPicker />}
            {tanpaArti > 0 && <p className="pesan awas"><span>{tanpaArti} tulisan belum ada artinya, karena penerjemahnya belum tersedia. Pasang paket terjemahan di Pengaturan.</span><button type="button" className="teks" onClick={onSettings}>Buka</button></p>}
            {result.peringatan.map((p) => <p key={p} className="pesan awas"><TriangleAlert /> <span>{p}</span></p>)}
            <ul>
              {result.items.map((it, i) => (
                <li key={i} id={'foto-' + i}>
                  <div>
                    {(it.arti || busy) && <p className="arti">{it.arti || '…'}</p>}
                    <p lang="zh-Hant-TW" className="zh">{it.zh}</p>
                    {result.jenis === 'menu' && reader && <p className="lafal">{reader.readText(it.zh, 'indo')}</p>}
                    {it.catatan && <p className="halus">{it.catatan}</p>}
                    {kena(it, pantangan) && <p className="kena">{kena(it, pantangan)}</p>}
                  </div>
                  <div className="harga">
                    {it.harga != null && <strong>{nt(it.harga)}</strong>}
                    {result.jenis === 'menu' && (it.harga != null || !berlapis) && (
                      <div className="jumlah">
                        {!!qty[i] && <><button type="button" className="ikon kecil" onClick={() => bump(i, -1)} aria-label={`Kurangi ${it.arti || it.zh}`}><Minus /></button><output>{qty[i]}</output></>}
                        <button type="button" className="ikon kecil" onClick={() => bump(i, 1)} aria-label={`Tambah ${it.arti || it.zh}`}><Plus /></button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {result.jenis === 'menu' && pantangan.length > 0 && <p className="halus">Tanda pantangan adalah tebakan dari nama menu. Tetap tanyakan ke penjual.</p>}
          </article>
        )}
      </div>
      {picked.length > 0 && (
        <div className="pesanan">
          <p><strong>{picked.reduce((s, p) => s + p.n, 0)} porsi</strong>{total > 0 && ` ${nt(total)}`}</p>
          <label className="sakelar"><input type="checkbox" checked={bawa} onChange={(e) => setBawa(e.target.checked)} /><span>Bawa pulang</span></label>
          <button type="button" className="utama" onClick={() => onShow({ text: orderText(picked, bawa, pantangan), lang: 'zh', sumber: picked.map((p) => `${p.n} ${p.arti || p.zh}`).join(', ') })}>Tunjukkan pesanan</button>
        </div>
      )}
    </>
  )
}
