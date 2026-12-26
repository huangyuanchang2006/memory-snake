import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QueryOrderResponse } from '../lib/api';
import { createStage } from '../lib/molt';
import {
  PENDING_ORDER_STORAGE_KEY,
  writePendingOrder,
  type PendingOrder,
} from '../lib/pendingOrder';
import { PaywallModal } from './PaywallModal';
import { ScenePaywallModal } from './ScenePaywallModal';
import {
  attachBfcacheRecovery,
  getPayModeDisclosure,
  PENDING_ORDER_BANNER_TITLE,
  POST_PAYMENT_GUIDE,
  retryPaymentHealth,
  type PendingOrderNotice,
} from './usePaymentCheckout';

class MiniTarget {
  private listeners = new Map<string, Set<EventListener>>();

  addEventListener(type: string, listener: EventListener) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, event: Event = new Event(type)) {
    for (const listener of [...(this.listeners.get(type) ?? [])]) {
      listener(event);
    }
  }
}

describe('iOS Safari bfcache recovery controller', () => {
  it('resets submitting immediately on pageshow, runs one silent query without duplicating on visibilitychange, and surfaces pending banner', async () => {
    const win = new MiniTarget();
    const doc = Object.assign(new MiniTarget(), {
      visibilityState: 'visible' as DocumentVisibilityState,
    });
    const pending: PendingOrder = {
      outTradeNo: 'SS20261225001',
      sku: 'stage_keepsake_scroll',
      stageId: 'stage-1',
      createdAt: '2026-12-25T12:00:00.000Z',
    };

    const resetSubmitting = vi.fn();
    const notices: Array<PendingOrderNotice | null> = [];
    const queryOrder = vi.fn(async (): Promise<QueryOrderResponse> => ({
      order: {
        outTradeNo: pending.outTradeNo,
        sku: 'stage_keepsake_scroll',
        stageId: 'stage-1',
        totalAmount: '9.90',
        subject: '精装画卷',
        status: 'CREATED',
      },
      tradeStatus: 'WAIT_BUYER_PAY',
      unlocked: false,
    }));

    let now = 1000;
    const detach = attachBfcacheRecovery({
      windowTarget: win as unknown as Window,
      documentTarget: doc as unknown as Document,
      readPending: () => pending,
      queryOrder,
      clearPending: () => true,
      onResetSubmitting: resetSubmitting,
      onPendingChanged: vi.fn(),
      onCheckingChanged: vi.fn(),
      onNotice: (n) => notices.push(n),
      nowFn: () => now,
      dedupeWindowMs: 1500,
    });

    // Simulate iOS Safari firing pageshow(persisted=true) + visibilitychange(visible) back-to-back.
    win.dispatch('pageshow');
    doc.dispatch('visibilitychange');
    await Promise.resolve();
    await Promise.resolve();

    expect(resetSubmitting).toHaveBeenCalledTimes(2);
    expect(queryOrder).toHaveBeenCalledTimes(1);
    expect(queryOrder).toHaveBeenCalledWith(pending.outTradeNo, expect.any(Object));
    expect(notices.at(-1)).toEqual({
      kind: 'pending',
      order: pending,
      message: PENDING_ORDER_BANNER_TITLE,
    });

    // Hidden visibilitychange must not trigger reset or query.
    doc.visibilityState = 'hidden';
    doc.dispatch('visibilitychange');
    expect(resetSubmitting).toHaveBeenCalledTimes(2);
    expect(queryOrder).toHaveBeenCalledTimes(1);

    // After dedupe window passes, returning visible again can re-check once.
    now += 2000;
    doc.visibilityState = 'visible';
    doc.dispatch('visibilitychange');
    await Promise.resolve();
    expect(queryOrder).toHaveBeenCalledTimes(2);

    detach();
    now += 5000;
    win.dispatch('pageshow');
    expect(queryOrder).toHaveBeenCalledTimes(2);
  });

  it('unlocks and clears pendingOrder ONLY when server verifies PAID + exact 9.90 AND local persistence succeeds', async () => {
    const win = new MiniTarget();
    const doc = Object.assign(new MiniTarget(), {
      visibilityState: 'visible' as DocumentVisibilityState,
    });
    const pending: PendingOrder = {
      outTradeNo: 'SSGH20261225001',
      sku: 'scene_dlc_greenhouse',
      sceneId: 'greenhouse',
      createdAt: '2026-12-25T12:00:00.000Z',
    };
    const paidResponse: QueryOrderResponse = {
      order: {
        outTradeNo: pending.outTradeNo,
        sku: 'scene_dlc_greenhouse',
        sceneId: 'greenhouse',
        totalAmount: '9.90',
        subject: '雨夜温室',
        status: 'PAID',
      },
      tradeStatus: 'TRADE_SUCCESS',
      unlocked: true,
    };

    // Case 1: persistence fails -> do NOT clear pendingOrder or claim unlocked.
    const clearFailed = vi.fn(() => true);
    const noticesFailed: Array<PendingOrderNotice | null> = [];
    const detachFailed = attachBfcacheRecovery({
      windowTarget: win as unknown as Window,
      documentTarget: doc as unknown as Document,
      readPending: () => pending,
      queryOrder: async () => paidResponse,
      clearPending: clearFailed,
      onResetSubmitting: vi.fn(),
      onPendingChanged: vi.fn(),
      onCheckingChanged: vi.fn(),
      onNotice: (n) => noticesFailed.push(n),
      onUnlockedOrder: async () => false,
    });
    win.dispatch('pageshow');
    await new Promise((r) => setTimeout(r, 0));
    expect(clearFailed).not.toHaveBeenCalled();
    expect(noticesFailed.at(-1)?.kind).toBe('save_failed');
    detachFailed();

    // Case 2: persistence succeeds -> clears pendingOrder and emits unlocked notice.
    const clearSucceeded = vi.fn(() => true);
    const onPendingOrderCleared = vi.fn();
    const noticesOk: Array<PendingOrderNotice | null> = [];
    const detachOk = attachBfcacheRecovery({
      windowTarget: win as unknown as Window,
      documentTarget: doc as unknown as Document,
      readPending: () => pending,
      queryOrder: async () => paidResponse,
      clearPending: clearSucceeded,
      onResetSubmitting: vi.fn(),
      onPendingChanged: vi.fn(),
      onCheckingChanged: vi.fn(),
      onNotice: (n) => noticesOk.push(n),
      onUnlockedOrder: async () => true,
      onPendingOrderCleared,
    });
    win.dispatch('pageshow');
    await new Promise((r) => setTimeout(r, 0));
    expect(clearSucceeded).toHaveBeenCalledWith(pending.outTradeNo);
    expect(onPendingOrderCleared).toHaveBeenCalledTimes(1);
    expect(noticesOk.at(-1)).toMatchObject({
      kind: 'unlocked',
      outTradeNo: pending.outTradeNo,
    });
    detachOk();
  });

  it('clears closed orders and aborts in-flight silent checks on detach', async () => {
    const win = new MiniTarget();
    const doc = Object.assign(new MiniTarget(), {
      visibilityState: 'visible' as DocumentVisibilityState,
    });
    const pending: PendingOrder = {
      outTradeNo: 'SS20261225009',
      sku: 'stage_keepsake_scroll',
      stageId: 'stage-1',
      createdAt: '2026-12-25T12:00:00.000Z',
    };

    const clearClosed = vi.fn(() => true);
    const notices: Array<PendingOrderNotice | null> = [];
    const detachClosed = attachBfcacheRecovery({
      windowTarget: win as unknown as Window,
      documentTarget: doc as unknown as Document,
      readPending: () => pending,
      queryOrder: async () => ({
        order: {
          outTradeNo: pending.outTradeNo,
          sku: 'stage_keepsake_scroll',
          stageId: 'stage-1',
          totalAmount: '9.90',
          subject: '精装画卷',
          status: 'CLOSED',
        },
        tradeStatus: 'TRADE_CLOSED',
        unlocked: false,
      }),
      clearPending: clearClosed,
      onResetSubmitting: vi.fn(),
      onPendingChanged: vi.fn(),
      onCheckingChanged: vi.fn(),
      onNotice: (n) => notices.push(n),
    });
    win.dispatch('pageshow');
    await new Promise((r) => setTimeout(r, 0));
    expect(clearClosed).toHaveBeenCalledWith(pending.outTradeNo);
    expect(notices.at(-1)?.kind).toBe('closed');
    detachClosed();

    let signalAborted = false;
    const detachAbort = attachBfcacheRecovery({
      windowTarget: win as unknown as Window,
      documentTarget: doc as unknown as Document,
      readPending: () => pending,
      queryOrder: (_no, opts) =>
        new Promise<QueryOrderResponse>(() => {
          opts?.signal?.addEventListener('abort', () => {
            signalAborted = true;
          });
        }),
      clearPending: vi.fn(() => true),
      onResetSubmitting: vi.fn(),
      onPendingChanged: vi.fn(),
      onCheckingChanged: vi.fn(),
      onNotice: vi.fn(),
    });
    win.dispatch('pageshow');
    detachAbort();
    expect(signalAborted).toBe(true);
  });
});

