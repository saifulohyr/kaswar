import { useEffect, useRef, useState } from 'react';
import { kodeBaku } from '@kaswar/inti';

type Pembaca = { detect: (v: HTMLVideoElement | HTMLCanvasElement) => Promise<{ rawValue: string }[]> };
const JENIS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] as const;

async function buatPembaca(): Promise<Pembaca> {
  const Asli = (globalThis as { BarcodeDetector?: { new (o: object): Pembaca; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (Asli && (await Asli.getSupportedFormats().catch(() => [] as string[])).includes('ean_13')) return new Asli({ formats: JENIS });
  // HP tanpa pembaca bawaan, misalnya iPhone, memakai ZXing. Hanya diunduh kalau perlu.
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([import('barcode-detector/ponyfill'), import('zxing-wasm/reader/zxing_reader.wasm?url')]);
  prepareZXingModule({ overrides: { locateFile: () => wasm } });
  return new BarcodeDetector({ formats: [...JENIS] });
}

/** Isi QR di dalam foto. Foto besar dikecilkan dulu, karena QR yang terlalu besar justru sulit dibaca. */
export async function bacaGambar(f: Blob): Promise<string | undefined> {
  const g = await createImageBitmap(f).catch(() => undefined);
  if (!g) return;
  const baca = await buatPembaca();
  for (const sisi of [1200, 700, 2400]) {
    const s = Math.min(1, sisi / Math.max(g.width, g.height)), c = document.createElement('canvas');
    c.width = Math.round(g.width * s); c.height = Math.round(g.height * s);
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height);
    const isi = (await baca.detect(c).catch(() => []))[0]?.rawValue;
    if (isi) return isi;
  }
}

export function useKamera(terima: (kode: string) => void) {
  const video = useRef<HTMLVideoElement>(null), simpan = useRef(terima), jalur = useRef<MediaStreamTrack>(undefined);
  const [salah, setSalah] = useState(''), [senter, setSenter] = useState<boolean>();
  useEffect(() => { simpan.current = terima; });
  useEffect(() => {
    let mati = false, tunggu = 0, aliran: MediaStream | undefined, lama = '', dilihat = 0;
    const jalan = async () => {
      if (!navigator.mediaDevices) return setSalah('Kamera hanya bisa dipakai di alamat https.');
      try {
        aliran = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
      } catch (e) {
        return setSalah((e as Error).name === 'NotAllowedError' ? 'Kamera belum diizinkan. Buka izin situs di browser, lalu izinkan kamera.' : 'Kamera tidak ditemukan. Pakai alat scan atau ketik barangnya.');
      }
      if (mati || !video.current) return aliran.getTracks().forEach(t => t.stop());
      jalur.current = aliran.getVideoTracks()[0];
      if ((jalur.current?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setSenter(false);
      video.current.srcObject = aliran;
      await video.current.play().catch(() => {});
      let baca: Pembaca;
      try { baca = await buatPembaca(); } catch { return setSalah('Pembaca barcode gagal dimuat. Cek internet lalu buka lagi.'); }
      const lihat = async () => {
        if (mati) return;
        const v = video.current, kini = performance.now();
        const kode = v && v.readyState >= 2 ? (await baca.detect(v).catch(() => []))[0]?.rawValue : undefined;
        if (mati) return;
        if (kode) {
          // Barang yang masih di depan kamera hanya dihitung sekali. Angkat lalu arahkan lagi untuk menambah.
          if (kode !== lama || kini - dilihat > 1000) simpan.current(kodeBaku(kode));
          lama = kode; dilihat = performance.now();
        }
        tunggu = window.setTimeout(lihat, 100);
      };
      void lihat();
    };
    void jalan();
    return () => { mati = true; clearTimeout(tunggu); aliran?.getTracks().forEach(t => t.stop()); };
  }, []);
  const gantiSenter = () => jalur.current?.applyConstraints({ advanced: [{ torch: !senter } as MediaTrackConstraintSet] }).then(() => setSenter(!senter), () => setSenter(undefined));
  return { video, salah, senter, gantiSenter };
}
