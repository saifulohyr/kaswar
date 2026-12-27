import { execFileSync } from 'node:child_process';
import { createHash, createHmac, createVerify, generateKeyPairSync, randomInt } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Hono, type Context } from 'hono';
import { qrisBernominal } from '@kaswar/inti/qris';
import { afterAll, beforeAll, expect, test } from 'vitest';

// DOKU palsu. Bentuk jawabannya mengikuti dokumen resmi, tapi belum dicoba dengan kunci sungguhan.
const pesanan = new Map<string, { status: string; amount: number | string }>();
const tandaDoku = (h: (n: string) => string | undefined, path: string, isi?: string, rahasia = 'SK-uji') => 'HMACSHA256=' + createHmac('sha256', rahasia).update(
  `Client-Id:${h('client-id')}\nRequest-Id:${h('request-id')}\nRequest-Timestamp:${h('request-timestamp')}\nRequest-Target:${path}` + (isi === undefined ? '' : `\nDigest:${createHash('sha256').update(isi).digest('base64')}`)).digest('base64');
let kaliBuat = 0;
const palsu = new Hono();
palsu.post('/checkout/v1/payment', async c => {
  const isi = await c.req.text(), { order: o, payment: p } = JSON.parse(isi);
  expect(c.req.header('signature')).toBe(tandaDoku(n => c.req.header(n), '/checkout/v1/payment', isi));
  expect(c.req.header('request-timestamp')).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  if (o.invoice_number.startsWith('CEK')) return p.payment_method_types?.[0] === 'QRIS' ? c.json({ response: { payment: { url: 'https://doku.uji/cek' } } }) : c.json({ message: ['PLEASE USE ANOTHER PAYMENT METHOD'] }, 400);
  expect([o.amount, o.auto_redirect, o.language, p]).toEqual([105000, true, 'ID', { payment_due_date: 1440 }]);
  expect(o.invoice_number).toMatch(/^[A-Za-z0-9]{1,30}$/);
  kaliBuat++;
  pesanan.set(o.invoice_number, { status: 'PENDING', amount: 105000 });
  return c.json({ message: ['SUCCESS'], response: { payment: { url: 'https://doku.uji/' + o.invoice_number } } });
});
palsu.get('/orders/v1/status/:id', c => {
  const id = c.req.param('id'), p = pesanan.get(id);
  expect(c.req.header('signature')).toBe(tandaDoku(n => c.req.header(n), '/orders/v1/status/' + id));
  return p ? c.json({ order: { invoice_number: id, amount: p.amount }, transaction: { status: p.status } }) : c.json({ message: ['NOT FOUND'] }, 404);
});
// Nomor VA lewat SNAP. Bentuknya dari contoh di dokumen DOKU.
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }), va = new Map<string, { trxId: string; sebab: string; bayar: string }>();
let kaliToken = 0, vaRusak = false;
const tandaVa = (path: string, token: string, isi: string, waktu: string, rahasia = 'SK-uji') => createHmac('sha512', rahasia).update(`POST:${path}:${token}:${createHash('sha256').update(isi).digest('hex')}:${waktu}`).digest('base64');
palsu.post('/authorization/v1/access-token/b2b', async c => {
  kaliToken++;
  expect(await c.req.json()).toEqual({ grantType: 'client_credentials' });
  expect(createVerify('RSA-SHA256').update(`BRN-uji|${c.req.header('x-timestamp')}`).verify(rsa.publicKey, c.req.header('x-signature')!, 'base64')).toBe(true);
  return c.json({ responseCode: '2007300', accessToken: 'token-uji', tokenType: 'Bearer', expiresIn: 900 });
});
const isiVa = async (c: Context) => {
  const isi = await c.req.text();
  expect(c.req.header('authorization')).toBe('Bearer token-uji');
  expect(c.req.header('x-timestamp')).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+07:00$/);
  expect(c.req.header('x-signature')).toBe(tandaVa(c.req.path, 'token-uji', isi, c.req.header('x-timestamp')!));
  return JSON.parse(isi);
};
palsu.post('/virtual-accounts/bi-snap-va/v1.1/transfer-va/create-va', async c => {
  const i = await isiVa(c);
  if (vaRusak) return c.json({ responseCode: '5002700', responseMessage: 'General Error' }, 500);
  expect(i).toMatchObject({ partnerServiceId: '   12362', virtualAccountTrxType: 'C', totalAmount: { value: '105000.00', currency: 'IDR' }, additionalInfo: { channel: 'VIRTUAL_ACCOUNT_BRI', virtualAccountConfig: { reusableStatus: false } } });
  expect(i.virtualAccountName).toBe('Kaswar Bu Sitti Jaya');
  const jam = (new Date(i.expiredDate).getTime() - Date.now()) / 3_600_000; expect(jam).toBeGreaterThan(23.9); expect(jam).toBeLessThan(24.1);
  const customerNo = String(randomInt(1e10, 9e10));
  va.set(customerNo, { trxId: i.trxId, sebab: 'Pending', bayar: '105000.00' });
  return c.json({ responseCode: '2002700', virtualAccountData: { ...i, customerNo, virtualAccountNo: '00012362' + customerNo } });
});
palsu.post('/orders/v1.0/transfer-va/status', async c => {
  const i = await isiVa(c), v = va.get(i.customerNo)!;
  expect(i.virtualAccountNo).toBe('   12362' + i.customerNo);
  return c.json({ responseCode: '2002600', virtualAccountData: { paymentFlagReason: { english: v.sebab }, partnerServiceId: i.partnerServiceId, customerNo: i.customerNo, paidAmount: { value: v.bayar, currency: 'IDR' } }, additionalInfo: { trxId: v.trxId } });
});
// QRIS lewat SNAP, dan kode bayar toko dengan tanda tangan yang sama seperti halaman DOKU.
const qrUji = (n: number) => qrisBernominal('00020101021126570011ID.DANA.WWW011893600915302259148102090225914810303UMI51440014ID.CO.QRIS.WWW0215ID10200176114730303UMI5204581253033605802ID5922Warung Sayur Bu Sugeng6010Kab. Demak610559567630458C7', n);
const qrisDoku = new Map<string, { order: string; status: string; bayar: string }>();
let qrRusak = '';
palsu.post('/snap-adapter/b2b/v1.0/qr/qr-mpm-generate', async c => {
  const i = await isiVa(c), referenceNo = 'R' + randomInt(1e9, 9e9);
  expect(i).toMatchObject({ amount: { value: '105000.00', currency: 'IDR' }, merchantId: '8812', terminalId: 'KASWAR01', additionalInfo: { postalCode: '60123', feeType: '1' } });
  qrisDoku.set(referenceNo, { order: i.partnerReferenceNo, status: '03', bayar: '105000.00' });
  return c.json({ responseCode: '2004700', referenceNo, partnerReferenceNo: i.partnerReferenceNo, qrContent: qrRusak || qrUji(105000) });
});
palsu.post('/snap-adapter/b2b/v1.0/qr/qr-mpm-query', async c => {
  const i = await isiVa(c), q = qrisDoku.get(i.originalReferenceNo)!;
  expect(i).toEqual({ originalReferenceNo: i.originalReferenceNo, originalPartnerReferenceNo: q.order, serviceCode: '47', merchantId: '8812' });
  return c.json({ responseCode: '2005100', originalPartnerReferenceNo: q.order, latestTransactionStatus: q.status, amount: { value: q.bayar, currency: 'IDR' } });
});
for (const toko of ['alfa', 'indomaret']) palsu.post(`/${toko}-online-to-offline/v2/payment-code`, async c => {
  const isi = await c.req.text(), i = JSON.parse(isi);
  expect(c.req.header('signature')).toBe(tandaDoku(n => c.req.header(n), c.req.path, isi));
  expect(i).toMatchObject({ order: { amount: 105000 }, online_to_offline_info: { expired_time: 1440, reusable_status: false }, customer: { name: 'Bu Sitti Jaya' } });
  expect(i.indomaret_info?.receipt.description).toBe(toko === 'indomaret' ? 'Kaswar 1 tahun' : undefined);
  pesanan.set(i.order.invoice_number, { status: 'PENDING', amount: 105000 });
  return c.json({ order: { invoice_number: i.order.invoice_number }, online_to_offline_info: { payment_code: '60590000' + randomInt(1e7, 9e7) } });
});
const doku = serve({ fetch: palsu.fetch, port: 0 });
Object.assign(process.env, { DOKU_KLIEN: 'BRN-uji', DOKU_RAHASIA: 'SK-uji', WA_RAHASIA: 'rahasia', WA_TOKEN: 'token', WA_NOMOR: '6281234567890' });

