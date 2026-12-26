import { expect, test, type Page } from '@playwright/test';
import { randomInt } from 'node:crypto';
import { terimaKode } from '../../server/src/akun.ts';
import { db } from '../../server/src/db.ts';
import { buatWarung } from '../../server/src/warung-uji.ts';
import { hp } from './hp.ts';

const muat = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const kirimKode = async (page: Page, wa: string) => { const k = (await page.locator('.kode').textContent())!.replace(' ', ''); expect(await terimaKode(k, { wa, bsuid: null })).toBe(true); };
const pin = async (page: Page, p: string) => { for (const a of p) await page.locator('.pn').getByRole('button', { name: a, exact: true }).click(); };

test('daftar, tambah kasir, sambungkan HP kasir, ganti orang, lupa PIN', async ({ page, browser, baseURL }) => {
  const wa = '620' + randomInt(1e9, 9e9);
  await page.goto('/app/');
  await muat(page);
  await page.getByRole('button', { name: 'Daftarkan warung' }).click();
  await expect(page.locator('.kode')).toBeVisible();
  await page.reload(); // HP memuat ulang setelah pindah ke WhatsApp
  await kirimKode(page, wa);
  await page.getByLabel('Nama warung').fill('Warung Bu Sitti');
  await page.getByLabel('Namamu').fill('Bu Sitti');
  await page.getByLabel('Buat PIN').fill('4821');
  await muat(page);
  await page.getByRole('button', { name: 'Mulai gratis 30 hari' }).click();
  await expect(page.getByRole('heading', { name: 'Warung Bu Sitti' })).toBeVisible();

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: /^Kasir/ }).click();
  await page.getByRole('button', { name: 'Tambah kasir', exact: true }).click();
  await page.getByLabel('Nama kasir').fill('Dewi');
  await page.getByLabel(/^PIN/).fill('1111');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await page.getByRole('button', { name: /Sambungkan HP kasir/ }).click();
  const tautan = decodeURIComponent((await page.getByRole('link', { name: 'Kirim lewat WhatsApp' }).getAttribute('href'))!).match(/http\S+undang=\S+/)![0];

  const dewi = await (await browser.newContext({ baseURL })).newPage();
  await dewi.goto(tautan);
  expect(dewi.url()).not.toContain('undang');
  await dewi.getByRole('button', { name: /Dewi/ }).click();
  await pin(dewi, '9999');
  await expect(dewi.getByText('PIN salah.')).toBeVisible();
  await dewi.keyboard.type('1111', { delay: 80 });
  await expect(dewi.getByText('Uang di laci seharusnya')).toBeVisible();
  await dewi.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(dewi.getByRole('button', { name: /^Data warung/ })).toHaveCount(0);
  await dewi.goto('/app/menu/kasir');
  await expect(dewi.getByRole('heading', { name: 'Menu' })).toBeVisible();
  await dewi.context().close();

  await page.goto('/app/menu');
  await page.getByRole('button', { name: /ketuk untuk ganti orang/ }).click();
  await page.locator('.or').getByRole('button', { name: /Bu Sitti/ }).click();
  await muat(page);
  await page.getByRole('button', { name: 'Lupa PIN' }).click();
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await kirimKode(page, wa);
  await page.getByLabel(/PIN baru pemilik/).fill('2222');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByRole('button', { name: /ketuk untuk ganti orang/ })).toBeVisible();
});

test('bayar dua kali: pemilik diberi tahu di menu dan bisa meminta uangnya', async ({ page }) => {
  const w = await buatWarung('Warung Bu Sitti'), order = 'DOBEL' + w.id.slice(0, 8);
  await db.query('update warung set aktif_pada = now() where id = $1', [w.id]);
  await db.query('insert into pembayaran (order_id, warung_id, jumlah, lunas_pada, dobel) values ($1, $2, 105000, now(), true)', [order, w.id]);
  await hp(page, w.pemilik);
  await page.goto('/app/menu');
  await page.getByRole('button', { name: /^Aktivasi.*Terbayar dua kali/ }).click();
  await expect(page.getByText('Pembayaranmu masuk dua kali.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Minta uangnya kembali' })).toHaveAttribute('href', new RegExp(order));
  await muat(page);
});

