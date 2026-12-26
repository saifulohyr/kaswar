import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { rupiah } from '@kaswar/inti';
import type { Aktivasi as Data } from '@kaswar/inti/skema';
import { api, klien } from '../api.ts';
import { pindah } from '../gerak.ts';
import type { IKON } from '../ikon.ts';
import { Argo, Ikon, kabari, Kepala, Tombol, useKerja } from '../komponen.tsx';
import { segarkanStatus } from './Akun.tsx';
import { keluar, useWarung } from './Menu.tsx';

const HARGA = 105_000; // yang ditagih tetap dihitung server
/** DOKU mengembalikan pembeli ke /menu/aktivasi?bayar. Layar bayarnya langsung dibuka lagi supaya statusnya dicek. */
const dariDoku = () => new URLSearchParams(location.search).has('bayar');
const gb = (k: string) => `${import.meta.env.BASE_URL}gambar/${k}.webp`;
const DAPAT: [keyof typeof IKON, string, string][] = [
  ['storefront', 'Kasir dan scan barang', 'Kembalian dan stok dihitung sendiri'], ['qr-code', 'QRIS warungmu sendiri', 'Nominal terisi, bunyi saat uang masuk'], ['notebook', 'Kasbon', 'Utang dan janji bayar tidak lupa lagi'],
  ['package', 'Stok dan daftar belanja', 'Yang menipis ketahuan sebelum habis'], ['chart-bar', 'Laporan dan setoran', 'Omzet, laba, dan selisih tiap shift'], ['users', 'Semua kasir, semua HP', 'Jumlahnya tidak dibatasi'],
];

/** Dari Menu, saat warungnya masih terbuka. */
export function Aktivasi() {
  const { data: w } = useWarung(), [bayar, setBayar] = useState(dariDoku);
  if (!w) return <section className="pan" />;
  if (w.aktif) return <section className="pan"><div className="a"><Kepala judul="Aktivasi" balik="/menu" /><div className="px"><img className="koin" src={gb('koin')} alt="" /><h2 className="bs siapa">Aktif seumur hidup</h2><p className="s">{w.nama} sudah dibayar. Tidak ada tagihan lagi.</p></div></div></section>;
  const lunas = async () => { await klien.invalidateQueries({ queryKey: ['warung'] }); kabari('Pembayaran diterima. Warungmu aktif seumur hidup.'); };
  return bayar ? <Bayar tutup={() => setBayar(false)} lunas={lunas} /> : <Penjelasan warung={w.nama} sampai={w.gratis_sampai} tutup={() => pindah('/menu')} bayar={() => setBayar(true)} />;
}

export function Penjelasan({ warung, sampai, tutup, bayar }: { warung: string; sampai?: string | null; tutup: () => void; bayar: () => void }) {
  const [th, setTh] = useState(1);
  const tanya = [['Beneran tidak bayar lagi?', 'Benar. Satu warung cukup bayar Rp105.000 satu kali, lalu dipakai seumur hidup.'],
    ...(sampai ? [['Harus bayar sekarang?', `Tidak harus. Gratis sampai ${new Date(sampai).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}, setelah itu aplikasi terkunci sampai dibayar.`]] : []),
    ['Kalau ganti HP?', 'Tetap aktif. Masuk saja pakai akun yang sama.'], ['Punya dua warung?', 'Tiap warung Rp105.000, juga sekali bayar.']];
  return <section className="pan"><div className="a">
    <div className="biru lgn"><Kepala judul="Aktivasi" tutup={tutup} /><div className="px"><p className="hd">Sekali bayar,<br />seumur hidup</p><img src={gb('koin')} alt="" /><small>cuma</small><div className="bs"><Argo n={HARGA} dariNol /></div><p className="kc">Untuk {warung} dan semua kasirnya.</p></div></div>
    <div className="lb px">
      <h2 className="jd">Makin lama dipakai, makin murah</h2>
      <div className="sg trg">{[1, 3, 5].map(t => <button key={t} className={th === t ? 'on' : ''} aria-pressed={th === t} onClick={() => setTh(t)}>{t} tahun</button>)}</div>
      <div className="hrw"><div className="bs"><Argo n={Math.round(HARGA / 365 / th)} /></div><span>sehari, kalau<br />dipakai {th} tahun</span></div>
      <h2 className="jd">Semua ini kebuka</h2>{DAPAT.map(d => <div className="r" key={d[1]}><span className="bl"><Ikon n={d[0]} /></span><div><b>{d[1]}</b>{d[2]}</div></div>)}
      <div className="kot nol"><b>Setelah bayar sekali</b>{['Tagihan bulanan', 'Tambah kasir', 'Tambah HP atau laptop'].map(x => <div className="br" key={x}><span>{x}</span><b>Rp0</b></div>)}</div>
      <h2 className="jd">Yang sering ditanya</h2><div className="tny">{tanya.map(([a, b]) => <p key={a}><b>{a}</b>{b}</p>)}</div>
    </div></div><div className="kk"><Tombol t={`Bayar sekali ${rupiah(HARGA)}`} tekan={bayar} /></div></section>;
}

