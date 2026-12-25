import type { BayarKasbon, CatatanKasbon, OrangBaru, Pengutang } from '@kaswar/inti/skema';
import type { PoolClient } from 'pg';
import { dalamWarung } from './db.ts';
import { Tolak } from './galat.ts';
import type { Masuk } from './perangkat.ts';
import { shiftSekarang } from './shift.ts';

export const daftar = (m: Masuk) => dalamWarung(m.warung_id, async k =>
  (await k.query<Pengutang>('select id, nama, wa, janji::text, utang from orang order by utang <= 0, janji nulls last, nama')).rows);

export const catatan = (m: Masuk, id: string) => dalamWarung(m.warung_id, async k => (await k.query<CatatanKasbon>(
  `select x.id, x.waktu, x.jenis, x.jumlah, k.nama kasir from (
     select id, waktu, case status when 'batal' then 'batal' else 'belanja' end jenis, total jumlah, kasir_id from transaksi where orang_id = $1
     union all select id, waktu, 'utang', jumlah, kasir_id from catat_kasbon where orang_id = $1
     union all select id, waktu, 'bayar', jumlah, kasir_id from bayar_kasbon where orang_id = $1) x
   join kasir k on k.id = x.kasir_id order by x.waktu desc limit 200`, [id])).rows);

const tambahUtang = async (k: PoolClient, m: Masuk, orang: string, d: { id: string; jumlah: number }) => {
  const { rowCount } = await k.query('insert into catat_kasbon (id, warung_id, orang_id, kasir_id, jumlah) values ($1, $2, $3, $4, $5) on conflict do nothing', [d.id, m.warung_id, orang, m.kasir_id, d.jumlah]);
  if (rowCount) await k.query('update orang set utang = utang + $2 where id = $1', [orang, d.jumlah]);
};
const harusAda = async (k: PoolClient, id: string) => {
  const o = (await k.query<{ utang: number }>('select utang from orang where id = $1 for update', [id])).rows[0];
  if (!o) throw new Tolak(404, 'tidak_ada', 'Orangnya tidak ditemukan.');
  return o;
};

export const tambah = (m: Masuk, d: OrangBaru) => dalamWarung(m.warung_id, async k => {
  // Nama kembar tetap ditolak. Yang dilewati hanya kiriman ulang dengan id yang sama.
  if (!(await k.query('select 1 from orang where id = $1', [d.id])).rowCount) await k.query('insert into orang (id, warung_id, nama, wa, janji) values ($1, $2, $3, $4, $5)', [d.id, m.warung_id, d.nama, d.wa, d.janji]);
  if (d.utang) await tambahUtang(k, m, d.id, d.utang);
});
export const ubah = (m: Masuk, id: string, d: { nama: string; wa: string | null; janji: string | null }) => dalamWarung(m.warung_id, async k => {
  await harusAda(k, id);
  await k.query('update orang set nama = $2, wa = $3, janji = $4 where id = $1', [id, d.nama, d.wa, d.janji]);
});
export const utang = (m: Masuk, id: string, d: { id: string; jumlah: number }) => dalamWarung(m.warung_id, async k => { await harusAda(k, id); await tambahUtang(k, m, id, d); });

export const bayar = (m: Masuk, id: string, d: BayarKasbon) => dalamWarung(m.warung_id, async k => {
  const shift = await shiftSekarang(k), o = await harusAda(k, id);
  const { rowCount } = await k.query('insert into bayar_kasbon (id, warung_id, orang_id, shift_id, kasir_id, jumlah, cara) values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing', [d.id, m.warung_id, id, shift, m.kasir_id, d.jumlah, d.cara]);
  if (!rowCount) return; // kiriman ulang
  if (d.jumlah > o.utang) throw new Tolak(409, 'kelebihan', 'Bayarannya lebih besar dari kasbonnya. Cek lagi jumlahnya.');
  // Janji lama selesai begitu lunas.
  await k.query('update orang set utang = utang - $2, janji = case when utang = $2 then null else janji end where id = $1', [id, d.jumlah]);
});
