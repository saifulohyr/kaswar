import { useSyncExternalStore } from 'react';
import { idBaru } from '@kaswar/inti';
import type { Jual, StokMasuk, Transaksi } from '@kaswar/inti/skema';

// Isian yang belum selesai disimpan di HP, jadi tidak hilang kalau aplikasinya tertutup.
type Isi = {
  isi: Record<string, number>;
  pulsa: Jual['pulsa'];
  /** Id barang atau pulsa, menurut urutan masuknya. */
  ketuk: string[];
  /** Sedang dikirim, atau jawabannya tidak sampai. Isi dan id-nya dikunci supaya kiriman ulang tidak tercatat dua kali. */
  kirim?: Jual;
  masuk: { id: string; barang_id: string; jumlah: number }[];
  kirimStok?: StokMasuk;
  terakhir?: Transaksi;
};
const KUNCI = 'kaswar.belanja';
const kosong = (): Isi => ({ isi: {}, pulsa: [], ketuk: [], masuk: [] });
const baca = (): Isi => {
  try {
    const s: Isi = { ...kosong(), ...JSON.parse(localStorage.getItem(KUNCI) ?? '{}') };
    for (const t of [s.kirim, s.terakhir]) if (t) t.pulsa ??= []; // disimpan versi yang belum mengenal pulsa
    return s;
  } catch { return kosong(); }
};
let kini = baca();
const pendengar = new Set<() => void>();
// Dua tab di laptop memakai keranjang yang sama.
addEventListener('storage', e => { if (e.key === KUNCI) { kini = baca(); pendengar.forEach(f => f()); } });

const ubah = (x: Partial<Isi>) => {
  kini = { ...kini, ...x };
  try { localStorage.setItem(KUNCI, JSON.stringify(kini)); } catch { /* penyimpanan penuh: tetap jalan di memori */ }
  pendengar.forEach(f => f());
};
export const useKeranjang = () => useSyncExternalStore(f => (pendengar.add(f), () => pendengar.delete(f)), () => kini);

const bulat = (n: number) => Math.round(n * 1000) / 1000;
const setel = (barang: string, jumlah: number, ketuk = kini.ketuk) => {
  if (kini.kirim) return;
  const isi = { ...kini.isi };
  if (jumlah > 0) isi[barang] = Math.min(10_000, bulat(jumlah)); else delete isi[barang];
  ubah({ isi, ketuk });
};
export const keranjang = {
  tambah: (b: string, n = 1) => setel(b, (kini.isi[b] ?? 0) + n, n > 0 ? [...kini.ketuk, b].slice(-50) : kini.ketuk),
  setel: (b: string, n: number) => setel(b, n),
  tambahPulsa: (p: Jual['pulsa'][number]) => { if (!kini.kirim) ubah({ pulsa: [...kini.pulsa, p], ketuk: [...kini.ketuk, p.id].slice(-50) }); },
  hapusPulsa: (id: string) => { if (!kini.kirim) ubah({ pulsa: kini.pulsa.filter(p => p.id !== id), ketuk: kini.ketuk.filter(k => k !== id) }); },
  batalKetuk: () => { const b = kini.ketuk.at(-1) ?? Object.keys(kini.isi).at(-1) ?? kini.pulsa.at(-1)?.id; if (b && kini.pulsa.some(p => p.id === b)) keranjang.hapusPulsa(b); else if (b) setel(b, (kini.isi[b] ?? 0) - 1, kini.ketuk.slice(0, -1)); },
  kosongkan: () => { if (!kini.kirim) keranjang.selesai(); },
  selesai: (terakhir?: Transaksi) => ubah({ isi: {}, pulsa: [], ketuk: [], kirim: undefined, terakhir }),
  tandaiKirim: (kirim?: Jual) => ubah({ kirim }),
  buang: (ada: Set<string>) => {
    const lepas = (id: string) => !ada.has(id);
    if (!kini.kirim && Object.keys(kini.isi).some(lepas)) ubah({ isi: Object.fromEntries(Object.entries(kini.isi).filter(([b]) => ada.has(b))) });
    if (!kini.kirimStok && kini.masuk.some(m => lepas(m.barang_id))) ubah({ masuk: kini.masuk.filter(m => ada.has(m.barang_id)) });
  },
};
export const stokMasuk = {
  tambah: (barang_id: string) => {
    if (kini.kirimStok) return;
    const m = kini.masuk.find(m => m.barang_id === barang_id);
    ubah({ masuk: [{ id: m?.id ?? idBaru(), barang_id, jumlah: bulat((m?.jumlah ?? 0) + 1) }, ...kini.masuk.filter(x => x !== m)] });
  },
  setel: (barang_id: string, jumlah: number) => { if (!kini.kirimStok) ubah({ masuk: kini.masuk.flatMap(m => (m.barang_id !== barang_id ? [m] : jumlah > 0 ? [{ ...m, jumlah: Math.min(10_000, bulat(jumlah)) }] : [])) }); },
  tandaiKirim: (kirimStok?: StokMasuk) => ubah({ kirimStok }),
  selesai: () => ubah({ masuk: [], kirimStok: undefined }),
};
