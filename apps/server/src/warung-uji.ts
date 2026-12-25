// Membuat warung contoh dan tautan masuknya. Untuk mencoba saja: npm run warung-uji
import { randomBytes } from 'node:crypto';
import { buatPin, buatUndangan } from './akun.ts';
import { db } from './db.ts';
import { buatPerangkat } from './perangkat.ts';

export async function buatWarung(nama = 'Warung uji', hariLalu = 0) {
  const satu = async (sql: string, isi: unknown[]) => (await db.query<{ id: string }>(sql + ' returning id', isi)).rows[0]!.id;
  const wa = '620' + BigInt('0x' + randomBytes(5).toString('hex')); // tidak mungkin nomor sungguhan
  const akun = await satu('insert into akun (wa) values ($1)', [wa]);
  const id = await satu(`insert into warung (akun_id, nama, mulai_gratis) values ($1, $2, now() - $3 * interval '1 day')`, [akun, nama, hariLalu]);
  const orang = async (n: string, p: string, pin: string) => satu(`insert into kasir (warung_id, nama, peran, pin_hash) values ($1, $2, $3, $4)`, [id, n, p, await buatPin(pin)]);
  const [idPemilik, idKasir] = await Promise.all([orang('Pemilik', 'pemilik', '1234'), orang('Ani', 'kasir', '5678')]);
  await db.query('insert into shift (warung_id, kasir_id, uang_awal) values ($1, $2, 0)', [id, idPemilik]);
  return { id, wa, idPemilik, idKasir, pemilik: await buatPerangkat(id, idPemilik), kasir: await buatPerangkat(id, idKasir) };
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
  const tautan = async () => `http://localhost:${process.env.PORT ?? 3000}/app/#undang=${await buatUndangan(w.id, 24 * 60)}`;
  console.log(`Warung contoh siap. PIN pemilik 1234, PIN kasir Ani 5678.\n\nTautan sekali pakai, berlaku 24 jam:\n${await tautan()}\n\nUntuk HP atau browser kedua:\n${await tautan()}`);
  await db.end();
}
