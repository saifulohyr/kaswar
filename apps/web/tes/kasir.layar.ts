import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test as dasar, type Page } from '@playwright/test';
import { db } from '../../server/src/db.ts';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import { hp } from './hp.ts';
import { buatWarung, CONTOH } from '../../server/src/warung-uji.ts';

type W = Awaited<ReturnType<typeof buatWarung>>;
const test = dasar.extend<{ w: W; galat: string[] }>({
  w: async ({}, pakai) => {
    const w = await buatWarung();
    for (const b of CONTOH) await db.query('insert into barang (warung_id, nama, kategori, satuan, kode, harga, harga_beli, stok, batas_tipis) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [w.id, ...b]);
    await pakai(w);
  },
  galat: [async ({ page }, pakai) => { const g: string[] = []; page.on('pageerror', e => g.push(e.message)); await pakai(g); expect(g).toEqual([]); }, { auto: true }],
});

const masuk = async (page: Page, kunci: string) => { await hp(page, kunci); await page.goto('/app/jual'); await expect(page.getByRole('heading', { name: 'Jual apa?' })).toBeVisible(); };
const stok = async (w: W, nama: string) => (await db.query('select stok from barang where warung_id = $1 and nama = $2', [w.id, nama])).rows[0]?.stok;
const jumlahTransaksi = async (w: W) => (await db.query('select count(*)::int n from transaksi where warung_id = $1', [w.id])).rows[0].n;
const barang = (page: Page, nama: string) => page.locator('.gd button', { hasText: nama });
const muat = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const bacaQr = async (gambar: string) => {
  const wasm = readFileSync(fileURLToPath(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm')));
  prepareZXingModule({ overrides: { wasmBinary: wasm.buffer as ArrayBuffer } });
  return (await readBarcodes(Buffer.from(gambar.split(',')[1]!, 'base64')))[0]?.text;
};
const alatScan = async (page: Page, kode: string) => page.keyboard.type(kode + '\n', { delay: 2 });

test('jual tunai: ketuk, bayar, kembalian, stok berkurang', async ({ page, w }) => {
  await masuk(page, w.kasir);
  await barang(page, 'Mi goreng').click(); await barang(page, 'Mi goreng').click(); await barang(page, 'Kopi sachet').click();
  await muat(page);
  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Selesai' })).toBeDisabled();
  await page.getByRole('button', { name: '50rb', exact: true }).click();
  await muat(page);
  await page.getByRole('button', { name: 'Selesai' }).dblclick();
  await expect(page.getByText('Belanja Rp9.000, dibayar Rp50.000')).toBeVisible();
  await expect(page.locator('.ms .baca')).toHaveText('Rp41.000');
  expect([await stok(w, 'Mi goreng'), await stok(w, 'Kopi sachet'), await jumlahTransaksi(w)]).toEqual([46, 109, 1]);
  await page.getByRole('button', { name: 'Pembeli berikutnya' }).click();
  await expect(page.locator('.gd em')).toHaveCount(0);
});

test('internet putus setelah server mencatat: kirim lagi tidak mendobel, juga setelah aplikasi ditutup', async ({ page, w }) => {
  await masuk(page, w.kasir);
  await barang(page, 'Kecap').click();
  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await page.route('**/api/transaksi', async r => { if (r.request().method() === 'POST') { await r.fetch(); await r.abort(); } else await r.continue(); });
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByRole('button', { name: 'Kirim lagi' })).toBeVisible();
  await page.unroute('**/api/transaksi');
  await page.goto('/app/jual');
  await barang(page, 'Mi kuah').click(); // tidak boleh tercampur dengan belanja yang belum pasti
  await page.getByRole('button', { name: 'Kirim lagi' }).click();
  await expect(page.getByText('Belanja Rp9.000, dibayar Rp9.000')).toBeVisible();
  expect([await stok(w, 'Kecap'), await stok(w, 'Mi kuah'), await jumlahTransaksi(w)]).toEqual([11, 36, 1]);
});

test('kiloan diketik, dan harga yang baru diubah pemilik ketahuan', async ({ page, w, isMobile }) => {
  await masuk(page, w.kasir);
  await barang(page, 'Beras').click();
  if (isMobile) await page.getByRole('button', { name: /barang, lihat/ }).click();
  await page.getByLabel('Jumlah Beras').fill('1,5');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Bayar', exact: true }).last().click();
  await expect(page.locator('.atas .baca')).toHaveText('Rp21.000');
  await page.getByRole('button', { name: '100rb' }).click();
  await db.query(`update barang set harga = 15000 where warung_id = $1 and nama = 'Beras'`, [w.id]);
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByText('Harganya baru saja diubah')).toBeVisible();
  await expect(page.locator('.atas .baca')).toHaveText('Rp22.500');
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.locator('.ms .baca')).toHaveText('Rp77.500');
  expect(await stok(w, 'Beras')).toBe(30.5);
});