const { app } = await import('../src/aplikasi.ts');
const { db } = await import('../src/db.ts');
const { pasangDb } = await import('../src/pasang-db.ts');
const { buatWarung } = await import('../src/warung-uji.ts');
const { buatPerangkat } = await import('../src/perangkat.ts');

beforeAll(async () => { process.env.DOKU_ALAMAT = `http://localhost:${(doku.address() as { port: number }).port}`; await pasangDb(); });
afterAll(async () => { doku.close(); await db.end(); });

/** Satu HP dengan kukinya sendiri. */
const hp = (kunci?: string) => {
  const kuki = new Map<string, string>(kunci ? [['kaswar', kunci]] : []);
  return async (method: string, path: string, isi?: unknown) => {
    const r = await app.request(path, { method, headers: { Cookie: [...kuki].map(k => k.join('=')).join('; ') }, body: isi === undefined ? undefined : JSON.stringify(isi) });
    for (const s of r.headers.getSetCookie()) { const [, n, v] = /^(\w+)=([^;]*)/.exec(s)!; if (v) kuki.set(n!, v); else kuki.delete(n!); expect(s).toMatch(/HttpOnly.*SameSite=Strict/); }
    const t = await r.text();
    return { status: r.status, isi: t && r.headers.get('content-type')?.includes('json') ? JSON.parse(t) : t };
  };
};
type Hp = ReturnType<typeof hp>;
const nomor = () => '620' + randomInt(1e9, 9e9);
const kirimWa = (body: string, dari: { from?: string; from_user_id?: string }, rahasia = 'rahasia') => {
  const isi = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { contacts: [{ user_id: dari.from_user_id }], messages: [{ ...dari, type: 'text', text: { body } }] } }] }] });
  return app.request('/api/wa', { method: 'POST', body: isi, headers: { 'X-Hub-Signature-256': 'sha256=' + createHmac('sha256', rahasia).update(isi).digest('hex') } });
};
const verifikasi = async (h: Hp, dari: Parameters<typeof kirimWa>[1]) => {
  const { isi } = await h('POST', '/api/masuk/mulai');
  expect((await kirimWa(new URL(isi.tautan).searchParams.get('text')!, dari)).status).toBe(200);
  return isi.kode as string;
};
const DATA = { warung: 'Warung Bu Sitti', alamat: '', pemilik: 'Bu Sitti', pin: '4821' };
const daftar = async (dari: Parameters<typeof kirimWa>[1]) => { const h = hp(); await verifikasi(h, dari); expect((await h('POST', '/api/masuk/daftar', DATA)).status).toBe(204); return h; };

