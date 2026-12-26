import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { resolveRuntimeModes } from './runtime.js';
import { createCompanionRouter } from './routes/companion.js';
import { createPaymentRouter } from './routes/payment.js';
import { handleUploadError } from './middleware/uploadError.js';
import { getOrderStoreMode } from './pay/orderStore.js';

const __filename = import.meta?.url ? fileURLToPath(import.meta.url) : '';
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { aiMode, payMode } = resolveRuntimeModes();
    res.json({ ok: true, aiMode, payMode, orderStoreMode: getOrderStoreMode() });
  });

  app.use('/api', createCompanionRouter());
  app.use('/api/pay', createPaymentRouter());

  // Serve built web assets inside app/web/dist when available, with SPA fallback for /payment/result
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  const indexHtmlPath = path.join(webDistDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(webDistDir));
    app.use('/payment', express.static(webDistDir));
    app.use((req, res, next) => {
      const isStaticAssetPath = /^\/(?:payment\/)?(?:assets|art)\//.test(req.path);
      if (req.method === 'GET' && !req.path.startsWith('/api/') && !isStaticAssetPath) {
        res.sendFile(indexHtmlPath);
        return;
      }
      next();
    });
  }

  app.use(handleUploadError);

  return app;
}