test('alat scan: barang dikenal masuk keranjang, yang baru didata lalu ikut terjual', async ({ page, w }) => {
  await masuk(page, w.pemilik);
  await page.getByLabel('Cari barang').click(); // kode yang ikut terketik di kotak cari harus dibersihkan
  await alatScan(page, '8990000100010');
  await expect(barang(page, 'Mi goreng').locator('em')).toHaveText('1');
  await expect(page.getByLabel('Cari barang')).toHaveValue('');
  await alatScan(page, 'KSW' + w.id.slice(0, 8));
  await expect(page.getByText('Belum ada di katalog')).toBeVisible();
  await page.getByLabel('Nama barang').fill('Kerupuk udang');
  await page.getByLabel('Harga jual').fill('2500');
  await page.getByLabel('Jumlah stok').fill('20');
  await page.getByLabel('Harga beli').fill('1900');
  await expect(page.getByLabel('Kategori')).toHaveValue('Makanan');
  await muat(page);
  await page.getByRole('button', { name: 'Simpan, lanjut scan' }).click();
  await expect(page.locator('.r', { hasText: 'Kerupuk udang' })).toBeVisible();
  await page.getByRole('button', { name: 'Bayar Rp6.000' }).click();
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByText('Belanja Rp6.000')).toBeVisible();
  expect(await stok(w, 'Kerupuk udang')).toBe(19);
});

test('scan di tengah mengisi barang baru tidak merusak isian', async ({ page, w }) => {
  await masuk(page, w.pemilik);
  await page.goto('/app/stok/baru');
  await page.getByLabel('Harga jual').fill('12500');
  await page.getByLabel('Nama barang').fill('Teh tarik');
  await alatScan(page, 'KSW' + w.id.slice(0, 8));
  await expect(page.getByText('Kode KSW')).toBeVisible();
  await expect(page.getByLabel('Nama barang')).toHaveValue('Teh tarik');
  await expect(page.getByLabel('Harga jual')).toHaveValue('12.500');
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(page.getByText('Teh tarik tersimpan')).toBeVisible();
});

test('isi stok lewat scan', async ({ page, w }) => {
  await masuk(page, w.kasir);
  await page.goto('/app/stok/scan');
  await expect(page.getByRole('button', { name: 'Isi stok' })).toBeVisible();
  for (const k of ['8990000100058', '8990000100058', '8990000100065']) await alatScan(page, k);
  await page.getByLabel('Jumlah masuk Sabun cuci').fill('24');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Stok jadi 50 bungkus')).toBeVisible();
  await page.getByRole('button', { name: 'Simpan stok 2 barang' }).click();
  await expect(page.getByText('Stok 2 barang bertambah')).toBeVisible();
  expect([await stok(w, 'Minyak 1 L'), await stok(w, 'Sabun cuci')]).toEqual([16, 50]);
});

test('rokok dikenali dari mereknya, bukan jadi gula, dan masuk kategori Rokok', async ({ page, w }) => {
  await masuk(page, w.pemilik);
  await page.goto('/app/stok/baru');
  for (const [nama, gambar] of [['Gudang Garam Filter 12', 'rokok'], ['Sampoerna Mild 16', 'rokok'], ['Garam 250 gr', 'gula'], ['Korek gas', 'data:']] as const) {
    await page.getByLabel('Nama barang').fill(nama);
    await expect(page.locator('.kpl img')).toHaveAttribute('src', new RegExp(gambar));
  }
  await page.getByLabel('Nama barang').fill('Gudang Garam Filter 12');
  await expect(page.getByLabel('Kategori')).toHaveValue('Rokok');
  await page.getByLabel('Harga jual').fill('26000');
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  await page.goto('/app/jual');
  await page.getByRole('button', { name: 'Rokok', exact: true }).click();
  await expect(page.locator('.gd button')).toHaveCount(1);
});

