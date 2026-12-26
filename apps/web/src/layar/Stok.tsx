import { useState } from 'react';
import { angka, rupiah } from '@kaswar/inti';
import type { Barang } from '@kaswar/inti/skema';
import { api, segarkan, useBarang } from '../api.ts';
import { pindah } from '../gerak.ts';
import { Cari, cocok, Gambar, Ikon, Kepala, Keterangan, Qr, tanda, Tombol, useAlatScan, useKerja } from '../komponen.tsx';

const urutan = (b: Barang) => (b.stok <= 0 ? 0 : tanda(b) ? 1 : 2);

const sebut = (l: Barang[]) => (l.length < 3 ? l.map(b => b.nama).join(' dan ') : `${l[0]!.nama}, ${l[1]!.nama}, dan ${l.length - 2} barang lain`);
/** Kalimat tentang barang yang habis dan menipis, atau kosong kalau semuanya cukup. */
export function kurang(data: Barang[]) {
  const l = data.filter(tanda), habis = l.filter(b => b.stok <= 0), tipis = l.filter(b => b.stok > 0);
  return l.length ? <>{habis.length > 0 && <><b>{sebut(habis)}</b> habis. </>}{tipis.length > 0 && <><b>{sebut(tipis)}</b> menipis.</>}</> : null;
}

export function Stok() {
  const { data = [] } = useBarang(), [cari, setCari] = useState('');
  useAlatScan(kode => { setCari(''); const b = data.find(b => b.kode === kode); pindah(b ? `/stok/${b.id}` : `/stok/baru?kode=${encodeURIComponent(kode)}`); });
  const tampil = data.filter(b => cocok(b, cari)).sort((a, b) => urutan(a) - urutan(b)), perlu = kurang(data);
  return <section className="pan">
    <div className="a"><Kepala judul="Stok">{data.some(b => berlabel(b) || !b.kode) && <button className="kc pu" onClick={() => pindah('/stok/label')}><Ikon n="qr-code" />Label QR</button>}</Kepala>
      <div className="px"><Cari isi={cari} ubah={setCari} scan="/stok/scan" contoh={data.length ? `Cari dari ${data.length} barang` : undefined} />
        {perlu && !cari && <div className="dlm blj"><p>{perlu}</p><button className="bt" onClick={() => pindah('/stok/belanja')}><Ikon n="shopping-cart" />Daftar belanja</button></div>}
        {tampil.map(b => <button className="r" key={b.id} onClick={() => pindah(`/stok/${b.id}`)}><Gambar b={b} /><div><b>{b.nama}</b>Jual {rupiah(b.harga)}</div><strong>{angka(b.stok)} {b.satuan}{tanda(b) && <small className="mr">{tanda(b)}</small>}</strong></button>)}
        {!tampil.length && <Keterangan>{data.length ? `Tidak ada barang bernama "${cari}".` : 'Belum ada barang. Mulai dengan scan barcode-nya.'}</Keterangan>}
      </div></div>
    <div className="kk db"><Tombol t="Scan barang" tekan={() => pindah('/stok/scan')} /><Tombol jenis="tb pu" t="Ketik" tekan={() => pindah('/stok/baru')} /></div>
  </section>;
}

/** Kode buatan Kaswar, ditempel di rak untuk barang yang tidak punya barcode. */
const berlabel = (b: Barang) => !!b.kode?.startsWith('KW-');

export function Label() {
  const { data = [] } = useBarang(), [jalan, kerja] = useKerja();
  const jadi = data.filter(berlabel), belum = data.filter(b => !b.kode);
  const buat = (isi: Barang[]) => kerja(async () => {
    try { for (const b of isi) await api('PATCH', `/barang/${b.id}`, { kode: 'KW-' + crypto.randomUUID().slice(0, 8).toUpperCase() }); } finally { await segarkan(); }
  });
  return <section className="pan">
    <div className="a"><Kepala judul="Label QR" balik="/stok" /><div className="px bawah">
      {jadi.length > 0 && <div className="lembar">{jadi.map(b => <figure key={b.id}><Qr isi={b.kode!} label={`Label ${b.nama}`} /><b>{b.nama}</b></figure>)}</div>}
      {belum.length > 0 && <><h2 className="jd">Belum punya label</h2>{belum.map(b => <button className="r" key={b.id} disabled={jalan} onClick={() => void buat([b])}><Gambar b={b} /><div><b>{b.nama}</b>Tanpa barcode</div><strong>Buat</strong></button>)}</>}
      {!jadi.length && !belum.length && <Keterangan>Semua barangmu sudah punya barcode.</Keterangan>}
    </div></div>
    <div className="kk">{jadi.length > 0 && <Tombol t="Cetak label" tekan={() => print()} />}{belum.length > 1 && <Tombol jenis={jadi.length ? 'sk' : 'tb'} t="Buat semua" mati={jalan} tekan={() => void buat(belum)} />}</div>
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
