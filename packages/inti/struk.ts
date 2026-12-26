import { angka, namaPulsa, nilai, rupiah } from './index.ts';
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
    ...t.isi.flatMap(b => [...potong(b.nama), ...kiriKanan(`  ${angka(b.jumlah)} x ${angka(b.harga)}`, angka(nilai(b)))]),
    ...t.pulsa.flatMap(p => (p.nomor ? [...potong(namaPulsa(p)), ...kiriKanan(`  ${p.nomor}`, angka(p.harga))] : kiriKanan(namaPulsa(p), angka(p.harga)))), garis,
    ...kiriKanan('Total', rupiah(t.total)),
    ...(t.diterima !== null ? [...kiriKanan('Dibayar', rupiah(t.diterima)), ...kiriKanan('Kembalian', rupiah(t.diterima - t.total))] : kiriKanan('Cara bayar', CARA[t.cara])),
    ...(t.orang ? kiriKanan('Kasbon', t.orang) : []),
    ...(t.status === 'batal' ? ['', ...tengah('DIBATALKAN')] : []), '', ...tengah('Terima kasih'),
  ];
}
export const ALAMAT = 'kaswar.my.id';
/** Untuk WhatsApp: tanda ``` membuat hurufnya sama lebar, jadi angkanya tetap lurus. Alamat di dalamnya juga tidak jadi pratinjau tautan yang besar. */
export const strukWa = (baris: string[]) => '```\n' + [...baris, '', ...tengah('Struk ini dibuat pakai Kaswar'), ...tengah(ALAMAT)].join('\n') + '\n```';

/** Logo Kaswar hitam putih, 192 x 48 titik (24 mm di kertas), 8 titik per byte. Sumbernya apps/web/public/logo-struk.svg. */
const LOGO = 'AP////8AAAAAAAAAAAAAAAAAAAAAAAAAB//////AAAAAAAAAAAAAAAAAAAAAAAAAD//////gAAAAAAAAAAAAAAAAAAAAAAAAH//////wAAAAAAAAAAAAAAAAAAAAAAAAP//////4AAAAAAAAAAAAAAAAAAAAAAAAP//////8AAAAAAAAAAAAAAAAAAAAAAAAf//////8AAAAAAAAAAAAAAAAAAAAAAAAf//////+AAAAAAAAAAAAAAAAAAAAAAAA///////+AAAAAAAAAAAAAAAAAAAAAAAA//gAAD/+AB+AH8AAAAAAAAAAAAAAAAAA//AAAB/+AB+AP4AAAAAAAAAAAAAAAAAA//AAAA/+AB+AfwAAAAAAAAAAAAAAAAAA/+AAAA/+AB+A/gAAAAAAAAAAAAAAAAAA/+AAAAf+AB+B/AAAAAAAAAAAAAAAAAAA/8AAAAf+AB+D+AAAAAAAAAAAAAAAAAAA/4AAAAP+AB+H8AAAAAAAAAAAAAAAAAAA/4AAAAP+AB+P4AAAAAAAAAAAAAAAAAAA/4AgCAP+AB+f4AD+AAfwPgH4B8D+AHw8/8AwCAP+AB+fwAf/gB/+PwP4D8f/gH78/+BwHAf+AB+/gA//4D//PwP8D8//4H/8//D8fx/+AB//AB//8H//vwP8D9//8H/8///////+AB//AB//8H//nwP8D5//8H/8///////+AB//gD+D+Hwfnwf+H7+D+H/8//AP4A/+AB//wD8B+PwP34f+H78B+H8A//APgB/+AB//wAAB+PwAH4f+HwAB+H4A//APAD/+AB//4AAB+H/gD4++HwAB+H4A//AOAH/+AB/P4AP/+H/+D4+fPwP/+H4A//AAAf/+AB+H8Af/+D//D8+fPw//+H4A//AAA//+AB+H+A//+B//h88fPh//+H4A//AAB//+AB+D+B//+A//x98PPh//+H4A//AAD//+AB+B/D+B+AB/x98Pvj8B+H4A//AAB//+AB+B/D8B+AAPx/8P/D8B+H4A//AAA//+AB+A/j8D/PwHw/4P/D8D/H4A//AAAP/+AB+A/z8H/v4Pw/4H/D8H/n4A//AOAH/+AB+Afz///v//w/4H/D///n4A//APAD/+AB+AP5///n//gf4H+D///n4A//APgB/+AB+AP9/+fj//gfwD+B/+fn4A//APwA/+AB+AH8f8Ph/+AfwD+A/8Pn4A///////+AB8AD8PwAgf4APgB8APwAnwAf//////+AAAAAAAAAAAAAAAAAAAAAAAAf//////8AAAAAAAAAAAAAAAAAAAAAAAAf//////8AAAAAAAAAAAAAAAAAAAAAAAAP//////4AAAAAAAAAAAAAAAAAAAAAAAAH//////4AAAAAAAAAAAAAAAAAAAAAAAAD//////wAAAAAAAAAAAAAAAAAAAAAAAAB//////AAAAAAAAAAAAAAAAAAAAAAAAAAf////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
// ESC a 1: rata tengah. GS v 0: gambar titik, diikuti lebar dalam byte dan tinggi dalam titik.
/** Perintah ESC/POS, bahasa yang dimengerti printer kasir 58 mm. Huruf di luar ASCII diganti, karena tiap printer berbeda. */
export const strukPrinter = (baris: string[]) => Uint8Array.from('\x1b@' + baris.map(b => b.normalize('NFKD').replace(/[^\x20-\x7e]/g, '')).join('\n')
  + `\n\n\x1ba\x01Struk ini dibuat pakai\n\x1dv0\0${String.fromCharCode(24, 0, 48, 0)}${atob(LOGO)}${ALAMAT}\n\x1ba\0\n\n\n`, h => h.charCodeAt(0));
