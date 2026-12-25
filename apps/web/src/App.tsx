import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Redirect, Route, Router, Switch, useLocation } from 'wouter';
import { klien, useBarang, useStatus } from './api.ts';
import { pindah } from './gerak.ts';
import { keranjang } from './keranjang.ts';
import { Ikon, Kabar, Tombol } from './komponen.tsx';
import { BelumMasuk, Pesan, SiapaJaga } from './layar/Akun.tsx';
import { Aktivasi, Terkunci } from './layar/Aktivasi.tsx';
import { BarangBaru, UbahBarang } from './layar/Barang.tsx';
import { Bayar, Selesai } from './layar/Bayar.tsx';
import { Jual, Keranjang } from './layar/Jual.tsx';
import { Kasir, KasirBaru, Menu, UbahKasir, Warung } from './layar/Menu.tsx';
import { DetailTransaksi, Riwayat } from './layar/Riwayat.tsx';
import { Scan } from './layar/Scan.tsx';
import { Belanja, Stok } from './layar/Stok.tsx';

const mq = matchMedia('(min-width:1000px)');
const useLebar = () => useSyncExternalStore(f => { mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, () => mq.matches);

const TAB = [['/riwayat', 'Riwayat', 'receipt'], ['/jual', 'Jual', 'storefront'], ['/stok', 'Stok', 'package'], ['/menu', 'Menu', 'list']] as const;
function Navigasi() {
  const [di] = useLocation();
  return <nav className="nv">{TAB.map(([ke, t, i]) => { const on = di.startsWith(ke); return <button key={ke} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => pindah(ke)}><Ikon n={on ? `${i}-fill` : i} />{t}</button>; })}</nav>;
}

/** HP menampilkan satu layar, laptop dua: daftar di kiri dan rinciannya di kanan. */
function Dua({ kiri, kanan, isi }: { kiri: ReactNode; kanan?: ReactNode; isi?: ReactNode }) {
  const lebar = useLebar();
  if (lebar) return <div className="app dua"><Navigasi />{kiri}{kanan ?? isi ?? <section className="pan" />}</div>;
  return <div className="app">{kanan ?? kiri}{!kanan && <Navigasi />}</div>;
}

export function App() {
  const s = useStatus(), terbuka = s.data?.terbuka;
  const belum = (s.error as { galat?: string } | null)?.galat === 'belum_masuk';
  return <>{belum ? <BelumMasuk /> : !s.data ? (s.error ? <Putus galat={s.error.message} /> : <div className="ms" />)
    : !terbuka ? <Terkunci warung={s.data.warung} kasir={s.data.peran === 'kasir'} /> : s.data.peran ? <Isi key={s.data.orang} pemilik={s.data.peran === 'pemilik'} /> : <SiapaJaga warung={s.data.warung} />}<Kabar /></>;
}

const Putus = ({ galat }: { galat: string }) => <Pesan judul={galat}><Tombol t="Coba lagi" tekan={() => klien.refetchQueries()} /></Pesan>;

function Isi({ pemilik }: { pemilik: boolean }) {
  const { data, error } = useBarang();
  useEffect(() => { if (data) keranjang.buang(new Set(data.map(b => b.id))); }, [data]);
  if (!data) return error ? <Putus galat={error.message} /> : <div className="ms" />;
  const jual = (x: ReactNode) => <Dua kiri={<Jual />} kanan={x} isi={<Keranjang lebar />} />, stok = (x: ReactNode) => <Dua kiri={<Stok />} kanan={x} isi={<Belanja />} />;
  const menu = (x: ReactNode) => (pemilik ? <Dua kiri={<Menu />} kanan={x} /> : <Redirect to="/menu" replace />);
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
    <Route path="/menu"><Dua kiri={<Menu />} /></Route>
    <Route path="/menu/kasir">{menu(<Kasir />)}</Route>
    <Route path="/menu/kasir/baru">{menu(<KasirBaru />)}</Route>
    <Route path="/menu/kasir/:id">{p => menu(<UbahKasir key={p.id} id={p.id} />)}</Route>
    <Route path="/menu/warung">{menu(<Warung />)}</Route>
    <Route path="/menu/aktivasi">{menu(<Aktivasi />)}</Route>
    <Route><Redirect to="/jual" replace /></Route>
  </Switch></Router>;
}
