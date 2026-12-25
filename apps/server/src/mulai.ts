import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { app } from './aplikasi.ts';
import { db } from './db.ts';

// Hasil `npm run build` ikut dilayani dari sini, jadi cukup satu program yang jalan.
const root = fileURLToPath(new URL('../../web/dist', import.meta.url));
const file = (p: string) => p.replace(/^\/app/, '');
app.get('/', c => c.redirect('/app/'));
app.use('/app/*', serveStatic({ root, rewriteRequestPath: file }));
app.get('/app/*', serveStatic({ root, path: 'index.html' }));

const port = Number(process.env.PORT ?? 3000);
const server = serve({ fetch: app.fetch, port }, () => console.log(`Kaswar jalan di http://localhost:${port}/app/`));
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => server.close(() => db.end().then(() => process.exit(0))));
