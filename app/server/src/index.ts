import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { ErrorRequestHandler } from 'express';
import cors from 'cors';
import multer from 'multer';
import { generateCompanionResponse, transcribeAudio } from './ai/siliconflow.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export type AiMode = 'siliconflow' | 'fallback';
export type PayMode = 'sandbox' | 'production' | 'unconfigured';

export function resolveRuntimeModes(env: NodeJS.ProcessEnv = process.env): {
  aiMode: AiMode;
  payMode: PayMode;
} {
  const aiMode: AiMode = env.AI_API_KEY?.trim() ? 'siliconflow' : 'fallback';
  const hasAlipayCreds = Boolean(
    env.ALIPAY_APP_ID?.trim() && env.ALIPAY_PRIVATE_KEY?.trim() && env.ALIPAY_PUBLIC_KEY?.trim(),
  );
  const payMode: PayMode = !hasAlipayCreds
    ? 'unconfigured'
    : env.ALIPAY_ENV === 'production'
      ? 'production'
      : 'sandbox';
  return { aiMode, payMode };
}

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  app.get('/api/health', (_req, res) => {
    const { aiMode, payMode } = resolveRuntimeModes();
    res.json({ ok: true, aiMode, payMode });
  });

  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

  app.post('/api/transcribe', (_req, res, next) => {
    if (resolveRuntimeModes().aiMode === 'fallback') {
      res.status(501).json({
        error: 'ASR_UNCONFIGURED',
        message: '未配置云端语音转写密钥，请使用浏览器语音输入或文字输入。',
      });
      return;
    }
    next();
  }, upload.single('audio'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'AUDIO_REQUIRED', message: '未收到音频文件。' });
      return;
    }
    try {
      res.json(await transcribeAudio(req.file));
    } catch {
      res.status(502).json({
        error: 'ASR_FAILED',
        message: '语音转写暂时不可用，请改用文字输入。',
      });
    }
  });

  app.post('/api/respond', async (req, res) => {
    const { text, source = 'text', silentMode } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length === 0 || text.trim().length > 2000) {
      res.status(400).json({ error: 'INVALID_TEXT', message: '请先写下或说出一句话（2000字以内）。' });
      return;
    }
    if (source !== 'voice' && source !== 'text') {
      res.status(400).json({ error: 'INVALID_SOURCE', message: '输入来源必须为 voice 或 text。' });
      return;
    }
    if (silentMode !== undefined && typeof silentMode !== 'boolean') {
      res.status(400).json({ error: 'INVALID_SILENT_MODE', message: '静默模式必须为布尔值。' });
      return;
    }
    res.json(await generateCompanionResponse({ text, source, silentMode }));
  });

  // Serve built web assets inside app/web/dist when available, with SPA fallback for /payment/result
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  const indexHtmlPath = path.join(webDistDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(webDistDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        res.sendFile(indexHtmlPath);
        return;
      }
      next();
    });
  }

  const handleUploadError: ErrorRequestHandler = (error, _req, res, next) => {
    if (!(error instanceof multer.MulterError)) {
      next(error);
      return;
    }
    if (error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'AUDIO_TOO_LARGE', message: '音频文件不能超过 15 MB。' });
      return;
    }
    res.status(400).json({ error: 'INVALID_AUDIO_UPLOAD', message: '请上传一个音频文件。' });
  };
  app.use(handleUploadError);

  return app;
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  const port = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(port, () => {
    const { aiMode, payMode } = resolveRuntimeModes();
    console.log(`[memory-snake/server] listening on http://localhost:${port} (ai=${aiMode}, pay=${payMode})`);
  });
}
