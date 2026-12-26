import { z } from 'zod';
import type { Qris } from './qris.ts';

const uang = z.number().int().min(0).max(100_000_000);
const jumlah = z.number().gt(0).max(10_000).refine(n => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, 'Paling banyak 3 angka di belakang koma');
const stok = z.number().min(-100_000).max(100_000);
const teks = (maks: number) => z.string().trim().min(1).max(maks);

export const KATEGORI = ['Sembako', 'Makanan', 'Minuman', 'Rokok', 'Cuci', 'Lainnya'] as const;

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
export const JENIS_PULSA = ['pulsa', 'data', 'token', 'ewallet', 'tagihan'] as const;
const nomorPulsa = z.string().max(40).transform(s => s.replace(/\D/g, '').slice(0, 24) || null).nullable();
export const jual = z.object({
  id: z.uuid(),
  total: z.number().int().min(0),
  cara: z.enum(['tunai', 'qris', 'kasbon']),
  diterima: z.number().int().min(0).max(10_000_000_000).nullable(),
  orang_id: z.uuid().nullable(),
  isi: z.array(z.object({ barang_id: z.uuid(), jumlah })).max(200).refine(tanpaKembar, 'Barang kembar'),
  // Aplikasi versi lama tidak mengirim pulsa.
  pulsa: z.array(z.object({ id: z.uuid(), jenis: z.enum(JENIS_PULSA), ket: z.string().trim().max(40), nomor: nomorPulsa, harga: uang.min(1), modal: uang })).max(20).default([]),
}).refine(j => j.isi.length + j.pulsa.length > 0 && (j.cara === 'tunai') === (j.diterima !== null) && (j.cara === 'kasbon') === (j.orang_id !== null));

export const isiSaldo = z.object({ id: z.uuid(), jumlah: uang.min(1) });
/** dari: angka yang dilihat pemilik, atau kosong kalau saldonya belum pernah dicatat. */
export const aturSaldo = z.object({ id: z.uuid(), dari: z.number().int().nullable(), jadi: uang, batas: uang });

export const bukaShift = z.object({ id: z.uuid(), uang_awal: uang });
export const tutupShift = z.object({ id: z.uuid(), uang_akhir: uang });
export const kasKeluar = z.object({ id: z.uuid(), jumlah: uang.min(1), untuk: teks(60) });

const wa = z.string().transform(s => s.replace(/\D/g, '').replace(/^0/, '62').replace(/^8/, '628')).refine(s => /^(|\d{9,15})$/.test(s)).transform(s => s || null);
const janji = z.iso.date().nullable();
export const orangBaru = z.object({ id: z.uuid(), nama: teks(40), wa, janji, utang: z.object({ id: z.uuid(), jumlah: uang.min(1) }).optional() });
export const ubahOrang = z.object({ nama: teks(40), wa, janji });
export const catatUtang = z.object({ id: z.uuid(), jumlah: uang.min(1) });
export const bayarKasbon = catatUtang.extend({ cara: z.enum(['tunai', 'qris']) });

export const RENTANG = ['hari', 'minggu', 'bulan'] as const;
export const tanggal = z.iso.date().nullable();
export const ZONA = ['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Jayapura'] as const;
export const pasangQris = z.object({ isi: z.string().max(512) });
export const uangMasuk = z.object({ id: z.uuid(), jumlah: uang.min(1), waktu: z.number().int() });

const pin = z.string().regex(/^\d{4}$/);
export const daftar = z.object({ warung: teks(60), alamat: z.string().trim().max(120), pemilik: teks(30), pin });
export const masukWarung = z.object({ pin_baru: pin.optional() });
export const undangan = z.object({ kunci: z.string().min(20).max(100) });
export const jawabGoogle = z.object({ code: z.string().min(1).max(2000), state: z.string().min(1).max(200) });
export const pakaiPin = z.object({ kasir_id: z.uuid(), pin });
export const kasirBaru = z.object({ nama: teks(30), pin });
export const ubahKasir = z.object({ pin });
export const dataWarung = z.object({ nama: teks(60), alamat: z.string().trim().max(120) });

/** Harga jadi: setelah potongan transfer bank DOKU yang terbesar (BCA Rp4.500 + PPN) masih tersisa sekitar Rp100.000. Jangan dipecah jadi "biaya admin", dilarang Pasal 52 PBI 23/6/PBI/2021. */
export const HARGA_AKTIVASI = 105_000;

/** Satu dari `Aktivasi.cara`, atau 'lain' untuk halaman bayar DOKU. Aplikasi versi lama tidak mengirim apa-apa. */
export const pilihBayar = z.object({ cara: z.string().max(20).catch('lain') }).catch({ cara: 'lain' });

