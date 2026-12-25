import type { Setoran, Shift } from '@kaswar/inti/skema';
import type { PoolClient } from 'pg';
import { dalamWarung } from './db.ts';
import { Tolak } from './galat.ts';
import type { Masuk } from './perangkat.ts';

/** Shift yang sedang berjalan. Ditahan sampai catatannya tersimpan, supaya tidak ada uang yang masuk setelah lacinya dihitung. */
export async function shiftSekarang(k: PoolClient) {
  const s = (await k.query<{ id: string }>('select id from shift where ditutup is null for share')).rows[0];
  if (!s) throw new Tolak(409, 'belum_shift', 'Buka shift dulu, supaya uang di laci bisa dicocokkan.');
  return s.id;
}

const HITUNG = `select s.id, k.nama kasir, s.dibuka, s.uang_awal, h.*, s.uang_awal + h.tunai + h.kasbon - h.batal - h.keluar seharusnya
  from shift s join kasir k on k.id = s.kasir_id, lateral (select
    (select coalesce(sum(total), 0)::bigint from transaksi where shift_id = s.id and cara = 'tunai') tunai,
    (select coalesce(sum(total), 0)::bigint from transaksi where batal_shift_id = s.id) batal,
    (select coalesce(sum(jumlah), 0)::bigint from bayar_kasbon where shift_id = s.id and cara = 'tunai') kasbon,
    (select coalesce(sum(jumlah), 0)::bigint from kas_keluar where shift_id = s.id) keluar,
    (select coalesce(sum(total), 0)::bigint from transaksi where shift_id = s.id and cara = 'qris' and status = 'selesai')
      + (select coalesce(sum(jumlah), 0)::bigint from bayar_kasbon where shift_id = s.id and cara = 'qris') qris) h
  where s.ditutup is null`;

const sekarang = async (k: PoolClient): Promise<Shift | null> => {
  const s = (await k.query<Omit<Shift, 'daftar_keluar'>>(HITUNG)).rows[0];
  if (!s) return null;
  const { rows } = await k.query<Shift['daftar_keluar'][number]>('select x.id, x.untuk, x.jumlah, x.waktu, k.nama kasir from kas_keluar x join kasir k on k.id = x.kasir_id where x.shift_id = $1 order by x.waktu desc', [s.id]);
  return { ...s, daftar_keluar: rows };
};
export const lihat = (m: Masuk) => dalamWarung(m.warung_id, sekarang);

/** Kalau orang lain sudah membukanya lebih dulu, yang dipakai shift itu. */
export const buka = (m: Masuk, d: { id: string; uang_awal: number }) => dalamWarung(m.warung_id, async k => {
  await k.query('insert into shift (id, warung_id, kasir_id, uang_awal) values ($1, $2, $3, $4) on conflict do nothing', [d.id, m.warung_id, m.kasir_id, d.uang_awal]);
  return sekarang(k);
});

const SETORAN = 'select s.id, k.nama kasir, s.dibuka, s.ditutup, s.seharusnya, s.uang_akhir from shift s join kasir k on k.id = s.kasir_id';
export const tutup = (m: Masuk, d: { id: string; uang_akhir: number }) => dalamWarung(m.warung_id, async k => {
  // Menunggu jualan yang sedang disimpan, baru dihitung.
  const { rowCount } = await k.query('select 1 from shift where id = $1 and ditutup is null for update', [d.id]);
  if (rowCount) await k.query('update shift set ditutup = now(), uang_akhir = $2, seharusnya = $3 where id = $1', [d.id, d.uang_akhir, (await sekarang(k))!.seharusnya]);
  const s = (await k.query<Setoran>(`${SETORAN} where s.id = $1`, [d.id])).rows[0];
  if (!s) throw new Tolak(404, 'tidak_ada', 'Shift ini tidak ditemukan.');
  return s;
});
export const setoran = (m: Masuk) => dalamWarung(m.warung_id, async k => (await k.query<Setoran>(`${SETORAN} where s.ditutup is not null order by s.ditutup desc limit 60`)).rows);

export const kasKeluar = (m: Masuk, d: { id: string; jumlah: number; untuk: string }) => dalamWarung(m.warung_id, async k =>
  k.query('insert into kas_keluar (id, warung_id, shift_id, kasir_id, jumlah, untuk) values ($1, $2, $3, $4, $5, $6) on conflict do nothing', [d.id, m.warung_id, await shiftSekarang(k), m.kasir_id, d.jumlah, d.untuk]));
