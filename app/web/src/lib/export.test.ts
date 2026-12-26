import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSyntheticDemoPack } from './molt';
import {
  downloadTextFile,
  exportEntriesToJson,
  exportEntriesToMarkdown,
  formatLocalDateTime,
} from './export';

describe('standard data sovereignty export', () => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  afterEach(() => {
    if (originalDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, 'document', { value: originalDocument, configurable: true });
    }
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true });
    }
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
  });

  it('exports lossless JSON and readable Markdown including rawText and synthetic tags', () => {
    const pack = createSyntheticDemoPack(new Date('2026-12-07T12:00:00.000Z'));
    const entries = pack.entries.map((entry, idx) =>
      idx === 0 ? { ...entry, rawText: '今晚下了一点小雨 散步回来煮了杯热茶' } : entry,
    );

    const md = exportEntriesToMarkdown({
      snakeName: pack.snakeName,
      stages: pack.stages,
      entries,
      exportedAt: '2026-12-07T12:00:00.000Z',
    });

    expect(md).toContain('# SnackSnake · 情绪贪吃蛇 陪伴记录导出');
    expect(md).toContain('小蛇名字：青苔');
    expect(md).toContain('【合成示例】');
    expect(md).toContain('原始原文：今晚下了一点小雨 散步回来煮了杯热茶');

    const jsonStr = exportEntriesToJson({
      snakeName: pack.snakeName,
      stages: pack.stages,
      entries,
      exportedAt: '2026-12-07T12:00:00.000Z',
    });
    const parsed = JSON.parse(jsonStr);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.entries).toHaveLength(entries.length);
    expect(parsed.entries[0].rawText).toBe('今晚下了一点小雨 散步回来煮了杯热茶');
  });

  it('returns original string when formatLocalDateTime receives an invalid timestamp', () => {
    expect(formatLocalDateTime('not-a-date')).toBe('not-a-date');
  });

  it('keeps Blob object URL alive long enough for mobile Safari download handoff', () => {
    const clickSpy = vi.fn();
    const fakeAnchor = { href: '', download: '', click: clickSpy };
    const timeoutDelays: number[] = [];

    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: vi.fn(() => fakeAnchor),
        body: { appendChild: vi.fn(), removeChild: vi.fn() },
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        setTimeout: vi.fn((fn: () => void, ms: number) => {
          timeoutDelays.push(ms);
          fn();
          return 1;
        }),
      },
      configurable: true,
    });
    URL.createObjectURL = vi.fn(() => 'blob:mock-text');
    URL.revokeObjectURL = vi.fn();

    downloadTextFile('snacksnake.md', '# hello', 'text/markdown;charset=utf-8');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(timeoutDelays[0]).toBeGreaterThanOrEqual(10_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-text');
  });
});
