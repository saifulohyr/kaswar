# Teknologi dan biaya

Dicek 25 Desember 2026. Kurs JISDOR terakhir Rp18.442 per dolar (23 Desember).
Angka bertanda **(taksiran)** adalah perkiraan sendiri, bukan harga dari penjual.
Halaman resmi penyedia belum bisa dibuka langsung dari lingkungan kerja ini, jadi harga diambil dari hasil
pencarian. Cek sekali lagi di situsnya sebelum membayar.

## Ringkasan

| | Kisaran |
|---|---|
| Wajib sampai bisa rilis | Rp1,0 sampai 1,3 juta |
| Lengkap (alat uji, merek, promosi awal, cek keamanan, cadangan 20%) | Rp4,5 sampai 6,5 juta |
| Jalan tiap bulan, sampai sekitar 300 warung | sekitar Rp265 ribu |
| Impas bulanan | 3 warung baru yang bayar tiap bulan |

Belum termasuk langganan Claude yang sudah dipakai, pulsa dan internet sendiri, dan upah waktu pemilik proyek.

## Teknologi

| Bagian | Pilihan | Alasan |
|---|---|---|
| Landing page, aplikasi kasir, API | Next.js + TypeScript | Satu proyek, satu bahasa, satu server |
| Pasang di HP dan laptop | PWA, dipasang dari browser | Tanpa Play Store, jadi pembayaran Rp99.000 tidak lewat sistem tagihan Google Play |
| Simpan saat offline | IndexedDB (Dexie) + service worker | Tetap bisa jualan saat internet mati |
| Database | PostgreSQL, akses lewat Drizzle | Uang, stok, dan kasbon harus selalu cocok. Data dipisah per warung di tingkat database (RLS) |
| Kabar langsung ke layar kasir | Server-Sent Events + LISTEN/NOTIFY PostgreSQL | Tidak perlu layanan tambahan |
| Masuk | Verifikasi WhatsApp + PIN (argon2id) | Lihat "Verifikasi WhatsApp" |
| Scan barcode | BarcodeDetector bawaan browser, cadangan ZXing | Gratis, jalan di HP |
| QRIS pembeli | Kode sendiri dari QRIS statis warung | Tanpa gateway, sesuai keputusan awal |
| Bayar aktivasi | Midtrans (QRIS) | Tidak ada biaya awal, aktif otomatis lewat webhook |
| Struk | Web Bluetooth ke printer 58 mm, atau WhatsApp | Cetak langsung hanya di Chrome Android dan laptop. iPhone pakai struk WhatsApp |
| Notif uang masuk | Aplikasi Android kecil (Kotlin) | PWA tidak bisa membaca notifikasi |
| Foto barang | Cloudflare R2 | Ada kuota gratis |
| Server | Satu VPS di Jakarta (2 vCPU, 4 GB), Docker Compose, Caddy untuk HTTPS | Biaya tetap dan murah, data di Indonesia |
| Backup | Tiap hari, terenkripsi, disimpan di penyedia lain, dicoba pulihkan tiap bulan | Catatan kasbon tidak boleh hilang |
| Tes | Vitest dan Playwright, jalan otomatis di GitHub Actions | Uang, stok, dan kunci diuji tiap perubahan |

### Yang tidak dipakai

- **Vercel + Supabase**: lebih praktis, tapi sekitar $45 atau Rp830 ribu per bulan, tiga kali lipat VPS. Paket gratis
  Vercel tidak boleh untuk usaha, dan database gratis Supabase dijeda setelah seminggu tidak dipakai.
- **Aplikasi utama di Play Store**: barang digital yang dijual di dalamnya terkena aturan dan potongan Google Play.
- **Redis, microservice, server terpisah**: belum perlu.

### Kapasitas

Diukur di PostgreSQL dengan 10 warung, 50 transaksi per hari, 3 barang per transaksi, selama setahun:
**17,4 MB per warung per tahun**. 300 warung sekitar 5 GB per tahun, sedangkan disk VPS-nya 60 GB.
Jumlah transaksinya kurang dari satu per detik. Ukuran sebenarnya diukur lagi setelah skema jadi.

### Verifikasi WhatsApp

