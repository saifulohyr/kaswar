# Rencana teknologi, kebutuhan, dan biaya

Diperbarui 25 Desember 2026, kurs JISDOR Rp18.442 per dolar.
Angka bertanda **(taksiran)** adalah perkiraan sendiri. Harga lain diambil dari hasil pencarian karena halaman resminya
belum bisa dibuka dari lingkungan kerja ini. Cek sekali lagi sebelum membayar.

## Keputusan utama

**Full online. Semua data dan semua kerja ada di server, HP hanya layar.** Disetujui 25 Desember 2026, menggantikan rencana
data di HP. Alasannya: kunci setelah 30 hari tidak bisa diakali dari HP, dan pembuatannya lebih sederhana.

Akibatnya:

- Tanpa internet, aplikasi tidak bisa dipakai jualan.
- Kalau server mati, semua warung berhenti bersamaan. Karena itu backup dan pemulihan dikerjakan sebelum rilis, bukan sesudahnya.

Rancangan database, alamat server, dan versi teknologi ada di `docs/03-desain-teknis.md`.

## Susunan

```mermaid
flowchart LR
  A[HP Ani] <--> P
  B[Laptop Fajar] <--> P
  N[HP pemilik<br/>aplikasi Notif] -->|uang masuk| P
  P{Pemeriksa<br/>masuk? boleh? sudah bayar?} -->|boleh| D[(PostgreSQL)]
  P -->|terkunci| K[Popup bayar]
  D -->|salinan| C[Backup di penyedia lain]
  M[DOKU] -->|lunas| P
  W[WhatsApp] -->|nomor cocok| P
```

Semua permintaan melewati satu pemeriksa. Kalau warung terkunci, permintaan ditolak sebelum data
warung dibaca.

## Daftar teknologi

| Bagian | Pilihan | Alasan |
|---|---|---|
| Bahasa | TypeScript di aplikasi dan server | Aturan uang ditulis sekali |
| Aplikasi kasir | React + Vite, PWA | Dipasang dari browser di HP dan laptop |
| Landing page dan artikel | Astro, hasilnya HTML jadi | Cepat dibuka dan langsung terbaca Google |
| Tampilan | CSS dari prototipe | Desain sudah jadi |
| Server | Node.js + Hono | Kecil dan mudah dites |
| Database | PostgreSQL. Neon gratis selama pembuatan, lalu di VPS mulai warung pertama. Data dipisah per warung (RLS) | Uang, stok, dan kasbon disimpan dalam satu transaksi database |
| Kabar langsung ke layar | Server-Sent Events | Tidak perlu layanan tambahan |
| Tempat jalan | Satu VPS di Jakarta (2 vCPU, 4 GB), Docker Compose, Caddy | Tagihan tetap, dekat dengan pemakai, bisa pindah penyedia |
| Backup | Backblaze B2, terenkripsi | 10 GB pertama gratis, terpisah dari server utama |
| Scan | BarcodeDetector, cadangan ZXing | Gratis |
| QRIS pembeli | Kode sendiri di server | Tanpa gateway |
| Aktivasi Rp105.000 | DOKU Checkout: transfer bank dan cara lain yang aktif, QRIS menyusul | Aktif otomatis setelah lunas |
| Verifikasi nomor | WhatsApp Cloud API, hanya menerima pesan | Pesan masuk gratis |
| Struk | Web Bluetooth atau WhatsApp | iPhone hanya struk WhatsApp |
| Notif uang masuk | Aplikasi Android kecil (Kotlin), dibagikan lewat APK | Play Store menyusul |
| Tes | Vitest, Playwright, GitHub Actions | Jalan otomatis tiap perubahan |

### Kenapa bukan Cloudflare

Tagihannya mirip (sekitar Rp141.000 per bulan untuk 300 warung), tetapi pada November 2025 Komdigi mengancam memutus akses
Cloudflare di Indonesia karena belum terdaftar sebagai PSE. Kabar bahwa masalah itu sudah selesai tidak ditemukan. Untuk
aplikasi yang harus selalu online, pemblokiran akan menghentikan semua warung sekaligus.

Tidak dipakai juga: Next.js, Redis, Vercel, Supabase, dan database di HP.

## Kunci setelah 30 hari

1. Waktu mulai, status bayar, dan tanggal habis hanya ada di server.
2. Pemeriksa dipasang di satu tempat untuk semua alamat server. Alamat baru otomatis ikut terkunci. Yang dibuka hanya
   masuk akun, status warung, bayar, dan keluar.
3. Daftar barang, harga, kasbon, dan laporan dikirim dari server saat dibuka. Data itu tidak disimpan permanen di HP, jadi
   menghapus popup hanya menampilkan layar kosong.
