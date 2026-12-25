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
| Perangkat | HP dan laptop/tablet, didesain sekaligus |

## Tahapan (SDLC)

| Tahap | Hasil | Status |
|---|---|---|
| 1. Perencanaan dan kebutuhan | Dokumen ini | Draf, menunggu persetujuan |
| 2. Desain UI | File Figma: fondasi, 14 layar HP, 6 layar desktop, landing page | Draf, menunggu persetujuan |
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
5. **Stok**: berkurang otomatis saat jualan, tanda menipis, daftar belanja.
6. **Laporan**: omzet, laba kotor, jam ramai, barang terlaris, setoran per shift.
7. **Aktivasi**: hitung masa gratis, popup kunci, bayar QRIS, aktif otomatis.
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
- Status berubah jadi aktif hanya dari notifikasi payment gateway yang tanda tangannya sah.
  Tombol "Cek lagi" menanyakan ulang ke gateway, tidak mengaktifkan sendiri.
- Pengingat dikirim 7, 3, dan 1 hari sebelum habis.
- Pemilik melihat tombol bayar. Kasir melihat tombol untuk mengabari pemilik.
- Data warung terkunci tidak dihapus.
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
4. Kasir mengecek uang masuk, lalu menekan "Uang sudah masuk". Stok baru berkurang setelah itu.

Prosesnya berjalan di perangkat kasir, jadi QR tetap bisa dibuat saat aplikasi offline.

Batasannya:

- QR ini **tidak memberi kabar** saat dibayar. Kasir perlu cara mengecek uang masuk: akses kasir di aplikasi merchant,
  atau speaker notifikasi dari penyedia QRIS. Jangan hanya percaya screenshot pembeli.
- Saat tutup shift, laporan menampilkan total QRIS per kasir untuk dicocokkan dengan mutasi.
- Ini bukan QRIS dinamis resmi dari penyedia. Sebelum rilis, periksa syarat penyedia dan coba bayar sungguhan
  dari beberapa aplikasi bank dan e-wallet.

## Rancangan data awal

- `warung`: nama, mulai_gratis, aktif_pada, isi_qris_statis
- `pengguna`: warung, nama, nomor_wa, pin_hash, peran
- `barang`: warung, nama, barcode, satuan dasar, stok, harga_beli
- `satuan_jual`: barang, nama (sachet, renceng), isi, harga_jual
- `transaksi` dan `transaksi_item`: harga disalin saat jual, supaya laporan lama tidak ikut berubah
- `pelanggan` dan `mutasi_kasbon`: utang (+) dan bayar (−)
- `mutasi_stok`: jual, beli, koreksi
- `shift`: kasir, kas awal, kas akhir, selisih
- `pembayaran_aktivasi`: warung, id gateway, status, dibayar_pada

Uang disimpan sebagai bilangan bulat rupiah. Setiap tabel dibatasi per warung.

## Usulan teknologi

- **Next.js + TypeScript**: landing page dan aplikasi dalam satu proyek.
- **PWA**: bisa dipasang di HP Android tanpa Play Store dan mencatat transaksi saat offline.
- **PostgreSQL**: transaksi, stok, dan kasbon butuh data yang konsisten.
- **Midtrans atau Xendit**: hanya untuk aktivasi Rp99.000, supaya warung terbuka otomatis setelah bayar.
- **QRIS pembeli**: dibuat sendiri dari QR statis warung, tanpa gateway.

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

- **Biaya jalan terus, pemasukan sekali.** Server, OTP, dan pesan WhatsApp dibayar tiap bulan, sedangkan tiap
  warung membayar satu kali. Tentukan arti "selamanya" di halaman Syarat, dan kirim pengingat kasbon lewat
  tautan WhatsApp dari HP pemilik supaya tidak ada biaya per pesan.
- **Kunci penuh membuat warung tidak bisa melihat catatan kasbonnya.** Aturannya ditulis jelas di landing page
  dan saat mendaftar supaya tidak ada yang kaget.
- **Data pelanggan kasbon adalah data pribadi.** Perlu halaman Privasi dan cara meminta salinan atau penghapusan
  data, termasuk saat warung terkunci (lewat bantuan).
- **Rokok ketengan.** PP 28/2024 membatasi penjualan rokok per batang, jadi tidak dipakai sebagai contoh
  atau bahan promosi. Periksa aturan terbaru sebelum rilis.
