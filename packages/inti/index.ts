// Hitungan yang dipakai bersama oleh server dan aplikasi. Uang selalu bilangan bulat rupiah.

export type Baris = { harga: number; jumlah: number };

/** Harga satu baris. Jumlah boleh pecahan (kiloan) sampai 3 angka, jadi dihitung dalam perseribu. */
export const nilai = ({ harga, jumlah }: Baris) => Math.round((harga * Math.round(jumlah * 1000)) / 1000);
export const total = (isi: Baris[]) => isi.reduce((n, b) => n + nilai(b), 0);

const PULSA = { pulsa: 'Pulsa', data: 'Paket data', token: 'Token PLN', ewallet: 'E-wallet', tagihan: 'Tagihan' } as const;
/** "Pulsa Telkomsel 10rb". Tanpa keterangan, jenisnya saja. */
export const namaPulsa = (p: { jenis: keyof typeof PULSA; ket: string }) => (p.ket ? `${PULSA[p.jenis]} ${p.ket}` : PULSA[p.jenis]);

export const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 3 });
export const rupiah = (n: number) => (n < 0 ? '-Rp' : 'Rp') + angka(Math.abs(n));

const PECAHAN = [100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500, 200, 100];
/** Lembar dan keping paling sedikit untuk satu jumlah uang. Sisa di bawah Rp100 tidak ada uangnya. */
export const pecahan = (n: number) => PECAHAN.flatMap(uang => { const jumlah = Math.floor(n / uang); n -= jumlah * uang; return jumlah > 0 ? [{ uang, jumlah }] : []; });

/** Seperti crypto.randomUUID, tapi juga jalan di alamat http biasa (mencoba dari HP lewat WiFi). */
export const idBaru = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128;
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
};

/** "1,5" dan "1.5" sama-sama satu setengah. NaN kalau bukan angka. */
export const bacaJumlah = (s: string) => {
  const t = s.trim().replace(',', '.');
  return /^\d{1,5}(\.\d{0,3})?$|^\.\d{1,3}$/.test(t) ? Number(t) : NaN;
};

/** UPC 12 angka sama dengan EAN 13 angka berawalan 0. Tiap alat scan membacanya berbeda, jadi disamakan. */
export const kodeBaku = (kode: string) => (/^\d{12}$/.test(kode) && barcodeSah(kode) ? '0' + kode : kode);

/** Barcode kemasan (EAN-8, UPC, EAN-13, ITF-14) punya angka pemeriksa di belakang. */
export const barcodeSah = (kode: string) => {
  if (!/^(\d{8}|\d{12,14})$/.test(kode)) return false;
  const a = [...kode].map(Number).reverse();
  return a.reduce((n, x, i) => n + x * (i % 2 ? 3 : 1), 0) % 10 === 0;
};