4. Transaksi, QRIS, stok, dan struk dibuat server. Aplikasi yang diubah tidak bisa menggantikannya.
5. Aktif hanya setelah kabar DOKU lolos pemeriksaan tanda tangan **dan** statusnya ditanyakan ulang ke DOKU.
6. Tes otomatis memanggil **setiap** alamat server memakai warung terkunci. Kalau ada satu yang menjawab dengan data, rilis dibatalkan.

### Daftar ulang untuk dapat gratis lagi

| Cara curang | Penangkal |
|---|---|
| Pasang ulang aplikasi | Tidak ada pengaruh, statusnya di server |
| Nomor WhatsApp baru, QRIS yang sama | Id merchant QRIS yang sudah dipakai warung lain ditolak, kecuali warung barunya sudah bayar |
| Nomor baru, hanya terima tunai | Tidak bisa dicegah penuh. Barang, stok, dan kasbon mulai dari nol lagi |

Mengubah tanggal HP juga tidak ada pengaruhnya. Cabang sungguhan yang memakai QRIS sama tetap bisa, setelah cabang itu diaktifkan.

## Saat internet putus

- Aplikasi menampilkan "Tidak ada internet". Isi keranjang tetap ada walaupun aplikasi tertutup.
- Tiap transaksi punya id sejak keranjang dibuat. Menekan Selesai dua kali atau mengulang setelah putus hanya tercatat sekali.
- Kalau putusnya lama, kasir mencatat di kertas lalu memasukkannya setelah tersambung.
- Notif uang masuk disimpan dulu di HP pemilik dan dikirim ulang saat tersambung.
- Landing page menyebut aplikasi ini butuh internet, supaya pembeli tahu sebelum membayar.

## Data

`akun`, `warung` (mulai_gratis, aktif_pada, id_qris), `kasir`, `perangkat`, `barang`, `mutasi_stok`, `transaksi`, `transaksi_barang`,
`orang_kasbon`, `mutasi_kasbon`, `shift`, `kas_keluar`, `uang_masuk`, `pembayaran`, `katalog_barang`.

- Uang selalu bilangan bulat rupiah.
- Selesai jualan berarti transaksi, stok, dan kasbon disimpan bersama. Kalau satu gagal, semuanya batal.
- Stok dan kasbon dicatat sebagai mutasi, sehingga dua kasir yang jualan bersamaan sama-sama terhitung.
- Harga beli dan laba tidak pernah dikirim ke akun kasir.
- Pembatalan transaksi hanya oleh pemilik. Catatan aslinya tidak dihapus.

## Akun

1. Pemilik memasukkan nomor. Aplikasi membuka WhatsApp dengan pesan berisi kode yang berlaku 10 menit.
2. Pemilik menekan kirim. Server mencocokkan kode dan nomor pengirim, tanpa membalas, jadi tidak ada biaya pesan.
3. Perangkat mendapat sesi yang bisa dicabut dari menu Kasir. PIN (argon2id) dipakai untuk berganti kasir, dan terkunci
   sementara setelah 5 kali salah.

Layar "Kode WhatsApp" di prototipe diganti menjadi "Buka WhatsApp". Belum dipastikan apakah akun Meta yang usahanya belum
diverifikasi boleh menerima pesan lewat API. Ini dicoba paling awal. Cadangannya kode berbayar, sekitar Rp357 per pesan.

## Menjaga server tetap hidup

- Backup penuh tiap malam, ditambah catatan perubahan database tiap 15 menit. Kalau server rusak, yang hilang paling banyak sekitar 15 menit.
- Pemulihan ke server kosong dilatih sebelum rilis lalu tiap bulan. Target kembali jalan: 1 jam.
- Pemantau dari luar mengirim kabar kalau server tidak menjawab.
- Pembaruan keamanan sistem dipasang otomatis. Rilis aplikasi dilakukan di luar jam ramai dan bisa dikembalikan ke versi sebelumnya.
- Semua masukan dibatasi per nomor, per perangkat, dan per IP. Kunci rahasia tidak disimpan di repositori.

Kapasitas: di PostgreSQL terukur **17,4 MB per warung per tahun** (50 transaksi per hari, 3 barang). 300 warung sekitar 5 GB per
tahun, dan disk 60 GB cukup. Kecepatannya diuji dengan beban tiruan 300 warung sebelum uji coba.

## Kebutuhan dan kapan membayarnya

### Sekarang, untuk mulai membuat: Rp0

