import { useState } from 'react';
import { angka, namaPulsa, rupiah, total } from '@kaswar/inti';
import { KATEGORI, type Barang } from '@kaswar/inti/skema';
import { useBarang } from '../api.ts';
import { gambarPulsa } from '../gambar.ts';
import { pindah, terbang } from '../gerak.ts';
import { keranjang, useKeranjang } from '../keranjang.ts';
import { Argo, Cari, cocok, Gambar, Ikon, Jumlah, kabari, Kepala, Keterangan, Tombol, useAlatScan } from '../komponen.tsx';

export function useBelanja() {
  const { data } = useBarang(), k = useKeranjang();
  const isi = (data ?? []).filter(b => k.isi[b.id]).map(b => ({ ...b, jumlah: k.isi[b.id]! }));
  return { isi, pulsa: k.pulsa, n: isi.length + k.pulsa.length, total: total(isi) + k.pulsa.reduce((n, p) => n + p.harga, 0), kirim: k.kirim };
}
/** Belanja yang belum pasti tercatat harus dibereskan dulu, supaya tidak tertukar dengan yang baru. */
export function tertahan(kirim: unknown) {
  if (kirim) { kabari((kirim as { cara?: string }).cara === 'qris' ? 'Masih ada QRIS yang menunggu dibayar.' : 'Belanja sebelumnya belum pasti tercatat. Kirim lagi dulu.'); pindah('/jual/bayar'); }
  return !!kirim;
}

export function Jual() {
  const { data = [] } = useBarang(), h = useBelanja(), k = useKeranjang();
  const [cari, setCari] = useState(''), [kat, setKat] = useState('Semua');
  useAlatScan(kode => {
    setCari('');
    const b = data.find(b => b.kode === kode);
    if (tertahan(h.kirim)) return;
    if (b) keranjang.tambah(b.id); else pindah(`/stok/baru?dari=jual&kode=${encodeURIComponent(kode)}`);
  });
  const ketuk = (b: Barang, e: HTMLElement) => { if (!tertahan(h.kirim)) { keranjang.tambah(b.id); terbang(e); } };
  const tampil = data.filter(b => cocok(b, cari) && (cari.trim() || kat === 'Semua' || b.kategori === kat));
  const pulsa = cari.trim() ? cari.toLowerCase().trim().split(/\s+/).every(x => 'pulsa paket data token listrik pln e-wallet ewallet tagihan'.includes(x)) : kat === 'Semua';
  return <section className="pan">
    <div className="a">
      <Kepala judul="Jual apa?" />
      <div className="px"><Cari isi={cari} ubah={setCari} scan="/jual/scan" /></div>
      <div className="kt">{['Semua', ...KATEGORI.filter(x => data.some(b => b.kategori === x))].map(x => <button key={x} className={kat === x ? 'on' : ''} aria-pressed={kat === x} onClick={() => setKat(x)}>{x}</button>)}</div>
      <div className="px bawah">
        <div className="gd">{pulsa && <button className={k.pulsa.length ? 'ad' : ''} onClick={() => tertahan(h.kirim) || pindah('/jual/pulsa')}><span><img src={gambarPulsa('pulsa')} alt="" draggable={false} /></span><b>Pulsa</b>dan token{k.pulsa.length > 0 && <em>{k.pulsa.length}</em>}</button>}
        {tampil.map(b => <button key={b.id} className={k.isi[b.id] ? 'ad' : ''} onClick={e => ketuk(b, e.currentTarget)}>
          <span><Gambar b={b} /></span><b>{rupiah(b.harga)}</b>{b.nama}{b.satuan === 'kg' && ' /kg'}{b.stok <= 0 && <u> habis</u>}{k.isi[b.id] && <em>{angka(k.isi[b.id]!)}</em>}
        </button>)}</div>
        {!data.length ? <div className="ksg"><img src={`${import.meta.env.BASE_URL}gambar/kardus.webp`} alt="" /><b>Belum ada barang</b><p>Scan barcode barang pertamamu. Nama dan gambarnya terisi sendiri kalau sudah dikenal.</p><Tombol t="Scan barang" tekan={() => pindah('/stok/scan')} /><Tombol jenis="sk" t="Ketik sendiri" tekan={() => pindah('/stok/baru')} /></div>
          : !tampil.length && !pulsa && <Keterangan>Tidak ada barang bernama "{cari}".</Keterangan>}
      </div>
    </div>
    {h.n > 0 && <div className="kr">
      <button className="kri" onClick={() => pindah('/jual/keranjang')}>{h.n} barang, lihat<b data-tuju><Argo n={h.total} /></b></button>
      <button className="ub" onClick={() => tertahan(h.kirim) || keranjang.batalKetuk()} aria-label="Batalkan ketukan terakhir"><Ikon n="arrow-counter-clockwise" /></button>
      <button className="go" onClick={() => pindah('/jual/bayar')}>Bayar</button>
    </div>}
  </section>;
}

export function Keranjang({ lebar }: { lebar?: boolean }) {
  const { isi, pulsa, n, total, kirim } = useBelanja();
  return <section className="pan">
    <div className="a">
      <Kepala judul="Keranjang" balik={lebar ? undefined : '/jual'}>{n > 0 && <button className="mrh kecil" onClick={() => tertahan(kirim) || keranjang.kosongkan()}>Kosongkan</button>}</Kepala>
      <div className="px">{isi.map(b => <div className="r" key={b.id}><Gambar b={b} /><div><b>{b.nama}</b>{rupiah(b.harga)}{b.satuan === 'kg' && ' per kg'}</div>
        <div className="st"><button onClick={() => tertahan(kirim) || keranjang.tambah(b.id, -1)} aria-label={`Kurangi ${b.nama}`}><Ikon n="minus" /></button>
          <Jumlah n={b.jumlah} label={`Jumlah ${b.nama}`} ubah={v => tertahan(kirim) || keranjang.setel(b.id, v)} />
          <button onClick={() => tertahan(kirim) || keranjang.tambah(b.id)} aria-label={`Tambah ${b.nama}`}><Ikon n="plus" /></button></div></div>)}
        {pulsa.map(p => <div className="r" key={p.id}><img src={gambarPulsa(p.jenis)} alt="" /><div><b>{namaPulsa(p)}</b>{rupiah(p.harga)}{p.nomor && `, ${p.nomor}`}</div><button className="kecil mrh" onClick={() => tertahan(kirim) || keranjang.hapusPulsa(p.id)} aria-label={`Hapus ${namaPulsa(p)}`}>Hapus</button></div>)}
        {!n && <Keterangan>Ketuk atau scan barang untuk mulai.</Keterangan>}</div>
    </div>
    <div className="kk"><div data-tuju={lebar || undefined}><span className="s">{n} barang</span><div className="bs"><Argo n={total} /></div></div><Tombol t="Bayar" mati={!n} tekan={() => pindah('/jual/bayar')} /></div>
  </section>;
}
