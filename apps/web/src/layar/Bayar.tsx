import { useState } from 'react';
import { Redirect } from 'wouter';
import { idBaru, rupiah } from '@kaswar/inti';
import type { JualTunai, Transaksi } from '@kaswar/inti/skema';
import { api, GalatApi, segarkan } from '../api.ts';
import { pindah } from '../gerak.ts';
import { keranjang, useKeranjang } from '../keranjang.ts';
import { Argo, Ikon, kabari, Kepala, Tombol } from '../komponen.tsx';
import { useBelanja } from './Jual.tsx';

export function Bayar() {
  const h = useBelanja(), [uang, setUang] = useState(0), [jalan, setJalan] = useState(false);
  // Selama belum pasti, yang ditampilkan adalah yang sudah dikirim, bukan hitungan baru.
  const total = h.kirim?.total ?? h.total, diterima = h.kirim?.diterima ?? uang, sisa = diterima - total;
  if (!h.n && !h.kirim) return <Redirect to="/jual" replace />;

  const kirim = async () => {
    const j: JualTunai = h.kirim ?? { id: idBaru(), total, diterima, isi: h.isi.map(b => ({ barang_id: b.id, jumlah: b.jumlah })) };
    keranjang.tandaiKirim(j);
    setJalan(true);
    try {
      const t = await api<Transaksi>('POST', '/transaksi', j);
      keranjang.selesai(t);
      pindah('/jual/selesai', true);
    } catch (e) {
      const g = e as GalatApi;
      if (!g.ragu) keranjang.tandaiKirim(undefined);
      kabari(g.ragu ? 'Belum terkirim. Coba lagi, tidak akan tercatat dua kali.' : g.message);
    } finally {
      setJalan(false);
      void segarkan();
    }
  };
  const tambah = (n: number) => setUang(u => Math.min(u + n, 1_000_000_000));
  return <section className="pan">
    <div className="a">
      <div className="biru"><Kepala judul="Bayar" balik="/jual" /><div className="px"><div className="t5">{(h.kirim?.isi.length ?? h.n)} barang</div><div className="bs bsr"><Argo n={total} /></div></div></div>
      <div className="lb px">
        <div className="br"><span>Uang pembeli</span><b className="u20">{rupiah(diterima)}</b></div>
        <fieldset className="uu" disabled={!!h.kirim}>{[100, 50, 20, 10, 5, 2].map(u => <button key={u} onClick={() => tambah(u * 1000)}>{u}rb</button>)}
          <button className="lr" onClick={() => setUang(total)}>Uang pas</button><button className="lr" onClick={() => tambah(1000)}>1rb</button><button className="lr" onClick={() => setUang(0)}>Hapus</button></fieldset>
        <div className="t5">{sisa < 0 ? 'Masih kurang' : 'Kembalian'}</div><div className={'bs' + (sisa < 0 ? ' mr' : '')}><Argo n={Math.abs(sisa)} /></div>
        {h.kirim && !jalan && <p className="kot">Internet terputus sebelum ada jawaban. Tekan Kirim lagi, belanja ini tidak akan tercatat dua kali.</p>}
      </div>
    </div>
    <div className="kk"><Tombol t={jalan ? 'Menyimpan' : h.kirim ? 'Kirim lagi' : 'Selesai'} mati={jalan || sisa < 0} tekan={kirim} /></div>
  </section>;
}

export function Selesai() {
  const { terakhir: t } = useKeranjang();
  if (!t) return <Redirect to="/jual" replace />;
  return <section className="pan ms">
    <div className="bn"><Ikon n="check-circle-fill" />Kembaliannya</div>
    <div className="bs"><Argo n={(t.diterima ?? t.total) - t.total} dariNol /></div>
    <p>Belanja {rupiah(t.total)}, dibayar {rupiah(t.diterima ?? t.total)}</p>
    <img src={`${import.meta.env.BASE_URL}gambar/koin.webp`} alt="" />
    <Tombol t="Pembeli berikutnya" tekan={() => pindah('/jual', true)} />
  </section>;
}
