import { useEffect, useState } from 'react';
import type { JenisPulsa } from '@kaswar/inti/skema';

const alamat = (k: string) => `${import.meta.env.BASE_URL}gambar/${k}.webp`;
/** Gambar siap pakai dan kategori yang biasanya cocok. */
export const SIAP: Record<string, string> = {
  mi: 'Makanan', mikuah: 'Makanan', kecap: 'Makanan', biskuit: 'Makanan', kerupuk: 'Makanan', kopi: 'Minuman', teh: 'Minuman', susu: 'Minuman', galon: 'Minuman',
  telur: 'Sembako', beras: 'Sembako', minyak: 'Sembako', gula: 'Sembako', gas: 'Sembako', rokok: 'Rokok', sabun: 'Cuci', sampo: 'Cuci', kardus: 'Lainnya',
};
export const gambarPulsa = (j: JenisPulsa) => alamat(j === 'ewallet' ? 'koin' : j);
const TEBAK: [RegExp, string][] = [
  [/\bkorek\b/, ''], [/\b(rokok|kretek|gudang garam|garpit|garfit|surya \d+|sampoerna|djarum|marlboro|dji ?sam ?soe|sam ?soe|esse|camel|dunhill|lucky strike|(clas|class|a|star|la) mild|la (bold|lights?|ice)|wismilak|magnum (filter|mild))\b/, 'rokok'], [/\bkopi\b/, 'kopi'], [/\b(mi|mie|bihun)\b.*\b(kuah|soto|ayam|kari)\b/, 'mikuah'], [/\b(mi|mie|bihun)\b/, 'mi'], [/\b(sampo|shampo|shampoo)\b/, 'sampo'],
  [/\b(sabun|deterjen|detergen)\b/, 'sabun'], [/\bberas\b/, 'beras'], [/\b(gula|garam)\b/, 'gula'], [/\b(telur|telor)\b/, 'telur'], [/\bminyak\b/, 'minyak'],
  [/\b(kecap|saus|saos)\b/, 'kecap'], [/\bgalon\b/, 'galon'], [/\b(gas|elpiji|lpg)\b/, 'gas'], [/\b(biskuit|wafer|roti)\b/, 'biskuit'], [/\b(kerupuk|krupuk|keripik)\b/, 'kerupuk'],
  [/\bsusu\b/, 'susu'], [/\bteh\b/, 'teh'],
];
/** Nama gambar siap pakai yang cocok dengan nama barang, atau kosong. */
export const tebak = (nama: string) => (nama.trim() ? TEBAK.find(t => t[0].test(nama.toLowerCase()))?.[1] ?? '' : 'kardus');

// Kemasan polos yang diberi warna dan nama barangnya, untuk barang yang tidak punya gambar.
const WARNA = [['#ffb31a', '#2a0a0c'], ['#1b8f59', '#fff'], ['#7d49e8', '#fff'], ['#d63d78', '#fff'], ['#12868c', '#fff'], ['#ff8a3c', '#2a0a0c'], ['#87553a', '#fff']] as const;
let bahan: Promise<HTMLImageElement> | undefined;
const jadi = new Map<string, Promise<string>>();
let antre: Promise<unknown> = Promise.resolve(); // satu per satu, supaya daftar panjang tidak tersendat
const kanvas = () => { const c = document.createElement('canvas'); c.width = c.height = 300; return [c, c.getContext('2d')!] as const; };

async function kemasan(nama: string) {
  bahan ??= Promise.all([new Promise<HTMLImageElement>((ya, tidak) => { const i = new Image(); i.onload = () => ya(i); i.onerror = tidak; i.src = alamat('polos'); }), document.fonts.load('800 60px "Host Grotesk Variable"')]).then(x => x[0]);
  const polos = await bahan, [c, x] = kanvas(), t = (nama.trim() || 'Barang').toUpperCase();
  const [warna, tinta] = WARNA[[...t].reduce((a, q) => (a * 31 + q.codePointAt(0)!) >>> 0, 7) % WARNA.length]!;
  const baris: string[] = [];
  for (const q of t.split(/\s+/)) { const a = baris.at(-1); if (a && (a + ' ' + q).length <= 8) baris[baris.length - 1] = a + ' ' + q; else baris.push(q); }
  x.drawImage(polos, 0, 0, 300, 300); x.globalCompositeOperation = 'multiply'; x.fillStyle = warna; x.fillRect(0, 0, 300, 300);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(polos, 0, 0, 300, 300); x.globalCompositeOperation = 'source-over';
  x.translate(150, 146); x.rotate(0.05); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = tinta;
  const huruf = (u: number) => { x.font = `800 ${u}px "Host Grotesk Variable",sans-serif`; };
  const tiga = baris.slice(0, 3), ukuran = tiga.map(l => { huruf(60); return Math.min(56, (60 * 158) / x.measureText(l).width); });
  let y = -ukuran.reduce((a, b) => a + b * 0.98, 0) / 2;
  tiga.forEach((l, i) => { const u = ukuran[i]!; huruf(u); x.fillText(l, 0, y + u * 0.52); y += u * 0.98; });
  return c.toDataURL('image/webp', 0.86);
}

export function useGambar({ id, nama, gambar }: { id?: string; nama: string; gambar: string | null }) {
  const siap = gambar?.startsWith('foto:') ? `/api/barang/${id}/foto?v=${gambar.slice(5)}` : gambar?.startsWith('blob:') ? gambar
    : gambar && gambar in SIAP ? alamat(gambar) : gambar !== 'polos' && tebak(nama) ? alamat(tebak(nama)) : '';
  const [buatan, setBuatan] = useState('');
  useEffect(() => {
    if (siap) return;
    let batal = false;
    if (!jadi.has(nama)) { const p = antre.then(() => new Promise(l => setTimeout(l))).then(() => kemasan(nama)); jadi.set(nama, p); antre = p.catch(() => {}); }
    jadi.get(nama)!.then(g => { if (!batal) setBuatan(g); }, () => jadi.delete(nama));
    return () => { batal = true; };
  }, [siap, nama]);
  return siap || buatan || undefined;
}

/** Foto dipotong persegi dan diperkecil di HP sebelum dikirim. */
export async function perkecil(f: File): Promise<Blob> {
  const b = await createImageBitmap(f), m = Math.min(b.width, b.height), [c, x] = kanvas();
  x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 300);
  x.drawImage(b, (b.width - m) / 2, (b.height - m) / 2, m, m, 0, 0, 300, 300);
  const jadikan = (jenis: string) => new Promise<Blob>((ya, tidak) => c.toBlob(h => (h ? ya(h) : tidak(new Error('foto gagal'))), jenis, 0.82));
  const w = await jadikan('image/webp');
  return w.type === 'image/webp' ? w : jadikan('image/jpeg'); // Safari tidak bisa membuat webp dan memberi png yang jauh lebih besar
}
