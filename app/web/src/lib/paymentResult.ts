import type { QueryOrderResponse } from './api';
import { resolveDlcSceneFromSku } from './scenes';
import type { DlcSceneId, MoltStage } from '../types/domain';

type PaymentResult =
  | { kind: 'scroll'; stageId: string; saved: boolean }
  | { kind: 'scene'; sceneId: DlcSceneId; saved: boolean }
  | { kind: 'unbound' | 'missingStage' | 'unconfirmed' | 'pending' | 'refunded' | 'closed' };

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
