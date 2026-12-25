import { useState } from 'react';
import { Redirect } from 'wouter';
import { angka, nilai, rupiah } from '@kaswar/inti';
import type { Transaksi } from '@kaswar/inti/skema';
import { api, segarkan, useRiwayat, useStatus } from '../api.ts';
import { pindah } from '../gerak.ts';
import { Ikon, kabari, Kepala, Keterangan, Tombol } from '../komponen.tsx';

const jam = (w: string) => {
  const d = new Date(w), j = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? j : `${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}, ${j}`;
};

export function Riwayat() {
  const { data = [], isPending, error } = useRiwayat();
  return <section className="pan"><div className="a"><Kepala judul="Riwayat"><span className="s">{data.length ? `${data.length} terakhir` : ''}</span></Kepala><div className="px">
    {data.map(t => <button className="r" key={t.id} onClick={() => pindah(`/riwayat/${t.id}`)}><span className="bl"><Ikon n="money" /></span><div><b>{t.status === 'batal' ? 'Dibatalkan' : 'Tunai'}</b>{jam(t.waktu)}, {t.isi.length} barang</div><strong className={t.status === 'batal' ? 'coret' : 'hj'}>{angka(t.total)}</strong></button>)}
    {!data.length && <Keterangan>{isPending ? 'Memuat' : error ? error.message : 'Belum ada transaksi.'}</Keterangan>}
  </div></div></section>;
}

export function DetailTransaksi({ id }: { id: string }) {
  const { data } = useRiwayat(), pemilik = useStatus().data?.peran === 'pemilik', [yakin, setYakin] = useState(false), [jalan, setJalan] = useState(false);
  const t = data?.find(t => t.id === id);
  if (!t) return data ? <Redirect to="/riwayat" replace /> : <section className="pan"><Keterangan>Memuat</Keterangan></section>;
  const batal = async () => {
    if (!yakin) return setYakin(true);
    setJalan(true);
    try { await api<Transaksi>('POST', `/transaksi/${id}/batal`); kabari('Dibatalkan. Stoknya sudah dikembalikan.'); await segarkan(); } catch (e) { kabari((e as Error).message); }
    setJalan(false); setYakin(false);
  };
  return <section className="pan"><div className="a"><Kepala judul="Transaksi" balik="/riwayat" /><div className="px">
    <div className="s">{jam(t.waktu)}, kasir {t.kasir}, tunai</div><div className={'bs' + (t.status === 'batal' ? ' coret' : '')}>{rupiah(t.total)}</div>
    {t.status === 'batal' && <p className="kot mrh"><b>Dibatalkan.</b> Stoknya sudah dikembalikan.</p>}
    <div className="kot">{t.isi.map(b => <div className="br" key={b.barang_id}><span>{b.nama} x {angka(b.jumlah)}</span><b>{angka(nilai(b))}</b></div>)}
      <div className="br jm"><span>Total</span><b>{rupiah(t.total)}</b></div>
      {t.diterima !== null && <><div className="br"><span>Dibayar</span><b>{rupiah(t.diterima)}</b></div><div className="br"><span>Kembalian</span><b>{rupiah(t.diterima - t.total)}</b></div></>}</div>
  </div></div>
    {pemilik && t.status === 'selesai' && <div className="kk"><Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk membatalkan' : 'Batalkan transaksi'} mati={jalan} tekan={batal} /></div>}
  </section>;
}
