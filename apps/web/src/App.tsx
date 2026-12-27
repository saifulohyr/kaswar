import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Redirect, Route, Router, Switch, useLocation } from 'wouter';
import { klien, useBarang, useShift, useStatus } from './api.ts';
import { pindah } from './gerak.ts';
import { keranjang } from './keranjang.ts';
import { Ikon, Kabar, Tombol } from './komponen.tsx';
import { BelumMasuk, Pesan, SiapaJaga } from './layar/Akun.tsx';
import { Aktivasi, Terkunci } from './layar/Aktivasi.tsx';
import { Bantuan, Pasang, Printer, Qris } from './layar/Atur.tsx';
import { BarangBaru, UbahBarang } from './layar/Barang.tsx';
import { Bayar, Selesai } from './layar/Bayar.tsx';
import { Jual, Keranjang } from './layar/Jual.tsx';
import { BayarKasbon, Kasbon, Orang, OrangBaru, UbahOrang } from './layar/Kasbon.tsx';
import { Kasir, KasirBaru, Menu, UbahKasir, Warung } from './layar/Menu.tsx';
import { JualPulsa, SaldoPulsa } from './layar/Pulsa.tsx';
import { DetailTransaksi, Riwayat } from './layar/Riwayat.tsx';
import { Scan } from './layar/Scan.tsx';
import { Belanja, Label, Stok } from './layar/Stok.tsx';
import { Beranda, BukaShift, KasKeluar, Laporan, LayarShift, Setoran } from './layar/Uang.tsx';
import { pasangSuasana } from './suasana.ts';

const mq = matchMedia('(min-width:1000px)');
const useLebar = () => useSyncExternalStore(f => { mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, () => mq.matches);

const TAB = [['/beranda', 'Beranda', 'house'], ['/kasbon', 'Kasbon', 'notebook'], ['/jual', 'Jual', 'basket'], ['/stok', 'Stok', 'package'], ['/menu', 'Menu', 'list']] as const;
/** Di HP Jual ada di tengah, dekat jempol. Di laptop tepat di bawah Beranda. */
const TAB_LAPTOP = [TAB[0], TAB[2], TAB[1], TAB[3], TAB[4]];
function Navigasi({ lebar }: { lebar?: boolean }) {
  const [di] = useLocation(), kini = TAB.find(([ke]) => di.startsWith(ke))?.[0] ?? '/beranda';
  return <nav className="nv">{lebar && <Logo />}{(lebar ? TAB_LAPTOP : TAB).map(([ke, t, i]) => { const on = ke === kini; return <button key={ke} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => pindah(ke)}><Ikon n={on ? `${i}-fill` : i} />{t}</button>; })}</nav>;
}

const Logo = () => <img className="lgo" src={`${import.meta.env.BASE_URL}logo.svg`} alt="Kaswar" />;

/** HP menampilkan satu layar, laptop dua: daftar di kiri dan rinciannya di kanan. */
function Dua({ kiri, kanan, isi, menu }: { kiri: ReactNode; kanan?: ReactNode; isi?: ReactNode; menu?: boolean }) {
  const lebar = useLebar();
  if (lebar) return <div className="app dua"><Navigasi lebar />{kiri}{kanan ?? isi ?? <section className="pan" />}</div>;
  return <div className="app">{kanan ?? kiri}{(!kanan || menu) && <Navigasi />}</div>;
}

export function App() {
  const s = useStatus(), terbuka = s.data?.terbuka;
  useLocation(); // supaya warna bilah atas ikut diperiksa tiap pindah layar
  useEffect(pasangSuasana);
  useEffect(() => { const w = setInterval(pasangSuasana, 60_000); return () => clearInterval(w); }, []);
  const belum = (s.error as { galat?: string } | null)?.galat === 'belum_masuk';
  return <>{belum ? <BelumMasuk /> : !s.data ? (s.error ? <Putus galat={s.error.message} /> : <Memuat />)
    : !terbuka ? <Terkunci warung={s.data.warung} kasir={s.data.peran === 'kasir'} /> : s.data.peran ? <Isi key={s.data.orang} pemilik={s.data.peran === 'pemilik'} /> : <SiapaJaga warung={s.data.warung} />}<Kabar /></>;
}

/** Bentuknya sama dengan layar yang akan muncul, supaya refresh tidak berkedip. */
const Memuat = () => {
  const lebar = useLebar(), [di] = useLocation();
  return <div className={'app' + (lebar ? ' dua' : '')}>{lebar && <nav className="nv"><Logo /></nav>}<section className="pan">{/\/(beranda)?$/.test(di) && <div className="a g" />}</section>{lebar ? <section className="pan" /> : <nav className="nv" />}</div>;
};
const Putus = ({ galat }: { galat: string }) => <Pesan judul={galat}><Tombol t="Coba lagi" tekan={() => klien.refetchQueries()} /></Pesan>;

