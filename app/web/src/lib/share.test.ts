import { describe, expect, it } from 'vitest';
import type { JournalEntry, MoltStage } from '../types/domain';
import { createStage } from './molt';
import {
  CANONICAL_PUBLIC_URL,
  buildShareExportMetadata,
  resolveSharePublicUrl,
  selectPreferredCommercialStage,
  summarizeStageKeepsake,
} from './share';

const date = '2026-12-10T00:00:00Z';
const stage = (index: number, overrides?: Partial<MoltStage>): MoltStage => ({
  ...createStage(index, date),
  ...overrides,
});
const completed = (index: number, unlocked = false) =>
  stage(index, { completedAt: date, premiumScrollUnlocked: unlocked });
const activeWithFruit = (unlocked = false) => {
  const active = stage(4, { premiumScrollUnlocked: unlocked });
  active.fruitCounts.calm_dew = 1;
  return active;
};
const entry = (target: MoltStage, overrides?: Partial<JournalEntry>): JournalEntry => ({
  id: 'entry',
  createdAt: date,
  source: 'text',
  rawText: '原始日记',
  cleanedText: '今晚窗边有一点暖光。',
  fruitType: 'calm_dew',
  reply: '',
  stageId: target.id,
  ...overrides,
});

describe('resolveSharePublicUrl', () => {
  it.each([
    'www.snack-snake.site', 'snack-snake.site', 'localhost', '127.0.0.1',
    'example.github.io', 'snack-snake-preview.vercel.app', 'www.snack-snake.cn',
  ])('uses the canonical homepage for %s, even on a nested path', (hostname) => {
    expect(resolveSharePublicUrl(undefined, {
      hostname, origin: `https://${hostname}`, pathname: '/payment/result',
    })).toBe('https://www.snack-snake.site/');
  });

  it('uses the canonical homepage without a location or with a blank override', () => {
    expect(resolveSharePublicUrl()).toBe(CANONICAL_PUBLIC_URL);
    expect(resolveSharePublicUrl('  \n ')).toBe(CANONICAL_PUBLIC_URL);
  });

  it('trims an explicit override and gives it priority over the host', () => {
    expect(resolveSharePublicUrl('  https://example.com/share/ \n', {
      hostname: 'www.snack-snake.site', origin: CANONICAL_PUBLIC_URL,
    })).toBe('https://example.com/share/');
  });
});

describe('selectPreferredCommercialStage', () => {
  it('picks the highest-index locked completed stage, regardless of input order', () => {
    const active = activeWithFruit();
    const preferred = completed(7);
    const stages = [completed(10, true), preferred, active, completed(2)];
    expect(selectPreferredCommercialStage(stages, active.id)).toBe(preferred);
    expect(stages.map(({ index }) => index)).toEqual([10, 7, 4, 2]);
  });

  it('uses a locked active stage with fruit ahead of unlocked completed stages', () => {
    const active = activeWithFruit();
    expect(selectPreferredCommercialStage([completed(3, true), active], active.id)).toBe(active);
  });

  it('uses the latest completed stage when the active stage is empty, unlocked, or missing', () => {
    const preferred = completed(3, true);
    const empty = stage(4);
    const paidActive = activeWithFruit(true);
    for (const active of [empty, paidActive]) {
      expect(selectPreferredCommercialStage([preferred, active, completed(1, true)], active.id)).toBe(preferred);
    }
    expect(selectPreferredCommercialStage([preferred, completed(1, true)], 'missing')).toBe(preferred);
  });

  it('falls back to the active stage or the last stage when no stages have completed', () => {
    const active = stage(3, { completedAt: '' });
    const last = stage(2);
    expect(selectPreferredCommercialStage([active, last], active.id)).toBe(active);
    expect(selectPreferredCommercialStage([active, last], 'missing')).toBe(last);
  });

  it('signals an invalid empty world', () => {
    expect(() => selectPreferredCommercialStage([], 'missing')).toThrow(RangeError);
  });
});