test('daftar lewat WhatsApp, lalu masuk lagi dari HP lain', async () => {
  const wa = nomor(), a = hp();
  expect((await a('POST', '/api/masuk/daftar', DATA)).status).toBe(401);
  await a('POST', '/api/masuk/mulai');
  expect((await a('GET', '/api/masuk/tunggu')).isi.keadaan).toBe('tunggu');
  expect((await a('POST', '/api/masuk/daftar', DATA)).status).toBe(401); // kodenya belum dikirim
  const kode = await verifikasi(a, { from: wa, from_user_id: 'ID.' + wa });
  await kirimWa(kode, { from: nomor() }); // pengirim kedua tidak bisa merebut
  expect((await a('GET', '/api/masuk/tunggu')).isi).toEqual({ cara: { google: false, wa: true }, keadaan: 'cocok', warung: null, email: null });
  expect((await a('POST', '/api/masuk/daftar', DATA)).status).toBe(204);
  expect((await a('GET', '/api/status')).isi).toEqual({ terbuka: true, warung: 'Warung Bu Sitti', alamat: '', orang: 'Bu Sitti', peran: 'pemilik', qris: false, aktif: false });
  expect((await a('POST', '/api/masuk/daftar', DATA)).status).toBe(401); // tiket sekali pakai
  expect((await a('GET', '/api/warung')).isi).toMatchObject({ wa, aktif: false });

  const b = hp();
  await verifikasi(b, { from: wa, from_user_id: 'ID.' + wa });
  expect((await b('GET', '/api/masuk/tunggu')).isi).toMatchObject({ keadaan: 'cocok', warung: 'Warung Bu Sitti' });
  expect((await b('POST', '/api/masuk/daftar', DATA)).isi.galat).toBe('sudah_punya');
  expect((await b('POST', '/api/masuk/warung', {})).status).toBe(204);
  expect((await b('GET', '/api/status')).isi.peran).toBeNull();
  expect((await b('GET', '/api/barang')).isi.galat).toBe('belum_pin');
});

test('satu orang hanya satu masa gratis, walau nomornya disembunyikan', async () => {
  const wa = nomor(), id = 'ID.' + wa;
  await daftar({ from: wa, from_user_id: id });
  for (const dari of [{ from_user_id: id }, { from: wa }]) {
    const h = hp(); await verifikasi(h, dari);
    expect((await h('POST', '/api/masuk/daftar', DATA)).isi.galat).toBe('sudah_punya');
  }
  const baru = nomor(), dua = [hp(), hp(), hp()]; // tiga HP mendaftar bersamaan dengan satu nomor
  for (const h of dua) await verifikasi(h, { from: baru, from_user_id: 'ID.' + baru });
  const hasil = await Promise.all(dua.map(h => h('POST', '/api/masuk/daftar', DATA)));
  expect(hasil.filter(h => h.status === 204)).toHaveLength(1);
});

test('kiriman WhatsApp palsu ditolak', async () => {
  const h = hp(), { isi } = await h('POST', '/api/masuk/mulai');
  expect((await kirimWa(isi.kode, { from: nomor() }, 'salah')).status).toBe(401);
  expect((await app.request('/api/wa', { method: 'POST', body: '{}' })).status).toBe(401);
  expect((await h('GET', '/api/masuk/tunggu')).isi.keadaan).toBe('tunggu');
  expect(await (await app.request('/api/wa?hub.mode=subscribe&hub.verify_token=token&hub.challenge=123')).text()).toBe('123');
  expect((await app.request('/api/wa?hub.mode=subscribe&hub.verify_token=x&hub.challenge=123')).status).toBe(403);
});

