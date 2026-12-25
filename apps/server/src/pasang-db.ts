// Menjalankan file db/*.sql yang belum pernah dijalankan, berurutan. Aman dijalankan berkali-kali.
import { readdir, readFile } from 'node:fs/promises';
import { db } from './db.ts';

const map = new URL('../db/', import.meta.url);

export async function pasangDb() {
  const k = await db.connect();
  try {
    await k.query('begin');
    await k.query('select pg_advisory_xact_lock(99000)'); // dua server menyala bersamaan bergantian di sini
    await k.query('create table if not exists perubahan (nama text primary key, waktu timestamptz not null default now())');
    for (const nama of (await readdir(map)).filter(n => n.endsWith('.sql')).sort()) {
      const { rowCount } = await k.query('insert into perubahan (nama) values ($1) on conflict do nothing', [nama]);
      if (!rowCount) continue;
      await k.query(await readFile(new URL(nama, map), 'utf8'));
      console.log('dipasang:', nama);
    }
    await k.query('commit');
  } catch (e) {
    await k.query('rollback');
    throw e;
  } finally {
    k.release();
  }
}

if (process.argv[1]?.endsWith('pasang-db.ts')) {
  await pasangDb();
  await db.end();
  console.log('Database siap.');
}
