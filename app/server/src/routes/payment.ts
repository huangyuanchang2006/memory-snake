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
  resolveRequestReturnUrl,
  verifyAlipayNotifySignature,
} from '../pay/alipayClient.js';
import { centsToYuan, defaultOrderStore, type OrderRecord, type OrderStoreLike, yuanToCents } from '../pay/orderStore.js';

const greenhouseProduct = {
  sku: 'scene_dlc_greenhouse',
  sceneId: 'greenhouse',
  subject: 'SnackSnake 情绪贪吃蛇｜雨夜温室花房场景',
} as const;

const productCents = 990;
const productPrice = centsToYuan(productCents);

function paymentResult(order: OrderRecord, outTradeNo: string, tradeStatus = 'TRADE_SUCCESS') {
  // An unbound paid scroll is different from a payment we cannot confirm.
  if (order.status !== 'PAID' || order.outTradeNo !== outTradeNo ||
      order.totalCents !== productCents || order.totalAmount !== productPrice ||
      order.refunds.some((refund) => refund.status === 'PENDING')) {
    return { order, tradeStatus: 'UNKNOWN', unlocked: false };
  }
  if (order.sku === greenhouseProduct.sku) {
    const unlocked = outTradeNo.startsWith('SSGH') && order.sceneId === greenhouseProduct.sceneId && !order.stageId;
    return { order, tradeStatus, unlocked };
  }
  const unlocked = order.sku === 'stage_keepsake_scroll' && /^SS\d/.test(outTradeNo) && !order.sceneId &&
    typeof order.stageId === 'string' && !!order.stageId.trim() && order.stageId !== 'verified';
  return { order, tradeStatus, unlocked };
}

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
    if (sku === 'stage_keepsake_scroll' && (!safeStageId || safeStageId === 'verified')) {
      res.status(400).json({ error: 'INVALID_STAGE', message: '缺少有效的蜕皮阶段标识。' });
      return;
    }
    if (sku === 'scene_dlc_greenhouse' && sceneId !== 'greenhouse') {
      res.status(400).json({ error: 'INVALID_SCENE', message: '无效的付费场景。' });
      return;
    }
    const cfg = loadAlipayConfig();
    if (!cfg) {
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
      const order = await store.createOrder({ ...product, totalAmount: productPrice });
      const returnUrl = resolveRequestReturnUrl(cfg.returnUrl, {
        origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
        host: typeof req.headers.host === 'string' ? req.headers.host : undefined,
        forwardedHost:
          typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host']
            : undefined,
        forwardedProto:
          typeof req.headers['x-forwarded-proto'] === 'string'
            ? req.headers['x-forwarded-proto']
            : undefined,
        protocol: req.protocol,
      });
      const formHtml = createPagePayFormHtml({
        outTradeNo: order.outTradeNo,
        totalAmount: order.totalAmount,
        subject: order.subject,
        returnUrl,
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
    res.setHeader('Cache-Control', 'no-store');
    const outTradeNo = String(req.params.outTradeNo || '').trim();
    if (!outTradeNo || outTradeNo.length > 64 || !/^[A-Za-z0-9_-]+$/.test(outTradeNo)) {
      res.status(400).json({ error: 'INVALID_TRADE_NO', message: '订单号格式不正确，请核对后重试。' });
      return;
    }
    let order: OrderRecord | undefined;
    try {
      order = await store.getOrder(outTradeNo);
    } catch {
      res.status(502).json({ error: 'ORDER_STORE_UNAVAILABLE', message: '暂时无法读取订单，请稍后重试。' });
      return;
    }
    const notFound = () => res.status(404).json({
      error: 'ORDER_NOT_FOUND', message: '未找到对应的商户订单。',
    });
    if (!order && (!process.env.VERCEL || !/^SS(?:GH)?\d+[A-Z0-9]+$/.test(outTradeNo))) {
      notFound();
      return;
    }
    if (order?.status === 'PAID') {
      res.json(paymentResult(order, outTradeNo));
      return;
    }
    if (order?.status === 'REFUNDED' || order?.status === 'CLOSED') {
      res.json({ order, tradeStatus: 'TRADE_CLOSED', unlocked: false });
      return;
    }
    if (getPayMode() === 'unconfigured') {
      res.status(503).json({ error: 'ALIPAY_UNCONFIGURED', message: '查单服务暂不可用，请稍后重试。' });
      return;
    }
    try {
      const outcome = await queryAlipayTrade(outTradeNo);
      const amountCents = yuanToCents(outcome.totalAmount ?? '');
      const paid = outcome.mappedStatus === 'PAID' && amountCents === productCents;
      if (!order) {
        if (outcome.mappedStatus === 'NOT_FOUND') {
          notFound();
          return;
        }
        if (outcome.mappedStatus === 'UNKNOWN') throw new Error('UNKNOWN_TRADE');
        // A greenhouse order identifies a single scene. A scroll order number
        // cannot recover the original journal stage without the merchant ledger.
        const isGreenhouse = outTradeNo.startsWith('SSGH');
        const product = isGreenhouse ? greenhouseProduct : {
          sku: 'stage_keepsake_scroll',
          subject: 'SnackSnake 情绪贪吃蛇｜精装水彩回忆画卷',
        };
        res.json({
          order: {
            outTradeNo,
            ...product,
            totalAmount: productPrice,
            totalCents: productCents,
            status: paid ? 'PAID' : outcome.mappedStatus === 'CLOSED' ? 'CLOSED' : 'CREATED',
            alipayTradeNo: outcome.alipayTradeNo,
          },
          tradeStatus: outcome.tradeStatus,
          unlocked: paid && isGreenhouse,
        });
        return;
      }
      if (paid && amountCents === order.totalCents && order.totalAmount === productPrice &&
          order.outTradeNo === outTradeNo) {
        const updated = await store.markPaid(outTradeNo, { alipayTradeNo: outcome.alipayTradeNo });
        res.json(paymentResult(updated ?? order, outTradeNo, outcome.tradeStatus));
        return;
      }
      if (outcome.mappedStatus === 'CLOSED') {
        order = await store.markClosed(outTradeNo) ?? order;
      }
      res.json({ order, tradeStatus: outcome.tradeStatus, unlocked: false });
    } catch {
      res.status(502).json({ error: 'TRADE_QUERY_UNAVAILABLE', message: '暂时无法核验订单，请稍后重试。' });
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
    res.setHeader('Cache-Control', 'no-store');
    const outTradeNo = String(req.params.outTradeNo || '').trim();
    const outRequestNo = String(req.query.outRequestNo || '').trim();
    if (!outTradeNo || !outRequestNo) {
      res.status(400).json({ error: 'MISSING_PARAMS', message: '需要提供 outTradeNo 与 outRequestNo。' });
      return;
    }
    try {
      const { refundCents, ...outcome } = await queryAlipayRefund({ outTradeNo, outRequestNo });
      if (outcome.refundSuccess) {
        const order = await store.getOrder(outTradeNo);
        const refund = order?.refunds.find((item) => item.outRequestNo === outRequestNo);
        if (refund?.status === 'PENDING') {
          if (order?.outTradeNo !== outTradeNo || refundCents !== refund.refundCents) {
            throw new Error('REFUND_MISMATCH');
          }
          const updated = await store.saveRefund(outTradeNo, { outRequestNo, refundCents, status: 'REFUND_SUCCESS' });
          if (!updated) throw new Error('ORDER_NOT_FOUND');
        }
      }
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
