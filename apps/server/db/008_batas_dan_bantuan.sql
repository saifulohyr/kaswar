-- Nama barang di katalog bersama baru dipakai warung lain kalau diusulkan warung yang sudah bayar, atau sama di 3 warung.
-- Jadi satu akun iseng tidak bisa memberi nama ngawur untuk semua orang.
create table usulan_katalog (
  kode text not null,
  warung_id uuid not null references warung,
  nama text not null,
  satuan text not null,
  primary key (kode, warung_id)
);
create index on usulan_katalog (warung_id);
create function usulkan_katalog(k text, n text, s text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare w uuid := nullif(current_setting('app.warung', true), '')::uuid;
begin
  insert into usulan_katalog values (k, w, n, s) on conflict (kode, warung_id) do update set nama = excluded.nama, satuan = excluded.satuan;
  insert into katalog_barang (kode, nama, satuan) select k, n, s
    where exists (select 1 from warung where id = w and aktif_pada is not null) or (select count(*) from usulan_katalog where kode = k and lower(nama) = lower(n)) >= 3
    on conflict do nothing;
end $$;

-- Bayar kedua untuk warung yang sudah aktif. `dikembalikan` diisi lewat: kaswar admin dobel KODE
alter table pembayaran add column dobel boolean not null default false, add column dikembalikan timestamptz;
-- Bukti bayar tetap disimpan setelah warungnya dihapus, tapi tidak lagi menunjuk ke siapa pun.
alter table pembayaran alter column warung_id drop not null;

alter table undangan drop constraint undangan_jenis_check, add constraint undangan_jenis_check check (jenis in ('kasir', 'notif', 'salinan'));

-- Foto barang yang dihapus ikut dibuang.
grant delete on foto_barang to kaswar_app;
