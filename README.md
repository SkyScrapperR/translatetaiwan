# Translate Taiwan

Penerjemah Indonesia, English, dan Mandarin Taiwan (aksara Tradisional) untuk bekerja di F&B dan penginapan, tinggal di mess, dan jalan-jalan di Taiwan. Bentuknya aplikasi web yang bisa dipasang ke layar utama HP Android maupun iPhone.

## Isinya

| Tab | Kegunaan |
|---|---|
| **Terjemah** | Ketik, bicara, atau tempel chat; arah bahasanya ditebak dari hurufnya. Pilih bicara ke siapa (siapa saja, tamu, atasan, teman) supaya sopannya pas. Ada arti balik untuk mengecek maksud, peringatan kalau ada angka, hari, larangan, atau bahan pantangan yang hilang, suara normal dan pelan, serta kartu layar penuh untuk ditunjukkan. |
| **Ngobrol** | Layar dibagi dua dan sisi atas terbalik, jadi HP cukup ditaruh di antara dua orang. Hasilnya langsung diucapkan, dan arti baliknya tampil di sisimu. Layar tidak mati sendiri, dan pesan yang gagal bisa dicoba lagi. |
| **Foto** | Baca menu, label, papan jalan, jadwal shift, slip gaji, atau tangkapan layar chat. Artinya ditempel di atas foto. Menu bisa dipilih lalu jadi kartu pesanan berbahasa Mandarin. Pantangan seperti babi atau sapi ditandai, tanggal kedaluwarsa Minguo dibaca. |
| **Frasa** | 465 frasa tiga bahasa, termasuk yang sering *didengar* dari tamu, atasan, dan kasir. Ada sapaan Hokkien, Hakka, dan Atayal. **Latihan** 10 kalimat sekali duduk, diulang dengan jarak makin panjang. |
| **Saku** | Nomor darurat, kartu alamat untuk sopir, kurs NT$ ke rupiah, cara baca angka, dan pengubah tahun Minguo di kemasan makanan. |

### Kirim dari LINE dan galeri

Setelah aplikasi dipasang ke layar utama Android, Translate TW muncul di menu **Bagikan**. Chat langsung diterjemahkan, foto langsung dibaca. Di iPhone fitur ini belum didukung Safari; pakai tombol **Tempel**.

### Istilah sendiri

Di **Pengaturan** bisa ditambah nama teman kerja, tempat, atau kata yang sering salah, misalnya Bu Lin 林姐. Dipakai penerjemah di HP, AI, dan pengenal suara.

### Betulkan sendiri

Kalau hasilnya salah, ketuk **Hasilnya salah? Betulkan**, lalu tulis yang benar. Bisa juga HP-nya disodorkan ke orang Taiwan untuk diketik atau diucapkan. Sejak itu kalimat yang sama, termasuk versi santai dan arah sebaliknya, langsung memakai tulisanmu, tanpa internet pun bisa. Daftarnya ada di **Pengaturan**, bisa dihapus, disalin semua, dan ikut cadangan.

### Supaya tidak salah paham

- Kalau angka, jam, hari, larangan, kata "tidak", atau bahan pantangan dari kalimat asal tidak muncul di hasil, ada peringatan. Di Ngobrol kalimat itu **ditahan**: belum tampil dan belum diucapkan ke lawan bicara sampai kamu mengizinkan.
- **Tanya dia, benar begini?** menampilkan kartu Mandarin berisi apa yang kamu tangkap, untuk dibenarkan atau dikoreksi lawan bicara.
- Kalimat soal gaji, kontrak, obat, izin tinggal, dan bahaya diberi pengingat untuk dipastikan dulu.

- Bahasa Indonesia membedakan "sudah makan." dan "sudah makan?" hanya lewat nada, sedangkan Mandarin memakai 嗎. Kalau tidak jelas, ada tombol **Maksudku bertanya** yang menerjemahkan ulang sebagai pertanyaan.

### Cek HP ini

