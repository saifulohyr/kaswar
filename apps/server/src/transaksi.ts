import { total } from '@kaswar/inti';
import { qrisBernominal } from '@kaswar/inti/qris';
import type { Jual, Transaksi, TransaksiTunggu, UangMasuk, UangTercatat } from '@kaswar/inti/skema';
import type { PoolClient } from 'pg';
import { dalamWarung } from './db.ts';
import { Tolak } from './galat.ts';
import type { Masuk } from './perangkat.ts';
import { shiftSekarang } from './shift.ts';

const PILIH = `select t.id, t.waktu, t.cara, t.status, t.total, t.diterima, k.nama kasir, t.orang_id, o.nama orang,
    case when not exists (select 1 from uang_masuk u where u.warung_id = t.warung_id and u.transaksi_id = t.id) then d.nama end dicek,
    (select coalesce(json_agg(json_build_object('barang_id', i.barang_id, 'nama', i.nama, 'jumlah', i.jumlah, 'harga', i.harga) order by i.nama, i.barang_id), '[]')
       from transaksi_barang i where i.warung_id = t.warung_id and i.transaksi_id = t.id) isi,
    (select coalesce(json_agg(json_build_object('id', p.id, 'jenis', p.jenis, 'ket', p.ket, 'nomor', p.nomor, 'harga', p.harga) order by p.jenis, p.ket, p.id), '[]')
       from pulsa p where p.warung_id = t.warung_id and p.transaksi_id = t.id) pulsa
  from transaksi t join kasir k on k.id = t.kasir_id left join orang o on o.id = t.orang_id left join kasir d on d.id = t.dicek_oleh`;
const ambil = async (k: PoolClient, id: string) => (await k.query<Transaksi>(`${PILIH} where t.id = $1`, [id])).rows[0];
const harusAda = async (k: PoolClient, id: string) => {
  const t = await ambil(k, id);
  if (!t) throw new Tolak(404, 'tidak_ada', 'Transaksinya tidak ditemukan.');
  return t;
};

// Warung buka 24 jam, jadi riwayat tidak dipotong di tengah malam.
export const riwayat = (m: Masuk) => dalamWarung(m.warung_id, async k => (await k.query<Transaksi>(`${PILIH} order by t.waktu desc limit 100`)).rows);

const sama = (t: Transaksi, j: Jual) => t.cara === j.cara && t.diterima === j.diterima && t.orang_id === j.orang_id && t.isi.length === j.isi.length
  && j.isi.every(b => t.isi.some(i => i.barang_id === b.barang_id && i.jumlah === b.jumlah))
  && t.pulsa.length === j.pulsa.length && j.pulsa.every(p => t.pulsa.some(q => q.id === p.id && q.harga === p.harga));

export const jual = (m: Masuk, j: Jual) => dalamWarung(m.warung_id, async k => {
  if (j.cara === 'qris' && !m.qris_isi) throw new Tolak(409, 'belum_qris', 'Warung ini belum memasang QRIS.');
  const id = j.isi.map(b => b.barang_id), jumlah = j.isi.map(b => b.jumlah);
  // Dikunci menurut urutan id, supaya dua kasir dengan barang yang sama bergantian, bukan saling menunggu.
  const { rows: barang } = await k.query<{ id: string; harga: number; dihapus: string | null }>(
    'select id, harga, dihapus from barang where id = any($1) order by id for update', [id]);

  // Kiriman ulang: jawab dengan catatan yang pertama, walau harganya sudah berubah sejak itu.
  const lama = await ambil(k, j.id);
  if (lama) {
    if (sama(lama, j)) return lama;
    throw new Tolak(409, 'sudah_tercatat', 'Belanja ini sudah tercatat dengan isi yang berbeda. Cek di Riwayat.');
  }
  if (barang.length !== id.length || barang.some(b => b.dihapus)) throw new Tolak(409, 'barang_hilang', 'Ada barang yang baru saja dihapus pemilik.');
  const harga = new Map(barang.map(b => [b.id, b.harga]));
  const jml = total(j.isi.map(b => ({ harga: harga.get(b.barang_id)!, jumlah: b.jumlah }))) + j.pulsa.reduce((n, p) => n + p.harga, 0);
  if (jml !== j.total) throw new Tolak(409, 'harga_berubah', 'Harganya baru saja diubah. Cek lagi totalnya.');
  if (j.diterima !== null && j.diterima < jml) throw new Tolak(400, 'uang_kurang', 'Uang pembeli masih kurang.');

  const shift = await shiftSekarang(k);
  await k.query(
    `with t as (insert into transaksi (id, warung_id, shift_id, kasir_id, cara, status, total, diterima, orang_id) values ($1, $2, $3, $4, $5, $6, $7, $8, $9))
     insert into transaksi_barang (warung_id, transaksi_id, barang_id, nama, jumlah, harga, harga_beli)
     select $2, $1, b.id, b.nama, x.jumlah, b.harga, b.harga_beli from unnest($10::uuid[], $11::numeric[]) x(id, jumlah) join barang b on b.id = x.id`,
    [j.id, m.warung_id, shift, m.kasir_id, j.cara, j.cara === 'qris' ? 'tunggu' : 'selesai', jml, j.diterima, j.orang_id, id, jumlah]);
  for (const p of j.pulsa) await k.query('insert into pulsa (id, warung_id, transaksi_id, jenis, ket, nomor, harga, modal) values ($1, $2, $3, $4, $5, $6, $7, $8)', [p.id, m.warung_id, j.id, p.jenis, p.ket, p.nomor, p.harga, p.modal]);
  if (j.cara !== 'qris') await ubahStok(k, j.id, -1); // stok QRIS baru berkurang setelah uangnya masuk
  if (j.orang_id) {
    const { rowCount } = await k.query('update orang set utang = utang + $2 where id = $1', [j.orang_id, jml]);
    if (!rowCount) throw new Tolak(404, 'tidak_ada', 'Orangnya tidak ditemukan.');
  }
  return (await ambil(k, j.id))!;
});

