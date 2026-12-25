import { createHash, randomBytes } from 'node:crypto';
import type { Status } from '@kaswar/inti/skema';
import { db } from './db.ts';

const hash = (kunci: string) => createHash('sha256').update(kunci).digest();

export type Masuk = Status & { warung_id: string; kasir_id: string };

/** Siapa pemegang kunci ini, dan apakah warungnya terbuka. Dihitung ulang di setiap permintaan. */
export async function cariPerangkat(kunci: string): Promise<Masuk | undefined> {
  const { rows } = await db.query<Masuk>(
    `select p.warung_id, k.id kasir_id, k.nama orang, k.peran, w.nama warung, warung_terbuka(w.id) terbuka
       from perangkat p join warung w on w.id = p.warung_id join kasir k on k.id = p.kasir_id and k.aktif
      where p.kunci_hash = $1 and p.jenis = 'kasir' and p.dicabut is null`, [hash(kunci)]);
  return rows[0];
}

export async function buatPerangkat(warung: string, kasir: string) {
  const kunci = randomBytes(32).toString('base64url');
  await db.query(`insert into perangkat (warung_id, kasir_id, jenis, kunci_hash) values ($1, $2, 'kasir', $3)`, [warung, kasir, hash(kunci)]);
  return kunci;
}