test('PIN: salah 5 kali ditahan, juga kalau ditebak bersamaan, dan pemilik bisa buat PIN baru', async () => {
  const wa = nomor(); await daftar({ from: wa });
  const h = hp(); await verifikasi(h, { from: wa }); await h('POST', '/api/masuk/warung', {});
  const [pemilik] = (await h('GET', '/api/orang')).isi;
  expect(Object.keys(pemilik)).toEqual(['id', 'nama', 'peran']);
  const tebak = await Promise.all(Array.from({ length: 20 }, (_, i) => h('POST', '/api/pin', { kasir_id: pemilik.id, pin: String(1000 + i) })));
  expect(tebak.filter(t => t.status === 403)).toHaveLength(5);
  expect(tebak.filter(t => t.status === 429)).toHaveLength(15);
  expect((await h('POST', '/api/pin', { kasir_id: pemilik.id, pin: DATA.pin })).isi.galat).toBe('ditahan'); // PIN benar pun ditahan
  const tahan = async () => (await db.query(`select round(extract(epoch from ditahan_sampai - now()) / 60)::int m from kasir where id = $1`, [pemilik.id])).rows[0].m;
  expect(await tahan()).toBe(15);
  await db.query(`update kasir set ditahan_sampai = now() - interval '1 second' where id = $1`, [pemilik.id]);
  for (let i = 0; i < 5; i++) await h('POST', '/api/pin', { kasir_id: pemilik.id, pin: '0000' });
  expect(await tahan()).toBe(30);

  await verifikasi(h, { from: wa });
  expect((await h('POST', '/api/masuk/warung', { pin_baru: '7777' })).status).toBe(204);
  expect((await h('GET', '/api/status')).isi.peran).toBe('pemilik');
  await h('POST', '/api/ganti-orang');
  expect((await h('POST', '/api/pin', { kasir_id: pemilik.id, pin: '7777' })).status).toBe(204);
});

test('kasir: undangan sekali pakai, tidak bisa masuk ke warung lain, dan langsung keluar saat dihapus', async () => {
  const w = await buatWarung(), lain = await buatWarung(), p = hp(w.pemilik), k = hp(), { kunci } = (await p('POST', '/api/undangan')).isi;
  const dewi = (await p('POST', '/api/kasir', { nama: 'Dewi', pin: '1111' })).isi;
  expect((await p('POST', '/api/kasir', { nama: 'dewi', pin: '1111' })).isi.galat).toBe('nama_dipakai');
  expect((await k('POST', '/api/masuk/undangan', { kunci })).status).toBe(204);
  expect((await hp()('POST', '/api/masuk/undangan', { kunci })).status).toBe(401);
  expect((await k('POST', '/api/pin', { kasir_id: lain.idKasir, pin: '5678' })).status).toBe(404);
  expect((await k('POST', '/api/pin', { kasir_id: dewi.id, pin: '1111' })).status).toBe(204);
  expect((await k('GET', '/api/status')).isi).toMatchObject({ orang: 'Dewi', peran: 'kasir' });
  await p('PATCH', `/api/kasir/${lain.idKasir}`, { pin: '9999' }); await p('DELETE', `/api/kasir/${lain.idKasir}`); await p('DELETE', `/api/kasir/${w.idPemilik}`);
  expect((await hp(lain.kasir)('GET', '/api/status')).isi.peran).toBe('kasir');
  await p('DELETE', `/api/kasir/${dewi.id}`);
  expect((await k('GET', '/api/status')).status).toBe(401); // HP-nya ikut putus, tidak bisa mencoba PIN orang lain
  const l = hp(await buatPerangkat(w.id, null));
  expect((await l('GET', '/api/status')).status).toBe(200);
  await p('POST', '/api/perangkat/keluarkan');
  expect((await l('GET', '/api/status')).status).toBe(401);
  expect((await p('GET', '/api/status')).isi.peran).toBe('pemilik');
  await p('POST', '/api/keluar');
  expect((await hp(w.pemilik)('GET', '/api/status')).status).toBe(401); // kuncinya ikut mati, bukan cuma kukinya
});

test('HP yang 60 hari tidak dipakai harus masuk lagi, yang dipakai terus tidak', async () => {
  const w = await buatWarung(), h = hp(w.pemilik), sejak = (n: number) => db.query(`update perangkat set terakhir = now() - $2 * interval '1 day' where warung_id = $1 and kasir_id = $3`, [w.id, n, w.idPemilik]);
  await sejak(59); expect((await h('GET', '/api/status')).status).toBe(200);
  const { rows } = await db.query(`select terakhir > now() - interval '1 minute' baru from perangkat where warung_id = $1 and kasir_id = $2`, [w.id, w.idPemilik]);
  expect(rows).toEqual([{ baru: true }]); // hitungannya mulai lagi dari hari ini
  await sejak(61); expect((await h('GET', '/api/status')).status).toBe(401);
});