| Kebutuhan | Biaya | Catatan |
|---|---|---|
| Repositori GitHub | Rp0 | Sudah ada |
| Database Neon | Rp0 | Paket gratis. Batasnya dijelaskan di `docs/03-desain-teknis.md` |
| HP dan laptop | Rp0 | Pakai yang ada. Untuk Notif harus Android |
| DOKU sandbox | Rp0 | Pembayaran pura-pura untuk pengujian |

### Sebelum dicoba di warung, sekitar minggu 3: wajib

| Kebutuhan | Biaya | Catatan |
|---|---|---|
| Server Jakarta, 2 bulan | Rp233.000 sampai 309.000 | Rp105.000 sampai 139.000 per bulan ditambah PPN 11%. Satu daftar lain menulis Rp209.000 |
| Domain kaswar.my.id setahun | Rp11.000 sampai 39.000 | Tahun pertama mulai Rp9.900, perpanjangan sampai Rp35.000, ditambah PPN. Pindah ke .com sebelum dijual luas |
| Nomor WhatsApp khusus | Rp50.000 | (taksiran) |
| Akun Meta, DOKU, Backblaze | Rp0 | Akun DOKU sudah jadi |
| NIB perorangan lewat OSS | Rp0 | Bayar hanya kalau memakai jasa pengurusan |
| Pendaftaran PSE Komdigi | Belum dipastikan | Wajib untuk layanan yang beroperasi di Indonesia. Tanyakan ke helpdesk Komdigi |
| **Jumlah wajib** | **Rp294.000 sampai 398.000** | |

### Bisa menyusul

| Kebutuhan | Biaya | Kapan |
|---|---|---|
| Printer Bluetooth 58 mm dan kertas | Rp290.000 sampai 465.000 | Saat menguji struk |
| Alat scan barcode USB | Rp150.000 sampai 300.000 (taksiran) | Kalau ada warung yang memakai laptop |
| Uji coba ke warung | Rp300.000 (taksiran) | Minggu 4 sampai 6 |
| Cek keamanan oleh orang lain | Rp1.000.000 sampai 2.000.000 (taksiran) | Sebelum dipakai banyak warung |
| Promosi awal | Rp500.000 (taksiran) | Saat rilis |
| Daftar merek, tarif UMK, 1 kelas | Rp500.000 | Setelah nama pasti |
| Akun Google Play | Rp461.000 | Saat membagikan APK sudah merepotkan |
| **Jumlah** | **Rp3.201.000 sampai 4.526.000** | |
| Cadangan 20% | Rp699.000 sampai 985.000 | |
| **Total lengkap** | **Rp4.194.000 sampai 5.909.000** | |

Belum termasuk langganan alat bantu, internet, dan waktu pemilik proyek.

## Biaya tiap bulan

| Warung aktif | Per bulan | Isi |
|---|---|---|
| Sampai 300 | Rp120.000 sampai 158.000 | Server ditambah PPN, dan domain Rp3.000 |
| 300 sampai 1.000 | Rp280.000 (taksiran) | Server lebih besar |
| 1.000 sampai 3.000 | Rp620.000 (taksiran) | Aplikasi dan database dipisah |

Orang untuk membalas WhatsApp bantuan sekitar Rp1.500.000 per bulan (taksiran) kalau sudah ramai.

- **Impas**: 2 warung yang bayar tiap bulan.
- **QRIS**: MDR 0% sampai Rp100.000 sejak 1 Oktober 2026. Di https://www.doku.com/pricing (26 Desember 2026, belum PPN): transfer bank Rp4.000 dan BCA Rp4.500, QRIS di atas Rp100.000 0,7%, Alfamart Rp5.000, Indomaret Rp6.500. Tarif di akun sendiri bisa berbeda.
- **Harga aktivasi Rp105.000** sudah termasuk potongan itu, jadi yang diterima dari transfer bank sekitar Rp100.000. Biaya admin terpisah dilarang Pasal 52 ayat (1) PBI 23/6/PBI/2021.
- **Pajak**: PPh final 0,5% dari omzet. Usaha orang pribadi bebas sampai omzet Rp500 juta setahun.
- Sisihkan **Rp30.000 dari tiap Rp105.000** untuk server. Dari 300 warung terkumpul Rp9 juta, cukup lebih dari 4 tahun.

## Tahap pembuatan

