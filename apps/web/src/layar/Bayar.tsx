import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Redirect } from 'wouter';
import { idBaru, rupiah } from '@kaswar/inti';
import { CARA } from '@kaswar/inti/struk';
import type { Jual, Transaksi, TransaksiTunggu } from '@kaswar/inti/skema';
import { api, GalatApi, klien, segarkan, useKasbon, useShift, useStatus } from '../api.ts';
import { kring, pindah } from '../gerak.ts';
import { keranjang, useKeranjang } from '../keranjang.ts';
import { Argo, Ikon, kabari, Kepala, Keterangan, Qr, Tombol, useKerja } from '../komponen.tsx';
import { useBelanja } from './Jual.tsx';
import { Janji, OrangBaru } from './Kasbon.tsx';
import { BukaShift } from './Uang.tsx';

const beres = (t: Transaksi) => { keranjang.selesai(t); void segarkan(); pindah('/jual/selesai', true); };

export function Bayar() {
  const h = useBelanja(), s = useStatus().data!, { data: shift } = useShift(), { data: kasbon = [] } = useKasbon();
  const [pilih, setPilih] = useState<Jual['cara']>('tunai'), [uang, setUang] = useState(0), [orang, setOrang] = useState<string>(), [baru, setBaru] = useState(false), [jalan, setJalan] = useState(false), [kerjaan, kerja] = useKerja();
  // Selama belum pasti, yang ditampilkan adalah yang sudah dikirim, bukan hitungan baru.
  const k = h.kirim, total = k?.total ?? h.total, cara = k?.cara ?? pilih, diterima = k?.diterima ?? uang, sisa = diterima - total, siapa = kasbon.find(o => o.id === (k?.orang_id ?? orang));
  if (!h.n && !k) return <Redirect to="/jual" replace />;
  if (shift === null && !k) return <BukaShift />;
  if (baru) return <OrangBaru dariBayar tutup={() => setBaru(false)} jadi={id => { setOrang(id); setBaru(false); }} />;

  const kirim = async (c = cara) => {
    const j: Jual = k ?? { id: idBaru(), total, cara: c, diterima: c === 'tunai' ? diterima : null, orang_id: c === 'kasbon' ? orang! : null, isi: h.isi.map(b => ({ barang_id: b.id, jumlah: b.jumlah })) };
    keranjang.tandaiKirim(j);
    setJalan(true);
    try {
      const t = await api<Transaksi>('POST', '/transaksi', j);
      if (t.status === 'tunggu') klien.setQueryData(['tunggu', j.id], undefined); else beres(t);
    } catch (e) {
      const g = e as GalatApi;
      if (!g.ragu) keranjang.tandaiKirim(undefined);
      kabari(g.ragu ? 'Belum terkirim. Coba lagi, tidak akan tercatat dua kali.' : g.message);
      void segarkan();
    } finally { setJalan(false); }
  };
  const ganti = (c: Jual['cara']) => {
    if (c === cara || jalan || kerjaan) return;
    if (k?.cara === 'qris') return void kerja(async () => { await urungkan(k.id); setPilih(c); });
    if (k) return kabari('Belanja ini belum pasti tercatat. Kirim lagi dulu.');
    setPilih(c);
    if (c === 'qris' && s.qris) void kirim(c);
  };
  const tambah = (n: number) => setUang(u => Math.min(u + n, 1_000_000_000));
  return <section className="pan">
    <div className="a">
      <div className="biru melar"><Kepala judul="Bayar" tutup={() => (k?.cara === 'qris' && !jalan ? void kerja(async () => { await urungkan(k.id); pindah('/jual'); }) : pindah('/jual'))} /><div className="px"><div className="t5">{(k?.isi.length ?? h.n)} barang</div><div className="bs bsr"><Argo n={total} /></div></div></div>
      <div className="lb px">
        <div className="sg trg cara">{(['tunai', 'qris', 'kasbon'] as const).map(c => <button key={c} className={c === cara ? 'on' : ''} aria-pressed={c === cara} onClick={() => ganti(c)}>{CARA[c]}</button>)}</div>
        {cara === 'tunai' && <><div className="br"><span>Uang pembeli</span><b className="u20">{rupiah(diterima)}</b></div>
          <fieldset className="uu" disabled={!!k}>{[100, 50, 20, 10, 5, 2].map(u => <button key={u} onClick={() => tambah(u * 1000)}>{u}rb</button>)}
            <button className="lr" onClick={() => setUang(total)}>Uang pas</button><button className="lr" onClick={() => tambah(1000)}>1rb</button><button className="lr" onClick={() => setUang(0)}>Hapus</button></fieldset>
          <div className="t5">{sisa < 0 ? 'Masih kurang' : 'Kembalian'}</div><div className={'bs' + (sisa < 0 ? ' mr' : '')}><Argo n={Math.abs(sisa)} /></div></>}
        {cara === 'qris' && !s.qris && !k && <><Keterangan>Warung ini belum memasang QRIS.</Keterangan>{s.peran === 'pemilik' && <Tombol jenis="sk" t="Pasang QRIS" tekan={() => pindah('/menu/qris')} />}</>}
        {k?.cara === 'qris' && !jalan && <Tunggu key={k.id} j={k} notif={s.notif} kirim={kirim} />}
        {cara === 'kasbon' && !k && <>{kasbon.map(o => <button className="r" key={o.id} aria-pressed={o.id === orang} onClick={() => setOrang(o.id)}><span className={'bl' + (o.id === orang ? ' cek' : '')}><Ikon n={o.id === orang ? 'check' : 'user'} /></span><div><b>{o.nama}</b><Janji o={o} /></div><strong>{rupiah(o.utang)}</strong></button>)}
          <button className="r" onClick={() => setBaru(true)}><span className="bl"><Ikon n="plus" /></span><div><b>Orang baru</b>Belum pernah ngutang</div></button></>}
        {k && k.cara !== 'qris' && !jalan && <p className="kot">Internet terputus sebelum ada jawaban. Tekan Kirim lagi, belanja ini tidak akan tercatat dua kali.</p>}
      </div>
    </div>
    {cara !== 'qris' && <div className="kk"><Tombol t={jalan ? 'Menyimpan' : k ? 'Kirim lagi' : cara === 'kasbon' ? `Catat kasbon ${siapa?.nama ?? ''}` : 'Selesai'} mati={jalan || !k && (cara === 'tunai' ? sisa < 0 : !siapa)} tekan={() => void kirim()} /></div>}
  </section>;
}

