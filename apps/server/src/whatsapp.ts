import { createHmac, timingSafeEqual } from 'node:crypto';
import { terimaKode } from './akun.ts';
import { Tolak } from './galat.ts';

export const cocok = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

type Pesan = { from?: string; from_user_id?: string; type?: string; text?: { body?: string } };
type Kiriman = { entry?: { changes?: { value?: { messages?: Pesan[]; contacts?: { user_id?: string }[] } }[] }[] };

/** Pesan masuk dari WhatsApp Cloud API. Kaswar hanya menerima, tidak pernah membalas, jadi tidak ada biaya per pesan. */
export async function terimaWhatsapp(mentah: string, tandaTangan: string | undefined) {
  const rahasia = process.env.WA_RAHASIA;
  if (!rahasia || !tandaTangan || !cocok(tandaTangan, 'sha256=' + createHmac('sha256', rahasia).update(mentah).digest('hex'))) throw new Tolak(401, 'tanda_tangan', 'Tanda tangan salah.');
  for (const { value } of (JSON.parse(mentah) as Kiriman).entry?.flatMap(e => e.changes ?? []) ?? []) {
    for (const p of value?.messages ?? []) {
      if (p.type !== 'text' || !p.text?.body) continue;
      // Nomor bisa kosong kalau pengirimnya memakai username, tapi id-nya selalu ada.
      await terimaKode(p.text.body, { wa: /^\d{8,15}$/.test(p.from ?? '') ? p.from! : null, bsuid: p.from_user_id ?? (value?.messages?.length === 1 ? value.contacts?.[0]?.user_id : undefined) ?? null });
    }
  }
}
export function cekLanggananWhatsapp(q: (n: string) => string | undefined) {
  const token = process.env.WA_TOKEN;
  if (!token || q('hub.mode') !== 'subscribe' || !cocok(q('hub.verify_token') ?? '', token)) throw new Tolak(403, 'token', 'Token salah.');
  return q('hub.challenge') ?? '';
}
