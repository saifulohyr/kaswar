# Rencana lengkap teknologi dan biaya

Diperbarui 25 Desember 2026, kurs JISDOR Rp18.442 per dolar.
Angka bertanda **(taksiran)** adalah perkiraan sendiri. Harga dan batas layanan diambil dari hasil pencarian karena halaman
resminya belum bisa dibuka dari lingkungan kerja ini. Cek sekali lagi sebelum mendaftar atau membayar.

## Keputusan utama

**Aplikasi jalan di HP kasir. Server hanya untuk hal yang tidak bisa dikerjakan HP sendirian.**

| Di HP atau laptop kasir | Di server kecil |
|---|---|
| Jualan, scan, keranjang, kembalian | Verifikasi nomor WhatsApp |
| Stok, kasbon, shift, laporan omzet | Masa gratis, kunci, dan status bayar |
| Membuat QRIS dengan nominal | Menyatukan catatan semua perangkat |
| Struk | Meneruskan kabar uang masuk |
| Tetap jalan saat internet mati | Laba dan harga beli (khusus pemilik) |
| | Backup dan katalog barcode bersama |

Full offline tidak dipilih karena kuncinya bisa dilewati dengan memasang ulang, data hilang bersama HP-nya, kasir tidak
saling terhubung, dan notifikasi uang masuk tidak bisa diteruskan.

## Susunan

```mermaid
flowchart LR
  A[HP Ani<br/>data lengkap + antrean] <-->|kirim dan terima catatan| R
  B[Laptop Fajar<br/>data lengkap + antrean] <-->|kirim dan terima catatan| R
  N[HP pemilik<br/>aplikasi Notif] -->|uang masuk 36.000| R
  R[Ruang warung<br/>Durable Object + SQLite] -->|salinan tiap malam| K[Backup R2]
  P[Daftar pusat D1<br/>warung, status, katalog] -->|boleh atau terkunci| R
  M[Midtrans] -->|lunas| P
  W[WhatsApp] -->|nomor cocok| P
```

Tiap warung punya satu "ruang" sendiri dengan database SQLite sendiri. Data warung lain tidak berada di tempat yang sama,
dan catatan yang masuk diurutkan satu per satu.

## Daftar teknologi

| Bagian | Pilihan | Alasan |
|---|---|---|
| Bahasa | TypeScript di web dan server | Aturan uang ditulis sekali, dipakai di dua sisi |
| Aplikasi kasir | React + Vite, PWA lewat vite-plugin-pwa | Aplikasi satu halaman yang seluruhnya tersimpan di HP |
| Tampilan | CSS biasa dari prototipe, huruf dan ikon disimpan sendiri | Desain sudah jadi, tidak perlu pustaka tampilan |
| Database di HP | IndexedDB lewat Dexie | Layar berubah sendiri saat data berubah |
| Landing page | HTML statis dari proyek yang sama | Cepat dan gratis |
| Server | Cloudflare Workers + Hono | Tidak ada server yang disewa atau dirawat |
| Data per warung | Durable Object dengan SQLite, WebSocket hibernation | Langsung terhubung antar kasir, koneksi diam tidak ditagih |
| Data pusat | Cloudflare D1 | Akun, warung, pembayaran, katalog |
| Foto dan backup | Cloudflare R2, salinan mingguan terenkripsi ke Backblaze B2 | Dua penyedia berbeda |
| Pemeriksa data | Zod | Kiriman yang salah bentuk ditolak |
| Scan | BarcodeDetector, cadangan ZXing | Gratis |
| QRIS pembeli | Kode sendiri: ubah tag 01, isi tag 54, hitung ulang CRC | Tanpa gateway |
| Aktivasi Rp99.000 | Midtrans, QRIS saja | Perorangan cukup KTP, tidak ada data kartu yang disimpan |
| Verifikasi nomor | WhatsApp Cloud API, hanya menerima pesan | Pesan masuk gratis |
| Struk | Web Bluetooth (ESC/POS) atau tautan WhatsApp | iPhone hanya struk WhatsApp |
| Notif uang masuk | Kotlin, NotificationListenerService, dibagikan lewat APK | Play Store menyusul |
| Tes | Vitest, Playwright, GitHub Actions | Jalan otomatis tiap perubahan |

