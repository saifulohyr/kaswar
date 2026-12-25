import { createHash, randomBytes } from 'node:crypto';
import { HARGA_AKTIVASI, type Aktivasi } from '@kaswar/inti/skema';
import { db, transaksiPusat } from './db.ts';
import { Tolak } from './galat.ts';
import type { Perangkat } from './perangkat.ts';
import { cocok } from './whatsapp.ts';

const kunci = () => process.env.MIDTRANS_KUNCI ?? '';
// Di sandbox orang bisa pura-pura membayar, jadi tidak boleh menyala di server sungguhan.
const uji = process.env.MIDTRANS_UJI === '1';
if (uji && process.env.NODE_ENV === 'production') throw new Error('MIDTRANS_UJI tidak boleh dipakai di server sungguhan.');
const alamat = () => process.env.MIDTRANS_ALAMAT ?? `https://api.${uji ? 'sandbox.' : ''}midtrans.com`;

type Jawaban = { status_code?: string; order_id?: string; gross_amount?: string; transaction_status?: string; qr_string?: string; actions?: { name?: string; url?: string }[] };
async function midtrans(method: string, path: string, isi?: unknown): Promise<Jawaban> {
  if (!kunci()) throw new Tolak(503, 'belum_dipasang', 'Pembayaran belum dipasang di server ini.');
  try {
    const r = await fetch(alamat() + path, { method, signal: AbortSignal.timeout(15_000), body: isi ? JSON.stringify(isi) : undefined,
      headers: { Authorization: 'Basic ' + Buffer.from(kunci() + ':').toString('base64'), Accept: 'application/json', 'Content-Type': 'application/json' } });
    return await r.json() as Jawaban;
  } catch (e) {
    console.error('midtrans', path, e);
    throw new Tolak(502, 'midtrans', 'Layanan pembayaran sedang tidak bisa dihubungi. Coba lagi sebentar.');
  }
}

type Bayar = { order_id: string; warung_id: string; jumlah: number; status: string; qr_isi: string | null; habis: string };

/** Satu-satunya jalan mengaktifkan warung: Midtrans sendiri yang ditanya, dan jumlahnya harus pas. */
async function periksa(b: Bayar) {
  const j = await midtrans('GET', `/v2/${b.order_id}/status`);
  if (j.order_id === b.order_id && j.transaction_status === 'settlement' && Number(j.gross_amount) === b.jumlah) {
    await transaksiPusat(async k => {
      const { rowCount } = await k.query(`update pembayaran set status = 'lunas', lunas_pada = now() where order_id = $1 and status <> 'lunas'`, [b.order_id]);
      const dulu = await k.query('update warung set aktif_pada = now() where id = $1 and aktif_pada is null', [b.warung_id]);
      if (rowCount && !dulu.rowCount) console.error('dibayar dua kali, perlu dikembalikan:', b.order_id);
    });
    return true;
  }
  if (['expire', 'cancel', 'deny', 'failure'].includes(j.transaction_status ?? '')) await db.query(`update pembayaran set status = 'gagal' where order_id = $1 and status = 'tunggu'`, [b.order_id]);
  return false;
}

const sudahAktif = async (p: Perangkat) => (await db.query<{ aktif: boolean }>('select aktif_pada is not null aktif from warung where id = $1', [p.warung_id])).rows[0]!.aktif;
const tertunda = async (p: Perangkat) => (await db.query<Bayar>(`select order_id, warung_id, jumlah, status, qr_isi, habis from pembayaran where warung_id = $1 and status = 'tunggu' order by dibuat desc limit 1`, [p.warung_id])).rows[0];
const LUNAS: Aktivasi = { lunas: true, qr: null, habis: null };
const terakhirTanya = new Map<string, number>();

export async function lihatAktivasi(p: Perangkat): Promise<Aktivasi> {
  if (await sudahAktif(p)) return LUNAS;
  const b = await tertunda(p);
  if (!b) return { lunas: false, qr: null, habis: null };
  // Aplikasi bertanya tiap beberapa detik. Midtrans cukup ditanya sekali per 5 detik untuk tiap warung.
  if (Date.now() - (terakhirTanya.get(p.warung_id) ?? 0) > 5000) {
    if (terakhirTanya.size > 5000) terakhirTanya.clear();
    terakhirTanya.set(p.warung_id, Date.now());
    if (await periksa(b)) return LUNAS;
  }
  return new Date(b.habis) > new Date() ? { lunas: false, qr: b.qr_isi, habis: b.habis } : { lunas: false, qr: null, habis: null };
}

const sedangDibuat = new Map<string, Promise<Aktivasi>>();
/** Menekan Bayar berkali-kali mendapat QR yang sama, supaya tidak terbayar dua kali. */
export function mulaiAktivasi(p: Perangkat): Promise<Aktivasi> {
  const kerja = sedangDibuat.get(p.warung_id) ?? buat(p).finally(() => sedangDibuat.delete(p.warung_id));
  sedangDibuat.set(p.warung_id, kerja);
  return kerja;
}
async function buat(p: Perangkat): Promise<Aktivasi> {
  if (await sudahAktif(p)) return LUNAS;
  const lama = await tertunda(p);
  if (lama && await periksa(lama)) return LUNAS;
  if (lama?.qr_isi && new Date(lama.habis).getTime() - Date.now() > 2 * 60_000) return { lunas: false, qr: lama.qr_isi, habis: lama.habis };

  const order = 'KSW-' + randomBytes(9).toString('hex');
  await db.query('insert into pembayaran (order_id, warung_id, jumlah) values ($1, $2, $3)', [order, p.warung_id, HARGA_AKTIVASI]);
  const j = await midtrans('POST', '/v2/charge', { payment_type: 'qris', transaction_details: { order_id: order, gross_amount: HARGA_AKTIVASI }, qris: { acquirer: 'gopay' } });
  const qr = j.qr_string ?? j.actions?.find(a => a.name === 'generate-qr-code')?.url;
  if (!qr) {
    console.error('midtrans tidak memberi QR:', j);
    await db.query(`update pembayaran set status = 'gagal' where order_id = $1`, [order]);
    throw new Tolak(502, 'midtrans', 'QR pembayaran gagal dibuat. Coba lagi sebentar.');
  }
  // Masa berlaku bawaan QRIS GoPay 15 menit.
  const { rows } = await db.query<{ habis: string }>(`update pembayaran set qr_isi = $2, habis = now() + interval '15 minutes' where order_id = $1 returning habis`, [order, qr]);
  return { lunas: false, qr, habis: rows[0]!.habis };
}

export async function terimaMidtrans(n: Jawaban & { signature_key?: string }) {
  const benar = createHash('sha512').update(`${n.order_id}${n.status_code}${n.gross_amount}${kunci()}`).digest('hex');
  if (!kunci() || !cocok(String(n.signature_key), benar)) throw new Tolak(401, 'tanda_tangan', 'Tanda tangan salah.');
  // Isi kiriman ini tidak dipercaya. Statusnya ditanyakan ulang ke Midtrans.
  const b = (await db.query<Bayar>('select order_id, warung_id, jumlah, status, qr_isi, habis from pembayaran where order_id = $1', [n.order_id])).rows[0];
  if (b && b.status !== 'lunas') await periksa(b);
}
