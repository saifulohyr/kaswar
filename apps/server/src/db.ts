import pg from 'pg';

pg.types.setTypeParser(20, Number);   // bigint: rupiah, jauh di bawah batas aman 2^53
pg.types.setTypeParser(1700, Number); // numeric: jumlah barang, paling banyak 3 angka di belakang koma

const alamat = process.env.DATABASE_URL;
if (!alamat) throw new Error('DATABASE_URL belum diisi. Salin .env.contoh menjadi .env lalu isi alamat databasenya.');

export const db = new pg.Pool({ connectionString: alamat, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 15_000 });
// Neon memutus sambungan saat tertidur. Tanpa ini server ikut mati.
db.on('error', e => console.error('sambungan database putus:', e.message));

/**
 * Semua data warung lewat sini. Di dalamnya database hanya memperlihatkan data warung itu, dan kosong kalau
 * warungnya terkunci (lihat bagian bawah 001_awal.sql).
 */
export async function dalamWarung<T>(warung: string, kerja: (k: pg.PoolClient) => Promise<T>): Promise<T> {
  if (!/^[0-9a-f-]{36}$/.test(warung)) throw new Error('id warung tidak sah');
  const k = await db.connect();
  try {
    await k.query(`begin; set local role kaswar_app; set local app.warung = '${warung}'`);
    const hasil = await kerja(k);
    await k.query('commit');
    k.release();
    return hasil;
  } catch (e) {
    await k.query('rollback').then(() => k.release(), putus => k.release(putus));
    throw e;
  }
}

/** Untuk akun dan pembayaran, yang memang di luar data warung. */
export async function transaksiPusat<T>(kerja: (k: pg.PoolClient) => Promise<T>): Promise<T> {
  const k = await db.connect();
  try {
    await k.query('begin');
    const hasil = await kerja(k);
    await k.query('commit');
    k.release();
    return hasil;
  } catch (e) {
    await k.query('rollback').then(() => k.release(), putus => k.release(putus));
    throw e;
  }
}
