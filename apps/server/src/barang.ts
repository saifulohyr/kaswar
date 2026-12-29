import { createHash } from 'node:crypto';
import { barcodeSah } from '@kaswar/inti';
import type { Barang, BarangBaru, Katalog, StokMasuk, UbahBarang } from '@kaswar/inti/skema';
import { dalamWarung } from './db.ts';
import { Tolak } from './galat.ts';
import type { Masuk } from './perangkat.ts';

// Warung terbesar pun jauh di bawah ini. Tanpa batas, satu akun gratis bisa memenuhi server semua warung.
const MAKS_BARANG = 5000, MAKS_FOTO = 40 * 1024 * 1024;
const KOLOM = 'id, nama, kategori, satuan, kode, harga, stok, batas_tipis, gambar';
const kolom = (m: Masuk) => (m.peran === 'pemilik' ? KOLOM + ', harga_beli' : KOLOM);
const hanyaPemilik = (m: Masuk, isi: { harga_beli?: unknown }) => {
  if (m.peran !== 'pemilik' && isi.harga_beli !== undefined) throw new Tolak(403, 'bukan_pemilik', 'Harga beli hanya bisa diisi pemilik.');
};

export const daftarBarang = (m: Masuk) => dalamWarung(m.warung_id, async k =>
  (await k.query<Barang>(`select ${kolom(m)} from barang where dihapus is null order by nama, id`)).rows);

export const cariKatalog = (m: Masuk, kode: string) => dalamWarung(m.warung_id, async k =>
  (await k.query<NonNullable<Katalog>>('select nama, satuan from katalog_barang where kode = $1', [kode])).rows[0] ?? null);

export const tambahBarang = (m: Masuk, b: BarangBaru) => dalamWarung(m.warung_id, async k => {
  hanyaPemilik(m, b);
  if ((await k.query<{ n: number }>('select count(*) n from barang')).rows[0]!.n >= MAKS_BARANG) throw new Tolak(409, 'penuh', 'Daftar barangmu sudah penuh. Hubungi bantuan Kaswar.');
  const { rows } = await k.query<Barang>(
    `insert into barang (id, warung_id, nama, kategori, satuan, kode, harga, harga_beli, batas_tipis, gambar, stok)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (id) do nothing returning ${kolom(m)}`,
    [b.id, m.warung_id, b.nama, b.kategori, b.satuan, b.kode, b.harga, b.harga_beli ?? null, b.batas_tipis, b.gambar, b.stok]);
  if (!rows[0]) throw new Tolak(409, 'sudah_tersimpan', 'Barang ini sudah tersimpan tadi. Cek lagi harga dan stoknya.');
  // Id mutasi pertama sama dengan id barangnya, jadi tidak mungkin tercatat dua kali.
  if (b.stok) await k.query(`insert into mutasi_stok (id, warung_id, barang_id, kasir_id, jumlah, sebab) values ($1,$2,$1,$3,$4,'masuk')`, [b.id, m.warung_id, m.kasir_id, b.stok]);
  // Nama di katalog bersama tidak bisa ditimpa warung lain, dan satu orang bisa membuat banyak akun gratis. Jadi hanya warung yang pernah bayar yang boleh mengisinya.
  if (m.pernah_bayar && b.kode && barcodeSah(b.kode)) await k.query('select usulkan_katalog($1, $2, $3)', [b.kode, b.nama, b.satuan]);
  return rows[0];
});