const lapor = (order: string, status = 'SUCCESS', rahasia = 'SK-uji', klien = 'BRN-uji') => {
  const isi = JSON.stringify({ order: { invoice_number: order, amount: 105000 }, transaction: { status } });
  const h: Record<string, string> = { 'client-id': klien, 'request-id': 'kabar-1', 'request-timestamp': '2026-12-26T03:00:00Z' };
  return app.request('/api/doku', { method: 'POST', body: isi, headers: { ...h, signature: tandaDoku(n => h[n], '/api/doku', isi, rahasia) } });
};
const orderDari = (tautan: string) => tautan.slice('https://doku.uji/'.length);

test('perintah admin menunjukkan cara bayar DOKU mana yang aktif, tanpa mencatat tagihan', async () => {
  const { cobaCaraBayar } = await import('../src/aktivasi.ts');
  const hitung = async () => (await db.query('select count(*)::int n from pembayaran')).rows[0].n, dulu = await hitung(), hasil = [];
  for await (const c of cobaCaraBayar()) hasil.push(c);
  expect(hasil.filter(c => c.bisa).map(c => c.cara)).toEqual(['QRIS']);
  expect(hasil[0]!.jawaban).toContain('400');
  expect(await hitung()).toBe(dulu);
});

test('aktivasi: hanya terbuka kalau DOKU sendiri bilang lunas dan jumlahnya pas', async () => {
  const w = await buatWarung('Habis', 31), h = hp(w.pemilik), mulai = kaliBuat;
  expect((await h('GET', '/api/barang')).status).toBe(402);
  const qr = await Promise.all(Array.from({ length: 6 }, () => h('POST', '/api/aktivasi')));
  expect(new Set(qr.map(q => q.isi.tautan)).size).toBe(1);
  expect((await h('POST', '/api/aktivasi')).isi.tautan).toBe(qr[0]!.isi.tautan);
  expect(kaliBuat - mulai).toBe(1);
  const order = orderDari(qr[0]!.isi.tautan), terkunci = async () => expect((await h('GET', '/api/barang')).status).toBe(402);

  expect((await lapor(order, 'SUCCESS', 'SK-tebakan')).status).toBe(401); await terkunci();
  expect((await lapor(order, 'SUCCESS', 'SK-uji', 'BRN-lain')).status).toBe(401); await terkunci();
  expect((await app.request('/api/doku', { method: 'POST', body: '{}' })).status).toBe(401);
  expect((await lapor(order)).status).toBe(503); await terkunci(); // tanda tangan sah, tapi di DOKU masih pending: minta dikirim lagi
  expect((await lapor(order, 'PENDING')).status).toBe(200); await terkunci();
  pesanan.set(order, { status: 'FAILED', amount: 105000 }); await lapor(order, 'FAILED');
  expect((await h('POST', '/api/aktivasi')).isi.tautan).toBe(qr[0]!.isi.tautan); // gagal sekali masih bisa dicoba lagi di halaman yang sama
  pesanan.set(order, { status: 'SUCCESS', amount: 1 }); await lapor(order); await terkunci();
  pesanan.set(order, { status: 'SUCCESS', amount: '105000.00' });
  await Promise.all([lapor(order), lapor(order), h('GET', '/api/aktivasi')]);
  expect((await h('GET', '/api/barang')).status).toBe(200);
  expect((await hp(w.kasir)('GET', '/api/barang')).status).toBe(200);
  expect((await h('POST', '/api/aktivasi')).isi).toEqual({ lunas: true, tautan: null, habis: null, cara: [], bayar: null });
  expect((await h('GET', '/api/warung')).isi.aktif).toBe(true);
  await db.query(`update warung set mulai_gratis = now() - interval '10 years' where id = $1`, [w.id]);
  expect((await h('GET', '/api/barang')).status).toBe(200); // masa gratis tidak lagi menentukan
});

test('aktivasi berlaku setahun, dan perpanjangannya menyambung sisa masa aktif', async () => {
  const w = await buatWarung('Habis', 31), h = hp(w.pemilik);
  const bayar = async () => { const o = orderDari((await h('POST', '/api/aktivasi')).isi.tautan); pesanan.set(o, { status: 'SUCCESS', amount: 105000 }); await lapor(o); return o; };
  const sisa = async () => (await db.query(`select round(extract(epoch from aktif_sampai - now()) / 86400)::int hari from warung where id = $1`, [w.id])).rows[0].hari;
  const sampai = (jarak: string) => db.query('update warung set aktif_sampai = now() + $2::interval where id = $1', [w.id, jarak]);
  await bayar();
  expect([365, 366]).toContain(await sisa());
  expect((await h('GET', '/api/warung')).isi).toMatchObject({ aktif: true, bisa_bayar: false });

  await sampai('20 days'); // masih terbuka, tapi sudah boleh diperpanjang
  expect((await h('GET', '/api/warung')).isi).toMatchObject({ aktif: true, bisa_bayar: true });
  const kedua = await bayar();
  expect([385, 386]).toContain(await sisa());
  await sampai('20 days'); await lapor(kedua);
  expect(await sisa()).toBe(20); // kabar lama yang datang lagi tidak menambah setahun
  expect((await h('GET', '/api/warung')).isi.dobel).toBeNull();

  await sampai('-1 minute');
  expect((await h('GET', '/api/barang')).status).toBe(402);
  expect((await h('GET', '/api/apk')).status).toBe(402);
  await bayar();
  expect((await h('GET', '/api/barang')).status).toBe(200);
  expect([365, 366]).toContain(await sisa());
});

