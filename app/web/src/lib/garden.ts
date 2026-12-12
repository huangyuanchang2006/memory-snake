export type GardenCropType =
  | 'small_apple'
  | 'dew_leaf'
  | 'strawberry'
  | 'raspberry'
  | 'blackcurrant';

export type GardenCropRarity = 'normal' | 'rare';

/**
 * 4 visible natural-growth stages (inspired by Travel Frog's time-elapsed growth without progress bars):
 * sprout (0-35%) -> leafy (35-70%) -> unripe (70-100%) -> ready (100%, harvestable)
 */
export type GardenGrowthStage = 'sprout' | 'leafy' | 'unripe' | 'ready';

export interface GardenCropMeta {
  id: GardenCropType;
  name: string;
  rareName: string;
  /** Optional single-point transparent WebP overrides per stage (falls back to hand-drawn SVG when unset). */
  assetPath?: string;
  rareAssetPath?: string;
  stageAssets?: Partial<Record<GardenGrowthStage | 'rare', string>>;
}

export interface GardenSlotAnchor {
  id: string;
  xPct: number;
  yPct: number;
  /** Width percentage relative to the 200%-wide 3:2 exterior panorama for perspective-locked sizing. */
  sizePct: number;
  allowedCrops: GardenCropType[];
  tiltDeg?: number;
}

export interface GardenSlotState {
  slotId: string;
  status: 'growing' | 'ready';
  cropType: GardenCropType;
  rarity: GardenCropRarity;
  harvestedAt: number;
  growDurationSec: number;
}

export interface GardenState {
  dewLeaves: number;
  totalHarvested: number;
  slots: GardenSlotState[];
}

export interface HarvestResult {
  slotId: string;
  cropType: GardenCropType;
  rarity: GardenCropRarity;
  reward: number;
  reaction: string;
}

export type ShopItemKind = 'consumable' | 'durable';

export type ShopItemId =
  | 'baked_apple_chips'
  | 'honey_pine_nuts'
  | 'chamomile_tea'
  | 'warm_lantern'
  | 'woven_basket'
  | 'terracotta_succulent';

/** Reserved lightweight hook for future 2D vertical cave exploration carry-along. */
export interface CaveCarryMeta {
  eligible: boolean;
  role: 'snack' | 'gear';
  tag: string;
}

export interface ShopItemAnchor {
  scene: 'attic' | 'yard';
  xPct: number;
  yPct: number;
  label: string;
}

export interface ShopItemDefinition {
  id: ShopItemId;
  name: string;
  kind: ShopItemKind;
  price: number;
  description: string;
  feedReaction?: string;
  anchor?: ShopItemAnchor;
  /** Optional single-point transparent WebP override (falls back to hand-drawn SVG when unset). */
  assetPath?: string;
  caveCarry: CaveCarryMeta;
}

export interface ShopState {
  consumables: Partial<Record<ShopItemId, number>>;
  ownedDurables: ShopItemId[];
  placedDurables: ShopItemId[];
}

export const GARDEN_MIN_GROW_SEC = 25 * 60; // 25 minutes
export const GARDEN_MAX_GROW_SEC = 3 * 60 * 60; // 3 hours
export const GARDEN_RARE_CHANCE = 0.06;
export const GARDEN_NORMAL_REWARD = 1;
export const GARDEN_RARE_REWARD = 3;
export const INITIAL_READY_COUNT = 5;

export const GARDEN_CROPS: Record<GardenCropType, GardenCropMeta> = {
  small_apple: {
    id: 'small_apple',
    name: '树下小苹果',
    rareName: '蜜光小金果',
  },
  dew_leaf: {
    id: 'dew_leaf',
    name: '嫩露叶',
    rareName: '晨露金叶',
  },
  strawberry: {
    id: 'strawberry',
    name: '山坡草莓',
    rareName: '满露甜莓',
  },
  raspberry: {
    id: 'raspberry',
    name: '红覆盆子',
    rareName: '晨露覆盆子',
  },
  blackcurrant: {
    id: 'blackcurrant',
    name: '黑加仑',
    rareName: '霜露黑加仑',
  },
};