Tidak dipakai: Next.js dan PostgreSQL (rencana lama, butuh server yang selalu menyala), Tailwind, ORM, Redis, Firebase.

## Cara menyatukan data

Setiap kejadian menjadi satu **catatan** yang tidak pernah diubah atau dihapus. Stok dan utang tidak dikirim sebagai angka
akhir, tetapi dihitung dari catatannya. Karena itu dua kasir yang jualan bersamaan tidak saling menimpa.

1. Kasir menekan Selesai. Catatan disimpan di HP, layar langsung lanjut, dan stok di layar berkurang.
2. Catatan masuk antrean dan dikirim saat ada internet.
3. Ruang warung memeriksa hak akses, memberi nomor urut, menyimpan, lalu meneruskan ke perangkat lain.
4. Catatan dihapus dari antrean hanya setelah server mengirimnya balik. Kalau terputus, dikirim ulang.
   Id yang sama hanya disimpan sekali.
5. Perangkat yang lama mati meminta catatan setelah nomor urut terakhirnya.

| Kejadian | Aturan |
|---|---|
| Dua kasir menjual barang terakhir | Dua-duanya sah, stok jadi minus, pemilik diminta mengecek |
| Harga diubah di dua perangkat | Yang terakhir sampai ke server yang berlaku. Transaksi lama tetap memakai harga saat dijual |
| Transaksi dibatalkan dua kali | Hanya dihitung sekali |
| Jam HP salah | Urutan memakai nomor dari server, jam HP hanya untuk ditampilkan |
| Barang yang sama didaftarkan di dua HP | Barcode sama disatukan |

**Sudah diuji sebagai simulasi** (`docs/uji/sinkron.mjs`): 200 putaran, 24.000 kejadian acak di 3 perangkat, dengan kiriman
terputus dan pembatalan ganda. Stok, kasbon, uang, dan harga di semua perangkat sama, dan sesuai hitungan aslinya.
Ini menguji idenya, belum kode aplikasinya.

### Jenis catatan

| Catatan | Isi | Siapa |
|---|---|---|
| `jual` | barang, jumlah, harga, cara bayar, orang kasbon | Semua |
| `batal` | id transaksi | Pemilik, harus online |
| `stok` | barang, tambah atau koreksi, alasan | Semua |
| `barang` | nama, harga jual, satuan, barcode, gambar | Semua |
| `harga_beli` | barang, harga | Pemilik, harus online |
| `kasbon`, `bayar_kasbon`, `orang` | orang, jumlah, janji | Semua |
| `buka_shift`, `tutup_shift`, `kas_keluar` | kasir, uang | Semua |
| `uang_masuk` | nominal, waktu | Aplikasi Notif |
| `atur` | QRIS, nama warung, kasir | Pemilik, harus online |

## Data

**Di HP (Dexie):** `catatan` (90 hari terakhir), `antrean`, `barang`, `stok`, `orang`, `shift`, `ringkas_hari`, `izin`, `posisi`.

**Ruang warung (SQLite):** `catatan` (urut, id, jenis, perangkat, kasir, waktu, isi), `barang`, `harga_beli`, `orang`,
`ringkas_hari`, `kasir` (nama, peran, pin), `perangkat`.

**Daftar pusat (D1):** `akun` (nomor WhatsApp), `warung` (nama, mulai_gratis, aktif_pada), `verifikasi`, `pembayaran`, `katalog_barang`.

- Uang selalu bilangan bulat rupiah. Isi catatan diberi nomor versi supaya aplikasi lama tetap terbaca.
- Setiap malam catatan diringkas per hari. Rincian lebih dari 24 bulan dipindah ke arsip R2.
- HP baru mengambil ringkasan malam terakhir ditambah catatan sesudahnya, bukan seluruh riwayat.

## Alamat server

| Alamat | Guna |
|---|---|
| `POST /masuk/mulai` dan `GET /masuk/status` | Membuat kode, menunggu pesan WhatsApp |
| `POST /wa` | Menerima pesan dari Meta, tanda tangan diperiksa |
| `POST /warung` | Membuat warung, mulai 30 hari |
| `GET /ruang` (WebSocket) | Kirim dan terima catatan |
| `GET /izin` | Izin offline yang ditandatangani |
| `GET /laba` | Laporan laba, pemilik saja |
| `POST /uang-masuk` | Dari aplikasi Notif, ditandatangani |
| `POST /aktivasi` dan `POST /midtrans` | Membuat QRIS Rp99.000, menerima kabar lunas |
| `GET /katalog/:kode` | Nama barang dari barcode |
| `GET /cadangan` | Pemilik mengunduh salinan datanya |

