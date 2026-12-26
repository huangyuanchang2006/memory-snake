import type { DlcSceneId, OrderSku } from '../types/domain';

export const PENDING_ORDER_STORAGE_KEY = 'snacksnake-pending-order-v1';
export const PENDING_ORDER_EVENT = 'snacksnake:pending-order-change';
export const PENDING_ORDER_TTL_MS = 24 * 60 * 60 * 1000;

export interface PendingOrder {
  outTradeNo: string;
  sku: OrderSku;
  stageId?: string;
  sceneId?: DlcSceneId;
  createdAt: string;
}

export type PendingOrderInput = Omit<PendingOrder, 'createdAt'> & {
  createdAt?: string;
};

export interface PendingOrderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PendingOrderOptions {
  demo?: boolean;
  storage?: PendingOrderStorage | null;
  nowMs?: number;
  ttlMs?: number;
}

function getDefaultStorage(): PendingOrderStorage | null {
  try {
    const scope: typeof globalThis = typeof window !== 'undefined' ? window : globalThis;
    const desc = Object.getOwnPropertyDescriptor(scope, 'localStorage');
    if (typeof window === 'undefined' && desc?.get) return null;
    const candidate = (scope as { localStorage?: unknown }).localStorage;
    if (
      candidate &&
      typeof candidate === 'object' &&
      typeof (candidate as PendingOrderStorage).getItem === 'function' &&
      typeof (candidate as PendingOrderStorage).setItem === 'function' &&
      typeof (candidate as PendingOrderStorage).removeItem === 'function'
    ) {
      return candidate as PendingOrderStorage;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveStorage(options?: PendingOrderOptions): PendingOrderStorage | null {
  if (options && 'storage' in options) return options.storage ?? null;
  return getDefaultStorage();
}

function dispatchPendingOrderChange(): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(PENDING_ORDER_EVENT));
    }
  } catch {
    // Ignore environments without DOM CustomEvent support.
  }
}

function normalizePendingOrder(value: unknown): PendingOrder | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const outTradeNo = typeof record.outTradeNo === 'string' ? record.outTradeNo.trim() : '';
  const createdAt = typeof record.createdAt === 'string' ? record.createdAt.trim() : '';
  if (!outTradeNo || outTradeNo.length > 64 || /\s/.test(outTradeNo)) return null;
  if (!createdAt || !Number.isFinite(Date.parse(createdAt))) return null;

  if (record.sku === 'stage_keepsake_scroll') {
    const stageId = typeof record.stageId === 'string' ? record.stageId.trim() : '';
    if (!/^SS\d[A-Za-z0-9_-]*$/.test(outTradeNo)) return null;
    if (!stageId || stageId === 'verified' || record.sceneId !== undefined) return null;
    return {
      outTradeNo,
      sku: 'stage_keepsake_scroll',
      stageId,
      createdAt,
    };
  }

  if (record.sku === 'scene_dlc_greenhouse') {
    if (!/^SSGH[A-Za-z0-9_-]+$/.test(outTradeNo)) return null;
    if (record.sceneId !== 'greenhouse' || record.stageId !== undefined) return null;
    return {
      outTradeNo,
      sku: 'scene_dlc_greenhouse',
      sceneId: 'greenhouse',
      createdAt,
    };
  }

  return null;
}

export function isPendingOrderValid(value: unknown): value is PendingOrder {
  return normalizePendingOrder(value) !== null;
}

export function readPendingOrder(options?: PendingOrderOptions): PendingOrder | null {
  if (options?.demo) return null;
  const storage = resolveStorage(options);
  if (!storage) return null;

  let raw: string | null = null;
  try {
    raw = storage.getItem(PENDING_ORDER_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    try {
      storage.removeItem(PENDING_ORDER_STORAGE_KEY);
    } catch {
      // Ignore cleanup failures.
    }
    return null;
  }

  const normalized = normalizePendingOrder(parsed);
  if (!normalized) {
    try {
      storage.removeItem(PENDING_ORDER_STORAGE_KEY);
    } catch {
      // Ignore cleanup failures.
    }
    return null;
  }

  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? PENDING_ORDER_TTL_MS;
  const createdMs = Date.parse(normalized.createdAt);
  if (nowMs - createdMs > ttlMs) {
    try {
      storage.removeItem(PENDING_ORDER_STORAGE_KEY);
    } catch {
      // Ignore cleanup failures.
    }
    return null;
  }

  return normalized;
}

export function writePendingOrder(
  input: PendingOrderInput,
  options?: PendingOrderOptions,
): PendingOrder | null {
  if (options?.demo) return null;
  const storage = resolveStorage(options);
  if (!storage) return null;

  const nowMs = options?.nowMs ?? Date.now();
  const normalized = normalizePendingOrder({
    ...input,
    createdAt: input.createdAt ?? new Date(nowMs).toISOString(),
  });
  if (!normalized) return null;

  try {
    storage.setItem(PENDING_ORDER_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    return null;
  }
  if (!options?.storage) dispatchPendingOrderChange();
  return normalized;
}

export function clearPendingOrder(
  options?: PendingOrderOptions & { outTradeNo?: string },
): boolean {
  if (options?.demo) return false;
  const storage = resolveStorage(options);
  if (!storage) return false;

  if (options?.outTradeNo) {
    const existing = readPendingOrder({
      demo: false,
      storage,
      nowMs: options.nowMs,
      ttlMs: options.ttlMs,
    });
    if (!existing) return false;
    if (existing.outTradeNo !== options.outTradeNo.trim()) return false;
  }

  try {
    storage.removeItem(PENDING_ORDER_STORAGE_KEY);
  } catch {
    return false;
  }
  if (!options?.storage) dispatchPendingOrderChange();
  return true;
}

export function matchesPendingOrderTarget(
  pending: PendingOrder,
  target:
    | { sku: 'stage_keepsake_scroll'; stageId: string }
    | { sku: 'scene_dlc_greenhouse'; sceneId: DlcSceneId },
): boolean {
  if (pending.sku !== target.sku) return false;
  if (target.sku === 'stage_keepsake_scroll') {
    return pending.stageId === target.stageId;
  }
  return pending.sceneId === target.sceneId;
}

export function formatPendingOrderLabel(pending: PendingOrder): string {
  return pending.sku === 'scene_dlc_greenhouse' ? '雨夜温室花房' : '精装水彩回忆画卷';
}

export function buildPaymentResultUrl(outTradeNo: string): string {
  const encoded = encodeURIComponent(outTradeNo.trim());
  if (typeof window === 'undefined') {
    return `/payment/result?out_trade_no=${encoded}`;
  }
  const basePath = window.location.pathname
    .replace(/\/(?:index\.html|payment\/result\/?)$/, '')
    .replace(/\/+$/, '');
  return `${basePath}/payment/result?out_trade_no=${encoded}`;
}
