import { APPLE_RULES, applySelfCareEvent, createAppleTree, harvestApple, migrateAppleTree, readAppleTree, settleAppleTree, type AppleTree } from './appleTree';
import type { DlcSceneId, EmotionFruitType } from '../types/domain';

export type GardenCropType =
  | 'luminous_fern'
  | 'rain_orchid'
  | 'evening_primrose'
  | 'strawberry'
  | 'raspberry'
  | 'blackcurrant';

export type GardenCropRarity = 'normal' | 'rare';

/**
 * 4 visible natural-growth stages (inspired by Travel Frog's time-elapsed growth without progress bars):
 * resting (0-35%) -> budding (35-70%) -> unripe (70-100%) -> ripe (100%, harvestable)
 */
export type GardenGrowthStage = 'resting' | 'budding' | 'unripe' | 'ripe';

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
  cropType: GardenCropType;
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
  appleTree: AppleTree;
  lastPurchase?: { itemId: ShopItemId; at: number };
  dewLeaves: number;
  totalHarvested: number;
  slots: GardenSlotState[];
}

export interface HarvestResult {
  slotId: string;
  cropType: GardenCropType | 'apple';
  fruitType?: EmotionFruitType;
  rarity: GardenCropRarity;
  reward: number;
  reaction: string;
}

export type ShopItemKind = 'consumable' | 'durable';

export type ShopItemId =
  | 'rain_osmanthus_cake'
  | 'glass_wind_chime'
  | 'moss_terrarium'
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
  scene: 'attic' | 'yard' | DlcSceneId;
  xPct: number;
  yPct: number;
  label: string;
}

