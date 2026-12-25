# Toko Madura: dokumen perencanaan

POS untuk warung Madura, dipakai di HP dan laptop/tablet.
Desain: https://www.figma.com/design/AsNPyVLgrb3bq4BysL66rz

## Keputusan yang sudah diambil

| Hal | Keputusan |
|---|---|
| Masa gratis | 30 hari, semua fitur terbuka, untuk pemilik dan semua kasir |
| Harga | Rp99.000 sekali bayar, berlaku selamanya |
| Dihitung per | Warung. Semua kasir di warung itu ikut aktif. Cabang kedua = warung baru |
| Setelah hari ke-30 | Popup menutup semua fitur dan tidak bisa ditutup sampai warung diaktifkan |
| QRIS untuk pembeli | Warung upload QRIS statis miliknya sekali, sistem mengisi nominal belanja di tiap transaksi, tanpa payment gateway |
| Notifikasi uang masuk | Aplikasi Android kecil meneruskan notifikasi QRIS ke kasir. Kasir tetap bisa mengecek manual |
| Perangkat | HP dan laptop/tablet, didesain sekaligus |
| Gaya visual | Gaya dompet digital, merah `#FF5147` dengan teks gelap `#2A0A0C`, huruf Host Grotesk, ikon Phosphor, gambar barang 3D. Prototipe: `docs/gaya/sistem.html` (semua layar) dan `docs/gaya/landing.html` |
| Animasi | Kasir: angka uang berputar seperti argo, bar Bayar melar jadi layar pembayaran. Landing page: tombol magnet, kartu bertumpuk. Mati otomatis kalau HP disetel mengurangi gerakan |

## Tahapan (SDLC)

| Tahap | Hasil | Status |
|---|---|---|
| 1. Perencanaan dan kebutuhan | Dokumen ini | Draf, menunggu persetujuan |
| 2. Desain UI | Gaya disetujui. Prototipe 45 layar untuk HP dan laptop, plus landing page. File Figma masih gaya lama | Menunggu persetujuan alur dan menu |
| 3. Desain teknis | Skema database, API, aturan akses | Belum |
| 4. Pembuatan | Urutan di bagian "Urutan pembuatan" | Belum |
| 5. Pengujian | Tes otomatis untuk uang, stok, dan kunci; uji coba di warung sungguhan | Belum |
| 6. Rilis | Domain, hosting, akun payment gateway | Belum |
| 7. Pemeliharaan | Backup harian, pemantauan error, bantuan WhatsApp | Belum |

## Pengguna

- **Pemilik**: mendaftar, mengatur barang dan harga, melihat laporan, membayar aktivasi.
- **Kasir**: jualan, mencatat kasbon, tutup shift. Tidak melihat laba dan harga beli.

## Fitur versi pertama

1. **Akun**: daftar dengan nama warung, nomor WhatsApp (verifikasi OTP), dan PIN. Pemilik menambah kasir.
2. **Kasir**: cari barang, scan barcode, keranjang, harga eceran (kilo, sachet, renceng).
3. **Pembayaran**: tunai dengan tombol pecahan uang, QRIS milik warung dengan nominal terisi otomatis, kasbon.
4. **Kasbon**: utang per orang, janji bayar, bayar sebagian, pengingat WhatsApp.
5. **Stok**: scan untuk mendata dan menambah barang, berkurang otomatis saat jualan, tanda menipis, daftar belanja.
6. **Laporan**: omzet, laba kotor, jam ramai, barang terlaris, setoran per shift.
7. **Aktivasi**: hitung masa gratis, popup kunci, bayar QRIS, aktif otomatis.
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
| Pengaturan | Kasir, QRIS, notifikasi, struk dan printer, data warung, bantuan | Struk dan printer, bantuan |
| Masa gratis | Aktivasi, terkunci, bayar Rp99.000, sudah aktif | Hanya "Kabari pemilik" |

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
  Gratis --> Aktif: bayar Rp99.000
  Gratis --> Terkunci: lewat 30 hari
  Terkunci --> Aktif: bayar Rp99.000
  Aktif --> [*]
