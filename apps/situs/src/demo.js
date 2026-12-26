// Yang bisa diketuk di landing page: jualan di layar depan, scan, kembalian, dan kasbon.
import { argo, AWAL, BARANG, hitung, im, KASBON, kode, masuk, pesan, rupiah, SCAN, uang, V } from './layar.js';

const $ = s => document.querySelector(s), diam = matchMedia('(prefers-reduced-motion:reduce)'), LEMBUT = 'cubic-bezier(.2,.8,.2,1)';
const gerak = (e, f, o) => { if (e && !diam.matches) e.animate(f, { duration: 420, easing: LEMBUT, fill: 'backwards', ...o }); };
const gulir = (e, t, dulu) => { if (!e) return; e.innerHTML = argo(t, dulu); e.offsetWidth; e.querySelectorAll('.tk').forEach(k => k.style.setProperty('--d', k.dataset.d)); };
/** Gambar barang terbang ke tujuannya. */
const terbang = (g, asal, ke) => { if (!ke || diam.matches) return; const b = ke.getBoundingClientRect(), n = new Image(), x = b.left + b.width / 2 - asal.left - asal.width / 2, y = b.top + b.height / 2 - asal.top - asal.width / 2; n.src = g; n.className = 'fl'; n.style.cssText = `left:${asal.left}px;top:${asal.top}px;width:${asal.width}px`; document.body.append(n);
  n.animate([{ transform: 'none' }, { transform: `translate(${x * .45}px,${Math.min(0, y) - 46}px) rotate(-10deg)`, offset: .4 }, { transform: `translate(${x}px,${y}px) scale(.25) rotate(14deg)`, opacity: .6 }], { duration: 430, easing: 'ease-in-out' }).onfinish = () => n.remove(); };

// --- jualan ---
const el = $('#demo'), s = structuredClone(AWAL);
el.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const a = b.dataset, dari = s.t, dulu = rupiah(hitung(s).t), kem = el.querySelector('.kem')?.querySelector('.bisu')?.textContent ?? el.querySelector('.kem')?.textContent, gb = a.i && b.querySelector('img'), asal = gb && gb.getBoundingClientRect(), geser = ['.a', '.kt'].map(q => el.querySelector(q)), posisi = geser.map(x => [x?.scrollTop, x?.scrollLeft]), adaBar = !!el.querySelector('.kr');
  if (a.i) s.isi.push(+a.i); else if ('z' in a) s.isi.pop(); else if (a.f) s.f = a.f; else if (a.t) { s.t = a.t; s.u = []; } else if (a.u) { if (s.u.length < 20) s.u.push(+a.u); } else if ('p' in a) s.u = [hitung(s).t]; else if ('h' in a) s.u.pop(); else if ('ok' in a) s.t = 'selesai'; else if ('b' in a) Object.assign(s, { t: 'jual', isi: [], u: [], f: 'Semua' });
  el.innerHTML = V[s.t](s);
  if (dari === s.t) {
    ['.a', '.kt'].forEach((q, i) => { const x = el.querySelector(q); if (x) [x.scrollTop, x.scrollLeft] = posisi[i]; });
    const tot = el.querySelector('.tot'), k = el.querySelector('.kem');
    if (tot) gulir(tot, tot.textContent, dulu); if (k) gulir(k, k.textContent, kem);
    if (gb) terbang(gb.src, asal, tot);
    if (tot && !adaBar) gerak(el.querySelector('.kr'), [{ transform: 'translateY(100px)' }, { transform: 'none' }], { easing: 'cubic-bezier(.2,1.4,.4,1)' });
  } else if (s.t === 'bayar') { gerak(el.querySelector('.g'), [{ clipPath: `inset(${el.clientHeight - 80}px 12px 0 round 24px)` }, { clipPath: 'inset(0 round 0)' }], { duration: 460 }); gerak(el.querySelector('.kk'), [{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: 1 }], { duration: 520 }); }
  else if (s.t === 'selesai') { const k = el.querySelector('.kem'); gulir(k, k.textContent, 'Rp0'); gerak(el.querySelector('.nota'), [{ transform: 'translateY(-60px) rotate(6deg)', opacity: 0 }, { transform: 'rotate(-2.5deg)' }], { duration: 700, delay: 150 }); }
  else gerak(el.querySelector('.a'), [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
});

