import type { AturSaldo, Pulsa } from '@kaswar/inti/skema';
import { dalamWarung } from './db.ts';
import { Tolak } from './galat.ts';
import type { Masuk } from './perangkat.ts';

export const lihat = (m: Masuk) => dalamWarung(m.warung_id, async k => {
  const s = (await k.query<{ saldo: number; batas: number }>('select saldo, batas from saldo_pulsa')).rows[0];
  // Yang paling sering dijual sebulan ini, dengan harga yang terakhir dipakai.
  const sering = (await k.query<Pulsa['sering'][number]>(
    `select jenis, ket, (array_agg(p.harga order by t.waktu desc))[1] harga, (array_agg(p.modal order by t.waktu desc))[1] modal
       from pulsa p join transaksi t on t.warung_id = p.warung_id and t.id = p.transaksi_id
      where t.status <> 'batal' and t.waktu > now() - interval '30 days' and p.ket <> '' group by jenis, ket order by count(*) desc, max(t.waktu) desc limit 6`)).rows;
  const catatan = (await k.query<Pulsa['catatan'][number]>(
    'select i.id, i.waktu, i.jumlah, i.sebab, k.nama kasir from isi_saldo i join kasir k on k.id = i.kasir_id order by i.waktu desc limit 20')).rows;
  return { saldo: s?.saldo ?? null, batas: s?.batas ?? null, sering, catatan } satisfies Pulsa;
});

const catat = `insert into isi_saldo (id, warung_id, kasir_id, jumlah, sebab) values ($1, $2, $3, $4, $5) on conflict do nothing`;

/** Deposit baru saja diisi. */
export const isi = (m: Masuk, d: { id: string; jumlah: number }) => dalamWarung(m.warung_id, async k => {
  if (!(await k.query('select 1 from saldo_pulsa for update')).rowCount) throw new Tolak(409, 'belum_saldo', 'Pemilik belum mencatat saldo awalnya.');
  if ((await k.query(catat, [d.id, m.warung_id, m.kasir_id, d.jumlah, 'isi'])).rowCount) await k.query('update saldo_pulsa set saldo = saldo + $1', [d.jumlah]);
});

/** Disamakan dengan aplikasi langganan. Ditolak kalau saldonya bergerak sejak dilihat pemilik, supaya pulsa yang baru saja terjual tidak hilang dari hitungan. */
export const atur = (m: Masuk, d: AturSaldo) => dalamWarung(m.warung_id, async k => {
  const baru = (await k.query('insert into saldo_pulsa (warung_id, saldo, batas) values ($1, 0, $2) on conflict do nothing', [m.warung_id, d.batas])).rowCount;
  const { saldo } = (await k.query<{ saldo: number }>('select saldo from saldo_pulsa for update')).rows[0]!;
  if ((await k.query('select 1 from isi_saldo where id = $1', [d.id])).rowCount) return; // kiriman ulang
  if (!baru && saldo !== d.dari) throw new Tolak(409, 'saldo_berubah', 'Saldonya baru saja berubah. Lihat angka terbarunya, lalu simpan lagi.');
  await k.query('update saldo_pulsa set saldo = $1, batas = $2', [d.jadi, d.batas]);
  if (baru || saldo !== d.jadi) await k.query(catat, [d.id, m.warung_id, m.kasir_id, d.jadi - saldo, 'koreksi']);
});
