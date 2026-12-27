import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Barang, Transaksi } from '@kaswar/inti/skema';
import { app, TANPA_MASUK, TETAP_TERBUKA } from '../src/aplikasi.ts';
import { db } from '../src/db.ts';
import { pasangDb } from '../src/pasang-db.ts';
import { buatPerangkat } from '../src/perangkat.ts';
import { buatWarung } from '../src/warung-uji.ts';

type Jawab = { status: number; isi: any };
const minta = async (kunci: string, method: string, path: string, isi?: unknown): Promise<Jawab> => {
  const mentah = isi instanceof Uint8Array;
  const r = await app.request(path, { method, headers: { Cookie: `kaswar=${kunci}` }, body: isi === undefined ? undefined : mentah ? isi as BodyInit : JSON.stringify(isi) });
  return { status: r.status, isi: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text() };
};
const barangBaru = (x: Partial<Barang> = {}) => ({ id: randomUUID(), nama: 'Mi goreng', kategori: 'Makanan', satuan: 'bungkus', kode: null, harga: 3500, batas_tipis: 5, gambar: null, stok: 100, ...x });
const barcode = () => { const a = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)); const n = a.reduce((s, x, i) => s + x * (i % 2 ? 3 : 1), 0); return a.join('') + ((10 - (n % 10)) % 10); };

let W: Awaited<ReturnType<typeof buatWarung>>, L: typeof W;
const stok = async (id: string, w = W) => (await db.query('select stok from barang where id = $1 and warung_id = $2', [id, w.id])).rows[0]?.stok;
const tambah = async (x: Partial<Barang> = {}, w = W) => { const b = barangBaru(x), r = await minta(w.pemilik, 'POST', '/api/barang', b); expect(r.status).toBe(201); return b; };
const jual = (kunci: string, isi: [{ id: string; harga: number }, number][], x = {}) => {
  const total = isi.reduce((n, [b, j]) => n + Math.round(b.harga * j), 0);
  return { id: randomUUID(), total, cara: 'tunai', diterima: total, orang_id: null, isi: isi.map(([b, jumlah]) => ({ barang_id: b.id, jumlah })), ...x, kunci };
};
const kirim = ({ kunci, ...j }: ReturnType<typeof jual>) => minta(kunci, 'POST', '/api/transaksi', j);

beforeAll(async () => { await pasangDb(); W = await buatWarung('A'); L = await buatWarung('B'); });
afterAll(() => db.end());

test('dua kasir menjual barang yang sama bersamaan, semuanya terkirim dua kali: stok tetap benar', async () => {
  const b = await Promise.all([1, 2, 3, 4].map(n => tambah({ nama: 'B' + n, stok: 1000 })));
  const daftar = Array.from({ length: 150 }, (_, i) => jual(i % 2 ? W.kasir : W.pemilik, [[b[i % 4]!, 1], [b[(i + 1 + (i % 3)) % 4]!, 2]]));
  const hasil = await Promise.all(daftar.flatMap(j => [kirim(j), kirim(j)]));
  expect(hasil.filter(h => h.status !== 200)).toEqual([]);
  const sisa = await Promise.all(b.map(x => stok(x.id)));
  expect(sisa.reduce((n, x) => n + x, 0)).toBe(4000 - 150 * 3);
  const { rows } = await db.query('select count(*)::int n, count(distinct shift_id)::int s from transaksi where warung_id = $1', [W.id]);
  expect(rows[0]).toEqual({ n: 150, s: 1 });
});

test('harga dan total dihitung server', async () => {
  const b = await tambah({ harga: 5000 });
  expect((await kirim(jual(W.kasir, [[b, 1]], { total: 1, diterima: 1 }))).isi.galat).toBe('harga_berubah');
  expect((await kirim(jual(W.kasir, [[b, 1]], { diterima: 4999 }))).isi.galat).toBe('uang_kurang');
  const j = jual(W.kasir, [[b, 2]], { diterima: 20000 });
  expect((await kirim(j)).isi).toMatchObject({ total: 10000, diterima: 20000, kasir: 'Ani', isi: [{ nama: 'Mi goreng', jumlah: 2, harga: 5000 }] });
  await minta(W.pemilik, 'PATCH', `/api/barang/${b.id}`, { harga: 6000 });
  expect((await kirim(j)).isi.total).toBe(10000); // kiriman ulang setelah harga berubah
  expect((await kirim({ ...j, diterima: 50000 })).isi.galat).toBe('sudah_tercatat');
  expect((await kirim(jual(W.kasir, [[b, 1]]))).isi.galat).toBe('harga_berubah');
  expect(await stok(b.id)).toBe(98);
});