## Akun dan verifikasi

1. Pemilik memasukkan nomor. Aplikasi membuka WhatsApp dengan pesan berisi kode acak yang berlaku 10 menit.
2. Pemilik menekan kirim. Server mencocokkan kode dan nomor pengirim. Tidak ada balasan, jadi tidak ada biaya.
3. HP yang berhasil mendapat kunci perangkat. Pemilik bisa mencabut perangkat dari menu Kasir.

Layar "Kode WhatsApp" di prototipe diganti menjadi "Buka WhatsApp". Belum dipastikan apakah akun Meta yang belum
diverifikasi usahanya boleh menerima pesan lewat API, jadi ini dicoba paling awal.

PIN disimpan di server sebagai HMAC dengan kunci rahasia, dan terkunci sementara setelah 5 kali salah.
Di HP, PIN hanya untuk berganti kasir. Hal penting (laba, batal, pengaturan) selalu ditanyakan ke server.

## Masa gratis dan kunci

- Server menghitung 30 hari dan menandatangani izin (Ed25519). HP memeriksa tanda tangannya tanpa internet.
- Izin offline berlaku **3 hari** saat masa gratis dan tidak melewati hari ke-30. Untuk warung yang sudah bayar, **30 hari**,
  supaya pelanggan yang sudah lunas tidak terkunci hanya karena internetnya mati.
- Setelah terkunci, ruang warung menolak semua catatan. Yang tersisa hanya halaman aktivasi, bayar, dan keluar.
- Pasang ulang tidak memberi 30 hari baru, karena masuk harus lewat server dengan nomor yang sama.
- Aktif hanya setelah kabar dari Midtrans lolos pemeriksaan tanda tangan **dan** statusnya ditanyakan ulang ke Midtrans.

Batas jujurnya: orang yang paham teknis bisa mengubah aplikasi di HP-nya sendiri untuk mencatat secara lokal. Orang itu tetap
tidak mendapat sinkron, backup, notifikasi, kasir lain, dan pembaruan.

## Keamanan

- Harga beli dan laba tidak pernah disimpan di HP, sehingga kasir tidak bisa mencarinya di data aplikasi.
- Hak akses diperiksa di server untuk tiap catatan. Menyembunyikan menu hanya tampilan.
- Aplikasi Notif hanya mengirim nominal dan waktu, ditandatangani kunci perangkat, dan id kiriman mencegah hitungan ganda.
- Kunci rahasia (Midtrans, Meta, tanda tangan izin) disimpan di Workers Secrets, tidak di repositori.
- Semua masukan dibatasi jumlahnya per nomor, per perangkat, dan per IP.
- Halaman Privasi menjelaskan data yang disimpan, lokasi penyimpanan di jaringan Cloudflare, dan cara meminta penghapusan.

## Backup

1. Tiap perangkat aktif sudah menyimpan salinan data harian, kecuali harga beli.
2. Tiap malam ruang warung disalin ke R2.
3. Tiap minggu salinan terenkripsi dikirim ke Backblaze B2, supaya masalah di akun Cloudflare tidak menghilangkan semuanya.
4. Pemulihan dicoba tiap bulan. Backup yang belum pernah dicoba dianggap belum ada.

HP meminta penyimpanan permanen ke browser. Kalau ditolak, aplikasi menyarankan pemilik memasang aplikasinya ke layar utama.

## Batas gratis dan kapasitas

| Jatah gratis per hari | Batas | Perkiraan per warung | Cukup untuk |
|---|---|---|---|
| Permintaan Workers | 100.000 | 320 | sekitar 310 warung |
| Baris ditulis Durable Object | 100.000 | 250 | sekitar 400 warung |
| Penyimpanan Durable Object | 5 GB total | 2,4 MB per tahun (terukur, transaksi saja) | bukan pembatas |

