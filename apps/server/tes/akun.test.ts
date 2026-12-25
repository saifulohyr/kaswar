import { createHash, createHmac, randomInt } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { afterAll, beforeAll, expect, test } from 'vitest';

// Midtrans palsu. Bentuk jawabannya mengikuti dokumen resmi, tapi belum dicoba ke sandbox sungguhan.
const pesanan = new Map<string, { transaction_status: string; gross_amount: string }>();
let kaliBuat = 0;
const palsu = new Hono();
palsu.post('/v2/charge', async c => {
  expect(c.req.header('authorization')).toBe('Basic ' + btoa('kunci-uji:'));
  const { transaction_details: t, payment_type } = await c.req.json<{ transaction_details: { order_id: string; gross_amount: number }; payment_type: string }>();
  expect([t.gross_amount, payment_type]).toEqual([99000, 'qris']);
  kaliBuat++;
  pesanan.set(t.order_id, { transaction_status: 'pending', gross_amount: '99000.00' });
  return c.json({ status_code: '201', order_id: t.order_id, transaction_status: 'pending', qr_string: '00020101QR' + t.order_id });
});
palsu.get('/v2/:id/status', c => { const p = pesanan.get(c.req.param('id')); return c.json(p ? { status_code: '200', order_id: c.req.param('id'), ...p } : { status_code: '404' }); });
const midtrans = serve({ fetch: palsu.fetch, port: 0 });
Object.assign(process.env, { MIDTRANS_KUNCI: 'kunci-uji', WA_RAHASIA: 'rahasia', WA_TOKEN: 'token', WA_NOMOR: '6281234567890' });

const { app } = await import('../src/aplikasi.ts');
const { db } = await import('../src/db.ts');
const { pasangDb } = await import('../src/pasang-db.ts');
const { buatWarung } = await import('../src/warung-uji.ts');
const { buatPerangkat } = await import('../src/perangkat.ts');

beforeAll(async () => { process.env.MIDTRANS_ALAMAT = `http://localhost:${(midtrans.address() as { port: number }).port}`; await pasangDb(); });
afterAll(async () => { midtrans.close(); await db.end(); });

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
  expect((await a('GET', '/api/status')).isi).toEqual({ terbuka: true, warung: 'Warung Bu Sitti', alamat: '', orang: 'Bu Sitti', peran: 'pemilik', qris: false, notif: false });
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
  expect((await k('GET', '/api/barang')).isi.galat).toBe('belum_pin');
  await p('POST', '/api/perangkat/keluarkan');
  expect((await k('GET', '/api/status')).status).toBe(401);
  expect((await p('GET', '/api/status')).isi.peran).toBe('pemilik');
  await p('POST', '/api/keluar');
  expect((await hp(w.pemilik)('GET', '/api/status')).status).toBe(401); // kuncinya ikut mati, bukan cuma kukinya
});

const lapor = (order: string, status = 'settlement', kunci = 'kunci-uji') => app.request('/api/midtrans', { method: 'POST', body: JSON.stringify({
  order_id: order, status_code: '200', gross_amount: '99000.00', transaction_status: status, signature_key: createHash('sha512').update(`${order}20099000.00${kunci}`).digest('hex') }) });
const orderDari = (qr: string) => qr.slice('00020101QR'.length);

test('aktivasi: hanya terbuka kalau Midtrans sendiri bilang lunas dan jumlahnya pas', async () => {
  const w = await buatWarung('Habis', 31), h = hp(w.pemilik), mulai = kaliBuat;
  expect((await h('GET', '/api/barang')).status).toBe(402);
  const qr = await Promise.all(Array.from({ length: 6 }, () => h('POST', '/api/aktivasi')));
  expect(new Set(qr.map(q => q.isi.qr)).size).toBe(1);
  expect((await h('POST', '/api/aktivasi')).isi.qr).toBe(qr[0]!.isi.qr);
  expect(kaliBuat - mulai).toBe(1);
  const order = orderDari(qr[0]!.isi.qr), terkunci = async () => expect((await h('GET', '/api/barang')).status).toBe(402);

  expect((await lapor(order, 'settlement', 'kunci-tebakan')).status).toBe(401); await terkunci();
  expect((await lapor(order)).status).toBe(200); await terkunci(); // tanda tangan sah, tapi di Midtrans masih pending
  pesanan.set(order, { transaction_status: 'settlement', gross_amount: '1.00' }); await lapor(order); await terkunci();
  pesanan.set(order, { transaction_status: 'settlement', gross_amount: '99000.00' });
  await Promise.all([lapor(order), lapor(order), h('GET', '/api/aktivasi')]);
  expect((await h('GET', '/api/barang')).status).toBe(200);
  expect((await hp(w.kasir)('GET', '/api/barang')).status).toBe(200);
  expect((await h('POST', '/api/aktivasi')).isi).toEqual({ lunas: true, qr: null, habis: null });
  expect((await h('GET', '/api/warung')).isi.aktif).toBe(true);
  await db.query(`update warung set mulai_gratis = now() - interval '10 years' where id = $1`, [w.id]);
  expect((await h('GET', '/api/barang')).status).toBe(200); // seumur hidup
});

test('aktivasi: tanpa webhook pun terbuka, QR kedaluwarsa diganti, dan bayar telat tetap dihitung', async () => {
  const w = await buatWarung('Habis', 31), h = hp(await buatPerangkat(w.id, null)); // boleh dibayar dari HP mana saja di warung itu
  const satu = orderDari((await h('POST', '/api/aktivasi')).isi.qr);
  pesanan.set(satu, { transaction_status: 'expire', gross_amount: '99000.00' });
  await db.query(`update pembayaran set habis = now() - interval '1 minute' where order_id = $1`, [satu]);
  const dua = orderDari((await h('POST', '/api/aktivasi')).isi.qr);
  expect(dua).not.toBe(satu);
  pesanan.set(satu, { transaction_status: 'settlement', gross_amount: '99000.00' });
  await lapor(satu);
  expect((await h('GET', '/api/aktivasi')).isi.lunas).toBe(true);

  const x = await buatWarung('Habis', 31), g = hp(x.pemilik), tiga = orderDari((await g('POST', '/api/aktivasi')).isi.qr);
  pesanan.set(tiga, { transaction_status: 'settlement', gross_amount: '99000.00' });
  expect((await g('GET', '/api/aktivasi')).isi.lunas).toBe(true);
});
