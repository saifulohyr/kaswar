import { useQuery } from '@tanstack/react-query';
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { angka, idBaru, rupiah } from '@kaswar/inti';
import type { Laporan as DataLaporan, Setoran as DataSetoran, Shift } from '@kaswar/inti/skema';
import { api, klien, segarkan, useBarang, useKasbon, usePulsa, useRiwayat, useShift, useStatus } from '../api.ts';
import { gambarPulsa } from '../gambar.ts';
import { pindah } from '../gerak.ts';
import type { IKON } from '../ikon.ts';
import { Argo, Gambar, Ikon, IsiUang, jam, kabari, Kepala, Keterangan, Tombol, useKerja } from '../komponen.tsx';
import { suasana } from '../suasana.ts';
import { inisial, segarkanStatus } from './Akun.tsx';
import { waKasbon } from './Kasbon.tsx';
import { BarisTransaksi } from './Riwayat.tsx';
import { kurang } from './Stok.tsx';

// Sama dengan yang dipakai server: di luar zona Indonesia, dihitung menurut Jakarta.
const zona = /^Asia\/(Jakarta|Pontianak|Makassar|Jayapura)$/.exec(Intl.DateTimeFormat().resolvedOptions().timeZone)?.[0] ?? 'Asia/Jakarta';
type Rentang = 'hari' | 'minggu' | 'bulan';
const useLaporan = (r: Rentang, boleh = true, tgl = '') => useQuery({ queryKey: ['laporan', r, tgl], queryFn: () => api<DataLaporan>('GET', `/laporan?rentang=${r}&zona=${encodeURIComponent(zona)}${tgl && `&tanggal=${tgl}`}`), enabled: boleh, refetchInterval: 60_000 });

// --- tanggal ditulis 2026-12-26, dan dihitung sebagai UTC supaya tidak bergeser oleh jam HP ---
const hariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: zona });
const geser = (t: string, n: number) => new Date(Date.parse(t) + n * 86_400_000).toISOString().slice(0, 10);
const tulis = (t: string, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('id-ID', { ...o, timeZone: 'UTC' });

/** Hari ini, dan kalender untuk hari yang sudah lewat. Kosong berarti hari ini, supaya ikut berganti lewat tengah malam. */
function PilihTanggal({ tgl, ubah }: { tgl: string; ubah: (t: string) => void }) {
  const kini = hariIni(), t = tgl || kini;
  return <label className="kc"><Ikon n="calendar" />{tulis(t, { weekday: 'short' })} {tulis(t, tgl ? { day: 'numeric', month: 'short' } : { day: 'numeric' })}<input type="date" aria-label="Pilih tanggal" max={kini} value={t} onChange={e => { const v = e.target.value; if (v && v <= kini) ubah(v === kini ? '' : v); }} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* browser lama membukanya sendiri */ } }} /></label>;
}

/** Naik atau turun dibanding rentang sebelumnya. Tanpa pembanding, jumlah transaksinya. */
function Banding({ kini, dulu, dengan, n }: { kini: number; dulu: number; dengan: string; n: number }) {
  const beda = kini - dulu;
  return <p className="bd">{!dulu ? (n ? `Dari ${angka(n)} transaksi` : 'Belum ada penjualan') : beda ? <><b>{beda > 0 && '+'}{rupiah(beda)}</b> dibanding {dengan}</> : `Sama dengan ${dengan}`}</p>;
}

