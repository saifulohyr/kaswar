# Desain teknis Kaswar

Diperbarui 25 Desember 2026. Dokumen ini jadi pegangan saat menulis kode. Kebutuhan dan biaya ada di `docs/02-teknologi-dan-biaya.md`.

## Teknologi dan versinya

| Bagian | Pilihan | Versi |
|---|---|---|
| Bahasa | TypeScript | 7.1 |
| Aplikasi kasir | React, Vite, vite-plugin-pwa | 19.3, 8.4, 2.0 |
| Pindah layar | wouter | 3.13 |
| Ambil data server | TanStack Query | 5.108 |
| Landing page dan artikel | Astro | 7.5 |
| Server | Node.js LTS, Hono | 24, 5.0 |
| Akses database | `pg`, SQL ditulis langsung | 8.23 |
| Periksa kiriman | Zod | 4.6 |
| PIN | @node-rs/argon2 | 2.2 |
| Database | PostgreSQL di Neon, region Singapura | 17 |
| Scan | barcode-detector | 3.2 |
| Gambar QR | uqr | 0.1 |
| Tes | Vitest, Playwright | 5.1, 1.66 |
| Aplikasi Notif | Kotlin, tanpa pustaka tambahan | ditentukan di tahap 4 |
| Tempat jalan | VPS Jakarta, Docker Compose, Caddy | |

Versi dicek di npm pada tanggal di atas dan dikunci di `package-lock.json`.

## Neon gratis: dipakai sampai mana

| Batas gratis | Angka | Artinya |
|---|---|---|
| Penyimpanan | 1 GB per proyek | Sekitar 50 warung selama setahun, bukan masalah di awal |
| Waktu menyala | 100 CU-jam per bulan | Dengan ukuran terkecil 0,25 CU berarti 400 jam, sekitar 13 jam per hari |
| Kalau habis | Database berhenti sampai bulan berikutnya | **Semua warung berhenti jualan** |
| Tidur | Setelah 5 menit tidak dipakai | Permintaan pertama sesudahnya sedikit lebih lambat |

Perkiraan waktu menyala, dengan 120 permintaan database per warung per hari yang tersebar rata:

| Warung aktif | Menyala per hari | CU-jam per bulan | Cukup? |
|---|---|---|---|
| 1 | 8 jam | 61 | Ya |
| 3 | 17 jam | 128 | Tidak |
| 5 | 21 jam | 158 | Tidak |

Keputusannya:

1. **Selama membuat dan menguji: Neon gratis.**
2. **Mulai warung pertama: PostgreSQL di VPS**, karena VPS itu memang harus disewa untuk servernya. Tambahan biayanya Rp0 dan yang
   diganti hanya alamat database. Neon tetap dipakai sebagai database uji.
3. Pilihan lain adalah Neon berbayar. Kalau menyala terus, sekitar 180 CU-jam x $0,106 ditambah penyimpanan, kira-kira Rp360.000 per bulan
   sebelum pajak. Lebih mahal dari VPS yang sudah mencakup database.

Supaya pindahnya mudah, tidak ada fitur khusus Neon yang dipakai. Tanda hidup dari aplikasi Notif disimpan di memori server, bukan di database,
supaya database bisa tidur.

Alamat database berisi kata sandi. Disimpan di file `.env` dan di server, tidak pernah di repositori atau di chat.

## Database

Rancangannya ada di `apps/server/db/001_awal.sql` dan sudah dijalankan di PostgreSQL 16 memakai akun biasa, bukan akun super.

| Kelompok | Tabel |
|---|---|
| Pusat, hanya diakses bagian akun dan pembayaran | `akun`, `warung`, `verifikasi`, `pembayaran`, `perangkat` |
| Milik warung | `kasir`, `barang`, `foto_barang`, `orang`, `shift`, `transaksi`, `transaksi_barang`, `mutasi_stok`, `bayar_kasbon`, `kas_keluar`, `uang_masuk` |
| Bersama | `katalog_barang` |

Aturan yang dijaga database, bukan hanya oleh kode:

- Satu nomor WhatsApp hanya mendapat satu masa gratis. Cabang berikutnya harus bayar dulu.
- QRIS yang sudah dipakai warung lain ditolak sampai warung barunya bayar.
- Satu warung hanya punya satu shift terbuka.
- Barang, orang, dan shift dari warung lain tidak bisa dipakai di transaksi.
- Id transaksi dibuat aplikasi, jadi kiriman ulang tidak tercatat dua kali.
- Stok boleh minus. Pembeli sudah di depan kasir, jadi jualan tidak ditahan, tapi barangnya ditandai untuk dicek.

### Yang sudah diuji

| Uji | Hasil |
|---|---|
| 400 transaksi oleh 16 kasir bersamaan, semuanya dikirim dua kali | Tercatat tepat 400, stok cocok |
| Warung terkunci membaca 10 tabel | Semua kosong |
| Warung terkunci menulis transaksi, atau mengaktifkan dirinya sendiri | Ditolak |
| Warung A membaca atau memakai data warung B | Kosong dan ditolak |
| Masa gratis kedua dan QRIS milik warung lain | Ditolak |
| Kecepatan, satu warung | 1.554 transaksi per detik di komputer uji |

Uji pertama menemukan kesalahan: dua kiriman kembar di saat yang sama memunculkan error. Kunci utamanya sudah diganti, dan ujinya lolos.
Uji ini belum memakai Neon sungguhan. Jarak ke Singapura akan membuat tiap transaksi lebih lambat, jadi diukur lagi di tahap 1.