/**
 * 14 perspective-calibrated anchor slots measured directly against the 5% grid of
 * `bg-yard-hill.webp` (1248x832, exact 3:2 matching the 200%-wide stage panorama).
 * Coordinates represent the root/base contact point of each plant on the soil ridge.
 */
export const GARDEN_SLOT_ANCHORS: readonly GardenSlotAnchor[] = [
  // Left tilled soil bed — back row (4 parallel ridges, slightly smaller for depth)
  { id: 'left-bed-1', xPct: 9.8, yPct: 61.2, sizePct: 4.3, allowedCrops: ['strawberry', 'dew_leaf'], tiltDeg: -3 },
  { id: 'left-bed-2', xPct: 14.8, yPct: 60.0, sizePct: 4.3, allowedCrops: ['dew_leaf', 'strawberry'], tiltDeg: 2 },
  { id: 'left-bed-3', xPct: 21.5, yPct: 61.6, sizePct: 4.4, allowedCrops: ['raspberry', 'dew_leaf'], tiltDeg: -2 },
  { id: 'left-bed-4', xPct: 28.5, yPct: 62.8, sizePct: 4.4, allowedCrops: ['blackcurrant', 'raspberry'], tiltDeg: 3 },

  // Left tilled soil bed — front row (4 parallel ridges, slightly larger in foreground)
  { id: 'left-bed-5', xPct: 12.8, yPct: 64.0, sizePct: 4.9, allowedCrops: ['strawberry', 'raspberry'], tiltDeg: -2 },
  { id: 'left-bed-6', xPct: 19.2, yPct: 65.2, sizePct: 4.9, allowedCrops: ['dew_leaf', 'strawberry'], tiltDeg: 3 },
  { id: 'left-bed-7', xPct: 26.2, yPct: 66.3, sizePct: 5.0, allowedCrops: ['raspberry', 'blackcurrant'], tiltDeg: -3 },
  { id: 'left-bed-8', xPct: 32.8, yPct: 66.8, sizePct: 4.9, allowedCrops: ['blackcurrant', 'dew_leaf'], tiltDeg: 2 },

  // Right tilled soil bed — back & front rows (inside right timber-edged garden bed)
  { id: 'right-bed-1', xPct: 71.8, yPct: 60.5, sizePct: 4.2, allowedCrops: ['dew_leaf', 'strawberry'], tiltDeg: -2 },
  { id: 'right-bed-2', xPct: 79.5, yPct: 59.2, sizePct: 4.1, allowedCrops: ['strawberry', 'dew_leaf'], tiltDeg: 3 },
  { id: 'right-bed-3', xPct: 75.0, yPct: 62.8, sizePct: 4.6, allowedCrops: ['raspberry', 'dew_leaf'], tiltDeg: -2 },
  { id: 'right-bed-4', xPct: 83.2, yPct: 61.4, sizePct: 4.5, allowedCrops: ['blackcurrant', 'strawberry'], tiltDeg: 2 },

  // Sunny grassy slope directly under the hilltop apple tree
  { id: 'tree-drop-1', xPct: 34.5, yPct: 24.4, sizePct: 4.2, allowedCrops: ['small_apple'], tiltDeg: -4 },
  { id: 'tree-drop-2', xPct: 44.0, yPct: 27.0, sizePct: 4.2, allowedCrops: ['small_apple'], tiltDeg: 5 },
];

