import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { bacaQris, qrisBernominal } from '@kaswar/inti/qris';
import { app } from '../src/aplikasi.ts';
import { db } from '../src/db.ts';
import { pasangDb } from '../src/pasang-db.ts';
import { buatWarung } from '../src/warung-uji.ts';
import { crc, qrisUji } from './qris-uji.ts';

beforeAll(pasangDb);
afterAll(() => db.end());

type W = Awaited<ReturnType<typeof buatWarung>>;
const minta = async (kunci: string, method: string, path: string, isi?: unknown, bearer = false) => {
  const r = await app.request(path, { method, headers: bearer ? { Authorization: `Bearer ${kunci}` } : { Cookie: `kaswar=${kunci}` }, body: isi === undefined ? undefined : JSON.stringify(isi) });
  const t = await r.text();
  return { status: r.status, isi: t ? JSON.parse(t) : undefined };
};
const lancar = async (...a: Parameters<typeof minta>) => { const r = await minta(...a); expect([a[1], a[2], r.status, r.isi?.pesan]).toEqual([a[1], a[2], expect.toSatisfy((s: number) => s < 300), undefined]); return r.isi; };
const barang = async (w: W, x = {}) => lancar(w.pemilik, 'POST', '/api/barang', { id: randomUUID(), nama: 'Mi goreng', kategori: 'Makanan', satuan: 'bungkus', kode: null, harga: 5000, harga_beli: 3000, batas_tipis: 5, gambar: null, stok: 100, ...x });
const jual = (b: { id: string; harga: number }, jumlah: number, x: object = {}) => ({ id: randomUUID(), total: b.harga * jumlah, cara: 'tunai', diterima: b.harga * jumlah, orang_id: null, isi: [{ barang_id: b.id, jumlah }], ...x });
const qris = { cara: 'qris', diterima: null };
const stok = async (w: W, id: string) => (await lancar(w.kasir, 'GET', '/api/barang')).find((b: { id: string }) => b.id === id).stok;
const orangBaru = async (w: W, nama: string, x = {}) => { const id = randomUUID(); await lancar(w.kasir, 'POST', '/api/kasbon', { id, nama, wa: '0812-3456-789', janji: null, ...x }); return id; };
const utang = async (w: W, id: string) => (await lancar(w.kasir, 'GET', '/api/kasbon')).find((o: { id: string }) => o.id === id);

