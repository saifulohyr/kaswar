import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { rupiah } from '@kaswar/inti';
import type { Aktivasi as Data } from '@kaswar/inti/skema';
import { api, klien } from '../api.ts';
import { pindah } from '../gerak.ts';
import type { IKON } from '../ikon.ts';
import { Argo, Bantu, Ikon, kabari, Kepala, Qr, simpanQr, Tombol, useKerja } from '../komponen.tsx';
import { segarkanStatus } from './Akun.tsx';
import { keluar, tanggal, useWarung } from './Menu.tsx';

const HARGA = 105_000; // yang ditagih tetap dihitung server
/** DOKU mengembalikan pembeli ke /menu/aktivasi?bayar. Layar bayarnya langsung dibuka lagi supaya statusnya dicek. */
const dariDoku = () => new URLSearchParams(location.search).has('bayar');
const gb = (k: string) => `${import.meta.env.BASE_URL}gambar/${k}.webp`;
const DAPAT: [keyof typeof IKON, string, string][] = [
  ['storefront', 'Kasir dan scan barang', 'Kembalian dan stok dihitung sendiri'], ['qr-code', 'QRIS warungmu sendiri', 'Nominalnya terisi otomatis'], ['notebook', 'Kasbon', 'Utang dan janji bayar tidak lupa lagi'],
  ['package', 'Stok dan daftar belanja', 'Yang menipis ketahuan sebelum habis'], ['chart-bar', 'Laporan dan setoran', 'Omzet, laba, dan selisih tiap shift'], ['users', 'Semua kasir, semua HP', 'Jumlahnya tidak dibatasi'],
];

/** Dari Menu, saat warungnya masih terbuka. */
export function Aktivasi() {
  const { data: w } = useWarung(), [bayar, setBayar] = useState(dariDoku);
  if (!w) return <section className="pan" />;
  if (w.aktif && !(bayar && w.bisa_bayar)) return <section className="pan"><div className="a"><Kepala judul="Aktivasi" balik="/menu" /><div className="px"><img className="koin" src={gb('koin')} alt="" /><h2 className="bs siapa">Aktif sampai {tanggal(w.aktif_sampai!)}</h2><p className="s">{w.nama} sudah dibayar. {w.bisa_bayar ? 'Perpanjang sekarang, setahunnya disambung dari tanggal itu.' : 'Perpanjangan dibuka 30 hari sebelum tanggal itu.'}</p>
    {w.dobel && <p className="kot"><b>Pembayaranmu masuk dua kali.</b> Yang kedua bisa kamu minta kembali lewat bantuan Kaswar.</p>}</div></div>
    {(w.dobel || w.bisa_bayar) && <div className="kk">{w.bisa_bayar && <Tombol t={`Perpanjang setahun ${rupiah(HARGA)}`} tekan={() => setBayar(true)} />}{w.dobel && <Bantu t="Minta uangnya kembali" pesan={`Halo Kaswar, pembayaran aktivasi ${w.nama} masuk dua kali. Nomor tagihannya ${w.dobel}.`} />}</div>}</section>;
  const lunas = async () => { await klien.invalidateQueries({ queryKey: ['warung'] }); kabari('Pembayaran diterima. Masa aktifnya bertambah setahun.'); };
  return bayar ? <Bayar tutup={() => setBayar(false)} lunas={lunas} /> : <Penjelasan warung={w.nama} sampai={w.gratis_sampai} tutup={() => pindah('/menu')} bayar={() => setBayar(true)} />;
}