Sejak 1 Oktober 2026 Meta menagih pesan yang dikirim usaha, sekitar Rp357 per kode belum termasuk PPN.
Pesan **masuk** dari pelanggan tetap gratis. Karena itu alurnya dibalik: aplikasi membuka WhatsApp dengan pesan berisi
kode, pemilik menekan kirim, dan server mencocokkan nomor pengirimnya. Biayanya Rp0 dan tidak ada kode yang perlu diketik.
Layar "Kode WhatsApp" di prototipe perlu disesuaikan.

## Biaya sekali bayar

| Kebutuhan | Kisaran | Catatan |
|---|---|---|
| Domain setahun | Rp210.000 sampai 370.000 | .com sekitar Rp209.900, .id sekitar $19,95. Bandingkan harga perpanjangan |
| Server uji coba 2 bulan | Rp309.000 sampai 464.000 | Biznet Gio 2 vCPU/4 GB: ada yang menulis Rp139.000, ada Rp209.000 per bulan, ditambah PPN 11% |
| Akun Google Play | Rp461.000 | $25 sekali, untuk aplikasi Notif |
| Nomor WhatsApp khusus | Rp50.000 | (taksiran) |
| **Wajib** | **Rp1.030.000 sampai 1.345.000** | |
| Printer Bluetooth 58 mm + kertas | Rp290.000 sampai 465.000 | Untuk menguji struk |
| Alat scan barcode USB | Rp150.000 sampai 300.000 | (taksiran) |
| Daftar merek, tarif UMK, 1 kelas | Rp500.000 | Perlu surat rekomendasi UMK. Baca catatan nama di bawah |
| Uji coba ke warung | Rp300.000 | Transport (taksiran) |
| Bahan promosi awal | Rp500.000 | Stiker dan brosur QR (taksiran) |
| Cek keamanan oleh orang lain | Rp1.000.000 sampai 2.000.000 | Sebelum dipakai banyak warung (taksiran) |
| **Disarankan** | **Rp2.740.000 sampai 4.065.000** | |
| Cadangan 20% | Rp754.000 sampai 1.082.000 | |
| **Total lengkap** | **Rp4.524.000 sampai 6.492.000** | |

### Siapa yang membuat

| Cara | Biaya pembuatan |
|---|---|
| Lanjut di sini, dites pemilik proyek | Rp0 di luar langganan Claude |
| Satu full stack developer, 3 sampai 4 bulan (taksiran lama kerja) | Rp31 sampai 41 juta, dari rata-rata gaji Rp10,2 juta |
| Software house | Rp50 sampai 250 juta untuk aplikasi custom menengah |

## Biaya tiap bulan

| Warung aktif | Server, backup, domain | Isi |
|---|---|---|
| Sampai 300 | Rp265.000 | Satu VPS kecil |
| 300 sampai 1.000 | Rp550.000 (taksiran) | VPS dua kali lebih besar, penyimpanan backup |
| 1.000 sampai 5.000 | Rp2.000.000 (taksiran) | Aplikasi dan database dipisah |

Tambahan nanti: orang untuk membalas WhatsApp bantuan, sekitar Rp1.500.000 per bulan paruh waktu (taksiran).
Ini akan menjadi biaya terbesar, bukan server.

### Potongan per Rp99.000

- **QRIS**: sejak 1 Oktober 2026 MDR 0% untuk transaksi sampai Rp100.000 di semua kategori usaha. Harga Rp99.000 masuk.
  Dokumen Midtrans yang ditemukan masih menulis 0,7% (Rp693), jadi tanyakan saat mendaftar, sekalian biaya pencairannya.
  Kalau harga dinaikkan melewati Rp100.000, potongannya berlaku lagi.
- **Pajak**: PPh final UMKM 0,5% dari omzet. Usaha orang pribadi bebas sampai omzet Rp500 juta setahun, PT Perorangan tidak.

## Risiko model sekali bayar

Pemasukan berhenti saat tidak ada pelanggan baru, tetapi server terus dibayar.

- Sisihkan **Rp30.000 dari tiap Rp99.000** ke dana server. Dari 300 warung terkumpul Rp9 juta, cukup untuk
  sekitar 34 bulan biaya server kecil.
