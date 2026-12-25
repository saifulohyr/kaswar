-- Tahap 2: masuk lewat WhatsApp, PIN, undangan HP, dan pembayaran.

-- WhatsApp boleh menyembunyikan nomor. Id-nya (bsuid) tetap sama untuk orang yang sama, jadi keduanya disimpan.
alter table akun alter column wa drop not null, add column bsuid text unique, add check (num_nonnulls(wa, bsuid) > 0);

-- Pemilik mengirim kode ini ke nomor WhatsApp Kaswar. Tiketnya hanya ada di HP yang sedang masuk.
drop table verifikasi;
create table verifikasi (
  tiket_hash bytea primary key,
  kode text not null unique,
  habis timestamptz not null,
  wa text,
  bsuid text,
  cocok_pada timestamptz
);

-- Tautan sekali pakai dari pemilik untuk menyambungkan HP kasir.
create table undangan (
  kunci_hash bytea primary key,
  warung_id uuid not null references warung,
  habis timestamptz not null
);

create unique index nama_kasir on kasir (warung_id, lower(nama)) where aktif;
create unique index satu_pemilik on kasir (warung_id) where peran = 'pemilik' and aktif;

alter table pembayaran add column qr_isi text, add column habis timestamptz;
