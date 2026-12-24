import type { EmotionFruitType } from '../types/domain';
import { isEmotionFruit } from './companionValidation';
import { FRUIT_ORDER } from './molt';

export const APPLE_RULES = {
  capacity: 12, initial: 5, intervalMs: 2 * 60 * 60 * 1000, reward: 1,
} as const;

export interface Apple {
  id: string;
  spot: number;
  fruitType: EmotionFruitType;
  // Only an opaque reference while the journal entry and the fruit both exist.
  entryId?: string;
}
export interface AppleTree {
  apples: Apple[];
  nextSerial: number;
  cycleStart: number;
  // Practice callbacks and an optional "save" may arrive in either order.
  // No journal text, breath counts, durations, mood, or practice timestamps.
  practices: { id: string; appleId?: string }[];
}

function naturalColor(serial: number) {
  return FRUIT_ORDER[(serial - 1) % FRUIT_ORDER.length];
}

function ripen(tree: AppleTree, fruitType: EmotionFruitType, entryId?: string): AppleTree {
  if (tree.apples.length >= APPLE_RULES.capacity) return tree;
  const occupied = new Set(tree.apples.map(a => a.spot));
  let spot = 0;
  while (occupied.has(spot)) spot++;
  const apple = { spot, id: 'apple-' + tree.nextSerial, fruitType, ...(entryId && { entryId }) };
  return { ...tree, apples: [...tree.apples, apple], nextSerial: tree.nextSerial + 1 };
}

export function createAppleTree(now: number, count: number = APPLE_RULES.initial): AppleTree {
  let tree: AppleTree = { cycleStart: now, nextSerial: 1, apples: [], practices: [] };
  for (let i = 0; i < Math.min(count, APPLE_RULES.capacity); i++) {
    tree = ripen(tree, naturalColor(tree.nextSerial));
  }
  return tree;
}

export function migrateAppleTree(
  beds: readonly { status: string; harvestedAt: number; growDurationSec: number }[],
  now: number,
): AppleTree {
  if (!beds.length) return createAppleTree(now);
  let count = 0;
  let progress = 0;
  for (const bed of beds) {
    const fraction = (now - bed.harvestedAt) / (1000 * bed.growDurationSec);
    if (bed.status === 'ready' || fraction >= 1) count++;
    else progress = Math.max(progress, fraction);
  }
  // The new tree has one clock. Keep the most advanced unfinished cycle.
  return createAppleTree(now - Math.floor(progress * APPLE_RULES.intervalMs), count);
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error('无法辨认苹果树存档');
}

export function readAppleTree(raw: unknown): AppleTree {
  const tree = raw as AppleTree;
  check(tree && Array.isArray(tree.apples) && tree.apples.length <= APPLE_RULES.capacity &&
    Number.isSafeInteger(tree.cycleStart) && Number.isSafeInteger(tree.nextSerial) && tree.nextSerial > 0 &&
    Array.isArray(tree.practices));
  const ids = new Set<string>();
  const spots = new Set<number>();
  for (const a of tree.apples) {
    check(a && typeof a.id === 'string' && /^apple-[1-9]\d*$/.test(a.id) &&
      Number(a.id.slice(6)) < tree.nextSerial && !ids.has(a.id) &&
      Number.isInteger(a.spot) && a.spot >= 0 && a.spot < APPLE_RULES.capacity && !spots.has(a.spot) &&
      isEmotionFruit(a.fruitType) && (a.entryId === undefined || typeof a.entryId === 'string'));
    ids.add(a.id);
    spots.add(a.spot);
  }
  const seen = new Set<string>();
  for (const row of tree.practices) {
    check(row && typeof row.id === 'string' && row.id.length && !seen.has(row.id) &&
      (row.appleId === undefined || ids.has(row.appleId)));
    seen.add(row.id);
  }
  return tree;
}

export function settleAppleTree(tree: AppleTree, now: number): AppleTree {
  if (!Number.isFinite(now) || now <= tree.cycleStart) return tree;
  const count = Math.min(APPLE_RULES.capacity - tree.apples.length,
    Math.floor((now - tree.cycleStart) / APPLE_RULES.intervalMs));
  if (count <= 0) return tree;
  let next = tree;
  for (let i = 0; i < count; i++) next = ripen(next, naturalColor(next.nextSerial));
  return { ...next, cycleStart: next.apples.length === APPLE_RULES.capacity
    ? now : tree.cycleStart + count * APPLE_RULES.intervalMs };
}

export function applySelfCareEvent(tree: AppleTree, now: number,
  event: { fruitType: EmotionFruitType; entryId?: string; practiceId?: string }) {
  const current = settleAppleTree(tree, now);
  const receipt = event.practiceId && current.practices.find(p => p.id === event.practiceId);
  if (receipt) {
    // A subsequent save binds the existing apple, never replacing an already picked one.
    const updated = event.entryId && receipt.appleId
      ? { ...current, apples: current.apples.map(apple => apple.id === receipt.appleId
          ? { ...apple, entryId: event.entryId, fruitType: event.fruitType } : apple) }
      : current;
    return { tree: updated, result: 'duplicate' as const };
  }
  if (event.entryId && current.apples.some(a => a.entryId === event.entryId)) {
    return { tree: current, result: 'duplicate' as const };
  }
  const next = ripen(current, event.fruitType, event.entryId);
  const grew = next !== current;
  const result = grew ? 'grew' as const : 'full' as const;
  const receiptRow = { id: event.practiceId ?? '', ...(grew && { appleId: next.apples.at(-1)!.id }) };
  return {
    tree: event.practiceId ? { ...next, practices: [...next.practices, receiptRow] } : next,
    result,
  };
}

export function harvestApple(tree: AppleTree, id: string, now: number) {
  const current = settleAppleTree(tree, now);
  const picked = current.apples.find(a => a.id === id);
  if (!picked) return { tree: current, picked: null };
  return {
    tree: {
      ...current,
      // Discard every surplus interval earned while full, including any partial interval.
      cycleStart: current.apples.length === APPLE_RULES.capacity ? now : current.cycleStart,
      apples: current.apples.filter(a => a !== picked),
      practices: current.practices.map(row => row.appleId === id ? { id: row.id } : row),
    },
    picked,
  };
}

// Deletion leaves an ordinary, unlinked natural apple. Nothing needs to be picked first.
export function reviseApple(tree: AppleTree, entryId?: string, fruitType?: EmotionFruitType): AppleTree {
  const apples = tree.apples.map(apple => {
    if (!apple.entryId || (entryId && apple.entryId !== entryId)) return apple;
    if (fruitType) return { ...apple, fruitType };
    return { spot: apple.spot, id: apple.id, fruitType: naturalColor(Number(apple.id.slice(6))) };
  });
  return { ...tree, apples, practices: entryId ? tree.practices : [] };
}
