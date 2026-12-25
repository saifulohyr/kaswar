import { writeFileSync } from 'node:fs';
import { chromium, expect, test } from '@playwright/test';
import { db } from '../../server/src/db.ts';
import { hp } from './hp.ts';
import { buatWarung } from '../../server/src/warung-uji.ts';

// Video palsu berisi barcode EAN-13, supaya kamera dan pembacanya benar-benar diuji.
function videoBarcode(file: string, kode: string) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const pola = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][Number(kode[0])]!;
  const balik = (s: string) => [...s].map(c => (c === '1' ? '0' : '1')).join(''), a = [...kode].map(Number);
  const garis = '101' + a.slice(1, 7).map((d, i) => (pola[i] === 'L' ? L[d]! : [...balik(L[d]!)].reverse().join(''))).join('') + '01010' + a.slice(7).map(d => balik(L[d]!)).join('') + '101';
  const W = 640, H = 480, y = Buffer.alloc(W * H, 235), kiri = (W - garis.length * 4) / 2;
  for (let b = 120; b < 360; b++) for (let x = 0; x < garis.length * 4; x++) if (garis[Math.floor(x / 4)] === '1') y[b * W + kiri + x] = 16;
  const warna = Buffer.alloc((W * H) / 2, 128), kosong = Buffer.alloc(W * H, 235), bingkai = (l: Buffer) => [Buffer.from('FRAME\n'), l, warna];
  // Terlihat 1 detik, hilang 2 detik, lalu berulang.
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...Array.from({ length: 30 }, (_, i) => bingkai(i < 10 ? y : kosong)).flat()]));
}

test('kamera membaca barcode dan menghitungnya sekali tiap muncul', async ({ baseURL }, info) => {
  const file = info.outputPath('barcode.y4m');
  videoBarcode(file, '8990000100010');
  const w = await buatWarung(), [b] = (await db.query(`insert into barang (warung_id, nama, kode, harga, stok) values ($1, 'Mi goreng', '8990000100010', 3500, 9) returning id`, [w.id])).rows;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${file}`] });
  const page = await (await browser.newContext({ baseURL, permissions: ['camera'], viewport: { width: 412, height: 839 } })).newPage();
  await hp(page, w.pemilik, baseURL);
  await page.goto('/app/jual');
  await page.getByRole('button', { name: 'Scan barcode' }).click();
  const jumlah = () => page.evaluate(id => JSON.parse(localStorage.getItem('kaswar.belanja') ?? '{}').isi?.[id] ?? 0, b.id as string);
  await expect.poll(jumlah, { timeout: 20_000 }).toBeGreaterThan(0);
  const awal = await jumlah();
  await page.waitForTimeout(6_000); // dua putaran video
  expect((await jumlah()) - awal).toBe(2);
  await browser.close();
});
