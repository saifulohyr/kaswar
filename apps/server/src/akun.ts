import { randomInt } from 'node:crypto';
import { hash as argon, verify } from '@node-rs/argon2';
import type { Daftar, DataWarung, Orang, Tunggu } from '@kaswar/inti/skema';
import { bacaQris } from '@kaswar/inti/qris';
import type { PoolClient } from 'pg';
import { AKTIF, BISA_BAYAR } from './aktivasi.ts';
import { dalamWarung, db, transaksiPusat } from './db.ts';
import { Tolak } from './galat.ts';
import { adaGoogle } from './google.ts';
import { buatPerangkat, cabutKasir, gantiOrang, hash, kunciBaru, type Masuk, type Perangkat } from './perangkat.ts';

export const buatPin = (pin: string) => argon(pin); // argon2id, 19 MB, 2 putaran

// --- masuk lewat WhatsApp: HP memegang tiket, pemilik mengirim kodenya ke nomor Kaswar ---

const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa 0, O, 1, I yang mudah tertukar
const tautanWa = (kode: string) => (process.env.WA_NOMOR
  ? `https://wa.me/${process.env.WA_NOMOR}?text=${encodeURIComponent(`Kode masuk Kaswar: ${kode}\n\nKirim pesan ini hanya kalau kamu sendiri yang sedang masuk ke Kaswar.`)}` : null);

const cara = () => ({ google: adaGoogle(), wa: !!process.env.WA_NOMOR });

export async function mulaiMasuk() {
  const tiket = kunciBaru(), kode = Array.from({ length: 8 }, () => HURUF[randomInt(HURUF.length)]).join('');
  await db.query('delete from verifikasi where habis < now()');
  await db.query(`insert into verifikasi (tiket_hash, kode, habis) values ($1, $2, now() + interval '15 minutes')`, [hash(tiket), kode]);
  return { tiket, tunggu: { cara: cara(), keadaan: 'tunggu', kode, tautan: tautanWa(kode) } satisfies Tunggu };
}

/** Dipanggil saat pesan WhatsApp masuk. Pengirim pertama yang dipakai, kiriman berikutnya diabaikan. */
export async function terimaKode(teks: string, dari: { wa: string | null; bsuid: string | null }) {
  const kode = teks.toUpperCase().match(/\b[A-HJ-NP-Z2-9]{8}\b/g);
  if (!kode || !(dari.wa || dari.bsuid)) return false;
  const { rowCount } = await db.query('update verifikasi set wa = $2, bsuid = $3, cocok_pada = now() where kode = any($1) and cocok_pada is null and habis > now()', [kode, dari.wa, dari.bsuid]);
  return !!rowCount;
}

type Bukti = { wa: string | null; bsuid: string | null; google: string | null; email: string | null };
const cariAkun = async (k: Pick<PoolClient, 'query'>, b: Bukti) => (await k.query<{ akun: string; warung: string | null; nama: string | null }>(
  `select a.id akun, w.id warung, w.nama from akun a left join warung w on w.akun_id = a.id where a.bsuid = $1 or a.wa = $2 or a.google = $3 order by a.bsuid = $1 desc nulls last, w.mulai_gratis nulls last limit 1`, [b.bsuid, b.wa, b.google])).rows[0];

export async function lihatTiket(tiket: string | undefined): Promise<Tunggu> {
  const v = tiket ? (await db.query<Bukti & { kode: string | null; cocok_pada: string | null }>('select kode, wa, bsuid, google, email, cocok_pada from verifikasi where tiket_hash = $1 and habis > now()', [hash(tiket)])).rows[0] : undefined;
  if (v?.cocok_pada) return { cara: cara(), keadaan: 'cocok', warung: (await cariAkun(db, v))?.nama ?? null, email: v.email };
  return v?.kode ? { cara: cara(), keadaan: 'tunggu', kode: v.kode, tautan: tautanWa(v.kode) } : { cara: cara(), keadaan: 'kosong' };
}