test('shift: uang di laci dihitung dari semua yang masuk dan keluar', async () => {
  const w = await buatWarung(), b = await barang(w), awal = (await lancar(w.kasir, 'GET', '/api/shift')).id;
  await lancar(w.kasir, 'POST', '/api/shift/tutup', { id: awal, uang_akhir: 0 });
  expect((await minta(w.kasir, 'POST', '/api/transaksi', jual(b, 1))).isi.galat).toBe('belum_shift');
  expect(await stok(w, b.id)).toBe(100);
  const buka = await Promise.all([w.pemilik, w.kasir].map(k => lancar(k, 'POST', '/api/shift', { id: randomUUID(), uang_awal: 50000 })));
  expect(buka[0].id).toBe(buka[1].id); // dua HP membuka bersamaan, shiftnya satu
  const id = buka[0].id, o = await orangBaru(w, 'Pak Rahmat', { utang: { id: randomUUID(), jumlah: 20000 } });
  await lancar(w.kasir, 'POST', '/api/transaksi', jual(b, 4, { diterima: 50000 }));
  const batal = jual(b, 1); await lancar(w.kasir, 'POST', '/api/transaksi', batal); await lancar(w.pemilik, 'POST', `/api/transaksi/${batal.id}/batal`);
  const keluar = { id: randomUUID(), jumlah: 7000, untuk: 'Es batu' }; await lancar(w.kasir, 'POST', '/api/kas-keluar', keluar); await lancar(w.kasir, 'POST', '/api/kas-keluar', keluar);
  await lancar(w.kasir, 'POST', `/api/kasbon/${o}/bayar`, { id: randomUUID(), jumlah: 5000, cara: 'tunai' });
  await lancar(w.kasir, 'POST', `/api/kasbon/${o}/bayar`, { id: randomUUID(), jumlah: 6000, cara: 'qris' });
  expect(await lancar(w.kasir, 'GET', '/api/shift')).toMatchObject({ uang_awal: 50000, tunai: 25000, batal: 5000, kasbon: 5000, keluar: 7000, qris: 6000, seharusnya: 68000, daftar_keluar: [{ untuk: 'Es batu', kasir: 'Ani' }] });

  // Jualan yang datang bersamaan dengan tutup shift: masuk hitungan, atau ditolak. Tidak boleh hilang di antaranya.
  const [t, ...j] = await Promise.all([minta(w.kasir, 'POST', '/api/shift/tutup', { id, uang_akhir: 70000 }), ...Array.from({ length: 12 }, () => minta(w.kasir, 'POST', '/api/transaksi', jual(b, 1)))]);
  expect(t!.isi).toMatchObject({ uang_akhir: 70000, seharusnya: 68000 + 5000 * j.filter(x => x.status === 200).length });
  expect(await lancar(w.kasir, 'GET', '/api/shift')).toBeNull();
  expect((await lancar(w.pemilik, 'GET', '/api/setoran'))[0]).toEqual(t!.isi);

  // Belanja shift lama dibatalkan: uangnya keluar dari laci shift baru, setoran lama tidak berubah.
  await lancar(w.kasir, 'POST', '/api/shift', { id: randomUUID(), uang_awal: 100000 });
  const lama = (await lancar(w.pemilik, 'GET', '/api/transaksi')).find((x: { total: number; status: string }) => x.total === 20000);
  await lancar(w.pemilik, 'POST', `/api/transaksi/${lama.id}/batal`);
  expect((await lancar(w.kasir, 'GET', '/api/shift')).seharusnya).toBe(80000);
  expect((await lancar(w.pemilik, 'GET', '/api/setoran'))[0]).toEqual(t!.isi);
});

test('kasbon: belanja, bayar sebagian, lunas, batal, dan kiriman ganda', async () => {
  const w = await buatWarung(), lain = await buatWarung(), b = await barang(w), o = await orangBaru(w, 'Bu Tini', { janji: '2026-12-31' });
  expect((await minta(w.kasir, 'POST', '/api/kasbon', { id: randomUUID(), nama: 'bu tini', wa: '', janji: null })).isi.galat).toBe('nama_dipakai');
  expect((await minta(w.kasir, 'POST', '/api/transaksi', jual(b, 1, { cara: 'kasbon', diterima: null }))).status).toBe(400);
  const j = jual(b, 3, { cara: 'kasbon', diterima: null, orang_id: o });
  await Promise.all([1, 2, 3].map(() => lancar(w.kasir, 'POST', '/api/transaksi', j)));
  expect(await utang(w, o)).toEqual({ id: o, nama: 'Bu Tini', wa: '628123456789', janji: '2026-12-31', utang: 15000 });
  expect(await stok(w, b.id)).toBe(97);
  const bayar = { id: randomUUID(), jumlah: 4000, cara: 'tunai' };
  await Promise.all([1, 2, 3].map(() => lancar(w.kasir, 'POST', `/api/kasbon/${o}/bayar`, bayar)));
  expect((await utang(w, o)).utang).toBe(11000);
  expect((await minta(w.kasir, 'POST', `/api/kasbon/${o}/bayar`, { ...bayar, id: randomUUID(), jumlah: 11001 })).isi.galat).toBe('kelebihan');
  const dua = await Promise.all([1, 2].map(() => minta(w.kasir, 'POST', `/api/kasbon/${o}/bayar`, { id: randomUUID(), jumlah: 11000, cara: 'tunai' })));
  expect(dua.map(d => d.status).sort()).toEqual([204, 409]);
  expect(await utang(w, o)).toMatchObject({ utang: 0, janji: null });
  await lancar(w.pemilik, 'POST', `/api/transaksi/${j.id}/batal`);
  expect((await utang(w, o)).utang).toBe(-15000); // sudah telanjur dibayar, jadi warung yang berutang
  expect((await lancar(w.kasir, 'GET', `/api/kasbon/${o}`)).map((c: { jenis: string; jumlah: number }) => [c.jenis, c.jumlah])).toEqual([['bayar', 11000], ['bayar', 4000], ['batal', 15000]]);
  for (const [m, p, i] of [['GET', '', undefined], ['PATCH', '', { nama: 'X', wa: '', janji: null }], ['POST', '/utang', { id: randomUUID(), jumlah: 1 }], ['POST', '/bayar', { ...bayar, id: randomUUID() }]] as const) {
    const r = await minta(lain.pemilik, m, `/api/kasbon/${o}${p}`, i);
    expect(m === 'GET' ? r.isi : r.status).toEqual(m === 'GET' ? [] : 404);
  }
});

