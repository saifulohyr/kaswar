package id.my.kaswar.notif;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;

/** Semua yang diingat aplikasi ini. Kunci HP disimpan di ruang pribadi aplikasi dan tidak ikut cadangan. */
final class Simpan {
    private final SharedPreferences p;

    Simpan(Context c) { p = c.getSharedPreferences("kaswar", Context.MODE_PRIVATE); }

    String server() { return p.getString("server", ""); }
    String kunci() { return p.getString("kunci", ""); }
    boolean tersambung() { return !kunci().isEmpty(); }
    void sambung(String server, String kunci) { p.edit().putString("server", server).putString("kunci", kunci).remove("antre").putString("kabar", "").apply(); }
    void putus(String sebab) { p.edit().remove("kunci").remove("antre").putString("kabar", sebab).apply(); }

    String kabar() { return p.getString("kabar", ""); }
    void kabar(String s) { p.edit().putString("kabar", s).apply(); }

    Set<String> aplikasi() { return new HashSet<>(p.getStringSet("aplikasi", new HashSet<>())); }
    void pilih(String paket, boolean ya) { Set<String> s = aplikasi(); if (ya) s.add(paket); else s.remove(paket); p.edit().putStringSet("aplikasi", s).apply(); }

    /** Yang belum terkirim, satu JSON per anggota. Disimpan dulu baru dikirim, jadi tidak hilang kalau HP mati. */
    Set<String> antre() { synchronized (Simpan.class) { return new HashSet<>(p.getStringSet("antre", new HashSet<>())); } }
    void tambahAntre(String json) { synchronized (Simpan.class) { Set<String> s = antre(); s.add(json); p.edit().putStringSet("antre", s).commit(); } }
    void hapusAntre(String json) { synchronized (Simpan.class) { Set<String> s = antre(); s.remove(json); p.edit().putStringSet("antre", s).commit(); } }
}
