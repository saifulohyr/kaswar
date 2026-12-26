import { QueryClient, useQuery } from '@tanstack/react-query';
import type { Barang, Galat, Pengutang, Pulsa, Shift, Status, Transaksi } from '@kaswar/inti/skema';

export class GalatApi extends Error {
  galat: string;
  /** Benar kalau tidak diketahui apakah server sempat mencatat. Kirim ulang dengan id yang sama. */
  ragu: boolean;
  constructor(galat: string, pesan: string, ragu = false) { super(pesan); this.galat = galat; this.ragu = ragu; }
}

export async function api<T>(method: string, path: string, isi?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch('/api' + path, {
      method, signal: AbortSignal.timeout(20_000),
      headers: isi === undefined || isi instanceof Blob ? {} : { 'Content-Type': 'application/json' },
      body: isi === undefined ? undefined : isi instanceof Blob ? isi : JSON.stringify(isi),
    });
    if (r.status === 204) return undefined as T;
    if (r.ok) return await r.json();
  } catch { throw new GalatApi('putus', 'Internet terputus. Coba lagi.', true); }
  const g: Galat = await r.json().catch(() => ({ galat: 'server', pesan: 'Server sedang bermasalah. Coba lagi sebentar.' }));
  if (path !== '/status' && ['terkunci', 'belum_masuk', 'belum_pin'].includes(g.galat)) void klien.invalidateQueries({ queryKey: ['status'] });
  throw new GalatApi(g.galat, g.pesan, r.status >= 500);
}

export const klien = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, networkMode: 'always', retry: (n, e) => n < 2 && e instanceof GalatApi && e.ragu } },
});
export const useStatus = () => useQuery({ queryKey: ['status'], queryFn: () => api<Status>('GET', '/status'), refetchInterval: 60_000 });
export const useBarang = () => useQuery({ queryKey: ['barang'], queryFn: () => api<Barang[]>('GET', '/barang') });
export const useRiwayat = () => useQuery({ queryKey: ['transaksi'], queryFn: () => api<Transaksi[]>('GET', '/transaksi') });
export const useShift = () => useQuery({ queryKey: ['shift'], queryFn: () => api<Shift | null>('GET', '/shift'), refetchInterval: 60_000 });
export const useKasbon = () => useQuery({ queryKey: ['kasbon'], queryFn: () => api<Pengutang[]>('GET', '/kasbon') });
export const usePulsa = () => useQuery({ queryKey: ['pulsa'], queryFn: () => api<Pulsa>('GET', '/pulsa') });
/** Setelah ada yang dicatat. Satu belanja bisa mengubah stok, laci, kasbon, dan laporan sekaligus. */
export const segarkan = () => Promise.all(['barang', 'transaksi', 'shift', 'kasbon', 'pulsa', 'laporan', 'setoran', 'uang-masuk'].map(k => klien.invalidateQueries({ queryKey: [k] })));
