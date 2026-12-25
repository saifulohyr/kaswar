package id.my.kaswar.notif;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Dipanggil Android tiap ada notifikasi. Yang dibaca hanya dari aplikasi yang dipilih pemilik. */
public final class Pendengar extends NotificationListenerService {
    @Override public void onListenerConnected() {
        // Yang muncul saat layanan ini sempat mati ikut dibaca. Id-nya sama, jadi server tidak menghitungnya dua kali.
        StatusBarNotification[] ada = getActiveNotifications();
        if (ada != null) for (StatusBarNotification n : ada) onNotificationPosted(n);
    }

    @Override public void onNotificationPosted(StatusBarNotification s) {
        Simpan simpan = new Simpan(this);
        Notification n = s.getNotification();
        if (!simpan.tersambung() || !simpan.aplikasi().contains(s.getPackageName()) || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle x = n.extras;
        CharSequence judul = x.getCharSequence(Notification.EXTRA_TITLE, ""), panjang = x.getCharSequence(Notification.EXTRA_BIG_TEXT), isi = panjang != null ? panjang : x.getCharSequence(Notification.EXTRA_TEXT, "");
        long jumlah = Baca.nominal(judul.toString(), isi.toString());
        if (jumlah == 0) return;
        long waktu = n.when > 0 ? Math.min(n.when, s.getPostTime()) : s.getPostTime();
        // Notifikasi yang sama menghasilkan id yang sama. Tulisannya hanya dipakai untuk membuat id, tidak dikirim.
        UUID id = UUID.nameUUIDFromBytes((simpan.kunci() + s.getKey() + waktu + judul + isi).getBytes(StandardCharsets.UTF_8));
        simpan.tambahAntre("{\"id\":\"" + id + "\",\"jumlah\":" + jumlah + ",\"waktu\":" + waktu + "}");
        Pengirim.kirimSekarang(this);
    }
}
