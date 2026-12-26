import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Redirect } from 'wouter';
import { angka, namaPulsa, nilai, rupiah } from '@kaswar/inti';
import { CARA, struk, strukPrinter, strukWa } from '@kaswar/inti/struk';
import type { Transaksi, UangTercatat } from '@kaswar/inti/skema';
import { api, segarkan, useBarang, useRiwayat, useStatus } from '../api.ts';
import { gambarPulsa } from '../gambar.ts';
import { pindah } from '../gerak.ts';
import { Gambar, Ikon, jam, kabari, Kepala, Keterangan, Struk, Tombol, useKerja } from '../komponen.tsx';
import { cetak, usePrinter } from '../printer.ts';

/** Yang dicari orang di riwayat adalah barangnya, jadi gambar dan nama barang di depan, cara bayarnya di bawah. */
export function BarisTransaksi({ t }: { t: Transaksi }) {
  const { data } = useBarang(), utama = t.isi[0], b = data?.find(b => b.id === utama?.barang_id) ?? { nama: utama?.nama ?? '', gambar: null };
  return <button className="r" onClick={() => pindah(`/riwayat/${t.id}`)}>{utama ? <Gambar b={b} /> : <img src={gambarPulsa(t.pulsa[0]?.jenis ?? 'pulsa')} alt="" />}
    <div className="jj"><b>{[...t.isi.map(b => b.nama), ...t.pulsa.map(namaPulsa)].join(', ')}</b>{jam(t.waktu)}, {t.status === 'batal' ? 'dibatalkan' : t.status === 'tunggu' ? <span className="mr">QRIS belum dibayar</span> : t.orang ? <span className="mr">kasbon {t.orang}</span> : t.cara === 'qris' ? CARA.qris : CARA[t.cara].toLowerCase()}{t.dicek && `, dicek ${t.dicek}`}</div>
    <strong className={t.status === 'batal' ? 'coret' : ''}>{angka(t.total)}</strong></button>;
}

const SARING = ['Semua', 'Tunai', 'QRIS', 'Kasbon'];
export function Riwayat() {
  const { data = [], isPending, error } = useRiwayat(), { data: uang = [] } = useQuery({ queryKey: ['uang-masuk'], queryFn: () => api<UangTercatat[]>('GET', '/uang-masuk') }), [saring, setSaring] = useState('Semua');
  const tampil = data.filter(t => saring === 'Semua' || CARA[t.cara] === saring);
  return <section className="pan"><div className="a"><Kepala judul="Riwayat" balik="/beranda"><span className="s">{data.length ? `${data.length} terakhir` : ''}</span></Kepala>
    <div className="kt">{[...SARING, ...(uang.length ? ['Uang masuk'] : [])].map(x => <button key={x} className={saring === x ? 'on' : ''} aria-pressed={saring === x} onClick={() => setSaring(x)}>{x}</button>)}</div><div className="px">
      {saring === 'Uang masuk' ? <><p className="s">Dibaca dari HP yang memasang Kaswar Notif.</p>{uang.map(u => <button className="r" key={u.id} disabled={!u.transaksi_id} onClick={() => pindah(`/riwayat/${u.transaksi_id}`)}><span className="bl"><Ikon n="bell" /></span><div><b>{u.transaksi_id ? 'Cocok dengan transaksi' : 'Tidak ada transaksinya'}</b>{jam(u.waktu)}</div><strong className={u.transaksi_id ? 'hj' : ''}>{angka(u.jumlah)}</strong></button>)}</>
        : <>{tampil.map(t => <BarisTransaksi key={t.id} t={t} />)}{!tampil.length && <Keterangan>{isPending ? 'Memuat' : error ? error.message : 'Belum ada transaksi.'}</Keterangan>}</>}
    </div></div></section>;
}

