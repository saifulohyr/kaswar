import { useEffect, useState, type FormEvent } from 'react';
import { Redirect, useSearchParams } from 'wouter';
import { angka, bacaJumlah, idBaru } from '@kaswar/inti';
import { KATEGORI, type Barang, type Katalog, type UbahBarang } from '@kaswar/inti/skema';
import { api, GalatApi, klien, segarkan, useBarang, useStatus } from '../api.ts';
import { perkecil, SIAP, tebak } from '../gambar.ts';
import { pindah } from '../gerak.ts';
import { keranjang } from '../keranjang.ts';
import { Gambar, Ikon, kabari, Kepala, Tombol, useAlatScan } from '../komponen.tsx';

export function UbahBarang({ id }: { id: string }) {
  const { data } = useBarang(), b = data?.find(b => b.id === id);
  const [awal] = useState(b); // tidak ikut berubah saat daftar disegarkan, supaya isian tidak hilang
  if (!awal) return <Redirect to="/stok" replace />;
  return <Form awal={awal} />;
}

export function BarangBaru() {
  const [cari] = useSearchParams(), kode = cari.get('kode') || null, d = cari.get('dari');
  return <Form key={kode} kode={kode} dari={d === 'jual' || d === 'stok' ? d : undefined} />;
}

const uang = (s: string) => { const n = s.replace(/\D/g, '').slice(0, 9); return n && angka(Number(n)); };
const nilaiUang = (s: string) => Number(s.replace(/\D/g, ''));

