import { useQuery } from '@tanstack/react-query';
import { useState, type ChangeEvent } from 'react';
import { bacaQris } from '@kaswar/inti/qris';
import { struk, strukPrinter } from '@kaswar/inti/struk';
import type { Notif as DataNotif, Transaksi } from '@kaswar/inti/skema';
import { api, klien, useStatus } from '../api.ts';
import { kring } from '../gerak.ts';
import { bacaGambar } from '../kamera.ts';
import { Ikon, jam, kabari, Kepala, Keterangan, Qr, Struk, Tombol, useKerja } from '../komponen.tsx';
import { bisaBluetooth, cetak, lepasPrinter, pilihPrinter, usePrinter } from '../printer.ts';
import { segarkanStatus } from './Akun.tsx';
import { useWarung } from './Menu.tsx';

const gb = (k: string) => `${import.meta.env.BASE_URL}gambar/${k}.webp`;
const PASANG_NOTIF = 'https://kaswar.my.id/unduh/kaswar-notif.apk';

export function Qris() {
  const { data: w } = useWarung(), [baru, setBaru] = useState<{ isi: string; nama: string; kota: string }>(), [yakin, setYakin] = useState(false), [jalan, kerja] = useKerja();
  if (!w) return <section className="pan" />;
  const segar = () => Promise.all([segarkanStatus(), klien.invalidateQueries({ queryKey: ['warung'] })]);
  const pilih = (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void kerja(async () => {
    const isi = await bacaGambar(f), q = isi ? bacaQris(isi) : { salah: 'QR-nya tidak terbaca. Coba foto lebih dekat dan terang, atau pakai gambar dari aplikasi QRIS.' };
    if ('salah' in q) throw new Error(q.salah);
    setBaru({ isi: isi!, ...q });
  }); };
  const unggah = (t: string) => <label className={'tb fto' + (jalan ? ' mati' : '')}>{jalan ? 'Membaca QR' : t}<input type="file" accept="image/*" onChange={pilih} disabled={jalan} aria-label={t} /></label>;
  if (baru) return <section className="pan"><div className="a"><Kepala judul="Benar ini QRIS-mu?" tutup={() => setBaru(undefined)} /><div className="px"><div className="bs siapa">{baru.nama}</div><p className="s">{baru.kota}</p><p className="kot">Uang pembeli akan masuk ke nama ini. Pastikan ejaannya sama dengan yang tertulis di QRIS warungmu.</p></div></div>
    <div className="kk"><Tombol t="Benar, pasang" mati={jalan} tekan={() => void kerja(async () => { await api('PUT', '/qris', { isi: baru.isi }); await segar(); setBaru(undefined); kabari('QRIS terpasang. Coba dulu dengan nominal kecil.'); })} />{unggah('Pilih gambar lain')}</div></section>;
  return <section className="pan"><div className="a"><Kepala judul="QRIS warung" balik="/menu" /><div className="px">
    {w.qris ? <><div className="kot"><div className="br"><span>Nama di QRIS</span><b>{w.qris.nama}</b></div><div className="br"><span>Nominal</span><b>Diisi otomatis</b></div></div><p className="s">Uang pembeli langsung masuk ke akun QRIS-mu. Kaswar tidak memegang uangnya.</p></>
      : <><p className="kot">Foto atau unggah gambar QRIS yang biasa kamu pajang. Cukup sekali.</p><img className="koin" src={gb('spiker')} alt="" /></>}
  </div></div><div className="kk">{unggah(w.qris ? 'Ganti gambar QRIS' : 'Unggah gambar QRIS')}{w.qris && <Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk mencopot' : 'Copot QRIS'} mati={jalan} tekan={() => (yakin ? void kerja(async () => { await api('DELETE', '/qris'); await segar(); setYakin(false); kabari('QRIS dicopot'); }) : setYakin(true))} />}</div></section>;
}

export function Notif() {
  const { data } = useQuery({ queryKey: ['notif'], queryFn: () => api<DataNotif>('GET', '/notif'), refetchInterval: 5000 }), hidup = useStatus().data!.notif, [tautan, setTautan] = useState(''), [yakin, setYakin] = useState(false), [jalan, kerja] = useKerja();
  if (tautan && !data?.terpasang) return <section className="pan"><div className="a"><Kepala judul="Sambungkan" tutup={() => setTautan('')} /><div className="px"><p>Scan pakai kamera HP Android yang menerima notifikasi QRIS. Berlaku 15 menit.</p><Qr isi={tautan} label="QR untuk menyambungkan Kaswar Notif" /></div></div>
    <div className="kk"><a className="tb" href={tautan} target="_blank" rel="noreferrer">HP ini yang menerima</a></div></section>;
  return <section className="pan"><div className="a"><Kepala judul="Notifikasi uang masuk" balik="/menu" /><div className="px">
    <div className="kot"><b>{data?.terpasang ? (hidup ? 'Aktif' : 'Terpasang, tapi tidak memberi kabar') : 'Belum dipasang'}</b><br />{data?.terakhir ? `Terakhir memberi kabar ${jam(data.terakhir)}` : 'Kasir harus mengecek uangnya sendiri'}{data?.terpasang && !hidup && '. Buka Kaswar Notif di HP itu dan pastikan ada internet.'}</div>
    {!data?.terpasang && <><h2 className="jd">Cara pasang</h2>{([['device-mobile', 'Pasang aplikasi Kaswar Notif', 'Di HP Android yang menerima notifikasi QRIS'], ['qr-code', 'Sambungkan dari sini', 'Scan kodenya dengan kamera HP itu'], ['bell', 'Izinkan baca notifikasi', 'Hanya nominal dan jam yang dikirim']] as const).map(x => <div className="r" key={x[1]}><span className="bl"><Ikon n={x[0]} /></span><div><b>{x[1]}</b>{x[2]}</div></div>)}</>}
  </div></div><div className="kk">{!data?.terpasang ? <Tombol t="Sambungkan HP" mati={jalan} tekan={() => void kerja(async () => { const { kunci } = await api<{ kunci: string }>('POST', '/notif'); setTautan(`${location.origin}${import.meta.env.BASE_URL}#notif=${kunci}`); })} />
    : <><Tombol t="Coba bunyikan" tekan={kring} /><Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk memutus' : 'Putuskan'} mati={jalan} tekan={() => (yakin ? void kerja(async () => { await api('DELETE', '/notif'); await Promise.all([segarkanStatus(), klien.invalidateQueries({ queryKey: ['notif'] })]); setYakin(false); setTautan(''); }) : setYakin(true))} /></>}</div></section>;
}
/** Dibuka di HP penerima notifikasi, dari QR di halaman Notif. */
export function SambungNotif({ kunci }: { kunci: string }) {
  const buka = `intent://sambung?server=${encodeURIComponent(location.origin)}&kunci=${kunci}#Intent;scheme=kaswarnotif;package=id.my.kaswar.notif;end`;
  return <div className="app sempit"><section className="pan"><div className="a"><Kepala judul="Kaswar Notif" /><div className="px"><img className="koin" src={gb('spiker')} alt="" /><h1 className="bs siapa">Pasang dulu, lalu sambungkan</h1><p className="s">Aplikasi ini hanya untuk Android. Kalau HP bertanya, izinkan pemasangan dari browser ini. Yang dikirim ke Kaswar hanya nominal dan jam uang masuk.</p></div></div>
    <div className="kk"><a className="sk tgh" href={PASANG_NOTIF}>1. Pasang aplikasinya</a><a className="tb" href={buka}>2. Sambungkan HP ini</a></div></section></div>;
}

const CONTOH: Transaksi = { id: '', waktu: new Date().toISOString(), cara: 'tunai', status: 'selesai', total: 7000, diterima: 10000, kasir: 'Contoh', orang_id: null, orang: null, dicek: null, isi: [{ barang_id: '', nama: 'Mi goreng', jumlah: 2, harga: 3500 }], pulsa: [] };
export function Printer() {
  const s = useStatus().data!, printer = usePrinter(), [jalan, kerja] = useKerja(), isi = struk(CONTOH, { nama: s.warung, alamat: s.alamat });
  const pilih = () => void kerja(async () => { try { await pilihPrinter(); kabari('Printer tersambung'); } catch (e) { if ((e as Error).name !== 'NotFoundError') throw e; } }); // NotFoundError: orangnya menutup daftar
  return <section className="pan"><div className="a"><Kepala judul="Struk dan printer" balik="/menu" /><div className="px">
    <div className="kot"><b>{printer ? `${printer} tersambung` : 'Printer tidak wajib'}</b><br />{printer ? 'Dipakai saat menekan Cetak struk.' : 'Struk bisa dikirim lewat WhatsApp, atau dicetak lewat menu cetak HP dan laptop.'}</div>
    {!bisaBluetooth && <Keterangan>Browser ini tidak bisa menyambung langsung ke printer Bluetooth. Pakai Chrome di Android atau laptop.</Keterangan>}
    <h2 className="jd">Contoh struk</h2><Struk isi={isi} lihat /></div></div>
    <div className="kk">{printer ? <><Tombol t="Coba cetak" mati={jalan} tekan={() => void kerja(() => cetak(strukPrinter(isi)))} /><Tombol jenis="sk mrh" t="Lepas printer" tekan={lepasPrinter} /></> : bisaBluetooth && <Tombol t={jalan ? 'Menyambungkan' : 'Cari printer Bluetooth 58 mm'} mati={jalan} tekan={pilih} />}</div></section>;
}

const TANYA = [['QRIS sudah dibayar tapi layar belum selesai', 'Cek uangnya di aplikasi QRIS, lalu tekan Sudah dicek.'], ['Salah memasukkan barang', 'Buka Riwayat, pilih transaksinya, lalu minta pemilik membatalkan.'],
  ['Internet mati', 'Aplikasi butuh internet untuk jualan. Keranjangmu tetap ada, tekan Selesai lagi setelah tersambung.'], ['Jualan pulsa dan token', 'Ketuk Pulsa di layar Jual, isi modal dan harganya. Pulsanya tetap dikirim dari aplikasi langgananmu, Kaswar mencatat uang, laba, dan sisa saldonya.'], ['Ganti HP', 'Masuk pakai akun yang sama. Datanya tetap ada.'], ['Lupa PIN', 'Kasir minta pemilik menggantinya di Menu, Kasir. Pemilik menekan Lupa PIN di layar PIN.']] as const;
export const Bantuan = () => <section className="pan"><div className="a"><Kepala judul="Bantuan" balik="/menu" /><div className="px"><div className="tny">{TANYA.map(([a, b]) => <p key={a}><b>{a}</b>{b}</p>)}</div></div></div>
  {import.meta.env.VITE_WA_BANTUAN && <div className="kk"><a className="tb" target="_blank" rel="noreferrer" href={`https://wa.me/${import.meta.env.VITE_WA_BANTUAN}`}>Tanya lewat WhatsApp</a></div>}</section>;
