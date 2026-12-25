import * as skema from '@kaswar/inti/skema';
import type { Status } from '@kaswar/inti/skema';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import * as akun from './akun.ts';
import * as aktivasi from './aktivasi.ts';
import * as barang from './barang.ts';
import { Tolak } from './galat.ts';
import { batasi } from './batasi.ts';
import { cabut, cabutLain, cariPerangkat, gantiOrang, type Masuk, type Perangkat } from './perangkat.ts';
import * as transaksi from './transaksi.ts';
import { cekLanggananWhatsapp, terimaWhatsapp } from './whatsapp.ts';

type Env = { Variables: { hp: Perangkat; masuk: Masuk } };
type Periksa<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false } };

const KUKI = 'kaswar', TIKET = 'kaswar_tiket';
const kuki = { httpOnly: true, sameSite: 'Strict', secure: process.env.NODE_ENV === 'production', path: '/api', maxAge: 400 * 86_400 } as const;

// Alamat dibagi menurut syaratnya. Alamat baru yang lupa didaftar di sini otomatis kena syarat paling ketat:
// HP tersambung, warung terbuka, dan PIN sudah dimasukkan.
export const TANPA_MASUK = ['POST /api/masuk/mulai', 'GET /api/masuk/tunggu', 'POST /api/masuk/daftar', 'POST /api/masuk/warung', 'POST /api/masuk/undangan',
  'POST /api/keluar', 'GET /api/wa', 'POST /api/wa', 'POST /api/midtrans'];
export const TETAP_TERBUKA = ['GET /api/status', 'GET /api/aktivasi', 'POST /api/aktivasi'];
const TANPA_PIN = [...TETAP_TERBUKA, 'GET /api/orang', 'POST /api/pin'];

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
const pemilik = (c: Context<Env>) => {
  if (c.var.masuk.peran !== 'pemilik') throw new Tolak(403, 'bukan_pemilik', 'Hanya pemilik yang bisa membuka ini.');
  return c.var.masuk;
};
const status = ({ terbuka, warung, orang, peran }: Perangkat): Status => ({ terbuka, warung, orang, peran });

export const app = new Hono<Env>();

app.onError((e, c) => {
  if (e instanceof Tolak) return c.json({ galat: e.galat, pesan: e.message }, e.status);
  const { code, constraint } = e as { code?: string; constraint?: string };
  if (constraint === 'satu_kode') return c.json({ galat: 'kode_dipakai', pesan: 'Barcode ini sudah dipakai barang lain.' }, 409);
  if (constraint === 'nama_kasir') return c.json({ galat: 'nama_dipakai', pesan: 'Sudah ada kasir dengan nama itu.' }, 409);
  if (code === '23505') return c.json({ galat: 'sudah_tercatat', pesan: 'Data ini sudah tercatat.' }, 409);
  console.error(c.req.method, c.req.path, e);
  return c.json({ galat: 'server', pesan: 'Server sedang bermasalah. Coba lagi sebentar.' }, 500);
});

app.use('*', secureHeaders());
app.use('/api/*', bodyLimit({ maxSize: 200 * 1024, onError: c => c.json({ galat: 'kebesaran', pesan: 'File terlalu besar.' }, 413) }));

// Pemeriksa tunggal untuk semua alamat.
app.use('/api/*', async (c, lanjut) => {
  c.header('Cache-Control', 'no-store');
  const alamat = `${c.req.method} ${c.req.path}`;
  if (TANPA_MASUK.includes(alamat)) return lanjut();
  const kunci = getCookie(c, KUKI);
  const hp = kunci ? await cariPerangkat(kunci) : undefined;
  if (!hp) throw new Tolak(401, 'belum_masuk', 'HP ini belum terhubung ke warung.');
  if (!hp.terbuka && !TETAP_TERBUKA.includes(alamat)) throw new Tolak(402, 'terkunci', 'Warung ini belum aktif.');
  c.set('hp', hp);
  if (hp.kasir_id) c.set('masuk', hp as Masuk);
  else if (!TANPA_PIN.includes(alamat)) throw new Tolak(403, 'belum_pin', 'Pilih dulu siapa yang jaga.');
  return lanjut();
});

const sambungkan = (c: Context<Env>, kunci: string) => { setCookie(c, KUKI, kunci, kuki); deleteCookie(c, TIKET, kuki); return c.body(null, 204); };
app.post('/api/masuk/mulai', batasi(30), async c => {
  const { tiket, tunggu } = await akun.mulaiMasuk();
  setCookie(c, TIKET, tiket, { ...kuki, maxAge: 15 * 60 });
  return c.json(tunggu);
});
app.get('/api/masuk/tunggu', async c => c.json(await akun.lihatTiket(getCookie(c, TIKET))));
app.post('/api/masuk/daftar', batasi(30), async c => sambungkan(c, await akun.daftarWarung(getCookie(c, TIKET), await baca(c, skema.daftar))));
app.post('/api/masuk/warung', batasi(30), async c => sambungkan(c, await akun.masukWarung(getCookie(c, TIKET), (await baca(c, skema.masukWarung)).pin_baru)));
app.post('/api/masuk/undangan', batasi(30), async c => sambungkan(c, await akun.pakaiUndangan((await baca(c, skema.undangan)).kunci)));
app.post('/api/keluar', async c => {
  const kunci = getCookie(c, KUKI);
  if (kunci) await cabut(kunci);
  deleteCookie(c, KUKI, kuki);
  return c.body(null, 204);
});
app.get('/api/status', c => c.json(status(c.var.hp)));

app.get('/api/wa', c => c.text(cekLanggananWhatsapp(n => c.req.query(n))));
app.post('/api/wa', async c => { await terimaWhatsapp(await c.req.text(), c.req.header('x-hub-signature-256')); return c.body(null, 200); });
app.post('/api/midtrans', async c => { await aktivasi.terimaMidtrans(await c.req.json<object>().catch(() => ({}))); return c.body(null, 200); });
app.get('/api/aktivasi', async c => c.json(await aktivasi.lihatAktivasi(c.var.hp)));
app.post('/api/aktivasi', async c => c.json(await aktivasi.mulaiAktivasi(c.var.hp)));

app.get('/api/orang', async c => c.json(await akun.daftarOrang(c.var.hp)));
app.post('/api/pin', async c => { const { kasir_id, pin } = await baca(c, skema.pakaiPin); await akun.masukPin(c.var.hp, kasir_id, pin); return c.body(null, 204); });
app.post('/api/ganti-orang', async c => { await gantiOrang(c.var.hp.id, null); return c.body(null, 204); });
app.post('/api/kasir', async c => { const m = pemilik(c), { nama, pin } = await baca(c, skema.kasirBaru); return c.json(await akun.tambahKasir(m, nama, pin), 201); });
app.patch('/api/kasir/:id', async c => { await akun.gantiPin(pemilik(c), idnya(c), (await baca(c, skema.ubahKasir)).pin); return c.body(null, 204); });
app.delete('/api/kasir/:id', async c => { await akun.hapusKasir(pemilik(c), idnya(c)); return c.body(null, 204); });
app.post('/api/undangan', async c => c.json({ kunci: await akun.buatUndangan(pemilik(c).warung_id) }));
app.post('/api/perangkat/keluarkan', async c => { await cabutLain(pemilik(c)); return c.body(null, 204); });
app.get('/api/warung', async c => c.json(await akun.lihatWarung(pemilik(c))));
app.patch('/api/warung', async c => { await akun.ubahWarung(pemilik(c), await baca(c, skema.dataWarung)); return c.body(null, 204); });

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
