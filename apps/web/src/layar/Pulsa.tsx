import { useState, type FormEvent } from 'react';
import { angka, idBaru, rupiah } from '@kaswar/inti';
import { JENIS_PULSA, type JenisPulsa, type Pulsa } from '@kaswar/inti/skema';
import { api, segarkan, usePulsa, useStatus } from '../api.ts';
import { gambarPulsa } from '../gambar.ts';
import { pindah } from '../gerak.ts';
import { keranjang, useKeranjang } from '../keranjang.ts';
import { Argo, Ikon, IsiUang, jam, kabari, Kepala, Keterangan, Tombol, useKerja } from '../komponen.tsx';
import { tertahan } from './Jual.tsx';

// nama pendek, judul isian, contohnya, dan nama nomornya
const RUPA: Record<JenisPulsa, [string, string, string, string]> = {
  pulsa: ['Pulsa', 'Operator dan nominal', 'Contoh: Telkomsel 10rb', 'Nomor HP pembeli'], data: ['Data', 'Nama paket', 'Contoh: Telkomsel 5 GB', 'Nomor HP pembeli'],
  token: ['Token', 'Nominal token', 'Contoh: 20rb', 'Nomor meter'], ewallet: ['E-wallet', 'Aplikasi dan nominal', 'Contoh: DANA 50rb', 'Nomor tujuan'],
  tagihan: ['Tagihan', 'Tagihan apa', 'Contoh: listrik Bu Tini', 'Nomor pelanggan'],
};

export function JualPulsa() {
  const { data } = usePulsa(), k = useKeranjang(), pemilik = useStatus().data!.peran === 'pemilik';
  const [f, setF] = useState<{ jenis: JenisPulsa; ket: string; nomor: string; harga?: number; modal?: number }>({ jenis: 'pulsa', ket: '', nomor: '' });
  const [, judul, contoh, nomor] = RUPA[f.jenis], untung = (f.harga ?? 0) - (f.modal ?? 0), siap = !!f.harga && f.modal !== undefined;
  const sisa = data && data.saldo !== null ? data.saldo - k.pulsa.reduce((n, p) => n + p.modal, 0) - (f.modal ?? 0) : null;
  const simpan = (e: FormEvent) => { e.preventDefault(); if (siap && !tertahan(k.kirim)) { keranjang.tambahPulsa({ id: idBaru(), jenis: f.jenis, ket: f.ket.trim(), nomor: f.nomor.replace(/\D/g, '') || null, harga: f.harga!, modal: f.modal! }); pindah('/jual'); } };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul="Pulsa dan token" balik="/jual" /><div className="px">
    <div className="jp">{JENIS_PULSA.map(j => <button type="button" key={j} className={j === f.jenis ? 'on' : ''} aria-pressed={j === f.jenis} onClick={() => setF({ ...f, jenis: j })}><span><img src={gambarPulsa(j)} alt="" /></span>{RUPA[j][0]}</button>)}</div>
    {!!data?.sering.length && <div className="kt srg" role="group" aria-label="Sering dijual">{data.sering.map(s => <button type="button" key={s.jenis + s.ket} onClick={() => setF({ ...f, ...s })}><img src={gambarPulsa(s.jenis)} alt="" /><b>{s.ket}</b><span>{angka(s.harga)}</span></button>)}</div>}
    <div className="fm"><label>{judul}<input value={f.ket} maxLength={40} onChange={e => setF({ ...f, ket: e.target.value })} placeholder={contoh} /></label>
      <div className="d2"><IsiUang label="Modal" n={f.modal} ubah={modal => setF({ ...f, modal })} /><IsiUang label="Harga jual" n={f.harga} ubah={harga => setF({ ...f, harga })} /></div>
      <label>{nomor}<input value={f.nomor} inputMode="tel" maxLength={24} onChange={e => setF({ ...f, nomor: e.target.value })} placeholder="Boleh kosong" /></label></div>
    <div className="kot"><div className="br"><span>{untung < 0 && siap ? 'Rugi' : 'Untung'}</span><b className={untung < 0 && siap ? 'mr' : ''}>{siap ? rupiah(Math.abs(untung)) : '-'}</b></div>
      {sisa !== null && <div className="br"><span>Sisa saldo nanti</span><b className={sisa < 0 ? 'mr' : ''}>{rupiah(sisa)}</b></div>}</div>
    <p className="s">Pulsanya tetap kamu kirim dari aplikasi langgananmu. Kaswar hanya mencatat uangnya.</p>
    {data && (data.saldo !== null || pemilik) && <button type="button" className="r" onClick={() => pindah('/jual/saldo')}><span className="bl"><Ikon n="wallet" /></span><div><b>Saldo pulsa</b>{data.saldo === null ? 'Catat supaya berkurang sendiri' : `${rupiah(data.saldo)}, catat isi ulang di sini`}</div><Ikon n="caret-right" /></button>}
  </div></div><div className="kk"><Tombol t="Masukkan keranjang" mati={!siap} /></div></form>;
}

