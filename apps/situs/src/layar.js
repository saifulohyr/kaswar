// Potongan layar aplikasi untuk landing page: dipakai Astro saat membuat halaman, lalu dipakai demo.js saat diketuk.
// Datanya karangan dan tidak memanggil server.
import { angka, pecahan, rupiah } from '../../../packages/inti/index.ts';
import { IKON } from '../../web/src/ikon.ts';
export { angka, rupiah };

export const ic = n => `<svg class="ic" viewBox="0 0 256 256" aria-hidden="true"><path d="${IKON[n]}"/></svg>`;
export const im = g => `<img src="/gambar/${g}.webp" alt="" width="256" height="256">`;
// nama, harga, gambar, kategori, stok, satuan, barcode
export const BARANG = [['Mi goreng', 3500, 'mi', 'Makanan', 48, 'bungkus', '8990000100014'], ['Kopi sachet', 2000, 'kopi', 'Minuman', 110, 'sachet', '8990000100021'], ['Telur ½ kg', 15000, 'telur', 'Sembako', 18, 'kantong'], ['Beras 1 kg', 14000, 'beras', 'Sembako', 32, 'kg'], ['Minyak 1 L', 18000, 'minyak', 'Sembako', 14, 'botol', '8990000100052'], ['Sabun cuci', 5000, 'sabun', 'Cuci', 26, 'bungkus', '8990000100069'],
  ['Gula ¼ kg', 4500, 'gula', 'Sembako', 16, 'kantong'], ['Air galon', 6000, 'galon', 'Minuman', 9, 'galon'], ['Kecap', 9000, 'kecap', 'Makanan', 12, 'botol', '8990000100090'], ['Mi kuah', 3500, 'mikuah', 'Makanan', 36, 'bungkus', '8990000100106'], ['Sampo sachet', 1000, 'sampo', 'Cuci', 85, 'sachet', '8990000100113'], ['Gas 3 kg', 22000, 'gas', 'Sembako', 7, 'tabung']];
const WARNA = { 100000: '#d9443f', 50000: '#3f74b8', 20000: '#3f9a5b', 10000: '#7d5aa6', 5000: '#b57a3c', 2000: '#8c8f94', 1000: '#a3a84a' };
const u = n => `style="--u:${WARNA[n] ?? '#9a9a96'}"`;

const ANGKA = [...'0123456789'].map(n => `<em>${n}</em>`).join('');
/** Angka yang berputar seperti argo, dari `dulu` ke `t`. Panjangnya boleh beda. */
export const argo = (t, dulu = t) => { const d = dulu.replace(/\D/g, ''), n = t.replace(/\D/g, '').length; let i = d.length - n;
  return `<span class="bisu">${t}</span><span aria-hidden="true">${[...t].map(c => (/\d/.test(c) ? `<span class="tk" style="--d:${d[i++] ?? 0}" data-d="${c}"><span>${c}</span><i>${ANGKA}</i></span>` : c)).join('')}</span>`; };

/** Kembalian dalam lembar yang harus diambil dari laci. */
export const lembar = n => `<div class="lm">${pecahan(n).map(p => `<span class="lbr" ${u(p.uang)}>${p.jumlah} ${p.uang < 1000 ? `keping ${p.uang}` : `lembar ${p.uang / 1000}rb`}</span>`).join('')}</div>`;
/** Uangnya digambar besar, satu per satu. */
export const uang = n => pecahan(n).flatMap(p => Array.from({ length: p.jumlah }, () => p.uang)).map((n, i, a) => `<i class="ug" style="--u:${WARNA[n]};--i:${i - (a.length - 1) / 2};--k:${i}"><b>${angka(n)}</b><s></s></i>`).join('');

