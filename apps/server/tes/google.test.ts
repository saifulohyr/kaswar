import { createHash, randomUUID } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { afterAll, beforeAll, expect, test } from 'vitest';

// Google palsu: menukar kode dengan id_token, dan memeriksa PKCE seperti aslinya.
type Titipan = { challenge: string; isi: Record<string, unknown> };
const kode = new Map<string, Titipan>();
const palsu = new Hono();
palsu.post('/token', async c => {
  const f = await c.req.parseBody() as Record<string, string>, t = kode.get(f.code!);
  kode.delete(f.code!);
  expect(f).toMatchObject({ client_id: 'id-uji', client_secret: 'rahasia-uji', grant_type: 'authorization_code', redirect_uri: 'https://uji.test/app/google' });
  if (!t || createHash('sha256').update(f.code_verifier!).digest('base64url') !== t.challenge) return c.json({ error: 'invalid_grant' }, 400);
  return c.json({ id_token: ['e30', Buffer.from(JSON.stringify(t.isi)).toString('base64url'), 'x'].join('.') });
});
const google = serve({ fetch: palsu.fetch, port: 0 });
Object.assign(process.env, { GOOGLE_ID: 'id-uji', GOOGLE_RAHASIA: 'rahasia-uji', ALAMAT: 'https://uji.test' });

const { app } = await import('../src/aplikasi.ts');
const { db } = await import('../src/db.ts');
const { pasangDb } = await import('../src/pasang-db.ts');
const { buatWarung } = await import('../src/warung-uji.ts');

beforeAll(async () => { process.env.GOOGLE_TOKEN = `http://localhost:${(google.address() as { port: number }).port}/token`; await pasangDb(); });
afterAll(async () => { google.close(); await db.end(); });

const hp = (kunci?: string) => {
  const kuki = new Map<string, string>(kunci ? [['kaswar', kunci]] : []);
  return async (method: string, path: string, isi?: unknown) => {
    const r = await app.request(path, { method, headers: { Cookie: [...kuki].map(k => k.join('=')).join('; ') }, body: isi === undefined ? undefined : JSON.stringify(isi) });
    for (const s of r.headers.getSetCookie()) { const [, n, v] = /^(\w+)=([^;]*)/.exec(s)!; if (v) kuki.set(n!, v); else kuki.delete(n!); }
    const t = await r.text();
    return { status: r.status, isi: t && r.headers.get('content-type')?.includes('json') ? JSON.parse(t) : t };
  };
};
type Hp = ReturnType<typeof hp>;
/** Pemakai memilih akunnya di Google. Hasilnya yang dibawa kembali ke aplikasi. */
const pilih = async (h: Hp, sub: string, ubah: Record<string, unknown> = {}) => {
  const { isi } = await h('POST', '/api/masuk/google/mulai'), q = new URL(isi.url).searchParams, code = randomUUID();
  expect(Object.fromEntries(q)).toMatchObject({ client_id: 'id-uji', redirect_uri: 'https://uji.test/app/google', response_type: 'code', scope: 'openid email', code_challenge_method: 'S256' });
  kode.set(code, { challenge: q.get('code_challenge')!, isi: { iss: 'https://accounts.google.com', aud: 'id-uji', exp: Date.now() / 1000 + 3600, nonce: q.get('nonce'), sub, email: `${sub}@contoh.test`, email_verified: true, ...ubah } });
  return { code, state: q.get('state')! };
};
const masuk = async (h: Hp, sub: string) => h('POST', '/api/masuk/google', await pilih(h, sub));
const DATA = { warung: 'Warung Bu Sitti', alamat: '', pemilik: 'Bu Sitti', pin: '4821' };

test('daftar pakai Google, masuk lagi dari HP lain, dan ganti PIN', async () => {
  const sub = randomUUID(), a = hp();
  await a('POST', '/api/masuk/google/mulai');
  expect((await a('GET', '/api/masuk/tunggu')).isi).toEqual({ cara: { google: true, wa: false }, keadaan: 'kosong' });
  expect((await a('POST', '/api/masuk/daftar', DATA)).status).toBe(401); // belum memilih akun
  expect((await masuk(a, sub)).isi).toMatchObject({ keadaan: 'cocok', warung: null, email: `${sub}@contoh.test` });
  expect((await a('POST', '/api/masuk/daftar', DATA)).status).toBe(204);
  expect((await a('GET', '/api/warung')).isi).toMatchObject({ wa: null, google: true, email: `${sub}@contoh.test`, bisa_google: true });
  expect((await a('POST', '/api/masuk/daftar', DATA)).status).toBe(401); // tiket sekali pakai

  const b = hp();
  expect((await masuk(b, sub)).isi).toMatchObject({ keadaan: 'cocok', warung: 'Warung Bu Sitti' });
  expect((await b('POST', '/api/masuk/daftar', DATA)).status).toBe(409); // tidak dapat masa gratis kedua
  await masuk(b, sub);
  expect((await b('POST', '/api/masuk/warung', {})).status).toBe(204);
  expect((await b('GET', '/api/status')).isi.peran).toBeNull();
  await masuk(b, sub);
  expect((await b('POST', '/api/masuk/warung', { pin_baru: '7777' })).status).toBe(204);
  expect((await b('GET', '/api/status')).isi.peran).toBe('pemilik');
});

test('jawaban Google yang bukan untuk HP ini atau tidak sah ditolak', async () => {
  const korban = hp(), penipu = hp(), milikPenipu = await pilih(penipu, 'penipu');
  await korban('POST', '/api/masuk/google/mulai');
  expect((await korban('POST', '/api/masuk/google', milikPenipu)).status).toBe(401);
  expect((await hp()('POST', '/api/masuk/google', milikPenipu)).status).toBe(401); // tanpa tiket
  expect((await penipu('POST', '/api/masuk/google', milikPenipu)).status).toBe(200);
  expect((await penipu('POST', '/api/masuk/google', milikPenipu)).status).toBe(401); // kode kedua kali
  for (const salah of [{ aud: 'aplikasi-lain' }, { iss: 'https://penipu.test' }, { exp: Date.now() / 1000 - 5 }, { exp: undefined }, { nonce: 'lain' }, { sub: undefined }]) {
    const h = hp();
    expect([salah, (await h('POST', '/api/masuk/google', await pilih(h, 'x', salah))).status]).toEqual([salah, 401]);
    expect((await h('GET', '/api/masuk/tunggu')).isi.keadaan).toBe('kosong');
  }
  const h = hp();
  expect((await h('POST', '/api/masuk/google', await pilih(h, randomUUID(), { email_verified: false }))).isi.email).toBeNull();
});

test('pemilik lama menyambungkan Google, dan akun yang sudah dipakai ditolak', async () => {
  const w = await buatWarung('Warung lama'), lain = await buatWarung('Warung lain'), sub = randomUUID(), p = hp(w.pemilik), k = hp(w.kasir), l = hp(lain.pemilik);
  await masuk(k, sub);
  expect((await k('POST', '/api/warung/google')).status).toBe(403);
  expect((await p('POST', '/api/warung/google')).status).toBe(401); // belum memilih akun
  await masuk(p, sub);
  expect((await p('POST', '/api/warung/google')).status).toBe(204);
  await masuk(l, sub);
  expect((await l('POST', '/api/warung/google')).isi.galat).toBe('google_dipakai');
  const baru = hp();
  expect((await masuk(baru, sub)).isi.warung).toBe('Warung lama');
});
