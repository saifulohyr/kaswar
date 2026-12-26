import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { HARGA_AKTIVASI, type Aktivasi } from '@kaswar/inti/skema';
import { db, transaksiPusat } from './db.ts';
import { Tolak } from './galat.ts';
import type { Perangkat } from './perangkat.ts';
import { cocok } from './whatsapp.ts';

const klien = () => process.env.DOKU_KLIEN ?? '', rahasia = () => process.env.DOKU_RAHASIA ?? '';
// Di sandbox orang bisa pura-pura membayar, jadi tidak boleh menyala di server sungguhan.
const uji = process.env.DOKU_UJI === '1';
if (uji && process.env.NODE_ENV === 'production') throw new Error('DOKU_UJI tidak boleh dipakai di server sungguhan.');
const alamat = () => process.env.DOKU_ALAMAT ?? `https://api${uji ? '-sandbox' : ''}.doku.com`;
const MENIT = 24 * 60; // transfer bank bisa menunggu orangnya ke ATM dulu

/** Tanda tangan DOKU. Dipakai untuk permintaan kita (path di DOKU) dan kabar dari mereka (path di server ini). */
const tandaTangan = (id: string, waktu: string, path: string, isi?: string) => 'HMACSHA256=' + createHmac('sha256', rahasia()).update(
  [`Client-Id:${klien()}`, `Request-Id:${id}`, `Request-Timestamp:${waktu}`, `Request-Target:${path}`, ...(isi === undefined ? [] : ['Digest:' + createHash('sha256').update(isi).digest('base64')])].join('\n')).digest('base64');

type Jawaban = { order?: { invoice_number?: string; amount?: number | string; status?: string }; transaction?: { status?: string }; response?: { payment?: { url?: string } } };
const terpasang = () => { if (!klien() || !rahasia()) throw new Tolak(503, 'belum_dipasang', 'Pembayaran belum dipasang di server ini.'); };
function kirim(method: string, path: string, data?: unknown) {
  terpasang();
  const id = randomUUID(), waktu = new Date().toISOString().slice(0, 19) + 'Z', isi = data === undefined ? undefined : JSON.stringify(data);
  return fetch(alamat() + path, { method, signal: AbortSignal.timeout(15_000), body: isi,
    headers: { 'Client-Id': klien(), 'Request-Id': id, 'Request-Timestamp': waktu, Signature: tandaTangan(id, waktu, path, isi), 'Content-Type': 'application/json' } });
}
/** Menanyakan pesanan yang tidak ada: kunci yang salah ditolak sebelum pesanannya dicari. */
export async function cekKunci() {
  const r = await kirim('GET', '/orders/v1/status/KSWcekkunci'), isi = (await r.text()).slice(0, 300);
  return { diterima: r.status < 500 && ![401, 403].includes(r.status) && !/invalid|signature|unauthori/i.test(isi), jawaban: `${r.status} ${isi}` };
}
const CARA_DOKU = ['QRIS', 'VIRTUAL_ACCOUNT_BCA', 'VIRTUAL_ACCOUNT_BANK_MANDIRI', 'VIRTUAL_ACCOUNT_BRI', 'VIRTUAL_ACCOUNT_BNI', 'VIRTUAL_ACCOUNT_BANK_PERMATA', 'VIRTUAL_ACCOUNT_BANK_CIMB',
  'VIRTUAL_ACCOUNT_BANK_DANAMON', 'VIRTUAL_ACCOUNT_BANK_SYARIAH_MANDIRI', 'VIRTUAL_ACCOUNT_BTN', 'VIRTUAL_ACCOUNT_BNC', 'VIRTUAL_ACCOUNT_DOKU', 'ONLINE_TO_OFFLINE_ALFA', 'ONLINE_TO_OFFLINE_INDOMARET',
  'EMONEY_DANA', 'EMONEY_SHOPEEPAY', 'EMONEY_SHOPEE_PAY', 'CREDIT_CARD'];