describe('/api/health retry helper and disclosure', () => {
  it('retries via onRetryHealth or falls back to fetchHealth and maps failures to offline', async () => {
    expect(await retryPaymentHealth(async () => 'sandbox')).toBe('sandbox');
    expect(
      await retryPaymentHealth(async () => {
        throw new Error('network');
      }),
    ).toBe('offline');

    expect(
      await retryPaymentHealth(undefined, async () => ({
        ok: true,
        aiMode: 'fallback',
        payMode: 'production',
      })),
    ).toBe('production');

    expect(
      await retryPaymentHealth(undefined, async () => {
        throw new Error('503');
      }),
    ).toBe('offline');
  });

  it('produces clear environment disclosures across all pay modes', () => {
    expect(getPayModeDisclosure('offline', true).badge).toBe('检测中');
    expect(getPayModeDisclosure('sandbox', false).badge).toBe('沙箱模拟');
    expect(getPayModeDisclosure('production', false).badge).toBe('正式收款');
    expect(getPayModeDisclosure('unconfigured', false).badge).toBe('未开启');
    expect(getPayModeDisclosure('offline', false).badge).toBe('未连接');
  });
});

describe('unified PaywallModal and ScenePaywallModal rendering', () => {
  const originalLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  afterEach(() => {
    if (originalLocalStorageDesc) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDesc);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  function installMockLocalStorage() {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      configurable: true,
      writable: true,
    });
    return store;
  }

  it('renders unified Alipay disclosure, >=44px touch targets, 90dvh viewport cap, and offline health retry in both modals', () => {
    installMockLocalStorage();
    const stage = createStage(1, '2026-12-25T10:00:00.000Z');
    const scrollHtml = renderToStaticMarkup(
      <PaywallModal
        stage={stage}
        entries={[]}
        snakeName="小青"
        onPreviewKeepsake={vi.fn()}
        payMode="offline"
        monthlyPassInterested={false}
        onRegisterMonthlyInterest={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const sceneHtml = renderToStaticMarkup(
      <ScenePaywallModal payMode="offline" onClose={vi.fn()} />,
    );

    for (const html of [scrollHtml, sceneHtml]) {
      expect(html).toContain('max-h-[90dvh]');
      expect(html).toContain('支付宝网页支付');
      expect(html).toContain('重新检测连接');
      expect(html).toContain('min-h-[44px]');
      expect(html).toContain('未连接');
      // Offline state elevates retry button as primary CTA and omits conflicting post-payment guide
      expect(html).not.toContain(POST_PAYMENT_GUIDE);
      expect(html).not.toContain('支付服务暂未连接');
    }

    // PaywallModal uses layered folio preview (zero legacy collages or nested bento cards) & sticky checkout footer
    expect(scrollHtml).toContain('art/apple-hill.webp');
    expect(scrollHtml).toContain('art/pet/A3.webp');
    expect(scrollHtml).not.toContain('card4-keepsake-scroll-art.webp');
    expect(scrollHtml).not.toContain('bg-attic-day.webp');
    expect(scrollHtml).not.toContain('snake-calm_dew.webp');
    expect(scrollHtml).toContain('单阶段买断 · 无续费');
    expect(scrollHtml).toContain('<footer');

    // ScenePaywallModal renders full-bleed 16:10 conservatory hero & borderless rows (zero bento boxes)
    expect(sceneHtml).toContain('aspect-[16/10]');
    expect(sceneHtml).toContain('3 盆室内植物');
    expect(sceneHtml).toContain('常驻落雨声与风灯');
    expect(sceneHtml).toContain('<footer');

    // Ready (sandbox) state renders POST_PAYMENT_GUIDE and primary Alipay CTA
    const readyScrollHtml = renderToStaticMarkup(
      <PaywallModal
        stage={stage}
        entries={[]}
        snakeName="小青"
        onPreviewKeepsake={vi.fn()}
        payMode="sandbox"
        monthlyPassInterested={false}
        onRegisterMonthlyInterest={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(readyScrollHtml).toContain(POST_PAYMENT_GUIDE);
    expect(readyScrollHtml).toContain('支付宝支付 ¥9.90');

    // Already-unlocked stage replaces checkout CTA and price with single unlocked export action
    const unlockedStage = { ...stage, premiumScrollUnlocked: true, unlockedOrderNo: 'SS20261225099' };
    const unlockedHtml = renderToStaticMarkup(
      <PaywallModal
        stage={unlockedStage}
        entries={[]}
        snakeName="小青"
        onPreviewKeepsake={vi.fn()}
        payMode="sandbox"
        monthlyPassInterested={false}
        onRegisterMonthlyInterest={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(unlockedHtml).toContain('查看并导出精装画卷');
    expect(unlockedHtml).toContain('SS20261225099');
    expect(unlockedHtml).not.toContain('支付宝支付 ¥9.90');
    expect(unlockedHtml).not.toContain(POST_PAYMENT_GUIDE);
  });

  it('surfaces pendingOrder banner in personal mode and hides it in synthetic demo mode', () => {
    const store = installMockLocalStorage();
    writePendingOrder({
      outTradeNo: 'SS20261225008',
      sku: 'stage_keepsake_scroll',
      stageId: 'stage-1',
    });
    expect(store.has(PENDING_ORDER_STORAGE_KEY)).toBe(true);

    const stage = createStage(1, '2026-12-25T10:00:00.000Z');
    const personalHtml = renderToStaticMarkup(
      <PaywallModal
        stage={stage}
        entries={[]}
        snakeName="小青"
        onPreviewKeepsake={vi.fn()}
        payMode="sandbox"
        monthlyPassInterested={false}
        onRegisterMonthlyInterest={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(personalHtml).toContain(PENDING_ORDER_BANNER_TITLE);
    expect(personalHtml).toContain('SS20261225008');
    expect(personalHtml).toContain('立即核验订单');
    expect(personalHtml).toContain('沙箱模拟');

    const demoHtml = renderToStaticMarkup(
      <PaywallModal
        stage={stage}
        entries={[]}
        snakeName="小青"
        onPreviewKeepsake={vi.fn()}
        payMode="sandbox"
        isDemoMode
        monthlyPassInterested={false}
        onRegisterMonthlyInterest={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(demoHtml).not.toContain(PENDING_ORDER_BANNER_TITLE);
    expect(demoHtml).not.toContain('SS20261225008');
  });
});