Pemakaian per warung adalah taksiran untuk 50 transaksi dan 2 perangkat: sambungan ulang 200, tanda hidup Notif 96, sisanya lain-lain.
Diukur ulang saat uji coba. Pindah ke paket $5 dilakukan saat pemakaian mencapai **70%**, bukan setelah penuh.
Kalau jatah habis, sinkron berhenti sampai pukul 07.00 WIB, sedangkan jualan di HP tetap jalan.

Aplikasi Notif memberi tanda hidup tiap 15 menit. Kasir melihat peringatan kalau tidak ada tanda selama 45 menit.
Tombol "Sudah dicek, uang masuk" selalu tersedia.

**Pintu keluar:** aturan bisnis ada di `packages/inti` tanpa kode Cloudflare, dan datanya SQLite biasa. Kalau Cloudflare tidak cocok
lagi, hanya bagian server yang ditulis ulang untuk VPS.

## Susunan repositori

```
apps/web       aplikasi kasir dan landing page
apps/server    Worker, ruang warung, tugas malam
apps/notif     aplikasi Android
packages/inti  hitungan uang, stok, kasbon, QRIS, izin, bentuk data
docs           rencana, desain, simulasi
```

Tiga tempat jalan: lokal di komputer, `uji` di alamat gratis workers.dev, dan `rilis` di domain sendiri.
Perubahan masuk ke `uji` setelah semua tes lolos. Rilis dilakukan manual.

## Tahap pembuatan

| Tahap | Dibuat | Selesai kalau |
|---|---|---|
| 1. Kasir di HP | Barang, scan, keranjang, tunai, stok | Bisa jualan penuh dengan internet mati, data tetap ada setelah aplikasi ditutup |
| 2. Akun dan sinkron | WhatsApp, kasir dan PIN, ruang warung | Dua HP jualan offline lalu online, hasilnya sama. Kiriman ganda tidak terhitung dua kali |
| 3. Kasbon dan uang | Kasbon, shift, kas keluar, laporan, laba | Selisih shift dan sisa utang cocok dengan hitungan tangan |
| 4. QRIS dan kunci | QRIS nominal, Midtrans, izin, popup | QRIS terbaca aplikasi bank sungguhan. Semua jalan tembus popup dicoba dan gagal |
| 5. Notif dan struk | APK Android, printer, struk WhatsApp | Uang masuk sungguhan menyelesaikan transaksi yang benar |
| 6. Rilis | Landing page, privasi, syarat, backup, pemantauan | Data berhasil dipulihkan dari backup |
| 7. Uji coba | 3 sampai 5 warung selama 2 sampai 3 minggu | Tidak ada selisih uang yang tidak bisa dijelaskan |

Jadwal: tahap 1 dan 2 di minggu 1, tahap 3 dan 4 di minggu 2, tahap 5 dan 6 di minggu 3, uji coba minggu 4 sampai 6, rilis minggu 7.
Penulisan kodenya hitungan jam. Yang menentukan jadwal adalah pengecekan, persetujuan akun, dan uji coba di warung.

## Biaya sekali bayar

| Kebutuhan | Kisaran | Catatan |
|---|---|---|
| Domain setahun | Rp210.000 sampai 370.000 | .com sekitar Rp209.900, .id sekitar $19,95 |
| Nomor WhatsApp khusus | Rp50.000 | (taksiran) |
| **Wajib** | **Rp260.000 sampai 420.000** | |
| Printer Bluetooth 58 mm dan kertas | Rp290.000 sampai 465.000 | |
| Alat scan barcode USB | Rp150.000 sampai 300.000 | (taksiran) |
| Daftar merek, tarif UMK, 1 kelas | Rp500.000 | Perlu surat rekomendasi UMK |
| Uji coba ke warung | Rp300.000 | (taksiran) |
| Promosi awal | Rp500.000 | (taksiran) |
| Cek keamanan oleh orang lain | Rp1.000.000 sampai 2.000.000 | (taksiran) |
| Akun Google Play | Rp461.000 | $25, saat APK sudah terasa merepotkan |
| **Bisa menyusul** | **Rp3.201.000 sampai 4.526.000** | |
| Cadangan 20% | Rp692.000 sampai 989.000 | |
| **Total lengkap** | **Rp4.153.000 sampai 5.935.000** | |

## Biaya tiap bulan

