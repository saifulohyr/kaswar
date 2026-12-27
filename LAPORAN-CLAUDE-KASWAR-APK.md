# Laporan: Kaswar APK tanpa Play Store, hapus Notif

27 Desember 2026, branch `kaswar-apk-notif`, dari `062c286`. **Belum di-commit, belum di-push, belum dideploy.**

## Baca dulu: belum ada yang diuji

Sesi ini hanya diizinkan membaca dan mengedit file. `npm ci`, `npm install`, `npm run cek`, dan `git rm` ditolak sistem izin, dan
`node_modules` belum ada. Jadi:

| Pemeriksaan wajib | Hasil |
|---|---|
| `npm run cek` | **Tidak jalan** (ditolak izin) |
| `npm run tes` | **Tidak jalan** (dependensi tidak terpasang) |
| `npm run build` | **Tidak jalan** (dependensi tidak terpasang) |
| Tes endpoint APK | Ditulis, **belum pernah dijalankan** |
| Grep janji Notif | Jalan, hasilnya di bawah |
| Ukuran bundle sebelum dan sesudah | **Tidak ada angka**, karena build tidak bisa jalan |

Jangan digabung atau dideploy sebelum langkah berikut lolos. `DATABASE_URL` harus database uji.

```sh
git rm -r apps/notif .github/workflows/notif.yml
npm ci && npm run cek && npm run tes && npm run build
test -s apps/situs/dist/.well-known/assetlinks.json
npm run tes:layar
```

File `PLANNING-APK-TANPA-PLAYSTORE.md` juga ditolak saat dibaca. Pekerjaan ini hanya mengikuti brief. Kalau planning memuat hal di luar brief, hal itu belum masuk.

## Status tiap tahap

| Tahap | Status |
|---|---|
| 1. Hapus penawaran Notif | Selesai diedit |
| 2. Hapus Notif di server | Selesai diedit |
| 3. Hapus `apps/notif` dan `notif.yml` | **Belum terhapus**, tinggal `git rm` di atas. Sampai itu dijalankan, workflow lama masih bisa jalan. Bagian `pasang/` dan `.dockerignore` selesai diedit |
| 4. Halaman Pasang Kaswar | Selesai diedit |
| 5. `GET /api/apk` | Selesai diedit |
| 6. `assetlinks.json` | File ada, sidik jari masih placeholder. Belum terbukti ikut build |
| 7. Pembungkus Android | Pengaturan dan README ada. APK belum dibangun: Java, Gradle, dan Bubblewrap tidak tersedia |
| 8. Ikatan perangkat | Memakai yang sudah ada, lihat bawah |
| 9. Optimasi lag | **Belum dikerjakan**, lihat bawah |
| 10. `ci.yml` | Selesai ditulis, belum pernah jalan |

## Yang berubah

- **Server:** rute `/api/notif*` dan `/api/uang-masuk` dihapus beserta fungsinya. QRIS sekarang selesai hanya lewat "Sudah dicek". Tabel `uang_masuk`, kolom `dicek_oleh`, dan semua migrasi tidak disentuh.
- **`GET /api/apk`:** 401 tanpa login, 403 masa gratis, 402 warung terkunci, 404 kalau file belum ada, 200 mengirim `kaswar.apk`. Kasir di warung yang sudah bayar juga boleh mengunduh. Harus sudah memasukkan PIN.
- **`GET /api/status`:** isian `notif` diganti `aktif` (sudah bayar).
- **Web:** baris menu Notifikasi, layar Notif, saringan Uang masuk, dan ikon lonceng dihapus. Baris **Pasang Kaswar** ditambah di Menu, untuk pemilik dan kasir. Tombol unduh hanya tampil di Android yang warungnya sudah bayar. `kring()` tetap berbunyi saat QRIS selesai.
- **Situs:** janji notifikasi di halaman depan, panduan, dan privasi diganti. Contoh gambar notifikasi "Uang masuk" juga dihapus.
- **Server VPS (`pasang/`):** `/unduh` tidak lagi publik. Folder `unduh` dipasang hanya-baca ke aplikasi. Perintah `kaswar notif` dan pengiriman cadangan kuncinya dihapus. Kunci lama di VPS tidak dihapus.
- **Tes:** tes QRIS untuk stok, kiriman ganda, batal, dan "Sudah dicek" ditulis ulang tanpa Notif. Tes baru: APK, layar Pasang Kaswar, dan `assetlinks.json`.
- **Baru:** `apps/apk/` (`twa-manifest.json`, README), `.github/workflows/ci.yml`. README dan docs 01 sampai 04 disesuaikan.

