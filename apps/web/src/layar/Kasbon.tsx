import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { angka, idBaru, rupiah } from '@kaswar/inti';
import type { CatatanKasbon, Pengutang } from '@kaswar/inti/skema';
import { api, segarkan, useKasbon, useShift, useStatus } from '../api.ts';
import { pindah } from '../gerak.ts';
import { Argo, Ikon, IsiUang, jam, kabari, Kepala, Keterangan, rupaUang, Tombol, useKerja } from '../komponen.tsx';
import { inisial } from './Akun.tsx';
import { BukaShift } from './Uang.tsx';

const hariIni = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
export function Janji({ o }: { o: Pengutang }) {
  if (o.utang <= 0) return <>{o.utang < 0 ? 'Uangnya lebih' : 'Lunas'}</>;
  if (!o.janji) return <>Belum ada janji</>;
  const kini = hariIni(), t = new Date(o.janji + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  return <span className={o.janji <= kini ? 'mr' : ''}>{o.janji === kini ? 'Janji hari ini' : o.janji < kini ? `Lewat janji, ${t}` : `Janji ${t}`}</span>;
}

export function Kasbon() {
  const { data, error } = useKasbon(), utang = data?.filter(o => o.utang > 0) ?? [];
  return <section className="pan"><div className="a"><Kepala judul="Kasbon" /><div className="px">
    <div className="s">{utang.length ? `Belum dibayar ${utang.length} orang` : 'Tidak ada utang'}</div><div className="bs jrk"><Argo n={utang.reduce((n, o) => n + o.utang, 0)} /></div>
    {data?.map(o => <button className="r" key={o.id} onClick={() => pindah(`/kasbon/${o.id}`)}><span className="bl hrf">{inisial(o.nama)}</span><div><b>{o.nama}</b><Janji o={o} /></div><strong>{angka(o.utang)}</strong></button>)}
    {!data?.length && <Keterangan>{error ? error.message : data ? 'Belum ada yang ngutang. Kasbon juga bisa dicatat saat membayar belanja.' : 'Memuat'}</Keterangan>}
  </div></div><div className="kk"><Tombol t="Catat kasbon" tekan={() => pindah('/kasbon/baru')} /></div></section>;
}

type Isi = { nama: string; wa: string; janji: string };
const IsiOrang = ({ f, ubah }: { f: Isi; ubah: (x: Partial<Isi>) => void }) => <><label>Nama<input value={f.nama} maxLength={40} onChange={e => ubah({ nama: e.target.value })} placeholder="Contoh: Bu Tini" /></label>
  <label>Nomor WhatsApp<input value={f.wa} inputMode="tel" maxLength={20} onChange={e => ubah({ wa: e.target.value })} placeholder="Untuk pengingat, boleh kosong" /></label>
  <label>Janji bayar<input type="date" value={f.janji} onChange={e => ubah({ janji: e.target.value })} /></label></>;

/** Dari layar Bayar, utangnya dari belanja, jadi jumlahnya tidak ditanyakan lagi. */
export function OrangBaru({ dariBayar, tutup, jadi }: { dariBayar?: boolean; tutup?: () => void; jadi?: (id: string) => void }) {
  const { data } = useKasbon(), [f, setF] = useState<Isi & { id: string; catat: string; jumlah?: number }>(() => ({ id: idBaru(), catat: idBaru(), nama: '', wa: '', janji: '' })), [jalan, kerja] = useKerja();
  const ada = !dariBayar && data?.find(o => o.nama.toLowerCase() === f.nama.trim().toLowerCase()), siap = f.nama.trim() && (dariBayar || f.jumlah);
  const simpan = (e: FormEvent) => { e.preventDefault(); if (siap) void kerja(async () => {
    if (ada) await api('POST', `/kasbon/${ada.id}/utang`, { id: f.catat, jumlah: f.jumlah });
    else await api('POST', '/kasbon', { id: f.id, nama: f.nama, wa: f.wa, janji: f.janji || null, ...(dariBayar ? {} : { utang: { id: f.catat, jumlah: f.jumlah } }) });
    await segarkan();
    if (jadi) return jadi(f.id);
    kabari(`Kasbon ${f.nama.trim()} dicatat`); pindah(`/kasbon/${ada ? ada.id : f.id}`);
  }); };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul={dariBayar ? 'Orang baru' : 'Catat kasbon'} balik="/kasbon" tutup={tutup} /><div className="px fm">
    {ada ? <><label>Nama<input value={f.nama} maxLength={40} onChange={e => setF({ ...f, nama: e.target.value })} /></label><p className="kot">{ada.nama} sudah ada, kasbonnya {rupiah(ada.utang)}. Utang ini ditambahkan ke sana.</p></> : <IsiOrang f={f} ubah={x => setF({ ...f, ...x })} />}
    {!dariBayar && <><IsiUang label="Jumlah utang" n={f.jumlah} ubah={jumlah => setF({ ...f, jumlah })} /><p className="s">Kalau utangnya dari belanja sekarang, pilih Kasbon di layar Bayar supaya stoknya ikut berkurang.</p></>}
  </div></div><div className="kk"><Tombol t="Simpan" mati={!siap || jalan} /></div></form>;
}

const useOrang = (id: string) => { const { data } = useKasbon(); return data && (data.find(o => o.id === id) ?? null); };
const RUPA = { belanja: ['notebook', 'Belanja', '+', ''], batal: ['notebook', 'Belanja dibatalkan', '', 'coret'], utang: ['notebook', 'Utang', '+', ''], bayar: ['money', 'Bayar', '-', 'hj'] } as const;

export const pesanKasbon = (o: Pengutang, warung: string) => `Halo ${o.nama}, ini dari ${warung}. Mau mengingatkan kasbonnya ${rupiah(o.utang)}${o.janji ? `, janjinya tanggal ${new Date(o.janji + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}` : ''}. Terima kasih.`;
export const waKasbon = (o: Pengutang, warung: string) => `https://wa.me/${o.wa}?text=${encodeURIComponent(pesanKasbon(o, warung))}`;

export function Orang({ id }: { id: string }) {
  const o = useOrang(id), warung = useStatus().data!.warung, { data, error } = useQuery({ queryKey: ['kasbon', id], queryFn: () => api<CatatanKasbon[]>('GET', `/kasbon/${id}`) });
  if (!o) return o === null ? <Redirect to="/kasbon" replace /> : <section className="pan" />;
  return <section className="pan"><div className="a"><Kepala judul={o.nama} balik="/kasbon"><button className="kecil" onClick={() => pindah(`/kasbon/${id}/ubah`)}>Ubah</button></Kepala><div className="px">
    <div className="s"><Janji o={o} /></div><div className="bs jrk"><Argo n={o.utang} /></div>
    {o.utang > 0 && (o.wa ? <div className="dlm pesan"><div className="bbl">{pesanKasbon(o, warung)}</div><a className="bt" target="_blank" rel="noreferrer" href={waKasbon(o, warung)}><Ikon n="whatsapp-logo" />Ingatkan lewat WhatsApp</a></div>
      : <div className="dlm pesan"><p>Isi nomor WhatsApp-nya supaya {o.nama} bisa diingatkan dari sini.</p><button className="bt" onClick={() => pindah(`/kasbon/${id}/ubah`)}><Ikon n="whatsapp-logo" />Isi nomor WhatsApp</button></div>)}
    <h2 className="jd">Catatan</h2>{data?.map(c => { const [i, t, tanda, k] = RUPA[c.jenis], dalam = <><span className="bl"><Ikon n={i} /></span><div><b>{t}</b>{jam(c.waktu)}, {c.kasir}</div><strong className={k}>{tanda}{angka(c.jumlah)}</strong></>; return <div className="r" key={c.id}>{dalam}</div>; })}
    {!data?.length && <Keterangan>{error ? error.message : data ? 'Belum ada catatan.' : 'Memuat'}</Keterangan>}
  </div></div><div className="kk"><Tombol t="Terima bayaran" mati={o.utang <= 0} tekan={() => pindah(`/kasbon/${id}/bayar`)} /></div></section>;
}

export function UbahOrang({ id }: { id: string }) {
  const o = useOrang(id);
  return o ? <FormOrang o={o} /> : o === null ? <Redirect to="/kasbon" replace /> : <section className="pan" />;
}
function FormOrang({ o }: { o: Pengutang }) {
  const [f, setF] = useState<Isi>({ nama: o.nama, wa: o.wa?.replace(/^62/, '0') ?? '', janji: o.janji ?? '' }), [jalan, kerja] = useKerja();
  const simpan = (e: FormEvent) => { e.preventDefault(); if (f.nama.trim()) void kerja(async () => { await api('PATCH', `/kasbon/${o.id}`, { ...f, janji: f.janji || null }); await segarkan(); kabari('Tersimpan'); pindah(`/kasbon/${o.id}`); }); };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul="Ubah data" balik={`/kasbon/${o.id}`} /><div className="px fm"><IsiOrang f={f} ubah={x => setF({ ...f, ...x })} /></div></div><div className="kk"><Tombol t="Simpan" mati={!f.nama.trim() || jalan} /></div></form>;
}

export function BayarKasbon({ id }: { id: string }) {
  const o = useOrang(id), { data: shift } = useShift(), [catat] = useState(idBaru), [jumlah, setJumlah] = useState<number>(), [cara, setCara] = useState<'tunai' | 'qris'>('tunai'), [jalan, kerja] = useKerja();
  if (!o) return o === null ? <Redirect to="/kasbon" replace /> : <section className="pan" />;
  if (shift === null) return <BukaShift />;
  const lebih = (jumlah ?? 0) > o.utang;
  const simpan = (e: FormEvent) => { e.preventDefault(); if (jumlah && !lebih) void kerja(async () => { await api('POST', `/kasbon/${id}/bayar`, { id: catat, jumlah, cara }); await segarkan(); kabari(`Bayaran ${rupiah(jumlah)} dicatat`); pindah(`/kasbon/${id}`); }); };
  return <form className="pan" onSubmit={simpan} autoComplete="off"><div className="a"><Kepala judul="Terima bayaran" balik={`/kasbon/${id}`} /><div className="px">
    <div className="s">Kasbon {o.nama}</div><div className="bs jrk">{rupiah(o.utang)}</div>
    <div className="sg">{(['tunai', 'qris'] as const).map(c => <button type="button" key={c} className={c === cara ? 'on' : ''} aria-pressed={c === cara} onClick={() => setCara(c)}>{c === 'tunai' ? 'Tunai' : 'QRIS atau transfer'}</button>)}</div>
    <div className="fm"><IsiUang label="Dibayar sekarang" n={jumlah} ubah={setJumlah} contoh="Boleh sebagian" /></div>
    <div className="uu">{[50_000, 100_000].filter(x => x < o.utang).map(x => <button type="button" key={x} {...rupaUang(x)} onClick={() => setJumlah(x)}>{x / 1000}rb</button>)}<button type="button" onClick={() => setJumlah(o.utang)}>Lunas</button></div>
    <div className="kot"><div className="br"><span>{lebih ? 'Lebih dari kasbonnya' : 'Sisa kasbon'}</span><b className={lebih ? 'mr' : ''}>{rupiah(Math.abs(o.utang - (jumlah ?? 0)))}</b></div></div>
  </div></div><div className="kk"><Tombol t="Simpan" mati={!jumlah || lebih || jalan} /></div></form>;
}
