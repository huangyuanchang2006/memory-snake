import { describe, expect, it } from 'vitest';
import type { QueryOrderResponse } from './api';
import { resolvePaymentResult } from './paymentResult';

const tradeNo = 'SS1796859519069F200DA';
const stage = { id: 'stage-2', premiumScrollUnlocked: false };
const scroll: QueryOrderResponse = {
  order: {
    outTradeNo: tradeNo, sku: 'stage_keepsake_scroll', stageId: stage.id,
    totalAmount: '9.90', subject: '精装画卷', status: 'PAID',
  },
  tradeStatus: 'TRADE_SUCCESS', unlocked: true,
};

describe('payment result', () => {
  it('keeps an unbound paid scroll and a locally missing stage separate from a saved unlock', () => {
    const missing = { ...scroll, unlocked: false, order: { ...scroll.order, stageId: undefined } };
    expect(resolvePaymentResult(missing, tradeNo, [stage], [])).toEqual({ kind: 'unbound' });
    const legacy = { ...scroll, order: { ...scroll.order, stageId: 'verified' } };
    expect(resolvePaymentResult(legacy, tradeNo, [{ ...stage, id: 'verified' }], [])).toEqual({ kind: 'unbound' });
    expect(resolvePaymentResult(scroll, tradeNo, [{ ...stage, id: 'stage-1' }], [])).toEqual({ kind: 'missingStage' });
  });

  it('requires a matching local order for the actual stage before offering export', () => {
    const expected = { kind: 'scroll', stageId: stage.id, saved: false };
    expect(resolvePaymentResult(scroll, tradeNo, [stage], [])).toEqual(expected);
    const other = { ...stage, premiumScrollUnlocked: true, unlockedOrderNo: 'other' };
    expect(resolvePaymentResult(scroll, tradeNo, [other], [])).toEqual(expected);
    const saved = { ...other, unlockedOrderNo: tradeNo };
    expect(resolvePaymentResult(scroll, tradeNo, [saved], [])).toEqual({ ...expected, saved: true });
    expect(resolvePaymentResult({ ...scroll, unlocked: false }, tradeNo, [saved], [])).toEqual({ kind: 'unbound' });
  });

  it('supports verified greenhouse recovery without a stage and requires local scene access', () => {
    const outTradeNo = 'SSGH1796859519069F200DA';
    const greenhouse: QueryOrderResponse = {
      ...scroll, tradeStatus: 'TRADE_FINISHED',
      order: { ...scroll.order, outTradeNo, sku: 'scene_dlc_greenhouse', stageId: undefined, sceneId: 'greenhouse' },
    };
    const expected = { kind: 'scene', sceneId: 'greenhouse', saved: false };
    expect(resolvePaymentResult(greenhouse, outTradeNo, [], [])).toEqual(expected);
    expect(resolvePaymentResult(greenhouse, outTradeNo, [], ['greenhouse'])).toEqual({ ...expected, saved: true });
    const mixed = { ...greenhouse, order: { ...greenhouse.order, stageId: stage.id } };
    expect(resolvePaymentResult(mixed, outTradeNo, [stage], ['greenhouse'])).toEqual({ kind: 'unconfirmed' });
  });

  it('withholds access for inconsistent identity, price, product, or transaction status', () => {
    for (const data of [
      { ...scroll, order: { ...scroll.order, outTradeNo: 'other' } },
      { ...scroll, order: { ...scroll.order, totalAmount: '0.01' } },
      { ...scroll, order: { ...scroll.order, sku: 'scene_dlc_greenhouse' as const } },
      { ...scroll, tradeStatus: 'UNKNOWN' },
      { ...scroll, tradeStatus: 'TRADE_CLOSED' },
    ]) {
      expect(resolvePaymentResult(data, tradeNo, [stage], [])).toEqual({ kind: 'unconfirmed' });
    }
  });

  it.each([
    ['CREATED', 'WAIT_BUYER_PAY', 'pending'],
    ['CREATED', 'UNKNOWN', 'unconfirmed'],
    ['CLOSED', 'TRADE_CLOSED', 'closed'],
    ['REFUNDED', 'TRADE_CLOSED', 'refunded'],
  ] as const)('reports %s and %s without trusting a stale unlocked flag', (status, tradeStatus, kind) => {
    const data = { ...scroll, tradeStatus, order: { ...scroll.order, status } };
    expect(resolvePaymentResult(data, tradeNo, [stage], [])).toEqual({ kind });
  });
});
