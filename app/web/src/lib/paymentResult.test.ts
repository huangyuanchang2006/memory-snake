import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QueryOrderResponse } from './api';
import {
  createWaitBuyerPayPoller,
  isValidManualTradeNo,
  resolvePaymentResult,
  verifyPendingCheckoutResponse,
  WAIT_BUYER_PAY_POLL_DELAYS_MS,
} from './paymentResult';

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

describe('manual order validation and silent pending verification', () => {
  it('validates manual out_trade_no inputs conservatively', () => {
    expect(isValidManualTradeNo('SS1796859519069F200DA')).toBe(true);
    expect(isValidManualTradeNo('  SSGH1796859519069F200DA  ')).toBe(true);
    expect(isValidManualTradeNo('')).toBe(false);
    expect(isValidManualTradeNo('SS1')).toBe(false);
    expect(isValidManualTradeNo('SS 123456')).toBe(false);
    expect(isValidManualTradeNo('SS123/../../etc')).toBe(false);
    expect(isValidManualTradeNo('S'.repeat(65))).toBe(false);
  });

  it('requires exact PAID + 9.90 + SKU/stage/scene match before confirming silent unlock', () => {
    const pendingScroll = {
      outTradeNo: tradeNo,
      sku: 'stage_keepsake_scroll' as const,
      stageId: stage.id,
      createdAt: '2026-12-25T12:00:00.000Z',
    };
    expect(verifyPendingCheckoutResponse(scroll, pendingScroll)).toEqual({
      kind: 'verified_paid',
      order: scroll.order,
    });
    expect(
      verifyPendingCheckoutResponse(
        { ...scroll, order: { ...scroll.order, totalAmount: '0.01' } },
        pendingScroll,
      ),
    ).toEqual({ kind: 'needs_result_page' });
    expect(
      verifyPendingCheckoutResponse(
        { ...scroll, order: { ...scroll.order, stageId: 'stage-other' } },
        pendingScroll,
      ),
    ).toEqual({ kind: 'needs_result_page' });
    expect(
      verifyPendingCheckoutResponse({ ...scroll, unlocked: false }, pendingScroll),
    ).toEqual({ kind: 'needs_result_page' });
    expect(
      verifyPendingCheckoutResponse(
        { ...scroll, tradeStatus: 'WAIT_BUYER_PAY', order: { ...scroll.order, status: 'CREATED' } },
        pendingScroll,
      ),
    ).toEqual({ kind: 'pending' });
    expect(
      verifyPendingCheckoutResponse(
        { ...scroll, tradeStatus: 'TRADE_CLOSED', order: { ...scroll.order, status: 'CLOSED' } },
        pendingScroll,
      ),
    ).toEqual({ kind: 'closed' });
    expect(
      verifyPendingCheckoutResponse(
        { ...scroll, tradeStatus: 'TRADE_CLOSED', order: { ...scroll.order, status: 'REFUNDED' } },
        pendingScroll,
      ),
    ).toEqual({ kind: 'refunded' });
  });
});

describe('WAIT_BUYER_PAY finite short polling (2s, 4s, 6s)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('polls strictly at 2s, 4s, and 6s then exhausts without further calls', async () => {
    vi.useFakeTimers();
    expect(WAIT_BUYER_PAY_POLL_DELAYS_MS).toEqual([2000, 4000, 6000]);

    const timestamps: number[] = [];
    const phases: string[] = [];
    const poller = createWaitBuyerPayPoller({
      onPoll: async () => {
        timestamps.push(Date.now());
        return 'continue';
      },
      onStateChange: (state) => phases.push(`${state.phase}:${state.attemptIndex}`),
    });

    vi.setSystemTime(0);
    poller.start();
    expect(timestamps).toEqual([]);

    await vi.advanceTimersByTimeAsync(1999);
    expect(timestamps).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(timestamps).toEqual([2000]);

    await vi.advanceTimersByTimeAsync(3999);
    expect(timestamps).toEqual([2000]);

    await vi.advanceTimersByTimeAsync(1);
    expect(timestamps).toEqual([2000, 6000]);

    await vi.advanceTimersByTimeAsync(6000);
    expect(timestamps).toEqual([2000, 6000, 12000]);

    // No 4th poll ever fires.
    await vi.advanceTimersByTimeAsync(30000);
    expect(timestamps).toEqual([2000, 6000, 12000]);
    expect(phases.at(-1)).toBe('exhausted:3');
  });

  it('stops immediately when a poll settles and cancels cleanly on unmount/manual action', async () => {
    vi.useFakeTimers();
    let calls = 0;
    const poller = createWaitBuyerPayPoller({
      onPoll: async () => {
        calls += 1;
        return calls === 2 ? 'stop' : 'continue';
      },
    });
    poller.start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(4000);
    expect(calls).toBe(2);
    await vi.advanceTimersByTimeAsync(20000);
    expect(calls).toBe(2);

    // Manual cancel clears pending timer and aborts in-flight poll signal.
    let aborted = false;
    let cancelledCalls = 0;
    const inflightPoller = createWaitBuyerPayPoller({
      onPoll: (_idx, signal) =>
        new Promise<'continue'>((resolve) => {
          cancelledCalls += 1;
          signal.addEventListener('abort', () => {
            aborted = true;
            resolve('continue');
          });
        }),
    });
    inflightPoller.start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(cancelledCalls).toBe(1);
    inflightPoller.cancel();
    expect(aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(cancelledCalls).toBe(1);
  });
});
