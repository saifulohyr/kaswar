import { expect, test } from 'vitest';
import { angka, bacaJumlah, barcodeSah, idBaru, nilai, pecahan, rupiah, total } from '../index.ts';
import { struk, strukPrinter, strukWa } from '../struk.ts';
import { jual, orangBaru } from '../skema.ts';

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
  const id = idBaru(), b = { id, total: 1, cara: 'tunai', diterima: 1, orang_id: null, isi: [{ barang_id: id, jumlah: 1 }] };
  expect(jual.safeParse(b).success).toBe(true);
  for (const jumlah of [0, -1, 1e9, 0.0001, NaN]) expect(jual.safeParse({ ...b, isi: [{ barang_id: id, jumlah }] }).success).toBe(false);
  expect(jual.safeParse({ ...b, isi: [b.isi[0], b.isi[0]] }).success).toBe(false);
  const o = { id, nama: 'Bu Tini', wa: '', janji: null };
  for (const [wa, jadi] of [['', null], ['0812-3456 789', '628123456789'], ['+62 8123456789', '628123456789'], ['8123456789', '628123456789']]) expect(orangBaru.parse({ ...o, wa }).wa).toBe(jadi);
  expect(orangBaru.safeParse({ ...o, wa: '123' }).success).toBe(false);
});
test('struk muat di kertas 58 mm', () => {
  const baris = struk({ id: '', waktu: '2026-12-25T10:00:00Z', cara: 'tunai', status: 'selesai', total: 1234567, diterima: 2000000, kasir: 'Ani', orang_id: null, orang: null, dicek: null,
    isi: [{ barang_id: '', nama: 'Minyak goreng kemasan isi ulang dua liter ekstra', jumlah: 1.25, harga: 987654 }],
    pulsa: [{ id: '', jenis: 'token', ket: '20rb', nomor: '32012345678', harga: 22500 }, { id: '', jenis: 'pulsa', ket: 'Telkomsel 10rb', nomor: null, harga: 12000 }] }, { nama: 'Warung Bu Sitti yang di ujung gang dekat masjid', alamat: 'Jl. Trunojoyo 7' });
  expect(baris.filter(b => b.length > 32)).toEqual([]);
  expect(baris).toContain('Total                Rp1.234.567');
  expect(baris).toContain('  1,25 x 987.654       1.234.568');
  expect(baris).toContain('  32012345678             22.500');
  expect(baris).toContain('Pulsa Telkomsel 10rb      12.000');
  const cetak = strukPrinter(['Kopi é']), teks = String.fromCharCode(...cetak), gambar = teks.indexOf('\x1dv0\0');
  expect(teks.startsWith('\x1b@Kopi e\n')).toBe(true);
  expect([...cetak.slice(gambar + 4, gambar + 8)]).toEqual([24, 0, 48, 0]); // printer menunggu tepat 24 x 48 byte, lebih atau kurang membuat sisanya tercetak acak
  expect(teks.slice(gambar + 8 + 24 * 48)).toBe('kaswar.my.id\n\x1ba\0\n\n\n');
  expect(strukWa(baris).split('\n').slice(-3)).toEqual([' Struk ini dibuat pakai Kaswar', '          kaswar.my.id', '```']);
});

test('kembalian dipecah jadi lembar dan keping paling sedikit', () => {
  expect(pecahan(12_000)).toEqual([{ uang: 10_000, jumlah: 1 }, { uang: 2_000, jumlah: 1 }]);
  expect(pecahan(4_650)).toEqual([{ uang: 2_000, jumlah: 2 }, { uang: 500, jumlah: 1 }, { uang: 100, jumlah: 1 }]);
  expect(pecahan(0)).toEqual([]);
  for (let n = 0; n <= 200_000; n += 100) expect(pecahan(n).reduce((a, p) => a + p.uang * p.jumlah, 0)).toBe(n);
});