test('aktivasi: tanpa webhook pun terbuka, halaman kedaluwarsa diganti, dan bayar telat tetap dihitung', async () => {
  const w = await buatWarung('Habis', 31), h = hp(await buatPerangkat(w.id, null)); // boleh dibayar dari HP mana saja di warung itu
  const satu = orderDari((await h('POST', '/api/aktivasi')).isi.tautan);
  pesanan.set(satu, { status: 'EXPIRED', amount: 105000 });
  await db.query(`update pembayaran set habis = now() - interval '1 minute' where order_id = $1`, [satu]);
  const dua = orderDari((await h('POST', '/api/aktivasi')).isi.tautan);
  expect(dua).not.toBe(satu);
  pesanan.set(satu, { status: 'SUCCESS', amount: '105000.00' });
  await lapor(satu);
  expect((await h('GET', '/api/aktivasi')).isi.lunas).toBe(true);
  const milik = hp(w.pemilik), dobel = async () => (await milik('GET', '/api/warung')).isi.dobel;
  expect(await dobel()).toBeNull();
  pesanan.set(dua, { status: 'SUCCESS', amount: '105000.00' }); await lapor(dua); await lapor(dua);
  expect(await dobel()).toBe(dua); // pemilik diberi tahu, dan masuk daftar yang harus dikembalikan
  await db.query('update pembayaran set dikembalikan = now() where order_id = $1', [dua]);
  expect(await dobel()).toBeNull();

  const x = await buatWarung('Habis', 31), g = hp(x.pemilik), tiga = orderDari((await g('POST', '/api/aktivasi')).isi.tautan);
  pesanan.set(tiga, { status: 'SUCCESS', amount: '105000.00' });
  expect((await g('GET', '/api/aktivasi')).isi.lunas).toBe(true);
});

const kabarVa = (nomor: string, jumlah = '105000.00', rahasia = 'SK-uji', trxId = va.get(nomor.slice(5))!.trxId) => {
  const isi = JSON.stringify({ partnerServiceId: '   12362', customerNo: nomor.slice(5), virtualAccountNo: '   ' + nomor, virtualAccountName: 'Kaswar', trxId, paymentRequestId: 'p-1', paidAmount: { value: jumlah, currency: 'IDR' }, additionalInfo: { channel: 'VIRTUAL_ACCOUNT_BRI' } });
  const waktu = '2026-12-26T10:00:00+07:00';
  return app.request('/api/doku', { method: 'POST', body: isi, headers: { authorization: 'Bearer apa-saja', 'x-timestamp': waktu, 'x-signature': tandaVa('/api/doku', 'apa-saja', isi, waktu, rahasia) } });
};

