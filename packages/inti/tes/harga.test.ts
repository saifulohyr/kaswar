import { globSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { rupiah } from '../index.ts';
import { HARGA_AKTIVASI } from '../skema.ts';

test('harga aktivasi sama di aplikasi, landing page, dan dokumen', () => {
  const akar = new URL('../../../', import.meta.url), salah: string[] = [], benar = rupiah(HARGA_AKTIVASI).replace(/\s/g, '');
  const file = globSync(['apps/{web,situs}/src/**/*.{ts,tsx,js,astro,md}', 'docs/**/*.{md,html}', 'README.md'], { cwd: akar }).filter(f => !f.includes('panduan')); // angka di panduan adalah contoh hitungan warung
  let ketemu = 0;
  for (const f of file) {
    // Harga yang tertulis dekat kata-kata tentang aktivasi. Harga barang contoh dan rincian biaya tidak ikut.
    const isi = readFileSync(new URL(f, akar), 'utf8');
    for (const m of isi.matchAll(/(?:cuma|bayar|sekali|aktivasi|dari tiap|warung|jumlahnya pas)[ *]{1,4}(Rp\d{2,3}\.000)|(Rp\d{2,3}\.000)[ ,*]{1,4}(?:per tahun|untuk setahun|setahun)/gi)) {
      ketemu++;
      if ((m[1] ?? m[2]) !== benar) salah.push(`${f}: ${m[0]}`);
    }
    if (/seumur hidup|sekali bayar|bayar sekali|selamanya/i.test(isi)) salah.push(`${f}: masih menulis harga sekali bayar`);
    if (/Rp ?99\.000|\b99[_]?000\b(?!\))|\b99 ?(?:k|rb|ribu)\b/i.test(isi) && !f.endsWith('pasang-db.ts')) salah.push(`${f}: harga lama`);
  }
  expect(salah).toEqual([]);
  expect(ketemu).toBeGreaterThan(20);
  expect(readFileSync(new URL('apps/web/src/layar/Aktivasi.tsx', akar), 'utf8')).toContain(`HARGA = ${String(HARGA_AKTIVASI).replace(/(\d)(\d{3})$/, '$1_$2')};`);
  expect(readFileSync(new URL('apps/situs/src/pages/index.astro', akar), 'utf8')).toContain(`price: '${HARGA_AKTIVASI}'`);
});