// --- 05.30 scan ---
const kamera = $('#scan'), daftar = $('#masuk'), jml = { 3: 1, 2: 4 }; let ke = 0, urut = [3, 2];
const scan = () => { const i = SCAN[ke++ % SCAN.length], b = BARANG[SCAN[ke % SCAN.length]], g = kamera.querySelector('img'), r = g.getBoundingClientRect(), dulu = g.src;
  jml[i] = (jml[i] ?? 0) + 1; daftar.innerHTML = (urut = [i, ...urut.filter(x => x !== i)]).slice(0, 3).map(x => masuk(x, jml[x])).join('');
  terbang(dulu, r, daftar.querySelector('img')); gerak(daftar.firstElementChild, [{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { delay: 200 });
  g.outerHTML = im(b[2]); kamera.querySelector('.kd').innerHTML = kode(b[6]); gerak(kamera.querySelector('img'), [{ transform: 'translateX(140px)', opacity: 0 }, { transform: 'none', opacity: 1 }]); };
kamera.addEventListener('click', scan);

// --- 10.15 kembalian ---
$('#kasih').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n - 36000, k = $('#kembali');
  b.parentNode.querySelectorAll('button').forEach(x => { x.classList.toggle('pk', x === b); x.setAttribute('aria-pressed', x === b); });
  gulir(k, rupiah(n), k.querySelector('.bisu')?.textContent ?? k.textContent); $('#uang').innerHTML = uang(n); });

// --- 19.00 kasbon ---
$('#orang').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const o = KASBON[b.dataset.o], p = $('#pesan');
  b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); p.textContent = pesan(o); gerak(p, [{ opacity: 0, transform: 'translateY(10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 300 }); });

// --- jam yang berputar mengikuti bagian yang sedang dibaca ---
const jam = $('#jam'); let kini = '05.30'; jam.innerHTML = argo(kini);
const pukul = new IntersectionObserver(z => z.forEach(x => { if (x.isIntersecting && x.target.dataset.jam !== kini) { gulir(jam, x.target.dataset.jam, kini); kini = x.target.dataset.jam; const a = $('#acara'); a.textContent = x.target.dataset.acara; gerak(a, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }]); } }), { rootMargin: '-50% 0px -50% 0px' });
document.querySelectorAll('.wkt').forEach(e => pukul.observe(e));
const muncul = new IntersectionObserver(z => z.forEach(x => { if (!x.isIntersecting) return; muncul.unobserve(x.target); x.target.classList.add('lihat'); if (x.target.contains(kamera)) setTimeout(scan, 700); }), { threshold: .45 });
document.querySelectorAll('.bnd').forEach(e => muncul.observe(e));

// --- tombol yang ikut tertarik jari atau kursor ---
const mg = [...document.querySelectorAll('.mgn')], atur = (b, x, y) => { b.style.setProperty('--x', x); b.style.setProperty('--y', y); };
addEventListener('pointermove', e => { if (diam.matches || e.pointerType !== 'mouse') return; for (const b of mg) { const r = b.parentNode.getBoundingClientRect(), k = b.getBoundingClientRect(), x = e.clientX - k.left - k.width / 2, y = e.clientY - k.top - k.height / 2; if (r.bottom < 0 || r.top > innerHeight) continue; const dekat = Math.abs(x) < k.width / 2 + 40 && Math.abs(y) < k.height / 2 + 40; atur(b, dekat ? x * .16 : 0, dekat ? y * .28 : 0); } });
