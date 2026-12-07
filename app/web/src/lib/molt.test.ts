import { describe, expect, it } from 'vitest';
import type { JournalEntry } from '../types/domain';
import {
  MOLT_THRESHOLD,
  computeDominantFruit,
  createSyntheticDemoPack,
  getActiveSnakeFruit,
  reconcileStages,
} from './molt';

function makeEntry(overrides: Partial<JournalEntry>): JournalEntry {
  return {
    id: overrides.id ?? 'e1',
    createdAt: overrides.createdAt ?? '2026-12-07T10:00:00.000Z',
    source: overrides.source ?? 'text',
    rawText: overrides.rawText ?? 'test',
    cleanedText: overrides.cleanedText ?? 'test',
    fruitType: overrides.fruitType ?? 'calm_dew',
    reply: overrides.reply ?? '我听见了。',
    stageId: overrides.stageId ?? 'stage-1',
    isSyntheticDemo: overrides.isSyntheticDemo,
  };
}

describe('molt dominant fruit calculation', () => {
  it('picks the most frequent fruit in the target stage', () => {
    const entries: JournalEntry[] = [
      makeEntry({ id: '1', fruitType: 'happy_apple', stageId: 's1' }),
      makeEntry({ id: '2', fruitType: 'evening_wind', stageId: 's1' }),
      makeEntry({ id: '3', fruitType: 'evening_wind', stageId: 's1' }),
      makeEntry({ id: '4', fruitType: 'happy_apple', stageId: 's2' }),
    ];
    expect(computeDominantFruit(entries, 's1')).toBe('evening_wind');
  });

  it('breaks ties deterministically in favor of the latest entry', () => {
    const entries: JournalEntry[] = [
      makeEntry({ id: '1', createdAt: '2026-12-06T10:00:00.000Z', fruitType: 'happy_apple', stageId: 's1' }),
      makeEntry({ id: '2', createdAt: '2026-12-07T10:00:00.000Z', fruitType: 'amber_pinecone', stageId: 's1' }),
    ];
    expect(computeDominantFruit(entries, 's1')).toBe('amber_pinecone');
  });

  it('reconciles stage counts and dominant fruit after fruit edits or deletions', () => {
    const pack = createSyntheticDemoPack(new Date('2026-12-07T12:00:00.000Z'));
    expect(pack.stages).toHaveLength(2);
    expect(pack.stages[0].completedAt).toBeTruthy();
    expect(pack.stages[0].dominantFruit).toBe('calm_dew');
    expect(pack.stages[0].fruitCounts.calm_dew).toBe(3);

    // Active stage has MOLT_THRESHOLD - 1 entries (4) so 1 more entry triggers molt
    const activeEntries = pack.entries.filter((e) => e.stageId === pack.activeStageId);
    expect(activeEntries).toHaveLength(MOLT_THRESHOLD - 1);
    expect(pack.entries.every((e) => e.isSyntheticDemo === true)).toBe(true);

    // Changing all stage-2 entries to happy_apple updates dominantFruit
    const edited = pack.entries.map((e) =>
      e.stageId === pack.activeStageId ? { ...e, fruitType: 'happy_apple' as const } : e,
    );
    const updatedStages = reconcileStages(pack.stages, edited);
    expect(updatedStages[1].dominantFruit).toBe('happy_apple');
    expect(updatedStages[1].fruitCounts.happy_apple).toBe(4);
    // Completed stage still drives the active snake skin until stage 2 completes
    expect(getActiveSnakeFruit(updatedStages, pack.activeStageId)).toBe('calm_dew');
  });
});