export function SaldoPulsa() {
  const { data, error } = usePulsa(), pemilik = useStatus().data!.peran === 'pemilik', [atur, setAtur] = useState(false);
  if (!data) return <section className="pan"><div className="a"><Kepala judul="Saldo pulsa" balik="/jual/pulsa" /><Keterangan>{error ? error.message : 'Memuat'}</Keterangan></div></section>;
  if (pemilik && (atur || data.saldo === null)) return <Atur p={data} tutup={() => setAtur(false)} />;
  return <Isi p={data} atur={pemilik ? () => setAtur(true) : undefined} />;
}

function Isi({ p, atur }: { p: Pulsa; atur?: () => void }) {
  const [f, setF] = useState<{ id: string; jumlah?: number }>(() => ({ id: idBaru() })), [jalan, kerja] = useKerja();
  if (p.saldo === null) return <section className="pan"><div className="a"><Kepala judul="Saldo pulsa" balik="/jual/pulsa" /><Keterangan>Pemilik belum mencatat saldonya. Jualan pulsa tetap bisa dicatat.</Keterangan></div></section>;
  const simpan = (e: FormEvent) => { e.preventDefault(); if (f.jumlah) void kerja(async () => { await api('POST', '/pulsa/saldo', f); setF({ id: idBaru() }); await segarkan(); kabari('Isi saldo dicatat'); }); };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul="Saldo pulsa" balik="/jual/pulsa">{atur && <button type="button" className="kecil" onClick={atur}>Samakan</button>}</Kepala><div className="px">
    <div className="s">Sisa menurut catatan</div><div className={'bs jrk' + (p.saldo < 0 ? ' mr' : '')}><Argo n={p.saldo} /></div>
    <div className="fm"><IsiUang label="Baru isi saldo berapa" n={f.jumlah} ubah={jumlah => setF({ ...f, jumlah })} /></div>
    <p className="s">Catat setelah saldo di aplikasi langgananmu bertambah. Tiap pulsa terjual, saldo ini berkurang sebesar modalnya.</p>
    <h2 className="jd">Catatan</h2>{p.catatan.map(c => <div className="r" key={c.id}><span className="bl"><Ikon n={c.sebab === 'isi' ? 'plus' : 'check'} /></span><div><b>{c.sebab === 'isi' ? 'Isi saldo' : 'Disamakan'}</b>{jam(c.waktu)}, {c.kasir}</div><strong className={c.jumlah > 0 ? 'hj' : ''}>{c.jumlah > 0 && '+'}{angka(c.jumlah)}</strong></div>)}
  </div></div><div className="kk"><Tombol t="Catat isi saldo" mati={!f.jumlah || jalan} /></div></form>;
}

function Atur({ p, tutup }: { p: Pulsa; tutup: () => void }) {
  const awal = p.saldo === null, [f, setF] = useState<{ id: string; jadi?: number; batas?: number }>(() => ({ id: idBaru(), batas: p.batas ?? 50_000 })), [jalan, kerja] = useKerja(), siap = f.jadi !== undefined && f.batas !== undefined;
  const simpan = (e: FormEvent) => { e.preventDefault(); if (siap) void kerja(async () => { try { await api('PUT', '/pulsa/saldo', { ...f, dari: p.saldo }); } finally { await segarkan(); } kabari('Saldo pulsa disimpan'); tutup(); }); };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul={awal ? 'Saldo pulsa' : 'Samakan saldo'} {...(awal ? { balik: '/jual/pulsa' } : { tutup })} /><div className="px">
    <p className="kot">{awal ? 'Buka aplikasi tempat kamu biasa isi pulsa, lalu tulis sisa saldonya di sini. Setelah itu saldonya berkurang sendiri tiap ada yang terjual.' : <>Menurut catatan <b>{rupiah(p.saldo!)}</b>. Tulis yang benar-benar tertera di aplikasi langgananmu.</>}</p>
    <div className="fm"><IsiUang label="Saldo di aplikasi sekarang" n={f.jadi} ubah={jadi => setF({ ...f, jadi })} /><IsiUang label="Ingatkan kalau tinggal" n={f.batas} ubah={batas => setF({ ...f, batas })} /></div>
  </div></div><div className="kk"><Tombol t="Simpan" mati={!siap || jalan} /></div></form>;
}
