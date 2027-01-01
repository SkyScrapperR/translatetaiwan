import type { PlaceCard } from '../lib/store'

/** Kartu alamat bawaan. Alamat Sheipa dicek dari artikel 工商時報 tentang 50 tahun Sheipa, 17 Juli 2026. */
export const DEFAULT_CARDS: PlaceCard[] = [
  { key: 'sheipa', nama: 'Sheipa Leisure Farm', zh: '雪霸休閒農場', alamat: '新竹縣五峰鄉桃山村民石380號', telp: '03-585-6192' },
  { key: 'hsr', nama: 'Stasiun Kereta Cepat Hsinchu', zh: '高鐵新竹站', alamat: '新竹縣竹北市高鐵七路6號' },
  { key: 'zhudong', nama: 'Stasiun Zhudong', zh: '竹東火車站', alamat: '新竹縣竹東鎮，台鐵竹東車站' },
]

export const EMERGENCY: { nomor: string; nama: string; ket: string }[] = [
  { nomor: '119', nama: 'Ambulans dan pemadam', ket: 'Sakit parah, kecelakaan, kebakaran, tersesat di gunung.' },
  { nomor: '110', nama: 'Polisi', ket: 'Kejahatan, kecelakaan lalu lintas, kehilangan.' },
  { nomor: '1955', nama: 'Bantuan pekerja asing', ket: 'Gratis, 24 jam, ada bahasa Indonesia. Gaji, jam kerja, agen, atau minta dibantu menerjemahkan.' },
  { nomor: '1990', nama: 'Info tinggal di Taiwan', ket: 'Visa dan kehidupan sehari-hari. Bahasa Indonesia Senin sampai Jumat, 9.00 sampai 17.00.' },
]
