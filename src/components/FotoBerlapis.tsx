import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import type { PhotoItem } from '../lib/photo'

type Letak = NonNullable<PhotoItem['kotak']>
const LEBAR_HURUF = 0.58
const MIN = 10

/**
 * Letak dan ukuran tulisan arti. Satu baris dimulai di tempat tulisan aslinya dan boleh melebar ke kanan sampai
 * harga atau tepi foto, supaya tetap terbaca di layar kecil. Paragraf dibungkus di dalam kotak aslinya.
 */
export function letakArti(k: Letak, teks: string, foto: { w: number; h: number }): CSSProperties & { fontSize: number } {
  const w = k.w * foto.w
  const h = k.h * foto.h
  const putar = `rotate(${k.sudut.toFixed(4)}rad)`
  if (k.tegak) {
    const f = Math.max(MIN, Math.min(w * 0.7, h / (teks.length * LEBAR_HURUF)))
    return { left: k.x * foto.w, top: k.y * foto.h, minWidth: h, minHeight: w, fontSize: f, whiteSpace: 'nowrap', transform: `translate(-50%, -50%) ${putar} rotate(90deg)` }
  }
  const kiri = (k.x - k.w / 2) * foto.w
  if (k.baris > 1) {
    const f = Math.max(MIN, Math.min((h / k.baris) * 0.72, Math.sqrt((w * h) / (teks.length * LEBAR_HURUF * 1.35))))
    return { left: kiri, top: k.y * foto.h, width: w, minHeight: h, fontSize: f, transformOrigin: 'left center', transform: `translateY(-50%) ${putar}` }
  }
  const ruang = Math.max(w, (k.batas ?? 1) * foto.w - kiri - 6)
  const f = Math.max(MIN, Math.min(h * 0.68, 26, ruang / (teks.length * LEBAR_HURUF)))
  const cukup = teks.length * LEBAR_HURUF * f <= ruang
  // Titik putarnya tengah kotak asli, jadi ujung kiri digeser mengikuti kemiringan.
  const geser = ((k.w * foto.w) / 2) * Math.sin(-k.sudut)
  return {
    left: kiri, top: k.y * foto.h + geser, minWidth: w, minHeight: h, fontSize: f, transformOrigin: 'left center', transform: `translateY(-50%) ${putar}`,
    ...(cukup ? { whiteSpace: 'nowrap' as const } : { width: ruang }),
  }
}

/** Foto dengan arti yang ditempel di atas tulisan aslinya. Bisa diperbesar lalu digeser. */
export function FotoBerlapis({ src, items, tampil, onTampil, onPilih }: { src: string; items: PhotoItem[]; tampil: boolean; onTampil(v: boolean): void; onPilih(i: number): void }) {
  const img = useRef<HTMLImageElement>(null)
  const [u, setU] = useState({ w: 0, h: 0 })
  const [besar, setBesar] = useState(false)
  useEffect(() => {
    const el = img.current
    if (!el) return
    const o = new ResizeObserver(() => setU({ w: el.clientWidth, h: el.clientHeight }))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return (
    <div>
      <div className={'berlapis' + (besar ? ' besar-foto' : '')} tabIndex={besar ? 0 : undefined} role={besar ? 'group' : undefined} aria-label={besar ? 'Foto diperbesar, geser untuk melihat bagian lain' : undefined}>
        <div>
          <img ref={img} src={src} alt="Foto yang dibaca" />
          {tampil && u.w > 0 && items.map((it, i) => it.kotak && it.arti && (
            <button type="button" key={i} tabIndex={-1} aria-hidden="true" onClick={() => onPilih(i)} style={letakArti(it.kotak, it.arti, u)}>{it.arti}</button>
          ))}
        </div>
      </div>
      <div className="alat-foto">
        <button type="button" className="teks" aria-pressed={!tampil} onClick={() => onTampil(!tampil)}>{tampil ? 'Lihat tulisan aslinya' : 'Tempelkan artinya'}</button>
        <button type="button" className="teks" onClick={() => setBesar(!besar)}>{besar ? <ZoomOut /> : <ZoomIn />}{besar ? 'Perkecil' : 'Perbesar'}</button>
      </div>
    </div>
  )
}