## Kunci dua lapis

1. **Di server.** Satu pemeriksa dipasang sebelum semua alamat. Alamat baru otomatis ikut terkunci. Pengecualiannya didaftar satu per satu.
2. **Di database.** Aplikasi masuk sebagai `kaswar_app`, yang hanya melihat data kalau warungnya terbuka. Kalau pemeriksa pertama terlewat,
   hasilnya tetap kosong. Peran ini tidak punya akses ke tabel `warung` dan `pembayaran`, jadi tidak bisa mengaktifkan diri sendiri.

Yang masih harus dijaga: pemilik server dan pemegang alamat database bisa melihat semuanya. Karena itu akses keduanya dibatasi.

Seseorang bisa memasukkan QRIS milik warung lain untuk menghalangi warung itu mencoba gratis. Karena itu perlu halaman admin kecil untuk
melepas QRIS setelah pemiliknya menghubungi bantuan.

## Alamat server

| Alamat | Siapa | Saat terkunci |
|---|---|---|
| `POST /api/masuk`, `GET /api/masuk/:kode` | Semua | Terbuka |
| `POST /api/wa` | Meta, tanda tangan diperiksa | Terbuka |
| `POST /api/midtrans` | Midtrans, tanda tangan diperiksa dan statusnya ditanya ulang | Terbuka |
| `GET /api/status`, `POST /api/keluar` | Perangkat | Terbuka |
| `POST /api/aktivasi` | Pemilik | Terbuka |
| `POST /api/warung` | Pemilik | Terbuka |
| `POST /api/pin` | Kasir | Tertutup |
| `GET, POST, PATCH /api/barang`, `POST /api/stok`, `GET /api/katalog/:kode` | Kasir. Harga beli dan hapus hanya pemilik | Tertutup |
| `PUT, GET /api/barang/:id/foto` | Kasir | Tertutup |
| `POST /api/transaksi`, `GET /api/transaksi` | Kasir | Tertutup |
| `POST /api/transaksi/:id/dicek` | Kasir, untuk QRIS yang dicek manual | Tertutup |
| `POST /api/transaksi/:id/batal` | Pemilik | Tertutup |
| `GET, POST /api/kasbon`, `POST /api/kasbon/:id/bayar` | Kasir | Tertutup |
| `POST /api/shift/buka`, `POST /api/shift/tutup`, `POST /api/kas-keluar` | Kasir | Tertutup |
| `GET /api/laporan` | Kasir melihat laci, pemilik melihat omzet dan laba | Tertutup |
| `GET, POST /api/kasir`, `PATCH /api/pengaturan` | Pemilik | Tertutup |
| `POST /api/uang-masuk` | Aplikasi Notif, ditandatangani | Tertutup |
| `GET /api/kabar` | Perangkat, sambungan tetap (Server-Sent Events) | Tertutup, langsung diputus |

Kabar ke layar dikirim dari memori server, karena servernya hanya satu.

## Alur jualan

1. Keranjang dibuat, aplikasi membuat id transaksi.
2. Kasir menekan Selesai. Aplikasi hanya mengirim id barang dan jumlah. **Harga dan total dihitung server**, jadi harga tidak bisa diubah dari HP.
3. Kalau harga berubah sejak keranjang dibuat, server menolak dan aplikasi menampilkan harga baru.
4. Transaksi, stok, dan kasbon disimpan bersama. Barang dikunci sesuai urutan id supaya dua kasir tidak saling menunggu.
5. QRIS: transaksi disimpan sebagai `tunggu`, server membuat QR bernominal. Stok berkurang setelah uang masuk atau kasir menekan "Sudah dicek".

## Susunan repositori

```
apps/web        aplikasi kasir (React)
apps/situs      landing page dan artikel (Astro)
apps/server     Hono, dan db/ berisi perubahan database berurutan
apps/notif      aplikasi Android
packages/inti   hitungan uang, stok, kasbon, QRIS, dan bentuk data
```

Situs dan aplikasi memakai satu domain: `kaswar.my.id` dan `kaswar.my.id/app`.

## Tes yang wajib lolos sebelum rilis

- Semua uji di tabel atas, ditambah semua alamat server dipanggil dengan warung terkunci.
- 12 alur di prototipe dijalankan ulang di aplikasi sungguhan, di ukuran HP dan laptop.
- Selesai ditekan dua kali, internet putus di tengah, dan dua kasir menjual barang yang sama.
- QRIS buatan server dibaca pembaca QR lain dan dicoba dengan aplikasi bank.

## Keadaan tahap 1

Sudah jadi: jual tunai, scan kamera dan alat scan, keranjang, isi stok, barang baru dan ubah barang, foto barang, daftar belanja,
riwayat, dan pembatalan oleh pemilik. Pemeriksa kunci 30 hari sudah jalan di server dan di database.

Yang sengaja masih sementara:

- Masuk memakai tautan dari `npm run warung-uji`, diganti verifikasi WhatsApp dan PIN di tahap 2.
- Tombol Bayar Rp99.000 di popup kunci belum tersambung ke Midtrans, dikerjakan di tahap 2.
- Shift dibuka otomatis dengan uang awal 0, layarnya dibuat di tahap 3.

Belum diuji: database Neon sungguhan, kamera HP sungguhan, dan iPhone. Kamera diuji dengan video berisi barcode di Chromium.

## Sumber

- Batas gratis Neon: https://neon.com/docs/introduction/plans dan https://neon.com/faqs/free-plan-limits-and-quotas (dari hasil pencarian)
- Harga Neon berbayar: https://neon.com/pricing