/** Tiket hanya bisa dipakai sekali. */
async function ambilTiket(k: PoolClient, tiket: string | undefined) {
  const b = tiket ? (await k.query<Bukti>('delete from verifikasi where tiket_hash = $1 and habis > now() and cocok_pada is not null returning wa, bsuid, google, email', [hash(tiket)])).rows[0] : undefined;
  if (!b) throw new Tolak(401, 'belum_cocok', 'Waktunya sudah habis. Ulangi dari awal.');
  return b;
}
async function pakaiTiket(k: PoolClient, tiket: string | undefined) {
  const b = await ambilTiket(k, tiket);
  const ada = await cariAkun(k, b);
  // Simpan id atau nomor yang baru diketahui, supaya tetap dikenali kalau nanti salah satunya disembunyikan.
  if (ada) await k.query(`update akun set wa = coalesce(wa, $2), bsuid = coalesce(bsuid, $3) where id = $1
    and not exists (select 1 from akun x where x.id <> $1 and (x.wa = $2 or x.bsuid = $3))`, [ada.akun, b.wa, b.bsuid]);
  return { b, ada };
}

export async function daftarWarung(tiket: string | undefined, d: Daftar) {
  const pin = await buatPin(d.pin);
  return transaksiPusat(async k => {
    const { b, ada } = await pakaiTiket(k, tiket);
    if (ada?.warung) throw new Tolak(409, 'sudah_punya', `Akun ini sudah dipakai ${ada.nama}. Masuk saja, tidak perlu daftar lagi.`);
    const satu = async (sql: string, isi: unknown[]) => (await k.query<{ id: string }>(sql + ' returning id', isi)).rows[0]!.id;
    const akun = ada?.akun ?? await satu('insert into akun (wa, bsuid, google, email) values ($1, $2, $3, $4)', [b.wa, b.bsuid, b.google, b.email]);
    const warung = await satu('insert into warung (akun_id, nama, alamat, mulai_gratis) values ($1, $2, $3, now())', [akun, d.warung, d.alamat]);
    const pemilik = await satu(`insert into kasir (warung_id, nama, peran, pin_hash) values ($1, $2, 'pemilik', $3)`, [warung, d.pemilik, pin]);
    return buatPerangkat(warung, pemilik, k);
  });
}

/** Warung yang sudah ada: HP ini tersambung, lalu memilih siapa yang jaga. Dengan pin_baru: pemilik yang lupa PIN. */
export async function masukWarung(tiket: string | undefined, pinBaru?: string) {
  const pin = pinBaru && await buatPin(pinBaru);
  return transaksiPusat(async k => {
    const { ada } = await pakaiTiket(k, tiket);
    if (!ada?.warung) throw new Tolak(404, 'belum_daftar', 'Akun ini belum punya warung.');
    let pemilik: string | null = null;
    if (pin) pemilik = (await k.query<{ id: string }>(`update kasir set pin_hash = $2, salah = 0, ditahan_sampai = null where warung_id = $1 and peran = 'pemilik' and aktif returning id`, [ada.warung, pin])).rows[0]?.id ?? null;
    return buatPerangkat(ada.warung, pemilik, k);
  });
}

/** Pemilik yang sudah masuk menambahkan akun Google, supaya bisa masuk lagi dari HP lain. */
export const sambungGoogle = (m: Masuk, tiket: string | undefined) => transaksiPusat(async k => {
  const b = await ambilTiket(k, tiket);
  if (!b.google) throw new Tolak(401, 'belum_cocok', 'Masuk lewat Google tidak selesai. Ulangi dari awal.');
  const { rowCount } = await k.query(`update akun a set google = $2, email = $3 from warung w where w.id = $1 and a.id = w.akun_id and not exists (select 1 from akun x where x.google = $2 and x.id <> a.id)`, [m.warung_id, b.google, b.email]);
  if (!rowCount) throw new Tolak(409, 'google_dipakai', 'Akun Google ini sudah dipakai warung lain. Pilih akun yang lain.');
});

// --- undangan untuk HP kasir ---

export async function buatUndangan(warung: string, menit = 15, jenis: 'kasir' | 'salinan' = 'kasir') {
  const kunci = kunciBaru();
  await db.query('delete from undangan where habis < now()');
  await db.query(`insert into undangan (kunci_hash, warung_id, habis, jenis) values ($1, $2, now() + $3 * interval '1 minute', $4)`, [hash(kunci), warung, menit, jenis]);
  return kunci;
}
export const pakaiUndangan = (kunci: string) => transaksiPusat(async k => {
  const u = (await k.query<{ warung_id: string }>(`delete from undangan where kunci_hash = $1 and habis > now() and jenis = 'kasir' returning warung_id`, [hash(kunci)])).rows[0];
  if (!u) throw new Tolak(401, 'undangan_habis', 'Tautannya sudah dipakai atau sudah lewat waktunya. Minta tautan baru ke pemilik.');
  return buatPerangkat(u.warung_id, null, k);
});

// --- orang dan PIN ---