export function Penjelasan({ warung, sampai, tutup, bayar }: { warung: string; sampai?: string | null; tutup: () => void; bayar: () => void }) {
  const tanya = [['Kenapa bayar per tahun?', 'Karena catatan warungmu dijaga di server, bukan di satu HP. HP rusak atau kasir resign, datanya tidak hilang. Di aplikasi yang datanya cuma di HP, catatannya terkunci di HP itu.'],
    ...(sampai ? [['Harus bayar sekarang?', `Tidak harus. Gratis sampai ${new Date(sampai).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}, setelah itu aplikasi terkunci sampai dibayar. Setahunnya dihitung sejak kamu bayar.`]] : []),
    ['Kalau ganti HP?', 'Tidak mulai dari nol. Masuk pakai akun yang sama, semua catatannya ikut.'], ['Kalau setahunnya habis?', 'Perpanjang Rp105.000 untuk setahun lagi. Kalau belum, aplikasi terkunci tapi catatanmu tidak dihapus.'], ['Punya dua warung?', 'Tiap warung Rp105.000 per tahun.']];
  return <section className="pan"><div className="a g pelan">
    <div className="atas lgn"><Kepala judul="Aktivasi" tutup={tutup} /><div className="px"><p className="hd">Data warung aman,<br />ikut ke mana saja</p><img src={gb('koin')} alt="" /><div className="lbl">cuma</div><div className="bs"><Argo n={HARGA} dariNol /></div><p className="bd">Per tahun, untuk {warung} dan semua kasirnya.</p></div></div>
    <div className="px">
      <div className="kartu"><h2 className="kj">Setahun, jatuhnya murah</h2>
      <div className="hrw"><div className="bs"><Argo n={HARGA / 12} /></div><span>per bulan,<br />dibayar setahun</span></div></div>
      <h2 className="jd">Semua ini kebuka</h2>{DAPAT.map(d => <div className="r" key={d[1]}><span className="bl"><Ikon n={d[0]} /></span><div><b>{d[1]}</b>{d[2]}</div></div>)}
      <div className="kot nol"><b>Di luar itu</b>{['Tagihan bulanan', 'Tambah kasir', 'Tambah HP atau laptop'].map(x => <div className="br" key={x}><span>{x}</span><b>Rp0</b></div>)}</div>
      <h2 className="jd">Yang sering ditanya</h2><div className="tny">{tanya.map(([a, b]) => <p key={a}><b>{a}</b>{b}</p>)}</div>
    </div></div><div className="kk"><Tombol t={`Bayar ${rupiah(HARGA)} setahun`} tekan={bayar} /></div></section>;
}

