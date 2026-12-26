import { getConnInfo } from '@hono/node-server/conninfo';
import type { MiddlewareHandler } from 'hono';
import { Tolak } from './galat.ts';

const hitung = new Map<string, number>();
setInterval(() => hitung.clear(), 60_000).unref();

export function hitungan(k: string, maks: number) {
  const n = (hitung.get(k) ?? 0) + 1;
  hitung.set(k, n);
  if (n > maks) throw new Tolak(429, 'terlalu_sering', 'Terlalu sering mencoba. Tunggu satu menit.');
}
/** Batas per menit untuk alamat yang bisa dipanggil siapa saja. Longgar, karena banyak HP berbagi satu alamat internet. */
export const batasi = (maks: number): MiddlewareHandler => async (c, lanjut) => {
  // Di belakang Caddy, alamat asli pemakai ada di ujung kanan X-Forwarded-For.
  let ip = process.env.DI_BELAKANG_PROXY ? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() : undefined;
  try { ip ??= getConnInfo(c).remote.address; } catch { /* tes tanpa jaringan */ }
  hitungan(`${ip} ${c.req.path}`, maks);
  return lanjut();
};
