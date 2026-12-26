import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { HARGA_AKTIVASI, type Aktivasi } from '@kaswar/inti/skema';
import { db, transaksiPusat } from './db.ts';
import { Tolak } from './galat.ts';
import type { Perangkat } from './perangkat.ts';
import { bacaKabarVa, buatVa, daftarBank, vaLunas } from './va.ts';
import { cocok } from './whatsapp.ts';

const klien = () => process.env.DOKU_KLIEN ?? '', rahasia = () => process.env.DOKU_RAHASIA ?? '';
// Di sandbox orang bisa pura-pura membayar, jadi tidak boleh menyala di server sungguhan.
const uji = process.env.DOKU_UJI === '1';
if (uji && process.env.NODE_ENV === 'production') throw new Error('DOKU_UJI tidak boleh dipakai di server sungguhan.');
export const alamat = () => process.env.DOKU_ALAMAT ?? `https://api${uji ? '-sandbox' : ''}.doku.com`;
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

/** `qr_isi` berisi alamat halaman bayar DOKU. Namanya dibiarkan, supaya versi lama tetap jalan kalau pembaruan dibatalkan. `va` berisi nomor bank yang tampil di Kaswar. */
type Bayar = { order_id: string; warung_id: string; jumlah: number; status: string; qr_isi: string | null; habis: string; bank: string | null; va: string | null };
const KOLOM = 'order_id, warung_id, jumlah, status, qr_isi, habis, bank, va';

async function lunaskan(b: Bayar) {
  await transaksiPusat(async k => {
    const { rowCount } = await k.query(`update pembayaran set status = 'lunas', lunas_pada = now() where order_id = $1 and status <> 'lunas'`, [b.order_id]);
    const dulu = await k.query('update warung set aktif_pada = now() where id = $1 and aktif_pada is null', [b.warung_id]);
    if (rowCount && !dulu.rowCount) console.error('dibayar dua kali, perlu dikembalikan:', b.order_id);
  });
  return true;
}

/** DOKU sendiri yang ditanya, dan jumlahnya harus pas. */
async function periksa(b: Bayar) {
  if (b.va) {
    try { if (await vaLunas(alamat(), { bank: b.bank!, va: b.va, order_id: b.order_id, jumlah: b.jumlah })) return await lunaskan(b); } catch (e) { console.error('doku va', b.order_id, e); }
    return false;
  }
  const j = await doku('GET', `/orders/v1/status/${b.order_id}`);
  if (j.order?.invoice_number === b.order_id && j.transaction?.status === 'SUCCESS' && Number(j.order.amount) === b.jumlah) return lunaskan(b);
  // FAILED tidak dihitung gagal: di halaman yang sama pembeli masih bisa mencoba lagi.
  if (j.transaction?.status === 'EXPIRED' || j.order?.status === 'ORDER_EXPIRED') await db.query(`update pembayaran set status = 'gagal' where order_id = $1 and status = 'tunggu'`, [b.order_id]);
  return false;
}

const sudahAktif = async (p: Perangkat) => (await db.query<{ aktif: boolean }>('select aktif_pada is not null aktif from warung where id = $1', [p.warung_id])).rows[0]!.aktif;
/** Yang terbaru di depan. Pembeli bisa sempat membuat nomor BRI lalu pindah ke BNI, jadi semuanya diperiksa. */
const tertunda = async (p: Perangkat) => (await db.query<Bayar>(`select ${KOLOM} from pembayaran where warung_id = $1 and status = 'tunggu' and coalesce(qr_isi, va) is not null and habis > now() - interval '1 day' order by dibuat desc limit 5`, [p.warung_id])).rows;
const adaLunas = async (s: Bayar[]) => { for (const b of s) if (await periksa(b)) return true; return false; };
const LUNAS: Aktivasi = { lunas: true, tautan: null, habis: null, bank: [], va: null };
const jawab = (b?: Pick<Bayar, 'qr_isi' | 'habis' | 'bank' | 'va'>): Aktivasi => {
  const hidup = b && new Date(b.habis) > new Date() ? b : null;
  return { lunas: false, tautan: hidup?.qr_isi ?? null, habis: hidup?.habis ?? null, bank: daftarBank(), va: hidup?.va ? { bank: hidup.bank!, nomor: hidup.va } : null };
};
const terakhirTanya = new Map<string, number>();
/** Aplikasi bertanya tiap beberapa detik. DOKU cukup ditanya sekali per 10 detik untuk tiap warung. */
const bolehTanya = (warung: string) => {
  if (Date.now() - (terakhirTanya.get(warung) ?? 0) <= 10_000) return false;
  if (terakhirTanya.size > 5000) terakhirTanya.clear();
  terakhirTanya.set(warung, Date.now());
  return true;
};

export async function lihatAktivasi(p: Perangkat): Promise<Aktivasi> {
  if (await sudahAktif(p)) return LUNAS;
  const s = await tertunda(p);
  if (s.length && bolehTanya(p.warung_id) && await adaLunas(s)) return LUNAS;
  return jawab(s[0]);
}

