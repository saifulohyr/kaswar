# Kaswar: dokumen perencanaan

POS untuk warung Madura, dipakai di HP dan laptop/tablet.
Desain: https://www.figma.com/design/AsNPyVLgrb3bq4BysL66rz

## Keputusan yang sudah diambil

| Hal | Keputusan |
|---|---|
| Nama | Kaswar, singkatan dari Kasir Warung. Domain kaswar.my.id. Logo di `docs/merek/` |
| Masa gratis | 30 hari, semua fitur terbuka, untuk pemilik dan semua kasir |
| Harga | Rp105.000 per tahun, karena datanya dijaga di server dan ikut ke HP mana pun |
| Dihitung per | Warung. Semua kasir di warung itu ikut aktif. Cabang kedua = warung baru |
| Setelah hari ke-30 | Popup menutup semua fitur dan tidak bisa ditutup sampai warung diaktifkan |
| QRIS untuk pembeli | Warung upload QRIS statis miliknya sekali, sistem mengisi nominal belanja di tiap transaksi, tanpa payment gateway |
| Uang masuk QRIS | Dicek kasir di aplikasi QRIS, lalu menekan "Sudah dicek". Kaswar Notif dihentikan (Desember 2026) |
| Aplikasi Android | APK dari situs sendiri, tanpa Play Store, hanya untuk warung yang sudah bayar. Masa gratis memakai browser |
| Perangkat | HP dan laptop/tablet, didesain sekaligus |
| Gaya visual | Gaya dompet digital, merah `#FF5147` dengan teks gelap `#2A0A0C`, huruf Host Grotesk, ikon Phosphor, gambar barang 3D. Prototipe: `docs/gaya/sistem.html` (semua layar) dan `docs/gaya/landing.html` |
| Animasi | Kasir: angka uang berputar seperti argo, bar Bayar melar jadi layar pembayaran. Landing page: tombol magnet, kartu bertumpuk. Mati otomatis kalau HP disetel mengurangi gerakan |

## Tahapan (SDLC)

| Tahap | Hasil | Status |
|---|---|---|
| 1. Perencanaan dan kebutuhan | Dokumen ini, ditambah `docs/02-teknologi-dan-biaya.md` | Disetujui: full online, semua data di server |
| 2. Desain UI | Gaya disetujui. Prototipe 45 layar untuk HP dan laptop, plus landing page. File Figma masih gaya lama | Disetujui |
| 3. Desain teknis | `docs/03-desain-teknis.md` dan `apps/server/db/001_awal.sql` | Selesai, database sudah diuji |
| 4. Pembuatan | Tujuh tahap di `docs/02-teknologi-dan-biaya.md` | Kode tahap 1 sampai 5 selesai. Berikutnya sambungan WhatsApp dan DOKU |
| 5. Pengujian | Tes otomatis untuk uang, stok, dan kunci; uji coba di warung sungguhan | Tes otomatis lolos, uji di warung belum |
| 6. Rilis | Domain, hosting, akun payment gateway | Belum |
| 7. Pemeliharaan | Backup harian, pemantauan error, bantuan WhatsApp | Belum |

## Pengguna

- **Pemilik**: mendaftar, mengatur barang dan harga, melihat laporan, membayar aktivasi.
- **Kasir**: jualan, mencatat kasbon, tutup shift. Tidak melihat laba dan harga beli.

## Fitur versi pertama

1. **Akun**: daftar dengan nama warung, nomor WhatsApp (diverifikasi), dan PIN. Pemilik menambah kasir.
2. **Kasir**: cari barang, scan barcode, keranjang, harga eceran (kilo, sachet, renceng).
3. **Pembayaran**: tunai dengan tombol pecahan uang, QRIS milik warung dengan nominal terisi otomatis, kasbon.
4. **Kasbon**: utang per orang, janji bayar, bayar sebagian, pengingat WhatsApp.
5. **Stok**: scan untuk mendata dan menambah barang, berkurang otomatis saat jualan, tanda menipis, daftar belanja.
6. **Laporan**: omzet, laba kotor, jam ramai, barang terlaris, setoran per shift.
7. **Aktivasi**: hitung masa gratis, popup kunci, bayar lewat DOKU, aktif otomatis.
8. **Struk**: printer Bluetooth atau WhatsApp.

