# Laporan: harga Rp105.000 per tahun dan masa aktif

27 Desember 2026. Branch `kaswar-apk-notif`, di atas 9bafc84. Tidak di-push dan tidak di-deploy.

**Belum di-commit.** Izin `git add` ditolak di sesi ini, jadi semua perubahan masih di worktree. File baru `009_tahunan.sql` harus ikut: tanpa itu server gagal membaca `aktif_sampai`.

**Belum siap rilis: `npm run cek` dan `npm run build` belum pernah jalan untuk perubahan ini.** Lihat bagian Hasil pemeriksaan.

## Logika masa aktif

- Sebelumnya aktif = `aktif_pada` terisi, tanpa tanggal habis. Sekarang ada `aktif_sampai` (`apps/server/db/009_tahunan.sql`).
- Kunci database (`warung_terbuka`), `/api/status`, dan `/api/apk` membaca `aktif_sampai`. Setelah lewat, warung terkunci seperti habis masa gratis. Data tidak dihapus.
- Masa gratis tetap 30 hari. Setahun dihitung sejak pembayaran diterima.
- Perpanjangan dibuka 30 hari terakhir dan menyambung tanggal habis yang lama. Pembayaran lain di luar masa itu tetap masuk daftar dobel.
- Kabar DOKU yang datang dua kali untuk tagihan yang sama tidak menambah setahun lagi.
- Warung yang sudah aktif sebelum migrasi mendapat **1 tahun penuh sejak migrasi dijalankan**, bukan sejak dulu bayar.
- `aktif_pada` tetap berarti "pernah bayar", dipakai aturan QRIS dan katalog bersama.
- `admin aktifkan` sekarang menambah setahun **setiap kali dijalankan**. Dulu aman diulang.

## File berubah

| Bagian | File |
|---|---|
| Server | `db/009_tahunan.sql` (baru), `db/001_awal.sql` (komentar saja), `aktivasi.ts`, `akun.ts`, `admin.ts`, `salinan.ts` |
| Aplikasi | `Aktivasi.tsx`, `Akun.tsx`, `Menu.tsx` |
| Bersama | `packages/inti/skema.ts` |
| Situs | `index.astro`, `syarat.md` |
| Dokumen | `README.md`, `docs/01` sampai `04`, `docs/biaya`, prototipe `docs/gaya` |
| Tes | `akun.test.ts`, `server.test.ts`, `harga.test.ts`, empat tes layar |

Perubahan tampilan yang ikut terjadi:

- Pilihan 1/3/5 tahun di layar Aktivasi dihapus, karena hitungannya hanya benar untuk sekali bayar. Gantinya Rp8.750 per bulan.
- Baris Aktivasi di Menu menulis tanggal habis untuk warung yang aktif.
- Layar Aktivasi mendapat tombol Perpanjang di 30 hari terakhir.
- Landing page mendapat dua tanya jawab baru: kenapa per tahun, dan ganti HP.

Privasi dan panduan tidak diubah, karena tidak menyebut harga.

DOKU: nominal tetap 105000. Yang berubah hanya keterangan tagihan Alfamart/Indomaret, dari "Kaswar seumur hidup" jadi "Kaswar 1 tahun".

## Hasil pemeriksaan

| Pemeriksaan | Hasil |
|---|---|
| `npm run cek` | **Tidak jalan.** Izin menjalankan perintahnya ditolak di sesi ini |
| `npm run build` | **Tidak jalan.** Sebab yang sama |
| `vitest` untuk `packages/inti` | **Tidak jalan.** Sebab yang sama |
| Tes server dan layar | Tidak dijalankan. PostgreSQL tidak ada di mesin ini |
| Migrasi 009 | Belum pernah dijalankan di database mana pun |
| Tampilan di browser | Belum dilihat |
| `git diff --check` | Bersih |
| Grep "seumur hidup", "sekali bayar", "bayar sekali", "selamanya" | Bersih untuk harga Kaswar di `apps`, `packages`, `docs`, `pasang`, `README.md` |

Sisa grep yang sengaja dibiarkan: akun developer Google US$25 di `apps/apk/README.md`, pola pencarian di `harga.test.ts`, dan laporan lama `LAPORAN-CLAUDE-KASWAR-APK.md`.

Tes baru yang ditulis tapi belum dijalankan: masa aktif setahun, perpanjangan menyambung, kabar ganda, terkunci setelah lewat (`akun.test.ts`), dan larangan kata sekali bayar (`harga.test.ts`).

Jalankan sebelum merge: `npm run cek`, `npm run build`, lalu `npm run tes` dan `npm run tes:layar` dengan `DATABASE_URL` database uji.

## Menunggu keputusan kingsir

1. **Pembeli lama yang dijanjikan "seumur hidup".** Migrasi memberi mereka 1 tahun, lalu mereka harus bayar lagi. Kalau janjinya mau ditepati, ganti `now() + interval '1 year'` di `009_tahunan.sql` dengan `'infinity'` **sebelum** deploy, dan tampilan tanggalnya perlu disesuaikan. Saya tidak tahu berapa warung yang sudah bayar.
2. **"Pindah akun data tetap" tidak saya tulis.** Pindah HP dengan akun yang sama memang jalan. Memindahkan warung ke akun Google lain belum ada di aplikasi, jadi copy hanya menjanjikan ganti HP.
3. **Bayar saat masa gratis.** Setahun dihitung sejak hari bayar, jadi sisa hari gratisnya hangus. Ini ditulis di layar Aktivasi. Mau ditambahkan ke setahunnya?
4. **Pengingat sebelum habis.** Tanggalnya hanya tampil di Menu milik pemilik. Tidak ada pesan atau spanduk, jadi warung bisa kaget saat terkunci.

Catatan deploy: kalau versi lama dipasang lagi setelah migrasi 009, pembayaran baru tidak mengisi `aktif_sampai` dan warungnya tetap terkunci. Warung itu dibuka dengan `sudo kaswar admin aktifkan NOMOR` setelah kembali ke versi baru.
