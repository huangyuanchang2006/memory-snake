import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createAlipayOrder,
  fetchHealth,
  queryAlipayOrder,
  type QueryOrderResponse,
} from '../lib/api';
import { verifyPendingCheckoutResponse } from '../lib/paymentResult';
import {
  buildPaymentResultUrl,
  clearPendingOrder,
  readPendingOrder,
  writePendingOrder,
  type PendingOrder,
} from '../lib/pendingOrder';
import type { DlcSceneId, HealthResponse, OrderRecord } from '../types/domain';

export type PayModeState = HealthResponse['payMode'] | 'offline';

export type CheckoutTarget =
  | { sku: 'stage_keepsake_scroll'; stageId: string; stageIndex: number }
  | { sku: 'scene_dlc_greenhouse'; sceneId: DlcSceneId };

export const PENDING_ORDER_BANNER_TITLE = '检测到待确认订单，点击核验';
export const POST_PAYMENT_GUIDE =
  '完成付款后请返回当前浏览器，系统将向服务端核验到账并保存本机解锁权益。';

export interface PayModeDisclosure {
  badge: string;
  tone: 'sandbox' | 'production' | 'checking' | 'unconfigured' | 'offline';
  subtitle: string;
}

export function getPayModeDisclosure(
  payMode: PayModeState,
  retryingHealth: boolean,
): PayModeDisclosure {
  if (retryingHealth) {
    return {
      badge: '检测中',
      tone: 'checking',
      subtitle: '正在重新连接支付服务…',
    };
  }
  switch (payMode) {
    case 'sandbox':
      return {
        badge: '沙箱模拟',
        tone: 'sandbox',
        subtitle: '支付宝沙箱环境 · 模拟付款测试，不产生真实扣款',
      };
    case 'production':
      return {
        badge: '正式收款',
        tone: 'production',
        subtitle: '支付宝网页收银台 · 支持电脑与手机浏览器',
      };
    case 'unconfigured':
      return {
        badge: '未开启',
        tone: 'unconfigured',
        subtitle: '当前站点尚未配置支付宝收款，可继续预览与使用免费内容',
      };
    case 'offline':
    default:
      return {
        badge: '未连接',
        tone: 'offline',
        subtitle: '暂时无法连接支付服务，请重试连接后再发起支付',
      };
  }
}

export type PendingOrderNotice =
  | { kind: 'pending'; order: PendingOrder; message: string }
  | { kind: 'save_failed'; order: PendingOrder; message: string }
  | { kind: 'unlocked'; outTradeNo: string; sku: PendingOrder['sku']; message: string }
  | { kind: 'closed'; outTradeNo: string; message: string }
  | { kind: 'refunded'; outTradeNo: string; message: string };

function isValidPayMode(value: unknown): value is HealthResponse['payMode'] {
  return value === 'sandbox' || value === 'production' || value === 'unconfigured';
}

export async function retryPaymentHealth(
  onRetryHealth?: () => Promise<PayModeState>,
  fetchHealthImpl: typeof fetchHealth = fetchHealth,
): Promise<PayModeState> {
  if (onRetryHealth) {
    try {
      const next = await onRetryHealth();
      return isValidPayMode(next) ? next : 'offline';
    } catch {
      return 'offline';
    }
  }
  try {
    const data = await fetchHealthImpl();
    return isValidPayMode(data?.payMode) ? data.payMode : 'offline';
  } catch {
    return 'offline';
  }
}