Belum dikerjakan di versi pertama: pulsa/token, banyak cabang dalam satu akun, pemasok, akuntansi lengkap.

## Menu dan hak akses

| Kelompok | Layar | Kasir |
|---|---|---|
| Mulai pakai | Selamat datang, nomor WhatsApp, kode, data warung, pilih yang jaga, PIN, buka shift | Pilih yang jaga, PIN, buka shift |
| Jualan | Beranda, jual, scan, keranjang, bayar (tunai, QRIS, kasbon), uang masuk, riwayat, detail dan struk | Semua, kecuali membatalkan transaksi. Beranda menampilkan uang laci, bukan omzet |
| Kasbon | Daftar, per orang, terima bayaran, catat kasbon | Semua |
| Stok | Daftar, scan isi stok, barang baru, ubah barang, daftar belanja | Semua, tanpa harga beli dan hapus barang |
| Uang | Tutup shift, kas keluar, laporan, barang terlaris, setoran shift | Tutup shift dan kas keluar |
| Pengaturan | Kasir, QRIS, struk dan printer, pasang Kaswar, data warung, bantuan | Struk dan printer, pasang Kaswar, bantuan |
| Masa gratis | Aktivasi, terkunci, bayar Rp105.000, sudah aktif | Hanya "Kabari pemilik" |

Hak akses diperiksa di server. Menyembunyikan menu hanya tampilannya.

## Scan dan data barang

Barcode kemasan hanya berisi **nomor**, bukan nama atau harga. Alurnya:

1. Kode sudah ada di warung: mode Jualan memasukkannya ke keranjang, mode Isi stok menambah stoknya.
2. Kode belum ada di warung tapi ada di katalog bersama: nama dan satuan terisi, pemilik mengisi harga jual dan stok.
3. Kode tidak dikenal: nama diketik sekali, lalu masuk katalog bersama supaya warung lain tidak mengetik lagi.
   Yang dibagikan hanya kode, nama, dan satuan. Harga dan stok tetap milik warung itu.
4. Barang tanpa barcode (telur, beras kiloan): ketuk gambarnya, atau buat label QR sendiri.

### Gambar barang

1. Ditebak otomatis dari nama atau katalog ("kopi hitam" mendapat gambar kopi).
2. Tidak ada yang cocok: sistem membuat kemasan berwarna bertulis nama barangnya. Barang tidak pernah tanpa gambar.
3. Selalu bisa diganti: gambar siap pakai, atau foto sendiri. Pilihan sendiri tidak ditimpa tebakan.

Foto diperkecil di HP sebelum dikirim, supaya hemat kuota. Foto hanya dipakai warung itu, tidak masuk katalog bersama.

### Aturan scan

- Scan memakai kamera HP, atau alat scan USB/Bluetooth di laptop.
- Semua kasir membaca data barang yang sama. Stok dicatat sebagai mutasi, bukan angka yang ditimpa,
  supaya dua kasir yang jualan bersamaan tidak saling menghapus.
- Isi awal katalog belum ada. Perlu dicoba dengan barang warung sungguhan, berapa persen yang dikenali.

## Aturan masa gratis dan kunci

```mermaid
stateDiagram-v2
  [*] --> Gratis: warung terdaftar
  Gratis --> Aktif: bayar Rp105.000
  Gratis --> Terkunci: lewat 30 hari
  Terkunci --> Aktif: bayar Rp105.000
  Aktif --> Terkunci: lewat setahun
```

- Waktu mulai dan status dihitung **di server**, bukan di HP.
- Popup hanyalah tampilannya. Penguncian sebenarnya ada di server: saat terkunci, semua API
  menolak kecuali status warung, pembayaran, dan keluar akun. Menghapus popup lewat browser tidak membuka data.
