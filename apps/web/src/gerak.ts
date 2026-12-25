import { flushSync } from 'react-dom';
import { navigate } from 'wouter/use-browser-location';

const diam = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const DASAR = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Pindah layar. Bar Bayar melar jadi layar pembayaran lewat View Transition, kalau browsernya bisa. */
export function pindah(ke: string, ganti = false) {
  const jalan = () => navigate(DASAR + ke, { replace: ganti });
  if (!document.startViewTransition || diam()) return jalan();
  document.startViewTransition(() => flushSync(jalan)).ready.catch(() => {});
}

/** Gambar barang terbang ke bar Bayar. */
export function terbang(dari: HTMLElement | null) {
  const g = dari?.querySelector('img');
  if (!g || diam()) return;
  const a = g.getBoundingClientRect(), n = g.cloneNode() as HTMLImageElement;
  requestAnimationFrame(() => {
    const tuju = document.querySelector('[data-tuju]');
    if (!tuju) return;
    const b = tuju.getBoundingClientRect(), x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2;
    n.className = 'fl'; n.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px`;
    document.body.append(n);
    n.animate([{ transform: 'none' }, { transform: `translate(${x * 0.45}px,${Math.min(0, y) - 46}px) scale(.95) rotate(-10deg)`, offset: 0.4 }, { transform: `translate(${x}px,${y}px) scale(.25) rotate(14deg)`, opacity: 0.6 }],
      { duration: 430, easing: 'ease-in-out' }).onfinish = () => n.remove();
  });
}

let suara: AudioContext | undefined;
export function bip() {
  try {
    suara ??= new AudioContext();
    const o = suara.createOscillator(), g = suara.createGain();
    o.frequency.value = 1900; g.gain.value = 0.06;
    o.connect(g).connect(suara.destination); o.start(); o.stop(suara.currentTime + 0.07);
  } catch { /* tanpa suara tidak apa-apa */ }
}