test('isi QRIS: dibaca, diberi nominal, dan yang salah ditolak', () => {
  const q = qrisUji('ID1020304050607', 'WARUNG BU SITTI');
  expect(bacaQris(q)).toEqual({ id: 'ID1020304050607', nama: 'WARUNG BU SITTI', kota: 'SUMENEP' });
  expect(crc("123456789")).toBe("29B1"); // angka uji baku CRC-16/CCITT-FALSE
  const n = qrisBernominal(q, 12500);
  expect(n).toContain('010212'); expect(n).toContain('5303360' + '540512500' + '5802ID');
  expect(qrisBernominal(q, 12500)).toBe(n);
  expect(bacaQris(n)).toEqual({ salah: 'Ini QRIS sekali pakai. Pakai QRIS yang dipajang di warung.' });
  for (const s of ['', 'https://contoh.id', q.slice(0, -1) + (q.endsWith('0') ? '1' : '0'), q.replace('SITTI', 'SITTA'), q.slice(0, 60), '000201' + '9'.repeat(400)]) expect(bacaQris(s)).toHaveProperty('salah');
});

const pasang = async (w: W, id = 'ID' + randomUUID().slice(0, 13)) => { await lancar(w.pemilik, 'PUT', '/api/qris', { isi: qrisUji(id, 'WARUNG UJI') }); return id; };
const sambungNotif = async (w: W) => { const { kunci } = await lancar(w.pemilik, 'POST', '/api/notif'); return (await lancar('', 'POST', '/api/notif/sambung', { kunci })).kunci as string; };
const uang = (jumlah: number, waktu = Date.now()) => ({ id: randomUUID(), jumlah, waktu });

