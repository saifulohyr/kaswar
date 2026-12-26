# Server Kaswar

Semua jalan di satu VPS memakai Docker: Caddy (https), aplikasi, PostgreSQL, dan pembuat cadangan. Berkasnya ada di folder `pasang`.

## Memasang pertama kali

1. Arahkan domain ke IP VPS: dua record **A**, `@` dan `www`.
2. Buka port **80** dan **443** di firewall penyedia VPS.
3. Masuk ke VPS (Ubuntu atau Debian), lalu jalankan:

```
curl -fsSL https://raw.githubusercontent.com/saifulohyr/kaswar/main/pasang/kaswar.sh | sudo bash -s pasang kaswar.my.id
```

Aman diulang kalau berhenti di tengah jalan. Kata sandi dibuat otomatis dan disimpan di `/opt/kaswar/.env`.

**Salin `SANDI_CADANGAN` ke tempat lain**, misalnya aplikasi penyimpan kata sandi. Tanpa itu cadangan tidak bisa dibuka kalau VPS-nya hilang.
Lihat dengan `sudo grep SANDI_CADANGAN /opt/kaswar/.env`, dan jangan dikirim di chat.

## Perintah sehari-hari

| Perintah | Gunanya |
|---|---|
| `sudo kaswar periksa` | Melihat apakah semuanya jalan |
| `sudo kaswar perbarui` | Memasang versi terbaru dari GitHub. Kalau versinya rusak, kembali sendiri ke yang lama |
| `sudo kaswar google` | Memasang kunci masuk Google |
| `sudo kaswar doku` | Memasang kunci pembayaran DOKU dan mengeceknya |
| `sudo kaswar doku-cara` | Memilih cara bayar yang tampil langsung di Kaswar: Alfamart, Indomaret, bank, QRIS |
| `sudo kaswar notif` | Menandatangani dan memasang APK Kaswar Notif terbaru di `/unduh` |
| `sudo kaswar admin wa KODE NOMOR` | Menerima kode masuk selama WhatsApp belum tersambung |
| `sudo kaswar admin aktifkan NOMOR` | Mengaktifkan warung yang dibayar langsung. Nomornya boleh diganti email Google pemilik |
| `sudo kaswar admin dobel` | Melihat pembayaran yang masuk dua kali. Juga tampil tiap `periksa` dan `perbarui`. Setelah uangnya dikembalikan, tambahkan nomor tagihannya |
| `sudo kaswar admin katalog BARCODE NAMA` | Membetulkan nama barang di katalog bersama. Isi `-` untuk menghapusnya |
| `sudo kaswar admin salinan NOMOR` | Membuat tautan salinan data untuk pemilik warung, berlaku 3 hari. Nomornya boleh diganti email |
| `sudo kaswar admin hapus NOMOR` | Menghapus warung dan semua catatannya, atas permintaan pemiliknya. Pastikan dulu permintaannya datang dari nomor atau email itu |
| `sudo kaswar cadangkan` | Membuat cadangan sekarang juga |
| `sudo kaswar pulihkan FILE` | Mengganti semua data dengan isi cadangan |
| `sudo kaswar log` | Melihat catatan kesalahan |

## Masuk lewat Google

Gratis, dan cukup diatur sekali. Selama kuncinya kosong, tombol Google tidak tampil.

1. Buka https://console.cloud.google.com, buat project bernama **Kaswar**.
2. Buka **Google Auth Platform**. Isi nama aplikasi dan email bantuan, lalu pilih audiens **External**.
3. Di **Audience**, tekan **Publish app** supaya semua orang bisa masuk.
4. Di **Clients**, buat client jenis **Web application**. Di **Authorized redirect URIs** isi persis: `https://kaswar.my.id/app/google`
5. Di VPS jalankan `sudo kaswar google`, lalu tempel Client ID dan Client secret. Rahasianya tidak tampil di layar. Jangan dikirim di chat.

**Setelah Google terpasang dan `WA_NOMOR` masih kosong, tombol WhatsApp disembunyikan.** Pemilik yang dulu daftar lewat WhatsApp harus menyambungkan
Google dari HP yang masih masuk: Menu, Data warung, Sambungkan dengan Google.

## Pembayaran aktivasi lewat DOKU

Selama kuncinya kosong, tombol bayar menjawab "Pembayaran belum dipasang di server ini".

1. Di DOKU Back Office (mode produksi, bukan sandbox), pastikan minimal satu cara bayar sudah aktif untuk **DOKU Checkout**. Yang disetujui belakangan, misalnya QRIS, muncul sendiri.
2. Isi **Notification URL** persis: `https://kaswar.my.id/api/doku`
3. Salin **Client ID** dan **Secret Key**.
4. Di VPS jalankan `sudo kaswar doku`, lalu tempel keduanya. Secret Key tidak tampil di layar. Jangan dikirim di chat.
5. Tunggu tulisan **Kunci DOKU diterima**, lalu coba satu pembayaran sungguhan.

