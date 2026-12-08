import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { ErrorRequestHandler } from 'express';
import cors from 'cors';
import multer from 'multer';
import { generateCompanionResponse, transcribeAudio } from './ai/siliconflow.js';
import {
  closeAlipayTrade,
  createPagePayFormHtml,
  evaluateNotifyBusinessRules,
  getPayMode,
  loadAlipayConfig,
  queryAlipayRefund,
  queryAlipayTrade,
  refundAlipayTrade,
  verifyAlipayNotifySignature,
} from './pay/alipayClient.js';
import { defaultOrderStore, yuanToCents } from './pay/orderStore.js';

const __filename = import.meta?.url ? fileURLToPath(import.meta.url) : '';
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

dotenv.config({ path: path.resolve(__dirname, '../.env') });

export type AiMode = 'siliconflow' | 'fallback';
export type PayMode = 'sandbox' | 'production' | 'unconfigured';

export function resolveRuntimeModes(
  env: NodeJS.ProcessEnv = process.env,
  sandboxConfigPath?: string,
): {
  aiMode: AiMode;
  payMode: PayMode;
} {
  const aiMode: AiMode = env.AI_API_KEY?.trim() ? 'siliconflow' : 'fallback';
  const payMode: PayMode = getPayMode(env, sandboxConfigPath);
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

  // --- Alipay Vibe Pay (alipay.trade.page.pay) ---
  app.post('/api/pay/create', (req, res) => {
    const { stageId, stageIndex = 1, sku } = req.body ?? {};
    if (typeof stageId !== 'string' || !stageId.trim()) {
      res.status(400).json({ error: 'INVALID_STAGE', message: '缺少有效的蜕皮阶段标识。' });
      return;
    }
    if (sku !== 'stage_keepsake_scroll') {
      res.status(400).json({ error: 'INVALID_SKU', message: '无效的商品编号。' });
      return;
    }
    if (getPayMode() === 'unconfigured') {
      res.status(503).json({
        error: 'ALIPAY_UNCONFIGURED',
        message: '服务端尚未配置支付宝沙箱或正式密钥，无法唤起收银台。',
      });
      return;
    }
    try {
      const safeIndex = Number.isFinite(Number(stageIndex)) ? Math.max(1, Math.floor(Number(stageIndex))) : 1;
      // Server-authoritative pricing: ¥9.90 per stage keepsake scroll + 3 postcards
      const order = defaultOrderStore.createOrder({
        stageId: stageId.trim(),
        sku: 'stage_keepsake_scroll',
        totalAmount: '9.90',
        subject: `SnackSnake 情绪贪吃蛇｜第${safeIndex}阶段精装水彩回忆画卷`,
      });
      const formHtml = createPagePayFormHtml({
        outTradeNo: order.outTradeNo,
        totalAmount: order.totalAmount,
        subject: order.subject,
      });
      res.json({
        outTradeNo: order.outTradeNo,
        totalAmount: order.totalAmount,
        subject: order.subject,
        formHtml,
      });
    } catch {
      res.status(500).json({ error: 'PAY_CREATE_FAILED', message: '创建支付宝订单失败，请检查沙箱配置。' });
    }
  });

  app.get('/api/pay/query/:outTradeNo', async (req, res) => {
    const outTradeNo = String(req.params.outTradeNo || '').trim();
    const order = defaultOrderStore.getOrder(outTradeNo);
    if (!order) {
      // Cross-instance serverless fallback: verify directly against Alipay when local /tmp missed the order
      if (process.env.VERCEL && /^SS\d+[A-Z0-9]+$/.test(outTradeNo) && getPayMode() !== 'unconfigured') {
        try {
          const outcome = await queryAlipayTrade(outTradeNo);
          const expectedCents = 990;
          const amountCents = outcome.totalAmount ? yuanToCents(outcome.totalAmount) : null;
          const unlocked = outcome.mappedStatus === 'PAID' && amountCents === expectedCents;
          res.json({
            order: {
              outTradeNo,
              stageId: 'verified',
              sku: 'stage_keepsake_scroll',
              totalAmount: outcome.totalAmount ?? '9.90',
              totalCents: amountCents ?? expectedCents,
              subject: 'SnackSnake 情绪贪吃蛇｜精装水彩回忆画卷',
              status: unlocked ? 'PAID' : outcome.mappedStatus === 'CLOSED' ? 'CLOSED' : 'CREATED',
              alipayTradeNo: outcome.alipayTradeNo,
              createdAt: new Date().toISOString(),
              refundedCents: 0,
              refunds: [],
              processedNotifyIds: [],
            },
            tradeStatus: outcome.tradeStatus,
            unlocked,
          });
          return;
        } catch {
          res.status(404).json({ error: 'ORDER_NOT_FOUND', message: '未找到对应的商户订单。' });
          return;
        }
      }
      res.status(404).json({ error: 'ORDER_NOT_FOUND', message: '未找到对应的商户订单。' });
      return;
    }
    if (order.status === 'PAID') {
      res.json({ order, tradeStatus: 'TRADE_SUCCESS', unlocked: true });
      return;
    }
    if (getPayMode() === 'unconfigured') {
      res.json({ order, tradeStatus: 'UNKNOWN', unlocked: false });
      return;
    }
    try {
      const outcome = await queryAlipayTrade(outTradeNo);
      if (outcome.mappedStatus === 'PAID') {
        const amountCents = outcome.totalAmount ? yuanToCents(outcome.totalAmount) : order.totalCents;
        if (amountCents === order.totalCents) {
          const updated = defaultOrderStore.markPaid(outTradeNo, {
            alipayTradeNo: outcome.alipayTradeNo,
          });
          res.json({
            order: updated ?? order,
            tradeStatus: outcome.tradeStatus,
            unlocked: true,
          });
          return;
        }
      }
      if (outcome.mappedStatus === 'CLOSED') {
        const updated = defaultOrderStore.markClosed(outTradeNo);
        res.json({ order: updated ?? order, tradeStatus: outcome.tradeStatus, unlocked: false });
        return;
      }
      res.json({ order, tradeStatus: outcome.tradeStatus, unlocked: false });
    } catch {
      // Pending / unknown trade states must NOT return HTTP 500
      res.json({ order, tradeStatus: 'UNKNOWN', unlocked: false });
    }
  });

  app.post('/api/pay/notify', (req, res) => {
    const rawBody = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawBody)) {
      if (typeof v === 'string') params[k] = v;
    }

    if (!verifyAlipayNotifySignature(params)) {
      res.type('text/plain').send('fail');
      return;
    }

    const cfg = loadAlipayConfig();
    const outTradeNo = params.out_trade_no;
    const order = outTradeNo ? defaultOrderStore.getOrder(outTradeNo) : undefined;
    if (!cfg || !order) {
      res.type('text/plain').send('fail');
      return;
    }

    const evaluation = evaluateNotifyBusinessRules(params, {
      appId: cfg.appId,
      totalCents: order.totalCents,
      sellerId: cfg.sellerId,
    });

    if (!evaluation.shouldAckSuccess) {
      res.type('text/plain').send('fail');
      return;
    }

    if (evaluation.isPaymentSuccess) {
      defaultOrderStore.markPaid(order.outTradeNo, {
        alipayTradeNo: params.trade_no,
        notifyId: params.notify_id,
      });
    } else if (params.notify_id) {
      defaultOrderStore.recordNotifySeen(order.outTradeNo, params.notify_id);
    }
    res.type('text/plain').send('success');
  });

  app.post('/api/pay/refund', async (req, res) => {
    const { outTradeNo, refundAmount, outRequestNo, refundReason } = req.body ?? {};
    if (typeof outTradeNo !== 'string' || typeof refundAmount !== 'string') {
      res.status(400).json({ error: 'INVALID_REFUND_PARAMS', message: '缺少订单号或退款金额。' });
      return;
    }
    const refundCents = yuanToCents(refundAmount);
    if (refundCents === null || refundCents <= 0) {
      res.status(400).json({ error: 'INVALID_REFUND_AMOUNT', message: '退款金额格式不正确。' });
      return;
    }
    const requestNo =
      typeof outRequestNo === 'string' && outRequestNo.trim()
        ? outRequestNo.trim()
        : `RF${Date.now()}`;

    const guard = defaultOrderStore.canRefund(outTradeNo, refundCents, requestNo);
    if (!guard.ok) {
      res.status(400).json({ error: guard.reason, message: '该订单当前不满足退款条件。' });
      return;
    }
    try {
      const outcome = await refundAlipayTrade({
        outTradeNo,
        refundAmount: (refundCents / 100).toFixed(2),
        outRequestNo: requestNo,
        refundReason: typeof refundReason === 'string' ? refundReason : undefined,
      });
      if (!outcome.accepted) {
        res.status(502).json({ error: 'REFUND_REJECTED', message: outcome.subMsg || '退款请求未被受理。' });
        return;
      }
      const updated = defaultOrderStore.saveRefund(outTradeNo, {
        outRequestNo: requestNo,
        refundCents,
        status: outcome.fundChange ? 'REFUND_SUCCESS' : 'PENDING',
      });
      res.json({
        ok: true,
        outRequestNo: requestNo,
        fundChange: outcome.fundChange,
        order: updated,
      });
    } catch {
      res.status(502).json({ error: 'REFUND_FAILED', message: '调用支付宝退款接口失败。' });
    }
  });

  app.get('/api/pay/refund/:outTradeNo', async (req, res) => {
    const outTradeNo = String(req.params.outTradeNo || '').trim();
    const outRequestNo = String(req.query.outRequestNo || '').trim();
    if (!outTradeNo || !outRequestNo) {
      res.status(400).json({ error: 'MISSING_PARAMS', message: '需要提供 outTradeNo 与 outRequestNo。' });
      return;
    }
    try {
      const outcome = await queryAlipayRefund({ outTradeNo, outRequestNo });
      res.json(outcome);
    } catch {
      res.status(502).json({ error: 'REFUND_QUERY_FAILED', message: '查询退款状态失败。' });
    }
  });

  app.post('/api/pay/close', async (req, res) => {
    const { outTradeNo } = req.body ?? {};
    if (typeof outTradeNo !== 'string' || !outTradeNo.trim()) {
      res.status(400).json({ error: 'INVALID_TRADE_NO', message: '缺少商户订单号。' });
      return;
    }
    const order = defaultOrderStore.getOrder(outTradeNo.trim());
    if (!order) {
      res.status(404).json({ error: 'ORDER_NOT_FOUND', message: '未找到对应订单。' });
      return;
    }
    try {
      const outcome = await closeAlipayTrade(order.outTradeNo);
      if (outcome.closed) {
        defaultOrderStore.markClosed(order.outTradeNo);
      }
      res.json({ ok: outcome.closed, order: defaultOrderStore.getOrder(order.outTradeNo) });
    } catch {
      res.status(502).json({ error: 'CLOSE_FAILED', message: '关闭未付款交易失败。' });
    }
  });

  // Serve built web assets inside app/web/dist when available, with SPA fallback for /payment/result
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  const indexHtmlPath = path.join(webDistDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    app.use(express.static(webDistDir));
    app.use('/payment', express.static(webDistDir));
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