export const SHOP_ITEMS: readonly ShopItemDefinition[] = [
  {
    id: 'baked_apple_chips',
    name: '烤苹果片',
    kind: 'consumable',
    price: 8,
    description: '微暖带一点果香，递给小蛇嚼着解解闷。',
    feedReaction: '小蛇把烤苹果片卷在身侧慢慢咬了一口，尾巴尖轻晃了一下。',
    caveCarry: { eligible: true, role: 'snack', tag: 'warm_fruit' },
  },
  {
    id: 'honey_pine_nuts',
    name: '蜂蜜松仁',
    kind: 'consumable',
    price: 14,
    description: '林间松子裹着一点山花蜜，安静的甜味。',
    feedReaction: '小蛇凑近嗅了嗅蜂蜜松仁，眯起豆豆眼把甜味收进心里。',
    caveCarry: { eligible: true, role: 'snack', tag: 'sweet_nut' },
  },
  {
    id: 'chamomile_tea',
    name: '洋甘菊温茶',
    kind: 'consumable',
    price: 20,
    description: '一小盏不烫口的草本温茶，陪着发一会儿呆。',
    feedReaction: '小蛇围着温热的茶盏盘成一圈，整间屋子都静了下来。',
    caveCarry: { eligible: true, role: 'snack', tag: 'calm_brew' },
  },
  {
    id: 'warm_lantern',
    name: '暖光小提灯',
    kind: 'durable',
    price: 40,
    description: '一盏低亮度的暖黄手提灯，可摆在洞屋石台旁。',
    anchor: { scene: 'attic', xPct: 76.5, yPct: 49.5, label: '洞屋石台旁' },
    caveCarry: { eligible: true, role: 'gear', tag: 'light' },
  },
  {
    id: 'woven_basket',
    name: '编织小背篓',
    kind: 'durable',
    price: 65,
    description: '细藤手编的小背篓，可摆在小院圆门石阶边。',
    anchor: { scene: 'yard', xPct: 41.2, yPct: 55.0, label: '小院门边石阶' },
    caveCarry: { eligible: true, role: 'gear', tag: 'carry' },
  },
  {
    id: 'terracotta_succulent',
    name: '粗陶小多肉',
    kind: 'durable',
    price: 85,
    description: '一只耐旱的陶盆小多肉，可摆在洞屋地毯角。',
    anchor: { scene: 'attic', xPct: 16.5, yPct: 68.5, label: '洞屋地毯角' },
    caveCarry: { eligible: false, role: 'gear', tag: 'decor' },
  },
];

const SHOP_ITEM_MAP = new Map<ShopItemId, ShopItemDefinition>(
  SHOP_ITEMS.map((item) => [item.id, item]),
);

const VALID_CROP_TYPES = new Set<GardenCropType>(Object.keys(GARDEN_CROPS) as GardenCropType[]);
const VALID_SHOP_ITEM_IDS = new Set<ShopItemId>(SHOP_ITEMS.map((item) => item.id));

export function getShopItem(id: ShopItemId): ShopItemDefinition {
  const found = SHOP_ITEM_MAP.get(id);
  if (!found) {
    throw new Error(`Unknown shop item: ${id}`);
  }
  return found;
}

export function isShopItemId(value: unknown): value is ShopItemId {
  return typeof value === 'string' && VALID_SHOP_ITEM_IDS.has(value as ShopItemId);
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 0.999999;
  return value;
}

function randomGrowDurationSec(rng: () => number): number {
  const span = GARDEN_MAX_GROW_SEC - GARDEN_MIN_GROW_SEC;
  return Math.round(GARDEN_MIN_GROW_SEC + clampUnit(rng()) * span);
}

function pickCropForAnchor(anchor: GardenSlotAnchor, rng: () => number): GardenCropType {
  const list = anchor.allowedCrops;
  const idx = Math.floor(clampUnit(rng()) * list.length);
  return list[idx] ?? 'dew_leaf';
}

function rollRarity(rng: () => number): GardenCropRarity {
  return clampUnit(rng()) < GARDEN_RARE_CHANCE ? 'rare' : 'normal';
}

/**
 * Computes the current visible growth stage of a slot from elapsed real time.
 * Always returns one of 4 botanical stages so soil beds look naturally alive.
 */
export function getSlotGrowthStage(slot: GardenSlotState, nowMs: number = Date.now()): GardenGrowthStage {
  if (slot.status === 'ready') return 'ready';
  const durationMs = Math.max(1, slot.growDurationSec * 1000);
  const progress = Math.max(0, (nowMs - slot.harvestedAt) / durationMs);
  if (progress >= 1) return 'ready';
  if (progress >= 0.7) return 'unripe';
  if (progress >= 0.35) return 'leafy';
  return 'sprout';
}

