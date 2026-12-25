import { type Laporan, RENTANG, ZONA } from '@kaswar/inti/skema';
import { dalamWarung } from './db.ts';
import type { Masuk } from './perangkat.ts';

// Tiap rentang punya awal dan daftar kotak grafiknya sendiri. Semuanya dihitung menurut jam setempat warung.
const KOTAK = {
  hari: { awal: `date_trunc('day', now() at time zone $1)`, kotak: `(extract(hour from t.lokal)::int / 3)`, label: () => ['00', '03', '06', '09', '12', '15', '18', '21'] },
  minggu: { awal: `date_trunc('day', now() at time zone $1) - interval '6 days'`, kotak: `(t.lokal::date - (now() at time zone $1)::date + 6)`,
    label: (kini: Date) => Array.from({ length: 7 }, (_, i) => ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][(kini.getUTCDay() + 1 + i) % 7]!) },
  bulan: { awal: `date_trunc('month', now() at time zone $1)`, kotak: `least((extract(day from t.lokal)::int - 1) / 7, 3)`, label: () => ['1-7', '8-14', '15-21', '22+'] },
};

export const laporan = (m: Masuk, rentang: (typeof RENTANG)[number], zona: (typeof ZONA)[number]) => dalamWarung(m.warung_id, async k => {
  const { awal, kotak, label } = KOTAK[rentang], sejak = `(${awal}) at time zone $1`;
  // Satu sambungan database mengerjakan satu perintah, jadi berurutan.
  const jumlah = (await k.query<Pick<Laporan, 'omzet' | 'transaksi' | 'laba' | 'tanpa_beli' | 'masuk_tunai' | 'masuk_qris'> & { hari: string }>(
    `with t as (select * from transaksi where status = 'selesai' and waktu >= ${sejak}),
       i as (select i.* from t join transaksi_barang i on i.warung_id = t.warung_id and i.transaksi_id = t.id)
     select (select coalesce(sum(total), 0)::bigint from t) omzet, (select count(*) from t) transaksi,
       (select coalesce(sum(round(harga * jumlah) - round(harga_beli * jumlah)), 0)::bigint from i where harga_beli is not null) laba,
       (select count(distinct barang_id) from i where harga_beli is null) tanpa_beli,
       (select coalesce(sum(total), 0)::bigint from t where cara = 'tunai') + (select coalesce(sum(jumlah), 0)::bigint from bayar_kasbon where cara = 'tunai' and waktu >= ${sejak}) masuk_tunai,
       (select coalesce(sum(total), 0)::bigint from t where cara = 'qris') + (select coalesce(sum(jumlah), 0)::bigint from bayar_kasbon where cara = 'qris' and waktu >= ${sejak}) masuk_qris,
       (now() at time zone $1)::date::text hari`, [zona])).rows[0]!;
  const grafik = (await k.query<{ kotak: number; jumlah: number }>(
    `select ${kotak} kotak, sum(t.total)::bigint jumlah from (select total, waktu at time zone $1 lokal from transaksi where status = 'selesai' and waktu >= ${sejak}) t group by 1`, [zona])).rows;
  const laris = (await k.query<Laporan['laris'][number]>(
    `select b.id, b.nama, b.gambar, b.satuan, sum(i.jumlah) jumlah from transaksi t join transaksi_barang i on i.warung_id = t.warung_id and i.transaksi_id = t.id join barang b on b.id = i.barang_id
      where t.status = 'selesai' and t.waktu >= ${sejak} group by b.id order by 5 desc, b.nama limit 10`, [zona])).rows;
  const sepi = (await k.query<Laporan['sepi'][number]>(
    `select b.id, b.nama, x.terakhir from barang b left join lateral (select max(t.waktu) terakhir from transaksi_barang i join transaksi t on t.warung_id = i.warung_id and t.id = i.transaksi_id where i.warung_id = b.warung_id and i.barang_id = b.id and t.status = 'selesai') x on true
      where b.dihapus is null and b.stok > 0 and coalesce(x.terakhir, '-infinity') < now() - interval '14 days' order by x.terakhir nulls first, b.nama limit 5`)).rows;
  const { hari, ...angka } = jumlah;
  return { ...angka, grafik: label(new Date(hari)).map((l, i) => ({ label: l, jumlah: grafik.find(g => g.kotak === i)?.jumlah ?? 0 })), laris, sepi } satisfies Laporan;
});
