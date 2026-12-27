import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { rupiah } from '@kaswar/inti';
import type { DataWarung, Orang } from '@kaswar/inti/skema';
import { api, klien, usePulsa, useStatus } from '../api.ts';
import { pindah } from '../gerak.ts';
import type { IKON } from '../ikon.ts';
import { Ikon, kabari, Kepala, Qr, Tombol, useKerja } from '../komponen.tsx';
import { inisial, IsiPin, keGoogle, segarkanStatus, TombolGoogle } from './Akun.tsx';

export const useWarung = (boleh = true) => useQuery({ enabled: boleh, queryKey: ['warung'], queryFn: () => api<DataWarung>('GET', '/warung') });
export const tanggal = (w: string) => new Date(w).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const useOrang =() => useQuery({ queryKey: ['orang'], queryFn: () => api<Orang[]>('GET', '/orang') });
export const keluar = async () => { await api('POST', '/keluar'); klien.clear(); location.assign(import.meta.env.BASE_URL); };

const Baris = ({ i, t, k, ke }: { i: keyof typeof IKON; t: string; k?: string; ke: string }) => (
  <button className="bm" onClick={() => pindah(ke)}><Ikon n={i} /><span>{t}</span>{k && <small>{k}</small>}<Ikon n="caret-right" /></button>
);

export function Menu() {
  const s = useStatus().data!, pemilik = s.peran === 'pemilik', w = useWarung(pemilik).data, saldo = usePulsa().data?.saldo ?? null, [yakin, setYakin] = useState(false), [jalan, kerja] = useKerja();
  return <section className="pan"><div className="a"><Kepala judul="Menu" /><div className="px">
    <button className="r" disabled={jalan} onClick={() => kerja(async () => { await api('POST', '/ganti-orang'); await segarkanStatus(); })}><span className="av kcl">{inisial(s.orang!)}</span><div><b>{s.orang}</b>{pemilik ? 'Pemilik' : 'Kasir'}, ketuk untuk ganti orang</div></button>
    <div className="grup">{pemilik && <Baris i="chart-bar" t="Laporan" ke="/laporan" />}<Baris i="receipt" t="Riwayat transaksi" ke="/riwayat" /><Baris i="wallet" t="Shift dan setoran" ke="/shift" /><Baris i="shopping-cart" t="Daftar belanja" ke="/stok/belanja" /><Baris i="device-mobile" t="Saldo pulsa" k={saldo === null ? undefined : rupiah(saldo)} ke="/jual/saldo" /></div>
    <div className="grup">{pemilik && <><Baris i="users" t="Kasir yang jaga" ke="/menu/kasir" /><Baris i="storefront" t="Data warung" k={s.warung} ke="/menu/warung" /><Baris i="qr-code" t="QRIS warung" k={s.qris ? 'Terpasang' : 'Belum dipasang'} ke="/menu/qris" /></>}<Baris i="printer" t="Struk dan printer" ke="/menu/printer" /><Baris i="device-mobile" t="Pasang Kaswar" ke="/menu/pasang" /></div>
    <div className="grup">{pemilik && <Baris i="seal-check" t="Aktivasi" k={w?.dobel ? 'Terbayar dua kali' : w?.aktif ? `Aktif sampai ${tanggal(w.aktif_sampai!)}` : 'Rp105.000 per tahun'} ke="/menu/aktivasi" />}<Baris i="question" t="Bantuan" ke="/menu/bantuan" /></div>
    <div className="jr" />
    <Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk keluar' : 'Keluar dari HP ini'} mati={jalan} tekan={() => (yakin ? kerja(keluar) : setYakin(true))} />
  </div></div></section>;
}