test('QRIS: stok berkurang setelah uang masuk, dan satu kiriman uang hanya untuk satu pembeli', async () => {
  const w = await buatWarung(), b = await barang(w), t = (j: { id: string }) => lancar(w.kasir, 'GET', `/api/transaksi/${j.id}`);
  expect((await minta(w.kasir, 'POST', '/api/transaksi', jual(b, 1, qris))).isi.galat).toBe('belum_qris');
  await pasang(w);
  const n = await sambungNotif(w), a = jual(b, 1, qris);
  expect((await lancar(w.kasir, 'GET', '/api/status'))).toMatchObject({ qris: true, notif: true });
  await lancar(w.kasir, 'POST', '/api/transaksi', a);
  expect(await t(a)).toMatchObject({ status: 'tunggu', qr: expect.stringContaining('54045000'), uang: false });
  expect(await stok(w, b.id)).toBe(100);
  await lancar(n, 'POST', '/api/uang-masuk', uang(4999), true); // nominal lain
  await lancar(n, 'POST', '/api/uang-masuk', uang(5000, Date.now() - 40 * 60_000), true); // kabar basi
  expect((await t(a)).status).toBe('tunggu');
  const u = uang(5000);
  await Promise.all([1, 2, 3].map(() => lancar(n, 'POST', '/api/uang-masuk', u, true)));
  expect(await t(a)).toMatchObject({ status: 'selesai', qr: null });
  expect(await stok(w, b.id)).toBe(99);

  // Dua pembeli dengan total sama: kasir yang memastikan.
  const [c, d] = [jual(b, 1, qris), jual(b, 1, qris)];
  await lancar(w.kasir, 'POST', '/api/transaksi', c); await lancar(w.kasir, 'POST', '/api/transaksi', d);
  await lancar(n, 'POST', '/api/uang-masuk', uang(5000), true);
  expect([(await t(c)), (await t(d))]).toMatchObject([{ status: 'tunggu', uang: true }, { status: 'tunggu', uang: true }]);
  await Promise.all([1, 2].map(() => lancar(w.kasir, 'POST', `/api/transaksi/${c.id}/dicek`)));
  expect(await t(d)).toMatchObject({ status: 'tunggu', uang: false });
  await lancar(n, 'POST', '/api/uang-masuk', uang(5000), true);
  expect((await t(d)).status).toBe('selesai');
  expect(await stok(w, b.id)).toBe(97);

  // Ditandai "Sudah dicek" dulu, kabarnya baru datang. Tidak boleh menutup transaksi pembeli berikutnya.
  const e = jual(b, 1, qris), f = jual(b, 1, qris);
  await lancar(w.kasir, 'POST', '/api/transaksi', e); await lancar(w.kasir, 'POST', `/api/transaksi/${e.id}/dicek`); await lancar(w.kasir, 'POST', '/api/transaksi', f);
  expect([(await t(c)).dicek, (await t(e)).dicek, (await t(d)).dicek]).toEqual([null, 'Ani', null]); // hanya e yang ditandai tanpa kabar uang
  await lancar(n, 'POST', '/api/uang-masuk', uang(5000), true);
  expect((await t(f)).status).toBe('tunggu');
  expect((await t(e)).dicek).toBe('Ani'); // dua calon dengan total sama, jadi tidak ditebak

  await lancar(w.kasir, 'POST', `/api/transaksi/${f.id}/batal`); // belum dibayar, kasir boleh membatalkan
  expect((await minta(w.kasir, 'POST', `/api/transaksi/${e.id}/batal`)).status).toBe(403);
  expect((await minta(w.kasir, 'POST', `/api/transaksi/${f.id}/dicek`)).isi.galat).toBe('sudah_batal');
  expect(await stok(w, b.id)).toBe(96);

  const h = jual(b, 2, qris); // kabarnya telat, tapi calonnya hanya satu
  await lancar(w.kasir, 'POST', '/api/transaksi', h); await lancar(w.kasir, 'POST', `/api/transaksi/${h.id}/dicek`);
  expect((await t(h)).dicek).toBe('Ani');
  await lancar(n, 'POST', '/api/uang-masuk', uang(10000), true);
  expect(await t(h)).toMatchObject({ status: 'selesai', dicek: null });
});

test('QRIS milik warung lain ditolak, dan aplikasi Notif ikut terkunci', async () => {
  const w = await buatWarung(), x = await buatWarung(), id = await pasang(w);
  expect((await minta(x.pemilik, 'PUT', '/api/qris', { isi: qrisUji(id, 'LAIN') })).isi.galat).toBe('qris_dipakai');
  await lancar(w.pemilik, 'DELETE', '/api/qris');
  await pasang(x, id);
  const n = await sambungNotif(w);
  expect((await minta(n, 'GET', '/api/barang')).status).toBe(401); // kunci Notif tidak bisa membuka aplikasi kasir
  expect((await minta(w.kasir, 'POST', '/api/uang-masuk', uang(1), true)).status).toBe(401);
  await db.query(`update warung set mulai_gratis = now() - interval '31 days' where id = $1`, [w.id]);
  expect((await minta(n, 'POST', '/api/uang-masuk', uang(1), true)).status).toBe(402);
  await db.query('update warung set aktif_pada = now() where id = $1', [w.id]);
  await lancar(n, 'POST', '/api/notif/hidup', undefined, true);
  await lancar(w.pemilik, 'DELETE', '/api/notif');
  expect((await minta(n, 'POST', '/api/notif/hidup', undefined, true)).status).toBe(401);
});

