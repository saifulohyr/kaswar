import '@fontsource-variable/host-grotesk';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { api, klien } from './api.ts';
import { App } from './App.tsx';
import './gaya.css';

// Tautan masuk: /app/#kunci=... Kuncinya ditukar dengan kuki, lalu dihapus dari alamat supaya tidak ikut terbagikan.
const kunci = /^#kunci=([\w-]+)$/.exec(location.hash)?.[1];
if (kunci) {
  history.replaceState(null, '', location.pathname);
  await api('POST', '/masuk', { kunci }).catch(() => {});
}
createRoot(document.getElementById('app')!).render(<StrictMode><QueryClientProvider client={klien}><App /></QueryClientProvider></StrictMode>);
