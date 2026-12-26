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
| Aplikasi Notif | Java, tanpa pustaka tambahan. Android 7 ke atas | Android Gradle Plugin 8.13 |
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

Supaya pindahnya mudah, tidak ada fitur khusus Neon yang dipakai. Tanda hidup dari aplikasi Notif masuk ke database
tiap 15 menit, jadi di Neon gratis database lebih sering terbangun. Di VPS tidak berpengaruh.

Alamat database berisi kata sandi. Disimpan di file `.env` dan di server, tidak pernah di repositori atau di chat.

## Database

Rancangannya ada di `apps/server/db/001_awal.sql` dan sudah dijalankan di PostgreSQL 16 memakai akun biasa, bukan akun super.

| Kelompok | Tabel |
|---|---|
| Pusat, hanya diakses bagian akun dan pembayaran | `akun`, `warung`, `verifikasi`, `pembayaran`, `perangkat` |
| Milik warung | `kasir`, `barang`, `foto_barang`, `orang`, `shift`, `transaksi`, `transaksi_barang`, `mutasi_stok`, `bayar_kasbon`, `kas_keluar`, `uang_masuk` |
| Bersama | `katalog_barang`, diisi dari `usulan_katalog` setelah diusulkan warung yang sudah bayar atau sama di 3 warung |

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
Uji ini belum memakai Neon sungguhan. Jarak ke Singapura akan membuat tiap transaksi lebih lambat, jadi diukur lagi saat Neon disambungkan.

## Kunci dua lapis

1. **Di server.** Satu pemeriksa dipasang sebelum semua alamat. Alamat baru otomatis ikut terkunci. Pengecualiannya didaftar satu per satu.
2. **Di database.** Aplikasi masuk sebagai `kaswar_app`, yang hanya melihat data kalau warungnya terbuka. Kalau pemeriksa pertama terlewat,
   hasilnya tetap kosong. Peran ini tidak punya akses ke tabel `warung` dan `pembayaran`, jadi tidak bisa mengaktifkan diri sendiri.

Yang masih harus dijaga: pemilik server dan pemegang alamat database bisa melihat semuanya. Karena itu akses keduanya dibatasi.

Seseorang bisa memasukkan QRIS milik warung lain untuk menghalangi warung itu mencoba gratis. Pemilik aslinya menghubungi bantuan, lalu
QRIS-nya dilepas dengan `npm run admin -- lepas-qris ISI_QR`.

## Alamat server

Semua ada di `apps/server/src/aplikasi.ts`. Alamat baru otomatis terkunci, kecuali didaftarkan sebagai pengecualian di file itu.

| Alamat | Siapa | Saat terkunci |
|---|---|---|
| `/api/masuk/...` | Semua. Tiket Google dan WhatsApp, daftar warung, dan tautan undangan | Terbuka |
| `GET, POST /api/wa` | Meta, tanda tangan diperiksa | Terbuka |
| `POST /api/doku` | DOKU, tanda tangannya dicek dan statusnya ditanyakan ulang ke DOKU. Kabar VA cukup dari tanda tangannya. QRIS dan toko ditanyakan ulang | Terbuka |
| `GET /api/salinan` | Pemegang tautan 3 hari dari `kaswar admin salinan` | Terbuka |
| `GET /api/status`, `POST /api/keluar` | Perangkat | Terbuka |
| `GET, POST /api/aktivasi` | Perangkat yang sudah masuk | Terbuka |
| `GET /api/orang`, `POST /api/pin`, `POST /api/ganti-orang` | Perangkat | Tertutup |
| `/api/barang`, `/api/barang/:id/foto`, `/api/katalog/:kode`, `/api/stok` | Kasir. Harga beli, mengubah harga jual, koreksi stok, dan hapus hanya pemilik | Tertutup |
| `/api/transaksi`, `/api/transaksi/:id`, `.../dicek` | Kasir | Tertutup |
| `POST /api/transaksi/:id/batal` | Pemilik | Tertutup |
| `/api/kasbon`, `/api/kasbon/:id`, `.../utang`, `.../bayar` | Kasir | Tertutup |
| `/api/shift`, `/api/shift/tutup`, `/api/kas-keluar` | Kasir | Tertutup |
| `GET /api/uang-masuk` | Kasir | Tertutup |
| `/api/laporan`, `/api/setoran`, `/api/kasir`, `/api/undangan`, `/api/perangkat/keluarkan`, `/api/warung`, `/api/qris`, `/api/notif` | Pemilik | Tertutup |
| `POST /api/notif/sambung`, `POST /api/notif/hidup`, `POST /api/uang-masuk` | Aplikasi Notif, memakai kunci HP itu sendiri | Tertutup |

Layar QRIS menanyakan statusnya tiap 2,5 detik selama menunggu uang. Rencana awalnya sambungan tetap (Server-Sent Events), tapi bertanya
berkala lebih sederhana dan lebih tahan internet yang putus-sambung.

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

## Keadaan sekarang

Kode tahap 1 sampai 5 sudah ditulis dan lolos tes otomatis: 28 tes server dan database, 19 alur layar yang masing-masing dijalankan di ukuran HP
dan laptop, serta 2 tes pembaca notifikasi di aplikasi Android.

| Bagian | Kode | Yang masih harus disambungkan atau dicoba |
|---|---|---|
| Daftar dan masuk lewat WhatsApp | Selesai | Akun WhatsApp Cloud API dan nomor khusus |
| Aktivasi Rp105.000 | Selesai | Kunci DOKU dan satu pembayaran sungguhan |
| Jualan, stok, label QR, kasbon, shift, laporan | Selesai | Kamera di HP Android dan iPhone sungguhan |
| QRIS bernominal | Selesai, QR-nya terbaca pembaca QR lain | Bayar sungguhan dari beberapa aplikasi bank |
| Kaswar Notif | Selesai, dicoba mengirim ke server lokal | HP Android sungguhan, **tulisan notifikasi asli dari tiap penyedia QRIS**, kunci tanda tangan APK |
| Struk | Selesai | Printer Bluetooth 58 mm sungguhan |
| Landing page, panduan, syarat, privasi | Selesai | Domain, nomor bantuan (`VITE_WA_BANTUAN`), dan syaratnya dibaca pemilik usaha |
| Server dan cadangan | Selesai, dicoba dari server kosong. Caranya di `docs/04-server.md` | VPS sungguhan, penyimpanan cadangan di luar VPS, dan pemantau |

Pembaca notifikasi baru diuji dengan kalimat karangan. Kalau tulisannya tidak jelas, aplikasi memilih diam dan kasir mengecek manual.

## Sumber

- Batas gratis Neon: https://neon.com/docs/introduction/plans dan https://neon.com/faqs/free-plan-limits-and-quotas (dari hasil pencarian)
- Harga Neon berbayar: https://neon.com/pricing
