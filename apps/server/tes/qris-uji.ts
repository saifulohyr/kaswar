// Membuat QRIS statis contoh. Pemeriksanya sengaja ditulis dengan cara lain dari packages/inti/qris.ts.
const t = (n: string, isi: string) => n + String(isi.length).padStart(2, '0') + isi;
export const crc = (s: string) => {
  let c = 0xffff;
  for (const h of s) for (let b = 7, x = h.charCodeAt(0); b >= 0; b--) { const atas = (c >> 15) & 1; c = (c << 1) & 0xffff; if (atas !== ((x >> b) & 1)) c ^= 0x1021; }
  return c.toString(16).toUpperCase().padStart(4, '0');
};
export const qrisUji = (nmid: string, nama: string) => {
  const s = t('00', '01') + t('01', '11') + t('26', t('00', 'ID.CO.CONTOH.WWW') + t('01', '936000000000000000') + t('02', '000000000000001') + t('03', 'UMI'))
    + t('51', t('00', 'ID.CO.QRIS.WWW') + t('02', nmid) + t('03', 'UMI')) + t('52', '5411') + t('53', '360') + t('58', 'ID') + t('59', nama) + t('60', 'SUMENEP') + t('61', '69411') + '6304';
  return s + crc(s);
};
