import { expect, test as dasar, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { encode } from 'uqr';
import { db } from '../../server/src/db.ts';
import { buatWarung, CONTOH } from '../../server/src/warung-uji.ts';
import { qrisUji } from '../../server/tes/qris-uji.ts';
import { hp } from './hp.ts';

type W = Awaited<ReturnType<typeof buatWarung>>;
const test = dasar.extend<{ w: W; galat: string[] }>({
  w: async ({}, pakai) => {
    const w = await buatWarung('Warung Bu Sitti');
    for (const b of CONTOH) await db.query('insert into barang (warung_id, nama, kategori, satuan, kode, harga, harga_beli, stok, batas_tipis) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [w.id, ...b]);
    await pakai(w);
  },
  galat: [async ({ page }, pakai) => { const g: string[] = []; page.on('pageerror', e => g.push(e.message)); await pakai(g); expect(g).toEqual([]); }, { auto: true }],
});
const muat = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const barang = (page: Page, nama: string) => page.locator('.gd button', { hasText: nama });
const bayar = async (page: Page, nama: string) => { await page.goto('/app/jual'); await barang(page, nama).click(); await page.getByRole('button', { name: 'Bayar', exact: true }).click(); };
const stok = async (w: W, nama: string) => (await db.query('select stok from barang where warung_id = $1 and nama = $2', [w.id, nama])).rows[0]?.stok;

test('shift: buka, jual, kas keluar, tutup dengan selisih', async ({ page, w }) => {
  await db.query('update shift set ditutup = now(), uang_akhir = 0, seharusnya = 0 where warung_id = $1', [w.id]);
  await hp(page, w.kasir);
  await page.goto('/app/jual');
  await page.getByLabel('Uang di laci sekarang').fill('200000');
  await expect(page.getByLabel('Uang di laci sekarang')).toHaveValue('200.000');
  await page.getByRole('button', { name: 'Mulai jaga' }).click();
  await barang(page, 'Mi goreng').click();
  await page.getByRole('button', { name: 'Bayar', exact: true }).click();
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await page.getByRole('button', { name: 'Selesai' }).click();
  await page.getByRole('button', { name: 'Pembeli berikutnya' }).click();
  await page.goto('/app/kas-keluar');
  await page.getByLabel('Untuk apa').fill('Es batu');
  await page.getByLabel('Jumlah', { exact: true }).fill('5000');
  await page.getByRole('button', { name: 'Catat' }).click();
  await expect(page.locator('.r', { hasText: 'Es batu' })).toContainText('-5.000');
  await muat(page);
  await page.goto('/app/shift');
  await expect(page.locator('.jm b')).toHaveText('Rp198.500');
  await page.getByLabel(/Uang di laci setelah/).fill('198000');
  await expect(page.getByText('-500', { exact: true })).toBeVisible();
  await muat(page);
  await page.getByRole('button', { name: 'Tutup shift' }).click();
  await expect(page.getByText('Shift ditutup')).toBeVisible();
  await page.getByRole('button', { name: 'Ganti yang jaga' }).click();
  await expect(page.getByText('Siapa yang jaga?')).toBeVisible();
});

test('QRIS: pasang dari foto, selesai setelah dicek kasir, dan bisa ganti cara bayar', async ({ page, w }) => {
  await hp(page, w.pemilik);
  await page.goto('/app/menu/qris');
  const { data, size } = encode(qrisUji('ID' + randomUUID().slice(0, 13), 'WARUNG BU SITTI'), { border: 4 });
  // Foto dibuat di browser: QR di atas kertas, sedikit miring.
  const foto = await page.evaluate(({ data, size }) => {
    const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = 1500; c.height = 2000;
    x.fillStyle = '#c9b8a8'; x.fillRect(0, 0, 1500, 2000); x.translate(750, 1000); x.rotate(0.12); x.fillStyle = '#fff'; x.fillRect(-520, -520, 1040, 1040); x.fillStyle = '#111';
    const k = 1000 / size; data.forEach((b, j) => b.forEach((h, i) => { if (h) x.fillRect(i * k - 500, j * k - 500, k + 0.6, k + 0.6); }));
    return c.toDataURL('image/jpeg', 0.7).split(',')[1]!;
  }, { data, size });
  const kirimFoto = (name: string, buffer: Buffer) => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'image/jpeg', buffer });
  await kirimFoto('bukan.jpg', Buffer.from('bukan gambar'));
  await expect(page.getByText('QR-nya tidak terbaca')).toBeVisible();
  await kirimFoto('qris.jpg', Buffer.from(foto, 'base64'));
  await expect(page.locator('.siapa')).toHaveText('WARUNG BU SITTI', { timeout: 15_000 });
  await muat(page);
  await page.getByRole('button', { name: 'Benar, pasang' }).click();
  await expect(page.getByText('Diisi otomatis')).toBeVisible();

  await bayar(page, 'Kecap');
  await page.getByRole('button', { name: 'QRIS', exact: true }).click();
  await expect(page.getByRole('img', { name: 'QRIS Rp9.000' })).toBeVisible();
  await muat(page);
  await page.reload(); // aplikasi tertutup selagi menunggu
  await expect(page.getByRole('img', { name: 'QRIS Rp9.000' })).toBeVisible();
  expect(await stok(w, 'Kecap')).toBe(12);
  await expect(page.getByText('Lihat dulu uangnya di aplikasi QRIS')).toBeVisible();
  await page.getByRole('button', { name: 'Sudah dicek, uang masuk' }).click();
  await expect(page.locator('.bn')).toHaveText('Uang masuk');
  expect(await stok(w, 'Kecap')).toBe(11);
  await page.getByRole('button', { name: 'Pembeli berikutnya' }).click();

  await bayar(page, 'Mi kuah');
  await page.getByRole('button', { name: 'QRIS', exact: true }).click();
  await expect(page.locator('.qr')).toBeVisible();
  await page.getByRole('button', { name: 'Tunai', exact: true }).click();
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByText('Kembaliannya')).toBeVisible();
  const { rows } = await db.query('select cara, status from transaksi where warung_id = $1 order by waktu', [w.id]);
  expect(rows).toEqual([{ cara: 'qris', status: 'selesai' }, { cara: 'qris', status: 'batal' }, { cara: 'tunai', status: 'selesai' }]);
});

