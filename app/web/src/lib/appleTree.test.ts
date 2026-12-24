import { describe, expect, it } from 'vitest';
import {
  APPLE_RULES, applySelfCareEvent, createAppleTree, harvestApple, migrateAppleTree,
  readAppleTree, reviseApple, settleAppleTree,
} from './appleTree';
import {
  SHOP_ITEMS, applyJournalGrowth, buyShopItem, createInitialGardenState, createInitialShopState,
  harvestWorldItem, reconcileGardenState,
} from './garden';
import { FRUIT_ORDER } from './molt';

const t = Date.parse('2026-12-24T23:58:00+09:00');
const h = 3600_000;
const practice = { practiceId: 'session-A', fruitType: 'calm_dew' } as const;
const reload = (tree: unknown) => readAppleTree(JSON.parse(JSON.stringify(tree)));

describe('apple tree clock and inventory', () => {
  it('starts at five and settles only complete two-hour intervals across midnight and reloads', () => {
    const fresh = createAppleTree(t);
    expect(fresh.apples).toHaveLength(5);
    expect(settleAppleTree(fresh, t + h * 2 - 1)).toBe(fresh);
    const after = settleAppleTree(reload(fresh), t + h * 5);
    expect(after.apples).toHaveLength(7);
    expect(after.cycleStart).toBe(t + h * 4);
    expect(settleAppleTree(after, t + h * 3)).toBe(after);
    expect(settleAppleTree(after, t + h * 6).apples).toHaveLength(8);
    expect(settleAppleTree(after, Number.NaN)).toBe(after);
  });

  it('retains a full tree without banking surplus time, preserves other positions and rejects replay', () => {
    const full = settleAppleTree(createAppleTree(t), t + h * 999);
    expect(full.apples).toHaveLength(12);
    const now = t + h * 1200;
    const id = full.apples[4].id;
    const found = harvestApple(reload(full), id, now);
    expect(found.picked).toEqual(full.apples[4]);
    expect(found.tree.apples).toEqual(full.apples.filter(a => a.id !== id));
    expect(settleAppleTree(found.tree, now + 2 * h - 1).apples).toHaveLength(11);
    const again = settleAppleTree(found.tree, now + 2 * h);
    expect(again.apples.at(-1)?.spot).toBe(4);
    expect(again.apples.at(-1)?.id).not.toBe(id);
    expect(harvestApple(again, id, now + 2 * h).picked).toBeNull();
  });

  it('retains a partial timer through harvest on a non-full tree', () => {
    const tree = createAppleTree(t);
    const partial = harvestApple(tree, tree.apples[0].id, t + h).tree;
    expect(partial.apples.length).toBe(4);
    expect(settleAppleTree(partial, t + 2 * h).apples.length).toBe(5);
  });

  it.each(FRUIT_ORDER)('applies the same price and growth rate for %s', fruitType => {
    const garden = createInitialGardenState(t);
    const event = { fruitType, entryId: 'entry-1' };
    const { tree } = applySelfCareEvent(garden.appleTree, t + h, event);
    expect(tree.apples).toHaveLength(6);
    expect(tree.apples.at(-1)?.fruitType).toBe(fruitType);
    expect(applySelfCareEvent(tree, t + h, event).result).toBe('duplicate');
    const grown = settleAppleTree(tree, t + h * 2);
    expect(grown.apples).toHaveLength(7);
    const id = tree.apples.at(-1)!.id;
    const { nextGarden, harvested } = harvestWorldItem({ ...garden, appleTree: grown }, id, t + h * 2, false);
    expect(harvested).toMatchObject({ fruitType, reward: 1, rarity: 'normal' });
    expect(nextGarden).toMatchObject({ dewLeaves: 1, totalHarvested: 1 });
    expect(harvestWorldItem(nextGarden, id, t + h * 2, false).harvested).toBeNull();
  });

  it('ignores historic outdoor beds while retaining greenhouse entry bonuses and normal time settlement', () => {
    const initial = createInitialGardenState(t, () => .5);
    const event = { entryId: 'e', fruitType: 'evening_wind' as const };
    const free = applyJournalGrowth(initial, t, event, false, () => .1);
    const owner = applyJournalGrowth(initial, t, event, true, () => .1);
    expect(free.garden.slots).toEqual(initial.slots);
    expect(owner.garden.slots.slice(0, 9)).toEqual(initial.slots.slice(0, 9));
    expect(owner.garden.slots.slice(9).some(s => s.status === 'ready')).toBe(true);
    expect(owner.garden.appleTree).toEqual(free.garden.appleTree);
    const later = applyJournalGrowth(initial, t + 10 * h, event, true, () => .1);
    expect(later.garden.slots.slice(0, 9)).toEqual(initial.slots.slice(0, 9));
    expect(later.garden.slots.slice(9).every(s => s.status === 'ready')).toBe(true);
  });

  it('never credits legacy roots and retains double greenhouse yield for the owner', () => {
    const initial = createInitialGardenState(t);
    expect(harvestWorldItem(initial, 'left-bed-3', t, true).harvested).toBeNull();
    expect(harvestWorldItem(initial, 'window-fern', t + 6 * h, false).harvested).toBeNull();
    const ready = { ...initial, slots: initial.slots.map(slot => ({ ...slot, status: 'ready' as const })) };
    const pot = harvestWorldItem(ready, 'window-fern', t, true);
    expect(pot.harvested?.reward).toBe(2);
    expect(pot.nextGarden.appleTree).toEqual(ready.appleTree);
  });
});