type Tugas = { isi: ReactNode; t: string; i: keyof typeof IKON; ke: string; wa?: string };
/** Yang perlu dikerjakan sekarang, satu per satu. Kalau semuanya beres, kartunya tidak ada. */
function Perlu({ warung }: { warung: string }) {
  const { data: shift } = useShift(), { data: kasbon = [] } = useKasbon(), { data: barang = [] } = useBarang(), { data: pulsa } = usePulsa(), [ke, setKe] = useState(0), kini = hariIni(), stok = kurang(barang), tugas: Tugas[] = [];
  if (shift === null) tugas.push({ isi: 'Belum ada yang jaga. Hitung uang di laci dulu sebelum mulai jualan.', t: 'Buka shift', i: 'wallet', ke: '/shift' });
  for (const o of kasbon.filter(o => o.utang > 0 && o.janji && o.janji <= kini).sort((a, b) => a.janji!.localeCompare(b.janji!))) {
    const lewat = Math.round((Date.parse(kini) - Date.parse(o.janji!)) / 86_400_000);
    tugas.push({ isi: <>{o.nama} {lewat ? <>lewat janji <b>{lewat} hari</b></> : <>janji bayar <b>hari ini</b></>}. Kasbonnya <b>{rupiah(o.utang)}</b> belum dibayar.</>, t: `Ingatkan ${o.nama}`, i: 'whatsapp-logo', ke: `/kasbon/${o.id}`, wa: o.wa ? waKasbon(o, warung) : undefined });
  }
  if (pulsa && pulsa.saldo !== null && pulsa.saldo <= pulsa.batas!) tugas.push({ isi: pulsa.saldo < 0 ? <>Catatan saldo pulsa <b>minus {rupiah(-pulsa.saldo)}</b>. Mungkin ada isi ulang yang belum dicatat.</> : <>Saldo pulsa tinggal <b>{rupiah(pulsa.saldo)}</b>. Isi dulu sebelum ada yang beli.</>, t: 'Saldo pulsa', i: 'device-mobile', ke: '/jual/saldo' });
  if (stok) tugas.push({ isi: stok, t: 'Daftar belanja', i: 'shopping-cart', ke: '/stok/belanja' });
  const n = tugas.length, x = tugas[ke % n], tombol = x && <><Ikon n={x.i} />{x.t}</>;
  if (!x) return null;
  return <div className="kartu perlu"><div className="kj"><h2>Perlu dibereskan</h2>{n > 1 && <button onClick={() => setKe((ke + 1) % n)} aria-label={`Berikutnya, sekarang ${ke % n + 1} dari ${n}`}>{ke % n + 1} dari {n}<Ikon n="caret-right" /></button>}</div>
    <div className={ke ? 'dlm gnt' : 'dlm'} key={ke % n}><button className="tx" onClick={() => pindah(x.ke)}>{x.isi}</button>{x.wa ? <a className="bt" target="_blank" rel="noreferrer" href={x.wa}>{tombol}</a> : <button className="bt" onClick={() => pindah(x.ke)}>{tombol}</button>}</div></div>;
}

