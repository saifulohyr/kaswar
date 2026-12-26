package id.my.kaswar.notif;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.database.ContentObserver;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.IOException;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Satu layar: tersambung atau belum, izin notifikasi, dan aplikasi QRIS yang dibaca. */
public final class Utama extends Activity {
    private static final int TINTA = Color.rgb(27, 13, 12), REDUP = Color.rgb(107, 88, 84), PASIR = Color.rgb(246, 242, 239);
    private Simpan simpan;
    private LinearLayout layar;
    /** Android kadang baru mencatat izinnya setelah layar ini terbuka lagi, jadi ditunggu, bukan dicek sekali. */
    private final ContentObserver izin = new ContentObserver(new Handler(Looper.getMainLooper())) { @Override public void onChange(boolean sendiri) { gambar(); } };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        simpan = new Simpan(this);
        layar = new LinearLayout(this);
        layar.setOrientation(LinearLayout.VERTICAL);
        ScrollView gulir = new ScrollView(this);
        gulir.addView(layar);
        gulir.setOnApplyWindowInsetsListener((v, i) -> { layar.setPadding(dp(20), dp(24) + i.getSystemWindowInsetTop(), dp(20), dp(24) + i.getSystemWindowInsetBottom()); return i; });
        setContentView(gulir);
        if (b == null) terima(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); terima(i); }
    @Override protected void onResume() { super.onResume(); getContentResolver().registerContentObserver(Settings.Secure.getUriFor("enabled_notification_listeners"), false, izin); if (simpan.tersambung()) { Pengirim.pasang(this); Pengirim.kirimSekarang(this); } gambar(); }
    @Override protected void onPause() { getContentResolver().unregisterContentObserver(izin); super.onPause(); }

    /** Tautan dari halaman Kaswar. Alamat servernya diperlihatkan dulu, supaya tautan palsu ketahuan. */
    private void terima(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"kaswarnotif".equals(u.getScheme())) return;
        i.setData(null);
        String server = u.getQueryParameter("server"), kunci = u.getQueryParameter("kunci");
        Uri s = server == null ? null : Uri.parse(server);
        if (s == null || !"https".equals(s.getScheme()) || s.getHost() == null || s.getUserInfo() != null || kunci == null || !kunci.matches("[\\w-]{20,100}")) { pesan("Tautannya tidak dikenali. Buat lagi dari Kaswar."); return; }
        String alamat = "https://" + s.getHost() + (s.getPort() > 0 ? ":" + s.getPort() : "");
        new AlertDialog.Builder(this).setTitle("Sambungkan ke " + s.getHost() + "?").setMessage("Nominal dan jam uang masuk di HP ini akan dikirim ke alamat itu. Pastikan alamatnya sama dengan yang kamu pakai untuk membuka Kaswar.")
            .setNegativeButton("Batal", null).setPositiveButton("Sambungkan", (d, w) -> sambung(alamat, kunci)).show();
    }
    private void sambung(String alamat, String kunci) {
        new Thread(() -> {
            String hasil;
            try {
                StringBuilder isi = new StringBuilder();
                int kode = Pengirim.minta(alamat + "/api/notif/sambung", null, "{\"kunci\":\"" + kunci + "\"}", isi);
                Matcher m = Pattern.compile("\"kunci\":\"([\\w-]+)\"").matcher(isi);
                if (kode < 300 && m.find()) { simpan.sambung(alamat, m.group(1)); Pengirim.pasang(this); hasil = "Tersambung. Lanjutkan dua langkah berikutnya."; }
                else hasil = "Kodenya sudah dipakai atau sudah lewat 15 menit. Buat lagi dari Kaswar.";
            } catch (IOException e) { hasil = "Tidak bisa menghubungi server. Cek internet, lalu buka tautannya lagi."; }
            String t = hasil;
            runOnUiThread(() -> { if (isDestroyed()) return; gambar(); pesan(t); });
        }).start();
    }

    private boolean diizinkan() {
        String s = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(getPackageName() + "/");
    }

    private void gambar() {
        layar.removeAllViews();
        Set<String> pilihan = simpan.aplikasi();
        boolean siap = simpan.tersambung() && diizinkan() && !pilihan.isEmpty();
        tulis("Kaswar Notif", 28, TINTA, true, 0);
        tulis(siap ? "Aktif. Biarkan aplikasi ini terpasang, tidak perlu dibuka lagi." : "Selesaikan tiga langkah ini supaya kasir tahu saat uang masuk.", 16, REDUP, false, 6);
        if (!simpan.kabar().isEmpty()) tulis(simpan.kabar(), 15, Color.rgb(176, 31, 24), true, 12);

        tulis("1. Sambungkan", 20, TINTA, true, 28);
        tulis(simpan.tersambung() ? "Tersambung ke " + Uri.parse(simpan.server()).getHost() : "Di Kaswar, buka Menu, Notifikasi uang masuk, lalu scan kodenya pakai kamera HP ini.", 16, REDUP, false, 4);

        tulis("2. Izinkan membaca notifikasi", 20, TINTA, true, 28);
        tulis(diizinkan() ? "Sudah diizinkan" : "Android memberi peringatan karena izinnya luas. Yang dikirim aplikasi ini hanya nominal dan jam uang masuk.", 16, REDUP, false, 4);
        if (!diizinkan()) {
            tombol("Buka pengaturan", true, v -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)));
            if (Build.VERSION.SDK_INT >= 33) { // Android menahan izin ini untuk aplikasi dari luar Play Store, dan menunya baru ada setelah sekali ditolak
                tulis("Muncul tulisan setelan terbatas? Buka Info aplikasi, tekan titik tiga di kanan atas, pilih Izinkan setelan terbatas. Lalu buka pengaturan sekali lagi.", 16, REDUP, false, 18);
                tombol("Info aplikasi", false, v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))));
            }
        }

        tulis("3. Pilih aplikasi QRIS-mu", 20, TINTA, true, 28);
        tulis("Centang aplikasi QRIS atau bank saja, jangan aplikasi chat. Yang tidak dicentang tidak dibaca.", 16, REDUP, false, 4);
        List<ResolveInfo> daftar = getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
        daftar.sort(Comparator.comparing((ResolveInfo r) -> !pilihan.contains(r.activityInfo.packageName)).thenComparing(r -> r.loadLabel(getPackageManager()).toString().toLowerCase()));
        String lalu = getPackageName();
        for (ResolveInfo r : daftar) {
            String paket = r.activityInfo.packageName;
            if (paket.equals(getPackageName()) || paket.equals(lalu)) continue;
            lalu = paket;
            CheckBox c = new CheckBox(this);
            c.setText(r.loadLabel(getPackageManager()));
            c.setTextSize(17);
            c.setTextColor(TINTA);
            c.setMinHeight(dp(52));
            c.setChecked(pilihan.contains(paket));
            c.setOnCheckedChangeListener((v, ya) -> simpan.pilih(paket, ya));
            layar.addView(c);
        }
    }
    private void tulis(String t, int besar, int warna, boolean tebal, int atas) {
        TextView v = new TextView(this);
        v.setText(t); v.setTextSize(besar); v.setTextColor(warna); v.setPadding(0, dp(atas), 0, 0);
        if (tebal) v.setTypeface(Typeface.DEFAULT_BOLD);
        layar.addView(v);
    }
    private void tombol(String t, boolean utama, View.OnClickListener f) {
        TextView v = new TextView(this);
        GradientDrawable g = new GradientDrawable();
        g.setColor(utama ? TINTA : PASIR); g.setCornerRadius(dp(19));
        v.setText(t); v.setTextSize(17); v.setTypeface(Typeface.DEFAULT_BOLD); v.setTextColor(utama ? Color.WHITE : TINTA); v.setGravity(android.view.Gravity.CENTER); v.setBackground(g); v.setOnClickListener(f); v.setFocusable(true);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(56));
        p.topMargin = dp(14);
        layar.addView(v, p);
    }
    private void pesan(String t) { new AlertDialog.Builder(this).setMessage(t).setPositiveButton("Oke", null).show(); }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
}
