import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { createApiApp } from './server/app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = createApiApp();

  // ---------------------------------------------------------------------------
  // Frontend dev middleware (Vite) or static dist serving (production)
  // ---------------------------------------------------------------------------
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableViteWsTransport = {
      name: 'disable-hmr-websocket-transport',
      enforce: 'post' as const,
      transform(code: string, id: string) {
        if (!id.replace(/\\/g, '/').includes('vite/dist/client/client.mjs')) {
          return null;
        }
        const marker = 'const createWebSocketModuleRunnerTransport = (options) => {';
        const start = code.indexOf(marker);
        if (start === -1) return null;
        let depth = 0;
        let end = -1;
        for (let i = start + marker.length - 1; i < code.length; i++) {
          if (code[i] === '{') depth++;
          else if (code[i] === '}') {
            depth--;
            if (depth === 0) {
              end = code[i + 1] === ';' ? i + 2 : i + 1;
              break;
            }
          }
        }
        if (end === -1) return null;
        const stub =
          'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, disconnect() {}, send() {} });';
        return {
          code: code.slice(0, start) + stub + code.slice(end),
          map: null,
        };
      },
    };
    const vite = await createViteServer({
      plugins: [disableViteWsTransport],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(500).send('Frontend build not found');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
