import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createOrderStore, getOrderStoreMode, KvOrderStore, OrderStore, resolveKvConfig, yuanToCents } from './orderStore.js';
import { evaluateNotifyBusinessRules, resolveRequestReturnUrl } from './alipayClient.js';

test('OrderStore persists orders, marks paid idempotently, and guards cumulative refunds', () => {
  const tmpFile = path.join(os.tmpdir(), `snacksnake-orders-${Date.now()}.json`);
  try {
    const store = new OrderStore(tmpFile);
    const order = store.createOrder({
      stageId: 'stage-1',
      sku: 'stage_keepsake_scroll',
      totalAmount: '9.90',
      subject: 'SnackSnake 第 1 阶段精装水彩回忆画卷',
    });

    assert.equal(order.totalCents, 990);
    assert.equal(order.status, 'CREATED');

    const paid = store.markPaid(order.outTradeNo, {
      alipayTradeNo: '202612080001',
      notifyId: 'notify-1',
    });
    assert.equal(paid?.status, 'PAID');

    // Reload from disk to verify persistence
    const reloaded = new OrderStore(tmpFile);
    assert.equal(reloaded.getOrder(order.outTradeNo)?.status, 'PAID');

    // Guard refund exceeding paid amount
    assert.equal(reloaded.canRefund(order.outTradeNo, 1000, 'req-over').ok, false);
    assert.equal(reloaded.canRefund(order.outTradeNo, 990, 'req-full').ok, true);
    reloaded.saveRefund(order.outTradeNo, {
      outRequestNo: 'req-full',
      refundCents: 990,
      status: 'REFUND_SUCCESS',
    });
    assert.equal(reloaded.getOrder(order.outTradeNo)?.status, 'REFUNDED');
    assert.equal(reloaded.canRefund(order.outTradeNo, 10, 'req-extra').ok, false);
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});

test('evaluateNotifyBusinessRules accepts valid payment and rejects refund/mismatch notifications', () => {
  assert.equal(yuanToCents('9.90'), 990);

  const ok = evaluateNotifyBusinessRules(
    {
      app_id: '2021000001',
      seller_id: '2088100001',
      total_amount: '9.90',
      trade_status: 'TRADE_SUCCESS',
    },
    { appId: '2021000001', totalCents: 990, sellerId: '2088100001' },
  );
  assert.equal(ok.isPaymentSuccess, true);
  assert.equal(ok.shouldAckSuccess, true);

  // Refund notification must NOT be treated as payment success
  const refundNotify = evaluateNotifyBusinessRules(
    {
      app_id: '2021000001',
      seller_id: '2088100001',
      total_amount: '9.90',
      trade_status: 'TRADE_SUCCESS',
      out_biz_no: 'REFUND001',
      refund_fee: '9.90',
    },
    { appId: '2021000001', totalCents: 990, sellerId: '2088100001' },
  );
  assert.equal(refundNotify.isPaymentSuccess, false);
  assert.equal(refundNotify.shouldAckSuccess, true);

  // Amount tampering rejected
  const tampered = evaluateNotifyBusinessRules(
    {
      app_id: '2021000001',
      total_amount: '0.01',
      trade_status: 'TRADE_SUCCESS',
    },
    { appId: '2021000001', totalCents: 990 },
  );
  assert.equal(tampered.isPaymentSuccess, false);
  assert.equal(tampered.shouldAckSuccess, false);
});

const kvUrl = 'https://orders.example.test';
const kvToken = 'test-token';

test('KvOrderStore persists the order lifecycle across instances and merges concurrent updates', async () => {
  const records = new Map<string, string>();
  let conflicts = 0;
  const fetchImpl: typeof fetch = async (url, init) => {
    assert.equal(url, kvUrl);
    assert.equal(init?.method, 'POST');
    assert.equal(new Headers(init?.headers).get('Authorization'), `Bearer ${kvToken}`);
    assert.equal(new Headers(init?.headers).get('Content-Type'), 'application/json');
    const [command, ...args] = JSON.parse(String(init?.body)) as string[];
    switch (command) {
      case 'GET':
        return Response.json({ result: records.get(args[0]) ?? null });
      case 'SET': {
        const [key, value, condition] = args;
        assert.equal(condition, 'NX');
        if (records.has(key)) return Response.json({ result: null });
        records.set(key, value);
        return Response.json({ result: 'OK' });
      }
      case 'EVAL': {
        const [, keyCount, key, previousValue, nextValue] = args;
        assert.equal(keyCount, '1');
        const currentValue = records.get(key);
        if (currentValue !== previousValue) {
          conflicts++;
          return Response.json({ result: currentValue ?? null });
        }
        records.set(key, nextValue);
        return Response.json({ result: 1 });
      }
      default:
        assert.fail(`Unexpected Redis command: ${command}`);
    }
  };
  const first = new KvOrderStore({ url: kvUrl, token: kvToken, fetchImpl });
  const second = new KvOrderStore({ url: kvUrl, token: kvToken, fetchImpl });
  const input = {
    stageId: 'stage-1',
    sku: 'stage_keepsake_scroll' as const,
    totalAmount: '9.90',
    subject: 'SnackSnake 水彩回忆画卷',
  };

  assert.equal(await second.getOrder('missing'), undefined);
  const order = await first.createOrder(input);
  const { outTradeNo } = order;
  assert.ok(records.has(`snacksnake:order:${outTradeNo}`));
  assert.equal(order.status, 'CREATED');
  assert.equal(order.totalCents, 990);
  assert.deepEqual(await second.getOrder(outTradeNo), order);
  assert.deepEqual(await second.canRefund(outTradeNo, 100, 'refund-1'), { ok: false, reason: 'ORDER_NOT_PAID' });

  const payment = { alipayTradeNo: '202612080001', notifyId: 'payment-notify' };
  const paid = await second.markPaid(outTradeNo, payment);
  assert.equal(paid?.status, 'PAID');
  assert.ok(paid.paidAt);
  assert.equal(paid.alipayTradeNo, payment.alipayTradeNo);
  assert.deepEqual(paid.processedNotifyIds, [payment.notifyId]);
  assert.deepEqual(await first.markPaid(outTradeNo, payment), paid);
  assert.deepEqual(await first.markClosed(outTradeNo), paid);

  await Promise.all([
    first.recordNotifySeen(outTradeNo, 'notify-1'),
    second.recordNotifySeen(outTradeNo, 'notify-2'),
  ]);
  assert.equal(conflicts, 1);
  await second.recordNotifySeen(outTradeNo, 'notify-1');
  assert.deepEqual((await first.getOrder(outTradeNo))?.processedNotifyIds, [payment.notifyId, 'notify-1', 'notify-2']);

  assert.deepEqual(await first.canRefund(outTradeNo, 1000, 'over'), { ok: false, reason: 'REFUND_EXCEEDS_PAID_AMOUNT' });
  const refund = { outRequestNo: 'refund-1', refundCents: 990 };
  assert.deepEqual(await second.canRefund(outTradeNo, 990, refund.outRequestNo), { ok: true });
  const pending = await first.saveRefund(outTradeNo, { ...refund, status: 'PENDING' });
  assert.equal(pending?.refundedCents, 0);
  assert.deepEqual(await second.canRefund(outTradeNo, 990, refund.outRequestNo), { ok: true, existing: pending.refunds[0] });
  assert.deepEqual(await second.canRefund(outTradeNo, 500, refund.outRequestNo), { ok: false, reason: 'OUT_REQUEST_NO_AMOUNT_MISMATCH' });

  const success = { ...refund, status: 'REFUND_SUCCESS' as const };
  const [refunded, duplicate] = await Promise.all([
    first.saveRefund(outTradeNo, success),
    second.saveRefund(outTradeNo, success),
  ]);
  assert.equal(refunded?.status, 'REFUNDED');
  assert.equal(refunded.refundedCents, 990);
  assert.deepEqual(refunded.refunds, [{ ...pending.refunds[0], status: 'REFUND_SUCCESS' }]);
  assert.deepEqual(duplicate, refunded);
  assert.deepEqual(await second.getOrder(outTradeNo), refunded);
  assert.equal((await second.canRefund(outTradeNo, 1, 'extra')).ok, false);

  const unpaid = await second.createOrder(input);
  const closed = await first.markClosed(unpaid.outTradeNo);
  assert.equal(closed?.status, 'CLOSED');
  assert.deepEqual(await second.getOrder(unpaid.outTradeNo), closed);
});

test('order store selects KV with a complete credential pair and preserves file and Vercel fallbacks', () => {
  const upstash = {
    UPSTASH_REDIS_REST_URL: ' https://upstash.example.test ',
    UPSTASH_REDIS_REST_TOKEN: ' upstash-token ',
  };
  const kv = { KV_REST_API_URL: ` ${kvUrl} `, KV_REST_API_TOKEN: ` ${kvToken} ` };
  assert.deepEqual(resolveKvConfig({ ...upstash, ...kv }), { url: kvUrl, token: kvToken });
  assert.deepEqual(resolveKvConfig({ ...upstash, ...kv, KV_REST_API_TOKEN: ' ' }), {
    url: 'https://upstash.example.test', token: 'upstash-token',
  });
  assert.equal(resolveKvConfig({ KV_REST_API_URL: kvUrl, UPSTASH_REDIS_REST_TOKEN: kvToken }), undefined);
  assert.equal(getOrderStoreMode(kv), 'kv');
  assert.equal(getOrderStoreMode({ ...upstash, VERCEL: '1' }), 'kv');
  assert.equal(getOrderStoreMode({}), 'file');
  assert.equal(getOrderStoreMode({ VERCEL: '1', KV_REST_API_TOKEN: kvToken }), 'tmp');

  assert.ok(createOrderStore(kv) instanceof KvOrderStore);
  assert.ok(createOrderStore(upstash) instanceof KvOrderStore);
  assert.ok(createOrderStore({}) instanceof OrderStore);
  assert.ok(createOrderStore({ VERCEL: '1' }) instanceof OrderStore);
});

test('KvOrderStore propagates HTTP failures and Redis command errors', async () => {
  const httpFailure = new KvOrderStore({
    url: kvUrl, token: kvToken, fetchImpl: async () => new Response(null, { status: 500 }),
  });
  await assert.rejects(httpFailure.getOrder('failed'), /Order KV GET failed with HTTP 500/);

  const redisFailure = new KvOrderStore({
    url: kvUrl, token: kvToken, fetchImpl: async () => Response.json({ error: 'ERR denied' }),
  });
  await assert.rejects(redisFailure.getOrder('failed'), /Order KV GET failed: ERR denied/);
});

test('resolveRequestReturnUrl keeps return_url same-origin for trusted siblings and rejects untrusted origins', () => {
  const prodEnv = {
    PUBLIC_BASE_URL: 'https://www.snack-snake.site',
    VERCEL: '1',
    VERCEL_URL: 'snack-snake-preview.vercel.app',
  };
  const prodDefault = 'https://www.snack-snake.site/payment/result';

  // Exact match and apex/www sibling over HTTPS keep localStorage same-origin.
  assert.equal(
    resolveRequestReturnUrl(prodDefault, { origin: 'https://www.snack-snake.site' }, prodEnv),
    prodDefault,
  );
  assert.equal(
    resolveRequestReturnUrl(prodDefault, { origin: 'https://snack-snake.site' }, prodEnv),
    'https://snack-snake.site/payment/result',
  );
  assert.equal(
    resolveRequestReturnUrl(prodDefault, { origin: 'https://snack-snake-preview.vercel.app' }, prodEnv),
    'https://snack-snake-preview.vercel.app/payment/result',
  );

  // Reject protocol downgrade, attacker origins, and loopback in Vercel production.
  assert.equal(
    resolveRequestReturnUrl(prodDefault, { origin: 'http://snack-snake.site' }, prodEnv),
    prodDefault,
  );
  assert.equal(
    resolveRequestReturnUrl(prodDefault, { origin: 'https://evil.example' }, prodEnv),
    prodDefault,
  );
  assert.equal(
    resolveRequestReturnUrl(prodDefault, { origin: 'http://127.0.0.1:3001' }, prodEnv),
    prodDefault,
  );

  // Local server without PUBLIC_BASE_URL adapts to loopback Origin or Host.
  assert.equal(
    resolveRequestReturnUrl(
      'http://localhost:5173/payment/result',
      { host: '127.0.0.1:4291', protocol: 'http' },
      {},
    ),
    'http://127.0.0.1:4291/payment/result',
  );
  assert.equal(
    resolveRequestReturnUrl(
      'http://localhost:5173/payment/result',
      { origin: 'http://127.0.0.1:3001', host: 'localhost:3001' },
      { PUBLIC_BASE_URL: 'http://localhost:5173' },
    ),
    'http://127.0.0.1:3001/payment/result',
  );
  assert.equal(
    resolveRequestReturnUrl(
      'http://localhost:5173/payment/result',
      { origin: 'https://evil.example', host: 'localhost:3001' },
      { PUBLIC_BASE_URL: 'http://localhost:5173' },
    ),
    'http://localhost:5173/payment/result',
  );
});
