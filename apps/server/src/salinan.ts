// Salinan dan penghapusan data satu warung, atas permintaan pemiliknya. Juga jalan saat warungnya terkunci, jadi tidak lewat dalamWarung:
// setiap perintah di sini harus menyebut warung_id sendiri.
import { db, transaksiPusat } from './db.ts';
import { Tolak } from './galat.ts';
import { hash } from './perangkat.ts';

const aman = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, h => `&#${h.charCodeAt(0)};`);
const W = `to_char(%s at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI')`, jam = (k: string) => W.replace('%s', k);
const BAGIAN: [string, string][] = [
  ['Warung', `select w.nama "Nama", w.alamat "Alamat", a.wa "WhatsApp", a.email "Email", w.qris_isi "Isi QRIS", ${jam('w.mulai_gratis')} "Mulai gratis", ${jam('w.aktif_pada')} "Aktif sejak", ${jam('w.aktif_sampai')} "Aktif sampai" from warung w join akun a on a.id = w.akun_id where w.id = $1`],
  ['Orang yang jaga', `select nama "Nama", peran "Peran", case when aktif then 'ya' else 'sudah dihapus' end "Aktif" from kasir where warung_id = $1 order by nama`],
  ['Barang', `select nama "Nama", kategori "Kategori", satuan "Satuan", kode "Barcode", harga "Harga jual", harga_beli "Harga beli", stok "Stok" from barang where warung_id = $1 and dihapus is null order by nama`],
  ['Kasbon', `select nama "Nama", wa "WhatsApp", utang "Utang", janji::text "Janji bayar" from orang where warung_id = $1 order by nama`],
  ['Utang yang dicatat langsung', `select ${jam('c.waktu')} "Waktu", o.nama "Nama", c.jumlah "Jumlah" from catat_kasbon c join orang o on o.id = c.orang_id where c.warung_id = $1 order by c.waktu`],
  ['Bayar kasbon', `select ${jam('b.waktu')} "Waktu", o.nama "Nama", b.jumlah "Jumlah", b.cara "Cara" from bayar_kasbon b join orang o on o.id = b.orang_id where b.warung_id = $1 order by b.waktu`],
  ['Shift dan setoran', `select ${jam('s.dibuka')} "Dibuka", ${jam('s.ditutup')} "Ditutup", k.nama "Kasir", s.uang_awal "Uang awal", s.seharusnya "Seharusnya", s.uang_akhir "Uang akhir" from shift s join kasir k on k.id = s.kasir_id where s.warung_id = $1 order by s.dibuka`],
  ['Uang keluar', `select ${jam('waktu')} "Waktu", untuk "Untuk", jumlah "Jumlah" from kas_keluar where warung_id = $1 order by waktu`],
  ['Uang masuk lewat QRIS', `select ${jam('waktu')} "Waktu", jumlah "Jumlah" from uang_masuk where warung_id = $1 order by waktu`],
  ['Stok masuk dan koreksi', `select ${jam('m.waktu')} "Waktu", b.nama "Barang", m.jumlah "Jumlah", m.sebab "Sebab" from mutasi_stok m join barang b on b.id = m.barang_id where m.warung_id = $1 order by m.waktu`],
  ['Saldo pulsa', `select ${jam('waktu')} "Waktu", jumlah "Jumlah", sebab "Sebab" from isi_saldo where warung_id = $1 order by waktu`],
  ['Transaksi', `select ${jam('t.waktu')} "Waktu", k.nama "Kasir", t.cara "Cara", t.status "Status", o.nama "Kasbon atas nama", t.total "Total", concat_ws(', ',
      (select string_agg(i.nama || ' x ' || i.jumlah::float8 || ' @ ' || i.harga, ', ' order by i.nama) from transaksi_barang i where i.warung_id = t.warung_id and i.transaksi_id = t.id),
      (select string_agg(concat_ws(' ', p.jenis, p.ket, p.nomor, '@', p.harga), ', ' order by p.id) from pulsa p where p.warung_id = t.warung_id and p.transaksi_id = t.id)) "Isi"
    from transaksi t join kasir k on k.id = t.kasir_id left join orang o on o.id = t.orang_id where t.warung_id = $1 order by t.waktu`],
];

/** Satu file yang bisa dibuka di HP mana pun, juga di Excel. Foto barang tidak ikut. */
export async function isiSalinan(kunci: string) {
  const u = (await db.query<{ warung_id: string }>(`select warung_id from undangan where kunci_hash = $1 and habis > now() and jenis = 'salinan'`, [hash(kunci)])).rows[0];
  if (!u) throw new Tolak(404, 'tidak_ada', 'Tautannya sudah lewat waktunya. Minta tautan baru ke bantuan Kaswar.');
  let isi = '';
  for (const [judul, sql] of BAGIAN) {
    const { rows, fields } = await db.query<Record<string, unknown>>(sql, [u.warung_id]);
    isi += `<h2>${judul} (${rows.length})</h2>` + (rows.length ? `<table><tr>${fields.map(f => `<th>${aman(f.name)}</th>`).join('')}</tr>${rows.map(r => `<tr>${fields.map(f => `<td>${aman(r[f.name])}</td>`).join('')}</tr>`).join('\n')}</table>` : '<p>Kosong</p>');
  }
  return `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Salinan data Kaswar</title>
<style>body{font:15px sans-serif;margin:16px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}</style><h1>Salinan data Kaswar</h1><p>Semua jam memakai WIB.</p>${isi}</html>`;
}

// Yang menunjuk ke tabel lain dihapus lebih dulu.
const TABEL = ['pulsa', 'isi_saldo', 'saldo_pulsa', 'uang_masuk', 'transaksi_barang', 'transaksi', 'bayar_kasbon', 'catat_kasbon', 'kas_keluar', 'mutasi_stok', 'foto_barang', 'barang', 'orang', 'shift', 'perangkat', 'kasir', 'undangan', 'usulan_katalog'];

/** Permanen. Akunnya ikut dihapus kalau tidak punya warung lain. */
export const hapusWarung = (warung: string) => transaksiPusat(async k => {
  const w = (await k.query<{ akun_id: string }>('select akun_id from warung where id = $1 for update', [warung])).rows[0];
  if (!w) return false;
  for (const t of TABEL) await k.query(`delete from ${t} where warung_id = $1`, [warung]);
  await k.query('update pembayaran set warung_id = null where warung_id = $1', [warung]);
  await k.query('delete from warung where id = $1', [warung]);
  await k.query('delete from akun where id = $1 and not exists (select 1 from warung where akun_id = $1)', [w.akun_id]);
  return true;
});