export interface BfcacheRecoveryControllerOptions {
  windowTarget: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  documentTarget: Pick<Document, 'addEventListener' | 'removeEventListener'> & {
    visibilityState?: DocumentVisibilityState;
  };
  isDemoMode?: boolean;
  readPending?: () => PendingOrder | null;
  queryOrder?: (outTradeNo: string, options?: { signal?: AbortSignal }) => Promise<QueryOrderResponse>;
  clearPending?: (outTradeNo: string) => boolean;
  onResetSubmitting: () => void;
  onPendingChanged: (pending: PendingOrder | null) => void;
  onCheckingChanged: (checking: boolean) => void;
  onNotice: (notice: PendingOrderNotice | null) => void;
  onUnlockedOrder?: (order: OrderRecord) => boolean | Promise<boolean>;
  onPendingOrderCleared?: () => void;
  dedupeWindowMs?: number;
  nowFn?: () => number;
}

export function attachBfcacheRecovery(options: BfcacheRecoveryControllerOptions): () => void {
  const {
    windowTarget,
    documentTarget,
    isDemoMode = false,
    readPending = () => readPendingOrder({ demo: isDemoMode }),
    queryOrder = queryAlipayOrder,
    clearPending = (outTradeNo) => clearPendingOrder({ demo: isDemoMode, outTradeNo }),
    onResetSubmitting,
    onPendingChanged,
    onCheckingChanged,
    onNotice,
    onUnlockedOrder,
    onPendingOrderCleared,
    dedupeWindowMs = 1500,
    nowFn = () => Date.now(),
  } = options;

  let disposed = false;
  let inFlightController: AbortController | null = null;
  let lastCheckedTradeNo: string | null = null;
  let lastCheckedAt = 0;

  const runSilentRecovery = async () => {
    if (disposed) return;
    // Immediately unstick iOS Safari bfcache disabled/submitting button state on return.
    onResetSubmitting();

    const pending = readPending();
    onPendingChanged(pending);
    if (!pending) return;

    const now = nowFn();
    if (
      inFlightController !== null ||
      (lastCheckedTradeNo === pending.outTradeNo && now - lastCheckedAt < dedupeWindowMs)
    ) {
      return;
    }

    lastCheckedTradeNo = pending.outTradeNo;
    lastCheckedAt = now;
    const controller = new AbortController();
    inFlightController = controller;
    onCheckingChanged(true);
    onNotice({
      kind: 'pending',
      order: pending,
      message: PENDING_ORDER_BANNER_TITLE,
    });

    try {
      const response = await queryOrder(pending.outTradeNo, { signal: controller.signal });
      if (disposed || controller.signal.aborted) return;

      const verified = verifyPendingCheckoutResponse(response, pending);
      if (verified.kind === 'verified_paid') {
        let saved = false;
        if (onUnlockedOrder) {
          try {
            saved = Boolean(await onUnlockedOrder(verified.order));
          } catch {
            saved = false;
          }
        }
        if (disposed) return;
        if (saved) {
          clearPending(pending.outTradeNo);
          onPendingChanged(null);
          onPendingOrderCleared?.();
          onNotice({
            kind: 'unlocked',
            outTradeNo: pending.outTradeNo,
            sku: pending.sku,
            message: '已核验付款成功并保存解锁权益。',
          });
        } else {
          onNotice({
            kind: 'save_failed',
            order: pending,
            message: '付款已核验，请点击核验完成本机保存。',
          });
        }
        return;
      }

      if (verified.kind === 'closed') {
        clearPending(pending.outTradeNo);
        onPendingChanged(null);
        onPendingOrderCleared?.();
        onNotice({
          kind: 'closed',
          outTradeNo: pending.outTradeNo,
          message: '上一笔待确认订单已关闭，可重新发起支付。',
        });
        return;
      }

      if (verified.kind === 'refunded') {
        clearPending(pending.outTradeNo);
        onPendingChanged(null);
        onPendingOrderCleared?.();
        onNotice({
          kind: 'refunded',
          outTradeNo: pending.outTradeNo,
          message: '上一笔订单已退款。',
        });
        return;
      }

      onNotice({
        kind: 'pending',
        order: pending,
        message: PENDING_ORDER_BANNER_TITLE,
      });
    } catch {
      if (disposed || controller.signal.aborted) return;
      onNotice({
        kind: 'pending',
        order: pending,
        message: PENDING_ORDER_BANNER_TITLE,
      });
    } finally {
      if (inFlightController === controller) {
        inFlightController = null;
      }
      if (!disposed) {
        onCheckingChanged(false);
      }
    }
  };

  const handlePageShow = () => {
    void runSilentRecovery();
  };

  const handleVisibilityChange = () => {
    if (documentTarget.visibilityState === 'visible') {
      void runSilentRecovery();
    }
  };

  windowTarget.addEventListener('pageshow', handlePageShow);
  documentTarget.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    disposed = true;
    if (inFlightController) {
      inFlightController.abort();
      inFlightController = null;
    }
    windowTarget.removeEventListener('pageshow', handlePageShow);
    documentTarget.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}

