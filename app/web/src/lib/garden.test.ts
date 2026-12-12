import { describe, expect, it } from 'vitest';
import {
  GARDEN_MAX_GROW_SEC,
  GARDEN_MIN_GROW_SEC,
  GARDEN_NORMAL_REWARD,
  GARDEN_RARE_REWARD,
  GARDEN_SLOT_ANCHORS,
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
  it('initializes 14 perspective-calibrated slots with 5 ready crops and staggered growth stages', () => {
    const now = 1_700_000_000_000;
    const state = createInitialGardenState(now, () => 0.5);

    expect(state.dewLeaves).toBe(0);
    expect(state.slots).toHaveLength(GARDEN_SLOT_ANCHORS.length);
    const ready = state.slots.filter((s) => s.status === 'ready');
    expect(ready).toHaveLength(INITIAL_READY_COUNT);
    expect(new Set(ready.map((s) => s.cropType)).size).toBe(5);

    // Non-ready slots span sprout, leafy, and unripe stages naturally
    const stages = new Set(state.slots.map((s) => getSlotGrowthStage(s, now)));
    expect(stages.has('sprout')).toBe(true);
    expect(stages.has('leafy')).toBe(true);
    expect(stages.has('unripe')).toBe(true);
    expect(stages.has('ready')).toBe(true);
  });

  it('transitions a freshly harvested slot across sprout -> leafy -> unripe -> ready by elapsed time', () => {
    const t0 = 1_700_000_000_000;
    const slot = {
      slotId: 'left-bed-1',
      status: 'growing' as const,
      cropType: 'strawberry' as const,
      rarity: 'normal' as const,
      harvestedAt: t0,
      growDurationSec: 3600,
    };

    expect(getSlotGrowthStage(slot, t0 + 10 * 60 * 1000)).toBe('sprout');
    expect(getSlotGrowthStage(slot, t0 + 30 * 60 * 1000)).toBe('leafy');
    expect(getSlotGrowthStage(slot, t0 + 48 * 60 * 1000)).toBe('unripe');
    expect(getSlotGrowthStage(slot, t0 + 60 * 60 * 1000)).toBe('ready');
  });

  it('settles offline elapsed time without withering ready crops', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialGardenState(t0, () => 0.5);

    // After max grow time, every slot ripens and never withers even days later
    const later = settleGardenGrowth(initial, t0 + (GARDEN_MAX_GROW_SEC + 86_400) * 1000, () => 0.5);
    expect(later.slots.filter((s) => s.status === 'ready')).toHaveLength(GARDEN_SLOT_ANCHORS.length);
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

  it('awards normal and rare dew leaves on harvest and resets slot to sprout', () => {
    const t0 = 1_700_000_000_000;
    const initial = createInitialGardenState(t0, () => 0.5);
    const readySlot = initial.slots.find((s) => s.status === 'ready')!;

    const { nextGarden, harvested } = harvestGardenSlot(initial, readySlot.slotId, t0 + 5000, () => 0.5);
    expect(harvested?.reward).toBe(GARDEN_NORMAL_REWARD);
    expect(nextGarden.dewLeaves).toBe(GARDEN_NORMAL_REWARD);
    expect(nextGarden.totalHarvested).toBe(1);
    const resetSlot = nextGarden.slots.find((s) => s.slotId === readySlot.slotId)!;
    expect(resetSlot.status).toBe('growing');
    expect(getSlotGrowthStage(resetSlot, t0 + 5000)).toBe('sprout');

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
    expect(rareRes.nextGarden.dewLeaves).toBe(GARDEN_NORMAL_REWARD + GARDEN_RARE_REWARD);
  });

  it('supports buying snacks/durables, feeding snake, toggling placement, and preserves caveCarry hooks', () => {
    expect(SHOP_ITEMS).toHaveLength(6);
    expect(SHOP_ITEMS.every((item) => typeof item.caveCarry.tag === 'string')).toBe(true);

    const richGarden = { ...createInitialGardenState(1_700_000_000_000, () => 0.5), dewLeaves: 100 };
    const shop0 = createInitialShopState();

    const buySnack = buyShopItem(richGarden, shop0, 'baked_apple_chips');
    expect(buySnack.ok).toBe(true);
    expect(buySnack.nextGarden.dewLeaves).toBe(92);
    expect(buySnack.nextShop.consumables.baked_apple_chips).toBe(1);

    const fed = feedSnakeSnack(buySnack.nextShop, 'baked_apple_chips');
    expect(fed.ok).toBe(true);
    expect(fed.reaction).toBeTruthy();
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

  it('safely migrates old slot IDs and partial persisted state', () => {
    const now = 1_700_000_000_000;
    const migratedGarden = reconcileGardenState(
      { dewLeaves: 12, totalHarvested: 7, slots: [{ slotId: 'legacy-slot-1', status: 'ready', cropType: 'dew_leaf', rarity: 'normal', harvestedAt: now, growDurationSec: 1800 }] },
      now,
    );
    expect(migratedGarden.dewLeaves).toBe(12);
    expect(migratedGarden.slots).toHaveLength(GARDEN_SLOT_ANCHORS.length);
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
