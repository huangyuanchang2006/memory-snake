import type { QueryOrderResponse } from './api';
import type { PendingOrder } from './pendingOrder';
import { resolveDlcSceneFromSku } from './scenes';
import type { DlcSceneId, MoltStage, OrderRecord } from '../types/domain';

export type PaymentResult =
  | { kind: 'scroll'; stageId: string; saved: boolean }
  | { kind: 'scene'; sceneId: DlcSceneId; saved: boolean }
  | { kind: 'unbound' | 'missingStage' | 'unconfirmed' | 'pending' | 'refunded' | 'closed' };

export const WAIT_BUYER_PAY_POLL_DELAYS_MS = [2000, 4000, 6000] as const;

export function isValidManualTradeNo(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length >= 4 && trimmed.length <= 64 && /^[A-Za-z0-9_-]+$/.test(trimmed);
}

// Payment verification is remote. Access also requires the matching local journal or scene.
export function resolvePaymentResult(
  data: QueryOrderResponse,
  tradeNo: string,
  stages: readonly Pick<MoltStage, 'id' | 'premiumScrollUnlocked' | 'unlockedOrderNo'>[],
  unlockedScenes: readonly DlcSceneId[],
): PaymentResult {
  const { order, tradeStatus, unlocked } = data;
  if (order.outTradeNo !== tradeNo) return { kind: 'unconfirmed' };
  if (order.status === 'REFUNDED') return { kind: 'refunded' };
  if (order.status === 'CLOSED') return { kind: 'closed' };
  if (order.status === 'CREATED' && tradeStatus === 'WAIT_BUYER_PAY') return { kind: 'pending' };
  if (order.status !== 'PAID' || order.totalAmount !== '9.90' ||
      (tradeStatus !== 'TRADE_SUCCESS' && tradeStatus !== 'TRADE_FINISHED')) {
    return { kind: 'unconfirmed' };
  }

  if (order.sku === 'stage_keepsake_scroll' && !order.sceneId && /^SS\d/.test(tradeNo)) {
    const { stageId } = order;
    if (unlocked !== true || typeof stageId !== 'string' || !stageId.trim() || stageId === 'verified') {
      return { kind: 'unbound' };
    }
    const stage = stages.find((item) => item.id === stageId);
    if (!stage) return { kind: 'missingStage' };
    return { kind: 'scroll', stageId, saved: stage.premiumScrollUnlocked && stage.unlockedOrderNo === tradeNo };
  }

  const sceneId = resolveDlcSceneFromSku(order.sku);
  if (unlocked === true && sceneId && order.sceneId === sceneId && !order.stageId && tradeNo.startsWith('SSGH')) {
    return { kind: 'scene', sceneId, saved: unlockedScenes.includes(sceneId) };
  }
  return { kind: 'unconfirmed' };
}

export type PendingCheckoutVerification =
  | { kind: 'verified_paid'; order: OrderRecord }
  | { kind: 'pending' }
  | { kind: 'closed' }
  | { kind: 'refunded' }
  | { kind: 'needs_result_page' };

// Server-verified check for silent bfcache recovery inside PaywallModal/ScenePaywallModal.
// Never unlocks unless PAID + exact 9.90 + SKU/stageId/sceneId match + server unlocked=true.
export function verifyPendingCheckoutResponse(
  data: QueryOrderResponse,
  pending: PendingOrder,
): PendingCheckoutVerification {
  const { order, tradeStatus, unlocked } = data;
  if (order.outTradeNo !== pending.outTradeNo) return { kind: 'needs_result_page' };
  if (order.status === 'REFUNDED') return { kind: 'refunded' };
  if (order.status === 'CLOSED') return { kind: 'closed' };
  if (order.status === 'CREATED' && tradeStatus === 'WAIT_BUYER_PAY') return { kind: 'pending' };
  if (
    unlocked !== true ||
    order.status !== 'PAID' ||
    order.totalAmount !== '9.90' ||
    (tradeStatus !== 'TRADE_SUCCESS' && tradeStatus !== 'TRADE_FINISHED') ||
    order.sku !== pending.sku
  ) {
    return { kind: 'needs_result_page' };
  }

  if (pending.sku === 'stage_keepsake_scroll') {
    if (
      /^SS\d/.test(pending.outTradeNo) &&
      !order.sceneId &&
      typeof order.stageId === 'string' &&
      order.stageId.trim() !== '' &&
      order.stageId !== 'verified' &&
      order.stageId === pending.stageId
    ) {
      return { kind: 'verified_paid', order };
    }
    return { kind: 'needs_result_page' };
  }

  const sceneId = resolveDlcSceneFromSku(order.sku);
  if (
    pending.outTradeNo.startsWith('SSGH') &&
    sceneId &&
    order.sceneId === sceneId &&
    pending.sceneId === sceneId &&
    !order.stageId
  ) {
    return { kind: 'verified_paid', order };
  }
  return { kind: 'needs_result_page' };
}

