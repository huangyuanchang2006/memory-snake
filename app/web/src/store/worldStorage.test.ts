import { describe, expect, it } from 'vitest';
import { clearJournalData } from './useSnakeStore';
import { createDefaultState, parseWorld } from './worldStorage';
import type { JournalEntry } from '../types/domain';
import { exportEntriesToMarkdown } from '../lib/export';

function fixture() {
  const state = createDefaultState();
  const entry: JournalEntry = {
    id: 'entry-1', stageId: state.activeStageId, createdAt: '2026-01-01T00:00:00.000Z',
    source: 'text', rawText: '原始记录', cleanedText: '整理记录', fruitType: 'happy_apple', reply: '在这里',
  };
  return { ...state, entries: [entry] };
}
const parse = (value: unknown) => parseWorld(JSON.stringify(value));

describe('world storage', () => {
  it('creates a usable initial world', () => {
    const state = createDefaultState();
    expect(state.entries).toEqual([]);
    expect(state.stages).toHaveLength(1);
    expect(state.activeStageId).toBe(state.stages[0].id);
  });
  it('preserves valid entries, scene ownership and stage purchases', () => {
    const state = fixture();
    state.unlockedScenes = ['greenhouse'];
    state.currentScene = 'greenhouse';
    state.sceneOrderNos = { greenhouse: 'scene-order' };
    state.stages[0].premiumScrollUnlocked = true;
    state.stages[0].unlockedOrderNo = 'stage-order';
    const parsed = parse(state);
    expect(parsed.entries).toEqual(state.entries);
    expect(parsed).toMatchObject({ currentScene: 'greenhouse', unlockedScenes: ['greenhouse'], sceneOrderNos: { greenhouse: 'scene-order' } });
    expect(parsed.stages[0]).toMatchObject({ premiumScrollUnlocked: true, unlockedOrderNo: 'stage-order' });
  });
  it.each([undefined, '', '   '])('recovers legacy missing fruit, reply and cleaned text (%j)', (cleanedText) => {
    const state = fixture();
    const legacy = { ...state.entries[0], fruitType: undefined, reply: undefined, cleanedText };
    expect(parse({ ...state, entries: [legacy] }).entries[0]).toMatchObject({ rawText: '原始记录', cleanedText: '原始记录', reply: '', fruitType: 'calm_dew', needsFruitReview: true });
  });
  it('does not count or export a recovered placeholder as a confirmed emotion', () => {
    const state = fixture();
    const legacy = { ...state.entries[0], id: 'legacy', fruitType: undefined };
    const recovered = parse({ ...state, entries: [...state.entries, legacy] });
    expect(recovered.stages[0].fruitCounts).toMatchObject({ happy_apple: 1, calm_dew: 0 });
    expect(recovered.stages[0].dominantFruit).toBe('happy_apple');
    expect(exportEntriesToMarkdown(recovered)).toContain('果实待确认（文字）');
  });
  it('rejects an irrecoverable row even when mixed with valid entries', () => {
    const state = fixture();
    expect(() => parse({ ...state, entries: [state.entries[0], { id: 'bad', rawText: '不可丢失' }] })).toThrow();
  });
  it('rejects missing or blank stages and duplicate or unmatched IDs', () => {
    const state = fixture();
    expect(() => parse({ ...state, stages: [] })).toThrow();
    for (const bad of [{ id: '  ' }, { startedAt: '' }, { completedAt: {} }]) {
      expect(() => parse({ ...state, entries: [], stages: [{ ...state.stages[0], ...bad }] })).toThrow();
    }
    expect(() => parse({ ...state, stages: [state.stages[0], state.stages[0]] })).toThrow();
    expect(() => parse({ ...state, entries: [state.entries[0], state.entries[0]] })).toThrow();
    expect(() => parse({ ...state, entries: [{ ...state.entries[0], stageId: 'missing' }] })).toThrow();
  });
  it('clears journal data while preserving owned scenes and garden/shop state', () => {
    const state = fixture();
    state.snakeName = '小蛇';
    state.currentScene = 'greenhouse';
    state.unlockedScenes = ['greenhouse'];
    state.sceneOrderNos = { greenhouse: 'order' };
    const cleared = clearJournalData(state);
    expect(cleared.activeStageId).not.toBe(state.activeStageId);
    expect(cleared.entries).toEqual([]);
    expect(cleared.stages).toHaveLength(1);
    expect(cleared.activeStageId).toBe(cleared.stages[0].id);
    expect(cleared).toMatchObject({ snakeName: '小蛇', currentScene: 'greenhouse', unlockedScenes: ['greenhouse'], sceneOrderNos: { greenhouse: 'order' }, garden: state.garden, shop: state.shop });
  });
});
