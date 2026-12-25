// Membuat warung contoh dan tautan masuknya. Untuk mencoba saja: npm run warung-uji
import { randomBytes } from 'node:crypto';
import { db } from './db.ts';
import { buatPerangkat } from './perangkat.ts';

export async function buatWarung(nama = 'Warung uji', hariLalu = 0) {
  const satu = async (sql: string, isi: unknown[]) => (await db.query<{ id: string }>(sql + ' returning id', isi)).rows[0]!.id;
  const akun = await satu('insert into akun (wa) values ($1)', ['uji-' + randomBytes(6).toString('hex')]);
  const id = await satu(`insert into warung (akun_id, nama, mulai_gratis) values ($1, $2, now() - $3 * interval '1 day')`, [akun, nama, hariLalu]);
  const orang = (n: string, p: string) => satu(`insert into kasir (warung_id, nama, peran, pin_hash) values ($1, $2, $3, '')`, [id, n, p]);
  const pemilik = await orang('Pemilik', 'pemilik'), kasir = await orang('Ani', 'kasir');
  return { id, pemilik: await buatPerangkat(id, pemilik), kasir: await buatPerangkat(id, kasir) };
}

// nama, kategori, satuan, barcode, harga jual, harga beli, stok, batas tipis
export const CONTOH: [string, string, string, string | null, number, number, number, number][] = [
  ['Mi goreng', 'Makanan', 'bungkus', '8990000100010', 3500, 2900, 48, 10], ['Kopi sachet', 'Minuman', 'sachet', '8990000100027', 2000, 1500, 110, 20],
  ['Telur', 'Sembako', 'kg', null, 29000, 26400, 9.5, 3], ['Beras', 'Sembako', 'kg', null, 14000, 12500, 32, 10],
  ['Minyak 1 L', 'Sembako', 'botol', '8990000100058', 18000, 16300, 14, 5], ['Sabun cuci', 'Cuci', 'bungkus', '8990000100065', 5000, 4200, 26, 8],
  ['Gula ¼ kg', 'Sembako', 'kantong', null, 4500, 3900, 6, 8], ['Air galon', 'Minuman', 'galon', null, 6000, 4500, 4, 5],
  ['Kecap', 'Makanan', 'botol', '8990000100096', 9000, 7600, 12, 4], ['Mi kuah', 'Makanan', 'bungkus', '8990000100102', 3500, 2900, 36, 10],
  ['Sampo sachet', 'Cuci', 'sachet', '8990000100119', 1000, 700, 85, 20], ['Gas 3 kg', 'Sembako', 'tabung', null, 22000, 19000, 0, 3],
];

if (process.argv[1]?.endsWith('warung-uji.ts')) {
  const w = await buatWarung();
  for (const b of CONTOH) await db.query('insert into barang (warung_id, nama, kategori, satuan, kode, harga, harga_beli, stok, batas_tipis) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [w.id, ...b]);
  const alamat = `http://localhost:${process.env.PORT ?? 3000}/app/#kunci=`;
  console.log(`Buka sebagai pemilik:\n${alamat}${w.pemilik}\n\nBuka sebagai kasir (pakai browser lain):\n${alamat}${w.kasir}`);
  await db.end();
}