test('kiloan', async () => {
  const b = await tambah({ nama: 'Beras', satuan: 'kg', harga: 14500, stok: 10 });
  expect((await kirim(jual(W.kasir, [[b, 1.25]]))).isi.total).toBe(18125);
  expect(await stok(b.id)).toBe(8.75);
});

test('stok: masuk, koreksi, dan kiriman ulang', async () => {
  const b = await tambah({ stok: 10 });
  const masuk = { isi: [{ id: randomUUID(), barang_id: b.id, jumlah: 24 }] };
  for (let i = 0; i < 3; i++) expect((await minta(W.kasir, 'POST', '/api/stok', masuk)).status).toBe(204);
  expect(await stok(b.id)).toBe(34);
  await kirim(jual(W.kasir, [[b, 4]])); // terjual setelah layar koreksi dibuka
  const koreksi = { stok: { id: randomUUID(), dari: 34, jadi: 30 } };
  for (let i = 0; i < 2; i++) await minta(W.pemilik, 'PATCH', `/api/barang/${b.id}`, koreksi);
  expect(await stok(b.id)).toBe(26);
  const { rows } = await db.query('select sum(jumlah) s from mutasi_stok where barang_id = $1', [b.id]);
  expect(rows[0].s).toBe(30); // 10 + 24 - 4 koreksi, penjualan dicatat di transaksi
});

test('membatalkan mengembalikan stok sekali saja, dan hanya oleh pemilik', async () => {
  const b = await tambah(), t = (await kirim(jual(W.kasir, [[b, 3]]))).isi as Transaksi;
  expect((await minta(W.kasir, 'POST', `/api/transaksi/${t.id}/batal`)).status).toBe(403);
  await Promise.all([1, 2, 3].map(() => minta(W.pemilik, 'POST', `/api/transaksi/${t.id}/batal`)));
  expect(await stok(b.id)).toBe(100);
  expect((await minta(W.kasir, 'GET', '/api/transaksi')).isi.find((x: Transaksi) => x.id === t.id).status).toBe('batal');
});

test('kasir tidak pernah menerima harga beli', async () => {
  const b = await tambah({ harga_beli: 1234567 });
  await kirim(jual(W.kasir, [[b, 1]]));
  for (const p of ['/api/barang', '/api/transaksi', '/api/status']) expect(JSON.stringify((await minta(W.kasir, 'GET', p)).isi)).not.toMatch(/harga_beli|1234567/);
  expect((await minta(W.kasir, 'PATCH', `/api/barang/${b.id}`, { harga_beli: 1 })).status).toBe(403);
  expect((await minta(W.kasir, 'DELETE', `/api/barang/${b.id}`)).status).toBe(403);
  expect(JSON.stringify((await minta(W.kasir, 'PATCH', `/api/barang/${b.id}`, { nama: 'Mi goreng besar' })).isi)).not.toMatch(/harga_beli/);
  expect((await minta(W.pemilik, 'GET', '/api/barang')).isi.find((x: Barang) => x.id === b.id).harga_beli).toBe(1234567);
});

test('kasir tidak bisa mengubah harga atau mengoreksi stok, tapi bisa menambah barang dan stok masuk', async () => {
  const b = await tambah({ stok: 10 }), ubah = (isi: unknown, kunci = W.kasir) => minta(kunci, 'PATCH', `/api/barang/${b.id}`, isi);
  expect((await ubah({ harga: 1 })).status).toBe(403);
  expect((await ubah({ nama: 'X', stok: { id: randomUUID(), dari: 10, jadi: 2 } })).status).toBe(403);
  expect((await ubah({ harga: 3500, nama: 'Mi goreng besar' })).isi).toMatchObject({ harga: 3500, stok: 10, nama: 'Mi goreng besar' }); // aplikasi lama ikut mengirim harga yang sama
  expect((await minta(W.kasir, 'POST', '/api/barang', barangBaru())).status).toBe(201);
  expect((await minta(W.kasir, 'POST', '/api/stok', { isi: [{ id: randomUUID(), barang_id: b.id, jumlah: 5 }] })).status).toBe(204);
  expect((await ubah({ harga: 4000 }, W.pemilik)).isi).toMatchObject({ harga: 4000, stok: 15 });
});

