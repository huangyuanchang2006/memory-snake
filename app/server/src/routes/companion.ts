import { Router } from 'express';
import multer from 'multer';
import { generateCompanionResponse, transcribeAudio } from '../ai/siliconflow.js';
import { resolveRuntimeModes } from '../runtime.js';

export function createCompanionRouter() {
  const router = Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

  router.post('/transcribe', (_req, res, next) => {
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

  router.post('/respond', async (req, res) => {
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
  return router;
}