test('kasbon: orang baru saat bayar, ingatkan, dan bayar sebagian', async ({ page, w }) => {
  await hp(page, w.kasir);
  await bayar(page, 'Minyak 1 L');
  await page.locator('.cara').getByRole('button', { name: 'Kasbon' }).click();
  await expect(page.getByRole('button', { name: /^Catat kasbon/ })).toBeDisabled();
  await page.getByRole('button', { name: /Orang baru/ }).click();
  await page.getByLabel('Nama').fill('Pak Rahmat');
  await page.getByLabel('Nomor WhatsApp').fill('0812 3456 7890');
  await page.getByLabel('Janji bayar').fill('2026-12-01');
  await muat(page);
  await page.getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('button', { name: 'Catat kasbon Pak Rahmat' }).click();
  await expect(page.getByText('Kasbon dicatat')).toBeVisible();
  await page.goto('/app/kasbon');
  await page.getByRole('button', { name: /Pak Rahmat/ }).click();
  await expect(page.getByText(/Lewat janji/).first()).toBeVisible();
  expect(decodeURIComponent((await page.getByRole('link', { name: /Ingatkan/ }).getAttribute('href'))!)).toMatch(/wa\.me\/6281234567890\?text=Halo Pak Rahmat, ini dari Warung Bu Sitti.*Rp18\.000/);
  await page.getByRole('button', { name: 'Terima bayaran' }).click();
  await page.getByLabel('Dibayar sekarang').fill('20000');
  await expect(page.getByRole('button', { name: 'Simpan' })).toBeDisabled();
  await page.getByLabel('Dibayar sekarang').fill('8000');
  await muat(page);
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('.pan').last().locator('.bs .baca')).toHaveText('Rp10.000');
  await page.goto('/app/kasbon/baru');
  await page.getByLabel('Nama').fill('pak rahmat');
  await expect(page.getByText('Pak Rahmat sudah ada')).toBeVisible();
  await page.getByLabel('Jumlah utang').fill('5000');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('.pan').last().locator('.bs .baca')).toHaveText('Rp15.000');
});

