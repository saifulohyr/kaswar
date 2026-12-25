import { expect, test } from '@playwright/test';

test('landing page: tombolnya ke aplikasi, contoh kasirnya jalan, datanya lengkap untuk Google', async ({ page }) => {
  const rusak: string[] = [];
  page.on('pageerror', e => rusak.push(e.message));
  page.on('response', r => { if (r.status() >= 400) rusak.push(r.url()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kasir warung gratis 30 hari');
  for (const t of await page.locator('a.mgn').all()) await expect(t).toHaveAttribute('href', '/app/');
  await page.locator('.pg .hp').getByRole('button', { name: /Kopi sachet/ }).click();
  await expect(page.locator('.pg .hp .kr')).toContainText('5 barang');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://kaswar.my.id/');
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
  expect(data['@graph'].map((x: { '@type': string }) => x['@type'])).toEqual(['SoftwareApplication', 'FAQPage']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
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
  expect((await request.get('/tidak-ada')).status()).toBe(404);
  expect((await request.get('/api/tidak-ada')).status()).toBe(401);
});