```

- Waktu mulai dan status dihitung **di server**, bukan di HP.
- Popup hanyalah tampilannya. Penguncian sebenarnya ada di server: saat terkunci, semua API
  menolak kecuali status warung, pembayaran, dan keluar akun. Menghapus popup lewat browser tidak membuka data.
- Status berubah jadi aktif hanya dari notifikasi payment gateway yang tanda tangannya sah.
  Tombol "Cek lagi" menanyakan ulang ke gateway, tidak mengaktifkan sendiri.
- **Tidak ada pengingat** sebelum masa gratis habis: tidak ada hitung mundur, spanduk, atau pesan. Popup langsung
  muncul setelah hari ke-30. Aturan 30 hari lalu Rp99.000 tetap ditulis di landing page dan layar daftar, dan
  tanggal berakhirnya bisa dilihat di Menu > Aktivasi.
- Pemilik melihat tombol bayar. Kasir melihat tombol untuk mengabari pemilik.
- Data warung terkunci tidak dihapus.
- Halaman Aktivasi menjelaskan isi, biaya setelah bayar (Rp0), dan hitungan per hari: Rp99.000 dibagi lama pemakaian.
  Halaman ini tetap bisa dibuka saat terkunci.
- "Seumur hidup" berarti selama warung itu memakai Toko Madura dan layanannya berjalan. Tulis ini di halaman Syarat.
- Satu nomor WhatsApp hanya mendapat satu kali masa gratis.

### Saat offline

Server memberi izin offline bertanda tangan yang berlaku paling lama 3 hari dan tidak pernah melewati
akhir masa gratis. Kalau izin habis, aplikasi harus online dulu. Jam HP yang dimundurkan dideteksi dari
waktu server terakhir. Pada data yang sudah tersimpan di HP, cara ini mempersulit kecurangan, bukan menjamin 100%.

## QRIS untuk pembeli di kasir

1. Pemilik meng-upload gambar QRIS statis warungnya satu kali. Sistem membaca isinya, menampilkan nama
   merchant untuk dicek, dan menolak QR yang rusak.
2. Saat pembeli memilih QRIS, sistem membuat QR baru dari QR itu: tanda statis (tag 01 = 11) diganti dinamis (12),
   nominal belanja disisipkan (tag 54), lalu kode pemeriksa (CRC, tag 63) dihitung ulang.
3. Pembeli scan, nominalnya sudah terisi, dan uang langsung masuk ke akun QRIS warung. Toko Madura tidak memegang uangnya.
4. Begitu uang masuk, kasir mendapat notifikasi dan transaksi selesai otomatis. Kalau notifikasi tidak datang,
   kasir mengecek sendiri lalu menekan "Sudah dicek, uang masuk". Stok baru berkurang setelah transaksi selesai.

Prosesnya berjalan di perangkat kasir, jadi QR tetap bisa dibuat saat aplikasi offline.

Batasannya:

- QR ini sendiri **tidak memberi kabar** saat dibayar. Kabarnya datang dari aplikasi notifikasi di bawah.
  Jangan hanya percaya screenshot pembeli.
- Saat tutup shift, laporan menampilkan total QRIS per kasir untuk dicocokkan dengan mutasi.
- Ini bukan QRIS dinamis resmi dari penyedia. Sebelum rilis, periksa syarat penyedia dan coba bayar sungguhan
  dari beberapa aplikasi bank dan e-wallet.

### Notifikasi uang masuk

PWA tidak bisa membaca notifikasi aplikasi lain, jadi perlu aplikasi Android kecil, "Toko Madura Notif", yang
dipasang di HP penerima notifikasi QRIS (biasanya HP pemilik).

1. Pemilik memberi izin akses notifikasi dan memilih aplikasi QRIS yang dipakai.
2. Saat notifikasi uang masuk muncul, aplikasi mengambil nominal dan waktunya di HP itu, lalu mengirimnya ke server.
   Isi notifikasi lain tidak disimpan dan tidak dikirim.
3. Server mencocokkan nominal dengan tagihan QRIS warung itu yang masih terbuka:
   - cocok satu: transaksi selesai, kasir melihat notifikasi dan mendengar bunyi;
   - cocok lebih dari satu (dua pembeli dengan total sama): kasir memilih transaksinya;
   - tidak cocok: dicatat sebagai uang masuk tanpa transaksi untuk dicek pemilik.
4. Notifikasi yang sama tidak boleh dihitung dua kali. Tiap kiriman punya id unik dan ditandatangani kunci HP itu.

Batasannya:

- Hanya Android. iPhone tidak mengizinkan aplikasi membaca notifikasi aplikasi lain.
- HP itu harus menyala, online, dan tidak dimatikan penghemat baterai. Kalau lebih dari 5 menit tidak memberi
  kabar, kasir melihat peringatan untuk mengecek manual.
- Tulisan notifikasi berbeda di tiap penyedia QRIS dan bisa berubah. Mulai dari satu atau dua penyedia, lalu tambah.
- Google Play meninjau ketat izin akses notifikasi, jadi siapkan juga pemasangan lewat APK dari situs sendiri.
- Kalau penyedia QRIS punya notifikasi resmi ke server (webhook), pakai itu karena lebih andal.

## Rancangan data awal

- `warung`: nama, mulai_gratis, aktif_pada, isi_qris_statis
- `pengguna`: warung, nama, nomor_wa, pin_hash, peran
- `barang`: warung, nama, barcode, satuan dasar, stok, harga_beli
- `katalog_barang`: barcode, nama, satuan (dipakai bersama semua warung)
- `satuan_jual`: barang, nama (sachet, renceng), isi, harga_jual
- `transaksi` dan `transaksi_item`: harga disalin saat jual, supaya laporan lama tidak ikut berubah
- `pelanggan` dan `mutasi_kasbon`: utang (+) dan bayar (−)
- `mutasi_stok`: jual, beli, koreksi
- `shift`: kasir, kas awal, kas akhir, selisih
- `kas_keluar`: shift, keterangan, jumlah
- `uang_masuk`: warung, HP pengirim, nominal, waktu, transaksi (boleh kosong)
- `hp_notifikasi`: warung, nama, kunci, terakhir_aktif
- `pembayaran_aktivasi`: warung, id gateway, status, dibayar_pada

Uang disimpan sebagai bilangan bulat rupiah. Setiap tabel dibatasi per warung.

## Usulan teknologi

- **Next.js + TypeScript**: landing page dan aplikasi dalam satu proyek.
- **PWA**: bisa dipasang di HP Android tanpa Play Store dan mencatat transaksi saat offline.
- **PostgreSQL**: transaksi, stok, dan kasbon butuh data yang konsisten.
- **Midtrans atau Xendit**: hanya untuk aktivasi Rp99.000, supaya warung terbuka otomatis setelah bayar.
- **QRIS pembeli**: dibuat sendiri dari QR statis warung, tanpa gateway.
- **Aplikasi Android kecil (Kotlin)**: hanya untuk meneruskan notifikasi uang masuk.

## Urutan pembuatan

1. Akun, warung, barang
2. Kasir tunai dan stok
3. QRIS pembeli, dicek manual
4. Kasbon
5. Laporan dan shift
6. Aktivasi dan kunci
7. Notifikasi uang masuk (aplikasi Android)
8. Mode offline dan struk
9. Landing page
10. Uji coba di beberapa warung, lalu rilis

## Risiko

- **Biaya jalan terus, pemasukan sekali.** Server, OTP, dan pesan WhatsApp dibayar tiap bulan, sedangkan tiap
  warung membayar satu kali. Tentukan arti "selamanya" di halaman Syarat, dan kirim pengingat kasbon lewat
  tautan WhatsApp dari HP pemilik supaya tidak ada biaya per pesan.
- **Kunci penuh membuat warung tidak bisa melihat catatan kasbonnya.** Aturannya ditulis jelas di landing page
  dan saat mendaftar supaya tidak ada yang kaget.
- **Data pelanggan kasbon adalah data pribadi.** Perlu halaman Privasi dan cara meminta salinan atau penghapusan
  data, termasuk saat warung terkunci (lewat bantuan).
- **Rokok ketengan.** PP 28/2024 membatasi penjualan rokok per batang, jadi tidak dipakai sebagai contoh
  atau bahan promosi. Periksa aturan terbaru sebelum rilis.
