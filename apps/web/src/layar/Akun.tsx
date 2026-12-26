import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Cara, Orang, Status, Tunggu } from '@kaswar/inti/skema';
import { api, klien } from '../api.ts';
import { Bantu, Ikon, Kabar, kabari, Kepala, Keterangan, Qr, Tombol, useKerja } from '../komponen.tsx';

const gb = (k: string) => `${import.meta.env.BASE_URL}gambar/${k}.webp`;
export const inisial = (n: string) => n.replace(/^(Bu|Pak|Mas|Mbak|Bang) /i, '')[0]?.toUpperCase();
export const segarkanStatus = () => klien.invalidateQueries({ queryKey: ['status'] });
const Halaman = ({ children }: { children: ReactNode }) => <div className="app sempit">{children}</div>;

/** HP ini belum tersambung ke warung mana pun. Keadaannya disimpan server, jadi tetap lanjut setelah kembali dari WhatsApp. */
export function BelumMasuk() {
  const { data, error, refetch } = useTiket();
  if (!data) return error ? <Pesan judul={error.message}><Tombol t="Coba lagi" tekan={() => refetch()} /></Pesan> : <div className="ms" />;
  if (data.keadaan === 'tunggu') return <TungguWa t={data} />;
  if (data.keadaan === 'cocok') return data.warung ? <Sambungkan /> : <Daftar email={data.email} />;
  return <Selamat cara={data.cara} />;
}

const useTiket = () => useQuery({ queryKey: ['tiket'], queryFn: () => api<Tunggu>('GET', '/masuk/tunggu'), staleTime: 0, refetchInterval: q => (q.state.data?.keadaan === 'tunggu' ? 2500 : false) });
const mulai = async () => klien.setQueryData(['tiket'], await api<Tunggu>('POST', '/masuk/mulai'));
const batal = () => klien.setQueryData<Tunggu>(['tiket'], t => t && { keadaan: 'kosong', cara: t.cara });

// --- Google: halaman ini ditinggalkan, lalu Google mengembalikan pemakai ke /app/google ---

export const keGoogle = async () => { location.href = (await api<{ url: string }>('POST', '/masuk/google/mulai')).url; };
export type HasilGoogle = { email?: string | null; galat?: string };
let lupaPin = false;
/** Tujuannya terlihat dari keadaan HP: belum tersambung berarti masuk, belum PIN berarti lupa PIN, pemilik berarti menyambungkan akunnya. */
export async function kembaliDariGoogle(): Promise<HasilGoogle | undefined> {
  const q = new URLSearchParams(location.search), code = q.get('code'), state = q.get('state');
  history.replaceState(null, '', import.meta.env.BASE_URL);
  if (!code || !state) { kabari('Masuk lewat Google dibatalkan.'); return; }
  try {
    const t = await api<Tunggu>('POST', '/masuk/google', { code, state });
    const s = await api<Status>('GET', '/status').catch(() => null);
    if (s?.peran === 'pemilik') { history.replaceState(null, '', `${import.meta.env.BASE_URL}menu/warung`); await api('POST', '/warung/google'); return { email: t.keadaan === 'cocok' ? t.email : null }; }
    lupaPin = !!s && !s.peran;
  } catch (e) { return { galat: (e as Error).message }; }
}
/** Satu layar penuh, bukan kabar 3 detik: pemakai baru kembali dari Google dan perlu tahu pasti jadi atau tidak. */
export function LayarHasilGoogle({ h, tutup }: { h: HasilGoogle; tutup: () => void }) {
  const [jalan, kerja] = useKerja();
  if (h.galat) return <main className="ms slm"><h1>Google belum tersambung</h1><p>{h.galat}</p><p>Tidak ada data yang berubah.</p><img src={gb('gas')} alt="" />
    <TombolGoogle t="Coba lagi" mati={jalan} tekan={() => kerja(keGoogle)} /><Tombol jenis="sk pol" t="Nanti saja" tekan={tutup} /><Kabar /></main>;
  return <main className="ms slm"><div className="bn"><Ikon n="check-circle-fill" />Akun Google tersambung</div><h1>Warungmu bisa dibuka dari HP mana saja</h1>{h.email && <p><b>{h.email}</b></p>}
    <p>Ganti HP atau lupa PIN? Pilih akun Google ini saat masuk.</p><img src={gb('gas')} alt="" /><Tombol t="Lanjut" tekan={tutup} /></main>;
}
export const TombolGoogle = ({ t = 'Lanjut dengan Google', mati, tekan }: { t?: string; mati: boolean; tekan: () => void }) => <button type="button" className="goo" disabled={mati} onClick={tekan}>
  <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>{t}</button>;

