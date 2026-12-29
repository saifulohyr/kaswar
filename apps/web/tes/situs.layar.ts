import { expect, test, type Page } from '@playwright/test';

const catatCsp = (page: Page, ke: string[]) => page.on('console', m => { if (m.text().includes('Content Security Policy')) ke.push(m.text()); });

test('aplikasi terbuka dan terpasang sebagai PWA tanpa melanggar CSP', async ({ page }) => {
  const rusak: string[] = [];
  catatCsp(page, rusak);
  const r = await page.goto('/app/');
  expect(r!.headers()['content-security-policy']).toContain("default-src 'self'");
  await expect(page.getByRole('heading', { name: 'Gratis 30 hari, semua fitur kebuka' })).toBeVisible();
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.scriptURL)).toContain('/app/sw.js');
  await page.reload(); // kali ini dari simpanan service worker
  await expect(page.getByRole('heading', { name: 'Gratis 30 hari, semua fitur kebuka' })).toBeVisible();
  expect(rusak).toEqual([]);
});

test('landing page: tombolnya ke aplikasi, contoh kasirnya jalan, datanya lengkap untuk Google', async ({ page }) => {
  const rusak: string[] = [];
  catatCsp(page, rusak);
  page.on('pageerror', e => rusak.push(e.message));
  page.on('response', r => { if (r.status() >= 400) rusak.push(r.url()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kasir warung, gratis');
  await expect(page.getByText('Gratis 30 hari, lalu Rp105.000 per tahun.')).toBeVisible(); // syaratnya harus terbaca di dekat tombol daftar
  for (const t of await page.locator('a.mgn').all()) await expect(t).toHaveAttribute('href', '/app/');
  await expect(page.locator('footer').getByRole('link', { name: 'Bantuan' })).toHaveAttribute('href', 'https://wa.me/6281200000000');
  const d = page.locator('#demo');
  await d.getByRole('button', { name: 'Kopi sachet' }).click();
  await expect(d.locator('.tot')).toContainText('Rp24.000');
  await d.getByRole('button', { name: 'Bayar' }).click();
  await expect(d.getByRole('button', { name: 'Selesai' })).toBeDisabled();
  await d.getByRole('button', { name: '50rb' }).click();
  await d.getByRole('button', { name: 'Selesai' }).click();
  await expect(d.locator('.kem')).toContainText('Rp26.000');
  await page.locator('#kasih').getByRole('button', { name: '100rb' }).click();
  await expect(page.locator('#kembali')).toContainText('Rp64.000');
  await page.locator('#orang').getByRole('button', { name: 'Neng Rina' }).click();
  await expect(page.locator('#pesan')).toContainText('Halo Neng Rina');
  await expect(page.locator('#jam')).toContainText('19.05');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://kaswar.my.id/');
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
  expect(data['@graph'].map((x: { '@type': string }) => x['@type'])).toEqual(['SoftwareApplication', 'FAQPage']);
  for (const width of [page.viewportSize()!.width, 320]) { await page.setViewportSize({ width, height: 640 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0); }
  expect(rusak).toEqual([]);
});

test('semua halaman di sitemap terbuka, dan tidak ada tautan mati', async ({ page, request }) => {
  const peta = await (await request.get('/sitemap-0.xml')).text();
  const halaman = [...peta.matchAll(/<loc>https:\/\/kaswar\.my\.id([^<]*)<\/loc>/g)].map(m => m[1] || '/');
  expect(halaman.length).toBeGreaterThanOrEqual(7);
  const tautan = new Set<string>(['/robots.txt', '/bagikan.jpg', '/sitemap-index.xml']);
  for (const h of halaman) {
    await page.goto(h);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://kaswar.my.id' + h);
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.{40,170}/);
    for (const a of await page.locator('a[href^="/"]').evaluateAll(x => x.map(e => e.getAttribute('href')!.split('#')[0]))) { expect(a, h).not.toMatch(/\.html$/); tautan.add(a || '/'); }
  }
  for (const t of tautan) expect((await request.get(t)).status(), t).toBe(200);
  const pasangan = await request.get('/.well-known/assetlinks.json'); // tanpa ini aplikasi Android menampilkan bilah alamat
  expect(pasangan.headers()['content-type']).toContain('application/json');
  expect((await pasangan.json())[0].target.package_name).toBe('id.my.kaswar.app');
  expect((await request.get('/tidak-ada')).status()).toBe(404);
  expect((await request.get('/api/tidak-ada')).status()).toBe(401);
});