export function createInitialGardenState(
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
): GardenState {
  // Starter layout: 5 ready (all 5 crop looks across left bed, right bed & tree slope)
  // plus staggered unripe / leafy / sprout slots so the garden looks organically alive on day 1.
  const starterReadyBySlot: Record<string, GardenCropType> = {
    'left-bed-5': 'strawberry',
    'left-bed-6': 'dew_leaf',
    'left-bed-7': 'raspberry',
    'right-bed-4': 'blackcurrant',
    'tree-drop-1': 'small_apple',
  };

  const starterProgressBySlot: Record<string, number> = {
    'left-bed-1': 0.78, // unripe
    'left-bed-3': 0.82, // unripe
    'right-bed-2': 0.75, // unripe
    'left-bed-2': 0.48, // leafy
    'left-bed-8': 0.52, // leafy
    'right-bed-3': 0.44, // leafy
    'left-bed-4': 0.14, // sprout
    'right-bed-1': 0.18, // sprout
    'tree-drop-2': 0.22, // sprout
  };

  const slots: GardenSlotState[] = GARDEN_SLOT_ANCHORS.map((anchor) => {
    const durationSec = randomGrowDurationSec(rng);
    const starterCrop = starterReadyBySlot[anchor.id];
    if (starterCrop) {
      return {
        slotId: anchor.id,
        status: 'ready',
        cropType: starterCrop,
        rarity: 'normal',
        harvestedAt: nowMs - GARDEN_MAX_GROW_SEC * 1000,
        growDurationSec: durationSec,
      };
    }
    const progress = starterProgressBySlot[anchor.id] ?? 0.15;
    return {
      slotId: anchor.id,
      status: 'growing',
      cropType: pickCropForAnchor(anchor, rng),
      rarity: 'normal',
      harvestedAt: nowMs - Math.round(durationSec * 1000 * progress),
      growDurationSec: durationSec,
    };
  });

  return {
    dewLeaves: 0,
    totalHarvested: 0,
    slots,
  };
}

export function createInitialShopState(): ShopState {
  return {
    consumables: {},
    ownedDurables: [],
    placedDurables: [],
  };
}

/**
 * Pure offline time-delta settlement (inspired by Travel Frog's per-slot CloverFarm).
 * No progress bars, no withering; ready crops simply wait quietly.
 */
export function settleGardenGrowth(
  garden: GardenState,
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
): GardenState {
  let changed = false;
  const nextSlots = garden.slots.map((slot) => {
    if (slot.status === 'ready') return slot;
    const elapsedMs = nowMs - slot.harvestedAt;
    if (elapsedMs < slot.growDurationSec * 1000) return slot;

    changed = true;
    return {
      ...slot,
      status: 'ready' as const,
      rarity: rollRarity(rng),
    };
  });

  return changed ? { ...garden, slots: nextSlots } : garden;
}

/**
 * Gently ripens 1-2 growing slots when the user logs a journal entry or calm_dew breathwork,
 * and subtly advances one other growing slot by one botanical stage.
 */
export function nudgeGardenByEntry(
  garden: GardenState,
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
): GardenState {
  const settled = settleGardenGrowth(garden, nowMs, rng);
  const growingIndices: number[] = [];
  settled.slots.forEach((slot, index) => {
    if (slot.status === 'growing') growingIndices.push(index);
  });
  if (growingIndices.length === 0) return settled;

  const targetCount = Math.min(growingIndices.length, clampUnit(rng()) < 0.5 ? 1 : 2);
  const pickedReady = new Set<number>();
  const pool = [...growingIndices];
  for (let i = 0; i < targetCount; i += 1) {
    const pickPos = Math.floor(clampUnit(rng()) * pool.length);
    const [slotIndex] = pool.splice(pickPos, 1);
    if (slotIndex !== undefined) pickedReady.add(slotIndex);
  }

  // Also gently advance 1 remaining growing slot by ~35% (one visible growth stage)
  const boostIndex = pool.length > 0 ? pool[Math.floor(clampUnit(rng()) * pool.length)] : undefined;

  const nextSlots = settled.slots.map((slot, index) => {
    if (pickedReady.has(index)) {
      return {
        ...slot,
        status: 'ready' as const,
        rarity: rollRarity(rng),
      };
    }
    if (index === boostIndex) {
      const boostMs = Math.round(slot.growDurationSec * 1000 * 0.36);
      const nextHarvestedAt = slot.harvestedAt - boostMs;
      const nowReady = nowMs - nextHarvestedAt >= slot.growDurationSec * 1000;
      return {
        ...slot,
        harvestedAt: nextHarvestedAt,
        status: nowReady ? ('ready' as const) : ('growing' as const),
        rarity: nowReady ? rollRarity(rng) : 'normal',
      };
    }
    return slot;
  });

  return { ...settled, slots: nextSlots };
}

