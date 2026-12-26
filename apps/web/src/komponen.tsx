import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { angka, bacaJumlah, kodeBaku, pecahan, rupiah } from '@kaswar/inti';
import type { Barang } from '@kaswar/inti/skema';
import { ALAMAT } from '@kaswar/inti/struk';
import { encode } from 'uqr';
import { useGambar } from './gambar.ts';
import { pindah } from './gerak.ts';
import { IKON } from './ikon.ts';

export const Ikon = ({ n }: { n: keyof typeof IKON }) => <svg className="ic" viewBox="0 0 256 256" aria-hidden="true"><path d={IKON[n]} /></svg>;
export const Gambar = ({ b }: { b: { id?: string; nama: string; gambar: string | null } }) => <img src={useGambar(b)} alt="" draggable={false} />;

/** Angka uang yang berputar seperti argo. */
export function Argo({ n, dariNol }: { n: number; dariNol?: boolean }) {
  const [tampil, setTampil] = useState(dariNol ? 0 : n);
  useEffect(() => { const f = requestAnimationFrame(() => setTampil(n)); return () => cancelAnimationFrame(f); }, [n]);
  const teks = rupiah(n), geser = String(Math.abs(tampil)).padStart(teks.replace(/\D/g, '').length, '0').split('');
  const huruf = [...teks];
  return <span className={dariNol ? 'argo lama' : 'argo'}><span className="baca">{teks}</span><span aria-hidden="true">{huruf.map((c, i) => {
    if (!/\d/.test(c)) return <span key={i - huruf.length}>{c}</span>;
    const urut = huruf.slice(0, i).filter(x => /\d/.test(x)).length;
    return <span className="tk" key={i - huruf.length}><span>{c}</span><i style={{ transform: `translateY(${-Number(geser.at(urut - geser.length)) * 10}%)`, transitionDelay: dariNol ? `${urut * 90}ms` : undefined }}>
      {[...'0123456789'].map(d => <b key={d}>{d}</b>)}</i></span>;
  })}</span></span>;
}

export const Kepala = ({ judul, balik, tutup, children }: { judul: string; balik?: string; tutup?: () => void; children?: ReactNode }) => (
  <div className="at">{(balik !== undefined || tutup) && <button type="button" className="bl" onClick={() => (tutup ? tutup() : pindah(balik!))} aria-label="Kembali"><Ikon n="arrow-left" /></button>}<h1>{judul}</h1>{children}</div>
);
export const Tombol = ({ t, tekan, mati, jenis = 'tb' }: { t: ReactNode; tekan?: () => void; mati?: boolean; jenis?: string }) => (
  <button className={jenis} onClick={tekan} disabled={mati} type={tekan ? 'button' : 'submit'}>{t}</button>
);
/** Tombol ke WhatsApp Kaswar. Tidak tampil kalau nomornya belum dipasang saat membangun aplikasi. */
export const Bantu = ({ t = 'Tanya lewat WhatsApp', pesan = 'Halo Kaswar, saya butuh bantuan.', jenis = 'tb' }: { t?: string; pesan?: string; jenis?: string }) => (
  import.meta.env.VITE_WA_BANTUAN ? <a className={jenis} target="_blank" rel="noreferrer" href={`https://wa.me/${import.meta.env.VITE_WA_BANTUAN}?text=${encodeURIComponent(pesan)}`}>{t}</a> : null
);
/** Menjalankan satu pekerjaan ke server. Kesalahannya langsung dikabarkan. */
export function useKerja() {
  const [jalan, setJalan] = useState(false);
  const kerja = async (f: () => Promise<unknown>) => { setJalan(true); try { await f(); } catch (e) { kabari((e as Error).message); } setJalan(false); };
  return [jalan, kerja] as const;
}
export function Qr({ isi, label }: { isi: string; label: string }) {
  const { data, size } = encode(isi, { ecc: 'M', border: 2 });
  return <div className="qr"><svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges"><path fill="#111" d={data.map((b, j) => b.map((h, i) => (h ? `M${i} ${j}h1v1h-1z` : '')).join('')).join('')} /></svg></div>;
}
/** QR sebagai gambar, untuk dibuka dari galeri di aplikasi bayar pada HP yang sama. */
export function simpanQr(isi: string, nama: string) {
  const { data, size } = encode(isi, { ecc: 'M', border: 4 }), k = document.createElement('canvas'), g = k.getContext('2d')!;
  k.width = k.height = size * 12;
  g.fillStyle = '#fff'; g.fillRect(0, 0, k.width, k.height); g.fillStyle = '#111';
  data.forEach((b, j) => b.forEach((h, i) => { if (h) g.fillRect(i * 12, j * 12, 12, 12); }));
  const a = document.createElement('a');
  a.href = k.toDataURL('image/png'); a.download = nama; a.click();
}
export const jam = (w: string) => {
  const d = new Date(w), j = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? j : `${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}, ${j}`;
};
const WARNA_UANG: Record<number, string> = { 100_000: '#d9443f', 50_000: '#3f74b8', 20_000: '#3f9a5b', 10_000: '#7d5aa6', 5_000: '#b57a3c', 2_000: '#8c8f94', 1_000: '#a3a84a' };
/** Gambar kecil berwarna seperti uang aslinya. Rp500 ke bawah berupa keping. */
export const rupaUang = (uang: number) => ({ className: uang < 1000 ? 'lbr kpg' : 'lbr', style: { '--u': WARNA_UANG[uang] ?? '#9a9a96' } as CSSProperties });
export const Pecahan = ({ n }: { n: number }) => <div className="lm">{pecahan(n).map(({ uang, jumlah }) => <span key={uang} {...rupaUang(uang)}>{jumlah} {uang < 1000 ? `keping ${uang}` : `lembar ${uang / 1000}rb`}</span>)}</div>;

