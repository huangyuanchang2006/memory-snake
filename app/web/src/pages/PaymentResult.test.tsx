import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStage } from '../lib/molt';
import { writePendingOrder } from '../lib/pendingOrder';
import { PaymentResult } from './PaymentResult';

describe('PaymentResult neutral shell and order recovery UI', () => {
  const originalLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  afterEach(() => {
    if (originalLocalStorageDesc) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDesc);
    } else {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  function installMockLocalStorage() {
    const map = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => map.set(k, v),
        removeItem: (k: string) => map.delete(k),
      },
      configurable: true,
      writable: true,
    });
    return map;
  }

  const baseProps = () => ({
    stages: [createStage(1, '2026-12-25T10:00:00.000Z')],
    unlockedScenes: [] as const,
    onUnlocked: vi.fn(async () => true),
    onUnlockedScene: vi.fn(async () => true),
    onEnterUnlockedScene: vi.fn(),
    onOpenUnlockedExporter: vi.fn(),
    onReturnHome: vi.fn(),
  });

  it('renders a safe neutral shell with manual order lookup form when opened without out_trade_no', () => {
    installMockLocalStorage();
    const html = renderToStaticMarkup(<PaymentResult {...baseProps()} outTradeNo={null} />);

    expect(html).toContain('订单回执');
    expect(html).toContain('modal-surface');
    expect(html).toContain('<footer');
    expect(html).toContain('缺少订单号');
    expect(html).not.toContain('已核验付款成功');
    expect(html).toContain('手动输入商户订单号核验');
    expect(html).toContain('id="manual-out-trade-no"');
    expect(html).toContain('text-base');
    expect(html).toContain('查询订单状态');
    expect(html).toContain('min-h-[44px]');
    expect(html).toContain('返回洞屋');
    expect(html).not.toContain('核验本机最近订单');
    // Borderless warm receipt structure: no nested rounded-2xl bordered cards inside <main>
    expect(html).not.toContain('rounded-2xl border');
  });

  it('surfaces one-tap recent local pendingOrder card in non-demo mode and hides it in demo mode', () => {
    installMockLocalStorage();
    writePendingOrder({
      outTradeNo: 'SS20261225011',
      sku: 'stage_keepsake_scroll',
      stageId: 'stage-1',
    });

    const personalHtml = renderToStaticMarkup(<PaymentResult {...baseProps()} outTradeNo={null} />);
    expect(personalHtml).toContain('核验本机最近订单');
    expect(personalHtml).toContain('SS20261225011');
    expect(personalHtml).toContain('精装水彩回忆画卷');
    expect(personalHtml).toContain('查询订单状态');
    expect(personalHtml).not.toContain('已核验付款成功');

    const demoHtml = renderToStaticMarkup(
      <PaymentResult {...baseProps()} outTradeNo={null} isDemoMode />,
    );
    expect(demoHtml).not.toContain('核验本机最近订单');
    expect(demoHtml).not.toContain('SS20261225011');
  });

  it('renders loading verification status when out_trade_no query parameter is provided', () => {
    installMockLocalStorage();
    const html = renderToStaticMarkup(
      <PaymentResult {...baseProps()} outTradeNo="SS20261225012" />,
    );
    expect(html).toContain('正在核验订单');
    expect(html).toContain('SS20261225012');
    expect(html).not.toContain('已核验付款成功');
  });
});
