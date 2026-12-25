// Perintah untuk mencoba dan membantu pelanggan, langsung ke database. Hanya bisa dijalankan pemegang DATABASE_URL.
import { terimaKode } from './akun.ts';
import { db } from './db.ts';

const [perintah, a = '', b = ''] = process.argv.slice(2);
const nomor = (s: string) => s.replace(/\D/g, '').replace(/^0/, '62');
const warung = async (sql: string, wa: string) => {
  const { rows } = await db.query<{ nama: string }>(`update warung w set ${sql} from akun a where a.id = w.akun_id and a.wa = $1 returning w.nama`, [nomor(wa)]);
  console.log(rows.length ? `Selesai: ${rows.map(r => r.nama).join(', ')}` : 'Nomor itu belum punya warung.');
};
if (perintah === 'wa' && nomor(b)) console.log(await terimaKode(a, { wa: nomor(b), bsuid: null }) ? 'Kode diterima. Lihat lagi aplikasinya.' : 'Kode tidak ditemukan atau sudah lewat 15 menit.');
else if (perintah === 'habiskan' && a) await warung(`mulai_gratis = now() - interval '31 days', aktif_pada = null`, a);
else if (perintah === 'aktifkan' && a) await warung('aktif_pada = coalesce(aktif_pada, now())', a);
else console.log(`npm run admin -- wa KODE 08123456789    anggap kode ini dikirim lewat WhatsApp dari nomor itu
npm run admin -- habiskan 08123456789   habiskan masa gratisnya, untuk mencoba kuncinya
npm run admin -- aktifkan 08123456789   aktifkan tanpa Midtrans, misalnya dibayar langsung`);
await db.end();