/** Struk untuk dilihat dan dicetak lewat browser. Bawahnya sama dengan yang keluar dari printer. */
export const Struk = ({ isi, lihat }: { isi: string[]; lihat?: boolean }) => <div className={lihat ? 'struk lihat' : 'struk'}><pre>{isi.join('\n')}</pre><p>Struk ini dibuat pakai<img src={`${import.meta.env.BASE_URL}logo-struk.svg`} alt="Kaswar" />{ALAMAT}</p></div>;

/** Kotak uang yang memberi titik sendiri saat diketik. */
export const IsiUang = ({ label, n, ubah, contoh = 'Rp' }: { label: string; n: number | undefined; ubah: (n: number | undefined) => void; contoh?: string }) => (
  <label>{label}<input inputMode="numeric" value={n === undefined ? '' : angka(n)} placeholder={contoh} onChange={e => { const s = e.target.value.replace(/\D/g, '').slice(0, 8); ubah(s ? Number(s) : undefined); }} /></label>
);
export const Keterangan = ({ children }: { children: ReactNode }) => <p className="sr">{children}</p>;

export const Cari = ({ isi, ubah, scan, contoh = 'Cari barang' }: { isi: string; ubah: (s: string) => void; scan: string; contoh?: string }) => (
  <div className="cr"><Ikon n="magnifying-glass" /><input value={isi} onChange={e => ubah(e.target.value)} placeholder={contoh} aria-label="Cari barang" enterKeyHint="search" />
    <button onClick={() => pindah(scan)} aria-label="Scan barcode"><Ikon n="barcode" /></button></div>
);
export const cocok = (b: Barang, cari: string) => cari.toLowerCase().trim().split(/\s+/).every(k => b.nama.toLowerCase().includes(k)) || b.kode === cari.trim();
export const tanda = (b: Barang) => (b.stok <= 0 ? 'Habis' : b.stok <= b.batas_tipis ? 'Menipis' : '');

/** Kotak jumlah yang boleh diketik, termasuk 1,5. Baru dipakai setelah selesai mengetik. */
export function Jumlah({ n, ubah, label }: { n: number; ubah: (n: number) => void; label: string }) {
  const [ketik, setKetik] = useState<string>();
  const selesai = () => { const v = bacaJumlah(ketik ?? ''); if (!Number.isNaN(v)) ubah(v); setKetik(undefined); };
  return <input className="jml" inputMode="decimal" aria-label={label} value={ketik ?? angka(n).replace(/\./g, '')} onFocus={e => e.target.select()}
    onChange={e => setKetik(e.target.value)} onBlur={() => ketik !== undefined && selesai()} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />;
}

let kabar = '', waktu = 0;
const dengar = new Set<() => void>();
export const kabari = (t: string) => {
  kabar = t; dengar.forEach(f => f());
  clearTimeout(waktu); waktu = window.setTimeout(() => { kabar = ''; dengar.forEach(f => f()); }, 3200);
};
export const Kabar = () => { const t = useSyncExternalStore(f => (dengar.add(f), () => dengar.delete(f)), () => kabar); return <div className="tst" role="status" hidden={!t}>{t}</div>; };

// Di laptop dua layar tampil bersamaan. Hanya yang dibuka terakhir yang menerima hasil scan.
const penerima: { current: (kode: string) => void }[] = [];
let ketikan = '', ketukAkhir = 0, semula: [HTMLInputElement, string] | undefined;
/** Alat scan USB/Bluetooth mengetik kodenya sangat cepat lalu menekan Enter. */
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.timeStamp - ketukAkhir > 100 || !ketikan) { ketikan = ''; semula = e.target instanceof HTMLInputElement ? [e.target, e.target.value] : undefined; }
  ketukAkhir = e.timeStamp;
  if (e.key.length === 1) { ketikan += e.key; return; }
  if (e.key !== 'Enter' || ketikan.length < 6 || !penerima.length) return;
  e.preventDefault(); e.stopPropagation();
  const kode = kodeBaku(ketikan);
  ketikan = '';
  // Kodenya sempat terketik di kotak yang aktif, jadi isi kotak itu dikembalikan dulu.
  if (semula) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(...semula);
    semula[0].dispatchEvent(new Event('input', { bubbles: true }));
    semula[0].blur();
  }
  penerima.at(-1)!.current(kode);
}, true);
export function useAlatScan(terima: (kode: string) => void) {
  const simpan = useRef(terima);
  useEffect(() => { simpan.current = terima; });
  useEffect(() => { penerima.push(simpan); return () => { penerima.splice(penerima.indexOf(simpan), 1); }; }, []);
}