export function DetailTransaksi({ id }: { id: string }) {
  const { data } = useRiwayat(), s = useStatus().data!, printer = usePrinter(), [yakin, setYakin] = useState(false), [jalan, kerja] = useKerja();
  const t = data?.find(t => t.id === id);
  if (!t) return data ? <Redirect to="/riwayat" replace /> : <section className="pan"><Keterangan>Memuat</Keterangan></section>;
  const batal = () => (yakin ? void kerja(async () => {
    try { await api<Transaksi>('POST', `/transaksi/${id}/batal`); await segarkan(); kabari(t.status === 'tunggu' ? 'Dibatalkan.' : t.cara === 'kasbon' ? 'Dibatalkan. Kasbonnya sudah dikembalikan.' : 'Dibatalkan. Kembalikan uang pembelinya.'); } finally { setYakin(false); }
  }) : setYakin(true));
  const isi = struk(t, { nama: s.warung, alamat: s.alamat });
  return <section className="pan"><div className="a"><Kepala judul="Transaksi" balik="/riwayat" /><div className="px">
    <div className="s">{jam(t.waktu)}, kasir {t.kasir}, {t.cara === 'qris' ? 'QRIS' : CARA[t.cara].toLowerCase()}{t.orang && ` ${t.orang}`}</div><div className={'bs' + (t.status === 'batal' ? ' coret' : '')}>{rupiah(t.total)}</div>
    {t.status === 'batal' && <p className="kot mrh"><b>Dibatalkan.</b> {t.isi.length > 0 && 'Stoknya sudah dikembalikan. '}{t.pulsa.length > 0 && 'Saldo pulsanya juga dikembalikan. Kalau pulsanya terlanjur terkirim, samakan lagi di Saldo pulsa.'}</p>}{t.status === 'tunggu' && <p className="kot"><b>Belum dibayar.</b> {t.isi.length > 0 ? 'Stoknya belum berkurang.' : 'Jangan kirim pulsanya dulu.'}</p>}
    {t.status === 'selesai' && t.dicek && <p className="kot"><b>Dicek sendiri oleh {t.dicek}.</b> Belum ada kabar uang masuk yang cocok. Samakan dengan mutasi QRIS warung.</p>}
    <div className="kot">{t.isi.map(b => <div className="br" key={b.barang_id}><span>{b.nama} x {angka(b.jumlah)}</span><b>{angka(nilai(b))}</b></div>)}
      {t.pulsa.map(p => <div className="br" key={p.id}><span>{namaPulsa(p)}{p.nomor && <><br /><small>{p.nomor}</small></>}</span><b>{angka(p.harga)}</b></div>)}
      <div className="br jm"><span>Total</span><b>{rupiah(t.total)}</b></div>
      {t.diterima !== null && <><div className="br"><span>Dibayar</span><b>{rupiah(t.diterima)}</b></div><div className="br"><span>Kembalian</span><b>{rupiah(t.diterima - t.total)}</b></div></>}</div>
    {t.status !== 'tunggu' && <><a className="r" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(strukWa(isi))}`}><span className="bl"><Ikon n="whatsapp-logo" /></span><div><b>Kirim struk</b>Lewat WhatsApp</div><Ikon n="caret-right" /></a>
      <button className="r" disabled={jalan} onClick={() => (printer ? void kerja(async () => { await cetak(strukPrinter(isi)); kabari('Struk dikirim ke printer'); }) : print())}><span className="bl"><Ikon n="printer" /></span><div><b>Cetak struk</b>{printer ? `Ke ${printer}` : 'Lewat menu cetak HP atau laptop'}</div><Ikon n="caret-right" /></button></>}
    <Struk isi={isi} />
  </div></div>
    {t.status === 'tunggu' && <div className="kk"><Tombol t="Sudah dicek, uang masuk" mati={jalan} tekan={() => void kerja(async () => { await api('POST', `/transaksi/${id}/dicek`); await segarkan(); })} /><Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk membatalkan' : 'Batalkan'} mati={jalan} tekan={batal} /></div>}
    {s.peran === 'pemilik' && t.status === 'selesai' && <div className="kk"><Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk membatalkan' : 'Batalkan transaksi'} mati={jalan} tekan={batal} /></div>}
  </section>;
}
