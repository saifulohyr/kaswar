import { readFile } from 'node:fs/promises';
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
import { batasi, hitungan } from './batasi.ts';
import { db } from './db.ts';
import { cabut, cabutLain, cariPerangkat, gantiOrang, type Masuk, type Perangkat } from './perangkat.ts';
import * as kasbon from './kasbon.ts';
import { mulaiGoogle, terimaGoogle } from './google.ts';
import * as laporan from './laporan.ts';
import * as pulsa from './pulsa.ts';
import { isiSalinan } from './salinan.ts';
import * as shift from './shift.ts';
import * as transaksi from './transaksi.ts';
import { cekLanggananWhatsapp, terimaWhatsapp } from './whatsapp.ts';

type Env = { Variables: { hp: Perangkat; masuk: Masuk } };
type Periksa<T> = { safeParse: (x: unknown) => { success: true; data: T } | { success: false } };

const KUKI = 'kaswar', TIKET = 'kaswar_tiket';
const kuki = { httpOnly: true, sameSite: 'Strict', secure: process.env.NODE_ENV === 'production', path: '/api', maxAge: 400 * 86_400 } as const;

// Alamat dibagi menurut syaratnya. Alamat baru yang lupa didaftar di sini otomatis kena syarat paling ketat:
// HP tersambung, warung terbuka, dan PIN sudah dimasukkan.
export const TANPA_MASUK = ['POST /api/masuk/mulai', 'GET /api/masuk/tunggu', 'POST /api/masuk/daftar', 'POST /api/masuk/warung', 'POST /api/masuk/undangan',
  'POST /api/masuk/google/mulai', 'POST /api/masuk/google',
  'POST /api/keluar', 'GET /api/wa', 'POST /api/wa', 'POST /api/doku', 'GET /api/sehat', 'GET /api/salinan'];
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
const status = async (p: Perangkat): Promise<Status> => ({ terbuka: p.terbuka, warung: p.warung, alamat: p.alamat, orang: p.orang, peran: p.peran, qris: !!p.qris_isi, aktif: await aktivasi.sudahAktif(p) });

export const app = new Hono<Env>();

app.onError((e, c) => {
  if (e instanceof Tolak) return c.json({ galat: e.galat, pesan: e.message }, e.status);
  const { code, constraint } = e as { code?: string; constraint?: string };
  if (constraint === 'satu_kode') return c.json({ galat: 'kode_dipakai', pesan: 'Barcode ini sudah dipakai barang lain.' }, 409);
  if (constraint === 'nama_kasir') return c.json({ galat: 'nama_dipakai', pesan: 'Sudah ada kasir dengan nama itu.' }, 409);
  if (constraint === 'nama_orang') return c.json({ galat: 'nama_dipakai', pesan: 'Nama itu sudah ada di daftar kasbon. Buka namanya, atau tambahkan pembeda.' }, 409);
  if ((e as Error).message === 'qris_sudah_dipakai') return c.json({ galat: 'qris_dipakai', pesan: 'QRIS ini sudah dipakai warung lain di Kaswar. Aktifkan dulu warungmu, atau hubungi bantuan.' }, 409);
  if (code === '23505') return c.json({ galat: 'sudah_tercatat', pesan: 'Data ini sudah tercatat.' }, 409);
  console.error(c.req.method, c.req.path, e);
  return c.json({ galat: 'server', pesan: 'Server sedang bermasalah. Coba lagi sebentar.' }, 500);
});

