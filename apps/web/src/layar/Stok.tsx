import { useState } from 'react';
import { angka, rupiah } from '@kaswar/inti';
import type { Barang } from '@kaswar/inti/skema';
import { useBarang } from '../api.ts';
import { pindah } from '../gerak.ts';
import { Cari, cocok, Gambar, Ikon, Kepala, Keterangan, tanda, Tombol, useAlatScan } from '../komponen.tsx';

const urutan = (b: Barang) => (b.stok <= 0 ? 0 : tanda(b) ? 1 : 2);

export function Stok() {
  const { data = [] } = useBarang(), [cari, setCari] = useState('');
  useAlatScan(kode => { setCari(''); const b = data.find(b => b.kode === kode); pindah(b ? `/stok/${b.id}` : `/stok/baru?kode=${encodeURIComponent(kode)}`); });
  const tampil = data.filter(b => cocok(b, cari)).sort((a, b) => urutan(a) - urutan(b)), tipis = data.filter(tanda).length;
  return <section className="pan">
    <div className="a"><Kepala judul="Stok"><span className="s">{data.length} barang</span></Kepala>
      <div className="px"><Cari isi={cari} ubah={setCari} scan="/stok/scan" /><div className="jr" />
        {tipis > 0 && !cari && <button className="r" onClick={() => pindah('/stok/belanja')}><span className="bl"><Ikon n="shopping-cart" /></span><div><b>Daftar belanja</b>{tipis} barang habis atau menipis</div><Ikon n="caret-right" /></button>}
        {tampil.map(b => <button className="r" key={b.id} onClick={() => pindah(`/stok/${b.id}`)}><Gambar b={b} /><div><b>{b.nama}</b>Jual {rupiah(b.harga)}</div><strong>{angka(b.stok)} {b.satuan}{tanda(b) && <small className="mr">{tanda(b)}</small>}</strong></button>)}
        {!tampil.length && <Keterangan>{data.length ? `Tidak ada barang bernama "${cari}".` : 'Belum ada barang. Mulai dengan scan barcode-nya.'}</Keterangan>}
      </div></div>
    <div className="kk db"><Tombol t="Scan barang" tekan={() => pindah('/stok/scan')} /><Tombol jenis="tb pu" t="Ketik" tekan={() => pindah('/stok/baru')} /></div>
  </section>;
}

export function Belanja() {
  const { data = [] } = useBarang(), [sudah, setSudah] = useState<string[]>([]);
  const isi = data.filter(tanda).sort((a, b) => urutan(a) - urutan(b)), beli = (b: Barang) => Math.max(10, Math.ceil(b.batas_tipis * 3));
  const teks = 'Belanja warung:\n' + isi.filter(b => !sudah.includes(b.id)).map(b => `- ${b.nama} ${beli(b)} ${b.satuan}`).join('\n');
  return <section className="pan">
    <div className="a"><Kepala judul="Daftar belanja" balik="/stok" /><div className="px">
      {isi.map(b => { const s = sudah.includes(b.id); return <button className="r" key={b.id} aria-pressed={s} onClick={() => setSudah(s ? sudah.filter(x => x !== b.id) : [...sudah, b.id])}><span className={'bl' + (s ? ' cek' : '')}>{s && <Ikon n="check" />}</span><div><b>{b.nama}</b>Sisa {angka(b.stok)} {b.satuan}</div><strong>beli {beli(b)}</strong></button>; })}
      {!isi.length && <Keterangan>Semua stok masih cukup.</Keterangan>}
    </div></div>
    {isi.length > 0 && <div className="kk"><a className="tb" href={`https://wa.me/?text=${encodeURIComponent(teks)}`} target="_blank" rel="noreferrer">Kirim ke WhatsApp</a><Tombol jenis="sk" t="Barang sudah datang, scan" tekan={() => pindah('/stok/scan')} /></div>}
  </section>;
}
