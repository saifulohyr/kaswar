import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { HARGA_AKTIVASI, type Aktivasi } from '@kaswar/inti/skema';
import { db, transaksiPusat } from './db.ts';
import { Tolak } from './galat.ts';
import type { Perangkat } from './perangkat.ts';
import { bacaKabarVa, buatQris, buatVa, caraSnap, qrisLunas, vaLunas } from './snap.ts';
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

type Jawaban = { order?: { invoice_number?: string; amount?: number | string; status?: string }; transaction?: { status?: string }; response?: { payment?: { url?: string } }; online_to_offline_info?: { payment_code?: string } };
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

// Kode bayar toko memakai kunci yang sama dengan halaman DOKU, jadi cukup dinyalakan.
const TOKO: Record<string, string> = { Alfamart: 'alfa', Indomaret: 'indomaret' };
/** Yang bisa dibayar tanpa keluar dari Kaswar. Kosong berarti semuanya lewat halaman DOKU. */
export const daftarCara = () => [...caraSnap(), ...(klien() && rahasia() ? (process.env.DOKU_TOKO ?? '').split(/\s+/).filter(t => t in TOKO) : [])];
async function buatToko(toko: string, order: string, warung: string) {
  const j = await doku('POST', `/${TOKO[toko]}-online-to-offline/v2/payment-code`, {
    order: { invoice_number: order, amount: HARGA_AKTIVASI }, online_to_offline_info: { expired_time: MENIT, reusable_status: false, info: 'Kaswar 1 tahun' },
    customer: { name: warung.replace(/[^a-zA-Z0-9 ]/g, '').trim().slice(0, 60) || 'Kaswar' }, ...(toko === 'Indomaret' && { indomaret_info: { receipt: { description: 'Kaswar 1 tahun' } } }),
  });
  const kode = j.online_to_offline_info?.payment_code ?? '';
  if (!/^\d{6,20}$/.test(kode)) throw new Error(`kode bayar tidak wajar: ${JSON.stringify(j).slice(0, 300)}`);
  return { kode, rujukan: null };
}

/** `qr_isi` berisi alamat halaman bayar DOKU. Namanya dibiarkan, supaya versi lama tetap jalan kalau pembaruan dibatalkan. `kode` berisi nomor atau QR yang tampil di Kaswar. */
type Bayar = { order_id: string; warung_id: string; jumlah: number; status: string; qr_isi: string | null; habis: string; cara: string | null; kode: string | null; rujukan: string | null };
const KOLOM = 'order_id, warung_id, jumlah, status, qr_isi, habis, cara, kode, rujukan';
const lewatSnap = (b: Bayar) => !!b.cara && !(b.cara in TOKO);

/** Menyambung sisa masa aktif, jadi memperpanjang lebih awal tidak rugi. */
export const TAMBAH_SETAHUN = `aktif_pada = coalesce(aktif_pada, now()), aktif_sampai = greatest(aktif_sampai, now()) + interval '1 year'`;
/** Perpanjangan dibuka 30 hari terakhir. Di luar itu uang yang masuk lagi dianggap bayar dobel. */
export const BISA_BAYAR = `coalesce(aktif_sampai < now() + interval '30 days', true)`;

async function lunaskan(b: Bayar) {
  await transaksiPusat(async k => {
    const { rowCount } = await k.query(`update pembayaran set status = 'lunas', lunas_pada = now() where order_id = $1 and status <> 'lunas'`, [b.order_id]);
    if (!rowCount) return; // kabar yang sama datang lagi: tidak boleh menambah setahun lagi
    if ((await k.query(`update warung set ${TAMBAH_SETAHUN} where id = $1 and ${BISA_BAYAR}`, [b.warung_id])).rowCount) return;
    await k.query('update pembayaran set dobel = true where order_id = $1', [b.order_id]);
    console.error('dibayar dua kali, perlu dikembalikan:', b.order_id);
  });
  return true;
}

