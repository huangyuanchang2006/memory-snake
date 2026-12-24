import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSnakeStore } from './useSnakeStore';
import { createDefaultState, parseWorld, type PersistedWorldState } from './worldStorage';
import { createAppleTree } from '../lib/appleTree';

// Exercise the real store callbacks against a synchronous copy of the storage
// transaction boundary. Browser regression separately covers the actual lock.
let world: PersistedWorldState;
let failWrite = false;
vi.mock('./worldStorage', async importOriginal => ({
  ...(await importOriginal<typeof import('./worldStorage')>()),
  useWorldStorage: () => ({
    state: world,
    update: async (change: (state: PersistedWorldState) => PersistedWorldState) => {
      const next = change(world);
      if (failWrite) return false;
      world = parseWorld(JSON.stringify(next));
      return true;
    },
  }),
}));
function callbacks() {
  let store!: ReturnType<typeof useSnakeStore>;
  function Capture() {
    store = useSnakeStore();
    return null;
  }
  renderToStaticMarkup(createElement(Capture));
  return store;
}

const input = {
  rawText: '合成原始输入', cleanedText: '合成轻校', reply: '合成回应',
  source: 'text' as const, fruitType: 'calm_dew' as const,
};

describe('self-care and journal transaction', () => {
  beforeEach(() => {
    world = createDefaultState();
    failWrite = false;
  });

  it('permits practice without an entry and once-only optional save across reloads', async () => {
    const store = callbacks();
    expect(await store.completePractice('a')).toBe('grew');
    expect(world.entries).toEqual([]);
    expect(world.stages[0].fruitCounts.calm_dew).toBe(0);
    expect(await callbacks().completePractice('a')).toBe('duplicate');
    const save = { ...input, practiceId: 'a' };
    expect(await callbacks().recordEntry(save)).toMatchObject({ appleGrew: false });
    expect(await callbacks().recordEntry(save)).toBeNull();
    expect(world.entries).toHaveLength(1);
    expect(world.garden.appleTree.apples).toHaveLength(6);
    expect(world.stages[0].fruitCounts.calm_dew).toBe(1);
    expect(JSON.stringify(world.garden)).not.toContain('合成');
  });

  it('protects five-record molt, duplicate submit, and recoloring with no retroactive reward', async () => {
    const store = callbacks();
    for (let i = 0; i < 5; ++i) {
      const same = { ...input, submissionId: String(i) };
      expect(await store.recordEntry(same)).toMatchObject({ appleGrew: true });
      expect(await store.recordEntry(same)).toBeNull();
    }
    expect(world.stages).toHaveLength(2);
    expect(world.stages[0].completedAt).toBeTruthy();
    expect(world.stages[0].fruitCounts.calm_dew).toBe(5);
    expect(world.garden.appleTree.apples).toHaveLength(10);
    const id = world.entries[0].id;
    await store.updateEntryFruit(id, 'evening_wind');
    const picked = world.garden.appleTree.apples.find(a => a.entryId === id)!;
    expect(picked.fruitType).toBe('evening_wind');
    expect(world.stages[0].fruitCounts.evening_wind).toBe(1);
    const results = await Promise.all([store.harvestCrop(picked.id), store.harvestCrop(picked.id)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(world.garden.dewLeaves).toBe(1);
    expect(world.entries[0].rawText).toBe(input.rawText);
    await store.updateEntryFruit(id, 'happy_apple');
    expect(world.garden.appleTree.apples).toHaveLength(9);
    expect(world.stages[0].fruitCounts.happy_apple).toBe(1);
    expect(world.entries).toHaveLength(5);
  });

  it('deletes and clears links, rejects old callbacks and retains the wallet', async () => {
    const store = callbacks();
    world.garden.dewLeaves = 78;
    const entry = await store.recordEntry({ ...input, submissionId: 'abc', fruitType: 'evening_wind' });
    store.deleteEntry(entry!.id);
    expect(JSON.stringify(world)).not.toContain(entry!.id);
    expect(world.stages[0].fruitCounts.evening_wind).toBe(0);
    expect(world.stages[0].dominantFruit).toBe('calm_dew');
    await store.completePractice('random-id');
    await store.recordEntry({ ...input, practiceId: 'random-id' });
    store.clearAllRecords();
    expect(JSON.stringify(world)).not.toContain('random-id');
    expect(JSON.stringify(world)).not.toContain(input.rawText);
    expect(world.garden.dewLeaves).toBe(78);
    expect(await store.completePractice('too-late')).toBe('failed');
    expect(await store.recordEntry(input)).toBeNull();
    expect(world.entries).toHaveLength(0);
  });

  it('still records and molts when full without queuing a future bonus', async () => {
    world.garden.appleTree = createAppleTree(Date.now(), 12);
    const store = callbacks();
    expect(await store.completePractice('full')).toBe('full');
    for (let i = 0; i < 5; i++) {
      expect(await store.recordEntry({ ...input, submissionId: 'full-' + i })).toMatchObject({ appleGrew: false });
    }
    expect(world.entries).toHaveLength(5);
    expect(world.stages).toHaveLength(2);
    await store.harvestCrop(world.garden.appleTree.apples[0].id);
    expect(await store.recordEntry({ ...input, practiceId: 'full' })).toMatchObject({ appleGrew: false });
    expect(world.garden.appleTree.apples).toHaveLength(11);
  });

  it('returns no phantom success on storage failure; the same save can be retried', async () => {
    const store = callbacks();
    const before = JSON.stringify(world);
    failWrite = true;
    expect(await store.completePractice('retry')).toBe('failed');
    expect(await store.recordEntry({ ...input, practiceId: 'retry' })).toBeNull();
    expect(await store.harvestCrop(world.garden.appleTree.apples[0].id)).toBeNull();
    expect(JSON.stringify(world)).toBe(before);
    failWrite = false;
    expect(await store.recordEntry({ ...input, practiceId: 'retry' })).toMatchObject({ appleGrew: true });
    expect(await store.completePractice('retry')).toBe('duplicate');
    expect(world.entries).toHaveLength(1);
    expect(world.garden.appleTree.apples).toHaveLength(6);
  });
});
