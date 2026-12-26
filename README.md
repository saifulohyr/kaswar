<p align="center">
  <a href="https://kaswar.my.id"><img src="docs/gambar/banner.webp" alt="Kaswar di laptop dan HP: daftar barang, keranjang, dan uang masuk hari ini" width="100%"></a>
</p>

<h1 align="center">Kaswar</h1>

<p align="center">
  Aplikasi kasir untuk warung Madura. Jualan, kasbon, stok, dan QRIS di satu tempat.<br>
  Gratis 30 hari, lalu Rp105.000 sekali bayar per warung.
</p>

<p align="center">
  <a href="https://kaswar.my.id"><b>Buka kaswar.my.id</b></a> &nbsp;·&nbsp;
  <a href="#mencoba-di-komputer-sendiri">Coba di komputer</a> &nbsp;·&nbsp;
  <a href="docs/04-server.md">Pasang di server</a>
</p>

## Tampilannya

<table>
  <tr>
    <td width="33%"><img src="docs/gambar/kartu-jual.webp" alt="Layar jual: gambar barang diketuk untuk masuk keranjang"></td>
    <td width="33%"><img src="docs/gambar/kartu-bayar.webp" alt="Layar bayar tunai: uang pembeli Rp100.000, kembalian Rp44.000"></td>
    <td width="33%"><img src="docs/gambar/kartu-qris.webp" alt="Layar bayar QRIS dengan nominal yang sudah terisi"></td>
  </tr>
  <tr>
    <td width="33%"><img src="docs/gambar/kartu-kasbon.webp" alt="Daftar kasbon dengan janji bayar tiap orang"></td>
    <td width="33%"><img src="docs/gambar/kartu-stok.webp" alt="Daftar stok dengan tanda habis dan menipis"></td>
    <td width="33%"><img src="docs/gambar/kartu-laporan.webp" alt="Laporan 7 hari: omzet, laba kotor, dan barang terlaris"></td>
  </tr>
</table>

Semua gambar diambil dari aplikasinya langsung, dengan data warung contoh.

## Yang bisa dilakukan

- **Jualan:** ketuk gambar atau scan barcode dengan kamera maupun alat scan. Barang kiloan tinggal diketik beratnya.
- **Pembayaran:** tunai, QRIS milik warung sendiri, atau kasbon.
- **Kasbon:** utang per orang, janji bayar, bayar sebagian, dan pengingat lewat WhatsApp.
- **Stok:** berkurang sendiri saat terjual, lengkap dengan daftar belanja dan label QR untuk barang tanpa barcode.
- **Shift:** hitung uang laci, kas keluar, dan selisih tiap kasir.
- **Laporan:** omzet, laba kotor, jam ramai, dan barang terlaris. Hanya pemilik yang bisa membukanya.
- **Struk:** WhatsApp atau printer Bluetooth 58 mm (belum dicoba ke printer sungguhan).

Jalan di browser HP dan laptop, dan bisa dipasang ke layar utama. Perlu internet saat dipakai.

## Keadaan sekarang

Aplikasinya sudah jalan di [kaswar.my.id](https://kaswar.my.id), tapi **belum siap untuk warung sungguhan**. WhatsApp untuk masuk dan DOKU untuk
aktivasi belum disambungkan. Daftar lengkapnya ada di [desain teknis](docs/03-desain-teknis.md).

## Mencoba di komputer sendiri

Perlu [Node.js](https://nodejs.org) 24 dan database PostgreSQL, misalnya paket gratis [Neon](https://neon.com) region Singapura.

1. Jalankan `npm install`.
2. Salin `.env.contoh` menjadi `.env`, lalu isi `DATABASE_URL`. Jangan dibagikan, isinya kata sandi.
3. Siapkan database dan warung contoh. Perintah kedua mencetak tautan masuk pemilik dan kasir.

   ```sh
   npm run db
   npm run warung-uji
   ```

4. Bangun dan nyalakan, lalu buka tautan tadi.

   ```sh
   npm run build
   npm start
   ```

<details>
<summary><b>Mencoba daftar dan bayar tanpa akun WhatsApp dan DOKU</b></summary>

| Perintah | Gunanya |
|---|---|
| `npm run admin -- wa KODE NOMOR` | Berpura-pura nomor itu sudah mengirim kode lewat WhatsApp |
| `npm run admin -- habiskan NOMOR` | Menghabiskan masa gratis, supaya popup kunci muncul |
| `npm run admin -- aktifkan NOMOR` | Mengaktifkan warung yang sudah membayar dengan cara lain |
| `npm run admin -- doku` | Mengecek apakah kunci DOKU diterima |
| `npm run admin -- lepas-qris ISI_QR` | Melepas QRIS yang dipasang orang lain di warung yang belum bayar |

</details>

<details>
<summary><b>Mencoba dari HP di WiFi yang sama</b></summary>

Ganti `localhost` di tautan dengan alamat IP komputernya. Kamera belum bisa di cara ini, karena browser hanya mengizinkan kamera di alamat https.

</details>

## Isi repositori

| Folder | Isi | Dibuat dengan |
|---|---|---|
| [`apps/web`](apps/web) | Aplikasi kasir | React, Vite |
| [`apps/server`](apps/server) | Server dan rancangan database | Node.js, Hono, PostgreSQL |
| [`apps/situs`](apps/situs) | Landing page, panduan, syarat, privasi | Astro |
| [`apps/notif`](apps/notif) | Kaswar Notif, pembaca notifikasi uang masuk di Android | Java |
| [`packages/inti`](packages/inti) | Hitungan uang, QRIS, struk, dan bentuk data bersama | TypeScript |
| [`pasang`](pasang) | Pemasangan di VPS | Docker, Caddy |
| [`docs`](docs) | Perencanaan, biaya, desain teknis, prototipe, logo | |

Mulai membaca dari [`aplikasi.ts`](apps/server/src/aplikasi.ts) (semua alamat server dan pemeriksa kuncinya) dan [`App.tsx`](apps/web/src/App.tsx) (semua layar).

## Tes

| Perintah | Yang diperiksa |
|---|---|
| `npm run cek` | Tipe |
| `npm run tes` | Server dan database |
| `npm run tes:layar` | Aplikasi di browser. Sekali saja sebelumnya: `npx playwright install chromium` |

Semua tes memakai `DATABASE_URL`, jadi pakai database uji. Aplikasi Android diuji GitHub tiap foldernya berubah, dan APK ujinya ada di tab Actions, "Aplikasi Notif", bagian Artifacts.
