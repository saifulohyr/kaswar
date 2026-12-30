// Perintah untuk mencoba dan membantu pelanggan, langsung ke database. Hanya bisa dijalankan pemegang DATABASE_URL.
import { bacaQris } from '@kaswar/inti/qris';
import { buatUndangan, terimaKode } from './akun.ts';
import { alamat, cekKunci, cobaCaraBayar, daftarCara, TAMBAH_SETAHUN } from './aktivasi.ts';
import { db } from './db.ts';
import { hapusWarung } from './salinan.ts';
import { caraSnap, cekToken } from './snap.ts';

const [perintah, a = '', ...sisa] = process.argv.slice(2), b = sisa.join(' ');
const nomor = (s: string) => s.replace(/\D/g, '').replace(/^0/, '62');
/** Dicari dari nomor WhatsApp, atau dari email untuk yang masuk lewat Google. */
const milik = (siapa: string) => [siapa.includes('@') ? 'lower(a.email) = lower($1)' : 'a.wa = $1', [siapa.includes('@') ? siapa : nomor(siapa)]] as const;
const cari = async (siapa: string) => { const [syarat, isi] = milik(siapa); return (await db.query<{ id: string; nama: string; transaksi: number; barang: number }>(`select w.id, w.nama, (select count(*) from transaksi where warung_id = w.id) transaksi, (select count(*) from barang where warung_id = w.id) barang from warung w join akun a on a.id = w.akun_id where ${syarat}`, [...isi])).rows; };
const warung = async (sql: string, siapa: string) => {
  const [syarat, isi] = milik(siapa), { rows } = await db.query<{ nama: string }>(`update warung w set ${sql} from akun a where a.id = w.akun_id and ${syarat} returning w.nama`, [...isi]);
  console.log(rows.length ? `Selesai: ${rows.map(r => r.nama).join(', ')}` : 'Nomor atau email itu belum punya warung.');
};
if (perintah === 'wa' && nomor(b)) console.log(await terimaKode(a, { wa: nomor(b), bsuid: null }) ? 'Kode diterima. Lihat lagi aplikasinya.' : 'Kode tidak ditemukan atau sudah lewat 15 menit.');
else if (perintah === 'habiskan' && a) await warung(`mulai_gratis = now() - interval '31 days', aktif_pada = null, aktif_sampai = null`, a);
else if (perintah === 'aktifkan' && a) await warung(TAMBAH_SETAHUN, a);
else if (perintah === 'doku') {
  const { diterima, jawaban } = await cekKunci();
  console.log(diterima ? 'Kunci DOKU diterima.' : `Kunci DOKU DITOLAK atau DOKU sedang tidak menjawab: ${jawaban}`);
  if (diterima) {
    console.log(daftarCara().length ? `Tampil langsung di Kaswar: ${daftarCara().join(', ')}.` : 'Semua pembayaran masih lewat halaman DOKU.');
    if (caraSnap().length) await cekToken(alamat()).then(() => console.log('Kunci publiknya diterima DOKU.'), e => console.log(`TAPI ${caraSnap().join(', ')} belum bisa dipakai, DOKU menolak kunci publiknya: ${(e as Error).message}`));
  }
  // Membuat 19 halaman bayar percobaan, dan akun DOKU baru dibatasi jumlah transaksinya. Jadi hanya kalau diminta.
  if (diterima && a === 'cara') for await (const c of cobaCaraBayar()) console.log(c.bisa ? `BISA   ${c.cara}` : `tidak  ${c.cara}: ${c.jawaban}`);
} else if (perintah === 'lepas-qris' && a) { // orang lain memasang QRIS ini lebih dulu di warung yang belum bayar
  const q = bacaQris(a);
  if ('salah' in q) console.log(q.salah);
  else {
    const { rows } = await db.query<{ nama: string }>('update warung set qris_isi = null, qris_id = null where qris_id = $1 and aktif_pada is null returning nama', [q.id]);
    console.log(rows.length ? `QRIS dilepas dari: ${rows.map(r => r.nama).join(', ')}` : 'Tidak ada warung gratis yang memakai QRIS itu.');
  }
} else if (perintah === 'dobel') {
  if (a) console.log((await db.query('update pembayaran set dikembalikan = now() where order_id = $1 and dobel and dikembalikan is null', [a])).rowCount ? 'Ditandai sudah dikembalikan.' : 'Nomor tagihan itu tidak ada di daftar bayar dobel.');
  else {
    const { rows } = await db.query<{ order_id: string; jumlah: number; saat: string; nama: string | null; kontak: string | null }>(`select p.order_id, p.jumlah, to_char(p.lunas_pada at time zone 'Asia/Jakarta', 'DD-MM-YYYY HH24:MI') saat, w.nama, coalesce(a.wa, a.email) kontak
      from pembayaran p left join warung w on w.id = p.warung_id left join akun a on a.id = w.akun_id where p.dobel and p.dikembalikan is null order by p.lunas_pada`);
    console.log(rows.length ? `PERHATIAN: ${rows.length} pembayaran dobel, uangnya perlu dikembalikan lewat DOKU:` : 'Tidak ada pembayaran dobel.');
    for (const r of rows) console.log(`  ${r.order_id}  Rp${r.jumlah.toLocaleString('id-ID')}  ${r.saat}  ${r.nama ?? '(warungnya sudah dihapus)'}  ${r.kontak ?? ''}`);
    if (rows.length) console.log('Setelah dikembalikan, jalankan: sudo kaswar admin dobel NOMOR_TAGIHAN');
  }
} else if (perintah === 'katalog' && a) { // nama barang yang dipakai bersama semua warung
  if (b === '-') { await db.query('delete from usulan_katalog where kode = $1', [a]); console.log((await db.query('delete from katalog_barang where kode = $1', [a])).rowCount ? 'Dihapus dari katalog bersama.' : 'Barcode itu tidak ada di katalog bersama.'); }
  else {
    if (b) await db.query(`insert into katalog_barang (kode, nama, satuan) values ($1, $2, 'pcs') on conflict (kode) do update set nama = excluded.nama`, [a, b]);
    console.log((await db.query<{ nama: string }>('select nama from katalog_barang where kode = $1', [a])).rows[0]?.nama ?? 'Barcode itu belum ada di katalog bersama.');
  }
} else if (perintah === 'salinan' && a) {
  const ada = await cari(a);
  if (!ada.length) console.log('Nomor atau email itu belum punya warung.');
  for (const w of ada) console.log(`${w.nama}: ${process.env.ALAMAT ?? 'http://localhost:3000'}/api/salinan?k=${await buatUndangan(w.id, 3 * 24 * 60, 'salinan')}\nBerlaku 3 hari. Kirim hanya ke pemiliknya, karena isinya semua catatan warung.`);
} else if (perintah === 'hapus' && a) {
  const ada = await cari(a), w = ada.find(w => w.nama === b);
  if (!ada.length) console.log('Nomor atau email itu belum punya warung.');
  else if (w) console.log(await hapusWarung(w.id) ? `Selesai. ${w.nama} dan semua catatannya sudah dihapus.` : 'Warungnya sudah tidak ada.');
  else for (const w of ada) console.log(`BELUM dihapus: ${w.nama}, ${w.transaksi} transaksi, ${w.barang} barang.\nIni permanen. Kalau yakin, jalankan: sudo kaswar admin hapus ${a} "${w.nama}"`);
} else console.log(`npm run admin -- wa KODE 08123456789    anggap kode ini dikirim lewat WhatsApp dari nomor itu
npm run admin -- habiskan 08123456789   habiskan masa gratisnya, untuk mencoba kuncinya. Nomornya boleh diganti email Google
npm run admin -- aktifkan 08123456789   tambah setahun tanpa DOKU, misalnya dibayar langsung. Tiap dijalankan bertambah setahun
npm run admin -- doku                   cek apakah kunci DOKU diterima
npm run admin -- doku cara              coba semua cara bayar DOKU, untuk tahu mana yang aktif
npm run admin -- lepas-qris ISI_QR      lepaskan QRIS dari warung lain yang belum bayar
npm run admin -- dobel [TAGIHAN]        daftar yang terbayar dua kali, atau tandai sudah dikembalikan
npm run admin -- katalog BARCODE [NAMA] lihat atau betulkan nama di katalog bersama. NAMA diisi - untuk menghapus
npm run admin -- salinan 08123456789    buat tautan salinan data untuk pemiliknya
npm run admin -- hapus 08123456789      hapus warung dan semua catatannya, setelah nama warungnya diketik`);
await db.end();
