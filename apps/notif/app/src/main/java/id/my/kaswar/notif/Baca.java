package id.my.kaswar.notif;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Menebak nominal uang masuk dari tulisan notifikasi. Kalau ragu, hasilnya 0 dan tidak ada yang dikirim:
 * lebih baik kasir mengecek sendiri daripada transaksi dianggap lunas padahal belum.
 */
final class Baca {
    private static final Pattern MASUK = Pattern.compile("\\b(diterima|terima|menerima|masuk|dana masuk|pembayaran berhasil|dibayar oleh|received)\\b");
    private static final Pattern BUKAN = Pattern.compile("\\b(gagal|ditolak|dibatalkan|kedaluwarsa|kadaluarsa|menunggu|belum|kamu membayar|anda membayar|pembayaran ke|transfer ke|kirim ke|keluar|tarik|penarikan|"
        + "pencairan|dicairkan|refund|dikembalikan|promo|diskon|cashback|voucher|hadiah|tagihan|pinjaman|limit|otp|kode|masuk ke akun|login)\\b");
    private static final Pattern UANG = Pattern.compile("(?:\\brp|\\bidr)\\.?\\s*(\\d{1,3}(?:[.,]\\d{3})+|\\d+)(?:[.,]\\d{2})?(?![\\d.,]*\\d)");
    /** Angka lain yang sering ikut tertulis di notifikasi yang sama. */
    private static final Pattern LAIN = Pattern.compile("\\b(saldo|total hari ini|biaya|admin|mdr|fee|potongan|omzet)\\b[^.;\\n]{0,24}$");

    private Baca() {}

    static long nominal(String judul, String isi) {
        String s = (judul + "\n" + isi).toLowerCase().replace('\u00a0', ' ');
        if (!MASUK.matcher(s).find() || BUKAN.matcher(s).find()) return 0;
        long hasil = 0;
        Matcher m = UANG.matcher(s);
        while (m.find()) {
            if (LAIN.matcher(s.substring(0, m.start())).find()) continue;
            String angka = m.group(1).replaceAll("\\D", "");
            long n = angka.length() > 9 ? 0 : Long.parseLong(angka);
            if (n <= 0 || (hasil != 0 && hasil != n)) return 0; // dua nominal berbeda: tidak jelas yang mana
            hasil = n;
        }
        return hasil <= 100_000_000 ? hasil : 0;
    }
}