export function Kasir() {
  const { data = [] } = useOrang(), [tautan, setTautan] = useState(''), [yakin, setYakin] = useState(false), [jalan, kerja] = useKerja();
  const undang = () => kerja(async () => { const { kunci } = await api<{ kunci: string }>('POST', '/undangan'); setTautan(`${location.origin}${import.meta.env.BASE_URL}#undang=${kunci}`); });
  if (tautan) return <section className="pan"><div className="a"><Kepala judul="Sambungkan HP" tutup={() => setTautan('')} /><div className="px"><p>Scan QR ini pakai kamera HP kasir. Berlaku 15 menit, untuk satu HP.</p><Qr isi={tautan} label="QR untuk menyambungkan HP" /></div></div>
    <div className="kk"><a className="tb" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent('Buka tautan ini di HP yang dipakai jaga warung (sekali pakai, 15 menit):\n' + tautan)}`}>Kirim lewat WhatsApp</a></div></section>;
  return <section className="pan"><div className="a"><Kepala judul="Kasir" balik="/menu" /><div className="px">
    <p className="kot">Kasir bisa jualan dan mengisi stok. Harga beli tidak terlihat, dan hanya pemilik yang bisa membatalkan transaksi.</p>
    {data.map(o => <button className="r" key={o.id} onClick={() => pindah(`/menu/kasir/${o.id}`)}><span className="av kcl">{inisial(o.nama)}</span><div><b>{o.nama}</b>{o.peran === 'pemilik' ? 'Pemilik' : 'Kasir'}</div><Ikon n="caret-right" /></button>)}
    <button className="r" onClick={undang} disabled={jalan}><span className="bl"><Ikon n="device-mobile" /></span><div><b>Sambungkan HP kasir</b>Lewat QR atau WhatsApp</div><Ikon n="caret-right" /></button>
    <Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk mengeluarkan' : 'Keluarkan semua HP lain'} mati={jalan} tekan={() => (yakin ? kerja(async () => { await api('POST', '/perangkat/keluarkan'); setYakin(false); kabari('Hanya HP ini yang masih tersambung'); }) : setYakin(true))} />
  </div></div><div className="kk"><Tombol t="Tambah kasir" tekan={() => pindah('/menu/kasir/baru')} /></div></section>;
}

export function KasirBaru() {
  const [nama, setNama] = useState(''), [pin, setPin] = useState(''), [jalan, kerja] = useKerja(), siap = nama.trim() && pin.length === 4;
  const simpan = (e: FormEvent) => { e.preventDefault(); if (siap) void kerja(async () => { await api('POST', '/kasir', { nama, pin }); await klien.invalidateQueries({ queryKey: ['orang'] }); kabari(`${nama.trim()} bisa jaga sekarang`); pindah('/menu/kasir'); }); };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul="Tambah kasir" balik="/menu/kasir" /><div className="px fm">
    <label>Nama kasir<input value={nama} maxLength={30} onChange={e => setNama(e.target.value)} placeholder="Contoh: Dewi" /></label><IsiPin label="PIN, diberikan ke kasir" n={pin} ubah={setPin} /><p className="s">Tidak ada biaya tambahan per kasir.</p>
  </div></div><div className="kk"><Tombol t="Simpan" mati={!siap || jalan} /></div></form>;
}

export function UbahKasir({ id }: { id: string }) {
  const { data } = useOrang(), o = data?.find(o => o.id === id), [pin, setPin] = useState(''), [yakin, setYakin] = useState(false), [jalan, kerja] = useKerja();
  if (!o) return <section className="pan" />;
  return <section className="pan"><div className="a"><Kepala judul={o.nama} balik="/menu/kasir" /><div className="px fm"><IsiPin label="Ganti PIN" n={pin} ubah={setPin} /></div></div>
    <div className="kk"><Tombol t="Simpan PIN" mati={pin.length < 4 || jalan} tekan={() => kerja(async () => { await api('PATCH', `/kasir/${id}`, { pin }); kabari(`PIN ${o.nama} sudah diganti`); pindah('/menu/kasir'); })} />
      {o.peran === 'kasir' && <Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk menghapus' : 'Hapus kasir'} mati={jalan} tekan={() => (yakin ? kerja(async () => { await api('DELETE', `/kasir/${id}`); await klien.invalidateQueries({ queryKey: ['orang'] }); kabari(`${o.nama} dihapus dan HP-nya sudah diputus`); pindah('/menu/kasir'); }) : setYakin(true))} />}</div></section>;
}

export function Warung() {
  const { data } = useWarung();
  return data ? <FormWarung w={data} /> : <section className="pan" />;
}
function FormWarung({ w }: { w: DataWarung }) {
  const [nama, setNama] = useState(w.nama), [alamat, setAlamat] = useState(w.alamat), [jalan, kerja] = useKerja();
  const simpan = (e: FormEvent) => { e.preventDefault(); if (nama.trim()) void kerja(async () => { await api('PATCH', '/warung', { nama, alamat }); await Promise.all([segarkanStatus(), klien.invalidateQueries({ queryKey: ['warung'] })]); kabari('Tersimpan'); pindah('/menu'); }); };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul="Data warung" balik="/menu" /><div className="px fm">
    <label>Nama warung<input value={nama} maxLength={60} onChange={e => setNama(e.target.value)} /></label><label>Alamat<input value={alamat} maxLength={120} onChange={e => setAlamat(e.target.value)} placeholder="Boleh kosong" /></label>
    <p className="s">{w.google ? `Akun Google pemilik: ${w.email ?? 'tersambung'}` : `WhatsApp pemilik: ${w.wa ? w.wa.replace(/^62/, '0') : 'nomornya disembunyikan'}`}. Nama dan alamat akan tercetak di struk.</p>
    {w.bisa_google && !w.google && <><p className="s">Sambungkan akun Google supaya kamu bisa masuk dari HP lain dan mengganti PIN kalau lupa.</p><TombolGoogle t="Sambungkan dengan Google" mati={jalan} tekan={() => void kerja(keGoogle)} /></>}
  </div></div><div className="kk"><Tombol t="Simpan" mati={!nama.trim() || jalan} /></div></form>;
}
