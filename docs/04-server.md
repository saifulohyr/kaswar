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
| `sudo kaswar admin wa KODE NOMOR` | Menerima kode masuk selama WhatsApp belum tersambung |
| `sudo kaswar admin aktifkan NOMOR` | Mengaktifkan warung yang dibayar langsung |
| `sudo kaswar cadangkan` | Membuat cadangan sekarang juga |
| `sudo kaswar pulihkan FILE` | Mengganti semua data dengan isi cadangan |
| `sudo kaswar log` | Melihat catatan kesalahan |

## Cadangan

Dibuat tiap 15 menit, dikunci sandi, dan langsung dicoba dibuka. Yang disimpan di VPS: semua dari 24 jam terakhir dan satu per hari selama 14 hari.

**Selama `CADANGAN_...` di `.env` masih kosong, cadangannya hanya ada di VPS itu.** Kalau VPS-nya hilang, cadangannya ikut hilang. Isi sebelum ada
warung sungguhan. `PANTAU_CADANGAN` bisa diisi alamat dari healthchecks.io, supaya ada kabar kalau cadangan berhenti.

Pindah ke VPS baru: pasang seperti di atas, ganti `SANDI_CADANGAN` dengan yang lama, taruh file cadangan di `/opt/kaswar/cadangan`, lalu `sudo kaswar pulihkan FILE`.

## Yang sudah dicoba

Di komputer uji, dari server kosong: pemasangan, https, daftar warung, jualan, pemulihan ke database kosong (30 detik, data uji kecil),
kirim cadangan ke penyimpanan tiruan, dan pembaruan yang sengaja dirusak.