function Form({ awal, kode = null, dari }: { awal?: Barang; kode?: string | null; dari?: 'jual' | 'stok' }) {
  const pemilik = useStatus().data?.peran === 'pemilik', tetap = !!awal && !pemilik, [kd, setKd] = useState(awal?.kode ?? kode);
  const [f, setF] = useState({
    nama: awal?.nama ?? '', harga: awal ? uang(String(awal.harga)) : '', beli: awal?.harga_beli != null ? angka(awal.harga_beli) : '', stok: awal ? angka(awal.stok).replace(/\./g, '') : '',
    satuan: awal?.satuan ?? 'pcs', min: awal ? angka(awal.batas_tipis).replace(/\./g, '') : '5', kategori: awal?.kategori ?? '', gambar: awal?.gambar ?? null,
  });
  const [foto, setFoto] = useState<Blob>(), [pilih, setPilih] = useState(false), [jalan, setJalan] = useState(false), [yakin, setYakin] = useState(false), [dikenal, setDikenal] = useState(false);
  const [id] = useState(() => awal?.id ?? idBaru()), [idStok, setIdStok] = useState(() => idBaru());
  useAlatScan(k => {
    if (kd) return kabari('Simpan dulu barang ini, baru scan yang lain.');
    setKd(k);
  });
  const isi = (x: Partial<typeof f>) => setF(f => ({ ...f, ...x }));
  const balik = dari ? `/${dari}/scan` : '/stok';

  useEffect(() => {
    if (awal || !kd) return;
    let batal = false;
    api<Katalog>('GET', `/katalog/${encodeURIComponent(kd)}`).then(k => {
      if (!k || batal) return;
      setDikenal(true);
      setF(f => (f.nama ? f : { ...f, nama: k.nama, satuan: k.satuan }));
    }, () => {}); // katalog hanya membantu, tanpa itu namanya tinggal diketik
    return () => { batal = true; };
  }, [awal, kd]);
  useEffect(() => () => { if (f.gambar?.startsWith('blob:')) URL.revokeObjectURL(f.gambar); }, [f.gambar]);

  const kategori = f.kategori || SIAP[f.gambar && f.gambar in SIAP ? f.gambar : tebak(f.nama) || 'kardus'] || 'Lainnya';
  const stok = f.stok.trim() ? (awal && awal.stok < 0 && f.stok.startsWith('-') ? awal.stok : bacaJumlah(f.stok)) : 0, min = f.min.trim() ? bacaJumlah(f.min) : 0;
  const siap = !!f.nama.trim() && nilaiUang(f.harga) > 0 && !!f.satuan.trim() && !Number.isNaN(stok) && !Number.isNaN(min);

  const simpan = async (e: FormEvent) => {
    e.preventDefault();
    if (!siap || jalan) return;
    setJalan(true);
    const data = {
      nama: f.nama.trim(), kategori: kategori as (typeof KATEGORI)[number], satuan: f.satuan.trim(), kode: kd, batas_tipis: min,
      ...(pemilik ? { harga_beli: f.beli ? nilaiUang(f.beli) : null } : {}),
      ...(f.gambar?.includes(':') ? {} : { gambar: f.gambar }), // foto dikirim terpisah
    };
    try {
      let b: Barang | undefined;
      if (awal) {
        b = await api<Barang>('PATCH', `/barang/${id}`, { ...data, ...(tetap ? {} : { harga: nilaiUang(f.harga) }), ...(!tetap && stok !== awal.stok ? { stok: { id: idStok, dari: awal.stok, jadi: stok } } : {}) } satisfies UbahBarang);
        setIdStok(idBaru());
      } else {
        try { b = await api<Barang>('POST', '/barang', { gambar: null, ...data, harga: nilaiUang(f.harga), id, stok }); } catch (e) {
          if ((e as GalatApi).galat !== 'sudah_tersimpan') throw e; // kiriman sebelumnya ternyata sampai
        }
      }
      if (foto) await api('PUT', `/barang/${id}/foto`, foto);
      await klien.cancelQueries({ queryKey: ['barang'] });
      if (b && !awal) klien.setQueryData<Barang[]>(['barang'], l => [...(l ?? []).filter(x => x.id !== id), b]);
      await segarkan().catch(() => {});
      if (dari === 'jual') keranjang.tambah(id);
      kabari(`${data.nama} tersimpan`);
      pindah(balik);
    } catch (e) { kabari((e as Error).message); setJalan(false); }
  };
  const hapus = async () => {
    if (!yakin) return setYakin(true);
    setJalan(true);
    try { await api('DELETE', `/barang/${id}`); await segarkan(); kabari(`${awal!.nama} dihapus`); pindah('/stok'); } catch (e) { kabari((e as Error).message); setJalan(false); }
  };

  if (pilih) return <PilihGambar nama={f.nama} kini={f.gambar} tutup={() => setPilih(false)}
    ambil={(gambar, foto) => { isi({ gambar }); setFoto(foto); setPilih(false); }} />;
  return <form className="pan" onSubmit={simpan} autoComplete="off">
    <div className="a"><Kepala judul={awal ? 'Ubah barang' : 'Barang baru'} balik={balik} />
      <div className="px fm">
        <button type="button" className="kpl" onClick={() => setPilih(true)}><Gambar b={{ id, nama: f.nama, gambar: f.gambar }} /><div><b>{awal ? awal.nama : kd ? (dikenal ? 'Barang dikenali' : 'Belum ada di katalog') : 'Tanpa barcode'}</b>{kd ? `Kode ${kd}` : 'Dijual dengan mengetuk gambarnya'}<u><Ikon n="image" />Ganti gambar</u></div></button>
        <label>Nama barang<input value={f.nama} maxLength={60} onChange={e => isi({ nama: e.target.value })} placeholder="Contoh: Kerupuk udang" /></label>
        <div className="d2"><label>Harga jual<input inputMode="numeric" value={f.harga} disabled={tetap} onChange={e => isi({ harga: uang(e.target.value) })} placeholder="Rp" /></label>
          <label>{awal ? 'Stok sekarang' : 'Jumlah stok'}<input inputMode="decimal" value={f.stok} disabled={tetap} onChange={e => isi({ stok: e.target.value })} placeholder="0" /></label></div>
        {tetap && <p className="s">Harga dan stok hanya bisa diubah pemilik. Barang baru datang? Pakai Isi stok.</p>}
        <div className="d2">{pemilik && <label>Harga beli<input inputMode="numeric" value={f.beli} onChange={e => isi({ beli: uang(e.target.value) })} placeholder="Boleh kosong" /></label>}
          <label>Satuan<input value={f.satuan} maxLength={16} list="satuan" onChange={e => isi({ satuan: e.target.value })} /></label><datalist id="satuan">{['pcs', 'bungkus', 'kg', 'botol', 'sachet', 'renceng', 'dus'].map(s => <option key={s}>{s}</option>)}</datalist></div>
        <div className="d2"><label>Ingatkan stok tinggal<input inputMode="decimal" value={f.min} onChange={e => isi({ min: e.target.value })} /></label>
          <label>Kategori<select value={kategori} onChange={e => isi({ kategori: e.target.value })}>{KATEGORI.map(k => <option key={k}>{k}</option>)}</select></label></div>
      </div></div>
    <div className="kk"><Tombol t={jalan ? 'Menyimpan' : dari ? 'Simpan, lanjut scan' : 'Simpan'} mati={!siap || jalan} />{awal && pemilik && <Tombol jenis="sk mrh" t={yakin ? 'Tekan sekali lagi untuk menghapus' : 'Hapus barang'} tekan={hapus} mati={jalan} />}</div>
  </form>;
}

function PilihGambar({ nama, kini, ambil, tutup }: { nama: string; kini: string | null; ambil: (g: string | null, foto?: Blob) => void; tutup: () => void }) {
  const foto = async (f?: File) => {
    if (!f) return;
    try { const b = await perkecil(f); ambil(URL.createObjectURL(b), b); } catch { kabari('Foto ini tidak bisa dibuka. Coba foto lain.'); }
  };
  return <section className="pan"><div className="a">
    <div className="at"><button className="bl" onClick={tutup} aria-label="Kembali"><Ikon n="arrow-left" /></button><h1>Pilih gambar</h1></div>
    <div className="px bawah"><div className="gb2"><label className="fto"><input type="file" accept="image/*" aria-label="Foto barang" onChange={e => foto(e.target.files?.[0])} /><Ikon n="camera" /><b>Foto sendiri</b>Kamera atau galeri</label>
      <button onClick={() => ambil('polos')}><Gambar b={{ nama, gambar: 'polos' }} /><b>Pakai nama</b>Kemasan bertulis nama</button></div>
      <h2 className="jd">Gambar siap pakai</h2>
      <div className="gd">{Object.keys(SIAP).map(k => <button key={k} className={kini === k ? 'ad' : ''} aria-label={k} onClick={() => ambil(k)}><span><Gambar b={{ nama: k, gambar: k }} /></span></button>)}</div>
    </div></div></section>;
}