export const daftarOrang = (p: Perangkat) => dalamWarung(p.warung_id, async k =>
  (await k.query<Orang>(`select id, nama, peran from kasir where aktif order by peran = 'pemilik' desc, nama`)).rows);

export async function masukPin(p: Perangkat, kasir: string, pin: string) {
  // Dihitung sebagai salah dulu sebelum diperiksa, supaya banyak tebakan bersamaan tidak lolos hitungan.
  // Tiap 5 kali salah ditahan 15 menit, lalu 30, 60, dan seterusnya sampai sehari.
  const o = await dalamWarung(p.warung_id, async k => {
    const coba = (await k.query<{ pin_hash: string; salah: number }>(
      `update kasir set salah = salah + 1,
         ditahan_sampai = case when (salah + 1) % 5 = 0 then now() + least(15 * power(2, (salah + 1) / 5 - 1), 1440) * interval '1 minute' end
       where id = $1 and aktif and (ditahan_sampai is null or ditahan_sampai < now()) returning pin_hash, salah`, [kasir])).rows[0];
    if (coba) return coba;
    const tahan = (await k.query<{ menit: number }>('select ceil(extract(epoch from ditahan_sampai - now()) / 60)::int menit from kasir where id = $1 and aktif', [kasir])).rows[0];
    if (!tahan) throw new Tolak(404, 'tidak_ada', 'Orang ini sudah tidak terdaftar.');
    throw new Tolak(429, 'ditahan', `Terlalu banyak salah. Coba lagi ${Math.max(1, tahan.menit)} menit lagi.`);
  });
  if (!await verify(o.pin_hash, pin)) throw new Tolak(403, 'pin_salah', o.salah % 5 === 0 ? 'PIN salah 5 kali. Tunggu sebentar sebelum mencoba lagi.' : 'PIN salah.');
  await dalamWarung(p.warung_id, k => k.query('update kasir set salah = 0, ditahan_sampai = null where id = $1', [kasir]));
  await gantiOrang(p.id, kasir);
}

export async function tambahKasir(m: Masuk, nama: string, pin: string) {
  const h = await buatPin(pin);
  return dalamWarung(m.warung_id, async k => (await k.query<Orang>(`insert into kasir (warung_id, nama, peran, pin_hash) values ($1, $2, 'kasir', $3) returning id, nama, peran`, [m.warung_id, nama, h])).rows[0]!);
}
export async function gantiPin(m: Masuk, id: string, pin: string) {
  const h = await buatPin(pin);
  const { rowCount } = await dalamWarung(m.warung_id, k => k.query('update kasir set pin_hash = $2, salah = 0, ditahan_sampai = null where id = $1 and aktif', [id, h]));
  if (!rowCount) throw new Tolak(404, 'tidak_ada', 'Orang ini sudah tidak terdaftar.');
}
export async function hapusKasir(m: Masuk, id: string) {
  const { rowCount } = await dalamWarung(m.warung_id, k => k.query(`update kasir set aktif = false where id = $1 and peran = 'kasir'`, [id]));
  if (rowCount) await cabutKasir(m.warung_id, id);
}

// --- data warung ---

export async function lihatWarung(m: Masuk): Promise<DataWarung> {
  const qris = m.qris_isi ? bacaQris(m.qris_isi) : null;
  const { rows } = await db.query<Omit<DataWarung, 'qris' | 'bisa_google'>>(
  `select w.nama, w.alamat, a.wa, a.google is not null google, a.email, ${AKTIF} aktif, w.aktif_sampai, ${BISA_BAYAR} bisa_bayar, w.mulai_gratis + interval '30 days' gratis_sampai,
    (select order_id from pembayaran p where p.warung_id = w.id and p.dobel and p.dikembalikan is null order by p.dibuat limit 1) dobel from warung w join akun a on a.id = w.akun_id where w.id = $1`, [m.warung_id]);
  return { ...rows[0]!, bisa_google: adaGoogle(), qris: qris && 'id' in qris ? qris : null };
}
export async function pasangQris(m: Masuk, isi: string | null) {
  const q = isi === null ? null : bacaQris(isi);
  if (q && 'salah' in q) throw new Tolak(400, 'qris_salah', q.salah);
  await db.query('update warung set qris_isi = $2, qris_id = $3 where id = $1', [m.warung_id, isi, q?.id ?? null]);
}
export const ubahWarung = (m: Masuk, d: { nama: string; alamat: string }) => db.query('update warung set nama = $2, alamat = $3 where id = $1', [m.warung_id, d.nama, d.alamat]);
