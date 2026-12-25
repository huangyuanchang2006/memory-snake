import { describe, expect, it } from 'vitest';
import {
  GARDEN_MAX_GROW_SEC,
  GARDEN_MIN_GROW_SEC,
  GARDEN_NORMAL_REWARD,
  GARDEN_RARE_REWARD,
  GARDEN_SLOT_ANCHORS,
  GREENHOUSE_SLOT_ANCHORS,
  INITIAL_READY_COUNT,
  SHOP_ITEMS,
  buyShopItem,
  createInitialGardenState,
  createInitialShopState,
  feedSnakeSnack,
  getSlotGrowthStage,
  harvestGardenSlot,
  nudgeGardenByEntry,
  reconcileGardenState,
  reconcileShopState,
  settleGardenGrowth,
  togglePlaceDurable,
} from './garden';

describe('garden natural growth and harvest engine', () => {
  it('initializes perennial beds and indoor pots with 5 ready crops and staggered growth stages', () => {
    const now = 1_700_000_000_000;
    const state = createInitialGardenState(now, () => 0.5);

    expect(state.dewLeaves).toBe(0);
    expect(state.slots).toHaveLength(GARDEN_SLOT_ANCHORS.length + GREENHOUSE_SLOT_ANCHORS.length);
    const ready = state.slots.filter((s) => s.status === 'ready');
    expect(ready).toHaveLength(INITIAL_READY_COUNT);
    expect(new Set(ready.map(s => s.cropType))).toEqual(new Set(['strawberry', 'raspberry', 'blackcurrant']));

    // Non-ready slots span resting, budding, and unripe stages naturally
    const stages = new Set(state.slots.map((s) => getSlotGrowthStage(s, now)));
    expect(stages.has('resting')).toBe(true);
    expect(stages.has('budding')).toBe(true);
    expect(stages.has('unripe')).toBe(true);
    expect(stages.has('ripe')).toBe(true);
  });

  it('binds every outdoor root to its perennial bed', () => {
    const beds = {
      strawberry: ['left-bed-5', 'left-bed-7', 'right-bed-3', 'right-bed-4'],
      raspberry: ['left-bed-3', 'left-bed-4', 'right-bed-1'],
      blackcurrant: ['left-bed-1', 'right-bed-2'],
    };
    expect(GARDEN_SLOT_ANCHORS).toHaveLength(9);
    for (const [cropType, ids] of Object.entries(beds)) {
      expect(GARDEN_SLOT_ANCHORS.filter(a => a.cropType === cropType).map(a => a.id)).toEqual(ids);
    }
  });

  it.each(GARDEN_SLOT_ANCHORS)('regrows $cropType at $id after harvest', anchor => {
    const now = 1_700_000_000_000;
    const garden = createInitialGardenState(now);
    const later = now + GARDEN_MAX_GROW_SEC * 1000;
    const ripe = settleGardenGrowth(garden, later);
    const { harvested, nextGarden } = harvestGardenSlot(ripe, anchor.id, later, () => 0);
    expect(harvested?.cropType).toBe(anchor.cropType);
    const slot = nextGarden.slots.find(s => s.slotId === anchor.id)!;
    expect(slot).toMatchObject({ status: 'growing', cropType: anchor.cropType, harvestedAt: later });
    const duration = slot.growDurationSec * 1000;
    expect([0, duration * .35 - 1, duration * .35, duration * .7 - 1, duration * .7, duration - 1, duration]
      .map(elapsed => getSlotGrowthStage(slot, later + elapsed)))
      .toEqual(['resting', 'resting', 'budding', 'budding', 'unripe', 'unripe', 'ripe']);
  });

  it('settles offline elapsed time without withering ready crops', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialGardenState(t0, () => 0.5);

    // After max grow time, every slot ripens and never withers even days later
    const later = settleGardenGrowth(initial, t0 + (GARDEN_MAX_GROW_SEC + 86_400) * 1000, () => 0.5);
    expect(later.slots.filter((s) => s.status === 'ready')).toHaveLength(GARDEN_SLOT_ANCHORS.length + GREENHOUSE_SLOT_ANCHORS.length);
  });

  it('gently ripens 1-2 growing slots when a journal entry is recorded', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialGardenState(t0, () => 0.5);
    // Reset all growing slots to freshly planted so boost does not accidentally finish an unripe slot
    const cleanInitial = {
      ...initial,
      slots: initial.slots.map((s) =>
        s.status === 'growing' ? { ...s, harvestedAt: t0, growDurationSec: GARDEN_MIN_GROW_SEC } : s,
      ),
    };

    const nudgedOne = nudgeGardenByEntry(cleanInitial, t0 + 1000, () => 0.2);
    expect(nudgedOne.slots.filter((s) => s.status === 'ready')).toHaveLength(INITIAL_READY_COUNT + 1);

    const nudgedTwo = nudgeGardenByEntry(cleanInitial, t0 + 1000, () => 0.8);
    expect(nudgedTwo.slots.filter((s) => s.status === 'ready')).toHaveLength(INITIAL_READY_COUNT + 2);
  });

  it('awards normal and rare dew leaves on harvest and resets slot to resting', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialGardenState(t0, () => 0.5);
    const readySlot = initial.slots.find((s) => s.status === 'ready')!;

    const { nextGarden, harvested } = harvestGardenSlot(initial, readySlot.slotId, t0 + 5000, () => 0.5);
    expect(harvested?.reward).toBe(GARDEN_NORMAL_REWARD);
    expect(nextGarden.dewLeaves).toBe(GARDEN_NORMAL_REWARD);
    expect(nextGarden.totalHarvested).toBe(1);
    const resetSlot = nextGarden.slots.find((s) => s.slotId === readySlot.slotId)!;
    expect(resetSlot.status).toBe('growing');
    expect(getSlotGrowthStage(resetSlot, t0 + 5000)).toBe('resting');

    // Rare crop yields +3 dew leaves
    const rareState = {
      ...nextGarden,
      slots: nextGarden.slots.map((s) =>
        s.slotId === readySlot.slotId ? { ...s, status: 'ready' as const, rarity: 'rare' as const } : s,
      ),
    };
    const rareRes = harvestGardenSlot(rareState, readySlot.slotId, t0 + 9000, () => 0.5);
    expect(rareRes.harvested?.rarity).toBe('rare');
    expect(rareRes.harvested?.reward).toBe(GARDEN_RARE_REWARD);
    expect(rareRes.harvested?.reaction).toMatch(/^\S+ · \+3 鳞光$/);
    expect(rareRes.nextGarden.dewLeaves).toBe(GARDEN_NORMAL_REWARD + GARDEN_RARE_REWARD);
  });

  it('supports buying snacks/durables, feeding snake, toggling placement, and preserves caveCarry hooks', () => {
    expect(SHOP_ITEMS.filter(item => !item.requiresScene)).toHaveLength(6);
    expect(SHOP_ITEMS.every((item) => typeof item.caveCarry.tag === 'string')).toBe(true);

    const richGarden = { ...createInitialGardenState(1_700_000_000_000, () => 0.5), dewLeaves: 100 };
    const shop0 = createInitialShopState();

    const buySnack = buyShopItem(richGarden, shop0, 'baked_apple_chips');
    expect(buySnack.ok).toBe(true);
    expect(buySnack.nextGarden.dewLeaves).toBe(95);
    expect(buySnack.nextShop.consumables.baked_apple_chips).toBe(1);

    const fed = feedSnakeSnack(buySnack.nextShop, 'baked_apple_chips');
    expect(fed.ok).toBe(true);
    expect(fed.reaction).toBe('烤苹果片 · 剩余 0 份');
    expect(fed.nextShop.consumables.baked_apple_chips).toBeUndefined();

    const buyDurable = buyShopItem(buySnack.nextGarden, fed.nextShop, 'warm_lantern');
    expect(buyDurable.ok).toBe(true);
    expect(buyDurable.nextShop.ownedDurables).toContain('warm_lantern');
    expect(buyDurable.nextShop.placedDurables).toContain('warm_lantern');

    const buyAgain = buyShopItem(buyDurable.nextGarden, buyDurable.nextShop, 'warm_lantern');
    expect(buyAgain.ok).toBe(false);
    expect(buyAgain.reason).toBe('already_owned');

    const tucked = togglePlaceDurable(buyDurable.nextShop, 'warm_lantern');
    expect(tucked.placedDurables).not.toContain('warm_lantern');
    const restored = togglePlaceDurable(tucked, 'warm_lantern');
    expect(restored.placedDurables).toContain('warm_lantern');
  });

  it('migrates a full legacy yard by root while retaining all three pots', () => {
    const now = 1_700_000_000_000;
    const ids = [
      ...Array.from({ length: 8 }, (_, i) => `left-bed-${i + 1}`),
      ...Array.from({ length: 4 }, (_, i) => `right-bed-${i + 1}`),
      'tree-drop-1', 'tree-drop-2',
    ];
    const oldYard = ids.map((slotId, i) => ({
      slotId, cropType: slotId.startsWith('tree') ? 'small_apple' : i % 2 ? 'dew_leaf' : 'raspberry',
      status: i % 2 ? 'ready' : 'growing', rarity: i % 2 ? 'rare' : 'normal',
      harvestedAt: now - 600000 - i * 1000, growDurationSec: 1800 + i,
    }));
    const pots = GREENHOUSE_SLOT_ANCHORS.map((anchor, i) => ({
      ...oldYard[i], slotId: anchor.id, cropType: anchor.cropType,
    }));
    // Even overdue plants keep their saved progress until the normal offline settlement.
    pots[0].harvestedAt = now - GARDEN_MAX_GROW_SEC * 1000;
    const migrated = reconcileGardenState({ dewLeaves: 81, totalHarvested: 73, slots: [...oldYard, ...pots] }, now);
    expect(migrated).toMatchObject({ dewLeaves: 81, totalHarvested: 73 });
    expect(migrated.slots).toEqual([
      ...GARDEN_SLOT_ANCHORS.map(anchor => ({
        ...oldYard.find(slot => slot.slotId === anchor.id), cropType: anchor.cropType,
      })),
      ...pots,
    ]);
    expect(reconcileGardenState(migrated, now)).toEqual(migrated);
  });

  it('safely migrates old slot IDs and partial persisted state', () => {
    const now = 1_700_000_000_000;
    const migratedGarden = reconcileGardenState(
      { dewLeaves: 12, totalHarvested: 7, slots: [{ slotId: 'legacy-slot-1', status: 'ready', cropType: 'dew_leaf', rarity: 'normal', harvestedAt: now, growDurationSec: 1800 }] },
      now,
    );
    expect(migratedGarden.dewLeaves).toBe(12);
    expect(migratedGarden.slots).toHaveLength(GARDEN_SLOT_ANCHORS.length + GREENHOUSE_SLOT_ANCHORS.length);
    expect(migratedGarden.slots.filter((s) => s.status === 'ready')).toHaveLength(INITIAL_READY_COUNT);

    const migratedShop = reconcileShopState({
      consumables: { baked_apple_chips: 2, warm_lantern: 5 },
      ownedDurables: ['warm_lantern', 'unknown_id'],
      placedDurables: ['warm_lantern', 'woven_basket'],
    });
    expect(migratedShop.consumables).toEqual({ baked_apple_chips: 2 });
    expect(migratedShop.ownedDurables).toEqual(['warm_lantern']);
    expect(migratedShop.placedDurables).toEqual(['warm_lantern']);
  });
});

