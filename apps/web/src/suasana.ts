/** Pagi, siang, sore, atau malam menurut jam HP. */
export const suasana = (j = new Date().getHours()) => (j < 4 || j >= 18 ? 'malam' : j < 11 ? 'pagi' : j < 15 ? 'siang' : 'sore');

/** Warna latar ikut jam, dan bilah atas HP ikut warna layar yang sedang terbuka. */
export function pasangSuasana() {
  const h = document.documentElement;
  h.dataset.jam = suasana();
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = document.querySelector('.g,.ms,.kci') ? getComputedStyle(h).getPropertyValue('--g1') : document.querySelector('.sn') ? '#17100f' : '#ffffff';
}