/** Mencoba membuat halaman bayar untuk tiap cara, untuk tahu mana yang aktif di akun DOKU. Tidak dicatat dan lewat sendiri dalam 5 menit. */
export async function* cobaCaraBayar() {
  for (const cara of [null, ...CARA_DOKU]) {
    const r = await kirim('POST', '/checkout/v1/payment', { order: { amount: HARGA_AKTIVASI, invoice_number: 'CEK' + randomBytes(9).toString('hex') }, payment: { payment_due_date: 5, ...(cara && { payment_method_types: [cara] }) } });
    const isi = await r.text();
    yield { cara: cara ?? 'SEMUA (yang dipakai Kaswar)', bisa: r.ok && isi.includes('"url"'), jawaban: `${r.status} ${isi.slice(0, 200)}` };
  }
}
async function doku(method: string, path: string, data?: unknown): Promise<Jawaban> {
  terpasang();
  try {
    const r = await kirim(method, path, data);
    if (r.ok) return await r.json() as Jawaban;
    // Pesanan yang halamannya belum dibuka bisa dijawab tidak ditemukan: belum ada yang dibayar.
    if (method === 'GET' && (r.status === 404 || r.status === 400)) { if (r.status === 400) console.error('doku', path, await r.text()); return {}; }
    throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  } catch (e) {
    console.error('doku', path, e);
    throw new Tolak(502, 'doku', 'Layanan pembayaran sedang tidak bisa dihubungi. Coba lagi sebentar.');
  }
}

/** `qr_isi` berisi alamat halaman bayar DOKU. Namanya dibiarkan, supaya versi lama tetap jalan kalau pembaruan dibatalkan. */
type Bayar = { order_id: string; warung_id: string; jumlah: number; status: string; qr_isi: string | null; habis: string };

/** Satu-satunya jalan mengaktifkan warung: DOKU sendiri yang ditanya, dan jumlahnya harus pas. */
async function periksa(b: Bayar) {
  const j = await doku('GET', `/orders/v1/status/${b.order_id}`);
  if (j.order?.invoice_number === b.order_id && j.transaction?.status === 'SUCCESS' && Number(j.order.amount) === b.jumlah) {
    await transaksiPusat(async k => {
      const { rowCount } = await k.query(`update pembayaran set status = 'lunas', lunas_pada = now() where order_id = $1 and status <> 'lunas'`, [b.order_id]);
      const dulu = await k.query('update warung set aktif_pada = now() where id = $1 and aktif_pada is null', [b.warung_id]);
      if (rowCount && !dulu.rowCount) console.error('dibayar dua kali, perlu dikembalikan:', b.order_id);
    });
    return true;
  }
  // FAILED tidak dihitung gagal: di halaman yang sama pembeli masih bisa mencoba lagi.
  if (j.transaction?.status === 'EXPIRED' || j.order?.status === 'ORDER_EXPIRED') await db.query(`update pembayaran set status = 'gagal' where order_id = $1 and status = 'tunggu'`, [b.order_id]);
  return false;
}

const sudahAktif = async (p: Perangkat) => (await db.query<{ aktif: boolean }>('select aktif_pada is not null aktif from warung where id = $1', [p.warung_id])).rows[0]!.aktif;
const tertunda = async (p: Perangkat) => (await db.query<Bayar>(`select order_id, warung_id, jumlah, status, qr_isi, habis from pembayaran where warung_id = $1 and status = 'tunggu' and qr_isi is not null order by dibuat desc limit 1`, [p.warung_id])).rows[0];
const LUNAS: Aktivasi = { lunas: true, tautan: null, habis: null };
const terakhirTanya = new Map<string, number>();

