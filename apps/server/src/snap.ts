import { createHash, createHmac, createPrivateKey, createSign, randomInt } from 'node:crypto';
import { nominalQris } from '@kaswar/inti/qris';
import { cocok } from './whatsapp.ts';

// Nomor virtual account dan QRIS langsung dari DOKU (Direct API, format SNAP dari Bank Indonesia), supaya pembeli tidak keluar dari Kaswar.
// Panduannya: https://developers.doku.com/accept-payments/direct-api/snap/integration-guide
const SALURAN = { BRI: 'VIRTUAL_ACCOUNT_BRI', BNI: 'VIRTUAL_ACCOUNT_BNI', Mandiri: 'VIRTUAL_ACCOUNT_BANK_MANDIRI', BSI: 'VIRTUAL_ACCOUNT_BSI', CIMB: 'VIRTUAL_ACCOUNT_BANK_CIMB', Permata: 'VIRTUAL_ACCOUNT_BANK_PERMATA', Danamon: 'VIRTUAL_ACCOUNT_BANK_DANAMON', BTN: 'VIRTUAL_ACCOUNT_BTN', BCA: 'VIRTUAL_ACCOUNT_BCA', Sinarmas: 'VIRTUAL_ACCOUNT_SINARMAS', BJB: 'VIRTUAL_ACCOUNT_BANK_BJB' };
type Bank = keyof typeof SALURAN;
const id = () => process.env.DOKU_KLIEN ?? '', rahasia = () => process.env.DOKU_RAHASIA ?? '', pribadi = () => process.env.DOKU_KUNCI_PRIBADI ?? '';

/** DOKU_BANK berisi awalan nomor tiap bank dari dashboard DOKU, misalnya "BRI=12362 BNI=84920". */
const awalan = () => new Map((process.env.DOKU_BANK ?? '').split(/\s+/).map(x => x.split('=')).filter((x): x is [Bank, string] => x[0]! in SALURAN && /^\d{1,8}$/.test(x[1] ?? '')));
/** DOKU_QRIS berisi nomor merchant QRIS dari DOKU dan kode pos usaha, misalnya "12345 60123". */
const qris = () => /^([A-Za-z0-9-]+) (\d{5})$/.exec(process.env.DOKU_QRIS ?? '');
/** Yang kode atau QR-nya bisa tampil di Kaswar lewat SNAP. */
export const caraSnap = (): string[] => (id() && rahasia() && pribadi() ? [...(qris() ? ['QRIS'] : []), ...awalan().keys()] : []);

const jakarta = (geser = 0) => new Date(Date.now() + geser + 7 * 3_600_000).toISOString().slice(0, 19) + '+07:00';
const tanda = (path: string, token: string, isi: string, waktu: string) => createHmac('sha512', rahasia())
  .update(`POST:${path}:${token}:${createHash('sha256').update(isi).digest('hex')}:${waktu}`).digest('base64');

let tersimpan = { kunci: '', token: '', habis: 0 };
async function token(alamat: string) {
  if (tersimpan.kunci === id() + alamat && tersimpan.habis > Date.now()) return tersimpan.token;
  const waktu = new Date().toISOString().slice(0, 19) + 'Z';
  const r = await fetch(alamat + '/authorization/v1/access-token/b2b', { method: 'POST', signal: AbortSignal.timeout(10_000), body: '{"grantType":"client_credentials"}', headers: {
    'Content-Type': 'application/json', 'X-CLIENT-KEY': id(), 'X-TIMESTAMP': waktu,
    'X-SIGNATURE': createSign('RSA-SHA256').update(`${id()}|${waktu}`).sign(createPrivateKey(Buffer.from(pribadi(), 'base64')), 'base64') } });
  const isi = await r.text(), j = r.ok ? JSON.parse(isi) as { accessToken?: string; expiresIn?: number | string } : {};
  if (!j.accessToken) throw new Error(`token ${r.status} ${isi.slice(0, 300)}`);
  tersimpan = { kunci: id() + alamat, token: j.accessToken, habis: Date.now() + (Number(j.expiresIn) || 900) * 1000 - 60_000 };
  return tersimpan.token;
}
export const cekToken = async (alamat: string) => { await token(alamat); };

async function kirim<T>(alamat: string, path: string, data: unknown): Promise<T> {
  const t = await token(alamat), waktu = jakarta(), isi = JSON.stringify(data);
  const r = await fetch(alamat + path, { method: 'POST', signal: AbortSignal.timeout(10_000), body: isi, headers: {
    'Content-Type': 'application/json', Authorization: `Bearer ${t}`, 'X-PARTNER-ID': id(), 'X-TIMESTAMP': waktu, 'X-SIGNATURE': tanda(path, t, isi, waktu),
    'X-EXTERNAL-ID': `${Date.now()}${randomInt(1e6, 1e7)}`, 'CHANNEL-ID': 'H2H' } });
  const jawab = await r.text();
  if (r.status === 401) tersimpan.habis = 0; // tokennya ditolak, yang berikutnya minta baru
  if (!r.ok) throw new Error(`${path} ${r.status} ${jawab.slice(0, 300)}`);
  return JSON.parse(jawab) as T;
}

type DataVa = { partnerServiceId?: string; customerNo?: string; virtualAccountNo?: string; trxId?: string; paidAmount?: { value?: string }; paymentFlagReason?: { english?: string } };

