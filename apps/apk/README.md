# Aplikasi Android Kaswar

Pembungkus (Trusted Web Activity) yang membuka `https://kaswar.my.id/app/` lewat Chrome. Isi, akun, dan datanya sama dengan di browser.
Yang mengunci tetap server: APK yang bocor hanya membuka layar masuk, dan warung yang terkunci tetap terkunci.

Tidak ada izin tambahan yang diminta. Kamera dan Bluetooth ditanyakan oleh Chrome, sama seperti di browser.

**Belum pernah dibangun atau dicoba di HP.** Pengaturannya ditulis tangan, jadi periksa lagi hasil perintah pertama di bawah.

## Kunci tanda tangan

Dibuat sekali oleh pemilik Kaswar, di komputernya sendiri. **Jangan ditaruh di repositori atau dikirim di chat.** Kalau kunci hilang atau berganti,
HP yang sudah memasang harus menghapus aplikasinya dulu. Simpan salinannya di dua tempat.

```sh
keytool -genkeypair -keystore kunci.keystore -alias kaswar -keyalg RSA -keysize 3072 -validity 12000
keytool -list -v -keystore kunci.keystore -alias kaswar   # salin baris SHA256
```

Tempel SHA256 itu (bentuknya `AB:CD:...`, bukan rahasia) di `apps/situs/public/.well-known/assetlinks.json`, lalu perbarui server.
Selama isinya belum benar, aplikasi tetap terbuka tapi bilah alamat Chrome ikut tampil.

## Membangun

Perlu Node.js, JDK 17, dan Android SDK. Bubblewrap menawarkan memasang dua yang terakhir.

```sh
cd apps/apk
npx @bubblewrap/cli update --skipVersionUpgrade   # membuat proyek Android dari twa-manifest.json
npx @bubblewrap/cli build                         # menanyakan sandi kunci
```

Hasilnya `app-release-signed.apk`. Taruh di server, lalu coba unduh dari Menu, Pasang Kaswar:

```sh
sudo install -m 644 app-release-signed.apk /opt/kaswar/unduh/kaswar.apk
```

## Versi baru

Perubahan di web langsung terlihat tanpa APK baru. APK hanya dibangun ulang kalau nama, ikon, atau pengaturan di `twa-manifest.json` berubah.
Naikkan `appVersionCode` satu angka dengan tangan (juga `appVersion` dan `appVersionName`), karena Android menolak angka yang sama atau lebih kecil.

## Sebelum dibagikan

- Verifikasi developer Android: daftarkan nama paket `id.my.kaswar.app` dan sidik jari kuncinya. Akunnya US$25, sekali bayar.
- Coba di HP sungguhan: masuk, kamera, QRIS, printer Bluetooth, dan memperbarui dari versi lama.