export function harvestGardenSlot(
  garden: GardenState,
  slotId: string,
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
): { nextGarden: GardenState; harvested: HarvestResult | null } {
  const index = garden.slots.findIndex((s) => s.slotId === slotId);
  if (index === -1) return { nextGarden: garden, harvested: null };

  const target = garden.slots[index];
  if (target.status !== 'ready') return { nextGarden: garden, harvested: null };

  const reward = target.rarity === 'rare' ? GARDEN_RARE_REWARD : GARDEN_NORMAL_REWARD;
  const meta = GARDEN_CROPS[target.cropType];
  const reaction =
    target.rarity === 'rare'
      ? `采到一颗难得的${meta.rareName}，小蛇凑过来轻蹭了一下你的指尖（+${reward} 露叶）。`
      : `收下一颗${meta.name}（+${reward} 露叶）。`;

  const anchor = GARDEN_SLOT_ANCHORS.find((a) => a.id === target.slotId);
  const nextSlots = garden.slots.map((slot, idx) =>
    idx === index
      ? {
          slotId: slot.slotId,
          status: 'growing' as const,
          cropType: anchor ? pickCropForAnchor(anchor, rng) : slot.cropType,
          rarity: 'normal' as const,
          harvestedAt: nowMs,
          growDurationSec: randomGrowDurationSec(rng),
        }
      : slot,
  );

  return {
    nextGarden: {
      dewLeaves: garden.dewLeaves + reward,
      totalHarvested: garden.totalHarvested + 1,
      slots: nextSlots,
    },
    harvested: {
      slotId,
      cropType: target.cropType,
      rarity: target.rarity,
      reward,
      reaction,
    },
  };
}

export function buyShopItem(
  garden: GardenState,
  shop: ShopState,
  itemId: ShopItemId,
): { ok: boolean; reason?: 'insufficient_leaves' | 'already_owned'; nextGarden: GardenState; nextShop: ShopState } {
  const item = getShopItem(itemId);
  if (item.kind === 'durable' && shop.ownedDurables.includes(itemId)) {
    return { ok: false, reason: 'already_owned', nextGarden: garden, nextShop: shop };
  }
  if (garden.dewLeaves < item.price) {
    return { ok: false, reason: 'insufficient_leaves', nextGarden: garden, nextShop: shop };
  }

  const nextGarden: GardenState = {
    ...garden,
    dewLeaves: garden.dewLeaves - item.price,
  };

  if (item.kind === 'durable') {
    const nextOwned = [...shop.ownedDurables, itemId];
    const nextPlaced = shop.placedDurables.includes(itemId)
      ? shop.placedDurables
      : [...shop.placedDurables, itemId];
    return {
      ok: true,
      nextGarden,
      nextShop: {
        ...shop,
        ownedDurables: nextOwned,
        placedDurables: nextPlaced,
      },
    };
  }

  const currentCount = shop.consumables[itemId] ?? 0;
  return {
    ok: true,
    nextGarden,
    nextShop: {
      ...shop,
      consumables: {
        ...shop.consumables,
        [itemId]: Math.min(99, currentCount + 1),
      },
    },
  };
}

export function feedSnakeSnack(
  shop: ShopState,
  itemId: ShopItemId,
): { ok: boolean; reaction?: string; nextShop: ShopState } {
  const item = getShopItem(itemId);
  if (item.kind !== 'consumable') return { ok: false, nextShop: shop };

  const currentCount = shop.consumables[itemId] ?? 0;
  if (currentCount <= 0) return { ok: false, nextShop: shop };

  const nextCount = currentCount - 1;
  const nextConsumables = { ...shop.consumables };
  if (nextCount <= 0) {
    delete nextConsumables[itemId];
  } else {
    nextConsumables[itemId] = nextCount;
  }

  return {
    ok: true,
    reaction: item.feedReaction ?? `小蛇安静地收下了${item.name}。`,
    nextShop: {
      ...shop,
      consumables: nextConsumables,
    },
  };
}

