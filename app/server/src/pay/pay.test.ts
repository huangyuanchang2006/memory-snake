import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { OrderStore, yuanToCents } from './orderStore.js';
import { evaluateNotifyBusinessRules } from './alipayClient.js';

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
