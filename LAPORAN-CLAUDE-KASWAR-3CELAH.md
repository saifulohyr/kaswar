# Laporan: 3 celah sebelum promosi

29 Desember 2026. Branch `kaswar-apk-notif`, di atas 30efde8. Tidak di-push, tidak di-deploy, migrasi 009 tidak dijalankan.

**Belum di-commit.** Izin `git add` ditolak di sesi ini, jadi semua perubahan masih di worktree.

**Belum siap rilis: tidak ada satu pun tes yang sudah jalan.** Izin menjalankan `npm run cek`, `npm run build`, `npm run tes`, dan `npx vitest` ditolak di sesi ini. Kodenya baru dibaca ulang, belum pernah dijalankan.

## Yang diubah

| Celah | Perubahan | File |
|---|---|---|
| Katalog bersama | Hanya warung yang pernah bayar (`aktif_pada` terisi) yang bisa mengisi. Aturan lama "nama sama di 3 warung" tidak terpakai lagi, karena satu orang bisa membuat 3 akun gratis | `apps/server/src/barang.ts`, `perangkat.ts` |
| Kabar | `POST /api/doku` dan `POST /api/wa` dibatasi 300 per menit per alamat internet, memakai `batasi()` yang sudah ada | `apps/server/src/aplikasi.ts` |
| CSP | Dipasang lewat `secureHeaders` yang sudah ada, berlaku untuk semua halaman | `apps/server/src/aplikasi.ts` |

- Tidak ada migrasi baru. Barang akun gratis tetap tersimpan di warungnya sendiri, dan akun gratis tetap bisa membaca katalog.
- "Endpoint kabar" saya artikan sebagai dua alamat penerima kabar dari DOKU dan Meta. Pengirimnya tidak punya akun, jadi batasnya per alamat internet.
- Isi CSP: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`
- `docs/03-desain-teknis.md` disesuaikan satu baris.

## Bukti

| Pemeriksaan | Hasil |
|---|---|
| `npm run cek`, `npm run build` | **Tidak jalan**, izin ditolak |
| Tes server dan tes unit | **Tidak jalan**, izin ditolak |
| Halaman utama dan `/app/` di browser dengan CSP | **Belum diuji** |
| Isi `dist` yang sudah ada, dibaca saja | Semua skrip berupa file sendiri. Yang sisipan hanya data JSON-LD, dan itu tidak dijalankan. Di file aplikasi kasir tidak ditemukan `eval`. Font dari server sendiri |

Tes yang sudah ditulis:

- `apps/server/tes/pertahanan.test.ts` (baru), untuk ketiga celah. Database-nya tiruan, jadi tidak butuh PostgreSQL. Batasnya: SQL asli tidak ikut teruji.
- `apps/server/tes/server.test.ts`, tes katalog diubah: 3 akun gratis dengan nama sama tidak masuk katalog, warung yang pernah bayar masuk. Butuh PostgreSQL.
- `apps/web/tes/situs.layar.ts`, tes baru untuk `/app/` dan service worker, dan tes landing page ikut mencatat pelanggaran CSP. Butuh PostgreSQL dan Chromium.

Jalankan sebelum merge:

```
npm run cek
npx vitest run apps/server/tes/pertahanan.test.ts
```

Lalu `npm run tes`, `npm run build`, dan `npm run tes:layar`, dengan `DATABASE_URL` database uji yang boleh dibuang. Tes itu memasang semua migrasi, **termasuk 009**, jadi jangan diarahkan ke database sungguhan.

## Risiko sisa

1. **Nama ngawur yang sudah telanjur masuk tidak ikut terhapus.** Daftar yang perlu dicek, hanya membaca:
   `select k.* from katalog_barang k where not exists (select 1 from usulan_katalog u join warung w on w.id = u.warung_id where u.kode = k.kode and w.aktif_pada is not null);`
   Betulkan dengan `sudo kaswar admin katalog BARCODE NAMA`. Nama yang diisi lewat admin juga ikut muncul di daftar itu.
2. **Warung yang sudah bayar masih bisa mengisi nama salah**, dan nama itu menetap sampai dibetulkan admin.
3. **Penjaga katalog ada di kode server, bukan di database.** Fungsi `usulkan_katalog` di database masih memuat aturan 3 warung.
4. **Katalog terisi lebih lambat**, karena akun gratis tidak lagi menyumbang nama.
5. **Batas kabar disimpan di memori satu server.** Hitungannya kembali nol saat server dinyalakan ulang. Kabar sah di atas 300 per menit dari satu alamat ditolak 429, dan kita bergantung pada DOKU dan Meta untuk mengirim ulang.
6. **iPhone lama.** Pembaca barcode di iPhone memakai WebAssembly. Safari sebelum versi 16 mungkin tidak mengenal `wasm-unsafe-eval`, jadi scan kamera perlu dicoba di iPhone sungguhan.
7. **APK belum dicoba.** APK membuka web yang sama lewat Chrome, jadi seharusnya ikut aturan yang sama, tapi perlu dicek di HP Android.
8. **HP yang sudah memasang PWA** baru mendapat CSP setelah halaman `/app/` di simpanannya diperbarui, yaitu saat ada versi aplikasi baru.
