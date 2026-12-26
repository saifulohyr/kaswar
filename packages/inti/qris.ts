// QRIS adalah deretan "nomor 2 angka, panjang 2 angka, isi". Empat huruf terakhir adalah kode pemeriksa.
type Bagian = [nomor: string, isi: string];

function urai(s: string): Bagian[] | undefined {
  const hasil: Bagian[] = [];
  for (let i = 0; i < s.length;) {
    const p = s.slice(i + 2, i + 4), n = Number(p), isi = s.slice(i + 4, i + 4 + n);
    if (!/^\d\d$/.test(p) || isi.length !== n) return;
    hasil.push([s.slice(i, i + 2), isi]);
    i += 4 + n;
  }
  return hasil;
}
const susun = (b: Bagian[]) => b.map(([n, isi]) => n + String(isi.length).padStart(2, '0') + isi).join('');
/** CRC-16/CCITT-FALSE, sesuai aturan EMV. */
const pemeriksa = (s: string) => {
  let c = 0xffff;
  for (const b of new TextEncoder().encode(s)) {
    c ^= b << 8;
    for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
};

export type Qris = { id: string; nama: string; kota: string };
export function bacaQris(s: string): Qris | { salah: string } {
  const b = s.startsWith('000201') && s.length < 512 ? urai(s) : undefined, ambil = (n: string) => b?.find(x => x[0] === n)?.[1];
  if (!b || b.at(-1)?.[0] !== '63' || ambil('53') !== '360' || ambil('58') !== 'ID') return { salah: 'Ini bukan QRIS. Pakai gambar QRIS yang dipajang di warung.' };
  if (pemeriksa(s.slice(0, -4)) !== s.slice(-4).toUpperCase()) return { salah: 'QRIS-nya tidak terbaca utuh. Coba foto lagi yang lebih jelas.' };
  if (ambil('01') === '12' || ambil('54')) return { salah: 'Ini QRIS sekali pakai. Pakai QRIS yang dipajang di warung.' };
  const sub = (n: string) => new Map(urai(ambil(n) ?? '') ?? []);
  const pusat = sub('51').get('02'); // NMID, nomor merchant nasional
  const penyedia = b.find(([n]) => n >= '26' && n <= '45')?.[1];
  const id = pusat || penyedia;
  return id && ambil('59') ? { id, nama: ambil('59')!, kota: ambil('60') ?? '' } : { salah: 'Data merchant di QRIS ini tidak lengkap.' };
}
/** Nominal di QRIS sekali pakai. NaN kalau isinya rusak atau tidak bernominal. */
export const nominalQris = (s: string) => (s.length < 512 && s.startsWith('000201') && pemeriksa(s.slice(0, -4)) === s.slice(-4).toUpperCase() ? Number(urai(s)?.find(([n]) => n === '54')?.[1]) : NaN);
/** QRIS yang sama dengan nominal terisi: tanda statis menjadi sekali pakai, nominal disisipkan, pemeriksa dihitung ulang. */
export function qrisBernominal(s: string, jumlah: number) {
  const b = urai(s)!.filter(([n]) => !['01', '54', '63'].includes(n));
  b.splice(1, 0, ['01', '12']);
  b.splice(b.findIndex(([n]) => n > '54'), 0, ['54', String(jumlah)]);
  const tanpa = susun(b) + '6304';
  return tanpa + pemeriksa(tanpa);
}
