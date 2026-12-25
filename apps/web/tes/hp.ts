import type { Page } from '@playwright/test';
/** Menjadikan browser ini HP yang sudah tersambung dan sudah memasukkan PIN. */
export const hp = (page: Page, kunci: string, alamat = 'http://localhost:3100') =>
  page.context().addCookies([{ name: 'kaswar', value: kunci, url: `${alamat}/api/`, httpOnly: true, sameSite: 'Strict' }]);
