-- Tahap 3 dan 4: shift, kasbon, laporan, QRIS, dan notifikasi uang masuk.

-- Dikunci saat shift ditutup, jadi setoran lama tidak berubah oleh pembatalan sesudahnya.
alter table shift add column seharusnya bigint;

-- Tunai yang dibatalkan dikembalikan dari laci shift yang sedang berjalan, bukan dari shift saat terjual.
alter table transaksi add column batal_shift_id uuid, add foreign key (warung_id, batal_shift_id) references shift (warung_id, id);
create index on transaksi (batal_shift_id) where batal_shift_id is not null;

alter table kas_keluar add column kasir_id uuid not null, add foreign key (warung_id, kasir_id) references kasir (warung_id, id);
alter table bayar_kasbon add column kasir_id uuid not null, add foreign key (warung_id, kasir_id) references kasir (warung_id, id);
create index on bayar_kasbon (warung_id, waktu);

create unique index nama_orang on orang (warung_id, lower(nama));

-- Utang yang dicatat langsung, misalnya pindahan dari buku. Utang dari belanja sudah ada di transaksi.
create table catat_kasbon (
  id uuid not null,
  primary key (warung_id, id),
  warung_id uuid not null references warung,
  orang_id uuid not null,
  kasir_id uuid not null,
  waktu timestamptz not null default now(),
  jumlah bigint not null check (jumlah > 0),
  foreign key (warung_id, orang_id) references orang (warung_id, id),
  foreign key (warung_id, kasir_id) references kasir (warung_id, id)
);
create index on catat_kasbon (warung_id, orang_id);
create index on transaksi (warung_id, orang_id) where orang_id is not null;
grant select, insert, update on catat_kasbon to kaswar_app;
alter table catat_kasbon enable row level security;
create policy milik_warung on catat_kasbon to kaswar_app using (
  warung_id = (select nullif(current_setting('app.warung', true), '')::uuid)
  and (select warung_terbuka(nullif(current_setting('app.warung', true), '')::uuid)));

alter table undangan add column jenis text not null default 'kasir' check (jenis in ('kasir', 'notif'));

-- Untuk mencari barang yang lama tidak laku.
create index on transaksi_barang (warung_id, barang_id);