const sedangDibuat = new Map<string, Promise<Aktivasi>>();
/** Menekan Bayar berkali-kali mendapat tagihan yang sama, supaya tidak terbayar dua kali. `cara` berisi nama bank, atau 'lain' untuk halaman DOKU. */
export function mulaiAktivasi(p: Perangkat, cara: string): Promise<Aktivasi> {
  const kunci = `${p.warung_id} ${cara}`, kerja = sedangDibuat.get(kunci) ?? buat(p, cara).finally(() => sedangDibuat.delete(kunci));
  sedangDibuat.set(kunci, kerja);
  return kerja;
}
async function buat(p: Perangkat, cara: string): Promise<Aktivasi> {
  if (await sudahAktif(p)) return LUNAS;
  terpasang();
  if (cara !== 'lain' && !daftarBank().includes(cara)) throw new Tolak(400, 'bank', 'Bank ini belum tersedia. Pilih yang lain.');
  const s = await tertunda(p);
  if (await adaLunas(s)) return LUNAS;
  const lama = s.find(b => (b.bank ?? 'lain') === cara && new Date(b.habis).getTime() - Date.now() > 2 * 60_000);
  if (lama) return jawab(lama);

  const order = 'KSW' + randomBytes(9).toString('hex');
  await db.query('insert into pembayaran (order_id, warung_id, jumlah) values ($1, $2, $3)', [order, p.warung_id, HARGA_AKTIVASI]);
  const simpan = async (kolom: 'qr_isi' | 'va', isi: string) => jawab((await db.query<Bayar>(`update pembayaran set ${kolom} = $2, bank = $4, habis = now() + make_interval(mins => $3) where order_id = $1 returning ${KOLOM}`, [order, isi, MENIT, kolom === 'va' ? cara : null])).rows[0]);
  const batal = () => db.query(`update pembayaran set status = 'gagal' where order_id = $1`, [order]);
  if (cara !== 'lain') {
    try {
      const { rows } = await db.query<{ nama: string }>('select nama from warung where id = $1', [p.warung_id]);
      return await simpan('va', await buatVa(alamat(), cara, order, rows[0]!.nama, HARGA_AKTIVASI, MENIT));
    } catch (e) {
      console.error('doku va', cara, e);
      await batal();
      throw new Tolak(502, 'doku', `Nomor ${cara} sedang tidak bisa dibuat. Pilih bank lain atau cara lain.`);
    }
  }
  const j = await doku('POST', '/checkout/v1/payment', {
    order: { amount: HARGA_AKTIVASI, invoice_number: order, language: 'ID', callback_url: `${process.env.ALAMAT ?? 'http://localhost:5173'}/app/menu/aktivasi?bayar`, auto_redirect: true },
    // Cara bayarnya sengaja tidak dibatasi: DOKU menampilkan semua yang aktif di akunnya, dan yang baru disetujui muncul sendiri.
    payment: { payment_due_date: MENIT },
  });
  const tautan = j.response?.payment?.url;
  if (!tautan?.startsWith('https://')) {
    console.error('doku tidak memberi halaman bayar:', j);
    await batal();
    throw new Tolak(502, 'doku', 'Halaman pembayaran gagal dibuat. Coba lagi sebentar.');
  }
  return simpan('qr_isi', tautan);
}

const cariBayar = async (order?: string) => (await db.query<Bayar>(`select ${KOLOM} from pembayaran where order_id = $1`, [order])).rows[0];
/** Kabar VA. Tanda tangan yang cocok cukup untuk mengaktifkan. Kalau tidak cocok, isinya diabaikan dan DOKU sendiri yang ditanya. */
async function terimaVa(kepala: (n: string) => string | undefined, path: string, mentah: string) {
  const { sah, order, jumlah, balasan } = bacaKabarVa(kepala, path, mentah), b = await cariBayar(order);
  if (sah && b?.va && b.status !== 'lunas') { if (jumlah === b.jumlah) await lunaskan(b); else console.error('doku: jumlah VA tidak pas', order, jumlah); }
  if (!sah && !(b?.va && (b.status === 'lunas' || (bolehTanya(b.warung_id) && await periksa(b))))) throw new Tolak(401, 'tanda_tangan', 'Tanda tangan salah.');
  return balasan;
}

/** Kabar dari DOKU. `kepala` membaca header, `mentah` isi persis seperti yang dikirim. */
export async function terimaDoku(kepala: (n: string) => string | undefined, path: string, mentah: string): Promise<object | undefined> {
  if (kepala('x-signature')) return terimaVa(kepala, path, mentah);
  const benar = tandaTangan(kepala('request-id') ?? '', kepala('request-timestamp') ?? '', path, mentah);
  if (!klien() || !rahasia() || kepala('client-id') !== klien() || !cocok(kepala('signature') ?? '', benar)) throw new Tolak(401, 'tanda_tangan', 'Tanda tangan salah.');
  // Isi kiriman ini tidak dipercaya. Statusnya ditanyakan ulang ke DOKU.
  const n = JSON.parse(mentah) as Jawaban;
  const b = await cariBayar(n.order?.invoice_number);
  // Status di DOKU bisa terlambat sekitar semenit dari kabarnya. Jawaban selain 2xx membuat kabarnya dikirim lagi.
  if (b && b.status !== 'lunas' && !await periksa(b) && n.transaction?.status === 'SUCCESS') throw new Tolak(503, 'belum_pasti', 'Belum tercatat lunas. Kirim lagi nanti.');
  return undefined;
}
