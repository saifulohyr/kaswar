import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Orang, Tunggu } from '@kaswar/inti/skema';
import { api, klien } from '../api.ts';
import { Ikon, kabari, Kepala, Keterangan, Qr, Tombol, useKerja } from '../komponen.tsx';

const gb = (k: string) => `${import.meta.env.BASE_URL}gambar/${k}.webp`;
export const inisial = (n: string) => n.replace(/^(Bu|Pak|Mas|Mbak|Bang) /i, '')[0]?.toUpperCase();
export const segarkanStatus = () => klien.invalidateQueries({ queryKey: ['status'] });
const Halaman = ({ children }: { children: ReactNode }) => <div className="app sempit">{children}</div>;

/** HP ini belum tersambung ke warung mana pun. Keadaannya disimpan server, jadi tetap lanjut setelah kembali dari WhatsApp. */
export function BelumMasuk() {
  const { data, error, refetch } = useTiket();
  if (!data) return error ? <Pesan judul={error.message}><Tombol t="Coba lagi" tekan={() => refetch()} /></Pesan> : <div className="ms" />;
  if (data.keadaan === 'tunggu') return <TungguWa t={data} />;
  if (data.keadaan === 'cocok') return data.warung ? <Sambungkan /> : <Daftar />;
  return <Selamat />;
}

const useTiket = () => useQuery({ queryKey: ['tiket'], queryFn: () => api<Tunggu>('GET', '/masuk/tunggu'), staleTime: 0, refetchInterval: q => (q.state.data?.keadaan === 'tunggu' ? 2500 : false) });
const mulai = async () => klien.setQueryData(['tiket'], await api<Tunggu>('POST', '/masuk/mulai'));
const batal = () => klien.setQueryData<Tunggu>(['tiket'], { keadaan: 'kosong' });

function Selamat() {
  const [jalan, kerja] = useKerja();
  return <main className="ms slm"><img className="lgo" src={`${import.meta.env.BASE_URL}logo.svg`} alt="Kaswar" /><img src={gb('gas')} alt="" />
    <h1>Gratis 30 hari, semua fitur kebuka</h1><p>Lalu cuma Rp99.000, sekali bayar seumur hidup.</p>
    <Tombol t="Daftarkan warung" mati={jalan} tekan={() => kerja(mulai)} /><Tombol jenis="sk pol" t="Sudah punya akun" mati={jalan} tekan={() => kerja(mulai)} /></main>;
}

function TungguWa({ t }: { t: Extract<Tunggu, { keadaan: 'tunggu' }> }) {
  return <Halaman><section className="pan"><div className="a"><Kepala judul="Buka WhatsApp" tutup={batal} /><div className="px">
    <p>Kirim kode ini ke WhatsApp Kaswar dari nomor pemilik warung. Kodenya sudah tertulis, kamu tinggal menekan kirim.</p>
    <div className="kode">{t.kode.slice(0, 4)} {t.kode.slice(4)}</div>
    {t.tautan ? <div className="hny-lebar"><Qr isi={t.tautan} label="QR untuk membuka WhatsApp" /><Keterangan>Dari laptop: scan QR ini pakai kamera HP pemilik.</Keterangan></div>
      : <p className="kot">Nomor WhatsApp Kaswar belum dipasang di server ini. Untuk mencoba, jalankan:<br /><b>npm run admin -- wa {t.kode} 08123456789</b></p>}
    <Keterangan>Halaman ini lanjut sendiri setelah pesannya terkirim.</Keterangan>
  </div></div>{t.tautan && <div className="kk"><a className="tb" href={t.tautan} target="_blank" rel="noreferrer">Buka WhatsApp</a></div>}</section></Halaman>;
}

/** Nomornya sudah punya warung: langsung tersambung, lalu memilih siapa yang jaga. */
function Sambungkan() {
  const [galat, setGalat] = useState('');
  useEffect(() => { api('POST', '/masuk/warung', {}).then(segarkanStatus, e => setGalat((e as Error).message)); }, []);
  return galat ? <Pesan judul={galat}><Tombol t="Ulangi" tekan={batal} /></Pesan> : <div className="ms" />;
}

export const angkaPin = (s: string) => s.replace(/\D/g, '').slice(0, 4);
export const IsiPin = ({ label, n, ubah }: { label: string; n: string; ubah: (s: string) => void }) => (
  <label>{label}<input inputMode="numeric" autoComplete="off" value={n} onChange={e => ubah(angkaPin(e.target.value))} placeholder="4 angka" /></label>
);

