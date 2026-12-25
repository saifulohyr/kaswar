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
| Cara bayar aktivasi | QRIS statis milik Toko Madura yang diubah sistem jadi QR bernominal, tanpa payment gateway |
| Perangkat | HP dan laptop/tablet, didesain sekaligus |

## Tahapan (SDLC)

| Tahap | Hasil | Status |
|---|---|---|
| 1. Perencanaan dan kebutuhan | Dokumen ini | Draf, menunggu persetujuan |
| 2. Desain UI | File Figma: fondasi, 12 layar HP, 5 layar desktop, landing page | Draf, menunggu persetujuan |
| 3. Desain teknis | Skema database, API, aturan akses | Belum |
| 4. Pembuatan | Urutan di bagian "Urutan pembuatan" | Belum |
| 5. Pengujian | Tes otomatis untuk uang, stok, dan kunci; uji coba di warung sungguhan | Belum |
| 6. Rilis | Domain, hosting, upload QRIS statis | Belum |
| 7. Pemeliharaan | Backup harian, pemantauan error, bantuan WhatsApp | Belum |

## Pengguna

- **Pemilik**: mendaftar, mengatur barang dan harga, melihat laporan, membayar aktivasi.
- **Kasir**: jualan, mencatat kasbon, tutup shift. Tidak melihat laba dan harga beli.

## Fitur versi pertama

1. **Akun**: daftar dengan nama warung, nomor WhatsApp (verifikasi OTP), dan PIN. Pemilik menambah kasir.
2. **Kasir**: cari barang, scan barcode, keranjang, harga eceran (kilo, sachet, renceng).
3. **Pembayaran**: tunai dengan tombol pecahan uang, QRIS milik warung, kasbon.
4. **Kasbon**: utang per orang, janji bayar, bayar sebagian, pengingat WhatsApp.
5. **Stok**: berkurang otomatis saat jualan, tanda menipis, daftar belanja.
6. **Laporan**: omzet, laba kotor, jam ramai, barang terlaris, setoran per shift.
7. **Aktivasi**: hitung masa gratis, popup kunci, bayar QRIS, konfirmasi admin.
8. **Struk**: printer Bluetooth atau WhatsApp.

Belum dikerjakan di versi pertama: pulsa/token, banyak cabang dalam satu akun, pemasok, akuntansi lengkap.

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
- Status berubah jadi aktif hanya setelah uang masuk dikonfirmasi admin Toko Madura.
  Tombol "Saya sudah bayar" hanya memberi tahu admin. Popup tetap terkunci sampai dikonfirmasi.
- Pengingat dikirim 7, 3, dan 1 hari sebelum habis.
- Pemilik melihat tombol bayar. Kasir melihat tombol untuk mengabari pemilik.
- Data warung terkunci tidak dihapus.
- Satu nomor WhatsApp hanya mendapat satu kali masa gratis.

### Pembayaran QRIS tanpa payment gateway

1. Admin meng-upload gambar QRIS statis satu kali. Sistem membaca isinya dan menolak QR yang rusak.
2. Untuk setiap tagihan, sistem membuat QR baru dari QR itu: tanda statis (tag 01 = 11) diganti dinamis (12),
   nominal disisipkan (tag 54), lalu kode pemeriksa (CRC, tag 63) dihitung ulang.
3. Nominalnya Rp99.000 dikurangi kode unik Rp1 sampai Rp999, misalnya Rp98.873. Dua tagihan yang masih terbuka
   tidak boleh bernominal sama, jadi uang masuk langsung ketahuan dari warung mana.
4. Admin mencocokkan nominal dengan mutasi di aplikasi merchant QRIS, lalu menekan "Aktifkan".

Batasannya:

- QR hasil ubahan **tidak memberi kabar** saat dibayar. Tanpa gateway, sistem tidak tahu uang sudah masuk.
- Ini bukan QRIS dinamis resmi dari penyedia. Sebelum rilis, periksa syarat penyedia QRIS dan coba bayar
  sungguhan dari beberapa aplikasi bank dan e-wallet.
- Bukti transfer berupa gambar mudah dipalsukan, jadi yang dipercaya hanya mutasi.
- Kalau konfirmasi manual sudah kewalahan, ganti langkah 4 dengan payment gateway. Bagian lain tidak berubah.

Pengubah QR yang sama dipakai di kasir: tiap warung meng-upload QRIS miliknya, pembeli langsung melihat nominal
belanja, dan kasir mengecek uang masuk sebelum menekan selesai.

### Saat offline

Server memberi izin offline bertanda tangan yang berlaku paling lama 3 hari dan tidak pernah melewati
akhir masa gratis. Kalau izin habis, aplikasi harus online dulu. Jam HP yang dimundurkan dideteksi dari
waktu server terakhir. Pada data yang sudah tersimpan di HP, cara ini mempersulit kecurangan, bukan menjamin 100%.

## Rancangan data awal

- `warung`: nama, mulai_gratis, aktif_pada
- `pengguna`: warung, nama, nomor_wa, pin_hash, peran
- `barang`: warung, nama, barcode, satuan dasar, stok, harga_beli
- `satuan_jual`: barang, nama (sachet, renceng), isi, harga_jual
- `transaksi` dan `transaksi_item`: harga disalin saat jual, supaya laporan lama tidak ikut berubah
- `pelanggan` dan `mutasi_kasbon`: utang (+) dan bayar (−)
- `mutasi_stok`: jual, beli, koreksi
- `shift`: kasir, kas awal, kas akhir, selisih
- `pembayaran_aktivasi`: warung, nominal unik, status, dikonfirmasi_oleh, dikonfirmasi_pada
- `qris`: pemilik (Toko Madura atau warung), isi QR statis

Uang disimpan sebagai bilangan bulat rupiah. Setiap tabel dibatasi per warung.

## Usulan teknologi

- **Next.js + TypeScript**: landing page dan aplikasi dalam satu proyek.
- **PWA**: bisa dipasang di HP Android tanpa Play Store dan mencatat transaksi saat offline.
- **PostgreSQL**: transaksi, stok, dan kasbon butuh data yang konsisten.
- **Tanpa payment gateway di awal**: QRIS statis diubah jadi bernominal oleh sistem sendiri.

## Urutan pembuatan

1. Akun, warung, barang
2. Kasir tunai dan stok
3. Kasbon
4. Laporan dan shift
5. Aktivasi dan kunci
6. Mode offline dan struk
7. Landing page
8. Uji coba di beberapa warung, lalu rilis

## Risiko

- **Warung menunggu konfirmasi manual.** Yang membayar tengah malam tetap terkunci sampai admin mengecek mutasi.
  Tulis jam konfirmasi di layar bayar.
- **Biaya jalan terus, pemasukan sekali.** Server, OTP, dan pesan WhatsApp dibayar tiap bulan, sedangkan tiap
  warung membayar satu kali. Tentukan arti "selamanya" di halaman Syarat, dan kirim pengingat kasbon lewat
  tautan WhatsApp dari HP pemilik supaya tidak ada biaya per pesan.
- **Kunci penuh membuat warung tidak bisa melihat catatan kasbonnya.** Aturannya ditulis jelas di landing page
  dan saat mendaftar supaya tidak ada yang kaget.
- **Data pelanggan kasbon adalah data pribadi.** Perlu halaman Privasi dan cara meminta salinan atau penghapusan
  data, termasuk saat warung terkunci (lewat bantuan).
- **Rokok ketengan.** PP 28/2024 membatasi penjualan rokok per batang, jadi tidak dipakai sebagai contoh
  atau bahan promosi. Periksa aturan terbaru sebelum rilis.
