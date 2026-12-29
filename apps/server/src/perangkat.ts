import { createHash, randomBytes } from 'node:crypto';
import type { Status } from '@kaswar/inti/skema';
import type { Pool, PoolClient } from 'pg';
import { db } from './db.ts';

export const kunciBaru = () => randomBytes(32).toString('base64url');
export const hash = (kunci: string) => createHash('sha256').update(kunci).digest();

export type Perangkat = Pick<Status, 'terbuka' | 'warung' | 'alamat' | 'orang' | 'peran'> & { qris_isi: string | null; pernah_bayar: boolean; id: string; warung_id: string; kasir_id: string | null };
/** Perangkat yang sudah ada orangnya. */
export type Masuk = Perangkat & { orang: string; peran: 'pemilik' | 'kasir'; kasir_id: string };

/** HP mana ini, siapa yang jaga, dan apakah warungnya terbuka. Dihitung ulang di setiap permintaan. HP yang 60 hari tidak dipakai harus masuk lagi. */
export async function cariPerangkat(kunci: string): Promise<Perangkat | undefined> {
  const { rows } = await db.query<Perangkat & { basi: boolean }>(
    `select p.terakhir < now() - interval '1 day' basi, p.id, p.warung_id, k.id kasir_id, k.nama orang, k.peran, w.nama warung, w.alamat, w.qris_isi, w.aktif_pada is not null pernah_bayar, warung_terbuka(w.id) terbuka
       from perangkat p join warung w on w.id = p.warung_id left join kasir k on k.id = p.kasir_id and k.aktif
      where p.kunci_hash = $1 and p.jenis = 'kasir' and p.dicabut is null and p.terakhir > now() - interval '60 days'`, [hash(kunci)]);
  if (!rows[0]) return;
  const { basi, ...p } = rows[0];
  if (basi) await db.query('update perangkat set terakhir = now() where id = $1', [p.id]); // cukup sehari sekali
  return p;
}

export async function buatPerangkat(warung: string, kasir: string | null, k: Pool | PoolClient = db) {
  const kunci = kunciBaru();
  await k.query(`insert into perangkat (warung_id, kasir_id, jenis, kunci_hash) values ($1, $2, 'kasir', $3)`, [warung, kasir, hash(kunci)]);
  return kunci;
}
export const gantiOrang = (id: string, kasir: string | null) => db.query('update perangkat set kasir_id = $2 where id = $1', [id, kasir]);
export const cabut = (kunci: string) => db.query('update perangkat set dicabut = now() where kunci_hash = $1 and dicabut is null', [hash(kunci)]);
/** HP yang sedang dipakai orang ini ikut putus. */
export const cabutKasir = (warung: string, kasir: string) => db.query('update perangkat set dicabut = now() where warung_id = $1 and kasir_id = $2 and dicabut is null', [warung, kasir]);
export const cabutLain = (p: Perangkat) => db.query(`update perangkat set dicabut = now() where warung_id = $1 and id <> $2 and jenis = 'kasir' and dicabut is null`, [p.warung_id, p.id]);