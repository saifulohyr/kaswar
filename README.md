# Kaswar

Aplikasi kasir untuk warung Madura, dipakai di HP dan laptop. Gratis 30 hari, lalu Rp99.000 sekali bayar per warung.

Sekarang: **tahap 1 dari 7**, jual tunai, scan barcode, dan stok. Belum siap dipakai warung sungguhan.

## Mencoba di komputer sendiri

Perlu [Node.js](https://nodejs.org) 24 dan database PostgreSQL, misalnya paket gratis [Neon](https://neon.com) region Singapura.

1. `npm install`
2. Salin `.env.contoh` menjadi `.env`, lalu isi `DATABASE_URL` dengan alamat dari Neon. Jangan dibagikan, isinya kata sandi.
3. `npm run db` untuk menyiapkan database
4. `npm run warung-uji` untuk membuat warung contoh. Perintah ini mencetak tautan masuk pemilik dan kasir
5. `npm run build`, lalu `npm start`, dan buka tautan tadi

Mencoba dari HP di WiFi yang sama: ganti `localhost` di tautan dengan alamat IP komputernya. Kamera belum bisa di cara ini,
karena browser hanya mengizinkan kamera di alamat https.

## Isi repositori

| Folder | Isi |
|---|---|
| `apps/web` | Aplikasi kasir: React, Vite |
| `apps/server` | Server: Node.js, Hono. Rancangan database di `apps/server/db` |
| `packages/inti` | Hitungan uang dan bentuk data yang dipakai keduanya |
| `docs` | Perencanaan, teknologi dan biaya, desain teknis, prototipe, logo |

Mulai membaca dari `apps/server/src/aplikasi.ts` (semua alamat server dan pemeriksa kuncinya) dan `apps/web/src/App.tsx` (semua layar).

## Tes

`npm run cek` memeriksa tipe, `npm run tes` menguji server dan database, `npm run tes:layar` menguji aplikasinya di browser
(sekali saja sebelumnya: `npx playwright install chromium`). Semua tes memakai `DATABASE_URL`, jadi pakai database uji.