test('barcode, katalog bersama, dan hapus', async () => {
  const kode = barcode(), b = await tambah({ kode, nama: 'Biskuit kelapa', harga_beli: 777 });
  expect((await minta(W.pemilik, 'POST', '/api/barang', barangBaru({ kode }))).isi.galat).toBe('kode_dipakai');
  const cek = async () => (await minta(L.pemilik, 'GET', `/api/katalog/${kode}`)).isi;
  expect(await cek()).toBeNull(); // satu warung gratis belum cukup, supaya nama iseng tidak muncul di warung lain
  const usul = async (nama: string, bayar = false) => { const w = await buatWarung(); if (bayar) await db.query('update warung set aktif_pada = now() where id = $1', [w.id]); await minta(w.kasir, 'POST', '/api/barang', barangBaru({ kode, nama })); };
  await usul('Nama iseng'); await usul('biskuit kelapa'); expect(await cek()).toBeNull();
  await usul('Biskuit Kelapa'); expect(await cek()).toEqual({ nama: 'Biskuit Kelapa', satuan: 'bungkus' });
  await usul('Terlambat', true); expect((await cek()).nama).toBe('Biskuit Kelapa');
  const sendiri = 'TM-' + randomUUID().slice(0, 8);
  await tambah({ kode: sendiri });
  expect((await minta(L.pemilik, 'GET', `/api/katalog/${sendiri}`)).isi).toBeNull();
  expect((await minta(W.pemilik, 'DELETE', `/api/barang/${b.id}`)).status).toBe(204);
  expect((await kirim(jual(W.kasir, [[b, 1]]))).isi.galat).toBe('barang_hilang');
  await tambah({ kode }); // kodenya bisa dipakai lagi
});

test('nama dari warung yang sudah bayar langsung dipakai bersama', async () => {
  const w = await buatWarung(), kode = barcode();
  await db.query('update warung set aktif_pada = now() where id = $1', [w.id]);
  await minta(w.pemilik, 'POST', '/api/barang', barangBaru({ kode, nama: 'Sirup' }));
  expect((await minta(L.pemilik, 'GET', `/api/katalog/${kode}`)).isi.nama).toBe('Sirup');
});

test('jumlah barang, foto, dan kiriman satu warung ada batasnya', async () => {
  const w = await buatWarung(), foto = Buffer.from('RIFF0000WEBPxxxx'), b = barangBaru(), lain = barangBaru();
  for (const x of [b, lain]) expect((await minta(w.pemilik, 'POST', '/api/barang', x)).status).toBe(201);
  await db.query(`insert into foto_barang values ($1, $2, 'image/webp', convert_to(repeat('x', 40 * 1024 * 1024 - 20), 'UTF8'))`, [w.id, b.id]);
  expect((await minta(w.kasir, 'PUT', `/api/barang/${lain.id}/foto`, foto)).status).toBe(200);
  await db.query('update foto_barang set isi = isi || $2 where barang_id = $1', [b.id, foto]);
  expect((await minta(w.kasir, 'PUT', `/api/barang/${lain.id}/foto`, foto)).isi.galat).toBe('penuh');
  expect((await minta(w.kasir, 'PUT', `/api/barang/${b.id}/foto`, foto)).status).toBe(200); // mengganti foto yang besar tetap boleh
  await minta(w.pemilik, 'DELETE', `/api/barang/${b.id}`);
  expect((await db.query('select 1 from foto_barang where barang_id = $1', [b.id])).rowCount).toBe(0);
  await db.query(`insert into barang (warung_id, nama, harga) select $1, 'B' || g, 1 from generate_series(1, 4998) g`, [w.id]);
  expect((await minta(w.pemilik, 'POST', '/api/barang', barangBaru())).isi.galat).toBe('penuh');
  const s = await Promise.all(Array.from({ length: 620 }, () => minta(w.kasir, 'POST', '/api/stok', {})));
  expect(s.filter(r => r.status === 429).length).toBeGreaterThan(20);
  expect((await minta(w.kasir, 'GET', '/api/shift')).status).toBe(200);
});

test('foto', async () => {
  const b = await tambah(), foto = Buffer.from('RIFF0000WEBPxxxx');
  expect((await minta(W.kasir, 'PUT', `/api/barang/${b.id}/foto`, Buffer.from('<svg onload=alert(1)>'))).status).toBe(400);
  expect((await minta(W.kasir, 'PUT', `/api/barang/${b.id}/foto`, Buffer.alloc(300_000))).status).toBe(413);
  expect((await minta(W.kasir, 'PUT', `/api/barang/${b.id}/foto`, foto)).isi.gambar).toMatch(/^foto:[0-9a-f]{12}$/);
  const r = await app.request(`/api/barang/${b.id}/foto`, { headers: { Cookie: `kaswar=${W.kasir}` } });
  expect(r.headers.get('content-type')).toBe('image/webp');
  expect((await minta(L.kasir, 'GET', `/api/barang/${b.id}/foto`)).status).toBe(404);
});