export type Daftar = z.infer<typeof daftar>;
export type IsiBarang = z.infer<typeof isiBarang>;
export type BarangBaru = z.infer<typeof barangBaru>;
export type UbahBarang = z.infer<typeof ubahBarang>;
export type StokMasuk = z.infer<typeof stokMasuk>;
export type Jual = z.infer<typeof jual>;
export type AturSaldo = z.infer<typeof aturSaldo>;
export type JenisPulsa = (typeof JENIS_PULSA)[number];
export type OrangBaru = z.infer<typeof orangBaru>;
export type BayarKasbon = z.infer<typeof bayarKasbon>;
export type UangMasuk = z.infer<typeof uangMasuk>;

type Peran = 'pemilik' | 'kasir';
/** orang dan peran kosong: HP sudah tersambung ke warung, tapi belum ada yang memasukkan PIN. */
export type Status = { terbuka: boolean; warung: string; alamat: string; orang: string | null; peran: Peran | null; qris: boolean; /** Notifikasi uang masuk terpasang dan masih memberi kabar. */ notif: boolean };
export type Orang = { id: string; nama: string; peran: Peran };
/** Cara masuk yang sudah dipasang di server ini. */
export type Cara = { google: boolean; wa: boolean };
export type Tunggu = { cara: Cara } & ({ keadaan: 'kosong' } | { keadaan: 'tunggu'; kode: string; tautan: string | null } | { keadaan: 'cocok'; warung: string | null; email: string | null });
export type DataWarung = { nama: string; alamat: string; wa: string | null; google: boolean; email: string | null; bisa_google: boolean; aktif: boolean; gratis_sampai: string | null; qris: Qris | null; /** Nomor tagihan yang terbayar dua kali dan belum dikembalikan. */ dobel: string | null };
export type Aktivasi = { lunas: boolean; tautan: string | null; habis: string | null; cara: string[]; bayar: { cara: string; kode: string } | null };
export type Barang = {
  id: string; nama: string; kategori: string; satuan: string; kode: string | null;
  harga: number; harga_beli?: number | null; stok: number; batas_tipis: number; gambar: string | null;
};
export type Transaksi = {
  id: string; waktu: string; cara: 'tunai' | 'qris' | 'kasbon'; status: 'tunggu' | 'selesai' | 'batal';
  total: number; diterima: number | null; kasir: string; orang_id: string | null; orang: string | null;
  /** Yang menekan "Sudah dicek", selama belum ada kabar uang masuk yang cocok. */ dicek: string | null;
  isi: { barang_id: string; nama: string; jumlah: number; harga: number }[];
  pulsa: { id: string; jenis: JenisPulsa; ket: string; nomor: string | null; harga: number }[];
};
/** saldo kosong: pemilik belum mencatatnya, jadi tidak dihitung dan tidak diingatkan. */
export type Pulsa = {
  saldo: number | null; batas: number | null; sering: { jenis: JenisPulsa; ket: string; harga: number; modal: number }[];
  catatan: { id: string; waktu: string; jumlah: number; sebab: 'isi' | 'koreksi'; kasir: string }[];
};
/** Rincian satu transaksi. qr hanya ada selama menunggu dibayar. uang: ada kiriman uang yang pas tapi belum jelas milik siapa. */
export type TransaksiTunggu = Transaksi & { qr: string | null; uang: boolean };
export type Shift = {
  id: string; kasir: string; dibuka: string; uang_awal: number; tunai: number; kasbon: number; batal: number; keluar: number; qris: number; seharusnya: number;
  daftar_keluar: { id: string; untuk: string; jumlah: number; kasir: string; waktu: string }[];
};
export type Setoran = { id: string; kasir: string; dibuka: string; ditutup: string; seharusnya: number; uang_akhir: number };
export type Pengutang = { id: string; nama: string; wa: string | null; janji: string | null; utang: number };
export type CatatanKasbon = { id: string; waktu: string; jenis: 'belanja' | 'batal' | 'utang' | 'bayar'; jumlah: number; kasir: string };
export type Laporan = {
  omzet: number; transaksi: number; laba: number; /** Barang yang laba-nya belum terhitung. */ tanpa_beli: number;
  /** Bagian dari omzet dan laba di atas yang berasal dari pulsa dan token. */ pulsa: { jumlah: number; omzet: number; laba: number };
  masuk_tunai: number; masuk_qris: number; /** Rentang sebelumnya, sampai jam yang sama. */ dulu_omzet: number; dulu_masuk: number; grafik: { label: string; jumlah: number }[];
  laris: { id: string; nama: string; gambar: string | null; jumlah: number; satuan: string }[]; sepi: { id: string; nama: string; terakhir: string | null }[];
};
export type UangTercatat = { id: string; waktu: string; jumlah: number; transaksi_id: string | null };
export type Notif = { terpasang: boolean; terakhir: string | null };
export type Katalog = { nama: string; satuan: string } | null;
export type Galat = { galat: string; pesan: string };