function Daftar() {
  const [f, setF] = useState({ warung: '', alamat: '', pemilik: '', pin: '' }), [jalan, kerja] = useKerja();
  const isi = (x: Partial<typeof f>) => setF({ ...f, ...x }), siap = f.warung.trim() && f.pemilik.trim() && f.pin.length === 4;
  const kirim = (e: FormEvent) => { e.preventDefault(); if (siap) void kerja(async () => { await api('POST', '/masuk/daftar', f); kabari('Selamat datang, semua fitur gratis 30 hari'); await segarkanStatus(); }); };
  return <Halaman><form className="pan" onSubmit={kirim} autoComplete="off"><div className="a"><Kepala judul="Warungmu" tutup={batal} /><div className="px fm">
    <label>Nama warung<input value={f.warung} maxLength={60} onChange={e => isi({ warung: e.target.value })} placeholder="Contoh: Warung Bu Sitti" /></label>
    <label>Alamat singkat<input value={f.alamat} maxLength={120} onChange={e => isi({ alamat: e.target.value })} placeholder="Boleh kosong" /></label>
    <label>Namamu<input value={f.pemilik} maxLength={30} onChange={e => isi({ pemilik: e.target.value })} placeholder="Nama pemilik" /></label>
    <IsiPin label="Buat PIN" n={f.pin} ubah={pin => isi({ pin })} />
    <p className="s">Setelah 30 hari aplikasi terkunci sampai diaktifkan. Bayarnya Rp99.000, sekali untuk seumur hidup.</p>
  </div></div><div className="kk"><Tombol t={jalan ? 'Menyimpan' : 'Mulai gratis 30 hari'} mati={!siap || jalan} /></div></form></Halaman>;
}

/** HP sudah tersambung, tinggal memilih orang dan memasukkan PIN. */
export function SiapaJaga({ warung }: { warung: string }) {
  const { data, error, refetch } = useQuery({ queryKey: ['orang'], queryFn: () => api<Orang[]>('GET', '/orang') });
  const [siapa, setSiapa] = useState<Orang>(), [lupa, setLupa] = useState(false);
  if (lupa) return <LupaPin tutup={() => { batal(); setLupa(false); }} />;
  if (siapa) return <Pin o={siapa} tutup={() => setSiapa(undefined)} lupa={() => setLupa(true)} />;
  return <Halaman><section className="pan"><div className="a"><Kepala judul={warung} /><div className="px"><h2 className="bs siapa">Siapa yang jaga?</h2>
    {data ? <div className="or">{data.map(o => <button key={o.id} onClick={() => setSiapa(o)}><span className="av">{inisial(o.nama)}</span><b>{o.nama}</b>{o.peran === 'pemilik' ? 'Pemilik' : 'Kasir'}</button>)}</div>
      : error && <><Keterangan>{error.message}</Keterangan><Tombol t="Coba lagi" tekan={() => refetch()} /></>}
  </div></div></section></Halaman>;
}

function Pin({ o, tutup, lupa }: { o: Orang; tutup: () => void; lupa: () => void }) {
  const [pin, setPin] = useState(''), [galat, setGalat] = useState(''), [jalan, setJalan] = useState(false);
  const tekan = (k: string) => {
    if (jalan) return;
    setGalat('');
    const p = k === '<' ? pin.slice(0, -1) : (pin + k).slice(0, 4);
    setPin(p);
    if (k === '<' || p.length < 4) return;
    setJalan(true);
    api('POST', '/pin', { kasir_id: o.id, pin: p }).then(segarkanStatus).catch(e => { setGalat((e as Error).message); setPin(''); }).finally(() => setJalan(false));
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) tekan(e.key); else if (e.key === 'Backspace') tekan('<'); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  return <Halaman><section className="pan"><div className="a"><Kepala judul={`PIN ${o.nama}`} tutup={tutup} /><div className="px">
    <div className={'tt' + (galat ? ' goyang' : '')} role="img" aria-label={`${pin.length} dari 4 angka terisi`}>{[0, 1, 2, 3].map(i => <i key={i} className={i < pin.length ? 'on' : ''} />)}</div>
    <p className="sr rapat mr" role="alert">{galat}&nbsp;</p>
    <div className="pn">{[...'123456789', '', '0', '<'].map(k => (k ? <button key={k} onClick={() => tekan(k)} aria-label={k === '<' ? 'Hapus' : undefined}>{k === '<' ? <Ikon n="backspace" /> : k}</button> : <span key="kosong" />))}</div>
    {o.peran === 'pemilik' ? <Tombol jenis="sk pol" t="Lupa PIN" tekan={lupa} /> : <Keterangan>Lupa PIN? Minta pemilik menggantinya di Menu, Kasir.</Keterangan>}
  </div></div></section></Halaman>;
}

function LupaPin({ tutup }: { tutup: () => void }) {
  const { data } = useTiket(), [pin, setPin] = useState(''), [jalan, kerja] = useKerja();
  if (data?.keadaan === 'tunggu') return <TungguWa t={data} />;
  if (data?.keadaan === 'cocok') return <Halaman><section className="pan"><div className="a"><Kepala judul="PIN baru" tutup={tutup} /><div className="px fm"><IsiPin label={`PIN baru pemilik ${data.warung ?? ''}`} n={pin} ubah={setPin} /></div></div>
    <div className="kk"><Tombol t="Simpan" mati={pin.length < 4 || jalan} tekan={() => kerja(async () => { await api('POST', '/masuk/warung', { pin_baru: pin }); await klien.invalidateQueries(); })} /></div></section></Halaman>;
  return <Halaman><section className="pan"><div className="a"><Kepala judul="Lupa PIN" tutup={tutup} /><div className="px"><p>Kirim satu kode dari WhatsApp pemilik, lalu buat PIN baru.</p></div></div>
    <div className="kk"><Tombol t="Lanjut" mati={jalan} tekan={() => kerja(mulai)} /></div></section></Halaman>;
}

export const Pesan = ({ judul, children }: { judul: string; children?: ReactNode }) => <main className="ms tengah"><img src={gb('gas')} alt="" /><h1>{judul}</h1>{children}</main>;
