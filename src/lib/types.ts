export type Lang = 'id' | 'zh' | 'en'
export type Tone = 'umum' | 'tamu' | 'atasan' | 'teman'
export type Engine = 'frasa' | 'koreksi' | 'ai' | 'paket' | 'hp' | 'mymemory'
export type ReadingMode = 'indo' | 'pinyin' | 'zhuyin'

export interface Translation {
  text: string
  source: string
  from: Lang
  to: Lang
  engine: Engine
  /** Terjemahan balik supaya pengguna bisa mengecek maksudnya sebelum ditunjukkan. */
  back?: string
  tip?: string
  /** AI dilewati karena belum ada kunci atau PIN yang diterima. */
  perluKunci?: boolean
  /** Kalimatnya dari mikrofon tanpa internet, yang kadang salah menghitung nol. */
  didengar?: boolean
}

/** Kalimat yang sudah pasti artinya: frasa bawaan, atau yang dibetulkan pengguna sendiri. */
export const pasti = (e: Engine) => e === 'frasa' || e === 'koreksi'

export const LANGS: Record<Lang, { nama: string; asli: string; html: string; suara: string; device: string }> = {
  id: { nama: 'Indonesia', asli: 'Indonesia', html: 'id', suara: 'id-ID', device: 'id' },
  zh: { nama: 'Mandarin', asli: '中文', html: 'zh-Hant-TW', suara: 'zh-TW', device: 'zh-Hant' },
  en: { nama: 'English', asli: 'English', html: 'en', suara: 'en-US', device: 'en' },
}