/** Kalau uangnya ternyata baru saja masuk, transaksinya tetap diselesaikan. */
async function urungkan(id: string) {
  const t = await api<Transaksi>('GET', `/transaksi/${id}`).catch(e => { if ((e as GalatApi).galat === 'tidak_ada') return undefined; throw e; });
  if (t?.status === 'selesai') { beres(t); throw new Error('Uangnya sudah masuk, jadi belanja ini selesai.'); }
  if (t?.status === 'tunggu') await api('POST', `/transaksi/${id}/batal`);
  keranjang.tandaiKirim(undefined);
}

function Tunggu({ j, notif, kirim }: { j: Jual; notif: boolean; kirim: () => void }) {
  const { data: t, error } = useQuery({ queryKey: ['tunggu', j.id], queryFn: () => api<TransaksiTunggu>('GET', `/transaksi/${j.id}`), refetchInterval: 2500, refetchIntervalInBackground: true, staleTime: 0, gcTime: 0 }), [jalan, kerja] = useKerja(), sudah = useRef(false);
  const selesai = (t: Transaksi) => { if (!sudah.current) { sudah.current = true; kring(); beres(t); } };
  useEffect(() => {
    if (t?.status === 'selesai') selesai(t);
    if (t?.status === 'batal') { keranjang.tandaiKirim(undefined); kabari('Pembayaran ini sudah dibatalkan.'); }
  }, [t]);
  if ((error as GalatApi | null)?.galat === 'tidak_ada') return <><Keterangan>Internet terputus sebelum QR-nya dibuat.</Keterangan><Tombol t="Kirim lagi" tekan={kirim} /></>;
  if (!t?.qr) return <Keterangan>{error ? error.message : 'Membuat QR'}</Keterangan>;
  return <><Qr isi={t.qr} label={`QRIS ${rupiah(j.total)}`} />
    {t.uang ? <p className="kot"><b>Uang {rupiah(j.total)} baru saja masuk,</b> tapi ada pembeli lain dengan total yang sama. Pastikan orangnya, lalu tekan tombol di bawah.</p>
      : <p className="sr rapat">{notif ? 'Menunggu uang masuk. Layar ini selesai sendiri.' : 'Lihat dulu uangnya di aplikasi QRIS sebelum menekan tombol. Jangan percaya screenshot.'}</p>}
    <Tombol t="Sudah dicek, uang masuk" mati={jalan} tekan={() => void kerja(async () => selesai(await api<Transaksi>('POST', `/transaksi/${j.id}/dicek`)))} /></>;
}

export function Selesai() {
  const { terakhir: t } = useKeranjang(), { data: kasbon } = useKasbon();
  if (!t) return <Redirect to="/jual" replace />;
  const utang = kasbon?.find(o => o.id === t.orang_id)?.utang;
  const [judul, n, teks, gambar] = t.cara === 'qris' ? ['Uang masuk', t.total, 'Lewat QRIS', 'spiker'] as const
    : t.cara === 'kasbon' ? ['Kasbon dicatat', t.total, `Kasbon ${t.orang}${utang ? ` jadi ${rupiah(utang)}` : ''}`, 'koin'] as const
      : ['Kembaliannya', (t.diterima ?? t.total) - t.total, `Belanja ${rupiah(t.total)}, dibayar ${rupiah(t.diterima ?? t.total)}`, 'koin'] as const;
  return <section className="pan ms">
    <div className="bn"><Ikon n="check-circle-fill" />{judul}</div><div className="bs"><Argo n={n} dariNol /></div><p>{teks}</p>
    <img src={`${import.meta.env.BASE_URL}gambar/${gambar}.webp`} alt="" />
    <Tombol t="Pembeli berikutnya" tekan={() => pindah('/jual', true)} /><Tombol jenis="sk pol" t="Struk" tekan={() => pindah(`/riwayat/${t.id}`)} />
  </section>;
}