const Pilihan = ({ i, t, k, mati, tekan }: { i: keyof typeof IKON; t: string; k: string; mati: boolean; tekan: () => void }) => (
  <button className="r" disabled={mati} onClick={tekan}><span className="bl"><Ikon n={i} /></span><div><b>{t}</b>{k}</div><Ikon n="caret-right" /></button>
);
const TOKO = ['Alfamart', 'Indomaret'];
const sampaiJam = (w: string) => new Date(w).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export function Bayar({ tutup, lunas }: { tutup: () => void; lunas: () => void }) {
  const cek = useQuery({ queryKey: ['aktivasi'], queryFn: () => api<Data>('GET', '/aktivasi'), refetchInterval: 5000, staleTime: 0, gcTime: 0 });
  // Kosong: ikut tagihan terakhir di server. null: pembeli sedang memilih cara lain.
  const [dibuat, setDibuat] = useState<Data | null>(), [jalan, setJalan] = useState(''), [salah, setSalah] = useState('');
  const d = dibuat === undefined ? cek.data : dibuat, b = d?.bayar, cara = cek.data?.cara ?? [], selesai = useRef(lunas), sudah = !!(cek.data?.lunas || dibuat?.lunas);
  useEffect(() => { selesai.current = lunas; });
  useEffect(() => { if (sudah) selesai.current(); }, [sudah]);
  const pilih = async (cara: string) => {
    setJalan(cara); setSalah('');
    try { const r = await api<Data>('POST', '/aktivasi', { cara }); if (r.tautan) location.href = r.tautan; else setDibuat(r); } catch (e) { setSalah((e as Error).message); }
    setJalan('');
  };
  const tanya = async () => { const r = await cek.refetch(); if (r.error) kabari(r.error.message); else if (!r.data?.lunas) kabari('Uangnya belum masuk. Tunggu sebentar lalu cek lagi.'); };
  const salin = async (nomor: string) => { try { await navigator.clipboard.writeText(nomor); kabari('Nomornya disalin.'); } catch { kabari('Tidak bisa menyalin. Tekan lama nomornya.'); } };
  const cekTombol = <Tombol jenis="sk pol" t={cek.isFetching && !jalan ? 'Mengecek' : 'Sudah bayar, cek'} mati={cek.isFetching} tekan={tanya} />;

  if (b && d.habis && new Date(d.habis) > new Date()) {
    const qr = b.cara === 'QRIS', toko = TOKO.includes(b.cara);
    const langkah = qr ? ['Scan QR ini dari GoPay, DANA, OVO, ShopeePay, atau m-banking.', 'Pakai HP yang sama? Simpan gambarnya, lalu buka dari galeri di aplikasi bayarnya.', `Pastikan jumlahnya ${rupiah(HARGA)}, lalu bayar.`]
      : toko ? [`Datang ke kasir ${b.cara} dan bilang mau bayar tagihan DOKU.`, 'Tunjukkan kode di atas.', 'Bayar di kasir dan simpan struknya.']
      : [`Buka m-banking ${b.cara}, lalu pilih ${b.cara === 'BRI' ? 'BRIVA' : 'Virtual Account'}.`, 'Tempel nomor di atas.', `Pastikan namanya Kaswar dan jumlahnya ${rupiah(HARGA)}, lalu bayar.`];
    return <section className="pan"><div className="a"><Kepala judul={qr ? 'Bayar QRIS' : toko ? `Bayar di ${b.cara}` : `Transfer ${b.cara}`} tutup={() => setDibuat(null)} /><div className="px">
      <div className="s">Bayar pas</div><div className="bs">{rupiah(HARGA)}</div>
      {qr ? <Qr isi={b.kode} label={`QRIS Kaswar ${rupiah(HARGA)}`} /> : <div className="kot va"><span>{toko ? 'Kode bayar' : 'Nomor virtual account'} {b.cara}</span><b>{b.kode.replace(/(.{4})(?=.)/g, '$1 ')}</b></div>}
      <p className="s">Bayar sebelum {sampaiJam(d.habis)}.</p>
      <ol className="lkh">{langkah.map(l => <li key={l}>{l}</li>)}</ol>
      <p className="s">Setelah uangnya masuk, layar ini berubah sendiri.</p>
    </div></div><div className="kk">{qr ? <Tombol t="Simpan gambar QR" tekan={() => simpanQr(b.kode, 'qris-kaswar.png')} /> : <Tombol t={toko ? 'Salin kode' : 'Salin nomor'} tekan={() => salin(b.kode)} />}{cekTombol}</div></section>;
  }

  const baris = (i: keyof typeof IKON, c: string, k: string, t = c) => <Pilihan key={c} i={i} t={t} k={jalan === c ? 'Menyiapkan' : k} mati={!!jalan} tekan={() => pilih(c)} />;
  const bank = cara.filter(c => c !== 'QRIS' && !TOKO.includes(c)), toko = cara.filter(c => TOKO.includes(c));
  return <section className="pan"><div className="a"><Kepala judul="Bayar aktivasi" tutup={tutup} /><div className="px">
    <div className="s">Untuk setahun</div><div className="bs">{rupiah(HARGA)}</div>
    {(salah || cek.error) && <p className="sr mr" role="alert">{salah || cek.error!.message}</p>}
    {!cek.data ? !cek.error && <p className="sr">Menyiapkan pembayaran</p> : cara.length ? <>
      {cara.includes('QRIS') && <><h2 className="jd">Scan QR</h2>{baris('qr-code', 'QRIS', 'GoPay, DANA, OVO, ShopeePay, m-banking')}</>}
      {!!bank.length && <><h2 className="jd">Transfer bank</h2>{bank.map(c => baris('money', c, 'Nomornya langsung muncul di sini'))}</>}
      {!!toko.length && <><h2 className="jd">Bayar tunai</h2>{toko.map(c => baris('storefront', c, 'Tunjukkan kodenya ke kasir'))}</>}
      <h2 className="jd">Tidak ada yang cocok?</h2>{baris('wallet', 'lain', 'Dibuka di halaman DOKU', 'Cara bayar lain')}</>
      : <div className="tny"><p><b>Pilih cara bayarnya di DOKU</b>Kamu dibawa ke halaman DOKU. Ikuti petunjuknya sampai selesai, lalu kamu kembali ke sini.</p><p><b>Halamannya tertutup?</b>Buka lagi dari sini. Tagihannya tetap yang sama, jadi tidak perlu bayar dua kali.</p></div>}
  </div></div><div className="kk">{!cara.length && <Tombol t={jalan ? 'Menyiapkan pembayaran' : salah ? 'Coba lagi' : 'Lanjut bayar'} mati={!cek.data || !!jalan} tekan={() => pilih('lain')} />}{cekTombol}</div></section>;
}

