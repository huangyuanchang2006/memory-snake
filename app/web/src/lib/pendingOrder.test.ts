import { describe, expect, it, vi } from 'vitest';
import {
  buildPaymentResultUrl,
  clearPendingOrder,
  formatPendingOrderLabel,
  isPendingOrderValid,
  matchesPendingOrderTarget,
  PENDING_ORDER_STORAGE_KEY,
  PENDING_ORDER_TTL_MS,
  readPendingOrder,
  writePendingOrder,
  type PendingOrderStorage,
} from './pendingOrder';

function createMemoryStorage(initial: Record<string, string> = {}): PendingOrderStorage & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('pendingOrder persistence and demo isolation', () => {
  const fixedNow = Date.parse('2026-12-25T12:00:00.000Z');

  it('writes, reads, and conditionally clears scroll and greenhouse pending orders', () => {
    const storage = createMemoryStorage();
    const scroll = writePendingOrder(
      {
        outTradeNo: 'SS1796859519069F200DA',
        sku: 'stage_keepsake_scroll',
        stageId: 'stage-2',
      },
      { storage, nowMs: fixedNow },
    );

    expect(scroll).toEqual({
      outTradeNo: 'SS1796859519069F200DA',
      sku: 'stage_keepsake_scroll',
      stageId: 'stage-2',
      createdAt: '2026-12-25T12:00:00.000Z',
    });
    expect(readPendingOrder({ storage, nowMs: fixedNow + 1000 })).toEqual(scroll);
    expect(
      matchesPendingOrderTarget(scroll!, { sku: 'stage_keepsake_scroll', stageId: 'stage-2' }),
    ).toBe(true);
    expect(
      matchesPendingOrderTarget(scroll!, { sku: 'stage_keepsake_scroll', stageId: 'stage-3' }),
    ).toBe(false);
    expect(formatPendingOrderLabel(scroll!)).toBe('精装水彩回忆画卷');

    // Mismatched outTradeNo must not erase the active pending order.
    expect(clearPendingOrder({ storage, outTradeNo: 'SS9999999999', nowMs: fixedNow })).toBe(false);
    expect(readPendingOrder({ storage, nowMs: fixedNow })).toEqual(scroll);

    // Matching outTradeNo clears cleanly.
    expect(
      clearPendingOrder({ storage, outTradeNo: 'SS1796859519069F200DA', nowMs: fixedNow }),
    ).toBe(true);
    expect(readPendingOrder({ storage, nowMs: fixedNow })).toBeNull();

    const greenhouse = writePendingOrder(
      {
        outTradeNo: 'SSGH1796859519069F200DA',
        sku: 'scene_dlc_greenhouse',
        sceneId: 'greenhouse',
      },
      { storage, nowMs: fixedNow },
    );
    expect(greenhouse).toMatchObject({
      outTradeNo: 'SSGH1796859519069F200DA',
      sku: 'scene_dlc_greenhouse',
      sceneId: 'greenhouse',
    });
    expect(
      matchesPendingOrderTarget(greenhouse!, {
        sku: 'scene_dlc_greenhouse',
        sceneId: 'greenhouse',
      }),
    ).toBe(true);
    expect(formatPendingOrderLabel(greenhouse!)).toBe('雨夜温室花房');
  });

  it('completely isolates synthetic demo mode from reading, writing, or clearing personal orders', () => {
    const storage = createMemoryStorage();
    const personal = writePendingOrder(
      {
        outTradeNo: 'SS1796859519069F200DA',
        sku: 'stage_keepsake_scroll',
        stageId: 'stage-1',
      },
      { storage, nowMs: fixedNow },
    );
    expect(personal).not.toBeNull();

    const getSpy = vi.spyOn(storage, 'getItem');
    const setSpy = vi.spyOn(storage, 'setItem');
    const removeSpy = vi.spyOn(storage, 'removeItem');

    expect(readPendingOrder({ demo: true, storage, nowMs: fixedNow })).toBeNull();
    expect(
      writePendingOrder(
        {
          outTradeNo: 'SSGH1796859519069DEMO',
          sku: 'scene_dlc_greenhouse',
          sceneId: 'greenhouse',
        },
        { demo: true, storage, nowMs: fixedNow },
      ),
    ).toBeNull();
    expect(
      clearPendingOrder({
        demo: true,
        storage,
        outTradeNo: personal!.outTradeNo,
        nowMs: fixedNow,
      }),
    ).toBe(false);

    expect(getSpy).not.toHaveBeenCalled();
    expect(setSpy).not.toHaveBeenCalled();
    expect(removeSpy).not.toHaveBeenCalled();

    // Personal pendingOrder remains intact after demo mode operations.
    expect(readPendingOrder({ demo: false, storage, nowMs: fixedNow })).toEqual(personal);
  });

  it('cleans up corrupt JSON and invalid payloads safely', () => {
    for (const raw of [
      '{corrupt-json',
      'null',
      '[]',
      JSON.stringify({ outTradeNo: 'SS123', sku: 'stage_keepsake_scroll', stageId: 'verified', createdAt: '2026-12-25T12:00:00.000Z' }),
      JSON.stringify({ outTradeNo: 'SSGH123', sku: 'stage_keepsake_scroll', stageId: 'stage-1', createdAt: '2026-12-25T12:00:00.000Z' }),
      JSON.stringify({ outTradeNo: 'SS123', sku: 'scene_dlc_greenhouse', sceneId: 'greenhouse', createdAt: '2026-12-25T12:00:00.000Z' }),
      JSON.stringify({ outTradeNo: 'SS123', sku: 'stage_keepsake_scroll', stageId: 'stage-1', createdAt: 'not-a-date' }),
    ]) {
      const storage = createMemoryStorage({ [PENDING_ORDER_STORAGE_KEY]: raw });
      expect(readPendingOrder({ storage, nowMs: fixedNow })).toBeNull();
      expect(storage.data.has(PENDING_ORDER_STORAGE_KEY)).toBe(false);
    }

    expect(
      isPendingOrderValid({
        outTradeNo: 'SS20261225001',
        sku: 'stage_keepsake_scroll',
        stageId: 'stage-1',
        createdAt: '2026-12-25T12:00:00.000Z',
      }),
    ).toBe(true);
  });

  it('expires stale pending orders past TTL and cleans storage', () => {
    const storage = createMemoryStorage();
    writePendingOrder(
      {
        outTradeNo: 'SS20261225001',
        sku: 'stage_keepsake_scroll',
        stageId: 'stage-1',
      },
      { storage, nowMs: fixedNow },
    );

    expect(
      readPendingOrder({ storage, nowMs: fixedNow + PENDING_ORDER_TTL_MS }),
    ).not.toBeNull();
    expect(
      readPendingOrder({ storage, nowMs: fixedNow + PENDING_ORDER_TTL_MS + 1 }),
    ).toBeNull();
    expect(storage.data.has(PENDING_ORDER_STORAGE_KEY)).toBe(false);
  });

  it('handles storage failures without throwing', () => {
    const throwingStorage: PendingOrderStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(
      writePendingOrder(
        { outTradeNo: 'SS20261225001', sku: 'stage_keepsake_scroll', stageId: 'stage-1' },
        { storage: throwingStorage, nowMs: fixedNow },
      ),
    ).toBeNull();
    expect(readPendingOrder({ storage: throwingStorage, nowMs: fixedNow })).toBeNull();
    expect(clearPendingOrder({ storage: throwingStorage })).toBe(false);
  });

  it('builds encoded /payment/result URLs', () => {
    expect(buildPaymentResultUrl('SS20261225001')).toBe(
      '/payment/result?out_trade_no=SS20261225001',
    );
  });
});
