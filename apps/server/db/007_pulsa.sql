-- Pulsa, paket data, token PLN, e-wallet, dan tagihan. Kaswar hanya mencatat: pulsanya dikirim kasir dari aplikasi langganan warung.
-- Dipisah dari transaksi_barang karena tidak punya stok, dan modalnya berbeda tiap kali.
create table pulsa (
  id uuid not null,                  -- dibuat aplikasi
  warung_id uuid not null references warung,
  primary key (warung_id, id),
  transaksi_id uuid not null,
  jenis text not null check (jenis in ('pulsa', 'data', 'token', 'ewallet', 'tagihan')),
  ket text not null,                 -- nominal atau nama paketnya, boleh ''
  nomor text,
  harga bigint not null check (harga > 0),
  modal bigint not null check (modal >= 0),
  foreign key (warung_id, transaksi_id) references transaksi (warung_id, id)
);
create index on pulsa (warung_id, transaksi_id);

-- Salinan saldo deposit di aplikasi langganan. Barisnya baru ada setelah pemilik mengisinya, jadi warung yang tidak mau memakainya tidak terganggu.
create table saldo_pulsa (
  warung_id uuid primary key references warung,
  saldo bigint not null,             -- boleh minus, supaya jualan tidak tertahan
  batas bigint not null check (batas >= 0)
);
create table isi_saldo (
  id uuid not null,
  warung_id uuid not null references warung,
  primary key (warung_id, id),
  kasir_id uuid not null,
  waktu timestamptz not null default now(),
  jumlah bigint not null,
  sebab text not null check (sebab in ('isi', 'koreksi')),  -- yang terpakai sudah tercatat di pulsa
  foreign key (warung_id, kasir_id) references kasir (warung_id, id)
);
create index on isi_saldo (warung_id, waktu);

do $$ declare t text; begin
  foreach t in array array['pulsa', 'saldo_pulsa', 'isi_saldo'] loop
    execute format('grant select, insert, update on %I to kaswar_app', t);
    execute format('alter table %I enable row level security', t);
    execute format($p$create policy milik_warung on %I to kaswar_app using (
      warung_id = (select nullif(current_setting('app.warung', true), '')::uuid)
      and (select warung_terbuka(nullif(current_setting('app.warung', true), '')::uuid)))$p$, t);
  end loop;
end $$;