Pembeli dibawa ke halaman DOKU, lalu kembali sendiri. Warung baru aktif setelah server menanyakan statusnya ke DOKU dan jumlahnya pas Rp105.000.

### Bayar langsung di layar Kaswar

Tanpa langkah ini pembayaran tetap jalan, tapi pembeli dibawa ke halaman DOKU. Kodenya sudah siap untuk semua cara di bawah, tinggal dinyalakan satu per satu
dengan `sudo kaswar doku-cara`. Perintah itu boleh diulang kapan saja: Enter membiarkan yang lama, `-` mematikan.

| Cara | Yang muncul di Kaswar | Yang dibutuhkan dari DOKU |
|---|---|---|
| Alfamart, Indomaret | Kode bayar | Layanannya aktif. Tidak ada kode tambahan |
| Transfer bank | Nomor virtual account | Direct API SNAP Virtual Account (DGPC, Closed Amount) aktif, BIN tiap bank, dan kunci publik dari perintah di atas ditempel di Settings, API Keys |
| QRIS | Gambar QR | QRIS disetujui, Merchant ID QRIS, dan kunci publik yang sama |

Setelah menyalakan satu cara, coba satu pembayaran sungguhan. Kalau satu cara gagal, pembeli diminta memilih yang lain, dan halaman DOKU selalu tersedia
sebagai cadangan. DANA, OVO, dan ShopeePay dibayar lewat QRIS. Kartu kredit tetap di halaman DOKU, karena nomor kartu tidak boleh lewat server kita.

Kalau halaman bayarnya gagal dibuat, jalankan `sudo kaswar admin doku cara`. Yang tertulis **BISA** adalah cara bayar yang aktif di akun DOKU. Kalau tidak ada satu pun,
aktifkan dulu di dashboard DOKU (Settings, Services), lalu centang juga di pengaturan Checkout Page. Perintah ini membuat 19 halaman bayar percobaan,
jadi jangan dipakai selama akun DOKU masih ditinjau dan jumlah transaksinya dibatasi.

## Nomor bantuan

Nomor WhatsApp di situs dan aplikasi memakai isi `VITE_WA_BANTUAN` di `.env`, ditulis dengan awalan 62. Kalau kosong, yang dipakai nomor di `pasang/compose.yaml`.
Setelah diganti, jalankan `sudo kaswar perbarui`.

## Aplikasi Kaswar Notif

GitHub membuat APK mentahnya tiap ada perubahan di `main`. Di VPS jalankan `sudo kaswar notif`, lalu APK resminya ada di
`https://kaswar.my.id/unduh/kaswar-notif.apk`. Ulangi perintah itu kalau aplikasinya berubah.

**Kuncinya harus sama selamanya.** Kalau berganti, HP yang sudah memasang harus menghapus aplikasinya dulu. Kunci itu dibuat sekali di
`/opt/kaswar/kunci`, dan salinannya yang dikunci `SANDI_CADANGAN` ada di `/opt/kaswar/cadangan/kunci-notif.enc`. Saat pindah VPS, taruh file itu di
folder yang sama sebelum menjalankan `sudo kaswar notif`.

Di Android 13 ke atas, izin baca notifikasi ditahan untuk aplikasi dari luar Play Store. Langkah membukanya tertulis di aplikasinya.
Indonesia juga termasuk negara yang mewajibkan verifikasi developer Google. Sebelum dijual luas, daftarkan nama paket `id.my.kaswar.notif` dan sidik jari
kuncinya, yang ditampilkan oleh `sudo kaswar notif`.

## Cadangan

Dibuat tiap 15 menit, dikunci sandi, dan langsung dicoba dibuka. Yang disimpan di VPS: semua dari 2 jam terakhir, satu per jam selama 24 jam, dan satu per hari selama 14 hari.
Kalau disk terisi 80%, yang paling lama dari 24 jam itu dibuang lebih dulu supaya databasenya tidak berhenti.

**Selama `CADANGAN_...` di `.env` masih kosong, cadangannya hanya ada di VPS itu.** Kalau VPS-nya hilang, cadangannya ikut hilang. Isi sebelum ada
warung sungguhan. `PANTAU_CADANGAN` bisa diisi alamat dari healthchecks.io, supaya ada kabar kalau cadangan berhenti.

Pindah ke VPS baru: pasang seperti di atas, ganti `SANDI_CADANGAN` dengan yang lama, taruh file cadangan di `/opt/kaswar/cadangan`, lalu `sudo kaswar pulihkan FILE`.

## Yang sudah dicoba

Di komputer uji, dari server kosong: pemasangan, https, daftar warung, jualan, pemulihan ke database kosong (30 detik, data uji kecil),
kirim cadangan ke penyimpanan tiruan, dan pembaruan yang sengaja dirusak.