// wasm-unsafe-eval untuk pembaca barcode ZXing, unsafe-inline untuk atribut style di landing page, data: dan blob: untuk gambar barang dan foto yang baru dipilih.
app.use('*', secureHeaders({ contentSecurityPolicy: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'", "'wasm-unsafe-eval'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'],
  objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'self'"],
} }));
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
  if (c.req.method !== 'GET') hitungan(`tulis ${hp.warung_id}`, 600); // jauh di atas warung paling ramai, supaya satu akun tidak bisa memenuhi server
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
app.post('/api/masuk/google/mulai', batasi(30), async c => {
  const { tiket, url } = await mulaiGoogle();
  setCookie(c, TIKET, tiket, { ...kuki, maxAge: 15 * 60 });
  return c.json({ url });
});
app.post('/api/masuk/google', batasi(30), async c => { const t = getCookie(c, TIKET); await terimaGoogle(t, await baca(c, skema.jawabGoogle)); return c.json(await akun.lihatTiket(t)); });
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
// Ditanya Docker dan pemantau dari luar. Database ikut dicek.
app.get('/api/sehat', async c => { await db.query('select 1'); return c.json({ sehat: true }); });
app.get('/api/status', async c => c.json(await status(c.var.hp)));

// Tautan 3 hari dari `kaswar admin salinan`.
app.get('/api/salinan', batasi(10), async c => c.body(await isiSalinan(c.req.query('k') ?? ''), 200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Disposition': 'attachment; filename="salinan-kaswar.html"' }));

app.get('/api/wa', c => c.text(cekLanggananWhatsapp(n => c.req.query(n))));
// Kabar sah dari Meta dan DOKU datang dari sedikit alamat, jadi batasnya longgar. Yang tertolak 429 dikirim ulang oleh mereka.
app.post('/api/wa', batasi(300), async c => { await terimaWhatsapp(await c.req.text(), c.req.header('x-hub-signature-256')); return c.body(null, 200); });
app.post('/api/doku', batasi(300), async c => { const qris = c.req.query('INVOICE'); if (qris && !c.req.header('signature')) { await aktivasi.terimaQris(qris); return c.body(null, 200); } const j = await aktivasi.terimaDoku(n => c.req.header(n), c.req.path, await c.req.text()); return j ? c.json(j) : c.body(null, 200); });
app.get('/api/aktivasi', async c => c.json(await aktivasi.lihatAktivasi(c.var.hp)));
app.post('/api/aktivasi', async c => { const { cara } = skema.pilihBayar.parse(await c.req.json().catch(() => ({}))); return c.json(await aktivasi.mulaiAktivasi(c.var.hp, cara)); });

app.get('/api/orang', async c => c.json(await akun.daftarOrang(c.var.hp)));
app.post('/api/pin', async c => { const { kasir_id, pin } = await baca(c, skema.pakaiPin); await akun.masukPin(c.var.hp, kasir_id, pin); return c.body(null, 204); });
app.post('/api/ganti-orang', async c => { await gantiOrang(c.var.hp.id, null); return c.body(null, 204); });
app.post('/api/kasir', async c => { const m = pemilik(c), { nama, pin } = await baca(c, skema.kasirBaru); return c.json(await akun.tambahKasir(m, nama, pin), 201); });
app.patch('/api/kasir/:id', async c => { await akun.gantiPin(pemilik(c), idnya(c), (await baca(c, skema.ubahKasir)).pin); return c.body(null, 204); });
app.delete('/api/kasir/:id', async c => { await akun.hapusKasir(pemilik(c), idnya(c)); return c.body(null, 204); });
app.post('/api/undangan', async c => c.json({ kunci: await akun.buatUndangan(pemilik(c).warung_id) }));
app.post('/api/perangkat/keluarkan', async c => { await cabutLain(pemilik(c)); return c.body(null, 204); });
app.get('/api/warung', async c => c.json(await akun.lihatWarung(pemilik(c))));
app.post('/api/warung/google', async c => { await akun.sambungGoogle(pemilik(c), getCookie(c, TIKET)); deleteCookie(c, TIKET, kuki); return c.body(null, 204); });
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
app.post('/api/transaksi', async c => c.json(await transaksi.jual(c.var.masuk, await baca(c, skema.jual))));
app.get('/api/transaksi/:id', async c => c.json(await transaksi.lihat(c.var.masuk, idnya(c))));
app.post('/api/transaksi/:id/dicek', async c => c.json(await transaksi.dicek(c.var.masuk, idnya(c))));
app.post('/api/transaksi/:id/batal', async c => c.json(await transaksi.batalkan(c.var.masuk, idnya(c))));

app.get('/api/pulsa', async c => c.json(await pulsa.lihat(c.var.masuk)));
app.post('/api/pulsa/saldo', async c => { await pulsa.isi(c.var.masuk, await baca(c, skema.isiSaldo)); return c.body(null, 204); });
app.put('/api/pulsa/saldo', async c => { await pulsa.atur(pemilik(c), await baca(c, skema.aturSaldo)); return c.body(null, 204); });

app.get('/api/shift', async c => c.json(await shift.lihat(c.var.masuk)));
app.post('/api/shift', async c => c.json(await shift.buka(c.var.masuk, await baca(c, skema.bukaShift))));
app.post('/api/shift/tutup', async c => c.json(await shift.tutup(c.var.masuk, await baca(c, skema.tutupShift))));
app.post('/api/kas-keluar', async c => { await shift.kasKeluar(c.var.masuk, await baca(c, skema.kasKeluar)); return c.body(null, 204); });
app.get('/api/setoran', async c => c.json(await shift.setoran(pemilik(c))));

app.get('/api/kasbon', async c => c.json(await kasbon.daftar(c.var.masuk)));
app.post('/api/kasbon', async c => { await kasbon.tambah(c.var.masuk, await baca(c, skema.orangBaru)); return c.body(null, 204); });
app.get('/api/kasbon/:id', async c => c.json(await kasbon.catatan(c.var.masuk, idnya(c))));
app.patch('/api/kasbon/:id', async c => { await kasbon.ubah(c.var.masuk, idnya(c), await baca(c, skema.ubahOrang)); return c.body(null, 204); });
app.post('/api/kasbon/:id/utang', async c => { await kasbon.utang(c.var.masuk, idnya(c), await baca(c, skema.catatUtang)); return c.body(null, 204); });
app.post('/api/kasbon/:id/bayar', async c => { await kasbon.bayar(c.var.masuk, idnya(c), await baca(c, skema.bayarKasbon)); return c.body(null, 204); });

app.get('/api/laporan', async c => {
  const r = skema.RENTANG.find(r => r === c.req.query('rentang')) ?? 'hari', z = skema.ZONA.find(z => z === c.req.query('zona')) ?? 'Asia/Jakarta';
  const t = skema.tanggal.safeParse(c.req.query('tanggal') ?? null);
  if (!t.success) throw new Tolak(400, 'isian_salah', 'Tanggalnya belum benar.');
  return c.json(await laporan.laporan(pemilik(c), r, z, t.data));
});

app.put('/api/qris', async c => { await akun.pasangQris(pemilik(c), (await baca(c, skema.pasangQris)).isi); return c.body(null, 204); });
app.delete('/api/qris', async c => { await akun.pasangQris(pemilik(c), null); return c.body(null, 204); });

// Aplikasi Android hanya untuk warung yang sudah bayar. APK yang bocor tidak membuka apa-apa, karena isinya tetap menunggu pemeriksa di atas.
app.get('/api/apk', async c => {
  if (!await aktivasi.sudahAktif(c.var.hp)) throw new Tolak(403, 'belum_bayar', 'Aplikasi Android hanya untuk warung yang sudah diaktifkan. Selama masa gratis, pasang Kaswar lewat browser.');
  const isi = await readFile(`${process.env.FOLDER_UNDUH ?? '/unduh'}/kaswar.apk`).catch((e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return undefined; throw e; });
  if (!isi) throw new Tolak(404, 'belum_ada', 'Aplikasi Android-nya belum tersedia.');
  return c.body(new Uint8Array(isi), 200, { 'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': 'attachment; filename="kaswar.apk"' });
});

app.all('/api/*', () => { throw new Tolak(404, 'tidak_ada', 'Alamat ini tidak ada.'); });