export const ubahBarang = (m: Masuk, id: string, { stok, ...isi }: UbahBarang) => dalamWarung(m.warung_id, async k => {
  hanyaPemilik(m, isi);
  if (m.peran !== 'pemilik') {
    // Harga yang sama dibiarkan lewat, karena aplikasi versi lama selalu mengirimnya.
    const harga = isi.harga === undefined ? undefined : (await k.query<{ harga: number }>('select harga from barang where id = $1', [id])).rows[0]?.harga;
    if (harga !== isi.harga || (stok && stok.jadi !== stok.dari)) throw new Tolak(403, 'bukan_pemilik', 'Harga dan koreksi stok hanya bisa diubah pemilik.');
  }
  const nama = Object.keys(isi) as (keyof typeof isi)[]; // nama kolom sudah disaring Zod
  const atur = nama.map((n, i) => `${n} = $${i + 2}`);
  const { rowCount } = await k.query(`update barang set ${[...atur, 'stok = stok'].join(', ')} where id = $1 and dihapus is null`, [id, ...nama.map(n => isi[n])]);
  if (!rowCount) throw new Tolak(404, 'tidak_ada', 'Barangnya sudah tidak ada.');
  const selisih = stok ? Math.round((stok.jadi - stok.dari) * 1000) / 1000 : 0;
  if (stok && selisih) {
    const baru = await k.query(`insert into mutasi_stok (id, warung_id, barang_id, kasir_id, jumlah, sebab) values ($1,$2,$3,$4,$5,'koreksi') on conflict do nothing`, [stok.id, m.warung_id, id, m.kasir_id, selisih]);
    if (baru.rowCount) await k.query('update barang set stok = stok + $2 where id = $1', [id, selisih]);
  }
  return (await k.query<Barang>(`select ${kolom(m)} from barang where id = $1`, [id])).rows[0]!;
});

export const hapusBarang = (m: Masuk, id: string) => dalamWarung(m.warung_id, async k => {
  if (m.peran !== 'pemilik') throw new Tolak(403, 'bukan_pemilik', 'Hanya pemilik yang bisa menghapus barang.');
  await k.query(`update barang set dihapus = now(), gambar = case when gambar like 'foto:%' then null else gambar end where id = $1 and dihapus is null`, [id]);
  await k.query('delete from foto_barang where barang_id = $1', [id]);
});

export const stokMasuk = (m: Masuk, { isi }: StokMasuk) => dalamWarung(m.warung_id, async k => {
  const id = isi.map(b => b.barang_id);
  const ada = await k.query('select id from barang where id = any($1) and dihapus is null order by id for update', [id]);
  if (ada.rowCount !== id.length) throw new Tolak(409, 'barang_hilang', 'Ada barang yang baru saja dihapus. Muat ulang daftarnya.');
  await k.query(
    `with baru as (
       insert into mutasi_stok (id, warung_id, barang_id, kasir_id, jumlah, sebab)
       select x.id, $1, x.barang, $2, x.jumlah, 'masuk' from unnest($3::uuid[], $4::uuid[], $5::numeric[]) x(id, barang, jumlah)
       on conflict do nothing returning barang_id, jumlah)
     update barang b set stok = stok + baru.jumlah from baru where b.id = baru.barang_id`,
    [m.warung_id, m.kasir_id, isi.map(b => b.id), id, isi.map(b => b.jumlah)]);
});

const JENIS: [string, (b: Buffer) => boolean][] = [
  ['image/webp', b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
  ['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', b => b.toString('latin1', 1, 4) === 'PNG'],
];
export const simpanFoto = (m: Masuk, id: string, isi: Buffer) => dalamWarung(m.warung_id, async k => {
  const jenis = JENIS.find(j => j[1](isi))?.[0];
  if (!jenis) throw new Tolak(400, 'bukan_foto', 'File ini bukan foto.');
  const lain = (await k.query<{ n: number }>('select coalesce(sum(octet_length(isi)), 0)::bigint n from foto_barang where barang_id <> $1', [id])).rows[0]!.n;
  if (lain + isi.length > MAKS_FOTO) throw new Tolak(409, 'penuh', 'Tempat foto warungmu sudah penuh. Hapus foto lama, atau pakai gambar bawaan.');
  const gambar = 'foto:' + createHash('sha256').update(isi).digest('hex').slice(0, 12);
  const { rowCount } = await k.query('update barang set gambar = $2 where id = $1 and dihapus is null', [id, gambar]);
  if (!rowCount) throw new Tolak(404, 'tidak_ada', 'Barangnya sudah tidak ada.');
  await k.query(`insert into foto_barang (warung_id, barang_id, jenis, isi) values ($1,$2,$3,$4)
    on conflict (warung_id, barang_id) do update set jenis = excluded.jenis, isi = excluded.isi`, [m.warung_id, id, jenis, isi]);
  return { gambar };
});
export const ambilFoto = (m: Masuk, id: string) => dalamWarung(m.warung_id, async k =>
  (await k.query<{ jenis: string; isi: Buffer }>('select jenis, isi from foto_barang where barang_id = $1', [id])).rows[0]);