test('warung lain tidak bisa membaca atau mengubah', async () => {
  const b = await tambah(), t = (await kirim(jual(W.kasir, [[b, 1]]))).isi;
  expect((await minta(L.pemilik, 'GET', '/api/barang')).isi).toEqual([]);
  expect((await minta(L.pemilik, 'GET', '/api/transaksi')).isi).toEqual([]);
  expect((await minta(L.pemilik, 'PATCH', `/api/barang/${b.id}`, { harga: 1 })).status).toBe(404);
  await minta(L.pemilik, 'DELETE', `/api/barang/${b.id}`);
  expect((await minta(L.pemilik, 'POST', `/api/transaksi/${t.id}/batal`)).status).toBe(404);
  expect((await minta(L.pemilik, 'POST', '/api/stok', { isi: [{ id: randomUUID(), barang_id: b.id, jumlah: 5 }] })).status).toBe(409);
  expect((await kirim(jual(L.kasir, [[b, 1]]))).isi.galat).toBe('barang_hilang');
  expect(await stok(b.id)).toBe(99);
});

test('APK hanya untuk HP yang tersambung ke warung yang sudah bayar', async () => {
  const w = await buatWarung(), folder = await mkdtemp(join(tmpdir(), 'kaswar-apk-')), unduh = (kunci: string) => minta(kunci, 'GET', '/api/apk');
  process.env.FOLDER_UNDUH = folder;
  try {
    expect((await unduh('palsu')).status).toBe(401);
    expect(await unduh(w.pemilik)).toMatchObject({ status: 403, isi: { galat: 'belum_bayar' } });
    await db.query(`update warung set aktif_sampai = now() + interval '1 year' where id = $1`, [w.id]);
    expect((await minta(w.kasir, 'GET', '/api/status')).isi.aktif).toBe(true);
    expect(await unduh(w.pemilik)).toMatchObject({ status: 404, isi: { galat: 'belum_ada' } });
    await writeFile(join(folder, 'kaswar.apk'), 'PK-uji');
    for (const kunci of [w.pemilik, w.kasir]) expect(await unduh(kunci)).toEqual({ status: 200, isi: 'PK-uji' });
    await db.query(`update warung set aktif_sampai = now(), mulai_gratis = now() - interval '31 days' where id = $1`, [w.id]);
    expect((await unduh(w.pemilik)).status).toBe(402);
  } finally { delete process.env.FOLDER_UNDUH; await rm(folder, { recursive: true }); }
});

test('setiap alamat server menolak warung terkunci, HP asing, HP tanpa PIN, dan kasir di alamat pemilik', async () => {
  const K = await buatWarung('Terkunci', 30.01), id = randomUUID(), tanpaPin = await buatPerangkat(W.id, null);
  const alamat = [...new Set(app.routes.filter(r => r.method !== 'ALL').map(r => `${r.method} ${r.path}`))].filter(a => !TANPA_MASUK.includes(a));
  expect(alamat.length).toBeGreaterThan(38);
  const bolehTanpaPin = [...TETAP_TERBUKA, 'GET /api/orang', 'POST /api/pin'], khususPemilik: string[] = [];
  for (const a of alamat) {
    const [method, path] = a.split(' ') as [string, string], p = path.replace(':id', id).replace(':kode', '123');
    const isi = method === 'GET' ? undefined : {};
    if (!TETAP_TERBUKA.includes(a)) for (const kunci of [K.pemilik, K.kasir]) expect([a, (await minta(kunci, method, p, isi)).status]).toEqual([a, 402]);
    expect([a, (await minta('palsu', method, p, isi)).status]).toEqual([a, 401]);
    if (!bolehTanpaPin.includes(a)) expect([a, (await minta(tanpaPin, method, p, isi)).isi.galat]).toEqual([a, 'belum_pin']);
    if (!TETAP_TERBUKA.includes(a) && a !== 'POST /api/ganti-orang' && (await minta(W.kasir, method, p, isi)).isi?.galat === 'bukan_pemilik') khususPemilik.push(a);
  }
  expect(khususPemilik.sort()).toEqual(['DELETE /api/barang/:id', 'DELETE /api/kasir/:id', 'DELETE /api/qris', 'GET /api/laporan', 'GET /api/setoran', 'GET /api/warung', 'PATCH /api/kasir/:id', 'PATCH /api/warung', 'POST /api/kasir',
    'POST /api/perangkat/keluarkan', 'POST /api/undangan', 'POST /api/warung/google', 'PUT /api/pulsa/saldo', 'PUT /api/qris']);
  expect((await minta(K.pemilik, 'GET', '/api/status')).isi).toEqual({ terbuka: false, warung: 'Terkunci', alamat: '', orang: 'Pemilik', peran: 'pemilik', qris: false, aktif: false }); // tidak ada hitung mundur
  const H = await buatWarung('Hampir', 29.99);
  expect((await minta(H.kasir, 'GET', '/api/barang')).status).toBe(200);
});
