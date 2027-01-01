# Translate Taiwan

Penerjemah Indonesia, English, dan Mandarin Taiwan (aksara Tradisional) untuk bekerja di F&B dan penginapan, tinggal di mess, dan jalan-jalan di Taiwan. Bentuknya aplikasi web yang bisa dipasang ke layar utama HP Android maupun iPhone.

## Isinya

| Tab | Kegunaan |
|---|---|
| **Terjemah** | Ketik atau bicara. Pilih bicara ke siapa (siapa saja, tamu, atasan, teman) supaya sopannya pas. Ada arti balik untuk mengecek maksud, peringatan kalau ada angka yang hilang, suara normal dan pelan, serta kartu layar penuh untuk ditunjukkan. |
| **Ngobrol** | Layar dibagi dua dan sisi atas terbalik, jadi HP cukup ditaruh di antara dua orang. Hasilnya langsung diucapkan. |
| **Foto** | Baca menu, label, papan jalan, jadwal shift, slip gaji, atau tangkapan layar chat. Artinya ditempel di atas foto. Menu bisa dipilih lalu jadi kartu pesanan berbahasa Mandarin. Pantangan seperti babi atau sapi ditandai, tanggal kedaluwarsa Minguo dibaca. |
| **Frasa** | 279 frasa tiga bahasa, termasuk yang sering *didengar* dari tamu, atasan, dan kasir. Ada sapaan Hokkien, Hakka, dan Atayal. **Latihan** 10 kalimat sekali duduk, diulang dengan jarak makin panjang. |
| **Saku** | Nomor darurat, kartu alamat untuk sopir, kurs NT$ ke rupiah, cara baca angka, dan pengubah tahun Minguo di kemasan makanan. |

### Cara baca yang dibuat untuk orang Indonesia

Setiap aksara punya bacaan di bawahnya: ejaan kira-kira ala Indonesia, pinyin, atau zhuyin. Garis emas di atasnya menggambar tinggi rendah nada. Bacaannya mengikuti ucapan Taiwan, misalnya 垃圾 `lè sè`, 星期 `xīng qí`, dan 微波 `wéi bō`.

### Coba ucapkan

Di setiap hasil Mandarin ada tombol untuk mengucapkannya ke mikrofon. HP mencocokkan yang terdengar suku kata demi suku kata, lalu menandai yang nadanya lain dan yang belum terdengar. Nilainya mengukur apakah pengenal suara paham, bukan logat.

## Mesin terjemahan

1. **Frasa siap pakai.** Seketika dan tanpa internet.
2. **Paket terjemahan.** Kalimat bebas diterjemahkan di HP, tanpa internet, akun, atau kunci.
3. **AI** lewat `/api/translate`, kalau kamu memasang kunci. Saat ada internet, AI didahulukan; kalau macet, paket offline menggantikan.
4. **Penerjemah bawaan Chrome** (Translator API), di HP yang memilikinya.
5. **MyMemory.** Cadangan gratis, sekitar 5.000 karakter per hari. Bisa dimatikan di Pengaturan.

## Paket offline

Buka aplikasi lewat Wi-Fi, ketuk **Unduh semua** (1,22 GB), tunggu sampai kartunya hilang. Unduhan bisa dijeda dan dilanjutkan, dan tiap potongan 16 MB dicek dengan SHA-256. Yang kecil diunduh lebih dulu, dan bisa dipasang sendiri.