test('laporan, setoran, struk, dan semua menu terbuka tanpa galat', async ({ page, w }) => {
  await hp(page, w.pemilik);
  await bayar(page, 'Mi goreng');
  await page.getByRole('button', { name: '10rb', exact: true }).click();
  await page.getByRole('button', { name: 'Selesai' }).click();
  await page.getByRole('button', { name: 'Struk' }).click();
  expect(decodeURIComponent((await page.getByRole('link', { name: /Kirim struk/ }).getAttribute('href'))!)).toContain('Kembalian                Rp6.500');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.struk')).toContainText('kaswar.my.id');
  await expect.poll(() => page.locator('.struk img').evaluate((i: HTMLImageElement) => i.checkVisibility({ visibilityProperty: true }) && i.naturalWidth > 0)).toBe(true);
  expect((await page.pdf({ width: '58mm', height: '200mm' })).toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await page.emulateMedia({ media: 'screen' });
  await page.goto('/app/beranda');
  await expect(page.locator('.pan').first().locator('.atas .baca')).toHaveText('Rp3.500');
  // Penjualan kemarin dan dua minggu lalu dibuka dari Beranda.
  const tanggal = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  for (const [n, total] of [[1, 7000], [14, 25000]] as const) await db.query(`insert into transaksi (id, warung_id, shift_id, kasir_id, waktu, cara, status, total) select $1, w.warung_id, w.id, w.kasir_id, $3::timestamptz, 'qris', 'selesai', $4 from shift w where w.warung_id = $2 limit 1`, [randomUUID(), w.id, tanggal(n) + 'T10:00:00+07:00', total]);
  await page.getByLabel('Pilih tanggal').fill(tanggal(1));
  await expect(page.locator('.pan').first().locator('.atas .baca')).toHaveText('Rp7.000');
  await expect(page.getByRole('heading', { name: 'Barusan' })).toHaveCount(0);
  await muat(page);
  await page.getByLabel('Pilih tanggal').fill(tanggal(14));
  await expect(page.locator('.pan').first().locator('.atas .baca')).toHaveText('Rp25.000');
  await expect(page.locator('.kc')).toContainText(`${Number(tanggal(14).slice(8))} `);
  await db.query('delete from transaksi where warung_id = $1 and total in (7000, 25000)', [w.id]); // supaya tidak ikut terhitung di Bulan ini
  await page.getByRole('button', { name: 'Kembali ke hari ini' }).click();
  await expect(page.locator('.pan').first().locator('.atas .baca')).toHaveText('Rp3.500');
  await page.goto('/app/laporan');
  await expect(page.getByRole('button', { name: /, Rp3\.500$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Bulan ini' }).click();
  await expect(page.locator('.lbx')).toContainText('Transaksi1');
  for (const p of ['laporan', 'laporan/setoran', 'riwayat', 'menu', 'menu/printer', 'menu/bantuan', 'menu/pasang', 'menu/warung', 'menu/aktivasi', 'kasbon', 'beranda']) {
    await page.goto('/app/' + p);
    await expect(page.locator('.pan h1').first()).toBeVisible();
    await muat(page);
  }
});

test('Pasang Kaswar: APK hanya ditawarkan di Android yang sudah bayar', async ({ page, w }) => {
  const unduh = page.getByRole('button', { name: 'Unduh aplikasi Android' }), android = await page.evaluate(() => /Android/.test(navigator.userAgent));
  await hp(page, w.kasir);
  await page.goto('/app/menu/pasang');
  await expect(page.getByText('Tambah ke Layar Utama')).toBeVisible();
  await expect(unduh).toHaveCount(0);
  await db.query(`update warung set aktif_sampai = now() + interval '1 year' where id = $1`, [w.id]);
  await page.reload();
  await expect(page.getByText('Tambah ke Layar Utama')).toBeVisible();
  await expect(unduh).toHaveCount(android ? 1 : 0);
  if (!android) return;
  await page.route('**/api/apk', r => r.fulfill({ status: 404 }));
  await unduh.click();
  await expect(page.getByText('belum tersedia')).toBeVisible();
});

test('pulsa: saldo dicatat, dijual bersama barang, saldo berkurang, lalu dibatalkan', async ({ page, w }) => {
  await hp(page, w.pemilik);
  await page.goto('/app/jual');
  await barang(page, 'Mi goreng').click();
  await barang(page, 'dan token').click();
  await page.getByRole('button', { name: /Saldo pulsa/ }).click();
  await page.getByLabel('Saldo di aplikasi sekarang').fill('60000');
  await expect(page.getByLabel('Ingatkan kalau tinggal')).toHaveValue('50.000');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.locator('.bs .baca').last()).toHaveText('Rp60.000');
  await muat(page);
  await page.getByRole('button', { name: 'Kembali' }).click();

  const masuk = page.getByRole('button', { name: 'Masukkan keranjang' });
  await page.getByRole('button', { name: 'Token', exact: true }).click();
  await page.getByLabel('Nominal token').fill('20rb');
  await page.getByLabel('Modal').fill('20500');
  await expect(masuk).toBeDisabled();
  await page.getByLabel('Harga jual').fill('22500');
  await page.getByLabel('Nomor meter').fill('3201 2345 678');
  await expect(page.locator('.kot .br', { hasText: 'Untung' })).toContainText('Rp2.000');
  await expect(page.locator('.kot .br', { hasText: 'Sisa saldo nanti' })).toContainText('Rp39.500');
  await muat(page);
  await masuk.click();
  await expect(barang(page, 'dan token').locator('em')).toHaveText('1');

  await page.goto('/app/jual/keranjang'); // isinya juga bertahan setelah dimuat ulang
  await expect(page.locator('.r', { hasText: 'Token PLN 20rb' }).last()).toContainText('Rp22.500, 32012345678');
  await muat(page);
  await page.goto('/app/jual/bayar');
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await page.getByRole('button', { name: 'Selesai' }).click();
  await expect(page.getByText('kirim sekarang: Token PLN 20rb ke 32012345678')).toBeVisible();
  await muat(page);
  await page.getByRole('button', { name: 'Struk' }).click();
  await expect(page.locator('.struk pre')).toContainText('Token PLN 20rb');
  await page.goto('/app/beranda');
  await expect(page.getByText(/Saldo pulsa tinggal/)).toContainText('Rp39.500');
  await page.goto('/app/laporan');
  await expect(page.locator('.r', { hasText: 'Laba pulsa dan token' }).last()).toContainText('1 terjual, omzet Rp22.500');

  await page.goto('/app/riwayat');
  await page.locator('.r', { hasText: 'Mi goreng, Token PLN 20rb' }).click();
  await page.getByRole('button', { name: 'Batalkan transaksi' }).click();
  await page.getByRole('button', { name: 'Tekan sekali lagi' }).click();
  await expect(page.getByText('Saldo pulsanya juga dikembalikan')).toBeVisible();
  await page.goto('/app/jual/saldo');
  await expect(page.locator('.bs .baca').last()).toHaveText('Rp60.000');
  await expect(page.locator('.r', { hasText: 'Disamakan' })).toContainText('+60.000');
});

test('pulsa di HP kasir: yang sering dijual tinggal diketuk, isi saldo dicatat, saldo tidak bisa disamakan', async ({ page, w }) => {
  await db.query('insert into saldo_pulsa (warung_id, saldo, batas) values ($1, 100000, 50000)', [w.id]);
  await hp(page, w.kasir);
  // Struk terakhir yang tersimpan sebelum pulsa ada tidak boleh membuat layar gagal dibuka.
  await page.addInitScript(() => { if (!localStorage.getItem('kaswar.belanja')) localStorage.setItem('kaswar.belanja', JSON.stringify({ isi: {}, ketuk: [], masuk: [], terakhir: { id: 'x', waktu: '2026-12-26T01:00:00Z', cara: 'tunai', status: 'selesai', total: 3500, diterima: 5000, kasir: 'Ani', orang_id: null, orang: null, dicek: null, isi: [{ barang_id: 'x', nama: 'Mi lama', jumlah: 1, harga: 3500 }] } })); });
  await page.goto('/app/jual/selesai');
  await expect(page.getByText('Mi lama')).toBeVisible();
  await page.goto('/app/jual/pulsa');
  await page.getByLabel('Operator dan nominal').fill('Telkomsel 10rb');
  await page.getByLabel('Modal').fill('10500');
  await page.getByLabel('Harga jual').fill('12000');
  await page.getByRole('button', { name: 'Masukkan keranjang' }).click();
  await page.goto('/app/jual/bayar');
  await page.getByRole('button', { name: 'Uang pas' }).click();
  await page.getByRole('button', { name: 'Selesai' }).click();
  await page.getByRole('button', { name: 'Pembeli berikutnya' }).click();
  await barang(page, 'dan token').click();
  await page.getByRole('button', { name: 'Telkomsel 10rb' }).click();
  await expect(page.getByLabel('Harga jual')).toHaveValue('12.000');
  await expect(page.getByLabel('Modal')).toHaveValue('10.500');
  await muat(page);
  await page.goto('/app/jual/saldo');
  await expect(page.locator('.bs .baca').last()).toHaveText('Rp89.500');
  await expect(page.getByRole('button', { name: 'Samakan' })).toHaveCount(0);
  await page.getByLabel('Baru isi saldo berapa').fill('100000');
  await page.getByRole('button', { name: 'Catat isi saldo' }).click();
  await expect(page.locator('.bs .baca').last()).toHaveText('Rp189.500');
  await expect(page.locator('.r', { hasText: 'Isi saldo' }).last()).toContainText('+100.000');
});