export async function lihatAktivasi(p: Perangkat): Promise<Aktivasi> {
  if (await sudahAktif(p)) return LUNAS;
  const b = await tertunda(p);
  if (!b) return { lunas: false, tautan: null, habis: null };
  // Aplikasi bertanya tiap beberapa detik. DOKU cukup ditanya sekali per 10 detik untuk tiap warung.
  if (Date.now() - (terakhirTanya.get(p.warung_id) ?? 0) > 10_000) {
    if (terakhirTanya.size > 5000) terakhirTanya.clear();
    terakhirTanya.set(p.warung_id, Date.now());
    if (await periksa(b)) return LUNAS;
  }
  return new Date(b.habis) > new Date() ? { lunas: false, tautan: b.qr_isi, habis: b.habis } : { lunas: false, tautan: null, habis: null };
}

const sedangDibuat = new Map<string, Promise<Aktivasi>>();
/** Menekan Bayar berkali-kali mendapat halaman bayar yang sama, supaya tidak terbayar dua kali. */
export function mulaiAktivasi(p: Perangkat): Promise<Aktivasi> {
  const kerja = sedangDibuat.get(p.warung_id) ?? buat(p).finally(() => sedangDibuat.delete(p.warung_id));
  sedangDibuat.set(p.warung_id, kerja);
  return kerja;
}
async function buat(p: Perangkat): Promise<Aktivasi> {
  if (await sudahAktif(p)) return LUNAS;
  terpasang();
  const lama = await tertunda(p);
  if (lama && await periksa(lama)) return LUNAS;
  if (lama?.qr_isi && new Date(lama.habis).getTime() - Date.now() > 2 * 60_000) return { lunas: false, tautan: lama.qr_isi, habis: lama.habis };

  const order = 'KSW' + randomBytes(9).toString('hex');
  await db.query('insert into pembayaran (order_id, warung_id, jumlah) values ($1, $2, $3)', [order, p.warung_id, HARGA_AKTIVASI]);
  const j = await doku('POST', '/checkout/v1/payment', {
    order: { amount: HARGA_AKTIVASI, invoice_number: order, callback_url: `${process.env.ALAMAT ?? 'http://localhost:5173'}/app/menu/aktivasi?bayar`, auto_redirect: true },
    // Cara bayarnya sengaja tidak dibatasi: DOKU menampilkan semua yang aktif di akunnya, dan yang baru disetujui muncul sendiri.
    payment: { payment_due_date: MENIT },
  });
  const tautan = j.response?.payment?.url;
  if (!tautan?.startsWith('https://')) {
    console.error('doku tidak memberi halaman bayar:', j);
    await db.query(`update pembayaran set status = 'gagal' where order_id = $1`, [order]);
    throw new Tolak(502, 'doku', 'Halaman pembayaran gagal dibuat. Coba lagi sebentar.');
  }
  const { rows } = await db.query<{ habis: string }>(`update pembayaran set qr_isi = $2, habis = now() + make_interval(mins => $3) where order_id = $1 returning habis`, [order, tautan, MENIT]);
  return { lunas: false, tautan, habis: rows[0]!.habis };
}

/** Kabar dari DOKU. `kepala` membaca header, `mentah` isi persis seperti yang dikirim. */
export async function terimaDoku(kepala: (n: string) => string | undefined, path: string, mentah: string) {
  const benar = tandaTangan(kepala('request-id') ?? '', kepala('request-timestamp') ?? '', path, mentah);
  if (!klien() || !rahasia() || kepala('client-id') !== klien() || !cocok(kepala('signature') ?? '', benar)) throw new Tolak(401, 'tanda_tangan', 'Tanda tangan salah.');
  // Isi kiriman ini tidak dipercaya. Statusnya ditanyakan ulang ke DOKU.
  const n = JSON.parse(mentah) as Jawaban;
  const b = (await db.query<Bayar>('select order_id, warung_id, jumlah, status, qr_isi, habis from pembayaran where order_id = $1', [n.order?.invoice_number])).rows[0];
  // Status di DOKU bisa terlambat sekitar semenit dari kabarnya. Jawaban selain 2xx membuat kabarnya dikirim lagi.
  if (b && b.status !== 'lunas' && !await periksa(b) && n.transaction?.status === 'SUCCESS') throw new Tolak(503, 'belum_pasti', 'Belum tercatat lunas. Kirim lagi nanti.');
}