function Isi({ pemilik }: { pemilik: boolean }) {
  const { data, error } = useBarang(), { data: shift } = useShift();
  useEffect(() => { if (data) keranjang.buang(new Set(data.map(b => b.id))); }, [data]);
  if (!data) return error ? <Putus galat={error.message} /> : <Memuat />;
  const jual = (x: ReactNode) => (shift === null && !x) ? <Dua kiri={<BukaShift />} /> : <Dua kiri={<Jual />} kanan={x} isi={<Keranjang lebar />} />, stok = (x: ReactNode) => <Dua kiri={<Stok />} kanan={x} isi={<Belanja />} />;
  const beranda = (x: ReactNode, menu = false) => <Dua menu={menu} kiri={<Beranda />} kanan={x} isi={pemilik ? <Laporan /> : <LayarShift />} />, kasbon = (x: ReactNode) => <Dua kiri={<Kasbon />} kanan={x} isi={<OrangBaru />} />;
  const menu = (x: ReactNode) => (pemilik ? <Dua kiri={<Menu />} kanan={x} /> : <Redirect to="/menu" replace />);
  return <Router base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Switch>
    <Route path="/jual">{jual(null)}</Route>
    <Route path="/jual/scan">{jual(<Scan key="jual" mode="jual" />)}</Route>
    <Route path="/jual/keranjang">{jual(<Keranjang />)}</Route>
    <Route path="/jual/pulsa">{jual(<JualPulsa />)}</Route>
    <Route path="/jual/saldo">{jual(<SaldoPulsa />)}</Route>
    <Route path="/jual/bayar">{jual(<Bayar />)}</Route>
    <Route path="/jual/selesai">{jual(<Selesai />)}</Route>
    <Route path="/stok">{stok(null)}</Route>
    <Route path="/stok/scan">{stok(<Scan key="stok" mode="stok" />)}</Route>
    <Route path="/stok/belanja">{stok(<Belanja />)}</Route>
    <Route path="/stok/label">{stok(<Label />)}</Route>
    <Route path="/stok/baru">{stok(<BarangBaru />)}</Route>
    <Route path="/stok/:id">{p => stok(<UbahBarang key={p.id} id={p.id} />)}</Route>
    <Route path="/beranda">{beranda(null)}</Route>
    <Route path="/shift">{beranda(<LayarShift />)}</Route>
    <Route path="/kas-keluar">{beranda(<KasKeluar />)}</Route>
    <Route path="/laporan">{pemilik ? beranda(<Laporan />, true) : <Redirect to="/beranda" replace />}</Route>
    <Route path="/laporan/setoran">{pemilik ? beranda(<Setoran />) : <Redirect to="/beranda" replace />}</Route>
    <Route path="/kasbon">{kasbon(null)}</Route>
    <Route path="/kasbon/baru">{kasbon(<OrangBaru />)}</Route>
    <Route path="/kasbon/:id">{p => kasbon(<Orang key={p.id} id={p.id} />)}</Route>
    <Route path="/kasbon/:id/ubah">{p => kasbon(<UbahOrang key={p.id} id={p.id} />)}</Route>
    <Route path="/kasbon/:id/bayar">{p => kasbon(<BayarKasbon key={p.id} id={p.id} />)}</Route>
    <Route path="/riwayat"><Dua kiri={<Riwayat />} /></Route>
    <Route path="/riwayat/:id">{p => <Dua kiri={<Riwayat />} kanan={<DetailTransaksi key={p.id} id={p.id} />} />}</Route>
    <Route path="/menu"><Dua kiri={<Menu />} isi={<Bantuan />} /></Route>
    <Route path="/menu/kasir">{menu(<Kasir />)}</Route>
    <Route path="/menu/kasir/baru">{menu(<KasirBaru />)}</Route>
    <Route path="/menu/kasir/:id">{p => menu(<UbahKasir key={p.id} id={p.id} />)}</Route>
    <Route path="/menu/warung">{menu(<Warung />)}</Route>
    <Route path="/menu/qris">{menu(<Qris />)}</Route>
    <Route path="/menu/printer"><Dua kiri={<Menu />} kanan={<Printer />} /></Route>
    <Route path="/menu/pasang"><Dua kiri={<Menu />} kanan={<Pasang />} /></Route>
    <Route path="/menu/bantuan"><Dua kiri={<Menu />} kanan={<Bantuan />} /></Route>
    <Route path="/menu/aktivasi">{menu(<Aktivasi />)}</Route>
    <Route><Redirect to="/beranda" replace /></Route>
  </Switch></Router>;
}
