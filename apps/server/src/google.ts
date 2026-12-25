import { createHash, createHmac } from 'node:crypto';
import { hash, kunciBaru } from './perangkat.ts';
import { db } from './db.ts';
import { Tolak } from './galat.ts';
import { cocok } from './whatsapp.ts';

export const adaGoogle = () => !!(process.env.GOOGLE_ID && process.env.GOOGLE_RAHASIA);
// Google kembali ke halaman aplikasi, bukan ke /api. Kukinya SameSite=Strict, jadi baru ikut terkirim saat halaman kita sendiri yang memanggil.
const balik = () => `${process.env.ALAMAT ?? 'http://localhost:5173'}/app/google`;
/** Diturunkan dari tiket yang hanya ada di HP ini, jadi jawaban untuk HP lain tidak bisa dipakai di sini. */
const turunan = (tiket: string, untuk: string) => createHmac('sha256', tiket).update(untuk).digest('base64url');

export async function mulaiGoogle() {
  if (!adaGoogle()) throw new Tolak(404, 'tidak_ada', 'Masuk lewat Google belum dipasang.');
  const tiket = kunciBaru();
  await db.query('delete from verifikasi where habis < now()');
  await db.query(`insert into verifikasi (tiket_hash, habis) values ($1, now() + interval '15 minutes')`, [hash(tiket)]);
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: process.env.GOOGLE_ID!, redirect_uri: balik(), response_type: 'code', scope: 'openid email', prompt: 'select_account',
    state: turunan(tiket, 'state'), nonce: turunan(tiket, 'nonce'),
    code_challenge: createHash('sha256').update(turunan(tiket, 'pkce')).digest('base64url'), code_challenge_method: 'S256' });
  return { tiket, url };
}

type Isi = { iss?: string; aud?: string; exp?: number; nonce?: string; sub?: string; email?: string; email_verified?: boolean };

export async function terimaGoogle(tiket: string | undefined, { code, state }: { code: string; state: string }) {
  const ulangi = () => new Tolak(401, 'belum_cocok', 'Masuk lewat Google tidak selesai. Ulangi dari awal.');
  if (!adaGoogle() || !tiket || !cocok(state, turunan(tiket, 'state'))) throw ulangi();
  let r: Response;
  try {
    r = await fetch(process.env.GOOGLE_TOKEN ?? 'https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_ID!, client_secret: process.env.GOOGLE_RAHASIA!, redirect_uri: balik(), grant_type: 'authorization_code', code_verifier: turunan(tiket, 'pkce') }) });
  } catch { throw new Tolak(502, 'google', 'Google sedang tidak bisa dihubungi. Coba lagi sebentar.'); }
  const jawab = await r.json().catch(() => ({})) as { id_token?: string; error?: string };
  if (!r.ok || !jawab.id_token) { console.error('google menolak:', r.status, jawab.error); throw ulangi(); }
  // Diterima langsung dari Google lewat https memakai rahasia kita, jadi tanda tangannya tidak perlu diperiksa lagi (OpenID Connect Core 3.1.3.7).
  let t: Isi;
  try { t = JSON.parse(Buffer.from(jawab.id_token.split('.')[1]!, 'base64url').toString()) as Isi; } catch { throw ulangi(); }
  if (!t.sub || !['https://accounts.google.com', 'accounts.google.com'].includes(t.iss ?? '') || t.aud !== process.env.GOOGLE_ID || !((t.exp ?? 0) * 1000 > Date.now()) || t.nonce !== turunan(tiket, 'nonce')) throw ulangi();
  const { rowCount } = await db.query('update verifikasi set google = $2, email = $3, cocok_pada = now() where tiket_hash = $1 and kode is null and cocok_pada is null and habis > now()', [hash(tiket), t.sub, t.email_verified ? t.email ?? null : null]);
  if (!rowCount) throw ulangi();
}