test('aktivasi: nomor bank tampil di Kaswar, dan hanya uang yang pas yang membuka', async () => {
  const w = await buatWarung('Bu Sitti* Jaya', 31), h = hp(w.pemilik), terkunci = async () => expect((await h('GET', '/api/barang')).status).toBe(402);
  expect((await h('GET', '/api/aktivasi')).isi.cara).toEqual([]); // sebelum diatur, semuanya lewat halaman DOKU
  expect((await h('POST', '/api/aktivasi', { cara: 'BRI' })).status).toBe(400);
  process.env.DOKU_KUNCI_PRIBADI = Buffer.from(rsa.privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64');
  process.env.DOKU_BANK = 'BRI=12362 Ngawur=1 BNI=abc';
  expect((await h('GET', '/api/aktivasi')).isi).toEqual({ lunas: false, tautan: null, habis: null, cara: ['BRI'], bayar: null });
  expect((await h('POST', '/api/aktivasi', { cara: 'BNI' })).status).toBe(400);

  vaRusak = true;
  expect((await h('POST', '/api/aktivasi', { cara: 'BRI' })).isi.pesan).toContain('Pilih cara bayar yang lain');
  vaRusak = false;
  const buat = await Promise.all(Array.from({ length: 5 }, () => h('POST', '/api/aktivasi', { cara: 'BRI' }))), nomor: string = buat[0]!.isi.bayar.kode;
  expect(nomor).toMatch(/^12362\d{11}$/); // tanpa nol atau spasi isian
  expect(new Set(buat.map(b => b.isi.bayar.kode)).size).toBe(1);
  expect((await h('GET', '/api/aktivasi')).isi.bayar).toEqual({ cara: 'BRI', kode: nomor });
  expect((await h('POST', '/api/aktivasi')).isi.tautan).toContain('https://doku.uji/'); // pindah ke halaman DOKU
  expect((await h('POST', '/api/aktivasi', { cara: 'BRI' })).isi.bayar.kode).toBe(nomor); // kembali: nomornya tetap
  expect(kaliToken).toBe(1);

  expect((await kabarVa(nomor, '105000.00', 'SK-tebakan')).status).toBe(401); await terkunci();
  expect((await kabarVa(nomor, '1.00')).status).toBe(200); await terkunci();
  expect((await kabarVa(nomor, '105000.00', 'SK-uji', 'KSWtidakada')).status).toBe(200); await terkunci();
  const r = await Promise.all([kabarVa(nomor), kabarVa(nomor)]);
  expect((await r[0]!.json()).responseCode).toBe('2002500');
  expect((await h('GET', '/api/barang')).status).toBe(200);
});

test('aktivasi: VA tanpa kabar pun terbuka setelah DOKU ditanya, status aneh dan jumlah kurang tidak', async () => {
  const coba = async (sebab: string, bayar = '105000.00') => {
    const w = await buatWarung('Bu Sitti Jaya', 31), h = hp(w.pemilik), nomor: string = (await h('POST', '/api/aktivasi', { cara: 'BRI' })).isi.bayar.kode;
    Object.assign(va.get(nomor.slice(5))!, { sebab, bayar });
    return (await h('GET', '/api/aktivasi')).isi.lunas;
  };
  expect([await coba('Success'), await coba('Pending'), await coba('Success', '1000.00'), await coba('Entah')]).toEqual([true, false, false, false]);
});

const orderBaru = async (warung: string) => (await db.query<{ order_id: string }>(`select order_id from pembayaran where warung_id = $1 and status = 'tunggu' order by dibuat desc limit 1`, [warung])).rows[0]!.order_id;

test('aktivasi: QRIS tampil di Kaswar begitu dinyalakan, dan DOKU yang menentukan lunasnya', async () => {
  process.env.DOKU_QRIS = '8812 60123';
  const mulai = async () => { const w = await buatWarung('Bu Sitti Jaya', 31); return { w, h: hp(w.pemilik) }; };
  const { w, h } = await mulai(), kabar = (order: string) => app.request(`/api/doku?INVOICE=${order}&TXNSTATUS=S&AMOUNT=105000`, { method: 'POST', body: '{}' });
  expect((await h('GET', '/api/aktivasi')).isi.cara).toEqual(['QRIS', 'BRI']);
  for (const rusak of [qrUji(1000), qrUji(105000).slice(0, -1) + 'Z', 'halo']) { qrRusak = rusak; expect((await h('POST', '/api/aktivasi', { cara: 'QRIS' })).status).toBe(502); }
  qrRusak = '';
  const satu = (await h('POST', '/api/aktivasi', { cara: 'QRIS' })).isi;
  expect(satu.bayar).toEqual({ cara: 'QRIS', kode: qrUji(105000) });
  const order = await orderBaru(w.id), q = [...qrisDoku.values()].find(x => x.order === order)!;
  expect((await kabar(order)).status).toBe(401); // kabarnya bilang berhasil, DOKU bilang belum
  expect((await kabar('KSWtidakada')).status).toBe(401);
  expect((await h('GET', '/api/barang')).status).toBe(402);
  q.status = '00';
  expect((await h('POST', '/api/aktivasi', { cara: 'BRI' })).isi.lunas).toBe(true); // pindah cara setelah bayar: tidak ditagih lagi
  expect((await kabar(order)).status).toBe(200);
  expect((await h('GET', '/api/barang')).status).toBe(200);

  const coba = async (ubah: object) => { const x = await mulai(); await x.h('POST', '/api/aktivasi', { cara: 'QRIS' }); const o = await orderBaru(x.w.id); Object.assign([...qrisDoku.values()].find(v => v.order === o)!, ubah); return (await kabar(o)).status; };
  expect([await coba({ status: '00' }), await coba({ status: '00', bayar: '1000.00' }), await coba({ status: '04' })]).toEqual([200, 401, 401]);
});

test('aktivasi: kode Alfamart dan Indomaret tampil di Kaswar', async () => {
  process.env.DOKU_TOKO = 'Alfamart Indomaret Warteg';
  for (const cara of ['Alfamart', 'Indomaret']) {
    const w = await buatWarung('Bu Sitti* Jaya', 31), h = hp(w.pemilik);
    expect((await h('GET', '/api/aktivasi')).isi.cara).toEqual(['QRIS', 'BRI', 'Alfamart', 'Indomaret']);
    const { bayar } = (await h('POST', '/api/aktivasi', { cara })).isi, order = await orderBaru(w.id);
    expect(bayar).toEqual({ cara, kode: expect.stringMatching(/^60590000\d{8}$/) });
    expect((await h('POST', '/api/aktivasi', { cara })).isi.bayar).toEqual(bayar);
    expect((await lapor(order)).status).toBe(503);
    pesanan.set(order, { status: 'SUCCESS', amount: 105000 });
    expect((await lapor(order)).status).toBe(200);
    expect((await h('GET', '/api/barang')).status).toBe(200);
  }
});

test('salinan dan penghapusan: isinya hanya warung itu, juga saat terkunci, dan warung lain tidak tersentuh', async () => {
  const admin = (...a: string[]) => execFileSync(process.execPath, ['apps/server/src/admin.ts', ...a], { encoding: 'utf8', env: { ...process.env, ALAMAT: 'https://kaswar.uji' } });
  const isi = async (nama: string) => {
    const w = await buatWarung(nama), h = hp(w.pemilik), b = crypto.randomUUID(), o = crypto.randomUUID(), satu = { id: b, nama: `Kopi <b>${nama}</b>`, kategori: 'Minuman', satuan: 'sachet', kode: null, harga: 2000, harga_beli: 1500, stok: 10, batas_tipis: 1, gambar: null };
    const kirim = async (m: string, p: string, x: unknown) => { const r = await h(m, p, x); expect([p, r.status < 300, r.isi?.pesan]).toEqual([p, true, undefined]); };
    await kirim('POST', '/api/barang', satu);
    await kirim('POST', '/api/kasbon', { id: o, nama: `Bu ${nama}`, wa: '', janji: null, utang: { id: crypto.randomUUID(), jumlah: 9000 } });
    await kirim('POST', `/api/kasbon/${o}/bayar`, { id: crypto.randomUUID(), jumlah: 1000, cara: 'tunai' });
    await kirim('POST', '/api/transaksi', { id: crypto.randomUUID(), total: 4000, cara: 'tunai', diterima: 4000, orang_id: null, isi: [{ barang_id: b, jumlah: 2, harga: 2000 }] });
    await kirim('POST', '/api/kas-keluar', { id: crypto.randomUUID(), jumlah: 500, untuk: 'Es batu' });
    await db.query(`insert into foto_barang values ($1, $2, 'image/webp', 'x')`, [w.id, b]);
    await db.query(`insert into pulsa (id, warung_id, transaksi_id, jenis, ket, nomor, harga, modal) select $2, $1, id, 'pulsa', '10 ribu', '0812', 12000, 10500 from transaksi where warung_id = $1`, [w.id, b]);
    await db.query('insert into saldo_pulsa values ($1, 5000, 0)', [w.id]);
    await db.query(`insert into isi_saldo (id, warung_id, kasir_id, jumlah, sebab) values ($2, $1, $3, 5000, 'isi')`, [w.id, b, w.idPemilik]);
    await db.query(`insert into usulan_katalog values ($2, $1, 'x', 'pcs')`, [w.id, 'K' + b]);
    await db.query('insert into pembayaran (order_id, warung_id, jumlah) values ($2, $1, 105000)', [w.id, 'HAPUS' + b.slice(0, 8)]);
    return w;
  };
  const w = await isi('Satu'), lain = await isi('Dua');
  await db.query(`update warung set mulai_gratis = now() - interval '40 days' where id = $1`, [w.id]); // terkunci pun haknya tetap ada

  const tautan = admin('salinan', w.wa).match(/https:\/\/kaswar\.uji(\/api\/salinan\?k=\S+)/)![1]!, r = await app.request(tautan), html = await r.text();
  expect([r.status, r.headers.get('content-disposition')]).toEqual([200, 'attachment; filename="salinan-kaswar.html"']);
  for (const x of ['Bu Satu', 'Es batu', '10 ribu', w.wa, 'Kopi &#60;b&#62;Satu', ' x 2 @ 2000']) expect(html).toContain(x);
  expect(html).not.toContain('Dua'); expect(html).not.toContain('<b>');
  expect(html).not.toContain('(0)</h2><table>');
  expect((await app.request('/api/salinan?k=tebakan')).status).toBe(404);
  expect((await hp()('POST', '/api/masuk/undangan', { kunci: tautan.split('k=')[1] })).status).toBe(401); // bukan tautan untuk masuk
  await db.query(`update undangan set habis = now() - interval '1 second' where warung_id = $1`, [w.id]);
  expect((await app.request(tautan)).status).toBe(404);

  const tabel = (await db.query<{ t: string }>(`select c.table_name t from information_schema.columns c join information_schema.tables x using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'warung_id' and x.table_type = 'BASE TABLE'`)).rows.map(x => x.t);
  const sisa = async (id: string) => { const n: Record<string, number> = {}; for (const t of tabel) n[t] = (await db.query(`select count(*) n from ${t} where warung_id = $1`, [id])).rows[0].n; return n; };
  const dulu = await sisa(lain.id);
  expect(admin('hapus', w.wa)).toContain('BELUM dihapus: Satu, 1 transaksi, 1 barang');
  expect(admin('hapus', w.wa, 'Dua')).toContain('BELUM dihapus');
  expect(admin('hapus', w.wa, 'Satu')).toContain('Selesai');
  expect(Object.values(await sisa(w.id)).every(n => n === 0)).toBe(true); // tabel baru yang lupa ditambahkan ke daftar akan gagal di sini
  expect((await db.query('select 1 from akun where wa = $1', [w.wa])).rowCount).toBe(0);
  expect(await sisa(lain.id)).toEqual(dulu);
  expect((await hp(w.pemilik)('GET', '/api/status')).status).toBe(401);
}, 30_000);
