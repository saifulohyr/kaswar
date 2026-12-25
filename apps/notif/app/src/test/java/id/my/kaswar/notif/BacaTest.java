package id.my.kaswar.notif;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** Kalimatnya karangan. Sebelum rilis, tambahkan tulisan notifikasi asli dari tiap aplikasi QRIS yang didukung. */
public class BacaTest {
    private static void uji(long harap, String judul, String isi) { assertEquals(judul + " | " + isi, harap, Baca.nominal(judul, isi)); }

    @Test public void uangMasuk() {
        uji(36000, "Pembayaran diterima", "Rp36.000 dari BUDI lewat QRIS");
        uji(36000, "Pembayaran QRIS berhasil diterima", "Kamu menerima Rp 36.000,00 dari Budi.");
        uji(5000, "Dana masuk", "IDR 5000 telah masuk");
        uji(1250000, "Transaksi baru", "Uang masuk Rp1.250.000. Saldo kamu Rp3.500.000");
        uji(36000, "Rp36.000 diterima", "Pembayaran Rp36.000 diterima dari Budi");
        uji(15000, "Pembayaran diterima", "Rp15,000.00 received");
        uji(20000, "Pembayaran berhasil", "Rp20.000 diterima. Biaya admin Rp140");
        uji(7500, "Uang masuk", "Rp\u00a07.500 dari Ani");
    }

    @Test public void selainItuDiabaikan() {
        uji(0, "Pembayaran berhasil", "Kamu membayar Rp36.000 ke Toko Jaya");
        uji(0, "Transfer keluar", "Rp50.000 ke Budi");
        uji(0, "Promo", "Cashback sampai Rp20.000, saldo masuk hari ini");
        uji(0, "Pembayaran gagal", "Rp36.000 tidak diterima");
        uji(0, "Menunggu pembayaran", "Rp36.000 belum diterima");
        uji(0, "Pencairan", "Dana Rp500.000 masuk ke rekening. Pencairan berhasil");
        uji(0, "Pembayaran diterima", "Buka aplikasi untuk melihat");
        uji(0, "2 pembayaran diterima", "Rp10.000 dari Ani, Rp12.000 dari Budi");
        uji(0, "Masuk ke akun", "Ada yang masuk ke akun kamu. Kode 123456");
        uji(0, "Diterima", "Rp999.999.999.999");
        uji(0, "", "");
    }
}