export async function buatVa(alamat: string, bank: string, order: string, nama: string, jumlah: number, menit: number) {
  const awal = awalan().get(bank as Bank)!;
  const { virtualAccountData: v } = await kirim<{ virtualAccountData?: DataVa }>(alamat, '/virtual-accounts/bi-snap-va/v1.1/transfer-va/create-va', {
    partnerServiceId: awal.padStart(8), virtualAccountName: `Kaswar ${nama.replace(/[^a-zA-Z0-9 ]/g, '')}`.trim().slice(0, 40), trxId: order,
    totalAmount: { value: `${jumlah}.00`, currency: 'IDR' }, virtualAccountTrxType: 'C', expiredDate: jakarta(menit * 60_000),
    additionalInfo: { channel: SALURAN[bank as Bank], virtualAccountConfig: { reusableStatus: false } },
  });
  // DOKU mengisi awalannya sampai 8 angka dengan spasi atau nol. Pembeli harus menerima nomor tanpa isian itu.
  const nomor = v?.partnerServiceId && v.customerNo ? v.partnerServiceId.trim().replace(/^0+(?=\d)/, '') + v.customerNo.trim() : v?.virtualAccountNo?.trim();
  if (!nomor || !/^\d{8,28}$/.test(nomor) || !nomor.startsWith(awal.replace(/^0+(?=\d)/, ''))) throw new Error(`nomor VA tidak wajar: ${JSON.stringify(v)?.slice(0, 300)}`);
  return nomor;
}

/** Benar hanya kalau DOKU sendiri menjawab sudah dibayar dan jumlahnya pas. Jawaban yang belum dikenal dicatat, tidak ditebak. */
export async function vaLunas(alamat: string, b: { bank: string; va: string; order_id: string; jumlah: number }) {
  const awal = awalan().get(b.bank as Bank);
  if (!awal) return false;
  const pola = awal.replace(/^0+(?=\d)/, '');
  const j = await kirim<{ virtualAccountData?: DataVa | DataVa[]; additionalInfo?: { trxId?: string } }>(alamat, '/orders/v1.0/transfer-va/status',
    { partnerServiceId: awal.padStart(8), customerNo: b.va.slice(pola.length), virtualAccountNo: awal.padStart(8) + b.va.slice(pola.length), additionalInfo: {} });
  return [j.virtualAccountData ?? []].flat().some(v => {
    const sebab = v.paymentFlagReason?.english ?? '', trx = v.trxId ?? j.additionalInfo?.trxId;
    if (/^(success|paid)/i.test(sebab)) return (trx === undefined || trx === b.order_id) && Number(v.paidAmount?.value) === b.jumlah;
    if (sebab && !/pending|expired/i.test(sebab)) console.error('doku: status VA belum dikenal', b.order_id, JSON.stringify(j).slice(0, 500));
    return false;
  });
}

export async function buatQris(alamat: string, order: string, jumlah: number, menit: number) {
  const [, merchantId, postalCode] = qris()!;
  const j = await kirim<{ qrContent?: string; referenceNo?: string }>(alamat, '/snap-adapter/b2b/v1.0/qr/qr-mpm-generate',
    { partnerReferenceNo: order, amount: { value: `${jumlah}.00`, currency: 'IDR' }, merchantId, terminalId: 'KASWAR01', validityPeriod: jakarta(menit * 60_000), additionalInfo: { postalCode, feeType: '1' } });
  if (!j.referenceNo || !j.qrContent || nominalQris(j.qrContent) !== jumlah) throw new Error(`QRIS tidak wajar: ${JSON.stringify(j).slice(0, 700)}`);
  return { kode: j.qrContent, rujukan: j.referenceNo };
}

/** 00 berarti berhasil. Kode lain berarti belum, batal, atau dikembalikan. */
export async function qrisLunas(alamat: string, b: { rujukan: string; order_id: string; jumlah: number }) {
  const merchantId = qris()?.[1];
  if (!merchantId) return false;
  const j = await kirim<{ latestTransactionStatus?: string; originalPartnerReferenceNo?: string; amount?: { value?: string } }>(alamat, '/snap-adapter/b2b/v1.0/qr/qr-mpm-query',
    { originalReferenceNo: b.rujukan, originalPartnerReferenceNo: b.order_id, serviceCode: '47', merchantId });
  return j.latestTransactionStatus === '00' && (j.originalPartnerReferenceNo ?? b.order_id) === b.order_id && Number(j.amount?.value) === b.jumlah;
}

/** Kabar VA dari DOKU. `sah` kalau tanda tangannya cocok, yang hanya bisa dibuat pemegang Secret Key. */
export function bacaKabarVa(kepala: (n: string) => string | undefined, path: string, mentah: string) {
  const isi = JSON.parse(mentah) as DataVa & { virtualAccountName?: string; paymentRequestId?: string; originalPartnerReferenceNo?: string };
  const t = (kepala('authorization') ?? '').replace(/^Bearer\s+/i, ''), waktu = kepala('x-timestamp') ?? '', dari = kepala('x-signature') ?? '';
  const sah = !!rahasia() && [mentah, JSON.stringify(isi)].some(x => cocok(dari, tanda(path, t, x, waktu)));
  return { sah, order: isi.trxId ?? isi.originalPartnerReferenceNo, jumlah: Number(isi.paidAmount?.value), balasan: { responseCode: '2002500', responseMessage: 'Successful', virtualAccountData: {
    partnerServiceId: isi.partnerServiceId, customerNo: isi.customerNo, virtualAccountNo: isi.virtualAccountNo, virtualAccountName: isi.virtualAccountName, paymentRequestId: isi.paymentRequestId, paidAmount: isi.paidAmount } } };
}
