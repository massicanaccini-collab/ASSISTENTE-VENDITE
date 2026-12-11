import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleStorageDelete,
  handleStorageFile,
  handleStorageUpload,
} from './server/gcsStorage.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer(): Promise<void> {
  const app = express();
  const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;

  app.disable('x-powered-by');

  app.post(
    '/api/storage/upload',
    express.raw({ type: '*/*', limit: '4.5mb' }),
    (req, res) => {
      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : undefined;
      void handleStorageUpload(req, res, bodyBuffer);
    },
  );

  app.get('/api/storage/file', (req, res) => {
    void handleStorageFile(req, res);
  });

  app.delete('/api/storage/delete', (req, res) => {
    void handleStorageDelete(req, res);
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexHtmlPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[Server] Running on http://0.0.0.0:${port}`);
  });
}

void startServer();
