-- Siapa yang menekan "Sudah dicek, uang masuk". Kosong kalau selesainya karena kabar dari Kaswar Notif.
alter table transaksi add column dicek_oleh uuid, add foreign key (warung_id, dicek_oleh) references kasir (warung_id, id);
-- Kolom ini baru sekarang dipakai untuk HP kasir. Yang sudah tersambung dihitung mulai hari ini.
update perangkat set terakhir = now() where jenis = 'kasir' and dicabut is null;
