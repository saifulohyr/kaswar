import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Redirect, Route, Router, Switch, useLocation } from 'wouter';
import { klien, useBarang, useStatus } from './api.ts';
import { pindah } from './gerak.ts';
import { keranjang } from './keranjang.ts';
import { Ikon, Kabar, kabari, Tombol } from './komponen.tsx';
import { BarangBaru, UbahBarang } from './layar/Barang.tsx';
import { Bayar, Selesai } from './layar/Bayar.tsx';
import { Jual, Keranjang } from './layar/Jual.tsx';
import { DetailTransaksi, Riwayat } from './layar/Riwayat.tsx';
import { Scan } from './layar/Scan.tsx';
import { Belanja, Stok } from './layar/Stok.tsx';

const gb = (k: string) => `${import.meta.env.BASE_URL}gambar/${k}.webp`;
const mq = matchMedia('(min-width:1000px)');
const useLebar = () => useSyncExternalStore(f => { mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, () => mq.matches);

const MENU = [['/riwayat', 'Riwayat', 'receipt'], ['/jual', 'Jual', 'storefront'], ['/stok', 'Stok', 'package']] as const;
function Menu() {
  const [di] = useLocation();
  return <nav className="nv">{MENU.map(([ke, t, i]) => { const on = di.startsWith(ke); return <button key={ke} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => pindah(ke)}><Ikon n={on ? `${i}-fill` : i} />{t}</button>; })}</nav>;
}

/** HP menampilkan satu layar, laptop dua: daftar di kiri dan rinciannya di kanan. */
function Dua({ kiri, kanan, isi }: { kiri: ReactNode; kanan?: ReactNode; isi?: ReactNode }) {
  const lebar = useLebar();
  if (lebar) return <div className="app dua"><Menu />{kiri}{kanan ?? isi ?? <section className="pan" />}</div>;
  return <div className="app">{kanan ?? kiri}{!kanan && <Menu />}</div>;
}

export function App() {
  const s = useStatus(), terbuka = s.data?.terbuka;
  if (!s.data) return s.error ? <Depan galat={(s.error as { galat?: string }).galat === 'belum_masuk' ? undefined : s.error.message} /> : <div className="ms" />;
  return <>{terbuka ? <Isi /> : <Terkunci warung={s.data.warung} pemilik={s.data.peran === 'pemilik'} />}<Kabar /></>;
}

function Isi() {
  const { data, error } = useBarang();
  useEffect(() => { if (data) keranjang.buang(new Set(data.map(b => b.id))); }, [data]);
  if (!data) return error ? <Depan galat={error.message} /> : <div className="ms" />;
  const jual = (x: ReactNode) => <Dua kiri={<Jual />} kanan={x} isi={<Keranjang lebar />} />, stok = (x: ReactNode) => <Dua kiri={<Stok />} kanan={x} isi={<Belanja />} />;
  return <Router base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Switch>
    <Route path="/jual">{jual(null)}</Route>
    <Route path="/jual/scan">{jual(<Scan key="jual" mode="jual" />)}</Route>
    <Route path="/jual/keranjang">{jual(<Keranjang />)}</Route>
    <Route path="/jual/bayar">{jual(<Bayar />)}</Route>
    <Route path="/jual/selesai">{jual(<Selesai />)}</Route>
    <Route path="/stok">{stok(null)}</Route>
    <Route path="/stok/scan">{stok(<Scan key="stok" mode="stok" />)}</Route>
    <Route path="/stok/belanja">{stok(<Belanja />)}</Route>
    <Route path="/stok/baru">{stok(<BarangBaru />)}</Route>
    <Route path="/stok/:id">{p => stok(<UbahBarang key={p.id} id={p.id} />)}</Route>
    <Route path="/riwayat"><Dua kiri={<Riwayat />} /></Route>
    <Route path="/riwayat/:id">{p => <Dua kiri={<Riwayat />} kanan={<DetailTransaksi key={p.id} id={p.id} />} />}</Route>
    <Route><Redirect to="/jual" replace /></Route>
  </Switch></Router>;
}

function Depan({ galat }: { galat?: string }) {
  return <main className="ms tengah"><img src={gb('gas')} alt="" /><h1>{galat ?? 'HP ini belum terhubung ke warung'}</h1>
    {galat ? <Tombol t="Coba lagi" tekan={() => klien.refetchQueries()} /> : <p>Buka tautan masuk yang diberikan pemilik warung.</p>}</main>;
}

// Hanya tampilannya. Penguncian sebenarnya ada di server, jadi menghapus popup ini tidak membuka apa pun.
function Terkunci({ warung, pemilik }: { warung: string; pemilik: boolean }) {
  return <main className="kci" role="alertdialog" aria-labelledby="kci"><div><img src={gb('gembok')} alt="" /><h1 id="kci">Gratisnya sudah 30 hari</h1>
    <p>Bayar sekali untuk {warung}, dipakai selamanya. Catatanmu tetap aman.</p>
    {pemilik ? <Tombol t="Bayar Rp99.000" tekan={() => kabari('Pembayaran belum tersedia di versi uji.')} /> : <p><b>Minta pemilik warung mengaktifkannya.</b></p>}</div></main>;
}
