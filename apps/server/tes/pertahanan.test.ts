// Database-nya diganti tiruan supaya jalan tanpa PostgreSQL. SQL aslinya diuji di server.test.ts.
import { randomUUID } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';

process.env.DATABASE_URL ??= 'postgresql://tiruan';
const { app } = await import('../src/aplikasi.ts');
const { db } = await import('../src/db.ts');

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

test.each([[false, 0], [true, 1]])('katalog bersama: pernah bayar %s, nama diusulkan %i kali', async (pernah_bayar, kali) => {
  const sql: string[] = [];
  const hp = { basi: false, id: randomUUID(), warung_id: randomUUID(), kasir_id: randomUUID(), orang: 'Ani', peran: 'kasir', terbuka: true, pernah_bayar };
  vi.spyOn(db, 'query').mockImplementation((async () => ({ rows: [hp] })) as never);
  vi.spyOn(db, 'connect').mockImplementation((async () => ({ release: () => {}, query: async (q: string) => { sql.push(q); return { rows: [{ n: 0 }], rowCount: 1 }; } })) as never);
  const r = await app.request('/api/barang', { method: 'POST', headers: { Cookie: 'kaswar=uji' },
    body: JSON.stringify({ id: randomUUID(), nama: 'Nama ngawur', kategori: 'Makanan', satuan: 'pcs', kode: '4006381333931', harga: 1000, batas_tipis: 0, gambar: null, stok: 0 }) });
  expect(r.status).toBe(201); // barangnya sendiri tetap tersimpan
  expect(sql.filter(q => q.includes('usulkan_katalog'))).toHaveLength(kali);
});

test.each(['/api/doku', '/api/wa'])('kabar %s dibatasi per alamat internet, sebelum menyentuh database', async path => {
  vi.stubEnv('DI_BELAKANG_PROXY', '1');
  const cari = vi.spyOn(db, 'query').mockImplementation((async () => ({ rows: [] })) as never);
  let n = 0;
  // Nomor tagihan dan bagian kiri X-Forwarded-For bisa dikarang pengirim, jadi keduanya tidak boleh memberi jatah baru.
  const kirim = async (ip: string) => (await app.request(`${path}?INVOICE=KSW${n++}`, { method: 'POST', body: '{}', headers: { 'X-Forwarded-For': `10.0.0.${n % 250}, ${ip}` } })).status;
  for (let i = 0; i < 300; i++) expect(await kirim('203.0.113.1')).toBe(401);
  const sebelum = cari.mock.calls.length;
  expect(await kirim('203.0.113.1')).toBe(429);
  expect(cari.mock.calls.length).toBe(sebelum);
  expect(await kirim('203.0.113.2')).toBe(401);
});

test('CSP terpasang dan tidak mengizinkan skrip sisipan', async () => {
  const csp = (await app.request('/')).headers.get('content-security-policy') ?? '', aturan = new Map(csp.split('; ').map(a => [a.split(' ')[0], a.split(' ').slice(1)]));
  expect(aturan.get('default-src')).toEqual(["'self'"]);
  expect(aturan.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
  expect(aturan.get('object-src')).toEqual(["'none'"]);
});