export function Beranda() {
  const [tgl, setTgl] = useState('');
  const s = useStatus().data!, pemilik = s.peran === 'pemilik', { data: shift } = useShift(), { data: l, error } = useLaporan('hari', pemilik, tgl), { data: t = [] } = useRiwayat();
  const masuk = (l?.masuk_tunai ?? 0) + (l?.masuk_qris ?? 0), kemarin = tulis(geser(tgl || hariIni(), -1), { weekday: 'long' });
  return <section className="pan"><div className="a g pelan">
    <div className="atas"><div className="at sal"><button className="av kcl" onClick={() => pindah('/menu')} aria-label={`Menu ${s.orang}`}>{inisial(s.orang!)}</button><div>Selamat {suasana()}<h1>{s.warung}</h1></div>{pemilik && <PilihTanggal tgl={tgl} ubah={setTgl} />}</div>
      <div className="px">{pemilik ? <><div className="lbl">Uang masuk {tgl ? tulis(tgl, { weekday: 'long', day: 'numeric', month: 'long' }) : 'hari ini'}</div><div className="bs">{tgl && !l ? '-' : <Argo n={masuk} />}</div>{l ? <Banding kini={masuk} dulu={l.dulu_masuk} dengan={tgl ? kemarin : `${kemarin} jam segini`} n={l.transaksi} /> : <p className="bd">&nbsp;</p>}</>
        : <><div className="lbl">Uang di laci seharusnya</div><div className="bs"><Argo n={shift?.seharusnya ?? 0} /></div><p className="bd">{shift ? `${shift.kasir} jaga sejak ${jam(shift.dibuka)}, QRIS ${rupiah(shift.qris)}` : 'Shift belum dibuka'}</p></>}</div></div>
    {tgl ? <div className="px"><Rincian key={tgl} l={l} r="hari" error={error} lalu /><div className="jr" /><Tombol jenis="sk" t="Kembali ke hari ini" tekan={() => setTgl('')} /></div> : <div className="px">
      <div className="ak"><button onClick={() => pindah('/jual')}><Ikon n="plus" />Jual</button><button onClick={() => pindah('/kas-keluar')}><Ikon n="hand-coins" />Kas keluar</button><button className="ht" onClick={() => pindah('/jual/scan')} aria-label="Scan barang untuk dijual"><Ikon n="barcode" /></button></div>
      <Perlu warung={s.warung} />
      <h2 className="jd">Barusan{t.length > 0 && <button onClick={() => pindah('/riwayat')}>Lihat semua</button>}</h2>
      <div>{t.slice(0, 5).map(t => <BarisTransaksi key={t.id} t={t} />)}{!t.length && <Keterangan>Belum ada transaksi.</Keterangan>}</div></div>}
  </div></section>;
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
    <div className="kot"><Br a="Kas awal" b={angka(s.uang_awal)} /><Br a="Tunai masuk" b={'+' + angka(s.tunai)} />{s.kasbon > 0 && <Br a="Bayaran kasbon" b={'+' + angka(s.kasbon)} />}{s.batal > 0 && <Br a="Dibatalkan" b={'-' + angka(s.batal)} />}<Br a="Uang keluar" b={s.keluar ? '-' + angka(s.keluar) : '0'} /><Br a="Seharusnya di laci" b={rupiah(s.seharusnya)} jm /></div>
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
  const puncak = Math.max(...isi.map(g => g.jumlah)), [pilih, setPilih] = useState<number>(), p = puncak ? pilih ?? isi.findIndex(g => g.jumlah === puncak) : -1;
  return <div className="gf" role="group" aria-label="Omzet, ketuk batangnya untuk melihat angka">{isi.map((g, i) => { const tinggi = `${g.jumlah / (puncak || 1) * 84}%`; return <button key={g.label} className={i === p ? 'mx' : ''} aria-pressed={i === p} aria-label={`${g.label}, ${rupiah(g.jumlah)}`} onClick={() => setPilih(i)} onPointerEnter={() => setPilih(i)}>
    <div style={{ '--n': i } as CSSProperties}><i style={{ height: tinggi }} />{i === p && <b className={i < isi.length / 3 ? 'ki' : i >= isi.length * 2 / 3 ? 'ka' : ''} style={{ bottom: `calc(${tinggi} + 8px)` }}>{angka(g.jumlah)}</b>}</div>{g.label}</button>; })}</div>;
};

