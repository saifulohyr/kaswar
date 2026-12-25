package id.my.kaswar.notif;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Mengirim antrean ke server, dan memberi tanda hidup tiap 15 menit. */
public final class Pengirim extends JobService {
    private static final ExecutorService KERJA = Executors.newSingleThreadExecutor();
    private static final int BERKALA = 1, ULANG = 2;

    static void pasang(Context c) {
        jadwal(c).schedule(new JobInfo.Builder(BERKALA, nama(c)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(15 * 60_000L).setPersisted(true).build());
    }
    /** Langsung dikirim. Kalau gagal, Android mengulanginya begitu ada internet. */
    static void kirimSekarang(Context c) {
        Context app = c.getApplicationContext();
        KERJA.execute(() -> { if (!kosongkan(app)) ulangi(app); });
    }
    private static void ulangi(Context c) {
        jadwal(c).schedule(new JobInfo.Builder(ULANG, nama(c)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setBackoffCriteria(10_000, JobInfo.BACKOFF_POLICY_LINEAR).setPersisted(true).build());
    }
    private static JobScheduler jadwal(Context c) { return (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); }
    private static ComponentName nama(Context c) { return new ComponentName(c, Pengirim.class); }

    @Override public boolean onStartJob(JobParameters j) {
        KERJA.execute(() -> {
            boolean beres = kosongkan(this);
            if (beres && j.getJobId() == BERKALA) beres = kirim(new Simpan(this), "/api/notif/hidup", "");
            jobFinished(j, !beres && j.getJobId() == ULANG);
        });
        return true;
    }
    @Override public boolean onStopJob(JobParameters j) { return true; }

    /** Benar kalau tidak ada lagi yang perlu diulang. */
    private static boolean kosongkan(Context c) {
        Simpan s = new Simpan(c);
        for (String json : s.antre()) {
            if (!s.tersambung()) return true;
            if (!kirim(s, "/api/uang-masuk", json)) return false;
            s.hapusAntre(json);
        }
        return true;
    }

    private static boolean kirim(Simpan s, String alamat, String isi) {
        if (!s.tersambung()) return true;
        try {
            int kode = minta(s.server() + alamat, s.kunci(), isi, null);
            if (kode == 401) s.putus("Sambungan sudah diputus dari Kaswar. Sambungkan lagi dari Menu, Notifikasi uang masuk.");
            else if (kode == 402) s.kabar("Warungnya terkunci. Uang masuk tidak dikirim sampai diaktifkan.");
            else if (kode < 300) s.kabar("");
            return kode < 500 && kode != 429; // ditolak server: mengulang tidak ada gunanya
        } catch (IOException e) {
            s.kabar("Belum ada internet. Dikirim lagi nanti.");
            return false;
        }
    }

    /** Kode jawaban server. Isi jawabannya ditaruh di hasil, kalau diminta. */
    static int minta(String url, String kunci, String isi, StringBuilder hasil) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setRequestMethod("POST");
            h.setInstanceFollowRedirects(false); // supaya kuncinya tidak ikut terbawa ke alamat lain
            h.setConnectTimeout(15_000);
            h.setReadTimeout(15_000);
            h.setRequestProperty("Content-Type", "application/json");
            if (kunci != null) h.setRequestProperty("Authorization", "Bearer " + kunci);
            h.setDoOutput(true);
            try (OutputStream o = h.getOutputStream()) { o.write(isi.getBytes(StandardCharsets.UTF_8)); }
            int kode = h.getResponseCode();
            if (hasil != null && kode < 300) try (InputStream i = h.getInputStream()) {
                byte[] b = new byte[1024];
                for (int n; (n = i.read(b)) > 0;) hasil.append(new String(b, 0, n, StandardCharsets.UTF_8));
            }
            return kode;
        } finally { h.disconnect(); }
    }
}