| Warung aktif | Per bulan | Isi |
|---|---|---|
| Sampai sekitar 300 | Rp31.000 | Domain saja, server memakai jatah gratis |
| 300 sampai 1.000 | Rp165.000 (taksiran) | Paket Cloudflare $5 ditambah kelebihan pemakaian dan PPN |
| 1.000 sampai 3.000 | Rp340.000 (taksiran) | Pemakaian lebih besar |

Orang untuk membalas WhatsApp bantuan sekitar Rp1.500.000 per bulan (taksiran) kalau sudah ramai.

- **QRIS**: MDR 0% sampai Rp100.000 sejak 1 Oktober 2026. Dokumen Midtrans yang ditemukan masih menulis 0,7% (Rp693). Tanyakan juga biaya pencairan.
- **Pajak**: PPh final 0,5% dari omzet. Usaha orang pribadi bebas sampai omzet Rp500 juta setahun.
- Sisihkan **Rp20.000 dari tiap Rp99.000**. Dari 300 warung terkumpul Rp6 juta, cukup sekitar 36 bulan di tarif Rp165.000.

## Risiko

| Risiko | Yang dilakukan |
|---|---|
| Cloudflare mengubah jatah gratis | Paket $5 sudah masuk hitungan, dan ada pintu keluar ke VPS |
| Paket gratis tidak punya jaminan layanan | Jualan tidak bergantung pada server |
| Meta menolak atau menunda akun | Dicoba di awal. Cadangannya kode berbayar sekitar Rp357 per pesan |
| Android membatasi APK di luar toko | Daftar verifikasi developer dan pindah ke Google Play |
| Tulisan notifikasi penyedia QRIS berubah | Mulai dari dua penyedia, pola bisa diperbarui dari server |
| HP hilang saat offline | Transaksi yang belum terkirim ikut hilang. Layar menampilkan jumlah catatan yang belum terkirim |
| Browser menghapus data HP | Antrean segera dikirim, data lain diambil ulang dari server |
| Nama "Toko Madura" terlalu umum untuk merek | Cek DJKI sebelum membeli domain |

## Yang diurus pemilik proyek

1. Nama akhir, lalu cek domain dan merek
2. Akun Cloudflare, Meta for Developers, dan Midtrans (KTP)
3. NIB perorangan lewat OSS, dan pendaftaran PSE Komdigi (syarat dan biayanya belum dipastikan)
4. Mencari 3 sampai 5 warung uji coba dan aplikasi QRIS apa yang mereka pakai

## Sumber

- Durable Objects, batas dan harga: https://developers.cloudflare.com/durable-objects/platform/pricing dan https://developers.cloudflare.com/durable-objects/platform/limits
- Workers, batas dan harga: https://developers.cloudflare.com/workers/platform/limits dan https://developers.cloudflare.com/workers/platform/pricing/
- Aset statis gratis: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations
- R2: https://developers.cloudflare.com/r2/pricing
- Pemakaian untuk usaha (jawaban komunitas, bukan pernyataan resmi): https://community.cloudflare.com/t/use-free-plan-for-commercial-project-follow-up/732438
- Backblaze B2: https://www.backblaze.com/cloud-storage/pricing
- Penyimpanan permanen di browser: https://web.dev/articles/persistent-storage
- Kurs: https://www.industry.co.id/read/161201/kurs-dolar-hari-ini-25-desember-2026-rupiah-menguat-ke-rp18-420-jisdor-terakhir-rp18-442
- MDR QRIS 0%: https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2815926.aspx
- Midtrans, syarat dan biaya: https://midtrans.com/passport dan https://docs.midtrans.com/docs/what-is-the-applicable-transaction-fee-for-qris
- WhatsApp: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing dan https://chatmaxima.com/whatsapp-api-pricing/indonesia/
- Verifikasi developer Android: https://creuto.com/android-developer-verification-sideloading-enterprise
- Google Play: https://support.google.com/googleplay/android-developer/answer/14151465
- Domain: https://freedom251.com/?p=838370 dan https://www.dynadot.com/id/domain/id
- Merek: https://izin.co.id/blog/berapa-biaya-daftar-merek-di-indonesia/
- Pajak UMKM: https://www.pajak.go.id/en/node/119950
- Printer: https://www.tokopedia.com/exds/mini-portable-thermal-printer-bluetooth-eppos-ep5821-58mm-rechargeable
