import { useSyncExternalStore } from 'react';

// Bagian Web Bluetooth yang dipakai. Hanya ada di Chrome Android dan Chrome laptop, tidak di iPhone.
type Saluran = { properties: { write: boolean; writeWithoutResponse: boolean }; writeValueWithResponse(b: BufferSource): Promise<void>; writeValueWithoutResponse(b: BufferSource): Promise<void> };
type Alat = EventTarget & { name?: string; gatt: { connected: boolean; connect(): Promise<{ getPrimaryServices(): Promise<{ getCharacteristics(): Promise<Saluran[]> }[]> }>; disconnect(): void } };
const bt = (navigator as { bluetooth?: { requestDevice(o: object): Promise<Alat>; getDevices?(): Promise<Alat[]> } }).bluetooth;
export const bisaBluetooth = !!bt;
// Layanan cetak yang dipakai printer 58 mm yang banyak dijual.
const LAYANAN = [0x18f0, 0xff00, 0xffe0, 0xae30, 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', '49535343-fe7d-4ae5-8fa9-9fafd205e455'];
const KUNCI = 'kaswar.printer';

let alat: Alat | undefined, nama = localStorage.getItem(KUNCI);
const dengar = new Set<() => void>();
const setNama = (n: string | null) => { nama = n; if (n) localStorage.setItem(KUNCI, n); else localStorage.removeItem(KUNCI); dengar.forEach(f => f()); };
export const usePrinter = () => useSyncExternalStore(f => (dengar.add(f), () => dengar.delete(f)), () => nama);

export async function pilihPrinter() {
  alat = await bt!.requestDevice({ acceptAllDevices: true, optionalServices: LAYANAN });
  await saluran();
  setNama(alat.name || 'Printer');
}
export const lepasPrinter = () => { alat?.gatt.disconnect(); alat = undefined; setNama(null); };

async function saluran() {
  alat ??= (await bt?.getDevices?.().catch(() => []))?.find(a => a.name === nama);
  if (!alat) { setNama(null); throw new Error('Printernya perlu dipilih lagi di Menu, Struk dan printer.'); }
  try {
    const s = await alat.gatt.connect();
    for (const l of await s.getPrimaryServices()) for (const c of await l.getCharacteristics()) if (c.properties.write || c.properties.writeWithoutResponse) return c;
  } catch { throw new Error('Printer tidak terjangkau. Pastikan menyala dan dekat.'); }
  throw new Error('Alat ini tidak dikenali sebagai printer struk.');
}
/** Printer murah hanya sanggup menerima sedikit demi sedikit. */
export async function cetak(isi: Uint8Array<ArrayBuffer>) {
  const c = await saluran();
  for (let i = 0; i < isi.length; i += 100) {
    const p = isi.slice(i, i + 100);
    if (c.properties.write) await c.writeValueWithResponse(p); else { await c.writeValueWithoutResponse(p); await new Promise(r => setTimeout(r, 20)); }
  }
}
