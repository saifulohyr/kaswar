// Perintah untuk mencoba dan membantu pelanggan, langsung ke database. Hanya bisa dijalankan pemegang DATABASE_URL.
import { bacaQris } from '@kaswar/inti/qris';
import { terimaKode } from './akun.ts';
import { alamat, cekKunci, cobaCaraBayar, daftarCara } from './aktivasi.ts';
import { db } from './db.ts';
import { caraSnap, cekToken } from './snap.ts';

const [perintah, a = '', b = ''] = process.argv.slice(2);
const nomor = (s: string) => s.replace(/\D/g, '').replace(/^0/, '62');
/** Dicari dari nomor WhatsApp, atau dari email untuk yang masuk lewat Google. */
const warung = async (sql: string, siapa: string) => {
  const { rows } = await db.query<{ nama: string }>(`update warung w set ${sql} from akun a where a.id = w.akun_id and ${siapa.includes('@') ? 'lower(a.email) = lower($1)' : 'a.wa = $1'} returning w.nama`, [siapa.includes('@') ? siapa : nomor(siapa)]);
  console.log(rows.length ? `Selesai: ${rows.map(r => r.nama).join(', ')}` : 'Nomor atau email itu belum punya warung.');
};
if (perintah === 'wa' && nomor(b)) console.log(await terimaKode(a, { wa: nomor(b), bsuid: null }) ? 'Kode diterima. Lihat lagi aplikasinya.' : 'Kode tidak ditemukan atau sudah lewat 15 menit.');
else if (perintah === 'habiskan' && a) await warung(`mulai_gratis = now() - interval '31 days', aktif_pada = null`, a);
else if (perintah === 'aktifkan' && a) await warung('aktif_pada = coalesce(aktif_pada, now())', a);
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
} else console.log(`npm run admin -- wa KODE 08123456789    anggap kode ini dikirim lewat WhatsApp dari nomor itu
npm run admin -- habiskan 08123456789   habiskan masa gratisnya, untuk mencoba kuncinya. Nomornya boleh diganti email Google
npm run admin -- aktifkan 08123456789   aktifkan tanpa DOKU, misalnya dibayar langsung
npm run admin -- doku                   cek apakah kunci DOKU diterima
npm run admin -- doku cara              coba semua cara bayar DOKU, untuk tahu mana yang aktif
npm run admin -- lepas-qris ISI_QR      lepaskan QRIS dari warung lain yang belum bayar`);
await db.end();