describe('summarizeStageKeepsake', () => {
  it('uses counts from the stage and only previews matching entries', () => {
    const target = completed(2);
    target.fruitCounts.calm_dew = 2;
    target.fruitCounts.happy_apple = 1;
    expect(summarizeStageKeepsake(target, [entry(stage(1)), entry(target)])).toEqual({
      stageEntriesCount: 1,
      totalFruits: 3,
      activeFruitTypes: ['happy_apple', 'calm_dew'],
      isCompleted: true,
      snippet: '今晚窗边有一点暖光。',
    });
  });

  it('returns null with no matching entries or only blank edited text', () => {
    const target = stage(2);
    expect(summarizeStageKeepsake(target, [entry(stage(1))])).toEqual({
      stageEntriesCount: 0, totalFruits: 0, activeFruitTypes: [], isCompleted: false, snippet: null,
    });
    expect(summarizeStageKeepsake(target, [entry(target, { cleanedText: ' \n ' })]).snippet).toBeNull();
  });

  it('uses the latest nonblank excerpt, collapses whitespace and truncates by Unicode code point', () => {
    const target = stage(2);
    const longText = '🌿'.repeat(24);
    expect(summarizeStageKeepsake(target, [
      entry(target, { createdAt: '2026-12-11T00:00:00Z', cleanedText: `  ${longText}  \n 后续` }),
      entry(target),
      entry(target, { createdAt: '2026-12-12T00:00:00Z', cleanedText: '   ' }),
    ]).snippet).toBe(`${longText}…`);
    expect(summarizeStageKeepsake(target, [entry(target, { cleanedText: '  风轻轻 \n 吹过  ' })]).snippet).toBe('风轻轻 吹过');
    expect(summarizeStageKeepsake(target, [entry(target, { cleanedText: longText })]).snippet).toBe(longText);
  });
});

describe('buildShareExportMetadata', () => {
  it('builds deterministic filenames and restrained titles across all 6 export variants', () => {
    expect(
      buildShareExportMetadata({ stageIndex: 1, snakeName: '小青', tab: 'free_card' }),
    ).toEqual({
      suffix: 'share-card',
      filename: 'snacksnake-stage1-share-card.png',
      title: 'SnackSnake · 小青 · 第 1 阶段轻分享卡',
    });

    expect(
      buildShareExportMetadata({
        stageIndex: 2,
        snakeName: '',
        tab: 'premium_scroll',
        scrollVariant: 'deprivatized',
      }),
    ).toEqual({
      suffix: 'scroll-deprivatized',
      filename: 'snacksnake-stage2-scroll-deprivatized.png',
      title: 'SnackSnake · 第 2 阶段精装画卷（分享版）',
    });

    expect(
      buildShareExportMetadata({
        stageIndex: 2,
        snakeName: '梅子',
        tab: 'premium_scroll',
        scrollVariant: 'private',
      }),
    ).toEqual({
      suffix: 'scroll-private',
      filename: 'snacksnake-stage2-scroll-private.png',
      title: 'SnackSnake · 梅子 · 第 2 阶段精装画卷（私藏版）',
    });

    expect(
      buildShareExportMetadata({
        stageIndex: 3,
        tab: 'postcards',
        postcardTemplate: 'attic',
      }).filename,
    ).toBe('snacksnake-stage3-postcard-attic.png');

    expect(
      buildShareExportMetadata({
        stageIndex: 3,
        tab: 'postcards',
        postcardTemplate: 'journal',
      }).filename,
    ).toBe('snacksnake-stage3-postcard-journal.png');

    expect(
      buildShareExportMetadata({
        stageIndex: 3,
        tab: 'postcards',
        postcardTemplate: 'swatch',
      }).filename,
    ).toBe('snacksnake-stage3-postcard-swatch.png');

    expect(
      buildShareExportMetadata({
        stageIndex: 1,
        snakeName: '小青',
        tab: 'free_card',
        aspectRatio: '9:16',
      }),
    ).toEqual({
      suffix: 'share-card-story',
      filename: 'snacksnake-stage1-share-card-story.png',
      title: 'SnackSnake · 小青 · 第 1 阶段轻分享卡（9:16 竖屏海报）',
    });

    expect(
      buildShareExportMetadata({
        stageIndex: 3,
        snakeName: '梅子',
        tab: 'postcards',
        postcardTemplate: 'swatch',
        aspectRatio: '9:16',
      }),
    ).toEqual({
      suffix: 'postcard-swatch-story',
      filename: 'snacksnake-stage3-postcard-swatch-story.png',
      title: 'SnackSnake · 梅子 · 第 3 阶段极简色卡明信片（9:16 竖屏海报）',
    });

    // Non-story templates ignore aspectRatio=9:16 to keep deterministic filenames
    expect(
      buildShareExportMetadata({
        stageIndex: 3,
        tab: 'postcards',
        postcardTemplate: 'attic',
        aspectRatio: '9:16',
      }).filename,
    ).toBe('snacksnake-stage3-postcard-attic.png');
  });
});
