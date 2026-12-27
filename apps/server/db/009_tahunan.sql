-- Aktivasi berlaku setahun. `aktif_pada` tetap berarti pernah bayar, `aktif_sampai` yang membuka kuncinya.
alter table warung add column aktif_sampai timestamptz;

-- Yang sudah aktif sebelum harganya per tahun tidak dikunci mendadak: setahun penuh sejak migrasi ini, bukan sejak dulu bayar.
update warung set aktif_sampai = now() + interval '1 year' where aktif_pada is not null;

create or replace function warung_terbuka(w uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select coalesce(aktif_sampai > now(), false) or now() < mulai_gratis + interval '30 days'
                   from warung where id = w), false)
$$;
