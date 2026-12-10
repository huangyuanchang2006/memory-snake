import { Router } from 'express';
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
} from '../pay/alipayClient.js';
import { defaultOrderStore, type OrderRecord, type OrderStoreLike, yuanToCents } from '../pay/orderStore.js';

const greenhouseProduct = {
  sku: 'scene_dlc_greenhouse',
  sceneId: 'greenhouse',
  subject: 'SnackSnake 情绪贪吃蛇｜雨夜温室花房场景',
} as const;

function safeStageIndex(value: unknown): number {
  const index = Number(value);
  return Number.isFinite(index) ? Math.max(1, Math.floor(index)) : 1;
}

export function createPaymentRouter(store: OrderStoreLike = defaultOrderStore) {
  const router = Router();
  // --- Alipay Vibe Pay (alipay.trade.page.pay) ---
  router.post('/create', async (req, res) => {
    const { stageId, stageIndex = 1, sku, sceneId = 'greenhouse' } = req.body ?? {};
    if (sku !== 'stage_keepsake_scroll' && sku !== 'scene_dlc_greenhouse') {
      res.status(400).json({ error: 'INVALID_SKU', message: '无效的商品编号。' });
      return;
    }
    const safeStageId = typeof stageId === 'string' ? stageId.trim() : '';
    if (sku === 'stage_keepsake_scroll' && !safeStageId) {
      res.status(400).json({ error: 'INVALID_STAGE', message: '缺少有效的蜕皮阶段标识。' });
      return;
    }
    if (sku === 'scene_dlc_greenhouse' && sceneId !== 'greenhouse') {
      res.status(400).json({ error: 'INVALID_SCENE', message: '无效的付费场景。' });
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
      const product = sku === 'scene_dlc_greenhouse'
        ? greenhouseProduct
        : {
            sku,
            stageId: safeStageId,
            subject: `SnackSnake 情绪贪吃蛇｜第${safeStageIndex(stageIndex)}阶段精装水彩回忆画卷`,
          };
      const order = await store.createOrder({ ...product, totalAmount: '9.90' });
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

  router.get('/query/:outTradeNo', async (req, res) => {
    const outTradeNo = String(req.params.outTradeNo || '').trim();
    let order: OrderRecord | undefined;
    try {
      order = await store.getOrder(outTradeNo);
    } catch {
      res.status(502).json({ error: 'ORDER_STORE_UNAVAILABLE', message: '暂时无法读取订单，请稍后重试。' });
      return;
    }
    if (!order) {
      // Verify directly against Alipay when the serverless order store misses.
      if (process.env.VERCEL && /^SS(?:GH)?\d+[A-Z0-9]+$/.test(outTradeNo) && getPayMode() !== 'unconfigured') {
        try {
          const outcome = await queryAlipayTrade(outTradeNo);
          const expectedCents = 990;
          const amountCents = outcome.totalAmount ? yuanToCents(outcome.totalAmount) : null;
          const unlocked = outcome.mappedStatus === 'PAID' && amountCents === expectedCents;
          const isGreenhouse = outTradeNo.startsWith('SSGH');
          const product = isGreenhouse ? greenhouseProduct : {
            stageId: 'verified',
            sku: 'stage_keepsake_scroll',
            subject: 'SnackSnake 情绪贪吃蛇｜精装水彩回忆画卷',
          };
          res.json({
            order: {
              outTradeNo,
              ...product,
              totalAmount: isGreenhouse ? '9.90' : outcome.totalAmount ?? '9.90',
              totalCents: isGreenhouse ? expectedCents : amountCents ?? expectedCents,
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
    if (order.status === 'REFUNDED') {
      res.json({ order, tradeStatus: 'TRADE_CLOSED', unlocked: false });
      return;
    }
    if (getPayMode() === 'unconfigured') {
      res.json({ order, tradeStatus: 'UNKNOWN', unlocked: false });
      return;
    }
    try {
      const outcome = await queryAlipayTrade(outTradeNo);
      if (outcome.mappedStatus === 'PAID') {
        const amountCents = outcome.totalAmount
          ? yuanToCents(outcome.totalAmount)
          : order.sku === 'stage_keepsake_scroll' ? order.totalCents : null;
        if (amountCents === order.totalCents) {
          const updated = await store.markPaid(outTradeNo, {
            alipayTradeNo: outcome.alipayTradeNo,
          });
          res.json({
            order: updated ?? order,
            tradeStatus: outcome.tradeStatus,
            unlocked: updated?.status === 'PAID',
          });
          return;
        }
      }
      if (outcome.mappedStatus === 'CLOSED') {
        const updated = await store.markClosed(outTradeNo);
        res.json({ order: updated ?? order, tradeStatus: outcome.tradeStatus, unlocked: false });
        return;
      }
      res.json({ order, tradeStatus: outcome.tradeStatus, unlocked: false });
    } catch {
      // Pending / unknown trade states must NOT return HTTP 500
      res.json({ order, tradeStatus: 'UNKNOWN', unlocked: false });
    }
  });

  router.post('/notify', async (req, res) => {
    const rawBody = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawBody)) {
      if (typeof v === 'string') params[k] = v;
    }

    if (!verifyAlipayNotifySignature(params)) {
      res.type('text/plain').send('fail');
      return;
    }

    try {
      const cfg = loadAlipayConfig();
      const outTradeNo = params.out_trade_no;
      const order = outTradeNo ? await store.getOrder(outTradeNo) : undefined;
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
        const updated = await store.markPaid(order.outTradeNo, {
          alipayTradeNo: params.trade_no,
          notifyId: params.notify_id,
        });
        if (!updated) {
          res.type('text/plain').send('fail');
          return;
        }
      } else if (params.notify_id) {
        await store.recordNotifySeen(order.outTradeNo, params.notify_id);
      }
      res.type('text/plain').send('success');
    } catch {
      res.type('text/plain').send('fail');
    }
  });

  router.post('/refund', async (req, res) => {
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

    try {
      const guard = await store.canRefund(outTradeNo, refundCents, requestNo);
      if (!guard.ok) {
        res.status(400).json({ error: guard.reason, message: '该订单当前不满足退款条件。' });
        return;
      }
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
      const updated = await store.saveRefund(outTradeNo, {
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

  router.get('/refund/:outTradeNo', async (req, res) => {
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

  router.post('/close', async (req, res) => {
    const { outTradeNo } = req.body ?? {};
    if (typeof outTradeNo !== 'string' || !outTradeNo.trim()) {
      res.status(400).json({ error: 'INVALID_TRADE_NO', message: '缺少商户订单号。' });
      return;
    }
    try {
      const order = await store.getOrder(outTradeNo.trim());
      if (!order) {
        res.status(404).json({ error: 'ORDER_NOT_FOUND', message: '未找到对应订单。' });
        return;
      }
      const outcome = await closeAlipayTrade(order.outTradeNo);
      const updated = outcome.closed ? await store.markClosed(order.outTradeNo) : await store.getOrder(order.outTradeNo);
      res.json({ ok: outcome.closed, order: updated });
    } catch {
      res.status(502).json({ error: 'CLOSE_FAILED', message: '关闭未付款交易失败。' });
    }
  });
  return router;
}