/** Popup setelah masa gratis atau masa aktifnya habis. Hanya tampilannya: penguncian sebenarnya ada di server, jadi menghapusnya tidak membuka apa pun. */
export function Terkunci({ warung, kasir }: { warung: string; kasir: boolean }) {
  const [layar, setLayar] = useState<'kunci' | 'jelas' | 'bayar' | 'aktif'>(() => dariDoku() ? 'bayar' : 'kunci'), [jalan, kerja] = useKerja();
  if (layar === 'aktif') return <main className="ms slm"><div className="bn"><Ikon n="check-circle-fill" />Pembayaran diterima</div><h1>Warungmu aktif setahun</h1><p>Semua kasir langsung bisa jualan lagi.</p><img src={gb('gas')} alt="" /><Tombol t="Mulai jualan" tekan={() => segarkanStatus()} /></main>;
  if (layar !== 'kunci') return <div className="app sempit">{layar === 'jelas' ? <Penjelasan warung={warung} tutup={() => setLayar('kunci')} bayar={() => setLayar('bayar')} /> : <Bayar tutup={() => setLayar('kunci')} lunas={() => setLayar('aktif')} />}</div>;
  const kabar = `Masa pakai Kaswar di ${warung} sudah habis dan aplikasinya terkunci. Cukup bayar Rp105.000 untuk setahun, dari HP mana saja yang dipakai jaga.`;
  return <main className="kci" role="alertdialog" aria-labelledby="kci"><div><img src={gb('gembok')} alt="" />
    {kasir ? <><h1 id="kci">Masa pakainya sudah habis</h1><p>Aplikasi terkunci sampai pemilik mengaktifkannya. Catatan warung tetap aman.</p><a className="tb" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(kabar)}`}>Kabari pemilik</a><Tombol jenis="sk pol" t="Pemilik ada di sini, bayar" tekan={() => setLayar('jelas')} /></>
      : <><h1 id="kci">Setahun, cuma Rp105.000</h1><p>Masa pakai {warung} sudah habis. Bayar untuk setahun, jatuhnya Rp8.750 per bulan. Catatanmu tetap aman.</p><Tombol t="Bayar Rp105.000 setahun" tekan={() => setLayar('bayar')} /><Tombol jenis="sk pol" t="Lihat yang kamu dapat" tekan={() => setLayar('jelas')} /></>}
    <Bantu t="Tanya bantuan Kaswar" jenis="sk pol" /><Tombol jenis="sk pol tipis" t="Keluar" mati={jalan} tekan={() => kerja(keluar)} /></div></main>;
}
