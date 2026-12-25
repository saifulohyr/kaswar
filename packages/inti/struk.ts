import { angka, nilai, rupiah } from './index.ts';
import type { Transaksi } from './skema.ts';

const LEBAR = 32; // huruf per baris di kertas 58 mm
const kiriKanan = (a: string, b: string) => a.length + b.length < LEBAR ? [a + ' '.repeat(LEBAR - a.length - b.length) + b] : [...potong(a), b.padStart(LEBAR)];
const potong = (s: string): string[] => {
  const baris: string[] = [];
  let kini = '';
  for (const kata of s.split(/\s+/).flatMap(k => k.match(/.{1,32}/g) ?? [])) {
    if (kini && kini.length + 1 + kata.length > LEBAR) { baris.push(kini); kini = kata; } else kini = kini ? `${kini} ${kata}` : kata;
  }
  return kini ? [...baris, kini] : baris;
};
const tengah = (s: string) => potong(s).map(b => ' '.repeat(Math.floor((LEBAR - b.length) / 2)) + b);
export const CARA = { tunai: 'Tunai', qris: 'QRIS', kasbon: 'Kasbon' } as const;

/** Isi struk, satu baris per anggota, paling panjang 32 huruf. */
export function struk(t: Transaksi, warung: { nama: string; alamat: string }) {
  const garis = '-'.repeat(LEBAR), w = new Date(t.waktu);
  return [
    ...tengah(warung.nama), ...tengah(warung.alamat), garis,
    ...kiriKanan(`${w.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${w.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`, t.kasir), garis,
    ...t.isi.flatMap(b => [...potong(b.nama), ...kiriKanan(`  ${angka(b.jumlah)} x ${angka(b.harga)}`, angka(nilai(b)))]), garis,
    ...kiriKanan('Total', rupiah(t.total)),
    ...(t.diterima !== null ? [...kiriKanan('Dibayar', rupiah(t.diterima)), ...kiriKanan('Kembalian', rupiah(t.diterima - t.total))] : kiriKanan('Cara bayar', CARA[t.cara])),
    ...(t.orang ? kiriKanan('Kasbon', t.orang) : []),
    ...(t.status === 'batal' ? ['', ...tengah('DIBATALKAN')] : []), '', ...tengah('Terima kasih'),
  ];
}
/** Untuk WhatsApp: tanda ``` membuat hurufnya sama lebar, jadi angkanya tetap lurus. */
export const strukWa = (baris: string[]) => '```\n' + baris.join('\n') + '\n```';
/** Perintah ESC/POS, bahasa yang dimengerti printer kasir 58 mm. Huruf di luar ASCII diganti, karena tiap printer berbeda. */
export const strukPrinter = (baris: string[]) => new TextEncoder().encode('\x1b@' + baris.map(b => b.normalize('NFKD').replace(/[^\x20-\x7e]/g, '')).join('\n') + '\n\n\n\n');