export interface WaitBuyerPayPollState {
  phase: 'idle' | 'scheduled' | 'polling' | 'exhausted' | 'stopped';
  attemptIndex: number; // 1-based while scheduled/polling, total completed when exhausted
  totalAttempts: number;
  nextDelayMs: number | null;
}

export interface WaitBuyerPayPollerOptions {
  delaysMs?: readonly number[];
  onPoll: (attemptIndex: number, signal: AbortSignal) => Promise<'continue' | 'stop'>;
  onStateChange?: (state: WaitBuyerPayPollState) => void;
  setTimeoutFn?: typeof globalThis.setTimeout;
  clearTimeoutFn?: typeof globalThis.clearTimeout;
}

export function createWaitBuyerPayPoller(options: WaitBuyerPayPollerOptions) {
  const delays = options.delaysMs ?? WAIT_BUYER_PAY_POLL_DELAYS_MS;
  const scheduleTimer = options.setTimeoutFn ?? globalThis.setTimeout.bind(globalThis);
  const cancelTimer = options.clearTimeoutFn ?? globalThis.clearTimeout.bind(globalThis);

  let cancelled = false;
  let timerId: ReturnType<typeof globalThis.setTimeout> | null = null;
  let activeController: AbortController | null = null;
  let nextIndex = 0;

  const emit = (state: WaitBuyerPayPollState) => {
    options.onStateChange?.(state);
  };

  const scheduleNext = () => {
    if (cancelled) return;
    if (nextIndex >= delays.length) {
      emit({
        phase: 'exhausted',
        attemptIndex: delays.length,
        totalAttempts: delays.length,
        nextDelayMs: null,
      });
      return;
    }

    const attemptNumber = nextIndex + 1;
    const delayMs = delays[nextIndex];
    emit({
      phase: 'scheduled',
      attemptIndex: attemptNumber,
      totalAttempts: delays.length,
      nextDelayMs: delayMs,
    });

    timerId = scheduleTimer(() => {
      timerId = null;
      if (cancelled) return;
      const controller = new AbortController();
      activeController = controller;
      emit({
        phase: 'polling',
        attemptIndex: attemptNumber,
        totalAttempts: delays.length,
        nextDelayMs: null,
      });
      void options
        .onPoll(attemptNumber, controller.signal)
        .then((decision) => {
          if (activeController === controller) activeController = null;
          if (cancelled) return;
          if (decision === 'stop') {
            cancelled = true;
            emit({
              phase: 'stopped',
              attemptIndex: attemptNumber,
              totalAttempts: delays.length,
              nextDelayMs: null,
            });
            return;
          }
          nextIndex += 1;
          scheduleNext();
        })
        .catch(() => {
          if (activeController === controller) activeController = null;
          if (cancelled) return;
          cancelled = true;
          emit({
            phase: 'stopped',
            attemptIndex: attemptNumber,
            totalAttempts: delays.length,
            nextDelayMs: null,
          });
        });
    }, delayMs);
  };

  return {
    start() {
      if (cancelled || timerId !== null || activeController !== null) return;
      scheduleNext();
    },
    cancel() {
      cancelled = true;
      if (timerId !== null) {
        cancelTimer(timerId);
        timerId = null;
      }
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      emit({
        phase: 'stopped',
        attemptIndex: nextIndex,
        totalAttempts: delays.length,
        nextDelayMs: null,
      });
    },
  };
}