test('terkunci: pemilik langsung ke pembayaran, kasir mengabari pemilik, dan terbuka setelah lunas', async ({ page, browser, baseURL }) => {
  const w = await buatWarung('Warung Bu Sitti', 31);
  await db.query(`insert into pembayaran (order_id, warung_id, jumlah, qr_isi, habis) values ($1, $2, 105000, 'https://doku.uji/contoh', now() + interval '14 minutes')`, ['uji-' + w.id, w.id]);
  // DOKU dan halaman bayarnya dipalsukan di sini. Logikanya diuji di akun.test.ts.
  let lunas = false;
  const jawab = () => ({ json: { lunas, tautan: lunas ? null : 'https://doku.uji/contoh', habis: null, cara: [], bayar: null } });
  await page.route('**/api/aktivasi', r => r.fulfill(jawab()));
  await page.route('https://doku.uji/contoh', r => r.fulfill({ contentType: 'text/html', body: `<a href="${baseURL}/app/menu/aktivasi?bayar">Kembali</a>` }));
  await hp(page, w.pemilik);
  await page.goto('/app/stok');
  await expect(page.getByRole('heading', { name: 'Seumur hidup, cuma Rp105.000' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tanya bantuan Kaswar' })).toHaveAttribute('href', /^https:\/\/wa\.me\/6281200000000\?text=/); // yang terkunci pun bisa bertanya
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Lihat yang kamu dapat' }).click();
  await page.getByRole('button', { name: '3 tahun' }).click();
  await expect(page.locator('.hrw .baca')).toHaveText('Rp96');
  await muat(page);
  await page.getByRole('button', { name: 'Bayar sekali Rp105.000' }).click();
  await muat(page);
  await page.getByRole('button', { name: 'Lanjut bayar' }).click();
  await page.getByRole('link', { name: 'Kembali' }).click(); // kembali sebelum uangnya tercatat: layar bayarnya terbuka lagi
  await expect(page.getByRole('heading', { name: 'Bayar aktivasi' })).toBeVisible();
  await page.getByRole('button', { name: 'Sudah bayar, cek' }).click();
  await expect(page.getByText('Uangnya belum masuk')).toBeVisible();
  await db.query('update warung set aktif_pada = now() where id = $1', [w.id]);
  lunas = true; // tanpa ditekan apa pun, layarnya berubah sendiri
  await page.getByRole('button', { name: 'Mulai jualan' }).click();
  await expect(page.getByRole('heading', { name: 'Aktif seumur hidup' })).toBeVisible();

  const x = await buatWarung('Warung lain', 31), kasir = await (await browser.newContext({ baseURL })).newPage();
  await hp(kasir, x.kasir);
  await kasir.goto('/app/');
  await expect(kasir.getByRole('link', { name: 'Kabari pemilik' })).toBeVisible();
  await kasir.context().close();
});

test('bayar: DOKU gagal langsung kelihatan, tidak diam-diam dicoba ulang', async ({ page }) => {
  const w = await buatWarung('Warung Bu Sitti', 2);
  let n = 0;
  await page.route('**/api/aktivasi', r => { if (r.request().method() === 'GET') return r.fulfill({ json: { lunas: false, tautan: null, habis: null, cara: [], bayar: null } }); n++; return r.fulfill({ status: 502, json: { galat: 'doku', pesan: 'Layanan pembayaran sedang tidak bisa dihubungi.' } }); });
  await hp(page, w.pemilik);
  await page.goto('/app/menu/aktivasi');
  await page.getByRole('button', { name: 'Bayar sekali Rp105.000' }).click();
  await page.getByRole('button', { name: 'Lanjut bayar' }).click();
  await expect(page.getByText('sedang tidak bisa dihubungi')).toBeVisible();
  expect(n).toBe(1);
  await page.getByRole('button', { name: 'Coba lagi' }).click();
  await expect.poll(() => n).toBe(2);
});

test('bayar transfer bank, toko, dan QRIS tanpa keluar dari Kaswar', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const w = await buatWarung('Warung Bu Sitti', 2), dikirim: string[] = [];
  let lunas = false;
  const isi = (bayar: { cara: string; kode: string } | null) => ({ json: { lunas, tautan: null, habis: bayar && new Date(Date.now() + 86_400_000), cara: ['QRIS', 'BRI', 'BNI', 'Alfamart', 'Indomaret'], bayar } });
  await page.route('**/api/aktivasi', r => {
    if (r.request().method() === 'GET') return r.fulfill(isi(null));
    const { cara } = r.request().postDataJSON(); dikirim.push(cara);
    return cara === 'BNI' ? r.fulfill({ status: 502, json: { galat: 'doku', pesan: 'BNI sedang tidak bisa dipakai. Pilih cara bayar yang lain.' } }) : r.fulfill(isi({ cara, kode: cara === 'QRIS' ? '00020101021226570011ID.DANA.WWW'.repeat(6) : '1236260022556471' }));
  });
  await hp(page, w.pemilik);
  await page.goto('/app/menu/aktivasi');
  await page.getByRole('button', { name: 'Bayar sekali Rp105.000' }).click();
  await page.getByRole('button', { name: /^BNI/ }).click();
  await expect(page.getByRole('alert')).toContainText('Pilih cara bayar yang lain');
  await muat(page);
  await page.getByRole('button', { name: /^BRI/ }).click();
  await expect(page.getByRole('heading', { name: 'Transfer BRI' })).toBeVisible();
  await expect(page.getByText('1236 2600 2255 6471')).toBeVisible();
  await muat(page);
  await page.getByRole('button', { name: 'Salin nomor' }).click();
  await expect(page.getByText('Nomornya disalin')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1236260022556471');
  await page.getByRole('button', { name: 'Kembali' }).click(); // pilih cara lain
  await page.getByRole('button', { name: /^Alfamart/ }).click();
  await expect(page.getByRole('heading', { name: 'Bayar di Alfamart' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salin kode' })).toBeVisible();
  await muat(page);
  await page.getByRole('button', { name: 'Kembali' }).click();
  await page.getByRole('button', { name: /^QRIS GoPay/ }).click();
  await expect(page.getByRole('img', { name: 'QRIS Kaswar Rp105.000' })).toBeVisible();
  await muat(page);
  const unduh = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Simpan gambar QR' }).click();
  expect((await unduh).suggestedFilename()).toBe('qris-kaswar.png');
  expect(dikirim).toEqual(['BNI', 'BRI', 'Alfamart', 'QRIS']);
  await db.query('update warung set aktif_pada = now() where id = $1', [w.id]);
  lunas = true;
  await expect(page.getByRole('heading', { name: 'Aktif seumur hidup' })).toBeVisible({ timeout: 10_000 });
});

test('Google: tombolnya membuka Google, lalu kembali ke formulir daftar', async ({ page }) => {
  // Google-nya dipalsukan di browser. Pemeriksaan jawabannya diuji di google.test.ts.
  const cara = { google: true, wa: false };
  let kembali: unknown, sudah = false;
  const cocok = { cara, keadaan: 'cocok', warung: null, email: 'sitti@contoh.test' };
  await page.route('**/api/masuk/tunggu', r => r.fulfill({ json: sudah ? cocok : { cara, keadaan: 'kosong' } }));
  await page.route('**/api/masuk/google/mulai', r => r.fulfill({ json: { url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s' } }));
  await page.route('https://accounts.google.com/**', r => r.fulfill({ contentType: 'text/html', body: '<a href="http://localhost:3100/app/google?code=k&state=s">Pilih akun</a>' }));
  await page.route('**/api/masuk/google', r => { kembali = r.request().postDataJSON(); sudah = true; return r.fulfill({ json: cocok }); });
  await page.goto('/app/');
  await expect(page.getByRole('button', { name: 'Pakai WhatsApp' })).toHaveCount(0);
  await muat(page);
  await page.getByRole('button', { name: 'Lanjut dengan Google' }).click();
  await page.getByRole('link', { name: 'Pilih akun' }).click();
  await expect(page.getByText('sitti@contoh.test')).toBeVisible();
  await expect(page.getByLabel('Nama warung')).toBeVisible();
  expect(kembali).toEqual({ code: 'k', state: 's' });
  expect(new URL(page.url()).search).toBe('');
  await page.goto('/app/google?error=access_denied');
  await expect(page.getByText('Masuk lewat Google dibatalkan.')).toBeVisible();
});

test('menyambungkan Google: hasilnya satu layar penuh, dan yang gagal bisa diulang', async ({ page }) => {
  const w = await buatWarung('Warung Bu Sitti');
  await hp(page, w.pemilik);
  let gagal = true;
  await page.route('**/api/masuk/google', r => (gagal ? r.fulfill({ status: 401, json: { galat: 'belum_cocok', pesan: 'Masuk lewat Google tidak selesai. Ulangi dari awal.' } })
    : r.fulfill({ json: { cara: { google: true, wa: false }, keadaan: 'cocok', warung: null, email: 'sitti@contoh.test' } })));
  await page.route('**/api/warung/google', r => r.fulfill({ status: 204 }));
  await page.goto('/app/google?code=k&state=s');
  await expect(page.getByRole('heading', { name: 'Google belum tersambung' })).toBeVisible();
  await page.waitForTimeout(3500); // tetap ada, tidak hilang seperti kabar singkat
  await expect(page.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  await muat(page);
  await page.getByRole('button', { name: 'Nanti saja' }).click();
  await expect(page.getByRole('heading', { name: 'Warung Bu Sitti' })).toBeVisible();
  gagal = false;
  await page.goto('/app/google?code=k&state=s');
  await expect(page.getByText('Akun Google tersambung')).toBeVisible();
  await expect(page.getByText('sitti@contoh.test')).toBeVisible();
  await muat(page);
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await expect(page.getByRole('heading', { name: 'Data warung' })).toBeVisible();
});
