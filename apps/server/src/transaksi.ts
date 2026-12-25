import { total } from '@kaswar/inti';
import type { JualTunai, Transaksi } from '@kaswar/inti/skema';
import type { PoolClient } from 'pg';
import { dalamWarung } from './db.ts';
import { Tolak } from './galat.ts';
import type { Masuk } from './perangkat.ts';

const PILIH = `select t.id, t.waktu, t.cara, t.status, t.total, t.diterima, k.nama kasir,
    (select json_agg(json_build_object('barang_id', i.barang_id, 'nama', i.nama, 'jumlah', i.jumlah, 'harga', i.harga) order by i.nama, i.barang_id)
       from transaksi_barang i where i.warung_id = t.warung_id and i.transaksi_id = t.id) isi
  from transaksi t join kasir k on k.id = t.kasir_id`;
const ambil = async (k: PoolClient, id: string) => (await k.query<Transaksi>(`${PILIH} where t.id = $1`, [id])).rows[0];

// Warung buka 24 jam, jadi riwayat tidak dipotong di tengah malam.
export const riwayat = (m: Masuk) => dalamWarung(m.warung_id, async k => (await k.query<Transaksi>(`${PILIH} order by t.waktu desc limit 100`)).rows);

const sama = (t: Transaksi, j: JualTunai) => t.diterima === j.diterima && t.isi.length === j.isi.length
  && j.isi.every(b => t.isi.some(i => i.barang_id === b.barang_id && i.jumlah === b.jumlah));

export const jualTunai = (m: Masuk, j: JualTunai) => dalamWarung(m.warung_id, async k => {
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
  const jml = total(j.isi.map(b => ({ harga: harga.get(b.barang_id)!, jumlah: b.jumlah })));
  if (jml !== j.total) throw new Tolak(409, 'harga_berubah', 'Harganya baru saja diubah. Cek lagi totalnya.');
  if (j.diterima < jml) throw new Tolak(400, 'uang_kurang', 'Uang pembeli masih kurang.');

  await k.query(
    `with x as (select * from unnest($5::uuid[], $6::numeric[]) x(id, jumlah)),
      t as (insert into transaksi (id, warung_id, shift_id, kasir_id, cara, status, total, diterima)
            values ($1, $2, $7, $3, 'tunai', 'selesai', $4, $8)),
      i as (insert into transaksi_barang (warung_id, transaksi_id, barang_id, nama, jumlah, harga, harga_beli)
            select $2, $1, b.id, b.nama, x.jumlah, b.harga, b.harga_beli from x join barang b on b.id = x.id)
     update barang b set stok = b.stok - x.jumlah from x where b.id = x.id`,
    [j.id, m.warung_id, m.kasir_id, jml, id, jumlah, await shiftSekarang(k, m), j.diterima]);
  return (await ambil(k, j.id))!;
});

// shortcut: shift dibuka sendiri dengan uang awal 0. Layar buka dan tutup shift dibuat di tahap 3.
async function shiftSekarang(k: PoolClient, m: Masuk) {
  const cari = () => k.query<{ id: string }>('select id from shift where ditutup is null');
  let s = (await cari()).rows[0];
  if (!s) {
    await k.query('insert into shift (warung_id, kasir_id, uang_awal) values ($1, $2, 0) on conflict do nothing', [m.warung_id, m.kasir_id]);
    s = (await cari()).rows[0];
  }
  return s!.id;
}

export const batalkan = (m: Masuk, id: string) => dalamWarung(m.warung_id, async k => {
  if (m.peran !== 'pemilik') throw new Tolak(403, 'bukan_pemilik', 'Hanya pemilik yang bisa membatalkan transaksi.');
  // Barang dikunci lebih dulu, urutannya sama dengan saat menjual.
  await k.query('select 1 from barang where id in (select barang_id from transaksi_barang where transaksi_id = $1) order by id for update', [id]);
  const { rowCount } = await k.query(`update transaksi set status = 'batal', dibatalkan_oleh = $2 where id = $1 and status = 'selesai'`, [id, m.kasir_id]);
  if (rowCount) await k.query('update barang b set stok = b.stok + i.jumlah from transaksi_barang i where i.transaksi_id = $1 and i.barang_id = b.id', [id]);
  const t = await ambil(k, id);
  if (!t) throw new Tolak(404, 'tidak_ada', 'Transaksinya tidak ditemukan.');
  return t;
});