function Selamat({ cara }: { cara: Cara }) {
  const [jalan, kerja] = useKerja();
  return <main className="ms slm"><img className="lgo" src={`${import.meta.env.BASE_URL}logo-putih.svg`} alt="Kaswar" />
    <h1>Gratis 30 hari, semua fitur kebuka</h1><p>Lalu cuma Rp105.000, sekali bayar seumur hidup.</p><img src={gb('gas')} alt="" />
    {cara.google ? <><TombolGoogle mati={jalan} tekan={() => kerja(keGoogle)} />{cara.wa && <Tombol jenis="sk pol" t="Pakai WhatsApp" mati={jalan} tekan={() => kerja(mulai)} />}</>
      : <><Tombol t="Daftarkan warung" mati={jalan} tekan={() => kerja(mulai)} /><Tombol jenis="sk pol" t="Sudah punya akun" mati={jalan} tekan={() => kerja(mulai)} /></>}<Bantu t="Butuh bantuan?" jenis="sk pol tipis" /></main>;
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

function Daftar({ email }: { email: string | null }) {
  const [f, setF] = useState({ warung: '', alamat: '', pemilik: '', pin: '' }), [jalan, kerja] = useKerja();
  const isi = (x: Partial<typeof f>) => setF({ ...f, ...x }), siap = f.warung.trim() && f.pemilik.trim() && f.pin.length === 4;
  const kirim = (e: FormEvent) => { e.preventDefault(); if (siap) void kerja(async () => { await api('POST', '/masuk/daftar', f); kabari('Selamat datang, semua fitur gratis 30 hari'); await segarkanStatus(); }); };
  return <Halaman><form className="pan" onSubmit={kirim} autoComplete="off"><div className="a"><Kepala judul="Warungmu" tutup={batal} /><div className="px fm">
    {email && <p className="s">Akun Google: <b>{email}</b>. Sudah pernah daftar pakai akun lain? Tekan kembali, lalu pilih akun itu.</p>}
    <label>Nama warung<input value={f.warung} maxLength={60} onChange={e => isi({ warung: e.target.value })} placeholder="Contoh: Warung Bu Sitti" /></label>
    <label>Alamat singkat<input value={f.alamat} maxLength={120} onChange={e => isi({ alamat: e.target.value })} placeholder="Boleh kosong" /></label>
    <label>Namamu<input value={f.pemilik} maxLength={30} onChange={e => isi({ pemilik: e.target.value })} placeholder="Nama pemilik" /></label>
    <IsiPin label="Buat PIN" n={f.pin} ubah={pin => isi({ pin })} />
    <p className="s">Setelah 30 hari aplikasi terkunci sampai diaktifkan. Bayarnya Rp105.000, sekali untuk seumur hidup.</p>
  </div></div><div className="kk"><Tombol t={jalan ? 'Menyimpan' : 'Mulai gratis 30 hari'} mati={!siap || jalan} /></div></form></Halaman>;
}

/** HP sudah tersambung, tinggal memilih orang dan memasukkan PIN. */
export function SiapaJaga({ warung }: { warung: string }) {
  const { data, error, refetch } = useQuery({ queryKey: ['orang'], queryFn: () => api<Orang[]>('GET', '/orang') });
  const [siapa, setSiapa] = useState<Orang>(), [lupa, setLupa] = useState(lupaPin);
  if (lupa) return <LupaPin tutup={() => { batal(); lupaPin = false; setLupa(false); }} />;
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
  if (data?.keadaan === 'cocok' && !data.warung) return <Pesan judul="Akun ini belum punya warung"><Tombol t="Coba akun lain" tekan={batal} /></Pesan>;
  if (data?.keadaan === 'cocok') return <Halaman><section className="pan"><div className="a"><Kepala judul="PIN baru" tutup={tutup} /><div className="px fm"><IsiPin label={`PIN baru pemilik ${data.warung ?? ''}`} n={pin} ubah={setPin} /></div></div>
    <div className="kk"><Tombol t="Simpan" mati={pin.length < 4 || jalan} tekan={() => kerja(async () => { await api('POST', '/masuk/warung', { pin_baru: pin }); await klien.invalidateQueries(); })} /></div></section></Halaman>;
  return <Halaman><section className="pan"><div className="a"><Kepala judul="Lupa PIN" tutup={tutup} /><div className="px"><p>{data?.cara.google ? 'Masuk pakai akun Google pemilik, lalu buat PIN baru.' : 'Kirim satu kode dari WhatsApp pemilik, lalu buat PIN baru.'}</p></div></div>
    <div className="kk">{data?.cara.google && <TombolGoogle mati={jalan} tekan={() => kerja(keGoogle)} />}{data && (data.cara.wa || !data.cara.google) && <Tombol jenis={data.cara.google ? 'sk' : 'tb'} t={data.cara.google ? 'Pakai WhatsApp' : 'Lanjut'} mati={jalan} tekan={() => kerja(mulai)} />}</div></section></Halaman>;
}

export const Pesan = ({ judul, children }: { judul: string; children?: ReactNode }) => <main className="ms tengah"><h1>{judul}</h1><img src={gb('gas')} alt="" />{children}</main>;
