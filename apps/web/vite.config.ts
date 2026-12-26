import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/app/',
  server: { proxy: { '/api': 'http://localhost:3000' } },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    manifest: {
      name: 'Kaswar, kasir warung', short_name: 'Kaswar', lang: 'id', start_url: '/app/', scope: '/app/', display: 'standalone',
      background_color: '#bd1218', theme_color: '#bd1218',
      icons: [
        { src: 'ikon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'ikon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'ikon-penuh-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    // Hanya tampilan yang disimpan di HP. Data warung selalu diambil dari server.
    workbox: { globPatterns: ['**/*.{js,css,html,woff2,webp,svg}'], navigateFallback: '/app/index.html' },
  })],
});