test('barang: ubah, foto sendiri, dan hak kasir', async ({ page, w, browser, baseURL }) => {
  await masuk(page, w.pemilik);
  await page.getByRole('button', { name: 'Stok', exact: true }).click();
  await page.getByRole('button', { name: /Telur/ }).click();
  await expect(page.getByLabel('Harga beli')).toHaveValue('26.400');
  await page.getByLabel('Stok sekarang').fill('12,25');
  await page.getByRole('button', { name: 'Ganti gambar' }).click();
  await muat(page);
  await page.getByLabel('Foto barang').setInputFiles('docs/merek/logo.png');
  await page.getByRole('button', { name: 'Simpan', exact: true }).click();
  const foto = page.locator('.r', { hasText: 'Telur' }).locator('img');
  await expect(foto).toHaveAttribute('src', /\/api\/barang\/.*\/foto\?v=/);
  await expect.poll(() => foto.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(300);
  expect(await stok(w, 'Telur')).toBe(12.25);

  const lain = await (await browser.newContext({ baseURL })).newPage();
  await masuk(lain, w.kasir);
  await lain.goto('/app/stok');
  await lain.getByRole('button', { name: /Telur/ }).click();
  await expect(lain.getByLabel('Harga jual')).toBeDisabled();
  await expect(lain.getByLabel('Stok sekarang')).toBeDisabled();
  await expect(lain.getByText('hanya bisa diubah pemilik')).toBeVisible();
  await expect(lain.getByLabel('Harga beli')).toHaveCount(0);
  await expect(lain.getByRole('button', { name: 'Hapus barang' })).toHaveCount(0);
  await lain.getByLabel('Nama barang').fill('Telur ayam');
  await muat(lain);
  await lain.getByRole('button', { name: 'Simpan', exact: true }).click();
  await expect(lain.locator('.r', { hasText: 'Telur ayam' })).toBeVisible();
  await lain.close();
});

test('riwayat: pemilik membatalkan, stok kembali', async ({ page, w }) => {
  await masuk(page, w.pemilik);
  await barang(page, 'Gula').click();
  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await page.getByRole('button', { name: 'Selesai' }).click();
  await page.getByRole('button', { name: 'Pembeli berikutnya' }).click();
  await page.goto('/app/riwayat');
  await page.locator('.r', { hasText: 'Tunai' }).click();
  await page.getByRole('button', { name: 'Batalkan transaksi' }).click();
  expect(await stok(w, 'Gula ¼ kg')).toBe(5);
  await page.getByRole('button', { name: 'Tekan sekali lagi' }).click();
  await expect(page.getByText('Dibatalkan.', { exact: true })).toBeVisible();
  expect(await stok(w, 'Gula ¼ kg')).toBe(6);
});

test('habis 30 hari: terkunci saat itu juga, menghapus popup tidak membuka data', async ({ page, w }) => {
  await masuk(page, w.pemilik);
  await barang(page, 'Mi goreng').click();
  await expect(page.getByText(/hari lagi|sisa.*hari/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await db.query(`update warung set mulai_gratis = now() - interval '31 days' where id = $1`, [w.id]);
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByRole('heading', { name: 'Seumur hidup, cuma Rp105.000' })).toBeVisible();
  await page.evaluate(() => document.querySelector('.kci')!.remove());
  expect(await page.evaluate(async () => (await fetch('/api/barang')).status)).toBe(402);
  await page.goto('/app/jual').catch(() => {});
  await expect(page.getByRole('heading', { name: 'Seumur hidup, cuma Rp105.000' })).toBeVisible();
  expect(await jumlahTransaksi(w)).toBe(0);
});

test('barang tanpa barcode dibuatkan label QR, lalu labelnya bisa di-scan untuk jualan', async ({ page, w, isMobile }) => {
  await masuk(page, w.kasir);
  await page.goto('/app/stok');
  await page.getByRole('button', { name: /Label QR/ }).click();
  await page.getByRole('button', { name: /Beras.*Buat/ }).click();
  await expect(page.getByRole('img', { name: 'Label Beras' })).toBeVisible();
  await muat(page);
  const { kode } = (await db.query(`select kode from barang where warung_id = $1 and nama = 'Beras'`, [w.id])).rows[0];
  expect(kode).toMatch(/^KW-[0-9A-F]{8}$/);
  expect(await page.evaluate(async () => { // gambarnya dibaca pembaca QR sungguhan
    const svg = document.querySelector('.lembar svg')!, i = new Image(), c = document.createElement('canvas'), x = c.getContext('2d')!;
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', '300'); svg.setAttribute('height', '300');
    i.src = 'data:image/svg+xml,' + encodeURIComponent(svg.outerHTML); await i.decode();
    c.width = c.height = 340; x.fillStyle = '#fff'; x.fillRect(0, 0, 340, 340); x.drawImage(i, 20, 20); return c.toDataURL();
  }).then(bacaQr)).toBe(kode);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.lembar figure')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cetak label' })).toBeHidden();
  expect((await page.pdf({ format: 'A4' })).toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1); // tidak ada halaman kosong
  await page.emulateMedia({ media: 'screen' });
  await page.goto('/app/jual');
  await expect(barang(page, 'Beras')).toBeVisible();
  await alatScan(page, kode);
  await expect(isMobile ? page.locator('.kr') : page.getByLabel('Jumlah Beras')).toBeVisible();
});