| Tahap | Dibuat | Selesai kalau |
|---|---|---|
| 1. Kasir dan stok | Barang, scan, keranjang, tunai, stok | Dua kasir menjual barang yang sama bersamaan, stoknya benar. Selesai ditekan dua kali tercatat sekali |
| 2. Akun dan kunci | WhatsApp, kasir, PIN, 30 hari, pembayaran, popup | Semua alamat server dicoba dengan warung terkunci dan semuanya menolak |
| 3. Kasbon dan uang | Kasbon, shift, kas keluar, laporan, laba | Selisih shift dan sisa utang cocok dengan hitungan tangan |
| 4. QRIS dan notif | QRIS nominal, aplikasi Android | QRIS terbaca aplikasi bank sungguhan, dan uang masuk menyelesaikan transaksi yang benar |
| 5. Struk dan landing page | Printer, struk WhatsApp, privasi, syarat | Struk tercetak, dan semua janji di landing page ada di aplikasi |
| 6. Server dan backup | VPS, pemantau, pemulihan, uji beban | Data dipulihkan ke server kosong dalam 1 jam |
| 7. Uji coba | 3 sampai 5 warung selama 2 sampai 3 minggu | Tidak ada selisih uang yang tidak bisa dijelaskan |

Jadwal: tahap 1 dan 2 di minggu 1, tahap 3 dan 4 di minggu 2, tahap 5 dan 6 di minggu 3, uji coba minggu 4 sampai 6, rilis minggu 7.
Yang menentukan jadwal adalah pengecekan, persetujuan akun, dan uji coba di warung, bukan penulisan kodenya.

Susunan repositori: `apps/web` (kasir dan landing page), `apps/server`, `apps/notif` (Android), `packages/inti` (hitungan uang, stok,
kasbon, QRIS), `docs`.

## Risiko

| Risiko | Yang dilakukan |
|---|---|
| Internet warung jelek | Ditanyakan sejak memilih warung uji coba. Kalau banyak yang gagal jualan, keputusan full online ditinjau lagi |
| Server mati | Backup, pemantau, latihan pemulihan |
| Penyedia server menaikkan harga atau tutup | Docker dan PostgreSQL biasa, bisa pindah ke penyedia lain |
| Meta menolak atau menunda akun | Dicoba di awal, cadangannya kode berbayar |
| Tulisan notifikasi penyedia QRIS berubah | Mulai dari dua penyedia, polanya diperbarui dari server |
| Android membatasi APK di luar toko | Daftar verifikasi developer dan pindah ke Google Play |
| Nama Kaswar mirip KasWarung (kaswarung.com), aplikasi kasir yang sudah ada | Cek DJKI sebelum membeli domain dan mencetak promosi. Pendaftaran merek bisa ditolak kalau terlalu mirip |

## Sumber

- Server: https://www.whtop.com/plans/idcloudhost.com/148742 (daftar pihak ketiga), https://www.biznetgio.com/product/neo-lite
- Backblaze B2: https://www.backblaze.com/cloud-storage/pricing
- Ancaman pemblokiran Cloudflare: https://teknologi.bisnis.com/read/20251126/84/1931758/terancam-diblokir-cloudflare-audiensi-dengan-komdigi-bahas-kepatuhan-pse
- Harga Cloudflare (pembanding): https://developers.cloudflare.com/durable-objects/platform/pricing
- NIB: https://katadata.co.id/ekonopedia/istilah-ekonomi/6a379544081a1/apakah-bikin-nib-bayar-berikut-ini-fakta-dan-penjelasannya
- PSE: https://infopublik.id/kategori/siaran-pers/989544/siaran-pers-perketat-pengawasan-komdigi-minta-25-pse-lingkup-privat-penuhi-kewajiban-pendaftaran
- Kurs: https://www.industry.co.id/read/161201/kurs-dolar-hari-ini-25-desember-2026-rupiah-menguat-ke-rp18-420-jisdor-terakhir-rp18-442
- MDR QRIS 0%: https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2815926.aspx
- DOKU Checkout: https://developers.doku.com/accept-payments/doku-checkout/integration-guide/backend-integration
- Tanda tangan dan cek status DOKU: https://developers.doku.com/get-started-with-doku-api/signature-component/non-snap dan https://developers.doku.com/get-started-with-doku-api/check-status-api/non-snap
- WhatsApp: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing dan https://chatmaxima.com/whatsapp-api-pricing/indonesia/
- Verifikasi developer Android: https://creuto.com/android-developer-verification-sideloading-enterprise
- Google Play: https://support.google.com/googleplay/android-developer/answer/14151465
- Domain .my.id: https://www.domainesia.com/tips/domain-murah/ dan https://www.jagoanhosting.com/blog/domain-my-id-murah/
- Aplikasi bernama mirip: https://kaswarung.com/en/knowledge-base/cashier-app
- Merek: https://izin.co.id/blog/berapa-biaya-daftar-merek-di-indonesia/
- Pajak UMKM: https://www.pajak.go.id/en/node/119950
- Printer: https://www.tokopedia.com/exds/mini-portable-thermal-printer-bluetooth-eppos-ep5821-58mm-rechargeable