describe('self-care settlement and privacy', () => {
  it('allows either callback order and does not reissue picked practice fruit', () => {
    const initial = createAppleTree(t);
    const save = { ...practice, entryId: 'entry-a' };
    const completed = applySelfCareEvent(initial, t, practice);
    expect(completed.result).toBe('grew');
    const saved = applySelfCareEvent(reload(completed.tree), t, save);
    expect(saved.result).toBe('duplicate');
    expect(saved.tree.apples).toHaveLength(6);
    expect(saved.tree.apples.at(-1)?.entryId).toBe('entry-a');
    const reverse = applySelfCareEvent(initial, t, save);
    expect(applySelfCareEvent(reverse.tree, t, practice).tree).toEqual(saved.tree);
    const picked = harvestApple(completed.tree, completed.tree.apples.at(-1)!.id, t);
    expect(applySelfCareEvent(reload(picked.tree), t, save).tree.apples).toHaveLength(5);
  });

  it('remembers a completed practice on a full tree even after harvesting frees space', () => {
    const full = createAppleTree(t, 12);
    const completed = applySelfCareEvent(full, t, practice);
    expect(completed.result).toBe('full');
    const after = harvestApple(completed.tree, full.apples[0].id, t).tree;
    expect(applySelfCareEvent(after, t, { ...practice, entryId: 'e' }).tree.apples).toHaveLength(11);
  });

  it('corrects a linked apple and erases its journal reference on delete without changing the count', () => {
    const { tree } = applySelfCareEvent(createAppleTree(t), t, { fruitType: 'evening_wind', entryId: 'private-id' });
    const fixed = reviseApple(tree, 'private-id', 'amber_pinecone');
    expect(fixed.apples.at(-1)?.fruitType).toBe('amber_pinecone');
    const removed = reviseApple(fixed, 'private-id');
    expect(removed).toEqual(createAppleTree(t, 6));
    expect(JSON.stringify(removed)).not.toContain('private-id');
  });
});

describe('upgrade and prices', () => {
  it('converts ripe plus overdue legacy inventory and preserves the most advanced unfinished timer', () => {
    const bed = (status: string, elapsed: number) => ({ status, growDurationSec: 3600, harvestedAt: t - elapsed * h });
    const tree = migrateAppleTree([bed('ready', 0), bed('growing', 2), bed('growing', .5), bed('growing', .75)], t);
    expect(tree.apples).toHaveLength(2);
    expect(settleAppleTree(tree, t + h * .5).apples).toHaveLength(3);
    const previous = createInitialGardenState(t, () => .5);
    const legacy = { dewLeaves: 55, totalHarvested: 13, slots: previous.slots };
    const next = reconcileGardenState(legacy, t);
    expect(next.appleTree.apples).toHaveLength(5);
    expect(next).toMatchObject(legacy);
    expect(reconcileGardenState(next, t + 80 * h)).toEqual(next);
  });

  it('has one five-apple starter purchase, rejects repeated purchases, and never charges a full inventory', () => {
    expect(SHOP_ITEMS.filter(i => !i.requiresScene).map(i => i.price)).toEqual([5, 10, 15, 40, 60, 80]);
    let garden = createInitialGardenState(t);
    for (const apple of garden.appleTree.apples) garden = harvestWorldItem(garden, apple.id, t, false).nextGarden;
    expect(garden.dewLeaves).toBe(APPLE_RULES.initial);
    const first = buyShopItem(garden, createInitialShopState(), 'baked_apple_chips', [], t);
    expect(first.ok).toBe(true);
    expect(first.nextGarden.dewLeaves).toBe(0);
    const funded = { ...first.nextGarden, dewLeaves: 15 };
    const duplicate = buyShopItem(funded, first.nextShop, 'baked_apple_chips', [], t + 50);
    expect(duplicate).toMatchObject({ ok: false, nextGarden: funded, nextShop: first.nextShop });
    expect(buyShopItem(funded, first.nextShop, 'baked_apple_chips', [], t + 600).ok).toBe(true);
    const full = { ...first.nextShop, consumables: { baked_apple_chips: 99 } };
    expect(buyShopItem(funded, full, 'baked_apple_chips', [], t + 600).nextGarden).toBe(funded);
  });
});