export interface UsePaymentCheckoutOptions {
  target: CheckoutTarget;
  payMode: PayModeState;
  isDemoMode?: boolean;
  onRetryHealth?: () => Promise<PayModeState>;
  onPendingOrderChange?: () => void;
  onVerifyPendingOrder?: (outTradeNo: string) => void;
  onUnlockedOrder?: (order: OrderRecord) => boolean | Promise<boolean>;
}

export function usePaymentCheckout({
  target,
  payMode,
  isDemoMode = false,
  onRetryHealth,
  onPendingOrderChange,
  onVerifyPendingOrder,
  onUnlockedOrder,
}: UsePaymentCheckoutOptions) {
  const [effectivePayMode, setEffectivePayMode] = useState<PayModeState>(payMode);
  const [retryingHealth, setRetryingHealth] = useState(false);
  const [healthRetryError, setHealthRetryError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingOrder, setPendingOrder] = useState<PendingOrder | null>(() =>
    readPendingOrder({ demo: isDemoMode }),
  );
  const [checkingPending, setCheckingPending] = useState(false);
  const [pendingNotice, setPendingNotice] = useState<PendingOrderNotice | null>(() => {
    const existing = readPendingOrder({ demo: isDemoMode });
    return existing
      ? { kind: 'pending', order: existing, message: PENDING_ORDER_BANNER_TITLE }
      : null;
  });

  const formHostRef = useRef<HTMLDivElement | null>(null);
  const healthRetryInFlightRef = useRef(false);
  const onRetryHealthRef = useRef(onRetryHealth);
  const onPendingOrderChangeRef = useRef(onPendingOrderChange);
  const onUnlockedOrderRef = useRef(onUnlockedOrder);

  onRetryHealthRef.current = onRetryHealth;
  onPendingOrderChangeRef.current = onPendingOrderChange;
  onUnlockedOrderRef.current = onUnlockedOrder;

  useEffect(() => {
    setEffectivePayMode(payMode);
    if (payMode !== 'offline') {
      setHealthRetryError(null);
    }
  }, [payMode]);

  useEffect(() => {
    const existing = readPendingOrder({ demo: isDemoMode });
    setPendingOrder(existing);
    setPendingNotice((prev) => {
      if (prev && (prev.kind === 'unlocked' || prev.kind === 'closed' || prev.kind === 'refunded')) {
        return prev;
      }
      return existing
        ? { kind: 'pending', order: existing, message: PENDING_ORDER_BANNER_TITLE }
        : null;
    });
  }, [isDemoMode]);

  const retryHealth = useCallback(async (): Promise<PayModeState> => {
    if (healthRetryInFlightRef.current) return effectivePayMode;
    healthRetryInFlightRef.current = true;
    setRetryingHealth(true);
    setHealthRetryError(null);
    try {
      const next = await retryPaymentHealth(onRetryHealthRef.current);
      setEffectivePayMode(next);
      if (next === 'offline') {
        setHealthRetryError('仍无法连接支付服务，请确认网络后重试。');
      }
      return next;
    } finally {
      healthRetryInFlightRef.current = false;
      setRetryingHealth(false);
    }
  }, [effectivePayMode]);

  // Auto-retry /api/health once when opened in offline state so transient failures recover cleanly.
  const autoRetriedRef = useRef(false);
  useEffect(() => {
    if (payMode !== 'offline' || isDemoMode || autoRetriedRef.current) return;
    autoRetriedRef.current = true;
    void retryHealth();
  }, [isDemoMode, payMode, retryHealth]);

  // iOS Safari bfcache & tab-return recovery.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    return attachBfcacheRecovery({
      windowTarget: window,
      documentTarget: document,
      isDemoMode,
      onResetSubmitting: () => setSubmitting(false),
      onPendingChanged: setPendingOrder,
      onCheckingChanged: setCheckingPending,
      onNotice: setPendingNotice,
      onUnlockedOrder: (order) =>
        onUnlockedOrderRef.current ? onUnlockedOrderRef.current(order) : false,
      onPendingOrderCleared: () => onPendingOrderChangeRef.current?.(),
    });
  }, [isDemoMode]);

  const isAlipayReady =
    !isDemoMode && (effectivePayMode === 'sandbox' || effectivePayMode === 'production');

  const verifyPendingOrder = useCallback(
    (outTradeNo?: string) => {
      const tradeNo = (outTradeNo ?? pendingOrder?.outTradeNo ?? '').trim();
      if (!tradeNo) return;
      if (onVerifyPendingOrder) {
        onVerifyPendingOrder(tradeNo);
        return;
      }
      if (typeof window !== 'undefined') {
        window.location.assign(buildPaymentResultUrl(tradeNo));
      }
    },
    [onVerifyPendingOrder, pendingOrder],
  );

  const handlePayWithAlipay = useCallback(async () => {
    if (isDemoMode) {
      setErrorMsg('合成体验期间无法购买，请先退出体验。');
      return;
    }
    if (submitting || !isAlipayReady) return;
    setErrorMsg(null);
    setSubmitting(true);
    let savedTradeNo: string | null = null;
    try {
      const res = await createAlipayOrder(target);
      const saved = writePendingOrder(
        target.sku === 'stage_keepsake_scroll'
          ? {
              outTradeNo: res.outTradeNo,
              sku: 'stage_keepsake_scroll',
              stageId: target.stageId,
            }
          : {
              outTradeNo: res.outTradeNo,
              sku: 'scene_dlc_greenhouse',
              sceneId: target.sceneId,
            },
        { demo: isDemoMode },
      );
      if (saved) {
        savedTradeNo = saved.outTradeNo;
        setPendingOrder(saved);
        setPendingNotice({
          kind: 'pending',
          order: saved,
          message: PENDING_ORDER_BANNER_TITLE,
        });
        onPendingOrderChangeRef.current?.();
      }

      const host = formHostRef.current;
      if (!host) {
        throw new Error('无法打开支付宝，请稍后重试。');
      }
      host.innerHTML = res.formHtml;
      const form = host.querySelector('form');
      if (!form) {
        if (savedTradeNo) {
          clearPendingOrder({ demo: isDemoMode, outTradeNo: savedTradeNo });
          setPendingOrder(readPendingOrder({ demo: isDemoMode }));
          onPendingOrderChangeRef.current?.();
        }
        throw new Error('无法打开支付宝，请稍后重试。');
      }
      form.submit();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '无法打开支付宝，请稍后重试。');
      setSubmitting(false);
    }
  }, [isAlipayReady, isDemoMode, submitting, target]);

  return {
    effectivePayMode,
    disclosure: getPayModeDisclosure(effectivePayMode, retryingHealth),
    isAlipayReady,
    retryingHealth,
    healthRetryError,
    submitting,
    errorMsg,
    pendingOrder,
    checkingPending,
    pendingNotice,
    formHostRef,
    retryHealth,
    handlePayWithAlipay,
    verifyPendingOrder,
  };
}