/** Stok barang dan saldo pulsa. */
const ubahStok = async (k: PoolClient, id: string, arah: 1 | -1) => {
  await k.query('update barang b set stok = b.stok + $2 * i.jumlah from transaksi_barang i where i.transaksi_id = $1 and i.barang_id = b.id', [id, arah]);
  await k.query('update saldo_pulsa s set saldo = s.saldo + $2 * p.modal from (select sum(modal)::bigint modal from pulsa where transaksi_id = $1) p where p.modal is not null', [id, arah]);
};
// Barang dikunci lebih dulu, urutannya sama dengan saat menjual.
const kunciBarang = (k: PoolClient, id: string) => k.query(
  'select 1 from barang where id in (select barang_id from transaksi_barang where transaksi_id = $1) order by id for update', [id]);

// --- QRIS ---

// Pencocokan uang masuk di satu warung dikerjakan bergantian, supaya satu kiriman uang tidak menutup dua transaksi.
const bergantian = (k: PoolClient) => k.query(`select pg_advisory_xact_lock(hashtextextended(current_setting('app.warung'), 1))`);
const BARU = `waktu > now() - interval '30 minutes'`;
const uangLepas = async (k: PoolClient, jumlah: number) => (await k.query<{ id: string }>(
  `select id from uang_masuk where jumlah = $1 and transaksi_id is null and ${BARU} order by waktu limit 1`, [jumlah])).rows[0]?.id;

async function selesaikan(k: PoolClient, id: string, uang?: string) {
  await kunciBarang(k, id);
  const { rowCount } = await k.query(`update transaksi set status = 'selesai' where id = $1 and status = 'tunggu'`, [id]);
  if (rowCount) await ubahStok(k, id, -1);
  if (uang) await k.query('update uang_masuk set transaksi_id = $2 where id = $1', [uang, id]);
}

export const lihat = (m: Masuk, id: string) => dalamWarung(m.warung_id, async k => {
  const t = await harusAda(k, id), tunggu = t.status === 'tunggu';
  return { ...t, qr: tunggu && m.qris_isi ? qrisBernominal(m.qris_isi, t.total) : null, uang: tunggu && !!await uangLepas(k, t.total) } satisfies TransaksiTunggu;
});

/** Kasir sudah melihat sendiri uangnya masuk. */
export const dicek = (m: Masuk, id: string) => dalamWarung(m.warung_id, async k => {
  await bergantian(k);
  const t = await harusAda(k, id);
  if (t.status === 'batal') throw new Tolak(409, 'sudah_batal', 'Transaksi ini sudah dibatalkan.');
  if (t.status === 'tunggu') {
    await selesaikan(k, id, await uangLepas(k, t.total));
    await k.query('update transaksi set dicek_oleh = $2 where id = $1', [id, m.kasir_id]);
  }
  return (await ambil(k, id))!;
});

/** Kabar dari aplikasi Notif. Hanya kalau pasangannya satu-satunya, transaksinya selesai sendiri. */
export const terimaUang = (warung: string, u: UangMasuk) => dalamWarung(warung, async k => {
  await bergantian(k);
  const { rowCount } = await k.query(`insert into uang_masuk (id, warung_id, jumlah, waktu) values ($1, $2, $3, least(now(), to_timestamp($4 / 1000.0))) on conflict do nothing`, [u.id, warung, u.jumlah, u.waktu]);
  if (!rowCount || Date.now() - u.waktu > 30 * 60_000) return; // kiriman ulang, atau kabar yang sudah basi
  // Yang sudah ditandai "Sudah dicek" ikut dihitung, supaya kabar yang telat tidak menutup transaksi pembeli lain.
  const { rows } = await k.query<{ id: string }>(`select id from transaksi t where cara = 'qris' and total = $1 and status <> 'batal' and ${BARU}
    and not exists (select 1 from uang_masuk u where u.warung_id = t.warung_id and u.transaksi_id = t.id)`, [u.jumlah]);
  if (rows.length === 1) await selesaikan(k, rows[0]!.id, u.id);
});
export const daftarUang = (m: Masuk) => dalamWarung(m.warung_id, async k => (await k.query<UangTercatat>('select id, waktu, jumlah, transaksi_id from uang_masuk order by waktu desc limit 100')).rows);

// --- pembatalan ---

export const batalkan = (m: Masuk, id: string) => dalamWarung(m.warung_id, async k => {
  await bergantian(k);
  const t = await harusAda(k, id);
  // QRIS yang belum dibayar boleh dibatalkan kasir. Belum ada stok atau uang yang berubah.
  if (t.status === 'tunggu') await k.query(`update transaksi set status = 'batal', dibatalkan_oleh = $2 where id = $1`, [id, m.kasir_id]);
  else if (m.peran !== 'pemilik') throw new Tolak(403, 'bukan_pemilik', 'Hanya pemilik yang bisa membatalkan transaksi.');
  else {
    await kunciBarang(k, id);
    const shift = t.cara === 'tunai' && t.status === 'selesai' ? await shiftSekarang(k) : null;
    const { rowCount } = await k.query(`update transaksi set status = 'batal', dibatalkan_oleh = $2, batal_shift_id = $3 where id = $1 and status = 'selesai'`, [id, m.kasir_id, shift]);
    if (rowCount) {
      await ubahStok(k, id, 1);
      if (t.orang_id) await k.query('update orang set utang = utang - $2 where id = $1', [t.orang_id, t.total]);
    }
  }
  return (await ambil(k, id))!;
});