describe('greenhouse pots and shelf', () => {
  const now = 1_700_000_000_000;
  const initial = createInitialGardenState(now, () => 0.5);
  const indoorIds = GREENHOUSE_SLOT_ANCHORS.map(anchor => anchor.id);
  const indoor = initial.slots.filter(slot => indoorIds.includes(slot.slotId));

  it.each(indoor)('grows $cropType through all four stages in its own pot', slot => {
    const duration = slot.growDurationSec * 1000;
    expect([0, 0.4, 0.8, 1].map(fraction =>
      getSlotGrowthStage(slot, slot.harvestedAt + fraction * duration),
    )).toEqual(['resting', 'budding', 'unripe', 'ripe']);
  });

  it.each([[0.11999, 'rare', 6], [0.12, 'normal', 2]] as const)(
    'rolls %s and awards the matching double harvest', (roll, rarity, reward) => {
      const later = now + GARDEN_MAX_GROW_SEC * 1000;
      const ripe = settleGardenGrowth(initial, later, () => roll);
      for (const pot of indoor) {
        const harvested = harvestGardenSlot(ripe, pot.slotId, later, () => 0.3);
        expect(harvested.harvested).toMatchObject({ rarity, reward });
        expect(harvested.nextGarden.dewLeaves).toBe(reward);
        const regrown = harvested.nextGarden.slots.find(slot => slot.slotId === pot.slotId)!;
        expect(getSlotGrowthStage(regrown, later)).toBe('resting');
        expect(regrown.cropType).toBe(pot.cropType);
      }
      expect(ripe.slots.find(slot => slot.slotId === 'left-bed-1')?.rarity).toBe('normal');
    },
  );

  it('preserves pre-DLC plants, balance and harvest history when adding indoor pots', () => {
    const oldSlots = initial.slots.filter(slot => !indoorIds.includes(slot.slotId));
    const save = { slots: oldSlots, dewLeaves: 87, totalHarvested: 47 };
    const migrated = reconcileGardenState(save, now);
    expect(migrated).toMatchObject({ dewLeaves: 87, totalHarvested: 47 });
    expect(migrated.slots.filter(slot => !indoorIds.includes(slot.slotId))).toEqual(oldSlots);
    expect(migrated.slots.filter(slot => indoorIds.includes(slot.slotId))).toHaveLength(3);
  });

  it('nudges greenhouse pots only when their owner has access', () => {
    const pots = { ...initial, slots: indoor };
    expect(nudgeGardenByEntry(pots, now, () => 0.09)).toBe(pots);
    const nudged = nudgeGardenByEntry(pots, now, () => 0.09, true);
    expect(nudged.slots.some(slot => slot.status === 'ready' && slot.rarity === 'rare')).toBe(true);
  });

  it.each(SHOP_ITEMS.filter(item => item.requiresScene))(
    'gates $name and allows the owner to redeem and use it', item => {
      const rich = { ...initial, dewLeaves: 100 };
      const shop = createInitialShopState();
      expect(buyShopItem(rich, shop, item.id)).toEqual({
        ok: false, reason: 'scene_locked', nextGarden: rich, nextShop: shop,
      });
      const bought = buyShopItem(rich, shop, item.id, ['greenhouse']);
      expect(bought.ok).toBe(true);
      expect(bought.nextGarden.dewLeaves).toBe(100 - item.price);
      if (item.kind === 'consumable') {
        expect(feedSnakeSnack(bought.nextShop, item.id)).toMatchObject({ ok: true, nextShop: shop });
      } else {
        expect(item.anchor?.scene).toBe('greenhouse');
        expect(bought.nextShop.placedDurables).toContain(item.id);
        const tucked = togglePlaceDurable(bought.nextShop, item.id);
        expect(tucked.placedDurables).not.toContain(item.id);
        expect(togglePlaceDurable(tucked, item.id)).toEqual(bought.nextShop);
      }
    },
  );
});