export interface ShopItemDefinition {
  id: ShopItemId;
  name: string;
  kind: ShopItemKind;
  requiresScene?: DlcSceneId;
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
export const INITIAL_READY_COUNT = APPLE_RULES.initial;

export const GARDEN_CROPS: Record<GardenCropType, GardenCropMeta> = {
  luminous_fern: { id: 'luminous_fern', name: '夜光蕨', rareName: '星辉夜光蕨' },
  rain_orchid: { id: 'rain_orchid', name: '雨露兰', rareName: '水晶雨露兰' },
  evening_primrose: { id: 'evening_primrose', name: '月见草', rareName: '银月见草' },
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

// Root coordinates on the 1248 × 832 panorama. Each perennial keeps its bed and species.
export const GARDEN_SLOT_ANCHORS: readonly GardenSlotAnchor[] = [
  // Outer beds leave room for the woody crowns.
  { id: 'left-bed-1', xPct: 6.8, yPct: 61.4, sizePct: 7.8, cropType: 'blackcurrant' },
  { id: 'right-bed-2', xPct: 86.1, yPct: 59.2, sizePct: 7.3, cropType: 'blackcurrant' },
  // Canes on the back ridges.
  { id: 'left-bed-3', xPct: 17.1, yPct: 60.9, sizePct: 7.2, cropType: 'raspberry' },
  { id: 'left-bed-4', xPct: 29.0, yPct: 63.3, sizePct: 7.5, cropType: 'raspberry' },
  { id: 'right-bed-1', xPct: 76.0, yPct: 60.4, sizePct: 6.9, cropType: 'raspberry' },
  // Low runners just inside the front timber edges.
  { id: 'left-bed-5', xPct: 11.9, yPct: 65.1, sizePct: 6.4, cropType: 'strawberry' },
  { id: 'left-bed-7', xPct: 23.1, yPct: 67.1, sizePct: 6.8, cropType: 'strawberry' },
  { id: 'right-bed-3', xPct: 71.6, yPct: 64.5, sizePct: 6.4, cropType: 'strawberry' },
  { id: 'right-bed-4', xPct: 80.6, yPct: 62.9, sizePct: 6.1, cropType: 'strawberry' },
];

export const GREENHOUSE_SLOT_ANCHORS: readonly GardenSlotAnchor[] = [
  { id: 'window-fern', xPct: 31.5, yPct: 54, sizePct: 8, cropType: 'luminous_fern' },
  { id: 'shelf-orchid', xPct: 64.5, yPct: 57, sizePct: 9, cropType: 'rain_orchid' },
  { id: 'shelf-primrose', xPct: 82.5, yPct: 60.5, sizePct: 8, cropType: 'evening_primrose' },
];

const allAnchors = [...GARDEN_SLOT_ANCHORS, ...GREENHOUSE_SLOT_ANCHORS];
export function isGreenhouseSlot(id: string) {
  return GREENHOUSE_SLOT_ANCHORS.some(anchor => anchor.id === id);
}

export const SHOP_ITEMS: readonly ShopItemDefinition[] = [
  {
    id: 'rain_osmanthus_cake', name: '雨夜桂花糕', kind: 'consumable', price: 16,
    requiresScene: 'greenhouse', description: '软糯的小方糕，糕面撒着金桂。',
    feedReaction: '小蛇咬下一角桂花糕，鼻尖还沾着一朵小金花。',
    caveCarry: { eligible: true, role: 'snack', tag: 'floral_cake' },
  },
  {
    id: 'glass_wind_chime', name: '琉璃风铃', kind: 'durable', price: 48,
    requiresScene: 'greenhouse', description: '挂在窗梁下的青玻璃铃，映着雨夜灯火。',
    anchor: { scene: 'greenhouse', xPct: 74, yPct: 34, label: '温室窗梁' },
    caveCarry: { eligible: false, role: 'gear', tag: 'decor' },
  },
  {
    id: 'moss_terrarium', name: '微光苔藓生态瓶', kind: 'durable', price: 68,
    requiresScene: 'greenhouse', description: '一小片湿润的苔地，藏在透光的瓶肚里。',
    anchor: { scene: 'greenhouse', xPct: 70, yPct: 67, label: '温室花架下层' },
    caveCarry: { eligible: false, role: 'gear', tag: 'decor' },
  },
  {
    id: 'baked_apple_chips',
    name: '烤苹果片',
    kind: 'consumable',
    price: 5,
    description: '微暖带一点果香，递给小蛇嚼着解解闷。',
    feedReaction: '小蛇把烤苹果片卷在身侧慢慢咬了一口，尾巴尖轻晃了一下。',
    caveCarry: { eligible: true, role: 'snack', tag: 'warm_fruit' },
  },
  {
    id: 'honey_pine_nuts',
    name: '蜂蜜松仁',
    kind: 'consumable',
    price: 10,
    description: '林间松子裹着一点山花蜜，安静的甜味。',
    feedReaction: '小蛇凑近嗅了嗅蜂蜜松仁，眯起豆豆眼把甜味收进心里。',
    caveCarry: { eligible: true, role: 'snack', tag: 'sweet_nut' },
  },
  {
    id: 'chamomile_tea',
    name: '洋甘菊温茶',
    kind: 'consumable',
    price: 15,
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
    price: 60,
    description: '细藤手编的小背篓，可摆在小院圆门石阶边。',
    anchor: { scene: 'yard', xPct: 41.2, yPct: 55.0, label: '小院门边石阶' },
    caveCarry: { eligible: true, role: 'gear', tag: 'carry' },
  },
  {
    id: 'terracotta_succulent',
    name: '粗陶小多肉',
    kind: 'durable',
    price: 80,
    description: '一只耐旱的陶盆小多肉，可摆在洞屋地毯角。',
    anchor: { scene: 'attic', xPct: 16.5, yPct: 68.5, label: '洞屋地毯角' },
    caveCarry: { eligible: false, role: 'gear', tag: 'decor' },
  },
];

const SHOP_ITEM_MAP = new Map<ShopItemId, ShopItemDefinition>(
  SHOP_ITEMS.map((item) => [item.id, item]),
);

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

function rollRarity(slotId: string, rng: () => number): GardenCropRarity {
  return clampUnit(rng()) < GARDEN_RARE_CHANCE * (isGreenhouseSlot(slotId) ? 2 : 1) ? 'rare' : 'normal';
}

/**
 * Computes the current visible growth stage of a slot from elapsed real time.
 * Always returns one of 4 botanical stages so soil beds look naturally alive.
 */
export function getSlotGrowthStage(slot: GardenSlotState, nowMs: number = Date.now()): GardenGrowthStage {
  if (slot.status === 'ready') return 'ripe';
  const durationMs = Math.max(1, slot.growDurationSec * 1000);
  const progress = Math.max(0, (nowMs - slot.harvestedAt) / durationMs);
  if (progress >= 1) return 'ripe';
  if (progress >= 0.7) return 'unripe';
  if (progress >= 0.35) return 'budding';
  return 'resting';
}

export function createInitialGardenState(
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
): GardenState {
  const starterProgress: Record<string, number> = {
    'left-bed-3': 1, 'right-bed-2': 1, 'left-bed-5': 1, 'left-bed-7': 1, 'right-bed-4': 1,
    'left-bed-1': 0.78, 'right-bed-3': 0.44, 'left-bed-4': 0.14, 'right-bed-1': 0.18,
    'shelf-orchid': 0.75, 'window-fern': 0.56,
  };
  const slots: GardenSlotState[] = allAnchors.map((anchor) => {
    const durationSec = randomGrowDurationSec(rng);
    const progress = starterProgress[anchor.id] ?? 0.15;
    return {
      slotId: anchor.id,
      status: progress === 1 ? 'ready' : 'growing',
      cropType: anchor.cropType,
      rarity: 'normal',
      harvestedAt: nowMs - Math.round(durationSec * 1000 * progress),
      growDurationSec: durationSec,
    };
  });

  return {
    appleTree: createAppleTree(nowMs),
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
  includeLegacyBeds = true,
): GardenState {
  const appleTree = settleAppleTree(garden.appleTree, nowMs);
  let changed = appleTree !== garden.appleTree;
  const nextSlots = garden.slots.map((slot) => {
    if (slot.status === 'ready' || (!includeLegacyBeds && !isGreenhouseSlot(slot.slotId))) return slot;
    const elapsedMs = nowMs - slot.harvestedAt;
    if (elapsedMs < slot.growDurationSec * 1000) return slot;

    changed = true;
    return {
      ...slot,
      status: 'ready' as const,
      rarity: rollRarity(slot.slotId, rng),
    };
  });

  return changed ? { ...garden, appleTree, slots: nextSlots } : garden;
}

/**
 * Gently ripens 1-2 growing slots when the user logs a journal entry or calm_dew breathwork,
 * and subtly advances one other growing slot by one botanical stage.
 */
export function nudgeGardenByEntry(
  garden: GardenState,
  nowMs: number = Date.now(),
  rng: () => number = Math.random,
  includeGreenhouse = false,
): GardenState {
  const settled = settleGardenGrowth(garden, nowMs, rng);
  const growingIndices: number[] = [];
  settled.slots.forEach((slot, index) => {
    if (slot.status === 'growing' && (includeGreenhouse || !isGreenhouseSlot(slot.slotId))) growingIndices.push(index);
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
        rarity: rollRarity(slot.slotId, rng),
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
        rarity: nowReady ? rollRarity(slot.slotId, rng) : 'normal',
      };
    }
    return slot;
  });

  return { ...settled, slots: nextSlots };
}

/** The nine historic beds are retained only for older builds. Never advance
 * or pay them out in a live single-tree world. */
export function settleWorldGrowth(garden: GardenState, now: number, rng = Math.random): GardenState {
  return settleGardenGrowth(garden, now, rng, false);
}

export function applyJournalGrowth(garden: GardenState, now: number,
  event: { entryId: string; fruitType: EmotionFruitType; practiceId?: string },
  ownsGreenhouse: boolean, rng = Math.random) {
  const current = settleWorldGrowth(garden, now, rng);
  const care = applySelfCareEvent(current.appleTree, now, event);
  let slots = current.slots;
  if (ownsGreenhouse) {
    const pots = nudgeGardenByEntry({ ...current, slots: slots.filter(s => isGreenhouseSlot(s.slotId)) }, now, rng, true);
    slots = slots.map(slot => pots.slots.find(p => p.slotId === slot.slotId) ?? slot);
  }
  return { garden: { ...current, slots, appleTree: care.tree }, appleGrew: care.result === 'grew' };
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

  const reward = (target.rarity === 'rare' ? GARDEN_RARE_REWARD : GARDEN_NORMAL_REWARD) * (isGreenhouseSlot(slotId) ? 2 : 1);
  const meta = GARDEN_CROPS[target.cropType];
  const reaction =
    target.rarity === 'rare'
      ? `采到一颗难得的${meta.rareName}，小蛇凑过来轻蹭了一下你的指尖（+${reward} 鳞光）。`
      : `收下一颗${meta.name}（+${reward} 鳞光）。`;

  const nextSlots = garden.slots.map((slot, idx) =>
    idx === index
      ? {
          slotId: slot.slotId,
          status: 'growing' as const,
          cropType: slot.cropType,
          rarity: 'normal' as const,
          harvestedAt: nowMs,
          growDurationSec: randomGrowDurationSec(rng),
        }
      : slot,
  );

  return {
    nextGarden: {
      ...garden,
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

/** Only greenhouse roots and current apple identities can pay out in the live store.
 * Legacy outdoor slots remain readable by the previous client for rollback. */
export function harvestWorldItem(garden: GardenState, id: string, now: number, ownsGreenhouse: boolean):
  { nextGarden: GardenState; harvested: HarvestResult | null } {
  const settled = settleWorldGrowth(garden, now);
  if (ownsGreenhouse && isGreenhouseSlot(id)) return harvestGardenSlot(settled, id, now);
  const { tree, picked } = harvestApple(settled.appleTree, id, now);
  if (!picked) return { nextGarden: settled, harvested: null };
  const reward = APPLE_RULES.reward;
  return {
    nextGarden: { ...settled, appleTree: tree, dewLeaves: settled.dewLeaves + reward,
      totalHarvested: settled.totalHarvested + 1 },
    harvested: { slotId: id, cropType: 'apple', fruitType: picked.fruitType, rarity: 'normal', reward,
      reaction: '小蛇收下了苹果，送你一枚鳞光。' },
  };
}

export function buyShopItem(
  garden: GardenState,
  shop: ShopState,
  itemId: ShopItemId,
  unlockedScenes: readonly DlcSceneId[] = [],
  now = Date.now(),
): { ok: boolean; reason?: 'insufficient_leaves' | 'already_owned' | 'scene_locked'; nextGarden: GardenState; nextShop: ShopState } {
  const item = getShopItem(itemId);
  if (item.requiresScene && !unlockedScenes.includes(item.requiresScene)) {
    return { ok: false, reason: 'scene_locked', nextGarden: garden, nextShop: shop };
  }
  if (item.kind === 'durable' && shop.ownedDurables.includes(itemId)) {
    return { ok: false, reason: 'already_owned', nextGarden: garden, nextShop: shop };
  }
  const last = garden.lastPurchase;
  if ((item.kind === 'consumable' && (shop.consumables[itemId] ?? 0) >= 99) ||
    (last?.itemId === itemId && Math.abs(now - last.at) < 450)) {
    return { ok: false, nextGarden: garden, nextShop: shop };
  }
  if (garden.dewLeaves < item.price) {
    return { ok: false, reason: 'insufficient_leaves', nextGarden: garden, nextShop: shop };
  }

  const nextGarden: GardenState = {
    ...garden,
    dewLeaves: garden.dewLeaves - item.price,
    lastPurchase: { itemId, at: now },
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
      const anchor = allAnchors.find(item => item.id === slot.slotId);
      if (!anchor) continue;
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
        cropType: anchor.cropType,
        rarity,
        harvestedAt,
        growDurationSec,
      });
    }
  }

  const fallback = createInitialGardenState(nowMs);
  const slots = fallback.slots.map((defaultSlot) => byId.get(defaultSlot.slotId) ?? defaultSlot);
  // Scene entry and the store timer settle offline growth after migration.
  const beds = [...byId.values()].filter(s => !isGreenhouseSlot(s.slotId));
  const appleTree = candidate.appleTree === undefined
    ? migrateAppleTree(beds, nowMs)
    : readAppleTree(candidate.appleTree);
  const last = candidate.lastPurchase;
  return { dewLeaves, totalHarvested, slots, appleTree,
    ...(last && isShopItemId(last.itemId) && Number.isSafeInteger(last.at) && { lastPurchase: last }) };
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
