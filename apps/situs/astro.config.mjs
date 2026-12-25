import { cpSync } from 'node:fs';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

// Gambar barang dipakai bersama aplikasi kasir, jadi disimpan sekali saja di sana.
cpSync(new URL('../web/public/gambar', import.meta.url), new URL('public/gambar', import.meta.url), { recursive: true });

export default defineConfig({ site: 'https://kaswar.my.id', trailingSlash: 'never', build: { format: 'file' }, integrations: [sitemap()], devToolbar: { enabled: false } });
