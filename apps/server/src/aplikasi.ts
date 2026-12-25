import * as skema from '@kaswar/inti/skema';
import type { Status } from '@kaswar/inti/skema';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import * as barang from './barang.ts';
import { Tolak } from './galat.ts';
import { cariPerangkat, type Masuk } from './perangkat.ts';
import * as transaksi from './transaksi.ts';

type Env = { Variables: { masuk: Masuk } };
type Periksa<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false } };

const KUKI = 'kaswar';
const kuki = { httpOnly: true, sameSite: 'Strict', secure: process.env.NODE_ENV === 'production', path: '/api', maxAge: 400 * 86_400 } as const;

// Hanya ini yang tetap jalan saat warung terkunci. Alamat baru otomatis ikut terkunci.
export const TETAP_TERBUKA = ['POST /api/masuk', 'GET /api/status', 'POST /api/keluar'];
const TANPA_MASUK = ['POST /api/masuk', 'POST /api/keluar'];

const baca = async <T>(c: Context, s: Periksa<T>) => {
  const h = s.safeParse(await c.req.json().catch(() => undefined));
  if (!h.success) throw new Tolak(400, 'isian_salah', 'Ada isian yang belum benar.');
  return h.data;
};
const idnya = (c: Context) => {
  const id = c.req.param('id') ?? '';
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) throw new Tolak(404, 'tidak_ada', 'Tidak ditemukan.');
  return id;
};
const status = ({ terbuka, warung, orang, peran }: Masuk): Status => ({ terbuka, warung, orang, peran });

export const app = new Hono<Env>();

app.onError((e, c) => {
  if (e instanceof Tolak) return c.json({ galat: e.galat, pesan: e.message }, e.status);
  const { code, constraint } = e as { code?: string; constraint?: string };
  if (constraint === 'satu_kode') return c.json({ galat: 'kode_dipakai', pesan: 'Barcode ini sudah dipakai barang lain.' }, 409);
  if (code === '23505') return c.json({ galat: 'sudah_tercatat', pesan: 'Data ini sudah tercatat.' }, 409);
  console.error(c.req.method, c.req.path, e);
  return c.json({ galat: 'server', pesan: 'Server sedang bermasalah. Coba lagi sebentar.' }, 500);
});

app.use('*', secureHeaders());
app.use('/api/*', bodyLimit({ maxSize: 200 * 1024, onError: c => c.json({ galat: 'kebesaran', pesan: 'File terlalu besar.' }, 413) }));

// Pemeriksa tunggal: masuk dulu, lalu warungnya harus terbuka.
app.use('/api/*', async (c, lanjut) => {
  c.header('Cache-Control', 'no-store');
  const alamat = `${c.req.method} ${c.req.path}`;
  if (TANPA_MASUK.includes(alamat)) return lanjut();
  const kunci = getCookie(c, KUKI);
  const masuk = kunci ? await cariPerangkat(kunci) : undefined;
  if (!masuk) throw new Tolak(401, 'belum_masuk', 'HP ini belum terhubung ke warung.');
  if (!masuk.terbuka && !TETAP_TERBUKA.includes(alamat)) throw new Tolak(402, 'terkunci', 'Warung ini belum aktif.');
  c.set('masuk', masuk);
  return lanjut();
});

// shortcut: masuk memakai tautan dari `npm run warung-uji`. Diganti verifikasi WhatsApp di tahap 2.
app.post('/api/masuk', async c => {
  const { kunci } = await c.req.json<{ kunci?: unknown }>().catch(() => ({ kunci: undefined }));
  const masuk = typeof kunci === 'string' && kunci.length < 200 ? await cariPerangkat(kunci) : undefined;
  if (!masuk) throw new Tolak(401, 'belum_masuk', 'Tautan masuknya tidak berlaku.');
  setCookie(c, KUKI, kunci as string, kuki);
  return c.json(status(masuk));
});
app.post('/api/keluar', c => { deleteCookie(c, KUKI, kuki); return c.body(null, 204); });
app.get('/api/status', c => c.json(status(c.var.masuk)));

app.get('/api/barang', async c => c.json(await barang.daftarBarang(c.var.masuk)));
app.post('/api/barang', async c => c.json(await barang.tambahBarang(c.var.masuk, await baca(c, skema.barangBaru)), 201));
app.patch('/api/barang/:id', async c => c.json(await barang.ubahBarang(c.var.masuk, idnya(c), await baca(c, skema.ubahBarang))));
app.delete('/api/barang/:id', async c => { await barang.hapusBarang(c.var.masuk, idnya(c)); return c.body(null, 204); });
app.put('/api/barang/:id/foto', async c => c.json(await barang.simpanFoto(c.var.masuk, idnya(c), Buffer.from(await c.req.arrayBuffer()))));
app.get('/api/barang/:id/foto', async c => {
  const f = await barang.ambilFoto(c.var.masuk, idnya(c));
  if (!f) throw new Tolak(404, 'tidak_ada', 'Fotonya tidak ada.');
  // Alamat foto berubah kalau fotonya diganti (?v=), jadi aman disimpan browser.
  return c.body(new Uint8Array(f.isi), 200, { 'Content-Type': f.jenis, 'Cache-Control': 'private, max-age=31536000, immutable' });
});
app.get('/api/katalog/:kode', async c => c.json(await barang.cariKatalog(c.var.masuk, c.req.param('kode'))));
app.post('/api/stok', async c => { await barang.stokMasuk(c.var.masuk, await baca(c, skema.stokMasuk)); return c.body(null, 204); });

app.get('/api/transaksi', async c => c.json(await transaksi.riwayat(c.var.masuk)));
app.post('/api/transaksi', async c => c.json(await transaksi.jualTunai(c.var.masuk, await baca(c, skema.jualTunai))));
app.post('/api/transaksi/:id/batal', async c => c.json(await transaksi.batalkan(c.var.masuk, idnya(c))));

app.all('/api/*', () => { throw new Tolak(404, 'tidak_ada', 'Alamat ini tidak ada.'); });
