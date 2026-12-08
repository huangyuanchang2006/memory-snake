import { describe, expect, it } from 'vitest';
import { createSyntheticDemoPack } from './molt';
import { exportEntriesToJson, exportEntriesToMarkdown } from './export';

describe('standard data sovereignty export', () => {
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
});