Pembayaran, harga, dan kode DOKU tidak diubah, kecuali kata `export` di fungsi `sudahAktif` (`aktivasi.ts`).

## Grep janji Notif

Dicari `notif`, `uang-masuk`, dan `/unduh` di web, situs, server, inti, dan pasang. Sisanya bukan janji:

- komentar dan batasan di migrasi lama, sengaja dibiarkan;
- kalimat privasi bahwa aplikasi Android **tidak** membaca notifikasi;
- folder `unduh` milik `/api/apk`.

Masih menyebut Notif: prototipe lama di `docs/gaya/*.html` dan simulasi `docs/biaya/index.html`. Keduanya tidak ikut tayang.

## Ikatan perangkat

- Setiap permintaan memeriksa kuki HP dan status warung di server. Web juga menanyakan status tiap 60 detik, lalu menampilkan layar terkunci. Ini sudah ada sebelumnya.
- Jumlah HP tidak dibatasi.
- **Celah yang perlu diputuskan:** akun masa gratis yang mendapat APK bocor tetap bisa memakainya sampai hari ke-30, karena isinya sama dengan web. Menolaknya hanya bisa lewat tanda `?apk=1`, yang mudah dihapus orang. Saran: biarkan.

## Optimasi lag

Tidak ada yang diubah, karena brief meminta hanya yang terukur dan terbukti. Dari membaca kode, sebagian sudah ada:

| Permintaan | Keadaan di kode |
|---|---|
| Satu permintaan per checkout | Sudah. Satu `POST /api/transaksi`, lalu data di layar disegarkan di latar |
| Status memproses | Sudah, tombol jadi "Menyimpan" |
| Cache dan revalidasi produk | Sudah di memori, segar 5 detik. Tidak disimpan di HP, sesuai aturan kunci yang ada |
| Kompres | Sudah, zstd dan gzip di Caddy |
| Bundle dipecah | Baru pembaca barcode ZXing. Semua layar masih satu bundle |
| Virtual scroll | Belum. Layar Jual menggambar semua barang, batasnya 5.000 |

Urutan saran setelah build bisa jalan: ukur bundle, uji layar Jual dengan 1.000 barang, lalu pilih antara virtual scroll dan memecah layar.
Memecah layar perlu dicek terhadap animasi pindah layar, supaya tidak berkedip.

## Keputusan terbuka untuk kingsir

1. **Harga tahunan atau sekali bayar.** Kode, situs, dan keterangan tagihan DOKU sekarang menulis Rp105.000 **sekali bayar seumur hidup**, dan status aktif tidak punya tanggal habis. Kalau jadi per tahun, perlu tanggal habis, perpanjangan, syarat baru, dan aturan untuk yang terlanjur membeli seumur hidup.
2. **Kunci tanda tangan.** Dibuat kingsir di komputer sendiri, caranya di `apps/apk/README.md`. Sidik jarinya menggantikan `GANTI_DENGAN_SIDIK_JARI_SHA256_KUNCI_KINGSIR`.
3. **Akun developer Android US$25**, untuk mendaftarkan paket `id.my.kaswar.app`.
4. **APK mentah dari GitHub atau build sendiri.** README memakai build sendiri, supaya kunci tidak pernah menyentuh GitHub atau VPS.
5. **`ci.yml` dan `tes.yml` tumpang tindih.** Yang baru menambah build. Saran: gabungkan nanti, karena brief melarang mengubah workflow lain.

## Belum dikerjakan

- Uji HP Android sungguhan: masuk, kamera, QRIS, printer Bluetooth, dan pembaruan APK.
- `twa-manifest.json` ditulis tangan, belum pernah dibaca Bubblewrap.
- Situs sudah menyebut aplikasi Android untuk warung yang sudah bayar. Taruh `kaswar.apk` di server **sebelum** situs ini tayang. Kalau belum ada, tombolnya menjawab "belum tersedia".