/** Isi laporan. Untuk hari yang sudah lewat, yang ditampilkan hanya yang terjadi di hari itu. */
function Rincian({ l, r, error, lalu }: { l?: DataLaporan; r: Rentang; error: Error | null; lalu?: boolean }) {
  if (!l) return <div className="kartu"><Keterangan>{error ? error.message : 'Memuat'}</Keterangan></div>;
  const masuk = l.masuk_tunai + l.masuk_qris;
  return <><Grafik key={r} isi={l.grafik} />
      <div className="kartu lbx"><div className="br"><span>Laba kotor<b className={l.laba < 0 ? 'mr' : ''}>{rupiah(l.laba)}</b></span><span>{lalu ? <>Omzet<b>{rupiah(l.omzet)}</b></> : <>Transaksi<b>{angka(l.transaksi)}</b></>}</span></div>
        {masuk > 0 && <><div className="bagi" aria-hidden="true">{[l.masuk_tunai, l.masuk_qris].map((n, i) => n > 0 && <i key={i} style={{ flexGrow: n }} />)}</div><div className="br"><span className="ttk">Tunai {rupiah(l.masuk_tunai)}</span><span className="ttk">QRIS {rupiah(l.masuk_qris)}</span></div></>}</div>
      {l.pulsa.jumlah > 0 && <div className="r"><img src={gambarPulsa('pulsa')} alt="" /><div><b>Laba pulsa dan token</b>{angka(l.pulsa.jumlah)} terjual, omzet {rupiah(l.pulsa.omzet)}</div><strong className={l.pulsa.laba < 0 ? 'mr' : ''}>{rupiah(l.pulsa.laba)}</strong></div>}
      {l.tanpa_beli > 0 && <button className="r" onClick={() => pindah('/stok')}><span className="bl"><Ikon n="package" /></span><div><b>{l.tanpa_beli} barang belum ada harga beli</b>Labanya belum ikut dihitung. Isi di Stok.</div><Ikon n="caret-right" /></button>}
      {!lalu && <button className="r" onClick={() => pindah('/laporan/setoran')}><span className="bl"><Ikon n="wallet" /></span><div><b>Setoran shift</b>Selisih uang tiap shift</div><Ikon n="caret-right" /></button>}
      <h2 className="jd">Terlaris</h2>{l.laris.map(b => <div className="r lrs" key={b.id}><Gambar b={b} /><div><div className="br"><b>{b.nama}</b><span>{angka(b.jumlah)} {b.satuan}</span></div><div className="br5"><i style={{ width: `${b.jumlah / l.laris[0]!.jumlah * 100}%` }} /></div></div></div>)}{!l.laris.length && <Keterangan>Belum ada.</Keterangan>}
      {!lalu && l.sepi.length > 0 && <div className="kot"><b>Lebih dari 14 hari tidak laku</b>{l.sepi.map(b => <Br key={b.id} a={b.nama} b={b.terakhir ? new Date(b.terakhir).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : 'belum pernah'} />)}</div>}</>;
}

export function Laporan() {
  const [r, setR] = useState<Rentang>('hari'), { data: l, error } = useLaporan(r);
  const dengan = { hari: `${tulis(geser(hariIni(), -1), { weekday: 'long' })} jam segini`, minggu: '7 hari sebelumnya', bulan: 'tanggal segini bulan lalu' }[r];
  return <section className="pan"><div className="a g pelan lap"><div className="atas"><Kepala judul="Laporan"><div className="sg">{RENTANG.map(([k, t]) => <button key={k} className={k === r ? 'on' : ''} aria-pressed={k === r} onClick={() => setR(k)}>{t}</button>)}</div></Kepala>
    <div className="px"><div className="lbl">Omzet {RENTANG.find(([k]) => k === r)![1].toLowerCase()}</div><div className="bs"><Argo n={l?.omzet ?? 0} /></div>{l ? <Banding kini={l.omzet} dulu={l.dulu_omzet} dengan={dengan} n={l.transaksi} /> : <p className="bd">&nbsp;</p>}</div></div>
    <div className="px"><Rincian l={l} r={r} error={error} /></div>
  </div></section>;
}

export function Setoran() {
  const { data, error } = useQuery({ queryKey: ['setoran'], queryFn: () => api<DataSetoran[]>('GET', '/setoran') });
  return <section className="pan"><div className="a"><Kepala judul="Setoran shift" balik="/laporan" /><div className="px">
    {data?.map(s => { const n = s.uang_akhir - s.seharusnya; return <div className="r" key={s.id}><span className="bl"><Ikon n="user" /></span><div><b>{s.kasir}</b>{jam(s.dibuka)} sampai {jam(s.ditutup)}<br />Laci {rupiah(s.uang_akhir)}</div><strong className={n < 0 ? 'mr' : 'hj'}>{selisih(n)}</strong></div>; })}
    {!data?.length && <Keterangan>{error ? error.message : data ? 'Belum ada shift yang ditutup.' : 'Memuat'}</Keterangan>}</div></div></section>;
}