/** DOKU sendiri yang ditanya, dan jumlahnya harus pas. */
async function periksa(b: Bayar) {
  if (lewatSnap(b)) {
    const { order_id, jumlah } = b;
    try { if (await (b.rujukan ? qrisLunas(alamat(), { rujukan: b.rujukan, order_id, jumlah }) : vaLunas(alamat(), { bank: b.cara!, va: b.kode!, order_id, jumlah }))) return await lunaskan(b); } catch (e) { console.error('doku', b.cara, order_id, e); }
    return false;
  }
  const j = await doku('GET', `/orders/v1/status/${b.order_id}`);
  if (j.order?.invoice_number === b.order_id && j.transaction?.status === 'SUCCESS' && Number(j.order.amount) === b.jumlah) return lunaskan(b);
  // FAILED tidak dihitung gagal: di halaman yang sama pembeli masih bisa mencoba lagi.
  if (j.transaction?.status === 'EXPIRED' || j.order?.status === 'ORDER_EXPIRED') await db.query(`update pembayaran set status = 'gagal' where order_id = $1 and status = 'tunggu'`, [b.order_id]);
  return false;
}

const tanyaWarung = async (p: Perangkat, syarat: string) => (await db.query<{ ya: boolean }>(`select ${syarat} ya from warung where id = $1`, [p.warung_id])).rows[0]!.ya;
export const AKTIF = 'coalesce(aktif_sampai > now(), false)';
export const sudahAktif = (p: Perangkat) => tanyaWarung(p, AKTIF);
/** Yang terbaru di depan. Pembeli bisa sempat membuat nomor BRI lalu pindah ke BNI, jadi semuanya diperiksa. */
const tertunda = async (p: Perangkat) => (await db.query<Bayar>(`select ${KOLOM} from pembayaran where warung_id = $1 and status = 'tunggu' and coalesce(qr_isi, kode) is not null and habis > now() - interval '1 day' order by dibuat desc limit 12`, [p.warung_id])).rows;
const adaLunas = async (s: Bayar[]) => {
  const h = await Promise.allSettled(s.map(periksa)), gagal = h.find(x => x.status === 'rejected');
  if (h.some(x => x.status === 'fulfilled' && x.value)) return true;
  if (gagal) throw gagal.reason; // belum pasti, jadi jangan sampai dibuatkan tagihan kedua
  return false;
};
const LUNAS: Aktivasi = { lunas: true, tautan: null, habis: null, cara: [], bayar: null };
const jawab = (b?: Bayar): Aktivasi => {
  const hidup = b && new Date(b.habis) > new Date() ? b : null;
  return { lunas: false, tautan: hidup?.qr_isi ?? null, habis: hidup?.habis ?? null, cara: daftarCara(), bayar: hidup?.kode ? { cara: hidup.cara!, kode: hidup.kode } : null };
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
  if (!await tanyaWarung(p, BISA_BAYAR)) return LUNAS;
  const s = await tertunda(p);
  if (s.length && bolehTanya(p.warung_id) && await adaLunas(s)) return LUNAS;
  return jawab(s[0]);
}

