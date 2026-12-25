import { useState } from 'react';
import { angka, rupiah } from '@kaswar/inti';
import { api, GalatApi, segarkan, useBarang } from '../api.ts';
import { bip, pindah } from '../gerak.ts';
import { useKamera } from '../kamera.ts';
import { keranjang, stokMasuk, useKeranjang } from '../keranjang.ts';
import { Gambar, Ikon, Jumlah, kabari, Keterangan, Tombol, useAlatScan } from '../komponen.tsx';
import { tertahan, useBelanja } from './Jual.tsx';

export function Scan({ mode }: { mode: 'jual' | 'stok' }) {
  const jual = mode === 'jual', { data } = useBarang(), h = useBelanja(), k = useKeranjang(), [jalan, setJalan] = useState(false);
  const terima = (kode: string) => {
    if (!data || jalan) return;
    if (jual && tertahan(h.kirim)) return;
    if (!jual && k.kirimStok) return kabari('Stok sebelumnya belum pasti tersimpan. Kirim lagi dulu.');
    bip();
    navigator.vibrate?.(40);
    const b = data.find(b => b.kode === kode);
    if (!b) return pindah(`/stok/baru?dari=${mode}&kode=${encodeURIComponent(kode)}`);
    if (jual) keranjang.tambah(b.id); else stokMasuk.tambah(b.id);
  };
  useAlatScan(terima);
  const { video, salah, senter, gantiSenter } = useKamera(terima);

  const simpan = async () => {
    const kirim = k.kirimStok ?? { isi: k.masuk };
    stokMasuk.tandaiKirim(kirim);
    setJalan(true);
    try {
      await api('POST', '/stok', kirim);
      stokMasuk.selesai();
      kabari(`Stok ${kirim.isi.length} barang bertambah`);
      pindah('/stok');
    } catch (e) {
      const g = e as GalatApi;
      if (!g.ragu) stokMasuk.tandaiKirim(undefined);
      kabari(g.ragu ? 'Belum terkirim. Coba lagi, tidak akan tercatat dua kali.' : g.message);
    } finally { setJalan(false); void segarkan(); }
  };
  const barang = new Map((data ?? []).map(b => [b.id, b]));
  // Yang baru di-scan paling atas.
  const urut = [...new Set([...k.ketuk].reverse()), ...Object.keys(k.isi)];
  const belanja = [...new Set(urut)].flatMap(id => h.isi.find(b => b.id === id) ?? []);
  return <section className="pan">
    <div className="sn">
      <div className="at"><button className="bl" onClick={() => pindah('/' + mode)} aria-label="Kembali"><Ikon n="arrow-left" /></button><h1>Scan barang</h1>
        {senter !== undefined && <button className={'bl' + (senter ? ' on' : '')} onClick={gantiSenter} aria-label="Senter" aria-pressed={senter}><Ikon n="flashlight" /></button>}</div>
      <div className="sg"><button className={jual ? 'on' : ''} aria-pressed={jual} onClick={() => pindah('/jual/scan', true)}>Jualan</button><button className={jual ? '' : 'on'} aria-pressed={!jual} onClick={() => pindah('/stok/scan', true)}>Isi stok</button></div>
      {salah ? <p className="kms">{salah}</p> : <div className="vf"><video ref={video} muted playsInline /><i /><i /><i /><i /></div>}
    </div>
    <div className="a"><div className="px" aria-live="polite">
      {jual ? belanja.map(b => <div className="r" key={b.id}><Gambar b={b} /><div><b>{b.nama}</b>{rupiah(b.harga)} x {angka(b.jumlah)}</div><strong>{angka(Math.round(b.harga * b.jumlah))}</strong></div>)
        : k.masuk.map(m => { const b = barang.get(m.barang_id); return b && <div className="r" key={m.barang_id}><Gambar b={b} /><div><b>{b.nama}</b>Stok jadi {angka(b.stok + m.jumlah)} {b.satuan}</div><Jumlah n={m.jumlah} label={`Jumlah masuk ${b.nama}`} ubah={v => stokMasuk.setel(b.id, v)} /></div>; })}
      {!(jual ? belanja : k.masuk).length && <Keterangan>{jual ? 'Arahkan kamera ke barcode. Barang langsung masuk keranjang.' : 'Barang yang sudah ada stoknya bertambah, yang baru tinggal diisi harganya.'}</Keterangan>}
    </div></div>
    {jual ? h.n > 0 && <div className="kk"><Tombol t={`Bayar ${rupiah(h.total)}`} tekan={() => pindah('/jual/bayar')} /></div>
      : k.masuk.length > 0 && <div className="kk"><Tombol t={jalan ? 'Menyimpan' : k.kirimStok ? 'Kirim lagi' : `Simpan stok ${k.masuk.length} barang`} mati={jalan} tekan={simpan} /></div>}
  </section>;
}
