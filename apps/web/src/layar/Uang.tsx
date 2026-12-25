import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { angka, idBaru, rupiah } from '@kaswar/inti';
import type { Laporan as DataLaporan, Setoran as DataSetoran, Shift } from '@kaswar/inti/skema';
import { api, klien, segarkan, useRiwayat, useShift, useStatus } from '../api.ts';
import { pindah } from '../gerak.ts';
import type { IKON } from '../ikon.ts';
import { Argo, Gambar, Ikon, IsiUang, jam, kabari, Kepala, Keterangan, Tombol, useKerja } from '../komponen.tsx';
import { inisial, segarkanStatus } from './Akun.tsx';
import { BarisTransaksi } from './Riwayat.tsx';

// Sama dengan yang dipakai server: di luar zona Indonesia, dihitung menurut Jakarta.
const zona = /^Asia\/(Jakarta|Pontianak|Makassar|Jayapura)$/.exec(Intl.DateTimeFormat().resolvedOptions().timeZone)?.[0] ?? 'Asia/Jakarta';
type Rentang = 'hari' | 'minggu' | 'bulan';
const useLaporan = (r: Rentang, boleh = true, tgl = '') => useQuery({ queryKey: ['laporan', r, tgl], queryFn: () => api<DataLaporan>('GET', `/laporan?rentang=${r}&zona=${encodeURIComponent(zona)}${tgl && `&tanggal=${tgl}`}`), enabled: boleh, refetchInterval: 60_000 });

const pintas = (pemilik: boolean): [string, string, keyof typeof IKON][] => [['/riwayat', 'Riwayat', 'receipt-fill'],
  pemilik ? ['/laporan', 'Laporan', 'chart-bar-fill'] : ['/stok/belanja', 'Belanja', 'shopping-cart-fill'], ['/shift', 'Shift', 'wallet-fill'], ['/kas-keluar', 'Kas keluar', 'hand-coins-fill']];

// --- tanggal ditulis 2026-12-26, dan dihitung sebagai UTC supaya tidak bergeser oleh jam HP ---
const hariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: zona });
const geser = (t: string, n: number) => new Date(Date.parse(t) + n * 86_400_000).toISOString().slice(0, 10);
const tulis = (t: string, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('id-ID', { ...o, timeZone: 'UTC' });

/** Tujuh hari berderet, dan kalender untuk yang lebih lama. Kosong berarti hari ini, supaya ikut berganti lewat tengah malam. */
function PilihTanggal({ tgl, ubah }: { tgl: string; ubah: (t: string) => void }) {
  const kini = hariIni(), [ujung, setUjung] = useState(''), jauh = (t: string) => t < geser(kini, -6), akhir = !tgl || !jauh(tgl) ? kini : ujung >= tgl ? ujung : tgl;
  const dariKalender = (t: string) => { if (!t || t > kini) return; if (jauh(t)) setUjung(t); ubah(t === kini ? '' : t); };
  return <div className="tgl" role="group" aria-label="Pilih tanggal">{Array.from({ length: 7 }, (_, i) => geser(akhir, i - 6)).map(t => { const on = t === (tgl || kini);
    return <button key={t} className={on ? 'on' : ''} aria-pressed={on} aria-label={tulis(t, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => ubah(t === kini ? '' : t)}>{tulis(t, { weekday: 'short' })}<b>{tulis(t, { day: 'numeric' })}</b></button>; })}
    <label><Ikon n="calendar" /><input type="date" aria-label="Tanggal lain" max={kini} value={tgl || kini} onChange={e => dariKalender(e.target.value)} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* browser lama membukanya sendiri */ } }} /></label></div>;
}