export const hitung = s => s.isi.reduce((h, i) => ({ n: h.n + 1, t: h.t + BARANG[i][1] }), { n: 0, t: 0 });
const beda = s => [...new Set(s.isi)].map(i => [BARANG[i], s.isi.filter(x => x === i).length]);
const KATEGORI = ['Semua', 'Sembako', 'Makanan', 'Minuman', 'Cuci'];
export const V = {
  jual(s) { const h = hitung(s);
    return `<div class="a"><div class="at"><b>Jual apa?</b></div><div class="kt">${KATEGORI.map(k => `<button data-f="${k}" class="${s.f === k ? 'on' : ''}" aria-pressed="${s.f === k}">${k}</button>`).join('')}</div>
      <div class="px gd">${BARANG.map((b, i) => { const n = s.isi.filter(x => x === i).length; return s.f !== 'Semua' && b[3] !== s.f ? '' : `<button data-i="${i}" class="${n ? 'ad' : ''}"><span>${im(b[2])}</span><b>${rupiah(b[1])}</b>${b[0]}${n ? `<em>${n}</em>` : ''}</button>`; }).join('')}</div></div>
      ${h.n ? `<div class="kr"><div>${h.n} barang<b class="tot">${rupiah(h.t)}</b></div><button class="ub" data-z aria-label="Batalkan ketukan terakhir">${ic('arrow-counter-clockwise')}</button><button class="go" data-t="bayar">Bayar</button></div>` : ''}`; },
  bayar(s) { const h = hitung(s), k = s.u.reduce((a, b) => a + b, 0) - h.t;
    return `<div class="a g"><div class="at"><button class="bl" data-t="jual" aria-label="Kembali">${ic('arrow-left')}</button><b>Bayar</b><div class="tump">${beda(s).slice(0, 3).map(([b, n]) => `<span>${im(b[2])}${n > 1 ? `<em>${n}</em>` : ''}</span>`).join('')}</div></div>
      <div class="px"><div class="pth">${h.n} barang</div><div class="bs pth">${rupiah(h.t)}</div><div class="kartu"><div class="br up"><span>Uang pembeli</span><b>${rupiah(k + h.t)}</b></div>
      <div class="uu">${[100000, 50000, 20000, 10000, 5000, 2000, 1000].map(n => `<button class="lbr${s.u.includes(n) ? ' pk' : ''}" ${u(n)} data-u="${n}">${n / 1000}rb</button>`).join('')}<button data-p>Uang pas</button><button data-h aria-label="Hapus uang terakhir">${ic('backspace')}</button></div></div>
      <div class="kb"><div class="s">${k < 0 ? 'Masih kurang' : 'Kembalian'}</div><div class="bs kem ${k < 0 ? 'mr' : ''}">${rupiah(Math.abs(k))}</div>${k > 0 ? lembar(k) : ''}</div></div></div>
      <div class="kk"><button class="tb" data-ok ${k < 0 ? 'disabled' : ''}>Selesai</button></div>`; },
  selesai(s) { const h = hitung(s), d = s.u.reduce((a, b) => a + b, 0), isi = beda(s);
    return `<div class="ms"><div class="bn">${ic('check-circle-fill')}Kembaliannya</div><div class="bs kem">${rupiah(d - h.t)}</div><p>Belanja ${rupiah(h.t)}, dibayar ${rupiah(d)}</p>${d > h.t ? lembar(d - h.t) : ''}
      <div class="nota"><div><b>Warung Bu Sitti</b>${isi.slice(0, 4).map(([b, n]) => `<div class="br"><span>${b[0]}${n > 1 ? ` x ${n}` : ''}</span><span>${angka(b[1] * n)}</span></div>`).join('')}${isi.length > 4 ? `<div class="br"><span>${isi.length - 4} barang lagi</span></div>` : ''}<div class="br jm"><span>Total</span><span>${angka(h.t)}</span></div></div></div>
      <button class="tb" data-b>Pembeli berikutnya</button></div>`; },
};
export const AWAL = { t: 'jual', isi: [0, 0, 2], u: [], f: 'Semua' };

// 05.30: barang yang lewat di depan kamera
export const SCAN = [0, 4, 8, 5, 1, 9];
export const kode = k => { let x = 0, o = ''; for (const c of k + k) for (const w of [+c % 3 + 1, +c % 2 + 1]) { if (x > 100) break; o += `<rect x="${x}" width="${w}" height="24"/>`; x += w + (+c % 4 > 1 ? 2 : 1); } return `<svg viewBox="0 0 104 24" aria-hidden="true">${o}</svg>${k}`; };
export const masuk = (i, n = 1) => { const b = BARANG[i]; return `<div class="r">${im(b[2])}<div><b>${b[0]}</b>Stok jadi ${angka(b[4] + n)} ${b[5]}</div><strong>+${n}</strong></div>`; };

// 19.00: siapa, berapa, janjinya
export const KASBON = [['Bu Tini', 84500, 'Lewat janji, 22 Desember', '22 Desember', 1], ['Pak Rahmat', 42000, 'Janji besok', '27 Desember'], ['Neng Rina', 131000, 'Janji 3 Januari', '3 Januari']];
export const pesan = ([n, u, , j]) => `Halo ${n}, ini dari Warung Bu Sitti. Mau mengingatkan kasbonnya ${rupiah(u)}, janjinya tanggal ${j}. Terima kasih.`;

// Gambar kotak-kotak yang mirip QR. Sengaja tidak bisa dibayar.
export const qr = (() => { let b = 7, d = ''; const acak = () => (b = b * 16807 % 2147483647) / 2147483647, S = [[0, 0], [18, 0], [0, 18]];
  for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) if (!S.some(([a, c]) => x >= a - 1 && x <= a + 7 && y >= c - 1 && y <= c + 7) && acak() > .52) d += `M${x} ${y}h1v1h-1z`;
  for (const [a, c] of S) d += `M${a} ${c}h7v7h-7zM${a + 1} ${c + 1}v5h5v-5zM${a + 2} ${c + 2}h3v3h-3z`;
  return `<svg viewBox="0 0 25 25" role="img" aria-label="Contoh QRIS"><path d="${d}"/></svg>`; })();