| Paket | Ukuran | Isi |
|---|---|---|
| Mikrofon | 104 MB | [Telegram TinyASR](https://github.com/dkaraush/tinyasr) (Apache-2.0): Indonesia, Mandarin aksara Tradisional, English |
| Baca foto | 31 MB | [PP-OCRv6 small](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx) (Apache-2.0), dijalankan dengan ONNX Runtime Web (MIT) |
| Terjemahan | 1,08 GB | [Tencent Hy-MT3 1.8B](https://huggingface.co/tencent/Hy-MT3-1.8B) (Apache-2.0) |

**Mikrofon** dipakai saat tidak ada internet, saat sinyal putus di tengah bicara, atau kalau pengguna memilih mengolah semuanya di HP. Dengan internet, pengenal suara browser yang dipakai.

**Baca foto** mencari tulisan, meluruskannya, lalu menyusunnya: harga dipasangkan ke nama menu walau foto miring, baris paragraf disambung, kolom dipisah. Masakan umum diartikan dari `src/data/masakan.ts` beserta kandungannya, sisanya lewat penerjemah.

**Terjemahan**

- Butuh Chrome di Android dengan RAM 6 GB ke atas. Saat dipakai, model menempati sekitar 1,5 GB memori. iPhone kemungkinan besar tidak kuat. Mikrofon dan foto jauh lebih ringan.
- Di komputer uji 2 inti, satu kalimat selesai 3 sampai 6 detik dan kalimat pertama sekitar 9 detik. Kecepatan di HP belum diukur.
- Modelnya [Tencent Hy-MT3 1.8B](https://huggingface.co/tencent/Hy-MT3-1.8B) (Apache-2.0) dalam [versi GGUF Q4_K_S buatan mradermacher](https://huggingface.co/mradermacher/Hy-MT3-1.8B-i1-GGUF), dijalankan dengan [wllama](https://github.com/ngxson/wllama) (MIT).
- Model sekecil ini sering meleset di istilah kerja dan Taiwan, jadi `src/lib/istilah.ts` mengirim istilah yang cocok bersama kalimatnya. Isinya kata yang terbukti salah saat diuji tanpa bantuan. Jam dan harga percakapan seperti 六點半 dan 三百五 diubah ke angka lebih dulu.
- Hasil diberi peringatan kalau angka, hari, atau larangan dari kalimat asal tidak muncul.

Suara yang membacakan hasil memakai suara bawaan HP. Supaya keluar tanpa sinyal, pasang suara Mandarin (Taiwan) di setelan teks ke ucapan Android.

## Menyalakan AI (tidak wajib)

Cara termudah: buat kunci gratis di [console.groq.com/keys](https://console.groq.com/keys), buka **Pengaturan** di aplikasi, lalu tempel. Kunci langsung dicoba dan hanya disimpan di HP itu. Paket gratisnya [100 permintaan per hari per model](https://console.groq.com/docs/rate-limits); teks memakai tiga model bergantian, foto memakai satu.

Tanpa AI, kalimat bebas memakai paket offline atau mesin cadangan, dan Foto memakai paket baca foto.

## Memasang di Vercel

Impor repo ini lewat **Add New Project**. Tidak ada yang wajib diisi.

Kalau mau satu kunci untuk semua pengguna, simpan di **Settings, Environment Variables** lalu deploy ulang. Semua yang terisi dicoba berurutan.

| Variabel | Kegunaan |
|---|---|
| `APP_PIN` | Mengunci jatah AI milik server. Isi ini kalau memakai salah satu kunci di bawah, karena alamat aplikasinya terbuka untuk umum. Pengguna yang membawa kunci sendiri tidak perlu PIN. |
| `GROQ_API_KEY` | Kunci Groq. |
| `GEMINI_API_KEY` | Kunci [Google AI Studio](https://aistudio.google.com/apikey). Google memakai data paket gratis untuk memperbaiki produknya. |

Vercel AI Gateway juga jalan tanpa kunci, setelah akun Vercel punya [kartu kredit terdaftar](https://vercel.com/docs/ai-gateway/pricing). Alasan penolakan penyedia tertulis di log fungsi Vercel.

Mikrofon dan kamera hanya jalan di alamat `https` atau `localhost`.

## Menjalankan di laptop

Butuh Node.js 22 ke atas.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tes logika dan server
npm run build && npm run e2e   # tes alur di Chrome
MODEL=/folder/model node e2e/offline.mjs   # tes semua paket offline dengan model asli
```

Variabel yang tersedia ada di `.env.example`.

## Privasi

- Riwayat, simpanan, dan kartu hanya ada di browser kamu.
- Dengan paket offline dan tanpa kunci AI, teks dan foto tidak keluar dari HP. Nyalakan "Tetap olah di HP" di Pengaturan supaya suara juga tidak keluar.
- Kalau memakai AI, teks dan foto dikirim ke penyedia model AI yang kamu pasang saat diterjemahkan. Server aplikasi ini tidak menyimpan isinya, dan kunci Groq-mu hanya diteruskan.
- Input suara memakai layanan browser, yang bisa mengirim rekaman ke Google atau Apple.
- Tutupi nomor paspor, rekening, atau ARC sebelum memotret dokumen.

## Batas yang perlu diketahui

- Terjemahan mesin bisa salah. Untuk gaji, kontrak, obat, dan alergi, tanyakan lagi ke orangnya. Hotline 1955 punya penerjemah bahasa Indonesia, gratis 24 jam.
- Tanda pantangan di menu adalah tebakan dari nama masakan. Untuk alergi, selalu tanya penjual.
- Baca foto diuji dengan menu, label, dan pengumuman buatan sendiri yang dimiringkan, belum dengan banyak foto kamera asli. Tulisan tangan sering meleset.
- Mikrofon offline diuji dengan rekaman penutur Taiwan dan Indonesia. Di tempat bising, dekatkan HP ke mulut.
- Frasa ditulis dan diperiksa dengan bantuan AI dan tes otomatis, belum oleh penutur asli. Ejaan Hakka dan Atayal bisa berbeda antar daerah.

## Susunan kode

```
api/          fungsi server: terjemahan, foto, status
src/data/     buku frasa, kartu alamat, nomor darurat
src/lib/      cara baca, angka, pencocokan frasa, mesin, suara
src/views/    lima tab
tests/ e2e/   tes
```

Menambah frasa cukup satu baris di `src/data/phrases.ts`; cara bacanya dibuat otomatis.

## Sumber

- [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api) dan [AI Gateway OIDC](https://vercel.com/docs/ai-gateway/authentication-and-byok/oidc)
- [Hotline 1955, Kementerian Ketenagakerjaan Taiwan](https://english.mol.gov.tw/homeinfo/6458/6556) dan [hotline 1990, Imigrasi Taiwan](https://www.immigration.gov.tw/media/80258/hotline-1110420.pdf)
- [Alamat Sheipa Leisure Farm, 工商時報](https://www.ctee.com.tw/news/20260717701963-431207)
- Kurs: [Rates By Exchange Rate API](https://www.exchangerate-api.com)

Pustaka: React, wllama, ONNX Runtime Web, TinyASR, pinyin-pro, opencc-js, Lucide. Huruf Overpass berlisensi OFL (`src/fonts/OFL.txt`).