- Status berubah jadi aktif hanya dari notifikasi payment gateway yang tanda tangannya sah.
  Tombol "Cek lagi" menanyakan ulang ke gateway, tidak mengaktifkan sendiri.
- **Tidak ada pengingat** sebelum masa gratis habis: tidak ada hitung mundur, spanduk, atau pesan. Popup langsung
  muncul setelah hari ke-30. Aturan 30 hari lalu Rp105.000 per tahun tetap ditulis di landing page dan layar daftar, dan
  tanggal berakhirnya bisa dilihat di Menu > Aktivasi.
- Pemilik melihat tombol bayar. Kasir melihat tombol untuk mengabari pemilik.
- Data warung terkunci tidak dihapus.
- Halaman Aktivasi menjelaskan isi, biaya tambahan (Rp0), dan hitungan per bulan: Rp105.000 dibagi 12, jadi Rp8.750.
  Halaman ini tetap bisa dibuka saat terkunci.
- Aktif setahun sejak dibayar. Perpanjangan dibuka 30 hari sebelum habis dan menyambung tanggal habisnya. Tanggalnya tampil di Menu.
- Satu nomor WhatsApp hanya mendapat satu kali masa gratis.

- Mendaftar ulang dengan nomor baru dipersulit: QRIS yang sudah dipakai warung lain ditolak sampai warung barunya bayar.

### Saat internet putus

Aplikasi butuh internet dan tidak punya mode offline, supaya kuncinya tidak bisa diakali. Isi keranjang tetap ada, dan
menekan Selesai lagi setelah tersambung tidak membuat transaksi ganda.

## QRIS untuk pembeli di kasir

1. Pemilik meng-upload gambar QRIS statis warungnya satu kali. Sistem membaca isinya, menampilkan nama
   merchant untuk dicek, dan menolak QR yang rusak.
2. Saat pembeli memilih QRIS, sistem membuat QR baru dari QR itu: tanda statis (tag 01 = 11) diganti dinamis (12),
   nominal belanja disisipkan (tag 54), lalu kode pemeriksa (CRC, tag 63) dihitung ulang.
3. Pembeli scan, nominalnya sudah terisi, dan uang langsung masuk ke akun QRIS warung. Kaswar tidak memegang uangnya.
4. Kasir mengecek uangnya di aplikasi QRIS lalu menekan "Sudah dicek, uang masuk". Stok baru berkurang setelah transaksi selesai.

QR dibuat di server, jadi ikut berhenti saat warung terkunci.

Batasannya:

- QR ini **tidak memberi kabar** saat dibayar. Jangan hanya percaya screenshot pembeli.
- Saat tutup shift, laporan menampilkan total QRIS per kasir untuk dicocokkan dengan mutasi.
- Ini bukan QRIS dinamis resmi dari penyedia. Sebelum rilis, periksa syarat penyedia dan coba bayar sungguhan
  dari beberapa aplikasi bank dan e-wallet.

## Teknologi, data, tahap pembuatan, dan biaya

Lihat `docs/02-teknologi-dan-biaya.md`. Halaman dengan simulasi: `docs/biaya/index.html`.

## Risiko

- **Biaya jalan terus, perpanjangan belum tentu.** Domain dan server dibayar terus, sedangkan warung bisa
  tidak memperpanjang. Kirim pengingat kasbon lewat tautan WhatsApp dari HP pemilik supaya tidak ada biaya per pesan.
- **Kunci penuh membuat warung tidak bisa melihat catatan kasbonnya.** Aturannya ditulis jelas di landing page
  dan saat mendaftar supaya tidak ada yang kaget.
- **Data pelanggan kasbon adalah data pribadi.** Perlu halaman Privasi dan cara meminta salinan atau penghapusan
  data, termasuk saat warung terkunci (lewat bantuan).
- **Rokok ketengan.** PP 28/2024 membatasi penjualan rokok per batang, jadi tidak dipakai sebagai contoh
  atau bahan promosi. Periksa aturan terbaru sebelum rilis.