export function Beranda() {
  const [tgl, setTgl] = useState('');
  const s = useStatus().data!, pemilik = s.peran === 'pemilik', { data: shift } = useShift(), { data: l, error } = useLaporan('hari', pemilik, tgl), { data: t = [] } = useRiwayat();
  const [atas, besar, dua] = pemilik ? [tgl ? `Uang masuk ${tulis(tgl, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Uang masuk hari ini', (l?.masuk_tunai ?? 0) + (l?.masuk_qris ?? 0), [['Tunai', tgl && !l ? '-' : rupiah(l?.masuk_tunai ?? 0)], ['QRIS', tgl && !l ? '-' : rupiah(l?.masuk_qris ?? 0)]]] as const
    : ['Uang di laci seharusnya', shift?.seharusnya ?? 0, [['Shift', shift ? `${shift.kasir}, ${jam(shift.dibuka)}` : 'Belum dibuka'], ['QRIS shift ini', rupiah(shift?.qris ?? 0)]]] as const;
  return <section className="pan"><div className="a">
    <div className="biru"><Kepala judul={s.warung}><button className="bl tebal" onClick={() => pindah('/menu')} aria-label={`Menu ${s.orang}`}>{inisial(s.orang!)}</button></Kepala>
      <div className="px"><div className="t5">{atas}</div><div className="bs">{tgl && !l ? '-' : <Argo n={besar} />}</div><div className="d2 rng">{dua.map(([a, b]) => <div key={a}>{a}<b>{b}</b></div>)}</div></div></div>
    <div className="lb px">{pemilik && <PilihTanggal tgl={tgl} ubah={setTgl} />}
    {tgl ? <><Rincian key={tgl} l={l} r="hari" error={error} lalu /><Tombol jenis="sk" t="Kembali ke hari ini" tekan={() => setTgl('')} /></> : <>
      <div className="mn">{pintas(pemilik).map(([ke, n, i]) => <button key={ke} onClick={() => pindah(ke)}><i><Ikon n={i} /></i>{n}</button>)}</div>
      {shift === null && <button className="r" onClick={() => pindah('/shift')}><span className="bl"><Ikon n="wallet" /></span><div><b>Buka shift</b>Belum ada yang jaga. Hitung uang di laci dulu.</div><Ikon n="caret-right" /></button>}
      <h2 className="jd">Barusan</h2>{t.slice(0, 5).map(t => <BarisTransaksi key={t.id} t={t} />)}{!t.length && <Keterangan>Belum ada transaksi.</Keterangan>}</>}
    </div></div></section>;
}

export function BukaShift({ balik }: { balik?: string }) {
  const [awal, setAwal] = useState<number>(), [jalan, kerja] = useKerja(), [id] = useState(idBaru);
  const kirim = (e: FormEvent) => { e.preventDefault(); if (awal !== undefined) void kerja(async () => { klien.setQueryData(['shift'], await api<Shift>('POST', '/shift', { id, uang_awal: awal })); if (balik) pindah('/jual'); }); };
  return <form className="pan" onSubmit={kirim} autoComplete="off"><div className="a"><Kepala judul="Buka shift" balik={balik} /><div className="px fm"><p className="kot">Hitung uang di laci sebelum mulai. Nanti dicocokkan saat tutup shift.</p><IsiUang label="Uang di laci sekarang" n={awal} ubah={setAwal} /></div></div>
    <div className="kk"><Tombol t="Mulai jaga" mati={awal === undefined || jalan} /></div></form>;
}

const Br = ({ a, b, jm }: { a: string; b: string; jm?: boolean }) => <div className={'br' + (jm ? ' jm' : '')}><span>{a}</span><b>{b}</b></div>;
export const selisih = (n: number) => (n ? `${n > 0 ? '+' : '-'}${angka(Math.abs(n))}` : 'Cocok');

export function LayarShift() {
  const { data: s } = useShift(), [akhir, setAkhir] = useState<number>(), [hasil, setHasil] = useState<DataSetoran>(), [jalan, kerja] = useKerja();
  if (hasil) return <main className="pan"><div className="a"><Kepala judul="Shift ditutup" /><div className="px"><div className="s">Selisih uang laci</div><div className={'bs' + (hasil.uang_akhir < hasil.seharusnya ? ' mr' : '')}>{selisih(hasil.uang_akhir - hasil.seharusnya)}</div>
    <div className="kot"><Br a="Seharusnya" b={rupiah(hasil.seharusnya)} /><Br a="Dihitung" b={rupiah(hasil.uang_akhir)} /></div></div></div>
    <div className="kk"><Tombol t="Ganti yang jaga" mati={jalan} tekan={() => kerja(async () => { await api('POST', '/ganti-orang'); await segarkanStatus(); })} /></div></main>;
  if (s === undefined) return <section className="pan" />;
  if (!s) return <BukaShift balik="/beranda" />;
  const tutup = (e: FormEvent) => { e.preventDefault(); if (akhir !== undefined) void kerja(async () => { setHasil(await api<DataSetoran>('POST', '/shift/tutup', { id: s.id, uang_akhir: akhir })); await segarkan(); }); };
  return <form className="pan" onSubmit={tutup} autoComplete="off"><div className="a"><Kepala judul="Tutup shift" balik="/beranda" /><div className="px"><div className="s">{s.kasir}, mulai {jam(s.dibuka)}</div>
    <div className="kot"><Br a="Kas awal" b={angka(s.uang_awal)} /><Br a="Tunai masuk" b={'+' + angka(s.tunai)} />{s.kasbon > 0 && <Br a="Bayaran kasbon" b={'+' + angka(s.kasbon)} />}{s.batal > 0 && <Br a="Dibatalkan" b={'-' + angka(s.batal)} />}<Br a="Uang keluar" b={'-' + angka(s.keluar)} /><Br a="Seharusnya di laci" b={rupiah(s.seharusnya)} jm /></div>
    <div className="kot"><Br a="QRIS, cocokkan dengan mutasi" b={angka(s.qris)} /></div>
    <div className="fm"><IsiUang label="Uang di laci setelah dihitung" n={akhir} ubah={setAkhir} /></div><div className="kot"><Br a="Selisih" b={akhir === undefined ? 'Belum dihitung' : selisih(akhir - s.seharusnya)} /></div>
  </div></div><div className="kk"><Tombol t="Tutup shift" mati={akhir === undefined || jalan} /></div></form>;
}

export function KasKeluar() {
  const { data: s } = useShift(), [f, setF] = useState<{ id: string; untuk: string; jumlah?: number }>(() => ({ id: idBaru(), untuk: '' })), [jalan, kerja] = useKerja();
  if (s === null) return <BukaShift balik="/beranda" />;
  const kirim = (e: FormEvent) => { e.preventDefault(); if (f.jumlah && f.untuk.trim()) void kerja(async () => { await api('POST', '/kas-keluar', f); setF({ id: idBaru(), untuk: '' }); kabari('Uang keluar dicatat'); await segarkan(); }); };
  return <form className="pan" onSubmit={kirim} autoComplete="off"><div className="a"><Kepala judul="Kas keluar" balik="/beranda" /><div className="px"><p className="kot">Uang laci yang dipakai, misalnya beli es batu atau bayar parkir.</p>
    <div className="fm"><label>Untuk apa<input value={f.untuk} maxLength={60} onChange={e => setF({ ...f, untuk: e.target.value })} placeholder="Contoh: plastik" /></label><IsiUang label="Jumlah" n={f.jumlah} ubah={jumlah => setF({ ...f, jumlah })} /></div>
    <h2 className="jd">Shift ini</h2>{s?.daftar_keluar.map(x => <div className="r" key={x.id}><span className="bl"><Ikon n="hand-coins" /></span><div><b>{x.untuk}</b>{x.kasir}, {jam(x.waktu)}</div><strong>-{angka(x.jumlah)}</strong></div>)}{!s?.daftar_keluar.length && <Keterangan>Belum ada.</Keterangan>}
  </div></div><div className="kk"><Tombol t="Catat" mati={!f.jumlah || !f.untuk.trim() || jalan} /></div></form>;
}

const RENTANG: [Rentang, string][] = [['hari', 'Hari ini'], ['minggu', '7 hari'], ['bulan', 'Bulan ini']];
const Grafik = ({ isi }: { isi: DataLaporan['grafik'] }) => {
  const puncak = Math.max(...isi.map(g => g.jumlah)), [pilih, setPilih] = useState<number>(), p = pilih ?? isi.findIndex(g => g.jumlah === puncak);
  if (!puncak) return <Keterangan>Belum ada penjualan.</Keterangan>;
  return <div className="gf" role="group" aria-label="Omzet, ketuk batangnya untuk melihat angka">{isi.map((g, i) => <button key={g.label} className={i === p ? 'mx' : ''} aria-pressed={i === p} aria-label={`${g.label}, ${rupiah(g.jumlah)}`} onClick={() => setPilih(i)} onPointerEnter={() => setPilih(i)}>
    {i === p && <b className={i < isi.length / 3 ? 'ki' : i >= isi.length * 2 / 3 ? 'ka' : ''}>{angka(g.jumlah)}</b>}<i style={{ height: `${Math.max(2, g.jumlah / puncak * 100)}%` }} /><span>{g.label}</span></button>)}</div>;
};

/** Isi laporan. Untuk hari yang sudah lewat, yang ditampilkan hanya yang terjadi di hari itu. */
function Rincian({ l, r, error, lalu }: { l?: DataLaporan; r: Rentang; error: Error | null; lalu?: boolean }) {
  if (!l) return <Keterangan>{error ? error.message : 'Memuat'}</Keterangan>;
  return <><div className="s">Omzet</div><div className="bs"><Argo n={l.omzet} /></div><Grafik key={r} isi={l.grafik} />
      <div className="r"><span className="bl"><Ikon n="trend-up" /></span><div><b>Laba kotor</b>dari {angka(l.transaksi)} transaksi</div><strong className={l.laba < 0 ? 'mr' : 'hj'}>{angka(l.laba)}</strong></div>
      {l.tanpa_beli > 0 && <button className="r" onClick={() => pindah('/stok')}><span className="bl"><Ikon n="package" /></span><div><b>{l.tanpa_beli} barang belum ada harga beli</b>Labanya belum ikut dihitung. Isi di Stok.</div><Ikon n="caret-right" /></button>}
      {!lalu && <button className="r" onClick={() => pindah('/laporan/setoran')}><span className="bl"><Ikon n="wallet" /></span><div><b>Setoran shift</b>Selisih uang tiap shift</div><Ikon n="caret-right" /></button>}
      <h2 className="jd">Terlaris</h2>{l.laris.map(b => <div className="r" key={b.id}><Gambar b={b} /><div><b>{b.nama}</b><div className="br5"><i style={{ width: `${b.jumlah / l.laris[0]!.jumlah * 100}%` }} /></div></div><strong>{angka(b.jumlah)} {b.satuan}</strong></div>)}{!l.laris.length && <Keterangan>Belum ada.</Keterangan>}
      {!lalu && l.sepi.length > 0 && <div className="kot"><b>Lebih dari 14 hari tidak laku</b>{l.sepi.map(b => <Br key={b.id} a={b.nama} b={b.terakhir ? new Date(b.terakhir).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : 'belum pernah'} />)}</div>}</>;
}

export function Laporan() {
  const [r, setR] = useState<Rentang>('hari'), { data: l, error } = useLaporan(r);
  return <section className="pan"><div className="a"><Kepala judul="Laporan" balik="/beranda" /><div className="px">
    <div className="sg trg">{RENTANG.map(([k, t]) => <button key={k} className={k === r ? 'on' : ''} aria-pressed={k === r} onClick={() => setR(k)}>{t}</button>)}</div>
    <Rincian l={l} r={r} error={error} />
  </div></div></section>;
}

export function Setoran() {
  const { data, error } = useQuery({ queryKey: ['setoran'], queryFn: () => api<DataSetoran[]>('GET', '/setoran') });
  return <section className="pan"><div className="a"><Kepala judul="Setoran shift" balik="/laporan" /><div className="px">
    {data?.map(s => { const n = s.uang_akhir - s.seharusnya; return <div className="r" key={s.id}><span className="bl"><Ikon n="user" /></span><div><b>{s.kasir}</b>{jam(s.dibuka)} sampai {jam(s.ditutup)}<br />Laci {rupiah(s.uang_akhir)}</div><strong className={n < 0 ? 'mr' : 'hj'}>{selisih(n)}</strong></div>; })}
    {!data?.length && <Keterangan>{error ? error.message : data ? 'Belum ada shift yang ditutup.' : 'Memuat'}</Keterangan>}</div></div></section>;
}
