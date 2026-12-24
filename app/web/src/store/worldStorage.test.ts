import { describe, expect, it } from 'vitest';
import { clearJournalData } from './useSnakeStore';
import { createDefaultState, parseWorld, serializeWorld } from './worldStorage';
import type { JournalEntry } from '../types/domain';
import { harvestWorldItem } from '../lib/garden';
import { exportEntriesToJson, exportEntriesToMarkdown } from '../lib/export';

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

describe('apple tree migration boundary', () => {
  it('keeps the existing journal, wallet, equipment, greenhouse plants and stage entitlement on repeated migration', () => {
    const state = fixture();
    const { slots } = state.garden;
    const legacy = {
      ...state, snakeName: '青梨', silentMode: true, monthlyPassInterested: true,
      unlockedScenes: ['greenhouse'], sceneOrderNos: { greenhouse: 'paid-greenhouse' },
      stages: [{ ...state.stages[0], premiumScrollUnlocked: true, unlockedOrderNo: 'paid-paper' }],
      garden: { slots, totalHarvested: 91, dewLeaves: 63 },
      shop: { consumables: { honey_pine_nuts: 4 }, ownedDurables: ['warm_lantern'], placedDurables: ['warm_lantern'] },
    };
    const migrated = parse(legacy);
    expect(migrated).toMatchObject({
      snakeName: '青梨', silentMode: true, monthlyPassInterested: true, entries: legacy.entries,
      unlockedScenes: legacy.unlockedScenes, sceneOrderNos: legacy.sceneOrderNos, shop: legacy.shop,
      stages: [{ premiumScrollUnlocked: true, unlockedOrderNo: 'paid-paper' }],
      garden: legacy.garden,
    });
    expect(migrated.garden.appleTree.apples).toHaveLength(5);
    expect(parse(migrated)).toEqual(migrated);
  });

  it('blocks corrupted fruit IDs, duplicate spots, damaged timers, balances and inventory instead of resetting them', () => {
    const state = fixture();
    const tree = state.garden.appleTree;
    const first = tree.apples[0];
    for (const invalid of [
      null, { ...tree, cycleStart: 'now' }, { ...tree, nextSerial: 5 },
      { ...tree, apples: [first, { ...first, id: 'apple-2' }] },
      { ...tree, apples: [first, { ...first, spot: 1 }] },
      { ...tree, practices: [{ id: 'p', appleId: 'apple-56' }] },
    ]) expect(() => parse({ ...state, garden: { ...state.garden, appleTree: invalid } })).toThrow();
    for (const obj of [{ garden: { dewLeaves: -1 } }, { garden: { slots: [null] } },
      { shop: { consumables: { honey_pine_nuts: -1 } } }, { shop: { ownedDurables: {} } }]) {
      expect(() => parse({ ...state, ...obj })).toThrow();
    }
  });
});

describe('single-key compatibility', () => {
  it('restores the remaining count after an old client drops appleTree and rejects stale taps', () => {
    const state = fixture();
    const first = state.garden.appleTree.apples[0].id;
    state.garden = harvestWorldItem(state.garden, first, Date.now(), false).nextGarden;
    const written = JSON.parse(serializeWorld(state));
    // The previous build preserved unknown stage properties and rebuilt garden with only these fields.
    delete written.garden.appleTree;
    written.entries[0].cleanedText = '旧页面刚刚改过';
    const restored = parse(written);
    expect(restored.entries[0].cleanedText).toBe('旧页面刚刚改过');
    expect(restored.garden.appleTree.apples).toHaveLength(4);
    expect(restored.garden.dewLeaves).toBe(1);
    expect(harvestWorldItem(restored.garden, first, Date.now(), false).harvested).toBeNull();
    expect(parseWorld(serializeWorld(restored))).toEqual(restored);
    expect(exportEntriesToJson(restored)).not.toContain('appleRecovery');
    written.stages[0].appleRecovery.count = 30;
    expect(() => parse(written)).toThrow();
  });

  it('adds no metadata to pre-garden input during reads and preserves extra fields on migration', () => {
    const state = fixture();
    const raw = JSON.stringify({ ...state, garden: { dewLeaves: 12 }, extra: 'keep' });
    expect(parseWorld(raw).garden.dewLeaves).toBe(12);
    expect(raw).not.toContain('appleRecovery');
    const migration = JSON.parse(serializeWorld(parseWorld(raw), raw));
    expect(migration.extra).toBe('keep');
    expect(migration.entries).toEqual(state.entries);
    expect(parse(migration).stages).not.toHaveProperty('0.appleRecovery');
  });

  it('subtracts only outdoor harvests when a previous client also picked a greenhouse pot', () => {
    const state = fixture();
    const written = JSON.parse(serializeWorld(state));
    delete written.garden.appleTree;
    const pick = (id: string) => {
      const index = state.garden.slots.findIndex(s => s.slotId === id);
      written.garden.slots[index].harvestedAt = Date.now();
      written.garden.slots[index].status = 'growing';
      written.garden.totalHarvested++;
    };
    pick('window-fern');
    expect(parse(written).garden.appleTree.apples).toHaveLength(5);
    pick('left-bed-3');
    expect(parse(written).garden.appleTree.apples).toHaveLength(4);
  });

  it('retains historical payment references only when present and blocks malformed entitlements', () => {
    const state = fixture();
    const orders = [{stageId:'a', orderNo:'b'}];
    expect(parse(state)).not.toHaveProperty('clearedScrollOrders');
    expect(parseWorld(serializeWorld({ ...state, clearedScrollOrders: orders })).clearedScrollOrders).toEqual(orders);
    for (const field of [
      { unlockedScenes: 'greenhouse' }, { unlockedScenes: [null] },
      { sceneOrderNos: { greenhouse: 'x' } }, { clearedScrollOrders: [{ stageId: '', orderNo: 'a' }] },
      { stages: [{ ...state.stages[0], premiumScrollUnlocked: 'true' }] },
      { shop: { ownedDurables: [null] } }, { shop: { placedDurables: ['warm_lantern'] } },
      { shop: { consumables: { unknown_item: 4 } } },
    ]) expect(() => parse({ ...state, ...field })).toThrow();
  });
});
