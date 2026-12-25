import { expect, test } from 'vitest';
import { angka, bacaJumlah, barcodeSah, idBaru, nilai, rupiah, total } from '../index.ts';
import { jualTunai } from '../skema.ts';

test('uang selalu bulat, juga untuk kiloan', () => {
  expect(nilai({ harga: 14000, jumlah: 0.25 })).toBe(3500);
  expect(nilai({ harga: 1000, jumlah: 0.333 })).toBe(333);
  expect(nilai({ harga: 14500, jumlah: 1.1 })).toBe(15950);
  expect(total([{ harga: 100, jumlah: 0.1 }, { harga: 100, jumlah: 0.2 }])).toBe(30);
  for (let j = 1; j <= 5000; j++) expect(nilai({ harga: 1000, jumlah: j / 1000 })).toBe(j);
});
test('tulisan rupiah dan jumlah', () => {
  expect(rupiah(1187000)).toBe('Rp1.187.000');
  expect(rupiah(-500)).toBe('-Rp500');
  expect(angka(1.5)).toBe('1,5');
  expect(bacaJumlah('1,5')).toBe(1.5);
  expect(bacaJumlah(' ,5')).toBe(0.5);
  for (const s of ['', '-1', 'abc', '1,2345', '1.000.000']) expect(bacaJumlah(s)).toBeNaN();
});
test('barcode kemasan', () => {
  for (const k of ['4006381333931', '96385074', '036000291452']) expect(barcodeSah(k)).toBe(true);
  for (const k of ['4006381333932', '123', 'TM-0001', '']) expect(barcodeSah(k)).toBe(false);
});
test('kiriman ngawur ditolak', () => {
  const id = idBaru(), b = { id, total: 1, diterima: 1, isi: [{ barang_id: id, jumlah: 1 }] };
  expect(jualTunai.safeParse(b).success).toBe(true);
  for (const jumlah of [0, -1, 1e9, 0.0001, NaN]) expect(jualTunai.safeParse({ ...b, isi: [{ barang_id: id, jumlah }] }).success).toBe(false);
  expect(jualTunai.safeParse({ ...b, isi: [b.isi[0], b.isi[0]] }).success).toBe(false);
});