export function togglePlaceDurable(shop: ShopState, itemId: ShopItemId): ShopState {
  const item = getShopItem(itemId);
  if (item.kind !== 'durable' || !shop.ownedDurables.includes(itemId)) return shop;

  const isPlaced = shop.placedDurables.includes(itemId);
  return {
    ...shop,
    placedDurables: isPlaced
      ? shop.placedDurables.filter((id) => id !== itemId)
      : [...shop.placedDurables, itemId],
  };
}

export function reconcileGardenState(raw: unknown, nowMs: number = Date.now()): GardenState {
  if (!raw || typeof raw !== 'object') {
    return createInitialGardenState(nowMs);
  }
  const candidate = raw as Partial<GardenState>;
  const dewLeaves =
    typeof candidate.dewLeaves === 'number' && Number.isFinite(candidate.dewLeaves) && candidate.dewLeaves >= 0
      ? Math.floor(candidate.dewLeaves)
      : 0;
  const totalHarvested =
    typeof candidate.totalHarvested === 'number' &&
    Number.isFinite(candidate.totalHarvested) &&
    candidate.totalHarvested >= 0
      ? Math.floor(candidate.totalHarvested)
      : 0;

  const byId = new Map<string, GardenSlotState>();
  if (Array.isArray(candidate.slots)) {
    for (const slot of candidate.slots) {
      if (!slot || typeof slot !== 'object' || typeof slot.slotId !== 'string') continue;
      if (slot.status !== 'growing' && slot.status !== 'ready') continue;
      if (!VALID_CROP_TYPES.has(slot.cropType)) continue;
      const rarity: GardenCropRarity = slot.rarity === 'rare' ? 'rare' : 'normal';
      const harvestedAt =
        typeof slot.harvestedAt === 'number' && Number.isFinite(slot.harvestedAt)
          ? slot.harvestedAt
          : nowMs;
      const growDurationSec =
        typeof slot.growDurationSec === 'number' &&
        Number.isFinite(slot.growDurationSec) &&
        slot.growDurationSec >= GARDEN_MIN_GROW_SEC &&
        slot.growDurationSec <= GARDEN_MAX_GROW_SEC
          ? Math.round(slot.growDurationSec)
          : GARDEN_MIN_GROW_SEC;
      byId.set(slot.slotId, {
        slotId: slot.slotId,
        status: slot.status,
        cropType: slot.cropType,
        rarity,
        harvestedAt,
        growDurationSec,
      });
    }
  }

  const fallback = createInitialGardenState(nowMs);
  const slots = fallback.slots.map((defaultSlot) => byId.get(defaultSlot.slotId) ?? defaultSlot);
  return settleGardenGrowth({ dewLeaves, totalHarvested, slots }, nowMs);
}

export function reconcileShopState(raw: unknown): ShopState {
  if (!raw || typeof raw !== 'object') return createInitialShopState();
  const candidate = raw as Partial<ShopState>;

  const consumables: Partial<Record<ShopItemId, number>> = {};
  if (candidate.consumables && typeof candidate.consumables === 'object') {
    for (const [key, val] of Object.entries(candidate.consumables)) {
      if (!isShopItemId(key)) continue;
      const item = getShopItem(key);
      if (item.kind !== 'consumable') continue;
      if (typeof val === 'number' && Number.isFinite(val) && val >= 1) {
        consumables[key] = Math.min(99, Math.floor(val));
      }
    }
  }

  const ownedDurables = Array.isArray(candidate.ownedDurables)
    ? [
        ...new Set(
          candidate.ownedDurables.filter(
            (id): id is ShopItemId => isShopItemId(id) && getShopItem(id).kind === 'durable',
          ),
        ),
      ]
    : [];

  const placedDurables = Array.isArray(candidate.placedDurables)
    ? [
        ...new Set(
          candidate.placedDurables.filter(
            (id): id is ShopItemId => isShopItemId(id) && ownedDurables.includes(id),
          ),
        ),
      ]
    : [];

  return { consumables, ownedDurables, placedDurables };
}
