-- Rancangan awal database Kaswar.
-- Uang: bilangan bulat rupiah. Jumlah barang: numeric, karena ada yang dijual kiloan.
-- Aplikasi masuk sebagai kaswar_app. Tiap transaksi database menyetel app.warung lebih dulu.

create table akun (
  id uuid primary key default gen_random_uuid(),
  wa text not null unique,
  dibuat timestamptz not null default now()
);

create table warung (
  id uuid primary key default gen_random_uuid(),
  akun_id uuid not null references akun,
  nama text not null,
  alamat text not null default '',
  mulai_gratis timestamptz,          -- kosong = cabang, harus bayar dulu
  aktif_pada timestamptz,            -- terisi = pernah bayar. Masa aktifnya ada di 009_tahunan.sql
  qris_isi text,
  qris_id text                       -- id merchant di dalam QRIS
);
-- Satu nomor WhatsApp hanya mendapat satu masa gratis.
create unique index satu_masa_gratis on warung (akun_id) where mulai_gratis is not null;
create index on warung (qris_id);

create function warung_terbuka(w uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select aktif_pada is not null or now() < mulai_gratis + interval '30 days'
                   from warung where id = w), false)
$$;

-- QRIS yang sudah dipakai warung lain ditolak, kecuali warung ini sudah bayar.
create function cek_qris() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.qris_id is not null and new.aktif_pada is null then
    perform pg_advisory_xact_lock(hashtext(new.qris_id));
    if exists (select 1 from warung where qris_id = new.qris_id and id <> new.id) then
      raise exception 'qris_sudah_dipakai' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger cek_qris before insert or update of qris_id on warung
  for each row execute function cek_qris();

create table verifikasi (
  kode_hash bytea primary key,
  wa text not null,
  habis timestamptz not null,
  cocok_pada timestamptz
);

create table pembayaran (
  order_id text primary key,
  warung_id uuid not null references warung,
  jumlah bigint not null check (jumlah > 0),
  status text not null default 'tunggu' check (status in ('tunggu', 'lunas', 'gagal')),
  dibuat timestamptz not null default now(),
  lunas_pada timestamptz
);
create index on pembayaran (warung_id);

create table katalog_barang (
  kode text primary key,
  nama text not null,
  satuan text not null
);

create table kasir (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid not null references warung,
  nama text not null,
  peran text not null check (peran in ('pemilik', 'kasir')),
  pin_hash text not null,
  salah int not null default 0,
  ditahan_sampai timestamptz,
  aktif boolean not null default true,
  unique (warung_id, id)
);

create table perangkat (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid not null references warung,
  kasir_id uuid,
  jenis text not null check (jenis in ('kasir', 'notif')),
  kunci_hash bytea not null unique,
  terakhir timestamptz not null default now(),
  dicabut timestamptz,
  foreign key (warung_id, kasir_id) references kasir (warung_id, id)
);
create index on perangkat (warung_id);

create table barang (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid not null references warung,
  nama text not null,
  kategori text not null default 'Lainnya',
  satuan text not null default 'pcs',
  kode text,
  harga bigint not null check (harga >= 0),
  harga_beli bigint check (harga_beli >= 0),
  stok numeric(12,3) not null default 0,   -- boleh minus, supaya jualan tidak tertahan
  batas_tipis numeric(12,3) not null default 0,
  gambar text,
  dihapus timestamptz,
  unique (warung_id, id)
);
create unique index satu_kode on barang (warung_id, kode) where kode is not null and dihapus is null;

-- Foto dipisah supaya daftar barang tetap ringan. Isinya sudah diperkecil di HP.
create table foto_barang (
  warung_id uuid not null,
  barang_id uuid not null,
  jenis text not null,
  isi bytea not null,
  primary key (warung_id, barang_id),
  foreign key (warung_id, barang_id) references barang (warung_id, id)
);

create table orang (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid not null references warung,
  nama text not null,
  wa text,
  janji date,
  utang bigint not null default 0,
  unique (warung_id, id)
);

create table shift (
  id uuid primary key default gen_random_uuid(),
  warung_id uuid not null references warung,
  kasir_id uuid not null,
  dibuka timestamptz not null default now(),
  uang_awal bigint not null check (uang_awal >= 0),
  ditutup timestamptz,
  uang_akhir bigint check (uang_akhir >= 0),
  unique (warung_id, id),
  foreign key (warung_id, kasir_id) references kasir (warung_id, id)
);
create unique index satu_shift_terbuka on shift (warung_id) where ditutup is null;

