import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { app } from './aplikasi.ts';
import { db } from './db.ts';

// Hasil `npm run build` ikut dilayani dari sini, jadi cukup satu program yang jalan.
const situs = fileURLToPath(new URL('../../situs/dist', import.meta.url)), root = fileURLToPath(new URL('../../web/dist', import.meta.url));
const file = (p: string) => p.replace(/^\/app/, '');
app.use('/app/*', serveStatic({ root, rewriteRequestPath: file }));
app.get('/app/*', serveStatic({ root, path: 'index.html' }));
// Landing page dan panduan. Alamatnya tanpa .html.
app.use('*', serveStatic({ root: situs, rewriteRequestPath: p => (p === '/' ? '/index.html' : /\.\w+$/.test(p) ? p : p.replace(/\/$/, '') + '.html') }));
app.notFound(async c => c.html(await readFile(situs + '/404.html', 'utf8').catch(() => 'Halaman ini tidak ada.'), 404));

const port = Number(process.env.PORT ?? 3000);
const server = serve({ fetch: app.fetch, port }, () => console.log(`Kaswar jalan di http://localhost:${port}/app/`));
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => server.close(() => db.end().then(() => process.exit(0))));
