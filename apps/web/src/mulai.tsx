import '@fontsource-variable/host-grotesk';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { api, klien } from './api.ts';
import { App } from './App.tsx';
import { kembaliDariGoogle } from './layar/Akun.tsx';
import { SambungNotif } from './layar/Atur.tsx';
import { kabari } from './komponen.tsx';
import './gaya.css';

// Tautan dari pemilik: /app/#undang=... Ditukar dengan kuki, lalu dihapus dari alamat supaya tidak ikut terbagikan.
const kunci = /^#undang=([\w-]+)$/.exec(location.hash)?.[1];
if (kunci) {
  history.replaceState(null, '', location.pathname);
  await api('POST', '/masuk/undangan', { kunci }).catch(e => kabari((e as Error).message));
}
if (location.pathname === `${import.meta.env.BASE_URL}google`) await kembaliDariGoogle();
const notif = /^#notif=([\w-]+)$/.exec(location.hash)?.[1];
createRoot(document.getElementById('app')!).render(<StrictMode><QueryClientProvider client={klien}>{notif ? <SambungNotif kunci={notif} /> : <App />}</QueryClientProvider></StrictMode>);
