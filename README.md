# Kaswar

Aplikasi kasir untuk warung Madura, dipakai di HP dan laptop. Gratis 30 hari, lalu Rp99.000 sekali bayar per warung.

Sekarang: **kode semua fiturnya sudah ditulis**, tahap 1 sampai 5 dari 7. Belum siap dipakai warung sungguhan, karena WhatsApp, Midtrans,
dan servernya belum disambungkan. Daftar lengkapnya di bagian "Keadaan sekarang" di `docs/03-desain-teknis.md`.

## Mencoba di komputer sendiri

Perlu [Node.js](https://nodejs.org) 24 dan database PostgreSQL, misalnya paket gratis [Neon](https://neon.com) region Singapura.

1. `npm install`
2. Salin `.env.contoh` menjadi `.env`, lalu isi `DATABASE_URL` dengan alamat dari Neon. Jangan dibagikan, isinya kata sandi.
3. `npm run db` untuk menyiapkan database
4. `npm run warung-uji` untuk membuat warung contoh. Perintah ini mencetak tautan masuk pemilik dan kasir
5. `npm run build`, lalu `npm start`, dan buka tautan tadi. Landing page ada di `http://localhost:3000`

Mencoba pendaftaran dan pembayaran tanpa akun WhatsApp dan Midtrans:

| Perintah | Gunanya |
|---|---|
| `npm run admin -- wa KODE NOMOR` | Berpura-pura nomor itu sudah mengirim kode lewat WhatsApp |
| `npm run admin -- habiskan NOMOR` | Menghabiskan masa gratis, supaya popup kunci muncul |
| `npm run admin -- aktifkan NOMOR` | Mengaktifkan warung yang sudah membayar dengan cara lain |
| `npm run admin -- lepas-qris ISI_QR` | Melepas QRIS yang dipasang orang lain di warung yang belum bayar |

Mencoba dari HP di WiFi yang sama: ganti `localhost` di tautan dengan alamat IP komputernya. Kamera belum bisa di cara ini,
karena browser hanya mengizinkan kamera di alamat https.

## Isi repositori

| Folder | Isi |
|---|---|
| `apps/web` | Aplikasi kasir: React, Vite |
| `apps/server` | Server: Node.js, Hono. Rancangan database di `apps/server/db` |
| `apps/situs` | Landing page, panduan, syarat, privasi: Astro |
| `apps/notif` | Kaswar Notif, aplikasi Android pembaca notifikasi uang masuk: Java |
| `pasang` | Pemasangan di VPS. Caranya di `docs/04-server.md` |
| `packages/inti` | Hitungan uang, QRIS, struk, dan bentuk data yang dipakai bersama |
| `docs` | Perencanaan, teknologi dan biaya, desain teknis, prototipe, logo |

Mulai membaca dari `apps/server/src/aplikasi.ts` (semua alamat server dan pemeriksa kuncinya) dan `apps/web/src/App.tsx` (semua layar).

## Tes

`npm run cek` memeriksa tipe, `npm run tes` menguji server dan database, `npm run tes:layar` menguji aplikasinya di browser
(sekali saja sebelumnya: `npx playwright install chromium`). Semua tes memakai `DATABASE_URL`, jadi pakai database uji.

Aplikasi Android dibangun dan diuji GitHub tiap foldernya berubah. APK ujinya ada di tab Actions, "Aplikasi Notif", bagian Artifacts.