- Pesan pengingat kasbon dan struk dikirim dari WhatsApp milik warung lewat tautan, supaya tidak ada biaya per pesan.
- Rincian transaksi yang lebih tua dari 24 bulan diarsipkan supaya server tidak perlu cepat dibesarkan.
- Persentase warung yang bayar setelah 30 hari belum diketahui. Hitung dari uji coba sebelum belanja iklan.

## Urusan izin

- **NIB** lewat OSS sebagai usaha perorangan dulu. PT Perorangan (Rp50.000 sejak 1 Agustus 2026) bisa menyusul.
- **Pendaftaran PSE** di Komdigi, diperlukan karena aplikasi menyimpan data pelanggan. Syarat dan biayanya belum dipastikan.
- **Nama "Toko Madura"** sangat umum, sehingga ada risiko mereknya ditolak. Cari dulu di database DJKI, dan siapkan
  nama yang lebih khas sebelum membeli domain dan mencetak promosi.
- **Aplikasi Notif**: akun Play pribadi perlu 12 penguji selama 14 hari berturut-turut. Warung uji coba bisa menjadi pengujinya.
  Aturan verifikasi developer Android sudah berlaku di Indonesia sejak 30 September 2026 untuk aplikasi dari toko aplikasi.

## Jadwal

| Waktu | Hasil |
|---|---|
| Minggu 1 | Rancangan database, akun, barang, scan, kasir tunai, stok |
| Minggu 2 | QRIS, kasbon, shift, laporan, aktivasi dan kunci |
| Minggu 3 | Offline, struk, aplikasi Notif, landing page |
| Minggu 4 sampai 6 | Dipakai 3 sampai 5 warung sungguhan, sekaligus uji tertutup Google Play |
| Minggu 7 | Perbaikan, cek keamanan, rilis |

Penulisan kodenya hitungan jam. Yang menentukan jadwal adalah pengecekan tiap tahap, persetujuan akun, dan uji coba di warung.

## Sumber

- Kurs: https://www.industry.co.id/read/161201/kurs-dolar-hari-ini-25-desember-2026-rupiah-menguat-ke-rp18-420-jisdor-terakhir-rp18-442
- MDR QRIS 0%: https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2815926.aspx dan https://www.bca.co.id/id/informasi/news-and-features/2026/09/01/18/50/informasi-penyesuaian-merchant-discount-rate-mdr-transaksi-qris
- Midtrans: https://docs.midtrans.com/docs/what-is-the-applicable-transaction-fee-for-qris dan https://docs.midtrans.com/docs/biaya
- WhatsApp: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing dan https://chatmaxima.com/whatsapp-api-pricing/indonesia/
- VPS: https://www.biznetgio.com/pricing/ dan https://www.biznetgio.com/product/neo-lite
- Vercel: https://vercel.com/docs/plans/hobby-plan dan https://schematichq.com/blog/vercel-pricing
- Supabase: https://www.supabase.com/pricing
- Domain: https://freedom251.com/?p=838370 (.com, harga Hostinger) dan https://www.dynadot.com/id/domain/id
- Google Play: https://support.google.com/googleplay/android-developer/answer/14151465 dan https://dev.to/tizoc_araujo_3cd9fb67191f/google-play-personal-account-vs-organization-account-does-the-12-tester-rule-apply-to-you-242n
- Verifikasi developer Android: https://creuto.com/android-developer-verification-sideloading-enterprise
- Merek: https://izin.co.id/blog/berapa-biaya-daftar-merek-di-indonesia/
- PT Perorangan: https://nasional.kompas.com/read/2026/07/19/10422021/berlaku-agustus-2026-daftar-pt-perorangan-untuk-umk-bayar-tarif-rp-50000?page=all
- Pajak UMKM: https://www.pajak.go.id/en/node/119950
- PSE: https://infopublik.id/kategori/nasional-ekonomi-bisnis/991211/kemkomdigi-beri-peringatan-7-pse-wajib-daftar-sebelum-1-oktober-2026
- Gaji: https://id.indeed.com/career/full-stack-developer/salaries
- Software house: https://teknologi.id/teknologi/cara-memilih-jasa-pembuatan-aplikasi-software-house-di-indonesia
- Printer: https://www.tokopedia.com/exds/mini-portable-thermal-printer-bluetooth-eppos-ep5821-58mm-rechargeable
