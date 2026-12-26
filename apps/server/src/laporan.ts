import { type Laporan, RENTANG, ZONA } from '@kaswar/inti/skema';
import { dalamWarung } from './db.ts';
import type { Masuk } from './perangkat.ts';

// Tanpa tanggal berarti sekarang. Dengan tanggal, laporannya berakhir di hari itu.
const KINI = 'coalesce($2::timestamp, now() at time zone $1)';
// Tiap rentang punya awal dan daftar kotak grafiknya sendiri. Semuanya dihitung menurut jam setempat warung.
const KOTAK = {
  hari: { mundur: '1 day', awal: `date_trunc('day', ${KINI})`, kotak: `(extract(hour from t.lokal)::int / 3)`, label: () => ['00', '03', '06', '09', '12', '15', '18', '21'] },
  minggu: { mundur: '7 days', awal: `date_trunc('day', ${KINI}) - interval '6 days'`, kotak: `(t.lokal::date - (${KINI})::date + 6)`,
    label: (kini: Date) => Array.from({ length: 7 }, (_, i) => ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][(kini.getUTCDay() + 1 + i) % 7]!) },
  bulan: { mundur: '1 month', awal: `date_trunc('month', ${KINI})`, kotak: `least((extract(day from t.lokal)::int - 1) / 7, 3)`, label: () => ['1-7', '8-14', '15-21', '22+'] },
};

export const laporan = (m: Masuk, rentang: (typeof RENTANG)[number], zona: (typeof ZONA)[number], tanggal: string | null = null) => dalamWarung(m.warung_id, async k => {
  const { awal, kotak, label, mundur } = KOTAK[rentang], sejak = `(${awal}) at time zone $1`, saat = `waktu >= ${sejak} and waktu < (date_trunc('day', ${KINI}) + interval '1 day') at time zone $1`, isi = [zona, tanggal];
  // Pembandingnya berhenti di jam yang sama, supaya setengah hari ini tidak dibandingkan dengan kemarin sehari penuh.
  const ujung = `(${KINI} + case when $2::timestamp is null then interval '0' else interval '1 day' end)`, dulu = `waktu >= (${awal} - interval '${mundur}') at time zone $1 and waktu < (${ujung} - interval '${mundur}') at time zone $1`;
  // Satu sambungan database mengerjakan satu perintah, jadi berurutan.
  const jumlah = (await k.query<Pick<Laporan, 'omzet' | 'transaksi' | 'laba' | 'tanpa_beli' | 'masuk_tunai' | 'masuk_qris' | 'dulu_omzet' | 'dulu_masuk'> & { hari: string; p_jumlah: number; p_omzet: number; p_laba: number }>(
    `with t as (select * from transaksi where status = 'selesai' and ${saat}),
       d as (select cara, total from transaksi where status = 'selesai' and ${dulu}),
       i as (select i.* from t join transaksi_barang i on i.warung_id = t.warung_id and i.transaksi_id = t.id),
       p as (select p.* from t join pulsa p on p.warung_id = t.warung_id and p.transaksi_id = t.id)
     select (select coalesce(sum(total), 0)::bigint from t) omzet, (select count(*) from t) transaksi,
       (select coalesce(sum(round(harga * jumlah) - round(harga_beli * jumlah)), 0)::bigint from i where harga_beli is not null) + (select coalesce(sum(harga - modal), 0)::bigint from p) laba,
       (select count(*) from p) p_jumlah, (select coalesce(sum(harga), 0)::bigint from p) p_omzet, (select coalesce(sum(harga - modal), 0)::bigint from p) p_laba,
       (select count(distinct barang_id) from i where harga_beli is null) tanpa_beli,
       (select coalesce(sum(total), 0)::bigint from t where cara = 'tunai') + (select coalesce(sum(jumlah), 0)::bigint from bayar_kasbon where cara = 'tunai' and ${saat}) masuk_tunai,
       (select coalesce(sum(total), 0)::bigint from t where cara = 'qris') + (select coalesce(sum(jumlah), 0)::bigint from bayar_kasbon where cara = 'qris' and ${saat}) masuk_qris,
       (select coalesce(sum(total), 0)::bigint from d) dulu_omzet,
       (select coalesce(sum(total), 0)::bigint from d where cara <> 'kasbon') + (select coalesce(sum(jumlah), 0)::bigint from bayar_kasbon where ${dulu}) dulu_masuk,
       (${KINI})::date::text hari`, isi)).rows[0]!;
  const grafik = (await k.query<{ kotak: number; jumlah: number }>(
    `select ${kotak} kotak, sum(t.total)::bigint jumlah from (select total, waktu at time zone $1 lokal from transaksi where status = 'selesai' and ${saat}) t group by 1`, isi)).rows;
  const laris = (await k.query<Laporan['laris'][number]>(
    `select b.id, b.nama, b.gambar, b.satuan, sum(i.jumlah) jumlah from transaksi t join transaksi_barang i on i.warung_id = t.warung_id and i.transaksi_id = t.id join barang b on b.id = i.barang_id
      where t.status = 'selesai' and ${saat.replaceAll('waktu', 't.waktu')} group by b.id order by 5 desc, b.nama limit 10`, isi)).rows;
  // Yang laku 14 hari ini disisihkan dulu, supaya catatan bertahun-tahun tidak dibaca tiap laporan dibuka.
  const sepi = (await k.query<Laporan['sepi'][number]>(
    `select b.id, b.nama, x.terakhir from barang b left join lateral (select max(t.waktu) terakhir from transaksi_barang i join transaksi t on t.warung_id = i.warung_id and t.id = i.transaksi_id where i.warung_id = b.warung_id and i.barang_id = b.id and t.status = 'selesai') x on true
      where b.dihapus is null and b.stok > 0 and b.id not in (select i.barang_id from transaksi t join transaksi_barang i on i.warung_id = t.warung_id and i.transaksi_id = t.id where t.status = 'selesai' and t.waktu >= now() - interval '14 days') order by x.terakhir nulls first, b.nama limit 5`)).rows;
  const { hari, p_jumlah, p_omzet, p_laba, ...angka } = jumlah;
  return { ...angka, pulsa: { jumlah: p_jumlah, omzet: p_omzet, laba: p_laba }, grafik: label(new Date(hari)).map((l, i) => ({ label: l, jumlah: grafik.find(g => g.kotak === i)?.jumlah ?? 0 })), laris, sepi } satisfies Laporan;
});