Tombol di **Pengaturan** yang mencoba semuanya langsung di HP: ruang penyimpanan, isi paket (dicocokkan lagi dengan SHA-256, yang rusak dibuang supaya bisa diunduh ulang), suara HP, suara aplikasi yang didengarkan pengenal suara aplikasi sendiri, baca foto, terjemahan, dan mikrofon. Terjemahan dicoba dengan beberapa jumlah inti prosesor, lalu yang tercepat dipakai seterusnya. Kalau HP menutup aplikasi di tengah jalan karena memori penuh, langkahnya tercatat. Laporannya bisa disalin; isinya hanya hasil cek dan tipe HP.

### Suara Mandarin

Tombol Dengar memakai suara HP kalau ada, karena logatnya Taiwan. Kalau HP tidak punya suara Mandarin, suaranya butuh internet, atau diam saja, suara aplikasi menggantikan. Suara aplikasi ikut terpasang (0,9 MB), jadi selalu jalan tanpa internet. Bisa dipilih di **Pengaturan**.

Modelnya [TinyZhTTS](https://github.com/Vist233/tiny-zh-tts) (Apache-2.0), dijalankan dengan kode sendiri di `src/lib/ucap-model.ts` yang hasilnya sama dengan kode aslinya. Waktu didengarkan oleh pengenal suara Mandarin di aplikasi ini, 99,9% suku kata dari 265 frasa terdengar benar dan 261 frasa sempurna. Logatnya Mandarin baku, bukan Taiwan, tetapi kata seperti 垃圾 tetap dibaca cara Taiwan.

### Cadangan data

Riwayat, simpanan, kartu alamat, istilah, dan kemajuan latihan bisa disimpan jadi satu berkas di **Pengaturan**, lalu dipulihkan di HP lain. Isinya digabung, bukan menimpa. Kunci AI dan PIN tidak ikut.

### Cara baca yang dibuat untuk orang Indonesia

Setiap aksara punya bacaan di bawahnya: ejaan kira-kira ala Indonesia, pinyin, atau zhuyin. Garis emas di atasnya menggambar tinggi rendah nada. Bacaannya mengikuti ucapan Taiwan, misalnya 垃圾 `lè sè`, 星期 `xīng qí`, dan 微波 `wéi bō`.

### Coba ucapkan

Di setiap hasil Mandarin ada tombol untuk mengucapkannya ke mikrofon. HP mencocokkan yang terdengar suku kata demi suku kata, lalu menandai yang nadanya lain dan yang belum terdengar. Nilainya mengukur apakah pengenal suara paham, bukan logat.

## Mesin terjemahan

1. **Frasa siap pakai.** Seketika, tanpa internet, dan pasti benar. Bahasa chat, urutan kata tanya, dan ratusan cara lain mengucapkannya (`src/data/alias.ts`) juga dikenali, misalnya "toiletnya dmn ya kak".
2. **Paket terjemahan.** Kalimat bebas diterjemahkan di HP, tanpa internet, akun, atau kunci.
3. **AI** lewat `/api/translate`, kalau kamu memasang kunci. Saat ada internet, AI didahulukan; kalau macet, paket offline menggantikan.
4. **Penerjemah bawaan Chrome** (Translator API), di HP yang memilikinya.
5. **MyMemory.** Cadangan gratis, sekitar 5.000 karakter per hari. Bisa dimatikan di Pengaturan.

## Paket offline

Buka aplikasi lewat Wi-Fi, ketuk **Unduh semua** (1,22 GB), tunggu sampai kartunya hilang. Unduhan bisa dijeda dan dilanjutkan, dan tiap potongan 16 MB dicek dengan SHA-256. Yang kecil diunduh lebih dulu, dan bisa dipasang sendiri. Kalau sinyal putus, unduhan berlanjut sendiri saat tersambung lagi. Kalau HP pindah dari Wi-Fi ke kuota, unduhan berhenti dan baru jalan lagi setelah kamu mengizinkan.

| Paket | Ukuran | Isi |
|---|---|---|
| Mikrofon | 104 MB | [Telegram TinyASR](https://github.com/dkaraush/tinyasr) (Apache-2.0): Indonesia, Mandarin aksara Tradisional, English |
| Baca foto | 31 MB | [PP-OCRv6 small](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec_onnx) (Apache-2.0), dijalankan dengan ONNX Runtime Web (MIT) |
| Terjemahan | 1,08 GB | [Tencent Hy-MT3 1.8B](https://huggingface.co/tencent/Hy-MT3-1.8B) (Apache-2.0) |

**Mikrofon** dipakai saat tidak ada internet, saat sinyal lemah, atau kalau pengguna memilih mengolah semuanya di HP. Dengan internet, pengenal suara browser yang dipakai. Kalau ia macet lebih dari 4 detik setelah orang bicara, aplikasi pindah ke paket di HP dan meminta kalimatnya diulang. Kapan orang selesai bicara diukur terhadap bising sekitar.

**Baca foto** menegakkan foto yang rebah atau terbalik, mencari tulisan, meluruskannya, lalu menyusunnya: harga dipasangkan ke nama menu walau foto miring, baris paragraf disambung, kolom dipisah. Masakan umum diartikan dari `src/data/masakan.ts` beserta kandungannya. Nama lain dirangkai dari bahan, cara masak, dan bentuknya (`src/data/bahan.ts`), misalnya 清蒸鱈魚 menjadi ikan kod kukus. Sisanya lewat penerjemah.

**Terjemahan**

- Butuh Chrome di Android dengan RAM 6 GB ke atas. Saat dipakai, model menempati sekitar 1,5 GB memori. Di iPhone paket ini belum pernah dicoba dan bisa jadi tidak kuat, jadi yang ditawarkan di layar utama hanya mikrofon dan foto. Baca foto sudah diuji di mesin Safari (WebKit).
- Di komputer uji 2 inti, satu kalimat selesai 3 sampai 6 detik dan kalimat pertama sekitar 9 detik. Dengan prosesor yang dibatasi setengah inti, kalimat panjang selesai dalam 23 sampai 40 detik tanpa macet. Kecepatan di HP belum diukur.
- Modelnya [Tencent Hy-MT3 1.8B](https://huggingface.co/tencent/Hy-MT3-1.8B) (Apache-2.0) dalam [versi GGUF Q4_K_S buatan mradermacher](https://huggingface.co/mradermacher/Hy-MT3-1.8B-i1-GGUF), dijalankan dengan [wllama](https://github.com/ngxson/wllama) (MIT).
- Model sekecil ini tidak mengenal banyak kata sehari-hari. Lebih dari 5.000 kata diuji satu per satu di dua arah, dan yang jawabannya salah, misalnya bayam menjadi 巴亞姆 atau 膝蓋 menjadi siku, dicatat di `src/data/kosakata.ts` dan `src/data/istilah.ts` (sekitar 2.200 baris, termasuk tempat di Taiwan). Padanan English untuk sekitar 400 kata ada di `src/data/kosakata-en.ts`. Keluhan badan, kejadian, dan perintah kerja yang pendek ada di `src/data/harian.ts`: sekitar 830 ucapan pendek diuji, dan hampir 300 yang salah atau janggal dicatat di sana. Perintah Mandarin yang persis sama dijawab seketika tanpa model. Kata yang cocok dikirim bersama kalimatnya, paling banyak delapan.
- Mesinnya jarang sekali bisa berhenti menjawab. Ada penjaga yang menyalakannya ulang lalu mengulang kalimatnya.
- Sebelum diterjemahkan, `src/lib/bahasa-chat.ts` merapikan kalimatnya: bahasa chat dibakukan ("klo bs bentar"), "jam setengah tujuh" dihitung menjadi 6:30, 三百五 menjadi 350, dan 每週三 menjadi setiap hari Rabu. Kalimat lisan yang panjang dipotong di kata sambung, nomor daftar serta nama pengirim chat LINE dibiarkan utuh, dan balasan satu dua kata dijawab dari daftar di `src/data/pendek.ts`.
- Setelah menerjemahkan, aplikasi memeriksa apakah kata pentingnya muncul di hasil dengan kamus kecil di `src/data/kamus.ts`. Kalau ada yang hilang, kalimatnya diulang sekali dengan kata itu sebagai istilah. Contohnya "beras tinggal sedikit" yang sempat menjadi 蘋果 (apel). Hanya benda, sifat, dan waktu yang diperiksa; kata kerja sengaja tidak, karena memaksakannya bisa merusak hasil yang sudah benar.
- Diuji dengan lebih dari 1.100 kalimat kerja, jalan-jalan, dan percakapan yang ditulis khusus untuk pengujian. Pada 60 kalimat terakhir yang belum pernah dipakai, 7 salah arti dan beberapa terdengar kaku. Yang ketahuan salah sudah diperbaiki, tetapi kalimat lain tetap bisa meleset.
- Hasil diberi peringatan kalau angka, hari, larangan, atau bahan seperti babi, sapi, udang, kacang, dan alkohol dari kalimat asal tidak muncul.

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
MODEL=/folder/model node e2e/kalimat.mjs daftar.txt   # terjemahkan daftar kalimat untuk dinilai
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
- Baca foto diuji dengan foto kamera asli dari kumpulan data [CC-OCR](https://huggingface.co/datasets/wulipc/CC-OCR): 84% huruf ketemu di foto jalanan dan 92% di dokumen, dengan 91 sampai 95% di antaranya benar. Kebanyakan fotonya dari Tiongkok. Untuk aksara Taiwan dipakai 900 potongan foto dari [TC-STR](https://github.com/GitYCC/traditional-chinese-text-recogn-dataset): 98,1% huruf benar dan 94,4% kata benar seluruhnya.
- Mikrofon offline diuji dengan rekaman penutur Taiwan dan Indonesia, serta suara buatan yang dicampur bising dapur. Di tempat bising satu dua kata bisa salah dengar, jadi dekatkan HP ke mulut.
- Mikrofon offline kadang salah menghitung nol. Dari 50 jumlah uang berbahasa Indonesia yang diucapkan suara buatan, 8 salah, misalnya "seratus dua puluh ribu" menjadi 12000. Karena itu setiap jumlah yang didengar tanpa internet ditulis ulang dengan kata untuk dipastikan, dan di Ngobrol ditahan dulu sebelum disampaikan.
- Belum diuji di HP sungguhan, hanya di Chrome, Firefox, dan WebKit di komputer dengan ukuran layar HP.
- Frasa ditulis dan diperiksa dengan bantuan AI dan tes otomatis, belum oleh penutur asli. Ejaan Hakka dan Atayal bisa berbeda antar daerah.

## Susunan kode

```
api/          fungsi server: terjemahan, foto, status
src/data/     buku frasa, istilah, masakan, kartu alamat, nomor darurat
src/lib/      cara baca, angka, pencocokan frasa, mesin, suara
src/views/    lima tab
tests/ e2e/   tes
```

Menambah frasa cukup satu baris di `src/data/phrases.ts`; cara bacanya dibuat otomatis.

### Memperbaiki kata tanpa memasang apa pun

Buka `src/data/harian.ts` di GitHub, ketuk ikon pensil, lalu tambah satu baris, misalnya `keselek|tersedak=噎到了` di bagian `ID` atau `小聲點=pelankan suaranya` di bagian `ZH`. Setelah **Commit changes**, Vercel memasang versi barunya sendiri dalam sekitar satu menit.

## Sumber

- [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api) dan [AI Gateway OIDC](https://vercel.com/docs/ai-gateway/authentication-and-byok/oidc)
- [Hotline 1955, Kementerian Ketenagakerjaan Taiwan](https://english.mol.gov.tw/homeinfo/6458/6556) dan [hotline 1990, Imigrasi Taiwan](https://www.immigration.gov.tw/media/80258/hotline-1110420.pdf)
- [Alamat Sheipa Leisure Farm, 工商時報](https://www.ctee.com.tw/news/20260717701963-431207)
- Kurs: [Rates By Exchange Rate API](https://www.exchangerate-api.com)

Pustaka: React, wllama, ONNX Runtime Web, TinyASR, TinyZhTTS, pinyin-pro, opencc-js, Lucide. Huruf Overpass berlisensi OFL (`src/fonts/OFL.txt`).