const sedangDibuat = new Map<string, Promise<Aktivasi>>();
/** Menekan Bayar berkali-kali mendapat tagihan yang sama, supaya tidak terbayar dua kali. `cara` satu dari daftarCara(), atau 'lain' untuk halaman DOKU. */
export function mulaiAktivasi(p: Perangkat, cara: string): Promise<Aktivasi> {
  const kunci = `${p.warung_id} ${cara}`, kerja = sedangDibuat.get(kunci) ?? buat(p, cara).finally(() => sedangDibuat.delete(kunci));
  sedangDibuat.set(kunci, kerja);
  return kerja;
}
async function buat(p: Perangkat, cara: string): Promise<Aktivasi> {
  if (!await tanyaWarung(p, BISA_BAYAR)) return LUNAS;
  terpasang();
  if (cara !== 'lain' && !daftarCara().includes(cara)) throw new Tolak(400, 'cara', 'Cara bayar ini belum tersedia. Pilih yang lain.');
  const s = await tertunda(p);
  if (await adaLunas(s)) return LUNAS;
  const lama = s.find(b => (b.cara ?? 'lain') === cara && new Date(b.habis).getTime() - Date.now() > 2 * 60_000);
  if (lama) return jawab(lama);

  const order = 'KSW' + randomBytes(9).toString('hex');
  await db.query('insert into pembayaran (order_id, warung_id, jumlah) values ($1, $2, $3)', [order, p.warung_id, HARGA_AKTIVASI]);
  const simpan = async (isi: { tautan?: string; kode?: string; rujukan?: string | null }) => jawab((await db.query<Bayar>(`update pembayaran set qr_isi = $2, cara = $3, kode = $4, rujukan = $5, habis = now() + make_interval(mins => $6) where order_id = $1 returning ${KOLOM}`,
    [order, isi.tautan ?? null, isi.kode ? cara : null, isi.kode ?? null, isi.rujukan ?? null, MENIT])).rows[0]);
  const batal = () => db.query(`update pembayaran set status = 'gagal' where order_id = $1`, [order]);
  if (cara !== 'lain') {
    try {
      const { nama } = (await db.query<{ nama: string }>('select nama from warung where id = $1', [p.warung_id])).rows[0]!;
      return await simpan(cara === 'QRIS' ? await buatQris(alamat(), order, HARGA_AKTIVASI, MENIT) : cara in TOKO ? await buatToko(cara, order, nama) : { kode: await buatVa(alamat(), cara, order, nama, HARGA_AKTIVASI, MENIT) });
    } catch (e) {
      console.error('doku', cara, e);
      await batal();
      throw new Tolak(502, 'doku', `${cara} sedang tidak bisa dipakai. Pilih cara bayar yang lain.`);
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
  return simpan({ tautan });
}

const cariBayar = async (order?: string) => (await db.query<Bayar>(`select ${KOLOM} from pembayaran where order_id = $1`, [order])).rows[0];
const tolakKabar = () => new Tolak(401, 'tanda_tangan', 'Tanda tangan salah.');
/** Isi kabarnya tidak dipakai, DOKU sendiri yang ditanya. */
const tanyaUlang = async (b?: Bayar) => { if (!b || (b.status !== 'lunas' && !(bolehTanya(b.warung_id) && await periksa(b)))) throw tolakKabar(); };
/** Kabar VA. Tanda tangan yang cocok cukup untuk mengaktifkan. */
async function terimaVa(kepala: (n: string) => string | undefined, path: string, mentah: string) {
  const { sah, order, jumlah, balasan } = bacaKabarVa(kepala, path, mentah), b = await cariBayar(order);
  if (!sah || (b && (!lewatSnap(b) || b.rujukan))) await tanyaUlang(b);
  else if (b && b.status !== 'lunas') { if (jumlah === b.jumlah) await lunaskan(b); else console.error('doku: jumlah VA tidak pas', order, jumlah); }
  return balasan;
}
/** Kabar QRIS datang tanpa tanda tangan, dengan nomor tagihan di alamatnya. */
export const terimaQris = async (order: string) => { await tanyaUlang(await cariBayar(order)); };

/** Kabar dari DOKU. `kepala` membaca header, `mentah` isi persis seperti yang dikirim. */
export async function terimaDoku(kepala: (n: string) => string | undefined, path: string, mentah: string): Promise<object | undefined> {
  if (kepala('x-signature')) return terimaVa(kepala, path, mentah);
  const benar = tandaTangan(kepala('request-id') ?? '', kepala('request-timestamp') ?? '', path, mentah);
  if (!klien() || !rahasia() || kepala('client-id') !== klien() || !cocok(kepala('signature') ?? '', benar)) throw tolakKabar();
  // Isi kiriman ini tidak dipercaya. Statusnya ditanyakan ulang ke DOKU.
  const n = JSON.parse(mentah) as Jawaban;
  const b = await cariBayar(n.order?.invoice_number);
  // Status di DOKU bisa terlambat sekitar semenit dari kabarnya. Jawaban selain 2xx membuat kabarnya dikirim lagi.
  if (b && b.status !== 'lunas' && !await periksa(b) && n.transaction?.status === 'SUCCESS') throw new Tolak(503, 'belum_pasti', 'Belum tercatat lunas. Kirim lagi nanti.');
  return undefined;
}