create table transaksi (
  id uuid not null,                  -- dibuat aplikasi saat keranjang dimulai, jadi kirim ulang tidak dobel
  warung_id uuid not null references warung,
  shift_id uuid not null,
  kasir_id uuid not null,
  waktu timestamptz not null default now(),
  cara text not null check (cara in ('tunai', 'qris', 'kasbon')),
  status text not null check (status in ('tunggu', 'selesai', 'batal')),
  total bigint not null check (total >= 0),
  diterima bigint,
  orang_id uuid,
  dibatalkan_oleh uuid,
  primary key (warung_id, id),
  check (cara <> 'kasbon' or orang_id is not null),
  check (cara <> 'tunai' or diterima >= total),
  check (status <> 'tunggu' or cara = 'qris'),
  foreign key (warung_id, shift_id) references shift (warung_id, id),
  foreign key (warung_id, kasir_id) references kasir (warung_id, id),
  foreign key (warung_id, orang_id) references orang (warung_id, id)
);
create index on transaksi (warung_id, waktu);
create index on transaksi (shift_id);
create index qris_tunggu on transaksi (warung_id, total) where status = 'tunggu';

create table transaksi_barang (
  warung_id uuid not null,
  transaksi_id uuid not null,
  barang_id uuid not null,
  nama text not null,                -- nama dan harga saat dijual, tidak ikut berubah
  jumlah numeric(12,3) not null check (jumlah > 0),
  harga bigint not null,
  harga_beli bigint,
  primary key (warung_id, transaksi_id, barang_id),
  foreign key (warung_id, transaksi_id) references transaksi (warung_id, id),
  foreign key (warung_id, barang_id) references barang (warung_id, id)
);

create table mutasi_stok (
  id uuid not null,
  primary key (warung_id, id),
  warung_id uuid not null references warung,
  barang_id uuid not null,
  kasir_id uuid,
  waktu timestamptz not null default now(),
  jumlah numeric(12,3) not null,
  sebab text not null check (sebab in ('masuk', 'koreksi')),  -- penjualan sudah tercatat di transaksi_barang
  foreign key (warung_id, barang_id) references barang (warung_id, id),
  foreign key (warung_id, kasir_id) references kasir (warung_id, id)
);
create index on mutasi_stok (warung_id, barang_id);

create table bayar_kasbon (
  id uuid not null,
  primary key (warung_id, id),
  warung_id uuid not null references warung,
  orang_id uuid not null,
  shift_id uuid not null,
  waktu timestamptz not null default now(),
  jumlah bigint not null check (jumlah > 0),
  cara text not null check (cara in ('tunai', 'qris')),
  foreign key (warung_id, orang_id) references orang (warung_id, id),
  foreign key (warung_id, shift_id) references shift (warung_id, id)
);
create index on bayar_kasbon (warung_id, orang_id);

create table kas_keluar (
  id uuid not null,
  primary key (warung_id, id),
  warung_id uuid not null references warung,
  shift_id uuid not null,
  waktu timestamptz not null default now(),
  jumlah bigint not null check (jumlah > 0),
  untuk text not null,
  foreign key (warung_id, shift_id) references shift (warung_id, id)
);
create index on kas_keluar (shift_id);

create table uang_masuk (
  id uuid not null,                  -- dibuat aplikasi Notif, jadi kirim ulang tidak dobel
  warung_id uuid not null references warung,
  waktu timestamptz not null default now(),
  jumlah bigint not null check (jumlah > 0),
  transaksi_id uuid,
  primary key (warung_id, id),
  unique (warung_id, transaksi_id),
  foreign key (warung_id, transaksi_id) references transaksi (warung_id, id)
);
create index on uang_masuk (warung_id, waktu);

-- Kunci kedua, di dalam database. Data hanya terlihat kalau milik warung ini DAN warungnya terbuka.
-- Jadi kalau ada alamat server yang lupa memeriksa, jawabannya tetap kosong.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'kaswar_app') then create role kaswar_app nologin; end if;
end $$;
grant kaswar_app to current_user;
grant usage on schema public to kaswar_app;
grant select, insert on katalog_barang to kaswar_app;
do $$ declare t text; begin
  foreach t in array array['kasir','barang','foto_barang','orang','shift','transaksi','transaksi_barang',
                           'mutasi_stok','bayar_kasbon','kas_keluar','uang_masuk'] loop
    execute format('grant select, insert, update on %I to kaswar_app', t);
    execute format('alter table %I enable row level security', t);
    execute format($p$create policy milik_warung on %I to kaswar_app using (
      warung_id = (select nullif(current_setting('app.warung', true), '')::uuid)
      and (select warung_terbuka(nullif(current_setting('app.warung', true), '')::uuid)))$p$, t);
  end loop;
end $$;