export function Bayar({ tutup, lunas }: { tutup: () => void; lunas: () => void }) {
  const { data, error, refetch, isFetching } = useQuery({ queryKey: ['aktivasi'], queryFn: () => api<Data>('POST', '/aktivasi'), staleTime: Infinity, gcTime: 0, retry: false });
  const cek = useQuery({ queryKey: ['aktivasi', 'cek'], queryFn: () => api<Data>('GET', '/aktivasi'), enabled: !!data?.tautan, refetchInterval: 5000, gcTime: 0 });
  const selesai = useRef(lunas), sudah = !!(data?.lunas || cek.data?.lunas), habis = !!cek.data && !cek.data.lunas && !cek.data.tautan;
  useEffect(() => { selesai.current = lunas; });
  useEffect(() => { if (sudah) selesai.current(); }, [sudah]);
  return <section className="pan"><div className="a"><Kepala judul="Bayar aktivasi" tutup={tutup} /><div className="px">
    <div className="s">Sekali bayar, seumur hidup</div><div className="bs">{rupiah(HARGA)}</div>
    {error ? <p className="sr">{error.message}</p> : habis ? <p className="sr">Halaman bayarnya sudah lewat waktunya. Belum ada uang yang terpotong.</p>
      : data?.tautan ? <div className="tny"><p><b>Pilih cara bayarnya di DOKU</b>Kamu dibawa ke halaman DOKU. Ikuti petunjuknya sampai selesai, lalu kamu kembali ke sini.</p><p><b>Halamannya tertutup?</b>Buka lagi dari sini. Tagihannya tetap yang sama, jadi tidak perlu bayar dua kali.</p></div> : <p className="sr">Menyiapkan pembayaran</p>}
  </div></div><div className="kk">{error || habis ? <Tombol t="Coba lagi" mati={isFetching} tekan={() => { klien.removeQueries({ queryKey: ['aktivasi', 'cek'] }); void refetch(); }} />
    : <><Tombol t="Lanjut bayar" mati={!data?.tautan} tekan={() => { location.href = data!.tautan!; }} />
      <Tombol jenis="sk pol" t={cek.isFetching ? 'Mengecek' : 'Sudah bayar, cek'} mati={!data?.tautan || cek.isFetching} tekan={async () => { const r = await cek.refetch(); if (r.data && !r.data.lunas) kabari('Uangnya belum masuk. Tunggu sebentar lalu cek lagi.'); }} /></>}</div></section>;
}

/** Popup setelah 30 hari. Hanya tampilannya: penguncian sebenarnya ada di server, jadi menghapusnya tidak membuka apa pun. */
export function Terkunci({ warung, kasir }: { warung: string; kasir: boolean }) {
  const [layar, setLayar] = useState<'kunci' | 'jelas' | 'bayar' | 'aktif'>(() => dariDoku() ? 'bayar' : 'kunci'), [jalan, kerja] = useKerja();
  if (layar === 'aktif') return <main className="ms slm"><div className="bn"><Ikon n="check-circle-fill" />Pembayaran diterima</div><h1>Warungmu aktif seumur hidup</h1><p>Semua kasir langsung bisa jualan lagi.</p><img src={gb('gas')} alt="" /><Tombol t="Mulai jualan" tekan={() => segarkanStatus()} /></main>;
  if (layar !== 'kunci') return <div className="app sempit">{layar === 'jelas' ? <Penjelasan warung={warung} tutup={() => setLayar('kunci')} bayar={() => setLayar('bayar')} /> : <Bayar tutup={() => setLayar('kunci')} lunas={() => setLayar('aktif')} />}</div>;
  const kabar = `Kaswar di ${warung} sudah lewat 30 hari dan terkunci. Cukup bayar Rp105.000 sekali untuk seumur hidup, dari HP mana saja yang dipakai jaga.`;
  return <main className="kci" role="alertdialog" aria-labelledby="kci"><div><img src={gb('gembok')} alt="" />
    {kasir ? <><h1 id="kci">Gratisnya sudah 30 hari</h1><p>Aplikasi terkunci sampai pemilik mengaktifkannya. Catatan warung tetap aman.</p><a className="tb" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(kabar)}`}>Kabari pemilik</a><Tombol jenis="sk pol" t="Pemilik ada di sini, bayar" tekan={() => setLayar('jelas')} /></>
      : <><h1 id="kci">Seumur hidup, cuma Rp105.000</h1><p>Gratis 30 harinya sudah selesai. Bayar sekali untuk {warung}, tidak ada tagihan lagi. Catatanmu tetap aman.</p><Tombol t="Bayar sekali Rp105.000" tekan={() => setLayar('bayar')} /><Tombol jenis="sk pol" t="Lihat yang kamu dapat" tekan={() => setLayar('jelas')} /></>}
    <Tombol jenis="sk pol tipis" t="Keluar" mati={jalan} tekan={() => kerja(keluar)} /></div></main>;
}