test('laporan: omzet, laba, terlaris, dan jam setempat', async () => {
  const w = await buatWarung(), b = await barang(w), c = await barang(w, { nama: 'Beras', harga: 14500, harga_beli: null });
  await barang(w, { nama: 'Kecap' });
  const o = await orangBaru(w, 'Pak Rahmat');
  await lancar(w.kasir, 'POST', '/api/transaksi', jual(b, 6)); await lancar(w.kasir, 'POST', '/api/transaksi', jual(c, 2, { cara: 'kasbon', diterima: null, orang_id: o }));
  const batal = jual(b, 50); await lancar(w.kasir, 'POST', '/api/transaksi', batal); await lancar(w.pemilik, 'POST', `/api/transaksi/${batal.id}/batal`);
  await lancar(w.kasir, 'POST', `/api/kasbon/${o}/bayar`, { id: randomUUID(), jumlah: 9000, cara: 'tunai' });
  for (const r of ['hari', 'minggu', 'bulan']) {
    const l = await lancar(w.pemilik, 'GET', `/api/laporan?rentang=${r}&zona=Asia/Jakarta`);
    expect(l).toMatchObject({ omzet: 59000, transaksi: 2, laba: 12000, tanpa_beli: 1, masuk_tunai: 39000, masuk_qris: 0, laris: [{ nama: 'Mi goreng', jumlah: 6 }, { nama: 'Beras', jumlah: 2 }], sepi: [{ nama: 'Kecap', terakhir: null }] });
    expect(l.grafik.map((g: { jumlah: number }) => g.jumlah).reduce((a: number, b: number) => a + b)).toBe(59000);
    if (r === 'minggu') expect(l.grafik.at(-1)).toEqual({ label: new Date().toLocaleDateString('id-ID', { weekday: 'short', timeZone: 'Asia/Jakarta' }), jumlah: 59000 });
    if (r === 'hari') expect(l.grafik.findIndex((g: { jumlah: number }) => g.jumlah)).toBe(Math.floor(Number(new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta' }).slice(0, 2)) / 3));
  }
});

test('pembanding hari ini berhenti di jam yang sama kemarin', async () => {
  const w = await buatWarung(), b = await barang(w), pada = async (lalu: string, n: number) => { const j = jual(b, n); await lancar(w.kasir, 'POST', '/api/transaksi', j); await db.query('update transaksi set waktu = now() - $2::interval where warung_id = $3 and id = $1', [j.id, lalu, w.id]); };
  await pada('24 hours 1 minute', 1); await pada('23 hours 55 minutes', 2);
  // Zona yang sekarang sudah lewat jam 01.00, supaya satu menit sebelumnya tetap hari yang sama.
  const zona = ['Asia/Jakarta', 'Asia/Jayapura'].find(z => Number(new Date().toLocaleTimeString('en-GB', { timeZone: z }).slice(0, 2)) >= 1)!;
  expect(await lancar(w.pemilik, 'GET', `/api/laporan?rentang=hari&zona=${zona}`)).toMatchObject({ dulu_omzet: 5000, dulu_masuk: 5000 });
});

test('laporan satu tanggal: hanya hari itu, dari 00.00 sampai 23.59 jam setempat', async () => {
  const w = await buatWarung(), b = await barang(w), o = await orangBaru(w, 'Pak Rahmat');
  const pada = async (waktu: string, n: number) => { const j = jual(b, n); await lancar(w.kasir, 'POST', '/api/transaksi', j); await db.query('update transaksi set waktu = $2 where warung_id = $3 and id = $1', [j.id, waktu, w.id]); };
  await pada('2026-03-09T23:59:59+07:00', 1); await pada('2026-03-10T00:00:00+07:00', 2); await pada('2026-03-10T23:59:59+07:00', 4); await pada('2026-03-11T00:00:00+07:00', 8);
  const bayar = randomUUID(); await lancar(w.kasir, 'POST', '/api/transaksi', jual(b, 1, { cara: 'kasbon', diterima: null, orang_id: o }));
  await lancar(w.kasir, 'POST', `/api/kasbon/${o}/bayar`, { id: bayar, jumlah: 1000, cara: 'qris' }); await db.query(`update bayar_kasbon set waktu = '2026-03-10T12:00:00+07:00' where id = $1`, [bayar]);
  const buka = (q: string) => lancar(w.pemilik, 'GET', `/api/laporan?${q}&zona=Asia/Jakarta`), harga = (await buka('rentang=hari&tanggal=2026-03-09')).omzet;
  const l = await buka('rentang=hari&tanggal=2026-03-10');
  expect(l).toMatchObject({ omzet: 6 * harga, transaksi: 2, masuk_qris: 1000, laris: [{ jumlah: 6 }] });
  expect(l.grafik.map((g: { jumlah: number }) => g.jumlah)).toEqual([2 * harga, 0, 0, 0, 0, 0, 0, 4 * harga]);
  expect((await buka('rentang=minggu&tanggal=2026-03-10')).grafik.at(-2)).toEqual({ label: 'Sen', jumlah: harga });
  expect((await buka('rentang=hari&tanggal=2026-03-12')).transaksi).toBe(0);
  // Pembanding: hari lewat dibandingkan dengan sehari penuh sebelumnya.
  expect(l).toMatchObject({ dulu_omzet: harga, dulu_masuk: harga });
  expect(await buka('rentang=hari&tanggal=2026-03-11')).toMatchObject({ dulu_omzet: 6 * harga, dulu_masuk: 6 * harga + 1000 });
  expect(await buka('rentang=minggu&tanggal=2026-03-17')).toMatchObject({ dulu_omzet: 7 * harga });
  expect(await buka('rentang=bulan&tanggal=2026-04-10')).toMatchObject({ dulu_omzet: 7 * harga });
  expect((await minta(w.pemilik, 'GET', '/api/laporan?tanggal=2026-02-30')).status).toBe(400);
  expect((await minta(w.kasir, 'GET', '/api/laporan?tanggal=2026-03-10')).status).toBe(403);
});

const pulsa = (x = {}) => ({ id: randomUUID(), jenis: 'pulsa', ket: 'Telkomsel 10rb', nomor: '0812-3456-789', harga: 12000, modal: 10500, ...x });
const jualPulsa = (p: { harga: number }[], x: object = {}) => { const total = p.reduce((n, a) => n + a.harga, 0); return { id: randomUUID(), total, cara: 'tunai', diterima: total, orang_id: null, isi: [], pulsa: p, ...x }; };
const saldo = async (w: W) => (await lancar(w.kasir, 'GET', '/api/pulsa')).saldo;

test('pulsa: saldo berkurang sebesar modal, digabung dengan barang, dibatalkan, dan kiriman ganda', async () => {
  const w = await buatWarung(), b = await barang(w), o = await orangBaru(w, 'Bu Tini');
  await lancar(w.kasir, 'POST', '/api/transaksi', jualPulsa([pulsa()])); // tanpa saldo pun tetap bisa dicatat
  expect(await lancar(w.kasir, 'GET', '/api/pulsa')).toMatchObject({ saldo: null, batas: null, catatan: [], sering: [{ jenis: 'pulsa', ket: 'Telkomsel 10rb', harga: 12000, modal: 10500 }] });
  expect((await minta(w.kasir, 'POST', '/api/pulsa/saldo', { id: randomUUID(), jumlah: 1000 })).isi.galat).toBe('belum_saldo');

  const awal = { id: randomUUID(), dari: null, jadi: 200000, batas: 50000 };
  await Promise.all([1, 2, 3].map(() => lancar(w.pemilik, 'PUT', '/api/pulsa/saldo', awal)));
  expect(await saldo(w)).toBe(200000);
  expect((await minta(w.pemilik, 'PUT', '/api/pulsa/saldo', { ...awal, id: randomUUID() })).isi.galat).toBe('saldo_berubah');

  const p = pulsa(), j = { ...jualPulsa([p, pulsa({ jenis: 'token', ket: '20rb', nomor: null, harga: 22500, modal: 20500 })]), isi: [{ barang_id: b.id, jumlah: 2 }], total: 44500, diterima: 50000 };
  const hasil = await Promise.all([1, 2, 3].map(() => lancar(w.kasir, 'POST', '/api/transaksi', j)));
  expect(hasil[0]).toMatchObject({ total: 44500, isi: [{ nama: 'Mi goreng' }], pulsa: [{ id: p.id, nomor: '08123456789', harga: 12000 }, { jenis: 'token', nomor: null }] });
  expect(JSON.stringify(hasil)).not.toContain('modal');
  expect([await saldo(w), await stok(w, b.id)]).toEqual([169000, 98]);
  expect((await minta(w.kasir, 'POST', '/api/transaksi', { ...j, pulsa: [p], total: 22000 })).isi.galat).toBe('sudah_tercatat');
  expect((await minta(w.kasir, 'POST', '/api/transaksi', { ...jualPulsa([pulsa()]), total: 1 })).isi.galat).toBe('harga_berubah');
  expect((await minta(w.kasir, 'POST', '/api/transaksi', jualPulsa([]))).status).toBe(400);
  await Promise.all([1, 2].map(() => lancar(w.pemilik, 'POST', `/api/transaksi/${j.id}/batal`)));
  expect([await saldo(w), await stok(w, b.id)]).toEqual([200000, 100]);

  await lancar(w.kasir, 'POST', '/api/transaksi', jualPulsa([pulsa()], { cara: 'kasbon', diterima: null, orang_id: o }));
  expect([(await utang(w, o)).utang, await saldo(w)]).toEqual([12000, 189500]);
  const isi = { id: randomUUID(), jumlah: 100000 };
  await Promise.all([1, 2].map(() => lancar(w.kasir, 'POST', '/api/pulsa/saldo', isi)));
  await lancar(w.pemilik, 'PUT', '/api/pulsa/saldo', { id: randomUUID(), dari: 289500, jadi: 289000, batas: 60000 });
  await lancar(w.kasir, 'POST', '/api/transaksi', jualPulsa([pulsa()]));
  // Pemilik masih melihat angka sebelum pulsa itu terjual.
  expect((await minta(w.pemilik, 'PUT', '/api/pulsa/saldo', { id: randomUUID(), dari: 289000, jadi: 300000, batas: 60000 })).isi.galat).toBe('saldo_berubah');
  expect(await lancar(w.kasir, 'GET', '/api/pulsa')).toMatchObject({ saldo: 278500, batas: 60000, catatan: [{ sebab: 'koreksi', jumlah: -500 }, { sebab: 'isi', jumlah: 100000, kasir: 'Ani' }, { sebab: 'koreksi', jumlah: 200000 }] });

  const l = await lancar(w.pemilik, 'GET', '/api/laporan?rentang=hari&zona=Asia/Jakarta');
  expect(l).toMatchObject({ omzet: 36000, laba: 4500, transaksi: 3, pulsa: { jumlah: 3, omzet: 36000, laba: 4500 }, laris: [] });
  const lain = await buatWarung();
  expect(await lancar(lain.pemilik, 'GET', '/api/pulsa')).toEqual({ saldo: null, batas: null, sering: [], catatan: [] });
});

test('pulsa lewat QRIS: saldo baru berkurang setelah uangnya masuk', async () => {
  const w = await buatWarung();
  await pasang(w);
  await lancar(w.pemilik, 'PUT', '/api/pulsa/saldo', { id: randomUUID(), dari: null, jadi: 50000, batas: 0 });
  const j = jualPulsa([pulsa()], qris), k = jualPulsa([pulsa()], qris);
  for (const x of [j, k]) await lancar(w.kasir, 'POST', '/api/transaksi', x);
  expect(await saldo(w)).toBe(50000);
  await lancar(w.kasir, 'POST', `/api/transaksi/${j.id}/dicek`);
  await lancar(w.kasir, 'POST', `/api/transaksi/${k.id}/batal`);
  expect(await saldo(w)).toBe(39500);
});
