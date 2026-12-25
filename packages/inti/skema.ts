import { z } from 'zod';

const uang = z.number().int().min(0).max(100_000_000);
const jumlah = z.number().gt(0).max(10_000).refine(n => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, 'Paling banyak 3 angka di belakang koma');
const stok = z.number().min(-100_000).max(100_000);
const teks = (maks: number) => z.string().trim().min(1).max(maks);

export const KATEGORI = ['Sembako', 'Makanan', 'Minuman', 'Cuci', 'Lainnya'] as const;

export const isiBarang = z.object({
  nama: teks(60),
  kategori: z.enum(KATEGORI),
  satuan: teks(16),
  kode: z.string().regex(/^[\x21-\x7e]{3,64}$/).nullable(),
  harga: uang.min(1),
  harga_beli: uang.nullable().optional(),
  batas_tipis: stok.min(0),
  // kosong: ditebak dari nama. "polos": kemasan bertulis nama. Selain itu nama gambar siap pakai.
  gambar: z.string().regex(/^[a-z]{1,20}$/).nullable(),
});
export const barangBaru = isiBarang.extend({ id: z.uuid(), stok: stok.min(0) });
// Stok diubah sebagai selisih dari angka yang dilihat orangnya, supaya penjualan di saat yang sama tidak tertimpa.
export const ubahBarang = isiBarang.partial().extend({ stok: z.object({ id: z.uuid(), dari: stok, jadi: stok }).optional() });

const tanpaKembar = <T extends { barang_id: string }>(isi: T[]) => new Set(isi.map(b => b.barang_id)).size === isi.length;
export const stokMasuk = z.object({
  isi: z.array(z.object({ id: z.uuid(), barang_id: z.uuid(), jumlah })).min(1).max(200).refine(tanpaKembar, 'Barang kembar'),
});
export const jualTunai = z.object({
  id: z.uuid(),
  total: z.number().int().min(0),
  diterima: z.number().int().min(0).max(10_000_000_000),
  isi: z.array(z.object({ barang_id: z.uuid(), jumlah })).min(1).max(200).refine(tanpaKembar, 'Barang kembar'),
});

const pin = z.string().regex(/^\d{4}$/);
export const daftar = z.object({ warung: teks(60), alamat: z.string().trim().max(120), pemilik: teks(30), pin });
export const masukWarung = z.object({ pin_baru: pin.optional() });
export const undangan = z.object({ kunci: z.string().min(20).max(100) });
export const pakaiPin = z.object({ kasir_id: z.uuid(), pin });
export const kasirBaru = z.object({ nama: teks(30), pin });
export const ubahKasir = z.object({ pin });
export const dataWarung = z.object({ nama: teks(60), alamat: z.string().trim().max(120) });

export const HARGA_AKTIVASI = 99_000;

export type Daftar = z.infer<typeof daftar>;
export type IsiBarang = z.infer<typeof isiBarang>;
export type BarangBaru = z.infer<typeof barangBaru>;
export type UbahBarang = z.infer<typeof ubahBarang>;
export type StokMasuk = z.infer<typeof stokMasuk>;
export type JualTunai = z.infer<typeof jualTunai>;

type Peran = 'pemilik' | 'kasir';
/** orang dan peran kosong: HP sudah tersambung ke warung, tapi belum ada yang memasukkan PIN. */
export type Status = { terbuka: boolean; warung: string; orang: string | null; peran: Peran | null };
export type Orang = { id: string; nama: string; peran: Peran };
export type Tunggu = { keadaan: 'kosong' } | { keadaan: 'tunggu'; kode: string; tautan: string | null } | { keadaan: 'cocok'; warung: string | null };
export type DataWarung = { nama: string; alamat: string; wa: string | null; aktif: boolean; gratis_sampai: string | null };
export type Aktivasi = { lunas: boolean; qr: string | null; habis: string | null };
export type Barang = {
  id: string; nama: string; kategori: string; satuan: string; kode: string | null;
  harga: number; harga_beli?: number | null; stok: number; batas_tipis: number; gambar: string | null;
};
export type Transaksi = {
  id: string; waktu: string; cara: 'tunai' | 'qris' | 'kasbon'; status: 'tunggu' | 'selesai' | 'batal';
  total: number; diterima: number | null; kasir: string;
  isi: { barang_id: string; nama: string; jumlah: number; harga: number }[];
};
export type Katalog = { nama: string; satuan: string } | null;
export type Galat = { galat: string; pesan: string };
